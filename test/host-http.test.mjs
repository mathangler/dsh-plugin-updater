import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createUpdater, SELF_NAME, UpdaterError } from '../lib/core.js'
import {
  canonicalGitHubSpec,
  createGithubClient,
  createRoute,
  createRouteHandler,
  MAX_BODY_BYTES,
  parseLsRemoteHead,
  ROUTE_PATH,
} from '../lib/host.js'
import { apply, inject, name } from '../lib/index.js'

const OLD = 'a'.repeat(40)
const NEW = 'b'.repeat(40)
const CLIENT_ID = '11111111-1111-4111-8111-111111111111'
const RUNTIME = '0.3.0-rc.4'
const OWNER = { principal: { kind: 'owner' } }

function makeReq({ method = 'POST', url = `${ROUTE_PATH}/inspect`, headers = { 'content-type': 'application/json' }, body, chunks } = {}) {
  const request = {
    method,
    url,
    headers,
    resumed: false,
    resume() { this.resumed = true },
    async *[Symbol.asyncIterator]() {
      if (chunks !== undefined) {
        for (const chunk of chunks) yield chunk
        return
      }
      if (body === undefined) return
      yield Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
    },
  }
  return request
}

function makeRes() {
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    headersSent: false,
    writableEnded: false,
    destroyed: false,
    setHeader(key, value) { this.headers[key.toLowerCase()] = value },
    end(data) {
      if (data !== undefined) this.body += String(data)
      this.headersSent = true
      this.writableEnded = true
    },
    destroy() { this.destroyed = true },
    json() { return JSON.parse(this.body) },
  }
  return res
}

async function call(handler, { method, url, headers, body, chunks, peer = OWNER } = {}) {
  const req = makeReq({ method, url, headers, body, chunks })
  const res = makeRes()
  await handler(req, res, peer)
  return { req, res, status: res.statusCode, headers: res.headers, json: res.body === '' ? undefined : res.json() }
}

function applied(extra = {}) {
  return { changed: true, application: 'applied', stage: 'install', target: 'demo', ...extra }
}

function fakeUpdater(overrides = {}) {
  const calls = []
  const methods = ['inspect', 'listGithubBundles', 'check', 'startPin', 'startUpdate', 'getJob', 'approveBuilds', 'selfStatus']
  const updater = {}
  for (const method of methods) {
    updater[method] = async (body) => {
      calls.push({ method, body })
      if (overrides[method]) return overrides[method](body)
      return { method, echo: body }
    }
  }
  return { updater, calls }
}

/* -------------------------------------------------------------------------- */
/* HTTP carrier                                                                */
/* -------------------------------------------------------------------------- */

test('createRoute declares the prefix route with required auth and POST-only JSON handling', async () => {
  const { updater, calls } = fakeUpdater()
  const route = createRoute({ updater })
  assert.equal(route.kind, 'prefix')
  assert.equal(route.path, '/plugin-updater')
  assert.equal(route.auth, 'required')
  assert.equal(typeof route.handler, 'function')
  const handler = route.handler

  const nonOwner = await call(handler, { body: { name: 'demo' }, peer: { principal: { kind: 'visitor' } } })
  assert.equal(nonOwner.status, 403)
  assert.deepEqual(nonOwner.json, { ok: false, error: { code: 'forbidden', message: 'owner access required' } })
  assert.equal(calls.length, 0)

  const noPeer = await call(handler, { body: { name: 'demo' }, peer: null })
  assert.equal(noPeer.status, 403)

  const get = await call(handler, { method: 'GET' })
  assert.equal(get.status, 405)
  assert.equal(get.headers.allow, 'POST')
  assert.equal(get.json.ok, false)
  assert.equal(get.json.error.code, 'method-not-allowed')

  const wrongType = await call(handler, { headers: { 'content-type': 'text/plain' }, body: { name: 'demo' } })
  assert.equal(wrongType.status, 415)
  assert.equal(wrongType.json.error.code, 'unsupported-media-type')

  const withCharset = await call(handler, {
    headers: { 'content-type': 'Application/JSON; charset=utf-8' }, body: { name: 'demo' },
  })
  assert.equal(withCharset.status, 200)
  assert.equal(withCharset.json.ok, true)

  const invalidJson = await call(handler, { body: '{not json' })
  assert.equal(invalidJson.status, 400)
  assert.equal(invalidJson.json.error.code, 'invalid-request')

  const arrayBody = await call(handler, { body: '[]' })
  assert.equal(arrayBody.status, 400)
  assert.equal(arrayBody.json.error.code, 'invalid-request')

  const emptyBody = await call(handler, { body: undefined })
  assert.equal(emptyBody.status, 400)
  assert.equal(emptyBody.json.error.code, 'invalid-request')

  const goodHeaders = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  }
  assert.equal(withCharset.headers['content-type'], 'application/json; charset=utf-8')
  assert.equal(withCharset.headers['cache-control'], goodHeaders['cache-control'])
  assert.equal(withCharset.headers['x-content-type-options'], 'nosniff')
})

test('route rejects oversized bodies and unknown endpoints', async () => {
  const { updater, calls } = fakeUpdater()
  const handler = createRouteHandler({ updater })
  const tooLarge = await call(handler, { chunks: [Buffer.alloc(MAX_BODY_BYTES + 1, 0x20)] })
  assert.equal(tooLarge.status, 413)
  assert.equal(tooLarge.json.error.code, 'payload-too-large')
  assert.equal(tooLarge.req.resumed, true)
  assert.equal(calls.length, 0)

  // Exactly at the ceiling is accepted as a (valid JSON whitespace) body? It is not a JSON object, so 400.
  const atLimit = await call(handler, { body: ' '.repeat(MAX_BODY_BYTES) })
  assert.equal(atLimit.status, 400)
  assert.equal(atLimit.json.error.code, 'invalid-request')

  for (const url of [`${ROUTE_PATH}`, `${ROUTE_PATH}/`, `${ROUTE_PATH}/unknown`, `/elsewhere/inspect`]) {
    const result = await call(handler, { url, body: { name: 'demo' } })
    assert.equal(result.status, 404, url)
    assert.equal(result.json.ok, false)
    assert.equal(result.json.error.code, 'not-found')
  }
  assert.equal(calls.length, 0)
})

test('route dispatches exactly the eight endpoints and wraps values in envelopes', async () => {
  const { updater, calls } = fakeUpdater()
  const handler = createRouteHandler({ updater })
  const requests = [
    ['inspect', { name: 'demo' }, 'inspect'],
    ['list', { scope: 'github' }, 'listGithubBundles'],
    ['check', { name: 'demo' }, 'check'],
    ['pin/start', { name: SELF_NAME, requestId: CLIENT_ID }, 'startPin'],
    ['update/start', { name: 'demo', expected: {} }, 'startUpdate'],
    ['job', { jobId: 'job-1' }, 'getJob'],
    ['job/approve', { jobId: 'job-1', builds: ['esbuild'] }, 'approveBuilds'],
    ['self-status', { name: SELF_NAME }, 'selfStatus'],
  ]
  for (const [endpoint, body, method] of requests) {
    const result = await call(handler, { url: `${ROUTE_PATH}/${endpoint}`, body })
    assert.equal(result.status, 200, endpoint)
    assert.equal(result.json.ok, true, endpoint)
    assert.equal(result.json.value.method, method)
    assert.deepEqual(result.json.value.echo, body)
  }
  assert.deepEqual(calls.map((entry) => entry.method), ['inspect', 'listGithubBundles', 'check', 'startPin', 'startUpdate', 'getJob', 'approveBuilds', 'selfStatus'])
})

test('route maps typed updater errors to the error envelope and internal failures to 500', async () => {
  const logs = []
  const { updater } = fakeUpdater({
    check: async () => { throw new UpdaterError('network', 'raw.githubusercontent.com returned HTTP 404') },
    approveBuilds: async () => { throw new UpdaterError('invalid-builds', 'builds must exactly match the pending build script names', { status: 400 }) },
    inspect: async () => { throw new Error('kaboom') },
  })
  const handler = createRouteHandler({ updater, logger: { error: (...args) => logs.push(args) } })

  const net = await call(handler, { url: `${ROUTE_PATH}/check`, body: { name: 'demo' } })
  assert.equal(net.status, 502)
  assert.deepEqual(net.json, { ok: false, error: { code: 'network', message: 'raw.githubusercontent.com returned HTTP 404' } })

  const builds = await call(handler, { url: `${ROUTE_PATH}/job/approve`, body: { jobId: 'x', builds: [] } })
  assert.equal(builds.status, 400)
  assert.equal(builds.json.error.code, 'invalid-builds')

  const internal = await call(handler, { body: { name: 'demo' } })
  assert.equal(internal.status, 500)
  assert.deepEqual(internal.json, { ok: false, error: { code: 'internal', message: 'Internal updater error' } })
  assert.equal(logs.length, 1)
})

/* -------------------------------------------------------------------------- */
/* Core over HTTP                                                              */
/* -------------------------------------------------------------------------- */

function coreFixture() {
  const bundle = {
    name: 'demo', version: '1.0.0', enabled: true, official: false, installed: true,
    availability: 'profile', source: `github:acme/demo#${OLD}`, removable: true, rows: [], overrides: [],
  }
  const state = { bundles: [bundle], updateCalls: [] }
  let release
  const updateGate = new Promise((resolve) => { release = resolve })
  let updated = false
  const manager = {
    async listBundles() { return state.bundles.map((item) => ({ ...item })) },
    async listVersionExemptions() { return { exemptions: {}, warnings: [] } },
    async updateBundle(name, version, options) {
      state.updateCalls.push({ name, version, options })
      await updateGate
      updated = true
      state.bundles = [{ ...bundle, version: '2.0.0', source: `github:acme/demo#${NEW}` }]
      return { from: '1.0.0', to: '2.0.0', step: 'install', result: applied({ target: 'demo' }) }
    },
    async installBundle() { throw new Error('not used') },
    async removeBundle() { throw new Error('not used') },
    async waitForInstall() { return null },
  }
  const github = {
    async resolveHead() { return { branch: 'main', commit: NEW } },
    async readManifest() {
      return { name: 'demo', version: '2.0.0', dsh: { bundle: { patch: './cordis.patch.yml' } } }
    },
  }
  const updater = createUpdater({
    pluginManager: manager,
    github,
    profileDir: undefined,
    runtimeVersion: RUNTIME,
    clock: () => 1_800_000_000_000,
    uuid: () => '00000000-0000-4000-8000-000000000001',
  })
  return { updater, state, release: () => { updated = true; release() }, wasUpdated: () => updated }
}

async function pollJob(handler, jobId, predicate) {
  for (let i = 0; i < 200; i += 1) {
    const result = await call(handler, { url: `${ROUTE_PATH}/job`, body: { jobId } })
    assert.equal(result.status, 200)
    const job = result.json.value.job
    if (predicate(job)) return job
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
  throw new Error('job did not reach expected state')
}

test('update/start returns immediately over HTTP while the update runs in the background', async () => {
  const { updater, state, release } = coreFixture()
  const handler = createRouteHandler({ updater })

  const check = await call(handler, { url: `${ROUTE_PATH}/check`, body: { name: 'demo' } })
  assert.equal(check.status, 200)
  assert.equal(check.json.value.status, 'update-available')
  const value = check.json.value
  const expected = {
    fromVersion: value.bundle.version,
    targetVersion: value.target.version,
    commit: value.target.commit,
    spec: value.target.spec,
    mode: value.mode,
  }

  // Stale start with no active job returns ok:true with started:false + check.
  const stale = await call(handler, {
    url: `${ROUTE_PATH}/update/start`,
    body: { name: 'demo', expected: { ...expected, targetVersion: '9.9.9' }, requestId: '22222222-2222-4222-8222-222222222222' },
  })
  assert.equal(stale.status, 200)
  assert.equal(stale.json.value.started, false)
  assert.equal(stale.json.value.stale, true)
  assert.equal(stale.json.value.check.status, 'update-available')
  assert.equal(state.updateCalls.length, 0)

  const start = await call(handler, {
    url: `${ROUTE_PATH}/update/start`,
    body: { name: 'demo', expected, requestId: CLIENT_ID },
  })
  assert.equal(start.status, 200)
  assert.equal(start.json.ok, true)
  assert.equal(start.json.value.started, true)
  assert.equal(start.json.value.job.requestId, CLIENT_ID)
  assert.equal(start.json.value.job.state, 'running')
  // start resolved while updateBundle is still gated
  assert.equal(state.updateCalls.length, 1)
  assert.equal(state.updateCalls[0].options.requestId, CLIENT_ID)

  // Busy for same name while active.
  const busy = await call(handler, {
    url: `${ROUTE_PATH}/update/start`,
    body: { name: 'demo', expected, requestId: '33333333-3333-4333-8333-333333333333' },
  })
  assert.equal(busy.status, 200)
  assert.equal(busy.json.value.busy, true)

  const pendingJob = await call(handler, { url: `${ROUTE_PATH}/job`, body: { jobId: start.json.value.job.id } })
  assert.equal(pendingJob.json.value.job.state, 'running')

  release()
  const done = await pollJob(handler, start.json.value.job.id, (job) => job.state === 'succeeded' || job.state === 'failed')
  assert.equal(done.state, 'succeeded')
  assert.equal(done.installedVersion, '2.0.0')
})

test('core approve/build errors and bounded self-status work through the HTTP envelope', async () => {
  // Pending builds -> invalid approval envelope via the real core.
  const bundle = {
    name: 'demo', version: '1.0.0', enabled: true, official: false, installed: true,
    availability: 'profile', source: `github:acme/demo#${OLD}`, removable: true, rows: [], overrides: [],
  }
  const state = { bundles: [bundle] }
  let first = true
  const manager = {
    async listBundles() { return state.bundles.map((item) => ({ ...item })) },
    async listVersionExemptions() { return { exemptions: {}, warnings: [] } },
    async updateBundle(name, version, options) {
      if (first) {
        first = false
        return {
          from: '1.0.0', to: '2.0.0', step: 'install',
          result: {
            changed: false, application: 'failed', stage: 'install', target: 'demo',
            error: { code: 'operation-error', diagnostic: 'build scripts blocked' },
            pendingBuilds: ['esbuild', 'native'],
          },
          restore: applied(),
        }
      }
      state.bundles = [{ ...bundle, version: '2.0.0', source: `github:acme/demo#${NEW}` }]
      return { from: '1.0.0', to: '2.0.0', step: 'install', result: applied() }
    },
    async installBundle() { throw new Error('not used') },
    async removeBundle() { throw new Error('not used') },
    async waitForInstall() { return null },
  }
  const github = {
    async resolveHead() { return { branch: 'main', commit: NEW } },
    async readManifest() { return { name: 'demo', version: '2.0.0', dsh: { bundle: { patch: './cordis.patch.yml' } } } },
  }
  const updater = createUpdater({ pluginManager: manager, github, runtimeVersion: RUNTIME })
  const handler = createRouteHandler({ updater })
  const check = await call(handler, { url: `${ROUTE_PATH}/check`, body: { name: 'demo' } })
  const v = check.json.value
  const started = await call(handler, {
    url: `${ROUTE_PATH}/update/start`,
    body: {
      name: 'demo',
      expected: { fromVersion: '1.0.0', targetVersion: '2.0.0', commit: NEW, spec: `github:acme/demo#${NEW}`, mode: 'atomic' },
      requestId: CLIENT_ID,
    },
  })
  assert.equal(started.status, 200)
  const awaiting = await pollJob(handler, started.json.value.job.id, (job) => job.state === 'awaiting-builds')
  assert.deepEqual(awaiting.pendingBuilds, ['esbuild', 'native'])
  const invalid = await call(handler, {
    url: `${ROUTE_PATH}/job/approve`, body: { jobId: awaiting.id, builds: ['esbuild'] },
  })
  assert.equal(invalid.status, 400)
  assert.equal(invalid.json.ok, false)
  assert.equal(invalid.json.error.code, 'invalid-builds')
  const approved = await call(handler, {
    url: `${ROUTE_PATH}/job/approve`, body: { jobId: awaiting.id, builds: ['native', 'esbuild'] },
  })
  assert.equal(approved.status, 200)
  assert.equal(approved.json.ok, true)
  assert.equal(approved.json.value.state, 'running')
  assert.equal(approved.json.value.requestId, CLIENT_ID)
  const done = await pollJob(handler, awaiting.id, (job) => job.state === 'succeeded')
  assert.equal(done.installedVersion, '2.0.0')
  assert.equal(v.mode, 'atomic')

  // Bounded self-status: a never-settling waitForInstall must not hang the request.
  const oldSelf = {
    name: SELF_NAME, version: '1.0.0', enabled: true, official: false, installed: true,
    availability: 'profile', source: `github:acme/${SELF_NAME}#${OLD}`, removable: true, rows: [], overrides: [],
  }
  const stuck = new Promise(() => {})
  const selfUpdater = createUpdater({
    pluginManager: {
      async listBundles() { return [oldSelf] },
      async listVersionExemptions() { return { exemptions: {}, warnings: [] } },
      async waitForInstall() { return stuck },
    },
    github,
    runtimeVersion: RUNTIME,
    selfStatusWaitMs: 25,
  })
  const selfHandler = createRouteHandler({ updater: selfUpdater })
  const begin = Date.now()
  const status = await call(selfHandler, {
    url: `${ROUTE_PATH}/self-status`,
    body: {
      name: SELF_NAME, requestId: CLIENT_ID, fromVersion: '1.0.0', toVersion: '2.0.0',
      targetCommit: NEW, startedAt: 1_800_000_000_000,
    },
  })
  const elapsed = Date.now() - begin
  assert.equal(status.status, 200)
  assert.equal(status.json.ok, true)
  assert.equal(status.json.value.status, 'in-progress')
  assert.equal(status.json.value.installedVersion, '1.0.0')
  assert.ok(elapsed < 1000, `self-status took ${elapsed}ms`)
})

/* -------------------------------------------------------------------------- */
/* Default GitHub client                                                       */
/* -------------------------------------------------------------------------- */

test('parseLsRemoteHead extracts default branch and commit', () => {
  assert.deepEqual(parseLsRemoteHead(`ref: refs/heads/main\tHEAD\n${NEW}\tHEAD\n`), { branch: 'main', commit: NEW })
  assert.deepEqual(parseLsRemoteHead(`warning: noise\r\nref: refs/heads/feature/x\tHEAD\r\n${NEW.toUpperCase()}\tHEAD\r\n`), {
    branch: 'feature/x', commit: NEW,
  })
  assert.equal(parseLsRemoteHead(`${NEW}\tHEAD\n`), undefined)
  assert.equal(parseLsRemoteHead(`ref: refs/heads/main\tHEAD\n`), undefined)
  assert.equal(parseLsRemoteHead(''), undefined)
})

test('createGithubClient resolveHead runs git ls-remote without a shell or prompts', async () => {
  const seen = []
  const client = createGithubClient({
    apiFirst: false,
    runGit: async (args, options) => {
      seen.push({ args, options })
      return { stdout: `ref: refs/heads/main\tHEAD\n${NEW}\tHEAD\n`, stderr: '' }
    },
    cwd: '/tmp/profile',
    gitTimeoutMs: 1234,
  })
  const head = await client.resolveHead({ owner: 'acme', repo: 'demo' })
  assert.deepEqual(head, { branch: 'main', commit: NEW })
  assert.deepEqual(seen[0].args, ['ls-remote', '--symref', 'https://github.com/acme/demo.git', 'HEAD'])
  assert.equal(seen[0].options.timeoutMs, 1234)
  assert.equal(seen[0].options.cwd, '/tmp/profile')

  const failing = createGithubClient({ apiFirst: false, runGit: async () => { throw new Error('network down') } })
  await assert.rejects(() => failing.resolveHead({ owner: 'acme', repo: 'demo' }), (error) => {
    assert.ok(error instanceof UpdaterError)
    assert.equal(error.code, 'github-unreachable')
    assert.match(error.message, /network down/)
    return true
  })
  const malformed = createGithubClient({ apiFirst: false, runGit: async () => ({ stdout: 'nonsense\n' }) })
  await assert.rejects(() => malformed.resolveHead({ owner: 'acme', repo: 'demo' }), (error) => error.code === 'github-unreachable')

  // Default execFile path: callback error becomes a typed github-unreachable error.
  let execOptions
  const viaExec = createGithubClient({
    apiFirst: false,
    execFileImpl: (command, args, options, callback) => {
      execOptions = { command, args, options }
      const error = Object.assign(new Error('Command failed'), { killed: true, signal: 'SIGKILL' })
      callback(error, '', '')
    },
  })
  await assert.rejects(() => viaExec.resolveHead({ owner: 'acme', repo: 'demo' }), (error) => {
    assert.equal(error.code, 'github-unreachable')
    assert.match(error.message, /timed out/)
    return true
  })
  assert.equal(execOptions.command, 'git')
  assert.equal(execOptions.options.shell, false)
  assert.equal(execOptions.options.env.GIT_TERMINAL_PROMPT, '0')
  assert.equal(execOptions.options.env.GIT_ASKPASS, '')
  assert.equal(execOptions.options.env.SSH_ASKPASS, '')
  assert.equal(execOptions.options.env.SSH_ASKPASS_REQUIRE, 'never')
})

test('resolveHead prefers the one-request public GitHub REST API and falls back to git', async () => {
  const requests = []
  const apiClient = createGithubClient({
    fetchImpl: async (url, init) => {
      requests.push({ url, init })
      return new Response(JSON.stringify({ sha: NEW.toUpperCase() }), { status: 200 })
    },
    runGit: async () => { throw new Error('git should not run after an API answer') },
  })
  assert.deepEqual(await apiClient.resolveHead({ owner: 'acme', repo: 'demo' }), { branch: 'HEAD', commit: NEW })
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, 'https://api.github.com/repos/acme/demo/commits/HEAD')
  assert.equal(requests[0].init.headers.accept, 'application/vnd.github+json')
  assert.equal(requests[0].init.headers['user-agent'], 'dsh-plugin-updater')
  assert.equal(requests[0].init.signal instanceof AbortSignal, true)

  const calls = []
  const fallback = createGithubClient({
    fetchImpl: async () => new Response(JSON.stringify({ message: 'API rate limit exceeded' }), { status: 403 }),
    runGit: async (args) => {
      calls.push(args)
      return { stdout: `ref: refs/heads/main\tHEAD\n${OLD}\tHEAD\n`, stderr: '' }
    },
  })
  assert.deepEqual(await fallback.resolveHead({ owner: 'acme', repo: 'demo' }), { branch: 'main', commit: OLD })
  assert.equal(calls.length, 1)

  const bothFail = createGithubClient({
    fetchImpl: async () => new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 }),
    runGit: async () => { throw new Error('HTTPS connect timeout') },
  })
  await assert.rejects(() => bothFail.resolveHead({ owner: 'acme', repo: 'demo' }), (error) => {
    assert.equal(error.code, 'github-unreachable')
    assert.match(error.message, /GitHub API returned HTTP 404: Not Found/)
    assert.match(error.message, /git fallback: HTTPS connect timeout/)
    return true
  })

  const malformedApi = createGithubClient({
    fetchImpl: async () => new Response(JSON.stringify({ sha: 'not-a-commit' }), { status: 200 }),
    runGit: async () => ({ stdout: `ref: refs/heads/main\tHEAD\n${OLD}\tHEAD\n` }),
  })
  assert.equal((await malformedApi.resolveHead({ owner: 'acme', repo: 'demo' })).commit, OLD)
})

test('optional gh api transport is preferred for HEAD and manifest, with full public fallback', async () => {
  const ghCalls = []
  let fetched = 0
  let gitRan = 0
  const manifest = { name: 'demo', version: '2.0.0', dsh: { bundle: { patch: './cordis.patch.yml' } } }
  const client = createGithubClient({
    enableGh: true,
    runGh: async (args, options) => {
      ghCalls.push({ args, options })
      if (args[0] === 'repos/acme/demo/commits/HEAD') return { stdout: JSON.stringify({ sha: NEW }) }
      return { stdout: JSON.stringify(manifest) }
    },
    fetchImpl: async () => { fetched += 1; return new Response('{}', { status: 200 }) },
    runGit: async () => { gitRan += 1; return { stdout: '' } },
  })
  assert.deepEqual(await client.resolveHead({ owner: 'acme', repo: 'demo' }), { branch: 'HEAD', commit: NEW })
  assert.deepEqual(await client.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }), manifest)
  assert.equal(ghCalls.length, 2)
  assert.deepEqual(ghCalls[0].args, ['repos/acme/demo/commits/HEAD'])
  assert.deepEqual(ghCalls[1].args, [
    '-H', 'Accept: application/vnd.github.raw+json',
    `repos/acme/demo/contents/package.json?ref=${NEW}`,
  ])
  assert.equal(fetched, 0)
  assert.equal(gitRan, 0)

  let apiFetched = 0
  const fallback = createGithubClient({
    enableGh: true,
    runGh: async () => { throw new UpdaterError('github-unreachable', 'gh is not logged in') },
    fetchImpl: async (url) => {
      apiFetched += 1
      if (url.includes('/commits/HEAD')) return new Response(JSON.stringify({ sha: OLD }), { status: 200 })
      return new Response(JSON.stringify(manifest), { status: 200 })
    },
    runGit: async () => { throw new Error('git should not be needed when the public API works') },
  })
  assert.equal((await fallback.resolveHead({ owner: 'acme', repo: 'demo' })).commit, OLD)
  assert.deepEqual(await fallback.readManifest({ owner: 'acme', repo: 'demo', commit: OLD }), manifest)
  assert.equal(apiFetched, 2) // HEAD API + raw manifest
})

test('transportFor requires HTTPS, returns only canonical github:, and explains SSH URL rewriting', async () => {
  const canonical = canonicalGitHubSpec({ owner: 'acme', repo: 'demo' }, NEW)
  assert.equal(canonical, `github:acme/demo#${NEW}`)

  const httpsCalls = []
  const overHttps = createGithubClient({
    runGit: async (args, options) => {
      httpsCalls.push({ args, options })
      return { stdout: `${NEW}\tHEAD\n` }
    },
  })
  assert.equal(await overHttps.transportFor({ repo: { owner: 'acme', repo: 'demo' }, commit: NEW }), canonical)
  assert.equal(httpsCalls.length, 1)
  assert.deepEqual(httpsCalls[0].args, ['ls-remote', 'https://github.com/acme/demo.git', 'HEAD'])

  const probes = []
  const overSsh = createGithubClient({
    transportHttpsTimeoutMs: 4321,
    transportSshTimeoutMs: 8765,
    runGit: async (args, options) => {
      probes.push({ args, options })
      if (args[1].startsWith('https://')) throw new UpdaterError('github-unreachable', 'timed out after 4321ms')
      return { stdout: `${NEW}\tHEAD\n` }
    },
  })
  await assert.rejects(
    () => overSsh.transportFor({ repo: { owner: 'acme', repo: 'demo' }, commit: NEW.toUpperCase() }),
    (error) => {
      assert.equal(error.code, 'github-unreachable')
      assert.match(error.message, /HTTPS GitHub transport is unavailable/)
      assert.match(error.message, /SSH is reachable directly/)
      assert.match(error.message, /insteadOf https:\/\/github\.com\//)
      assert.doesNotMatch(error.message, /git\+ssh:\/\/[^ ]+#/)
      return true
    },
  )
  assert.equal(probes.length, 2)
  assert.equal(probes[0].options.timeoutMs, 4321)
  assert.deepEqual(probes[1].args, ['ls-remote', 'git@github.com:acme/demo.git', 'HEAD'])
  assert.equal(probes[1].options.timeoutMs, 8765)
  if (!process.env.GIT_SSH_COMMAND) assert.match(probes[1].options.env.GIT_SSH_COMMAND, /BatchMode=yes/)

  const neither = createGithubClient({
    runGit: async (args) => {
      if (args[1].startsWith('https://')) throw new UpdaterError('github-unreachable', 'HTTPS timed out')
      throw new UpdaterError('github-unreachable', 'SSH refused')
    },
  })
  await assert.rejects(() => neither.transportFor({ repo: { owner: 'acme', repo: 'demo' }, commit: NEW }), (error) => {
    assert.equal(error.code, 'github-unreachable')
    assert.match(error.message, /HTTPS GitHub transport is unavailable/)
    assert.match(error.message, /HTTPS timed out/)
    assert.match(error.message, /SSH refused/)
    return true
  })
})

test('optional gh manifest path also enforces the manifest byte ceiling', async () => {
  let fetched = 0
  const client = createGithubClient({
    enableGh: true,
    manifestMaxBytes: 128,
    runGh: async () => ({ stdout: JSON.stringify({ name: 'demo', version: '2.0.0', pad: 'x'.repeat(1024) }) }),
    fetchImpl: async () => {
      fetched += 1
      return new Response('{}', { status: 200 })
    },
  })
  await assert.rejects(
    () => client.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }),
    (error) => error.code === 'manifest-too-large' && /128 bytes/.test(error.message),
  )
  assert.equal(fetched, 0, 'an oversized gh response must not be retried through fetch')
})

test('createGithubClient readManifest fetches raw package.json at the full commit and bounds size/time', async () => {
  const manifest = { name: 'demo', version: '2.0.0', dsh: { bundle: { patch: './cordis.patch.yml' } } }
  const requests = []
  const client = createGithubClient({
    fetchImpl: async (url, init) => {
      requests.push({ url, init })
      return new Response(JSON.stringify(manifest), { status: 200, headers: { 'content-type': 'application/json' } })
    },
  })
  const result = await client.readManifest({ owner: 'acme', repo: 'demo', commit: NEW })
  assert.deepEqual(result, manifest)
  assert.equal(requests[0].url, `https://raw.githubusercontent.com/acme/demo/${NEW}/package.json`)
  assert.equal(requests[0].init.method, 'GET')
  assert.equal(requests[0].init.redirect, 'follow')
  assert.equal(requests[0].init.signal instanceof AbortSignal, true)

  const fallbackRequests = []
  const fallbackClient = createGithubClient({
    fetchImpl: async (url, init) => {
      fallbackRequests.push({ url, init })
      if (url.startsWith('https://raw.githubusercontent.com/')) return new Response('temporary upstream failure', { status: 502 })
      return new Response(JSON.stringify(manifest), { status: 200 })
    },
  })
  assert.deepEqual(await fallbackClient.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }), manifest)
  assert.equal(fallbackRequests.length, 2)
  assert.equal(fallbackRequests[0].url, `https://raw.githubusercontent.com/acme/demo/${NEW}/package.json`)
  assert.equal(fallbackRequests[1].url, `https://api.github.com/repos/acme/demo/contents/package.json?ref=${NEW}`)
  assert.equal(fallbackRequests[1].init.headers.accept, 'application/vnd.github.raw+json')
  assert.equal(fallbackRequests[1].init.headers['user-agent'], 'dsh-plugin-updater')

  // Streaming size bound (no reliance on content-length).
  const limited = createGithubClient({
    manifestMaxBytes: 32,
    fetchImpl: async () => new Response('x'.repeat(100), { status: 200 }),
  })
  await assert.rejects(() => limited.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }), (error) => error.code === 'manifest-too-large')

  // Declared content-length above the ceiling is refused before reading the body.
  const declared = createGithubClient({
    manifestMaxBytes: 32,
    fetchImpl: async () => new Response('{}', { status: 200, headers: { 'content-length': '1000' } }),
  })
  await assert.rejects(() => declared.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }), (error) => error.code === 'manifest-too-large')

  const notFound = createGithubClient({ fetchImpl: async () => new Response('missing', { status: 404 }) })
  await assert.rejects(() => notFound.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }), (error) => {
    assert.equal(error.code, 'network')
    assert.match(error.message, /HTTP 404/)
    return true
  })

  const badJson = createGithubClient({ fetchImpl: async () => new Response('{bad', { status: 200 }) })
  await assert.rejects(() => badJson.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }), (error) => error.code === 'manifest-invalid')

  const arrayJson = createGithubClient({ fetchImpl: async () => new Response('[]', { status: 200 }) })
  await assert.rejects(() => arrayJson.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }), (error) => error.code === 'manifest-invalid')

  const networkFail = createGithubClient({ fetchImpl: async () => { throw new Error('ECONNRESET') } })
  await assert.rejects(() => networkFail.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }), (error) => {
    assert.equal(error.code, 'network')
    assert.match(error.message, /ECONNRESET/)
    return true
  })

  // Timeout aborts the fetch and becomes a network error.
  const slow = createGithubClient({
    manifestTimeoutMs: 20,
    fetchImpl: (url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
    }),
  })
  await assert.rejects(() => slow.readManifest({ owner: 'acme', repo: 'demo', commit: NEW }), (error) => {
    assert.equal(error.code, 'network')
    assert.match(error.message, /timed out/)
    return true
  })

  await assert.rejects(() => client.readManifest({ owner: 'acme', repo: 'demo', commit: 'main' }), (error) => error.code === 'manifest-invalid')
})

/* -------------------------------------------------------------------------- */
/* Cordis entry                                                                */
/* -------------------------------------------------------------------------- */

test('Host module replacements share the live update job registry and ordering', async () => {
  const sharedState = {
    jobs: new Map(), pinJobs: new Map(), startingUpdates: new Map(),
    startingPins: new Map(), sequence: 0,
  }
  const github = {
    async resolveHead() { return { branch: 'HEAD', commit: OLD } },
    async readManifest() { return {} },
  }
  const first = createUpdater({ github, sharedState })
  const second = createUpdater({ github, sharedState })
  assert.equal(first._internal.jobs, sharedState.jobs)
  assert.equal(second._internal.jobs, sharedState.jobs)
  assert.equal(first._internal.pinJobs, sharedState.pinJobs)
  assert.equal(second._internal.pinJobs, sharedState.pinJobs)
  assert.equal(first._internal.startingUpdates, sharedState.startingUpdates)
  assert.equal(second._internal.startingPins, sharedState.startingPins)

  sharedState.sequence = 41
  assert.equal(first._internal.nextSequence(), 42)
  assert.equal(second._internal.nextSequence(), 43)
  assert.equal(sharedState.sequence, 43)

  const job = {
    id: 'job-shared', name: 'dsh-token-stats', requestId: 'request-shared',
    mode: 'migrate', fromVersion: '0.12.1', toVersion: '0.12.2',
    targetCommit: NEW, targetSpec: `github:acme/dsh-token-stats#${NEW}`,
    enabled: true, state: 'running', phase: 'installing', startedAt: 100, _seq: 42,
  }
  sharedState.jobs.set(job.id, job)
  assert.equal(first.getJob({ jobId: job.id }).job.id, job.id)
  assert.equal(second.getJob({ jobId: job.id }).job.phase, 'installing')

  const isolated = createUpdater({ github })
  assert.notEqual(isolated._internal.jobs, sharedState.jobs)
  assert.equal(isolated.getJob({ jobId: job.id }).job, null)
})

test('index.js apply registers the owner route and manager event listener', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-updater-index-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const installAnchor = join(dir, 'dsh-package.json')
  await writeFile(installAnchor, JSON.stringify({ name: '@deepseek-ai/dsh', version: RUNTIME }), 'utf8')
  const bundle = {
    name: SELF_NAME, version: '1.0.0', enabled: true, official: false, installed: true,
    availability: 'profile', source: `github:acme/${SELF_NAME}#${OLD}`, removable: true, rows: [], overrides: [],
  }
  const manager = {
    async listBundles() { return [bundle] },
    async listVersionExemptions() { return { exemptions: {}, warnings: [] } },
  }
  const profile = { dir, installAnchor, name: 'web' }
  const state = { registered: [], events: {}, effects: [], disposers: [] }
  const ctx = {
    get(key) {
      if (key === 'pluginManager') return manager
      if (key === 'profileContext') return profile
      return undefined
    },
    webServer: {
      register(route) {
        state.registered.push(route)
        return () => { state.disposed = true }
      },
    },
    effect(callback, label) {
      state.effects.push(label)
      const disposer = callback()
      if (typeof disposer === 'function') state.disposers.push(disposer)
    },
    on(event, listener) {
      state.events[event] = listener
      return () => { delete state.events[event] }
    },
    logger: { error() {} },
  }
  assert.equal(name, 'plugin-updater')
  assert.deepEqual(inject, ['webServer'])
  apply(ctx)
  assert.equal(state.registered.length, 1)
  const route = state.registered[0]
  assert.equal(route.kind, 'prefix')
  assert.equal(route.path, ROUTE_PATH)
  assert.equal(route.auth, 'required')
  assert.equal(typeof route.handler, 'function')
  assert.equal(typeof state.events['plugin-manager/update-state'], 'function')
  assert.ok(state.effects.some((label) => /local HTTP API/.test(label)))
  assert.ok(state.effects.some((label) => /update progress/.test(label)))

  // The local inspect path works through the registered route without any GitHub request.
  const res = await call(route.handler, { url: `${ROUTE_PATH}/inspect`, body: { name: SELF_NAME } })
  assert.equal(res.status, 200)
  assert.equal(res.json.ok, true)
  assert.equal(res.json.value.supported, true)
  assert.equal(res.json.value.self, true)
  assert.equal(res.json.value.bundle.mode, 'pinned')
  assert.equal(res.json.value.bundle.commit, OLD)
  assert.equal(res.json.value.bundle.source, `github:acme/${SELF_NAME}#${OLD}`)
})
