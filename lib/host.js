/**
 * Local HTTP carrier and default GitHub transport for dsh-plugin-updater.
 *
 * The route is an owner-only, POST + JSON, 64 KiB-bounded prefix route on the
 * Host's WebServer. All state and policy live in core.js; this module only
 * validates the wire and serializes the response envelope.
 */
import { execFile } from 'node:child_process'
import { UpdaterError, ApiError } from './core.js'

export const ROUTE_PATH = '/plugin-updater'
export const MAX_BODY_BYTES = 64 * 1024

const COMMIT_PATTERN = /^[0-9a-fA-F]{40}$/

function messageOf(error) {
  if (error instanceof Error && error.message !== '') return error.message
  if (typeof error === 'string') return error
  try { return String(error) } catch (_error) { return 'unknown error' }
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/* -------------------------------------------------------------------------- */
/* Default GitHub transport                                                    */
/* -------------------------------------------------------------------------- */

function gitEnvironment(extra) {
  return {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: '',
    SSH_ASKPASS: '',
    SSH_ASKPASS_REQUIRE: 'never',
    GCM_INTERACTIVE: 'never',
    LC_ALL: 'C',
    ...(isPlainObject(extra) ? extra : {}),
  }
}

/**
 * Parse `git ls-remote --symref <url> HEAD` stdout into the default branch and
 * HEAD commit. Any answer missing either fact is rejected.
 */
export function parseLsRemoteHead(stdout) {
  let branch
  let commit
  for (const rawLine of String(stdout ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '') continue
    if (line.startsWith('ref:')) {
      const match = /^ref:\s+refs\/heads\/(\S+)\tHEAD$/.exec(line)
      if (match !== null) branch = match[1]
      continue
    }
    const match = /^([0-9a-fA-F]{40})\tHEAD$/.exec(line)
    if (match !== null) commit = match[1].toLowerCase()
  }
  if (typeof branch !== 'string' || branch === '' || typeof commit !== 'string') return undefined
  return { branch, commit }
}

/** The canonical dependency spec DSH stores for a pinned GitHub bundle. */
export function canonicalGitHubSpec(repo, commit) {
  return `github:${repo.owner}/${repo.repo}#${String(commit).toLowerCase()}`
}

/**
 * Create the default GitHub lookup client.
 * - resolveHead: the public GitHub REST API first (one request), falling back
 *   to git ls-remote --symref when the API is unavailable or rate limited.
 * - readManifest: raw.githubusercontent.com package.json at the full commit,
 *   bounded by a byte ceiling and a timeout.
 * - transportFor: confirm that GitHub HTTPS is usable (including any Git URL
 *   rewrite configured by the user) and return the canonical pinned spec.
 *   pnpm 12 resolves GitHub repositories through HTTPS even when a spec uses
 *   git+ssh, so an SSH spec must never be handed to DSH as a transport choice.
 *
 * Tests inject `runGit` and `fetchImpl` (or `execFileImpl`).
 */
export function createGithubClient(options = {}) {
  const gitTimeoutMs = typeof options.gitTimeoutMs === 'number' && options.gitTimeoutMs > 0 ? options.gitTimeoutMs : 12000
  const manifestTimeoutMs = typeof options.manifestTimeoutMs === 'number' && options.manifestTimeoutMs > 0
    ? options.manifestTimeoutMs
    : 15000
  const ghTimeoutMs = typeof options.ghTimeoutMs === 'number' && options.ghTimeoutMs > 0 ? options.ghTimeoutMs : 10000
  const apiTimeoutMs = typeof options.apiTimeoutMs === 'number' && options.apiTimeoutMs > 0 ? options.apiTimeoutMs : 10000
  const transportHttpsTimeoutMs = typeof options.transportHttpsTimeoutMs === 'number' && options.transportHttpsTimeoutMs > 0
    ? options.transportHttpsTimeoutMs
    : 4000
  const transportSshTimeoutMs = typeof options.transportSshTimeoutMs === 'number' && options.transportSshTimeoutMs > 0
    ? options.transportSshTimeoutMs
    : 9000
  const manifestMaxBytes = typeof options.manifestMaxBytes === 'number' && options.manifestMaxBytes > 0
    ? options.manifestMaxBytes
    : 512 * 1024
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const execFileImpl = options.execFileImpl ?? execFile
  const ghEnabled = options.enableGh === true || typeof options.runGh === 'function'
  const cwd = options.cwd
  const env = gitEnvironment(options.env)
  const apiFirst = options.apiFirst !== false
  const runGit = typeof options.runGit === 'function'
    ? options.runGit
    : (args, { timeoutMs, cwd: runCwd, env: extraEnv }) => new Promise((resolve, reject) => {
      execFileImpl('git', args, {
        cwd: runCwd,
        env: { ...env, ...(isPlainObject(extraEnv) ? extraEnv : {}) },
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
        maxBuffer: 256 * 1024,
        encoding: 'utf8',
        windowsHide: true,
        shell: false,
      }, (error, stdout, stderr) => {
        if (error) {
          const bits = []
          if (error.killed || error.signal) bits.push(`git ls-remote timed out after ${timeoutMs}ms`)
          if (typeof stderr === 'string' && stderr.trim() !== '') bits.push(stderr.trim())
          if (typeof stdout === 'string' && stdout.trim() !== '') bits.push(stdout.trim())
          if (bits.length === 0) bits.push(messageOf(error))
          const wrapped = new UpdaterError('github-unreachable', bits.join('; '))
          wrapped.cause = error
          reject(wrapped)
          return
        }
        resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
      })
    })

  const runGh = typeof options.runGh === 'function'
    ? options.runGh
    : (args, { timeoutMs }) => new Promise((resolve, reject) => {
      execFileImpl('gh', ['api', ...args], {
        cwd,
        env: {
          ...process.env,
          GH_PROMPT_DISABLED: '1',
          GH_PAGER: '',
          NO_COLOR: '1',
          CLICOLOR: '0',
        },
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
        maxBuffer: Math.max(256 * 1024, manifestMaxBytes * 2),
        encoding: 'utf8',
        windowsHide: true,
        shell: false,
      }, (error, stdout, stderr) => {
        if (error) {
          const bits = []
          if (error.killed || error.signal) bits.push(`gh api timed out after ${timeoutMs}ms`)
          if (typeof stderr === 'string' && stderr.trim() !== '') bits.push(stderr.trim())
          else if (typeof error.message === 'string' && error.message.trim() !== '') bits.push(error.message.trim())
          reject(new UpdaterError('github-unreachable', bits.join('; ')))
          return
        }
        resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
      })
    })

  async function resolveHeadViaGh({ owner, repo }) {
    const endpoint = `repos/${owner}/${repo}/commits/HEAD`
    const result = await runGh([endpoint], { timeoutMs: ghTimeoutMs })
    let data
    try {
      data = JSON.parse(String(result?.stdout ?? ''))
    } catch (_error) {
      throw new UpdaterError('github-unreachable', 'gh api returned invalid JSON for the repository HEAD')
    }
    const sha = isPlainObject(data) ? data.sha : undefined
    if (typeof sha !== 'string' || !/^[0-9a-fA-F]{40}$/.test(sha)) {
      throw new UpdaterError('github-unreachable', 'gh api returned no HEAD commit')
    }
    return { branch: 'HEAD', commit: sha.toLowerCase() }
  }

  async function resolveHeadViaApi({ owner, repo }) {
    if (typeof fetchImpl !== 'function') {
      throw new UpdaterError('network', 'fetch is unavailable in this Host')
    }
    const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/HEAD`
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), apiTimeoutMs)
    let response
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        headers: {
          accept: 'application/vnd.github+json',
          'user-agent': 'dsh-plugin-updater',
        },
        redirect: 'follow',
        signal: controller.signal,
      })
      if (!response || typeof response !== 'object') {
        throw new UpdaterError('network', 'GitHub API returned no response')
      }
      if (!response.ok) {
        let detail = ''
        try {
          const body = await response.text()
          if (body.trim() !== '') {
            try {
              const parsed = JSON.parse(body)
              if (isPlainObject(parsed) && typeof parsed.message === 'string') detail = `: ${parsed.message.slice(0, 180)}`
            } catch (_error) {
              detail = `: ${body.trim().slice(0, 180)}`
            }
          }
        } catch (_error) { /* status is enough */ }
        throw new UpdaterError('github-unreachable', `GitHub API returned HTTP ${String(response.status)}${detail}`)
      }
      const data = await response.json()
      const sha = isPlainObject(data) ? data.sha : undefined
      if (typeof sha !== 'string' || !/^[0-9a-fA-F]{40}$/.test(sha)) {
        throw new UpdaterError('github-unreachable', 'GitHub API returned no HEAD commit')
      }
      // /commits/HEAD addresses the default branch without a second API call.
      return { branch: 'HEAD', commit: sha.toLowerCase() }
    } catch (error) {
      if (error instanceof UpdaterError) throw error
      if (controller.signal.aborted) {
        throw new UpdaterError('github-unreachable', `GitHub API timed out after ${apiTimeoutMs}ms`)
      }
      throw new UpdaterError('github-unreachable', `GitHub API request failed: ${messageOf(error)}`)
    } finally {
      clearTimeout(timer)
    }
  }

  async function resolveHead({ owner, repo }) {
    const failures = []
    if (ghEnabled) {
      try {
        return await resolveHeadViaGh({ owner, repo })
      } catch (error) {
        failures.push(error instanceof UpdaterError ? error.message : `gh api: ${messageOf(error)}`)
      }
    }
    if (apiFirst) {
      try {
        return await resolveHeadViaApi({ owner, repo })
      } catch (error) {
        failures.push(error instanceof UpdaterError ? error.message : messageOf(error))
      }
    }
    const url = `https://github.com/${owner}/${repo}.git`
    let result
    try {
      result = await runGit(['ls-remote', '--symref', url, 'HEAD'], { timeoutMs: gitTimeoutMs, cwd })
    } catch (error) {
      const gitError = error instanceof UpdaterError ? error : new UpdaterError('github-unreachable', messageOf(error))
      if (failures.length > 0) {
        throw new UpdaterError('github-unreachable', `${failures.join('; ')}; git fallback: ${gitError.message}`)
      }
      throw gitError
    }
    const parsed = parseLsRemoteHead(result?.stdout)
    if (parsed === undefined) {
      const gitError = new UpdaterError('github-unreachable', `git ls-remote did not return a default-branch HEAD for ${owner}/${repo}`)
      if (failures.length > 0) {
        throw new UpdaterError('github-unreachable', `${failures.join('; ')}; git fallback: ${gitError.message}`)
      }
      throw gitError
    }
    return parsed
  }

  async function readBoundedResponse(response) {
    const contentLength = response.headers?.get?.('content-length')
    if (contentLength !== null && contentLength !== undefined && /^\d+$/.test(String(contentLength).trim())) {
      if (Number(contentLength) > manifestMaxBytes) {
        try { await response.body?.cancel?.() } catch (_error) { /* ignore */ }
        throw new UpdaterError('manifest-too-large', `package.json exceeds ${manifestMaxBytes} bytes`)
      }
    }
    const body = response.body
    if (body && typeof body.getReader === 'function') {
      const reader = body.getReader()
      const chunks = []
      let size = 0
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          if (value === undefined) continue
          const buffer = typeof value === 'string' ? Buffer.from(value, 'utf8') : Buffer.from(value)
          size += buffer.length
          if (size > manifestMaxBytes) {
            try { await reader.cancel() } catch (_error) { /* ignore */ }
            throw new UpdaterError('manifest-too-large', `package.json exceeds ${manifestMaxBytes} bytes`)
          }
          chunks.push(buffer)
        }
      } finally {
        try { reader.releaseLock?.() } catch (_error) { /* ignore */ }
      }
      return Buffer.concat(chunks, size).toString('utf8')
    }
    if (typeof response.text === 'function') {
      const text = await response.text()
      if (Buffer.byteLength(text, 'utf8') > manifestMaxBytes) {
        throw new UpdaterError('manifest-too-large', `package.json exceeds ${manifestMaxBytes} bytes`)
      }
      return text
    }
    if (typeof response.arrayBuffer === 'function') {
      const buffer = Buffer.from(await response.arrayBuffer())
      if (buffer.length > manifestMaxBytes) {
        throw new UpdaterError('manifest-too-large', `package.json exceeds ${manifestMaxBytes} bytes`)
      }
      return buffer.toString('utf8')
    }
    throw new UpdaterError('network', 'raw.githubusercontent.com returned no readable body')
  }

  async function fetchManifestText(url, headers, label) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), manifestTimeoutMs)
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        headers,
        redirect: 'follow',
        signal: controller.signal,
      })
      if (!response || typeof response !== 'object') throw new UpdaterError('network', `${label} returned no response`)
      if (!response.ok) {
        try { await response.body?.cancel?.() } catch (_error) { /* ignore */ }
        throw new UpdaterError('network', `${label} returned HTTP ${String(response.status)}`)
      }
      return await readBoundedResponse(response)
    } catch (error) {
      if (error instanceof UpdaterError) throw error
      if (controller.signal.aborted) {
        throw new UpdaterError('network', `${label} timed out after ${manifestTimeoutMs}ms`)
      }
      throw new UpdaterError('network', `${label} request failed: ${messageOf(error)}`)
    } finally {
      clearTimeout(timer)
    }
  }

  async function readManifest({ owner, repo, commit }) {
    if (typeof owner !== 'string' || typeof repo !== 'string' || typeof commit !== 'string'
      || !COMMIT_PATTERN.test(commit)) {
      throw new UpdaterError('manifest-invalid', 'invalid GitHub manifest coordinates')
    }
    const sha = commit.toLowerCase()
    const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${sha}/package.json`
    const failures = []
    let text
    if (ghEnabled) {
      try {
        const result = await runGh([
          '-H', 'Accept: application/vnd.github.raw+json',
          `repos/${owner}/${repo}/contents/package.json?ref=${sha}`,
        ], { timeoutMs: ghTimeoutMs })
        text = String(result?.stdout ?? '')
      } catch (error) {
        failures.push(`gh api: ${messageOf(error)}`)
      }
    }
    if (text === undefined && typeof fetchImpl === 'function') {
      try {
        text = await fetchManifestText(rawUrl, { accept: 'application/json' }, 'raw.githubusercontent.com')
      } catch (rawError) {
        if (rawError instanceof UpdaterError && rawError.code === 'manifest-too-large') throw rawError
        // raw.githubusercontent.com can be intermittently unreachable even when
        // GitHub's API works. Read the exact same commit through the official
        // contents endpoint.
        failures.push(messageOf(rawError))
        const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/package.json?ref=${sha}`
        try {
          text = await fetchManifestText(apiUrl, {
            accept: 'application/vnd.github.raw+json',
            'user-agent': 'dsh-plugin-updater',
          }, 'GitHub contents API')
        } catch (apiError) {
          if (apiError instanceof UpdaterError && apiError.code === 'manifest-too-large') throw apiError
          failures.push(messageOf(apiError))
        }
      }
    }
    if (text === undefined) {
      if (typeof fetchImpl !== 'function') failures.push('fetch is unavailable in this Host')
      throw new UpdaterError('network', failures.length > 0 ? failures.join('; ') : 'no GitHub manifest transport is available')
    }
    // The optional gh path returns the manifest as stdout, outside the fetch
    // reader's byte ceiling. Apply the same declared limit before parsing it.
    if (Buffer.byteLength(text, 'utf8') > manifestMaxBytes) {
      throw new UpdaterError('manifest-too-large', `package.json exceeds ${manifestMaxBytes} bytes`)
    }
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch (error) {
      throw new UpdaterError('manifest-invalid', `package.json at ${commit} is not valid JSON: ${messageOf(error)}`)
    }
    if (!isPlainObject(parsed)) {
      throw new UpdaterError('manifest-invalid', `package.json at ${commit} is not a JSON object`)
    }
    return parsed
  }

  async function transportFor({ repo, commit }) {
    const owner = repo?.owner
    const name = repo?.repo
    const targetCommit = String(commit ?? '').toLowerCase()
    if (typeof owner !== 'string' || typeof name !== 'string' || !/^[0-9a-f]{40}$/.test(targetCommit)) {
      throw new UpdaterError('github-unreachable', 'invalid GitHub transport coordinates')
    }
    const failures = []
    const httpsUrl = `https://github.com/${owner}/${name}.git`
    try {
      const result = await runGit(['ls-remote', httpsUrl, 'HEAD'], { timeoutMs: transportHttpsTimeoutMs, cwd })
      if (String(result?.stdout ?? '').trim() !== '') return canonicalGitHubSpec({ owner, repo: name }, targetCommit)
      failures.push('HTTPS returned no refs')
    } catch (error) {
      failures.push(`HTTPS: ${messageOf(error)}`)
    }
    // SSH is only a diagnostic probe here. pnpm 12 normalizes GitHub specs,
    // including git+ssh, to the host's HTTPS URL; handing it an SSH spec would
    // not make the install or its rollback use SSH. Users who route HTTPS
    // through SSH with Git's url.<base>.insteadOf pass the HTTPS probe above.
    let sshReachable = false
    const sshUrl = `git@github.com:${owner}/${name}.git`
    const sshEnv = process.env.GIT_SSH_COMMAND === undefined || process.env.GIT_SSH_COMMAND === ''
      ? { GIT_SSH_COMMAND: 'ssh -o BatchMode=yes -o ConnectTimeout=6' }
      : {}
    try {
      const result = await runGit(['ls-remote', sshUrl, 'HEAD'], {
        timeoutMs: transportSshTimeoutMs, cwd, env: sshEnv,
      })
      sshReachable = String(result?.stdout ?? '').trim() !== ''
      if (!sshReachable) failures.push('SSH returned no refs')
    } catch (error) {
      failures.push(`SSH: ${messageOf(error)}`)
    }
    const hint = sshReachable
      ? ' SSH is reachable directly, but DSH/pnpm resolves GitHub dependencies over HTTPS. Configure Git URL rewriting (for example: git config --global url."git@github.com:".insteadOf https://github.com/) so the HTTPS probe and pnpm use your SSH access, then retry.'
      : ' Configure GitHub HTTPS access or a Git URL rewrite before updating; no files were changed.'
    throw new UpdaterError('github-unreachable', `HTTPS GitHub transport is unavailable for ${owner}/${name} (${failures.join('; ')}).${hint}`)
  }

  return { resolveHead, readManifest, transportFor }
}

/* -------------------------------------------------------------------------- */
/* Local HTTP API                                                              */
/* -------------------------------------------------------------------------- */

const ENDPOINTS = new Set([
  'inspect',
  'list',
  'check',
  'pin/start',
  'update/start',
  'job',
  'job/approve',
  'self-status',
])

/**
 * Read a bounded request body. Returns `{ text }` or `{ tooLarge: true }`.
 * The caller has already checked method and content-type.
 */
export async function readRequestBody(req, maxBytes = MAX_BODY_BYTES) {
  const chunks = []
  let size = 0
  try {
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      size += buffer.length
      if (size > maxBytes) {
        // Drain the rest so the refusal can still be answered on the socket.
        if (typeof req.resume === 'function') req.resume()
        return { tooLarge: true }
      }
      chunks.push(buffer)
    }
  } catch (error) {
    if (error instanceof UpdaterError) throw error
    throw new ApiError('invalid-request', `request body could not be read: ${messageOf(error)}`, { status: 400 })
  }
  return { text: Buffer.concat(chunks, size).toString('utf8') }
}

function sendJson(res, status, payload) {
  if (res.destroyed || res.writableEnded) return
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(JSON.stringify(payload))
}

function sendOk(res, value) {
  sendJson(res, 200, { ok: true, value })
}

function sendError(res, status, code, message) {
  sendJson(res, status, { ok: false, error: { code, message } })
}

function endpointOf(pathname, routePath) {
  if (pathname === routePath || !pathname.startsWith(`${routePath}/`)) return undefined
  const endpoint = pathname.slice(routePath.length + 1)
  return ENDPOINTS.has(endpoint) ? endpoint : undefined
}

function normalizeError(error) {
  if (error instanceof UpdaterError || error instanceof ApiError) {
    return { status: error.status ?? 500, code: error.code ?? 'unknown', message: error.message || 'Request failed' }
  }
  if (isPlainObject(error) && typeof error.code === 'string') {
    const status = Number.isInteger(error.status) ? error.status : 500
    return { status, code: error.code, message: typeof error.message === 'string' && error.message !== '' ? error.message : 'Request failed' }
  }
  return { status: 500, code: 'internal', message: 'Internal updater error' }
}

/**
 * Build the WebServer route handler. The returned handler matches
 * `WebRoute.handler(req, res, peer)` and owns the whole response lifecycle.
 */
export function createRouteHandler({ updater, routePath = ROUTE_PATH, maxBodyBytes = MAX_BODY_BYTES, logger } = {}) {
  if (!isPlainObject(updater)) throw new TypeError('createRouteHandler requires an updater')
  return async function handler(req, res, peer) {
    try {
      // Owner only; WebServer's auth:'required' guarantees a live Peer, but
      // check explicitly so a non-owner never reaches body parsing.
      if (peer?.principal?.kind !== 'owner') {
        sendError(res, 403, 'forbidden', 'owner access required')
        return
      }
      let pathname
      try {
        pathname = new URL(String(req?.url ?? '/'), 'http://plugin-updater.invalid').pathname
      } catch (_error) {
        sendError(res, 404, 'not-found', 'unknown updater endpoint')
        return
      }
      const endpoint = endpointOf(pathname, routePath)
      if (endpoint === undefined) {
        sendError(res, 404, 'not-found', 'unknown updater endpoint')
        return
      }
      if (req.method !== 'POST') {
        res.setHeader('allow', 'POST')
        sendError(res, 405, 'method-not-allowed', 'method must be POST')
        return
      }
      const contentType = Array.isArray(req.headers?.['content-type'])
        ? req.headers['content-type'][0]
        : req.headers?.['content-type']
      const essence = String(contentType ?? '').split(';', 1)[0].trim().toLowerCase()
      if (essence !== 'application/json') {
        sendError(res, 415, 'unsupported-media-type', 'content-type must be application/json')
        return
      }
      const bodyResult = await readRequestBody(req, maxBodyBytes)
      if (bodyResult.tooLarge) {
        sendError(res, 413, 'payload-too-large', `request body exceeds ${maxBodyBytes} bytes`)
        return
      }
      let body
      try {
        body = bodyResult.text.trim() === '' ? undefined : JSON.parse(bodyResult.text)
      } catch (_error) {
        sendError(res, 400, 'invalid-request', 'request body is not valid JSON')
        return
      }
      if (!isPlainObject(body)) {
        sendError(res, 400, 'invalid-request', 'request body must be a JSON object')
        return
      }
      let value
      switch (endpoint) {
        case 'inspect':
          value = await updater.inspect(body)
          break
        case 'list':
          value = await updater.listGithubBundles(body)
          break
        case 'check':
          value = await updater.check(body)
          break
        case 'pin/start':
          value = await updater.startPin(body)
          break
        case 'update/start':
          value = await updater.startUpdate(body)
          break
        case 'job':
          value = await updater.getJob(body)
          break
        case 'job/approve':
          value = await updater.approveBuilds(body)
          break
        case 'self-status':
          value = await updater.selfStatus(body)
          break
        /* v8 ignore next 2 -- ENDPOINTS and the switch stay in lockstep */
        default:
          throw new ApiError('not-found', 'unknown updater endpoint', { status: 404 })
      }
      sendOk(res, value)
    } catch (error) {
      if (res.destroyed || res.writableEnded) return
      const normalized = normalizeError(error)
      if (normalized.status >= 500 && normalized.code === 'internal') {
        logger?.error?.('plugin-updater: request failed', error)
      }
      if (res.headersSent) {
        res.destroy()
        return
      }
      sendError(res, normalized.status, normalized.code, normalized.message)
    }
  }
}

/** Build the exact WebRoute registered with ctx.webServer. */
export function createRoute({ updater, routePath = ROUTE_PATH, maxBodyBytes = MAX_BODY_BYTES, logger } = {}) {
  return {
    kind: 'prefix',
    path: routePath,
    auth: 'required',
    handler: createRouteHandler({ updater, routePath, maxBodyBytes, logger }),
  }
}
