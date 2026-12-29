/**
 * Host-side update state machine for dsh-plugin-updater.
 *
 * This module is intentionally free of Cordis and HTTP dependencies: every
 * external fact (GitHub access, pluginManager, profile directory, runtime
 * version, clock) is injected so the workflows can be tested directly.
 */
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import semver from 'semver'
import { parse as parseYaml } from 'yaml'

/** The updater's own package name; self-updates have a dedicated recovery path. */
export const SELF_NAME = 'dsh-plugin-updater'

/** Terminal jobs stay addressable for at least this long after finishing. */
export const DEFAULT_JOB_RETENTION_MS = 30 * 60 * 1000

/** Upper bound on one self-status wait for a background install to settle. */
export const DEFAULT_SELF_STATUS_WAIT_MS = 150

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COMMIT_PATTERN = /^[0-9a-fA-F]{40}$/
const FULL_COMMIT_PATTERN = /^[0-9a-fA-F]{40}$/

const LOOKUP_ERROR_CODES = new Set([
  'network', 'github-unreachable', 'manifest-too-large', 'manifest-invalid', 'manager-unavailable', 'unknown',
])

/** An error carrying the API error code and HTTP status for the envelope. */
export class UpdaterError extends Error {
  constructor(code, message, { status, details } = {}) {
    super(message)
    this.name = 'UpdaterError'
    this.code = code
    this.status = status ?? statusForCode(code)
    if (details !== undefined) this.details = details
  }
}

/** An error thrown by the HTTP layer or request validation. */
export class ApiError extends UpdaterError {}

function statusForCode(code) {
  switch (code) {
    case 'invalid-request':
    case 'invalid-request-id':
    case 'invalid-builds':
      return 400
    case 'forbidden':
      return 403
    case 'job-not-found':
    case 'not-found':
      return 404
    case 'method-not-allowed':
      return 405
    case 'invalid-state':
    case 'old-commit-unavailable':
      return 409
    case 'payload-too-large':
      return 413
    case 'unsupported-media-type':
      return 415
    case 'network':
    case 'github-unreachable':
    case 'manifest-too-large':
    case 'manifest-invalid':
      return 502
    case 'manager-unavailable':
      return 503
    default:
      return 500
  }
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key)
}

function messageOf(error) {
  if (error instanceof Error && error.message !== '') return error.message
  if (typeof error === 'string') return error
  try { return String(error) } catch (_error) { return 'unknown error' }
}

function validateUuid(value) {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new UpdaterError('invalid-request-id', 'requestId must be a UUID')
  }
  return value
}

function requireBodyObject(body) {
  if (!isPlainObject(body)) throw new UpdaterError('invalid-request', 'request body must be a JSON object')
  return body
}

function requireString(value, field) {
  if (typeof value !== 'string' || value === '') {
    throw new UpdaterError('invalid-request', `${field} must be a non-empty string`)
  }
  return value
}

function sortedUniqueBuilds(value) {
  if (!Array.isArray(value)) return undefined
  const seen = new Set()
  for (const item of value) {
    if (typeof item !== 'string' || item === '') return undefined
    seen.add(item)
  }
  return [...seen].sort()
}

function pendingBuildNames(result) {
  if (!isPlainObject(result) || !Array.isArray(result.pendingBuilds)) return []
  const names = []
  const seen = new Set()
  for (const item of result.pendingBuilds) {
    if (typeof item === 'string' && item !== '' && !seen.has(item)) {
      seen.add(item)
      names.push(item)
    }
  }
  return names
}

function isSuccessApplication(application) {
  return application === 'applied' || application === 'restart-required'
}

const MAX_JOB_OUTPUT = 64 * 1000

function failedChange(change) {
  return isPlainObject(change)
    && (change.application === 'failed' || change.application === 'cancelled')
}

function failureOutputOf(change) {
  if (!failedChange(change) || !isPlainObject(change.packageResult)) return undefined
  const output = change.packageResult.output
  if (typeof output !== 'string' || output.trim() === '') return undefined
  return output.length > MAX_JOB_OUTPUT ? output.slice(0, MAX_JOB_OUTPUT) + '\n…' : output
}

function updateFailureOutput(outcome) {
  if (!isPlainObject(outcome)) return undefined
  return failureOutputOf(outcome.result) ?? failureOutputOf(outcome.restore)
}

function shortValue(value) {
  if (value === undefined) return 'undefined'
  if (typeof value === 'string') return value
  try { return JSON.stringify(value) } catch (_error) { return String(value) }
}

/* -------------------------------------------------------------------------- */
/* Source parsing and bundle summaries                                         */
/* -------------------------------------------------------------------------- */

/**
 * Parse the narrow supported source grammar:
 *   github:owner/repo
 *   github:owner/repo#<40 hex>
 * @param {unknown} source
 * @returns {{mode:'rolling'|'pinned', repo:{owner:string,repo:string}, commit?:string, source:string}|undefined}
 */
export function parseBundleSource(source) {
  if (typeof source !== 'string') return undefined
  const pinned = /^github:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#([0-9a-fA-F]{40})$/.exec(source)
  if (pinned !== null) {
    const [, owner, repo, commit] = pinned
    if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return undefined
    return { mode: 'pinned', repo: { owner, repo }, commit: commit.toLowerCase(), source }
  }
  const rolling = /^github:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(source)
  if (rolling !== null) {
    const [, owner, repo] = rolling
    if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return undefined
    return { mode: 'rolling', repo: { owner, repo }, source }
  }
  return undefined
}

function sameRepo(a, b) {
  return typeof a?.owner === 'string' && typeof b?.owner === 'string'
    && a.owner.toLowerCase() === b.owner.toLowerCase()
    && String(a.repo).toLowerCase() === String(b.repo).toLowerCase()
}

function pinnedSpec(repo, commit) {
  return `github:${repo.owner}/${repo.repo}#${String(commit).toLowerCase()}`
}

/** Only the canonical pinned github: spec is passed to DSH. */
function validTransportSpec(spec, repo, commit) {
  return spec === pinnedSpec(repo, commit)
}

function isSourcePinnedTo(source, commit) {
  const parsed = parseBundleSource(source)
  return parsed !== undefined && parsed.mode === 'pinned' && parsed.commit === String(commit).toLowerCase()
}

function targetFields(commit, branch, version) {
  const target = { commit, branch }
  if (typeof version === 'string') target.version = version
  return target
}

function blocked(bundle, code, { detail, target, requirements } = {}) {
  const response = { status: 'blocked', bundle, code }
  if (typeof detail === 'string' && detail !== '') response.detail = detail
  if (isPlainObject(target)) {
    const clean = {}
    if (typeof target.version === 'string') clean.version = target.version
    if (typeof target.commit === 'string') clean.commit = target.commit
    if (typeof target.branch === 'string') clean.branch = target.branch
    if (Object.keys(clean).length > 0) response.target = clean
  }
  if (isPlainObject(requirements) && Object.keys(requirements).length > 0) response.requirements = requirements
  return response
}

/* -------------------------------------------------------------------------- */
/* DSH compatibility                                                           */
/* -------------------------------------------------------------------------- */

class ManifestMalformed extends Error {
  constructor(message) {
    super(message)
    this.name = 'ManifestMalformed'
  }
}

class HostVersionUnavailable extends Error {
  constructor(message) {
    super(message)
    this.name = 'HostVersionUnavailable'
  }
}

function satisfiesDshRange(runtimeVersion, range) {
  if (typeof range !== 'string' || range.trim() === '') return false
  try {
    return semver.satisfies(runtimeVersion, range, { includePrerelease: true }) === true
  } catch (_error) {
    return false
  }
}

/**
 * DSH's declared-requirement rule:
 * - own `engines.dsh`, when present, decides alone;
 * - otherwise every `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peer range must match;
 * - `workspace:^`, `workspace:~`, `workspace:*` are accepted for peers only.
 * Malformed containers/values throw ManifestMalformed; empty/invalid range
 * strings are unmet requirements rather than crashes.
 */
export function evaluateDshRequirements(manifest, runtimeVersion) {
  const needRuntime = () => {
    if (typeof runtimeVersion !== 'string' || semver.valid(runtimeVersion) === null) {
      throw new HostVersionUnavailable('running DSH version is unavailable')
    }
  }
  let engines = {}
  if (hasOwn(manifest, 'engines')) {
    if (!isPlainObject(manifest.engines)) throw new ManifestMalformed('Plugin manifest engines must be an object')
    engines = manifest.engines
  }
  if (hasOwn(engines, 'dsh')) {
    const range = engines.dsh
    if (typeof range !== 'string') throw new ManifestMalformed('Plugin manifest engines.dsh must be a string')
    needRuntime()
    return satisfiesDshRange(runtimeVersion, range) ? {} : { 'engines.dsh': range }
  }
  if (!hasOwn(manifest, 'peerDependencies')) return {}
  if (!isPlainObject(manifest.peerDependencies)) {
    throw new ManifestMalformed('Plugin manifest peerDependencies must be an object')
  }
  const requirements = {}
  for (const [name, range] of Object.entries(manifest.peerDependencies)) {
    if (name !== '@deepseek-ai/dsh' && !name.startsWith('@deepseek-ai/dsh-')) continue
    if (typeof range !== 'string') {
      throw new ManifestMalformed(`Plugin manifest peerDependencies[${JSON.stringify(name)}] must be a string`)
    }
    needRuntime()
    const effective = range === 'workspace:^' || range === 'workspace:~' || range === 'workspace:*'
      ? runtimeVersion
      : range
    if (!satisfiesDshRange(runtimeVersion, effective)) requirements[name] = range
  }
  return requirements
}

async function compatibilityFor(manager, manifest, runtimeVersion) {
  const requirements = evaluateDshRequirements(manifest, runtimeVersion)
  if (Object.keys(requirements).length === 0) return {}
  let exemptions = {}
  if (typeof manager.listVersionExemptions === 'function') {
    let data
    try {
      data = await manager.listVersionExemptions()
    } catch (error) {
      throw new UpdaterError('manager-unavailable', `Could not read version exemptions: ${messageOf(error)}`)
    }
    if (isPlainObject(data) && isPlainObject(data.exemptions)) exemptions = data.exemptions
  }
  const key = `${manifest.name}@${manifest.version}`
  const allowed = hasOwn(exemptions, key) ? exemptions[key] : undefined
  if (Array.isArray(allowed) && allowed.includes(runtimeVersion)) return {}
  return requirements
}

/* -------------------------------------------------------------------------- */
/* Lockfile recovery                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Parse a resolved pnpm tarball URL pointing at a GitHub commit:
 * codeload.github.com/<owner>/<repo>/{tar.gz,legacy.tar.gz,zip}/<40hex>
 * github.com/<owner>/<repo>/archive/<40hex>.{tar.gz,zip}
 */
export function parseGitHubTarballUrl(url) {
  let parsed
  try { parsed = new URL(url) } catch (_error) { return undefined }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined
  const host = parsed.hostname.toLowerCase()
  const segments = parsed.pathname.split('/').filter(Boolean).map((segment) => {
    try { return decodeURIComponent(segment) } catch (_error) { return segment }
  })
  let owner
  let repo
  let commit
  if (host === 'codeload.github.com') {
    if (segments.length !== 4) return undefined
    ;[owner, repo, , commit] = segments
    const kind = segments[2]
    if (kind !== 'tar.gz' && kind !== 'legacy.tar.gz' && kind !== 'zip') return undefined
  } else if (host === 'github.com') {
    if (segments.length !== 4) return undefined
    ;[owner, repo, , commit] = segments
    if (segments[2] !== 'archive') return undefined
    const match = /^(.+)\.(?:tar\.gz|zip)$/.exec(segments[3])
    if (match === null) return undefined
    commit = match[1]
  } else {
    return undefined
  }
  if (typeof owner !== 'string' || typeof repo !== 'string' || typeof commit !== 'string') return undefined
  if (!FULL_COMMIT_PATTERN.test(commit)) return undefined
  return { repo: { owner, repo }, commit: commit.toLowerCase() }
}

function lockFailure(detail) {
  return { ok: false, detail }
}

/**
 * Verify that a rolling profile installation can be recovered to a pinned
 * commit from `<profileDir>/pnpm-lock.yaml` and return that commit.
 */
export async function readLockfileRecovery({ profileDir, name, source, installedVersion, repo }) {
  if (typeof profileDir !== 'string' || profileDir === '') return lockFailure('profile directory is unavailable')
  let text
  try {
    text = await readFile(join(profileDir, 'pnpm-lock.yaml'), 'utf8')
  } catch (error) {
    return lockFailure(`cannot read pnpm-lock.yaml: ${messageOf(error)}`)
  }
  let lock
  try {
    lock = parseYaml(text)
  } catch (error) {
    return lockFailure(`cannot parse pnpm-lock.yaml: ${messageOf(error)}`)
  }
  if (!isPlainObject(lock)) return lockFailure('pnpm-lock.yaml is not a mapping')

  const records = []
  if (isPlainObject(lock.importers)) {
    for (const [importerId, importer] of Object.entries(lock.importers)) {
      if (!isPlainObject(importer)) continue
      for (const group of ['dependencies', 'devDependencies', 'optionalDependencies']) {
        const dependencies = importer[group]
        if (isPlainObject(dependencies) && hasOwn(dependencies, name)) {
          records.push({ importerId, group, dep: dependencies[name] })
        }
      }
    }
  }
  if (records.length === 0) return lockFailure(`pnpm-lock.yaml has no importer dependency named ${name}`)
  if (records.length > 1) return lockFailure(`pnpm-lock.yaml lists ${name} more than once as a direct dependency`)
  const dep = records[0].dep
  if (!isPlainObject(dep)) return lockFailure(`lockfile dependency record for ${name} is malformed`)
  if (dep.specifier !== source) {
    return lockFailure(`lockfile specifier ${JSON.stringify(dep.specifier)} does not match rolling source ${JSON.stringify(source)}`)
  }
  if (!isPlainObject(lock.packages)) return lockFailure('pnpm-lock.yaml has no packages section')
  const packages = lock.packages

  let record
  let recordKey
  if (typeof dep.version === 'string' && hasOwn(packages, `${name}@${dep.version}`)) {
    recordKey = `${name}@${dep.version}`
    record = packages[recordKey]
  }
  if (record === undefined && typeof dep.version === 'string') {
    const keys = Object.keys(packages).filter((key) => {
      if (!key.startsWith(`${name}@`)) return false
      const candidate = packages[key]
      if (!isPlainObject(candidate)) return false
      if (key === `${name}@${dep.version}`) return true
      const resolution = isPlainObject(candidate.resolution) ? candidate.resolution : undefined
      return resolution !== undefined && resolution.tarball === dep.version
    })
    if (keys.length > 1) return lockFailure(`pnpm-lock.yaml has ambiguous package records for ${name}`)
    if (keys.length === 1) {
      recordKey = keys[0]
      record = packages[recordKey]
    }
  }
  if (!isPlainObject(record)) return lockFailure(`pnpm-lock.yaml has no matching package record for ${name}`)

  const resolution = isPlainObject(record.resolution) ? record.resolution : undefined
  const tarballs = []
  if (typeof dep.version === 'string' && /^https?:\/\//i.test(dep.version)) tarballs.push(dep.version)
  if (resolution !== undefined && typeof resolution.tarball === 'string') {
    if (!tarballs.includes(resolution.tarball)) tarballs.push(resolution.tarball)
  }
  if (tarballs.length === 0) return lockFailure(`lockfile package record for ${name} has no resolved tarball URL`)

  let commit
  for (const url of tarballs) {
    const parsed = parseGitHubTarballUrl(url)
    if (parsed === undefined) return lockFailure(`resolved tarball is not a GitHub commit tarball: ${url}`)
    if (!sameRepo(parsed.repo, repo)) {
      return lockFailure(`resolved tarball points at ${parsed.repo.owner}/${parsed.repo.repo}, expected ${repo.owner}/${repo.repo}`)
    }
    if (commit !== undefined && commit !== parsed.commit) {
      return lockFailure('lockfile tarball URLs disagree on the commit')
    }
    commit = parsed.commit
  }
  if (commit === undefined) return lockFailure('lockfile entry pins no commit')
  if (record.version !== installedVersion) {
    return lockFailure(`lockfile package version ${JSON.stringify(record.version)} does not equal installed version ${JSON.stringify(installedVersion)}`)
  }
  return { ok: true, commit, recordKey }
}

/* -------------------------------------------------------------------------- */
/* Updater state machine                                                       */
/* -------------------------------------------------------------------------- */

function errorFromResult(result, fallback) {
  const error = isPlainObject(result) && isPlainObject(result.error) ? result.error : undefined
  if (error !== undefined) {
    const code = typeof error.code === 'string' && error.code !== '' ? error.code : fallback.code
    const fallbackMessage = fallback.message
    let message = fallbackMessage
    if (typeof error.diagnostic === 'string' && error.diagnostic.trim() !== '') message = error.diagnostic.trim()
    else if (typeof error.message === 'string' && error.message.trim() !== '') message = error.message.trim()
    let detail
    if (Array.isArray(error.incompatible) && error.incompatible.length > 0) {
      detail = `incompatible: ${error.incompatible.map((item) => `${item.name}@${item.version}`).join(', ')}`
    }
    if (Array.isArray(error.platforms) && error.platforms.length > 0) {
      detail = `${detail === undefined ? '' : `${detail}; `}platforms: ${error.platforms.join(', ')}`
    }
    return { code, message, ...(detail === undefined ? {} : { detail }) }
  }
  if (isPlainObject(result) && isPlainObject(result.packageResult)
    && typeof result.packageResult.kind === 'string' && result.packageResult.kind !== '') {
    return { ...fallback, detail: `package manager failure: ${result.packageResult.kind}` }
  }
  return { ...fallback }
}

function errorFromException(error, fallbackCode) {
  const code = isPlainObject(error) && typeof error.code === 'string' && error.code !== ''
    ? error.code
    : fallbackCode
  return { code, message: messageOf(error) }
}

function normalizeJobError(error) {
  const candidate = isPlainObject(error) ? error : {}
  const code = typeof candidate.code === 'string' && candidate.code !== '' ? candidate.code : 'unknown'
  const message = typeof candidate.message === 'string' && candidate.message !== ''
    ? candidate.message
    : (typeof candidate.detail === 'string' && candidate.detail !== '' ? candidate.detail : 'Update failed')
  const normalized = { code, message }
  if (typeof candidate.detail === 'string' && candidate.detail !== '') normalized.detail = candidate.detail
  return normalized
}

function lookupError(error, fallbackCode) {
  if (error instanceof UpdaterError && LOOKUP_ERROR_CODES.has(error.code)) return error
  if (isPlainObject(error) && typeof error.code === 'string' && LOOKUP_ERROR_CODES.has(error.code)) {
    return new UpdaterError(error.code, messageOf(error))
  }
  return new UpdaterError(fallbackCode, messageOf(error))
}

/**
 * @param {object} options
 * @param {() => object|undefined} [options.getPluginManager]
 * @param {object} [options.pluginManager]
 * @param {{resolveHead:Function, readManifest:Function}} options.github
 * @param {string|(()=>string|undefined)} [options.profileDir]
 * @param {string|(()=>string|undefined)} [options.runtimeVersion]
 * @param {() => number} [options.clock]
 * @param {() => string} [options.uuid]
 * @param {number} [options.jobRetentionMs]
 * @param {number} [options.selfStatusWaitMs]
 * @param {object} [options.sharedState] process-level maps shared across Host module reloads
 */
export function createUpdater(options = {}) {
  const clock = typeof options.clock === 'function' ? options.clock : () => Date.now()
  const uuid = typeof options.uuid === 'function' ? options.uuid : randomUUID
  const jobRetentionMs = typeof options.jobRetentionMs === 'number' && options.jobRetentionMs >= 0
    ? options.jobRetentionMs
    : DEFAULT_JOB_RETENTION_MS
  const selfStatusWaitMs = typeof options.selfStatusWaitMs === 'number' && options.selfStatusWaitMs >= 0
    ? options.selfStatusWaitMs
    : DEFAULT_SELF_STATUS_WAIT_MS
  const github = options.github
  const sharedState = options.sharedState !== null && typeof options.sharedState === 'object'
    ? options.sharedState
    : null
  const sharedMap = function (key) {
    if (sharedState !== null && sharedState[key] instanceof Map) return sharedState[key]
    const map = new Map()
    if (sharedState !== null) sharedState[key] = map
    return map
  }

  const now = () => {
    const value = clock()
    return typeof value === 'number' && Number.isFinite(value) ? value : Date.now()
  }
  const managerOf = () => {
    if (typeof options.getPluginManager === 'function') return options.getPluginManager()
    if (isPlainObject(options.pluginManager)) return options.pluginManager
    return undefined
  }
  const profileDirOf = () => (typeof options.profileDir === 'function' ? options.profileDir() : options.profileDir)
  const runtimeVersionOf = () => (typeof options.runtimeVersion === 'function' ? options.runtimeVersion() : options.runtimeVersion)
  const transportFor = typeof options.transportFor === 'function'
    ? options.transportFor
    : async ({ repo, commit }) => pinnedSpec(repo, commit)

  /** @type {Map<string, any>} */
  const jobs = sharedMap('jobs')
  /** One-shot self-pin installations, keyed by requestId. Not update jobs. */
  const pinJobs = sharedMap('pinJobs')
  /** Network probes still running before an update or pin can become a job. */
  const startingUpdates = sharedMap('startingUpdates')
  const startingPins = sharedMap('startingPins')
  /** @type {Map<string, any>} */
  const installWaiters = new Map()
  let sequence = 0
  let jobCounter = 0

  /** Keep ordering monotonic even when a new Host module shares old jobs. */
  function nextSequence() {
    if (sharedState !== null) {
      const next = (Number(sharedState.sequence) || 0) + 1
      sharedState.sequence = next
      return next
    }
    sequence += 1
    return sequence
  }

  function purgeJobs() {
    const current = now()
    for (const [id, job] of jobs) {
      if ((job.state === 'succeeded' || job.state === 'failed')
        && typeof job.finishedAt === 'number' && current - job.finishedAt > jobRetentionMs) {
        jobs.delete(id)
      }
    }
    for (const [id, pin] of pinJobs) {
      if (pin.state !== 'running' && typeof pin.finishedAt === 'number' && current - pin.finishedAt > jobRetentionMs) {
        pinJobs.delete(id)
      }
    }
  }

  function snapshotJob(job) {
    const snapshot = {
      id: job.id,
      name: job.name,
      requestId: job.requestId,
      mode: job.mode,
      fromVersion: job.fromVersion,
      toVersion: job.toVersion,
      targetCommit: job.targetCommit,
      targetSpec: job.targetSpec,
      enabled: job.enabled,
      state: job.state,
      phase: job.phase,
      startedAt: job.startedAt,
    }
    if (Array.isArray(job.pendingBuilds)) snapshot.pendingBuilds = [...job.pendingBuilds]
    if (isPlainObject(job.rollback)) {
      snapshot.rollback = {
        attempted: job.rollback.attempted === true,
        succeeded: job.rollback.succeeded === true,
        ...(typeof job.rollback.version === 'string' ? { version: job.rollback.version } : {}),
        ...(typeof job.rollback.detail === 'string' && job.rollback.detail !== '' ? { detail: job.rollback.detail } : {}),
      }
    }
    if (job.requiresRestart !== undefined) snapshot.requiresRestart = job.requiresRestart === true
    if (typeof job.installedVersion === 'string') snapshot.installedVersion = job.installedVersion
    if (isPlainObject(job.error)) snapshot.error = normalizeJobError(job.error)
    if (typeof job.output === 'string' && job.output !== '') snapshot.output = job.output
    if (typeof job.finishedAt === 'number') snapshot.finishedAt = job.finishedAt
    return snapshot
  }

  function isActiveJob(job) {
    return job.state === 'running' || job.state === 'awaiting-builds'
  }

  function activeJobForName(name) {
    let found
    for (const job of jobs.values()) {
      if (job.name === name && isActiveJob(job) && (found === undefined || job._seq > found._seq)) found = job
    }
    return found
  }

  function activeJobByRequestId(requestId) {
    let found
    for (const job of jobs.values()) {
      if (job.requestId === requestId && isActiveJob(job) && (found === undefined || job._seq > found._seq)) found = job
    }
    return found
  }

  function latestJobFor(name) {
    purgeJobs()
    let active
    let latest
    for (const job of jobs.values()) {
      if (job.name !== name) continue
      if (isActiveJob(job) && (active === undefined || job._seq > active._seq)) active = job
      if (latest === undefined || job._seq > latest._seq) latest = job
    }
    const selected = active ?? latest
    return selected === undefined ? null : snapshotJob(selected)
  }

  function newJobId() {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const id = `${uuid()}-${(++jobCounter).toString(36)}`
      if (!jobs.has(id)) return id
    }
    return `${uuid()}-${Date.now().toString(36)}-${++jobCounter}`
  }

  async function readFreshBundle(manager, name) {
    try {
      const list = await manager.listBundles({ names: [name] })
      if (!Array.isArray(list)) return { ok: false, error: new Error('plugin manager returned an invalid bundle list') }
      const bundle = list.find((item) => isPlainObject(item) && item.name === name)
      return { ok: true, bundle }
    } catch (error) {
      return { ok: false, error }
    }
  }

  function isInstalledVersion(bundle, name, version) {
    return isPlainObject(bundle)
      && bundle.name === name
      && bundle.installed === true
      && bundle.availability === 'profile'
      && bundle.official !== true
      && bundle.version === version
  }

  function verifyTarget(bundle, name, version) {
    if (!isInstalledVersion(bundle, name, version)) {
      const got = isPlainObject(bundle) ? `${shortValue(bundle.version)} (${shortValue(bundle.availability)})` : 'missing'
      return { ok: false, detail: `installed bundle is ${got}; expected ${version}` }
    }
    return { ok: true }
  }

  function verifyPinnedTarget(bundle, job) {
    const internal = job._internal
    if (!isPlainObject(bundle) || bundle.name !== job.name || bundle.installed !== true
      || bundle.availability !== 'profile' || bundle.official === true) {
      return { ok: false, detail: 'target bundle is not installed from the profile' }
    }
    if (bundle.version !== job.toVersion) {
      return { ok: false, detail: `installed version is ${shortValue(bundle.version)}; expected ${job.toVersion}` }
    }
    if (Boolean(bundle.enabled) !== Boolean(job.enabled)) {
      return { ok: false, detail: `enabled state is ${String(Boolean(bundle.enabled))}; expected ${String(Boolean(job.enabled))}` }
    }
    const parsed = parseBundleSource(bundle.source)
    if (parsed === undefined || parsed.mode !== 'pinned') {
      return { ok: false, detail: 'installed source is not a pinned GitHub commit' }
    }
    if (!sameRepo(parsed.repo, internal.repo)) {
      return { ok: false, detail: `installed source repository ${parsed.repo.owner}/${parsed.repo.repo} does not match ${internal.repo.owner}/${internal.repo.repo}` }
    }
    if (parsed.commit !== job.targetCommit) {
      return { ok: false, detail: `installed commit ${parsed.commit} does not match target ${job.targetCommit}` }
    }
    return { ok: true }
  }

  function verifyOldRestored(bundle, job, { requireEnabled }) {
    if (!isInstalledVersion(bundle, job.name, job.fromVersion)) {
      const got = isPlainObject(bundle) ? `${shortValue(bundle.version)} (${shortValue(bundle.availability)})` : 'missing'
      return { ok: false, detail: `previous version ${job.fromVersion} is not installed; found ${got}` }
    }
    if (requireEnabled && Boolean(bundle.enabled) !== Boolean(job.enabled)) {
      return { ok: false, detail: `enabled state is ${String(Boolean(bundle.enabled))}; expected ${String(Boolean(job.enabled))}` }
    }
    return { ok: true }
  }

  /**
   * Try restoring the previous pinned commit over one transport. A rollback is
   * successful only when the manager reports an applied/restart-required
   * installation and the freshly read bundle has the old version and state.
   */
  async function attemptOldRestore(manager, job, spec) {
    let result
    let thrown
    try {
      result = await manager.installBundle(spec, {
        enabled: job.enabled,
        expected: { name: job.name, version: job.fromVersion },
      })
    } catch (error) {
      thrown = error
    }
    const fresh = await readFreshBundle(manager, job.name)
    const oldCheck = fresh.ok
      ? verifyOldRestored(fresh.bundle, job, { requireEnabled: true })
      : { ok: false, detail: `could not read installed bundles: ${messageOf(fresh.error)}` }
    const appOk = thrown === undefined && isPlainObject(result) && isSuccessApplication(result.application)
    const output = failureOutputOf(result)
    if (appOk && oldCheck.ok) return { ok: true }
    const failure = thrown !== undefined
      ? errorFromException(thrown, 'rollback-failed')
      : errorFromResult(result, { code: 'rollback-failed', message: 'Recovery installation failed' })
    return { ok: false, failure, oldCheck, ...(output === undefined ? {} : { output }) }
  }

  function finishSucceeded(job, { requiresRestart, installedVersion }) {
    job.state = 'succeeded'
    job.phase = 'done'
    job.requiresRestart = requiresRestart === true
    job.installedVersion = installedVersion
    job.finishedAt = now()
    delete job.pendingBuilds
    delete job.error
    delete job.rollback
    delete job.output
  }

  function finishFailed(job, error, { rollback, installedVersion, output } = {}) {
    job.state = 'failed'
    job.phase = 'done'
    job.finishedAt = now()
    job.error = normalizeJobError(error)
    if (isPlainObject(rollback)) job.rollback = rollback
    else delete job.rollback
    if (typeof output === 'string' && output !== '') job.output = output
    else delete job.output
    if (typeof installedVersion === 'string') job.installedVersion = installedVersion
    else delete job.installedVersion
    delete job.pendingBuilds
    delete job.requiresRestart
  }

  function finishAwaiting(job, { pendingBuilds, rollback, installedVersion, output }) {
    job.state = 'awaiting-builds'
    job.phase = 'waiting-approval'
    job.pendingBuilds = [...pendingBuilds]
    if (isPlainObject(rollback)) job.rollback = rollback
    else delete job.rollback
    if (typeof output === 'string' && output !== '') job.output = output
    else delete job.output
    if (typeof installedVersion === 'string') job.installedVersion = installedVersion
    else delete job.installedVersion
    delete job.error
    delete job.requiresRestart
    delete job.finishedAt
  }

  /* ------------------------------ inspect ------------------------------- */

  async function inspectBundle(name, { includeJob = true } = {}) {
    const self = name === SELF_NAME
    const manager = managerOf()
    const jobPart = includeJob ? { job: latestJobFor(name) } : {}
    const unsupported = (code, detail) => ({
      supported: false,
      self,
      code,
      ...(typeof detail === 'string' && detail !== '' ? { detail } : {}),
      ...jobPart,
    })
    if (!isPlainObject(manager)) return unsupported('manager-unavailable', 'plugin manager is unavailable')
    let list
    try {
      list = await manager.listBundles({ names: [name] })
    } catch (error) {
      return unsupported('manager-unavailable', messageOf(error))
    }
    if (!Array.isArray(list)) return unsupported('unknown', 'plugin manager returned an invalid bundle list')
    const found = list.find((item) => isPlainObject(item) && item.name === name)
    if (found === undefined) return unsupported('not-installed', `no installed bundle named ${name}`)
    if (found.official === true) return unsupported('official-unsupported', 'official bundles are not supported')
    if (found.readOnlyReason !== undefined) return unsupported('read-only', 'bundle is read-only and cannot be replaced')
    if (found.installed !== true || found.availability !== 'profile') {
      return unsupported('not-profile-bundle', 'bundle is not a profile-installed dependency')
    }
    const parsed = parseBundleSource(found.source)
    if (parsed === undefined) {
      return unsupported('unsupported-source', 'source is not github:owner/repo or github:owner/repo#<40-hex>')
    }
    const bundle = {
      name: found.name,
      ...(typeof found.version === 'string' && found.version !== '' ? { version: found.version } : {}),
      enabled: found.enabled === true,
      source: found.source,
      repo: { owner: parsed.repo.owner, repo: parsed.repo.repo },
      mode: parsed.mode,
      ...(parsed.mode === 'pinned' ? { commit: parsed.commit } : {}),
    }
    if (self && parsed.mode === 'rolling') {
      let pin
      let pinDetail
      if (typeof found.version === 'string' && found.version !== '') {
        const recovery = await readLockfileRecovery({
          profileDir: profileDirOf(),
          name,
          source: found.source,
          installedVersion: found.version,
          repo: parsed.repo,
        })
        if (recovery.ok) {
          pin = {
            commit: recovery.commit,
            version: found.version,
            enabled: found.enabled === true,
            repo: { owner: parsed.repo.owner, repo: parsed.repo.repo },
          }
        } else {
          pinDetail = recovery.detail
        }
      } else {
        pinDetail = 'installed bundle declares no version'
      }
      return {
        supported: false,
        self: true,
        selfUnpinned: true,
        code: 'self-unpinned',
        detail: 'the updater itself must be installed from a pinned GitHub commit to update itself',
        bundle,
        ...(pin === undefined ? {} : { pin }),
        ...(typeof pinDetail === 'string' && pinDetail !== '' ? { pinDetail } : {}),
        ...jobPart,
      }
    }
    if (typeof found.version !== 'string' || found.version === '') {
      return unsupported('version-invalid', 'installed bundle declares no version')
    }
    return { supported: true, self, bundle, ...jobPart }
  }

  /**
   * Installed GitHub source bundles this updater can manage. Used by the
   * native Plugins-page tab; ordinary official/registry/local bundles are
   * intentionally omitted so DSH's own UI keeps handling them.
   */
  async function listGithubBundles() {
    const manager = managerOf()
    if (!isPlainObject(manager)) throw new UpdaterError('manager-unavailable', 'plugin manager is unavailable')
    let list
    try {
      list = await manager.listBundles({})
    } catch (error) {
      throw new UpdaterError('manager-unavailable', `Could not list installed bundles: ${messageOf(error)}`)
    }
    if (!Array.isArray(list)) throw new UpdaterError('unknown', 'plugin manager returned an invalid bundle list')
    const items = []
    for (const entry of list) {
      if (!isPlainObject(entry) || typeof entry.name !== 'string' || entry.name === '') continue
      if (entry.installed !== true || entry.availability !== 'profile' || entry.official === true
        || entry.readOnlyReason !== undefined) continue
      let inspected
      try {
        inspected = await inspectBundle(entry.name, { includeJob: false })
      } catch (_error) {
        continue
      }
      if (inspected.supported !== true && inspected.selfUnpinned !== true) continue
      const latest = latestJobFor(entry.name)
      const job = latest !== null && isActiveJob(latest) ? latest : null
      items.push({ ...inspected, ...(job === null ? {} : { job }) })
    }
    items.sort((a, b) => {
      const left = a.bundle?.name ?? ''
      const right = b.bundle?.name ?? ''
      return left < right ? -1 : left > right ? 1 : 0
    })
    return items
  }

  async function inspect(body) {
    const input = requireBodyObject(body)
    const name = requireString(input.name, 'name')
    return inspectBundle(name, { includeJob: true })
  }

  /* ------------------------------- check -------------------------------- */

  async function performCheck(name) {
    const manager = managerOf()
    if (!isPlainObject(manager)) throw new UpdaterError('manager-unavailable', 'plugin manager is unavailable')
    const inspected = await inspectBundle(name, { includeJob: false })
    if (!inspected.supported) {
      if (inspected.code === 'manager-unavailable') {
        throw new UpdaterError('manager-unavailable', inspected.detail ?? 'plugin manager is unavailable')
      }
      return {
        response: {
          status: 'unsupported',
          code: inspected.code ?? 'unsupported',
          ...(inspected.detail === undefined ? {} : { detail: inspected.detail }),
        },
        plan: undefined,
      }
    }
    const bundle = inspected.bundle
    if (semver.valid(bundle.version) === null) {
      return {
        response: blocked(bundle, 'version-invalid', {
          detail: `installed version ${JSON.stringify(bundle.version)} is not valid semver`,
        }),
        plan: undefined,
      }
    }
    if (!isPlainObject(github) || typeof github.resolveHead !== 'function' || typeof github.readManifest !== 'function') {
      throw new UpdaterError('unknown', 'GitHub client is not configured')
    }
    const repo = bundle.repo
    let head
    try {
      head = await github.resolveHead({ owner: repo.owner, repo: repo.repo })
    } catch (error) {
      throw lookupError(error, 'github-unreachable')
    }
    if (!isPlainObject(head) || typeof head.branch !== 'string' || head.branch === ''
      || typeof head.commit !== 'string' || !COMMIT_PATTERN.test(head.commit)) {
      throw new UpdaterError('github-unreachable', 'GitHub returned an invalid HEAD answer')
    }
    const branch = head.branch
    const commit = head.commit.toLowerCase()

    let manifest
    try {
      manifest = await github.readManifest({ owner: repo.owner, repo: repo.repo, commit })
    } catch (error) {
      throw lookupError(error, 'network')
    }
    if (!isPlainObject(manifest)) {
      throw new UpdaterError('manifest-invalid', 'package.json at the target commit is not a JSON object')
    }

    const targetFor = (version) => targetFields(commit, branch, version)

    if (typeof manifest.name !== 'string') {
      return {
        response: blocked(bundle, 'invalid-manifest', { detail: 'manifest name must be a string', target: targetFor(manifest.version) }),
        plan: undefined,
      }
    }
    if (manifest.name !== bundle.name) {
      return {
        response: blocked(bundle, 'name-mismatch', {
          detail: `manifest names ${manifest.name}, expected ${bundle.name}`,
          target: targetFor(manifest.version),
        }),
        plan: undefined,
      }
    }
    if (typeof manifest.version !== 'string' || semver.valid(manifest.version) === null) {
      return {
        response: blocked(bundle, 'version-invalid', {
          detail: `manifest version ${JSON.stringify(manifest.version)} is not valid semver`,
          target: targetFor(manifest.version),
        }),
        plan: undefined,
      }
    }
    const candidateVersion = manifest.version
    if (!semver.gt(candidateVersion, bundle.version)) {
      return {
        response: {
          status: 'up-to-date',
          bundle,
          checkedAt: now(),
          head: { branch, commit, version: candidateVersion },
        },
        plan: undefined,
      }
    }
    if (semver.prerelease(candidateVersion) !== null) {
      return {
        response: blocked(bundle, 'prerelease', {
          detail: `version ${candidateVersion} is a prerelease`,
          target: targetFor(candidateVersion),
        }),
        plan: undefined,
      }
    }
    const dsh = manifest.dsh
    if (!isPlainObject(dsh) || !isPlainObject(dsh.bundle) || dsh.bundle.patch === undefined) {
      return {
        response: blocked(bundle, 'not-bundle', {
          detail: 'manifest does not declare dsh.bundle.patch',
          target: targetFor(candidateVersion),
        }),
        plan: undefined,
      }
    }
    const patch = dsh.bundle.patch
    if (!(typeof patch === 'string' || (Array.isArray(patch) && patch.every((item) => typeof item === 'string')))) {
      return {
        response: blocked(bundle, 'invalid-manifest', {
          detail: 'dsh.bundle.patch must be a string or an array of strings',
          target: targetFor(candidateVersion),
        }),
        plan: undefined,
      }
    }

    let requirements
    try {
      requirements = await compatibilityFor(manager, manifest, runtimeVersionOf())
    } catch (error) {
      if (error instanceof ManifestMalformed) {
        return {
          response: blocked(bundle, 'invalid-manifest', {
            detail: error.message,
            target: targetFor(candidateVersion),
          }),
          plan: undefined,
        }
      }
      if (error instanceof HostVersionUnavailable) {
        throw new UpdaterError('unknown', error.message)
      }
      if (error instanceof UpdaterError) throw error
      throw new UpdaterError('unknown', messageOf(error))
    }
    if (Object.keys(requirements).length > 0) {
      return {
        response: blocked(bundle, 'incompatible', {
          detail: 'candidate does not satisfy the running DSH compatibility requirements',
          target: targetFor(candidateVersion),
          requirements,
        }),
        plan: undefined,
      }
    }

    const mode = bundle.name === SELF_NAME ? 'self' : bundle.mode === 'rolling' ? 'migrate' : 'atomic'
    let oldCommit
    if (mode === 'migrate') {
      const recovery = await readLockfileRecovery({
        profileDir: profileDirOf(),
        name: bundle.name,
        source: bundle.source,
        installedVersion: bundle.version,
        repo,
      })
      if (!recovery.ok) {
        return {
          response: blocked(bundle, 'old-commit-unavailable', {
            detail: recovery.detail,
            target: targetFor(candidateVersion),
          }),
          plan: undefined,
        }
      }
      oldCommit = recovery.commit
    } else {
      oldCommit = bundle.commit
    }
    const spec = pinnedSpec(repo, commit)
    const response = {
      status: 'update-available',
      bundle,
      checkedAt: now(),
      mode,
      target: { version: candidateVersion, commit, spec, branch },
    }
    return {
      response,
      plan: { repo: { ...repo }, mode, oldCommit, oldSource: bundle.source, source: bundle.source },
    }
  }

  async function check(body) {
    const input = requireBodyObject(body)
    const name = requireString(input.name, 'name')
    return (await performCheck(name)).response
  }

  /* --------------------------- update/start ----------------------------- */

  function createJob({ name, requestId, mode, fromVersion, toVersion, targetCommit, targetSpec, enabled, plan }) {
    const job = {
      id: newJobId(),
      name,
      requestId,
      mode,
      fromVersion,
      toVersion,
      targetCommit: targetCommit.toLowerCase(),
      targetSpec,
      enabled: enabled === true,
      state: 'running',
      phase: 'preparing',
      startedAt: now(),
      _seq: nextSequence(),
      _internal: {
        repo: { owner: plan.repo.owner, repo: plan.repo.repo },
        oldCommit: plan.oldCommit,
        oldSource: plan.oldSource,
      },
    }
    jobs.set(job.id, job)
    return job
  }

  async function startUpdate(body) {
    const input = requireBodyObject(body)
    const name = requireString(input.name, 'name')
    const expected = input.expected
    if (!isPlainObject(expected)) throw new UpdaterError('invalid-request', 'expected must be an object')
    const fromVersion = requireString(expected.fromVersion, 'expected.fromVersion')
    const targetVersion = requireString(expected.targetVersion, 'expected.targetVersion')
    const expectedCommit = requireString(expected.commit, 'expected.commit')
    const expectedSpec = requireString(expected.spec, 'expected.spec')
    if (expected.mode !== 'atomic' && expected.mode !== 'migrate' && expected.mode !== 'self') {
      throw new UpdaterError('invalid-request', 'expected.mode must be atomic, migrate, or self')
    }
    const requestId = input.requestId === undefined ? uuid() : validateUuid(input.requestId)

    purgeJobs()
    const earlyByName = activeJobForName(name)
    if (earlyByName !== undefined) return { started: false, busy: true, job: snapshotJob(earlyByName) }
    const earlyById = activeJobByRequestId(requestId)
    if (earlyById !== undefined) return { started: false, busy: true, job: snapshotJob(earlyById) }

    // A self-update writes its pending record before this request arrives.
    // Keep that request visibly in progress until a real job exists, so a
    // reload between the network probes and createJob cannot clear it early.
    const startToken = 'start:' + nextSequence()
    startingUpdates.set(startToken, { requestId, name, fromVersion })
    try {
      const fresh = await performCheck(name)
      const checkResponse = fresh.response
      const matches = checkResponse.status === 'update-available'
        && fresh.plan !== undefined
        && checkResponse.bundle.name === name
        && checkResponse.bundle.version === fromVersion
        && checkResponse.mode === expected.mode
        && checkResponse.target.version === targetVersion
        && checkResponse.target.commit.toLowerCase() === expectedCommit.toLowerCase()
        && checkResponse.target.spec === expectedSpec
      if (!matches) return { started: false, stale: true, check: checkResponse }

      purgeJobs()
      const lateByName = activeJobForName(name)
      if (lateByName !== undefined) return { started: false, busy: true, job: snapshotJob(lateByName) }
      const lateById = activeJobByRequestId(requestId)
      if (lateById !== undefined) return { started: false, busy: true, job: snapshotJob(lateById) }

      // DSH/pnpm resolves GitHub packages through HTTPS. The Host transportFor
      // probe confirms that access (including a user-configured Git URL rewrite)
      // and only the canonical pinned github: spec is passed to DSH.
      let installSpec
      try {
        installSpec = await transportFor({ repo: fresh.plan.repo, commit: checkResponse.target.commit, name })
      } catch (error) {
        throw new UpdaterError('github-unreachable', `No working GitHub transport: ${messageOf(error)}`)
      }
      if (typeof installSpec !== 'string' || !validTransportSpec(installSpec, fresh.plan.repo, checkResponse.target.commit)) {
        throw new UpdaterError('github-unreachable', 'The selected GitHub install transport did not name this pinned repository')
      }

      // transportFor awaited network work after the pre-flight busy checks. A
      // second request can finish its own probe in that window, so reserve the
      // name/id now, in one synchronous turn with createJob, before creating it.
      purgeJobs()
      const afterTransportByName = activeJobForName(name)
      if (afterTransportByName !== undefined) {
        return { started: false, busy: true, job: snapshotJob(afterTransportByName) }
      }
      const afterTransportById = activeJobByRequestId(requestId)
      if (afterTransportById !== undefined) {
        return { started: false, busy: true, job: snapshotJob(afterTransportById) }
      }

      const job = createJob({
        name,
        requestId,
        mode: checkResponse.mode,
        fromVersion: checkResponse.bundle.version,
        toVersion: checkResponse.target.version,
        targetCommit: checkResponse.target.commit,
        targetSpec: installSpec,
        enabled: checkResponse.bundle.enabled,
        plan: fresh.plan,
      })
      const snapshot = snapshotJob(job)
      queueMicrotask(() => {
        runJob(job).catch((error) => {
          // A bug in the orchestration must still leave a terminal, observable job.
          finishFailed(job, { code: 'unknown', message: 'Unexpected updater failure', detail: messageOf(error) }, {
            rollback: { attempted: false, succeeded: false, detail: messageOf(error) },
          })
        })
      })
      return { started: true, job: snapshot }
    } finally {
      startingUpdates.delete(startToken)
    }
  }

  /* ------------------------ background workflows ------------------------ */

  /* ------------------------------ atomic -------------------------------- */

  async function handleAtomicFailure(job, outcome, targetError, pendingNames) {
    const output = updateFailureOutput(outcome)
    const manager = managerOf()
    if (!isPlainObject(manager)) {
      finishFailed(job, targetError, {
        rollback: { attempted: false, succeeded: false, detail: 'plugin manager is unavailable' },
        output,
      })
      return
    }
    job.phase = 'verifying'
    const fresh = await readFreshBundle(manager, job.name)
    const oldInstalled = fresh.ok && isInstalledVersion(fresh.bundle, job.name, job.fromVersion)
    const restore = isPlainObject(outcome) && outcome.restore !== undefined ? outcome.restore : undefined
    const restoreAttempted = restore !== undefined
    let restoreError
    let restoreAppOk = false
    if (restoreAttempted) {
      restoreAppOk = isPlainObject(restore) && isSuccessApplication(restore.application)
      if (!restoreAppOk) {
        restoreError = errorFromResult(restore, { code: 'rollback-failed', message: 'Reinstalling the previous version failed' })
      }
    }
    const rollbackSucceeded = restoreAttempted ? (restoreAppOk && oldInstalled) : oldInstalled
    const rollback = { attempted: restoreAttempted, succeeded: rollbackSucceeded }
    if (oldInstalled) rollback.version = job.fromVersion
    if (!rollbackSucceeded) {
      const parts = [`${targetError.code}: ${targetError.message}`]
      if (typeof targetError.detail === 'string' && targetError.detail.trim() !== '') {
        parts.push(targetError.detail.trim())
      }
      if (restoreAttempted) {
        if (restoreError !== undefined) parts.push(`restore: ${restoreError.code}: ${restoreError.message}`)
        else if (!restoreAppOk) parts.push(`restore reported application ${JSON.stringify(isPlainObject(restore) ? restore.application : restore)}`)
        if (!oldInstalled) parts.push(`previous version ${job.fromVersion} is not installed`)
      } else if (!oldInstalled) {
        parts.push(`previous version ${job.fromVersion} is not installed`)
      }
      rollback.detail = parts.join(' | ')
    }
    if (pendingNames.length > 0 && rollbackSucceeded) {
      finishAwaiting(job, { pendingBuilds: pendingNames, rollback, installedVersion: job.fromVersion, output })
      return
    }
    if (!rollbackSucceeded) {
      finishFailed(job, {
        code: 'rollback-failed',
        message: `Update failed and the previous version ${job.fromVersion} is not installed`,
        detail: rollback.detail,
      }, { rollback, output })
      return
    }
    finishFailed(job, targetError, { rollback, installedVersion: job.fromVersion, output })
  }

  async function runAtomic(job, approvedBuilds) {
    const manager = managerOf()
    if (!isPlainObject(manager)) {
      // The update call was never handed to DSH, so the installed copy was not
      // touched. This is preservation, not a rollback that attempted a restore.
      finishFailed(job, { code: 'manager-unavailable', message: 'plugin manager is unavailable' }, {
        rollback: { attempted: false, succeeded: true, version: job.fromVersion, detail: 'update did not start' },
        installedVersion: job.fromVersion,
      })
      return
    }
    let outcome
    let thrown
    try {
      const updateOptions = { spec: job.targetSpec, requestId: job.requestId }
      if (approvedBuilds !== undefined) updateOptions.approvedBuilds = [...approvedBuilds]
      outcome = await manager.updateBundle(job.name, job.toVersion, updateOptions)
    } catch (error) {
      thrown = error
    }
    if (thrown !== undefined) {
      await handleAtomicFailure(job, undefined, errorFromException(thrown, 'update-failed'), [])
      return
    }
    if (!isPlainObject(outcome)) {
      await handleAtomicFailure(job, undefined, { code: 'update-failed', message: 'plugin manager returned no update result' }, [])
      return
    }
    const result = outcome.result
    if (outcome.step === 'install' && isPlainObject(result) && isSuccessApplication(result.application)) {
      job.phase = 'verifying'
      const fresh = await readFreshBundle(manager, job.name)
      const verified = fresh.ok
        ? verifyPinnedTarget(fresh.bundle, job)
        : { ok: false, detail: `could not read installed bundles: ${messageOf(fresh.error)}` }
      if (verified.ok) {
        finishSucceeded(job, {
          requiresRestart: result.application === 'restart-required',
          installedVersion: job.toVersion,
        })
        return
      }
      await handleAtomicFailure(job, outcome, {
        code: 'verification-failed',
        message: `Updated bundle did not verify at version ${job.toVersion}`,
        detail: verified.detail,
      }, [])
      return
    }
    const pending = outcome.step === 'install' && isPlainObject(result) ? pendingBuildNames(result) : []
    const fallback = outcome.step === 'check'
      ? { code: 'check-failed', message: 'Update target check failed' }
      : outcome.step === 'remove'
        ? { code: 'remove-failed', message: 'Removing the installed version failed' }
        : { code: 'update-failed', message: 'Updating the bundle failed' }
    await handleAtomicFailure(job, outcome, errorFromResult(result, fallback), pending)
  }

  /* ----------------------------- migration ------------------------------ */

  async function runMigration(job) {
    const manager = managerOf()
    if (!isPlainObject(manager)) {
      // No install or remove call was made; the previously checked copy stays
      // in place. The client distinguishes this from a completed rollback.
      finishFailed(job, { code: 'manager-unavailable', message: 'plugin manager is unavailable' }, {
        rollback: { attempted: false, succeeded: true, version: job.fromVersion, detail: 'update did not start' },
        installedVersion: job.fromVersion,
      })
      return
    }
    const internal = job._internal
    const repo = internal.repo

    // Re-read the live bundle before touching anything. The start check just
    // ran, but the job owns its own safety check.
    const freshBefore = await readFreshBundle(manager, job.name)
    const before = freshBefore.ok ? freshBefore.bundle : undefined
    const parsedBefore = isPlainObject(before) ? parseBundleSource(before.source) : undefined
    const beforeOk = freshBefore.ok
      && isInstalledVersion(before, job.name, job.fromVersion)
      && parsedBefore !== undefined
      && parsedBefore.mode === 'rolling'
      && sameRepo(parsedBefore.repo, repo)
    if (!beforeOk) {
      const oldPresent = isInstalledVersion(before, job.name, job.fromVersion)
      const detail = !freshBefore.ok
        ? `could not read installed bundles: ${messageOf(freshBefore.error)}`
        : !isInstalledVersion(before, job.name, job.fromVersion)
          ? `installed bundle is ${isPlainObject(before) ? `${shortValue(before.version)} (${shortValue(before.availability)})` : 'missing'}; expected ${job.fromVersion}`
          : 'installed source is no longer the expected rolling GitHub source'
      finishFailed(job, { code: 'verification-failed', message: 'Installed bundle changed before migration could start', detail }, {
        rollback: {
          attempted: false,
          succeeded: oldPresent,
          ...(oldPresent ? { version: job.fromVersion } : { detail }),
        },
        ...(oldPresent ? { installedVersion: job.fromVersion } : {}),
      })
      return
    }

    // Step 1: obtain the exact old commit from the verified lockfile entry
    // immediately before removing the rolling installation.
    let recovery
    try {
      recovery = await readLockfileRecovery({
        profileDir: profileDirOf(),
        name: job.name,
        source: before.source,
        installedVersion: job.fromVersion,
        repo,
      })
    } catch (error) {
      recovery = lockFailure(messageOf(error))
    }
    if (!recovery.ok) {
      finishFailed(job, {
        code: 'old-commit-unavailable',
        message: `Could not verify a recovery commit for ${job.name} in pnpm-lock.yaml`,
        detail: recovery.detail,
      }, {
        rollback: { attempted: false, succeeded: true, version: job.fromVersion },
        installedVersion: job.fromVersion,
      })
      return
    }
    const oldCommit = recovery.commit
    // Step 2: remove the rolling copy.
    job.phase = 'removing'
    let removal
    let removalThrown
    try {
      removal = await manager.removeBundle(job.name)
    } catch (error) {
      removalThrown = error
    }
    const removalOk = removalThrown === undefined && isPlainObject(removal) && isSuccessApplication(removal.application)
    if (!removalOk) {
      const removalOutput = failureOutputOf(removal)
      const primary = removalThrown !== undefined
        ? errorFromException(removalThrown, 'remove-failed')
        : errorFromResult(removal, { code: 'remove-failed', message: `Removing ${job.name} failed` })
      const fresh = await readFreshBundle(manager, job.name)
      const oldPresent = fresh.ok && isInstalledVersion(fresh.bundle, job.name, job.fromVersion)
      if (oldPresent) {
        finishFailed(job, primary, {
          rollback: {
            attempted: false,
            succeeded: true,
            version: job.fromVersion,
            detail: 'Removal failed; the previous version remains installed',
          },
          installedVersion: job.fromVersion,
          output: removalOutput,
        })
        return
      }
      // The removal reported failure/cancellation but the bundle is absent:
      // recover the pinned old commit so the user is not left without a copy.
      // pnpm 12 resolves GitHub packages through HTTPS even for an SSH spec,
      // so retrying a different URL form would not change the transport. Use
      // the exact form that was validated and used for the target install.
      const restoreSpec = pinnedSpec(repo, oldCommit)
      job.phase = 'restoring'
      const attempt = await attemptOldRestore(manager, job, restoreSpec)
      const recovered = attempt.ok
      job.phase = 'verifying'
      const rollback = { attempted: true, succeeded: recovered }
      if (recovered) rollback.version = job.fromVersion
      else rollback.detail = `recovery failed for ${restoreSpec}: ${attempt.failure.code}: ${attempt.failure.message}; ${attempt.oldCheck.detail}`
      if (recovered) {
        finishFailed(job, primary, {
          rollback, installedVersion: job.fromVersion, output: removalOutput ?? attempt.output,
        })
      } else {
        finishFailed(job, {
          code: 'rollback-failed',
          message: `Removing ${job.name} failed and recovering ${job.name}@${job.fromVersion} failed`,
          detail: `${primary.code}: ${primary.message} | ${rollback.detail}`,
        }, { rollback, output: removalOutput ?? attempt.output })
      }
      return
    }

    // Step 3: install the target pinned commit.
    job.phase = 'installing'
    let installResult
    let installThrown
    try {
      installResult = await manager.installBundle(job.targetSpec, {
        enabled: job.enabled,
        expected: { name: job.name, version: job.toVersion },
        requestId: job.requestId,
      })
    } catch (error) {
      installThrown = error
    }
    let targetError
    let pendingNames = []
    const targetOutput = failureOutputOf(installResult)
    if (installThrown === undefined && isPlainObject(installResult) && isSuccessApplication(installResult.application)) {
      // Step 4: verify target version, pinned source and enabled state.
      job.phase = 'verifying'
      const fresh = await readFreshBundle(manager, job.name)
      const verified = fresh.ok
        ? verifyPinnedTarget(fresh.bundle, job)
        : { ok: false, detail: `could not read installed bundles: ${messageOf(fresh.error)}` }
      if (verified.ok) {
        finishSucceeded(job, {
          requiresRestart: installResult.application === 'restart-required',
          installedVersion: job.toVersion,
        })
        return
      }
      targetError = {
        code: 'verification-failed',
        message: `Installed bundle did not verify at ${job.name}@${job.toVersion}`,
        detail: verified.detail,
      }
    } else if (installThrown !== undefined) {
      targetError = errorFromException(installThrown, 'install-failed')
    } else {
      targetError = errorFromResult(installResult, {
        code: 'install-failed',
        message: `Installing ${job.name}@${job.toVersion} failed`,
      })
      pendingNames = pendingBuildNames(installResult)
    }

    // Step 5: restore the pinned old commit.
    const restoreSpec = pinnedSpec(repo, oldCommit)
    job.phase = 'restoring'
    const attempt = await attemptOldRestore(manager, job, restoreSpec)
    const rollbackSucceeded = attempt.ok
    job.phase = 'verifying'
    const rollback = { attempted: true, succeeded: rollbackSucceeded }
    if (rollbackSucceeded) rollback.version = job.fromVersion
    else rollback.detail = `restore failed for ${restoreSpec}: ${attempt.failure.code}: ${attempt.failure.message}; ${attempt.oldCheck.detail}`
    if (rollbackSucceeded && pendingNames.length > 0) {
      finishAwaiting(job, {
        pendingBuilds: pendingNames,
        rollback,
        installedVersion: job.fromVersion,
        output: targetOutput,
      })
      return
    }
    if (!rollbackSucceeded) {
      finishFailed(job, {
        code: 'rollback-failed',
        message: `Installing ${job.name}@${job.toVersion} failed and rollback to ${job.fromVersion} failed`,
        detail: `${targetError.code}: ${targetError.message} | ${rollback.detail}`,
      }, { rollback, output: targetOutput ?? attempt.output })
      return
    }
    finishFailed(job, targetError, {
      rollback, installedVersion: job.fromVersion, output: targetOutput ?? attempt.output,
    })
  }

  async function runJob(job) {
    if (job.mode === 'migrate') return runMigration(job)
    return runAtomic(job)
  }

  /* ------------------------------- job ---------------------------------- */

  function getJob(body) {
    const input = requireBodyObject(body)
    const jobId = requireString(input.jobId, 'jobId')
    purgeJobs()
    const job = jobs.get(jobId)
    return { job: job === undefined ? null : snapshotJob(job) }
  }

  /* --------------------------- job/approve ------------------------------ */

  function approveBuilds(body) {
    const input = requireBodyObject(body)
    const jobId = requireString(input.jobId, 'jobId')
    purgeJobs()
    const job = jobs.get(jobId)
    if (job === undefined) throw new UpdaterError('job-not-found', `No update job with id ${jobId}`)
    if (job.state !== 'awaiting-builds') {
      throw new UpdaterError('invalid-state', `Update job ${jobId} is not waiting for build approval`, { status: 409 })
    }
    const pendingCanonical = sortedUniqueBuilds(job.pendingBuilds)
    const requestedCanonical = sortedUniqueBuilds(input.builds)
    if (requestedCanonical === undefined || pendingCanonical === undefined
      || requestedCanonical.length !== pendingCanonical.length
      || requestedCanonical.some((value, index) => value !== pendingCanonical[index])) {
      throw new UpdaterError('invalid-builds', 'builds must exactly match the pending build script names', { status: 400 })
    }
    // Resume the same job with the same requestId; only this explicit call
    // supplies approvedBuilds.
    job.state = 'running'
    job.phase = 'preparing'
    delete job.pendingBuilds
    delete job.error
    delete job.rollback
    delete job.output
    delete job.requiresRestart
    delete job.installedVersion
    delete job.finishedAt
    const approved = requestedCanonical.slice()
    const snapshot = snapshotJob(job)
    queueMicrotask(() => {
      runAtomic(job, approved).catch((error) => {
        finishFailed(job, { code: 'unknown', message: 'Unexpected updater failure', detail: messageOf(error) }, {
          rollback: { attempted: false, succeeded: false, detail: messageOf(error) },
        })
      })
    })
    return snapshot
  }

  /* ------------------------------ self-pin ------------------------------ */

  /**
   * Pin an unpinned installation of the updater itself to the exact commit
   * already present in this profile's lockfile. DSH's installBundle accepts a
   * Git spec whose package name is only known after pnpm runs, so it can
   * replace the existing rolling copy without a separate removal step. The
   * operation keeps the version and activation state unchanged; a successful
   * replacement leaves the dependency saved as a pinned github: spec.
   */
  async function startPin(body) {
    const input = requireBodyObject(body)
    if (input.name !== SELF_NAME) {
      throw new UpdaterError('invalid-request', `self-pin only supports ${SELF_NAME}`)
    }
    const requestId = input.requestId === undefined ? uuid() : validateUuid(input.requestId)
    purgeJobs()
    const activePin = [...pinJobs.values()].find(pin => pin.state === 'running')
      ?? [...startingPins.values()][0]
    if (activePin !== undefined) {
      return { started: false, busy: true, requestId: activePin.requestId }
    }
    const pinStartToken = 'pin-start:' + nextSequence()
    startingPins.set(pinStartToken, { requestId, name: SELF_NAME })
    try {
      const manager = managerOf()
      if (!isPlainObject(manager)) {
        throw new UpdaterError('manager-unavailable', 'plugin manager is unavailable')
      }
      const inspected = await inspectBundle(SELF_NAME, { includeJob: false })
      if (inspected.supported === true) {
        throw new UpdaterError('invalid-state', 'the updater is already installed from a pinned commit', { status: 409 })
      }
      if (!(inspected.self === true && inspected.selfUnpinned === true)) {
        throw new UpdaterError('invalid-state', 'the updater is not installed from a rolling GitHub source', { status: 409 })
      }
      if (!isPlainObject(inspected.pin)
        || typeof inspected.pin.commit !== 'string'
        || typeof inspected.pin.version !== 'string'
        || !isPlainObject(inspected.pin.repo)) {
        throw new UpdaterError('old-commit-unavailable', inspected.pinDetail ?? 'cannot determine the installed commit from pnpm-lock.yaml', { status: 409 })
      }
      const { commit, version, repo } = inspected.pin
      const enabled = inspected.pin.enabled === true
      let installSpec
      try {
        installSpec = await transportFor({ repo, commit, name: SELF_NAME })
      } catch (error) {
        throw new UpdaterError('github-unreachable', `No working GitHub transport: ${messageOf(error)}`)
      }
      if (typeof installSpec !== 'string' || !validTransportSpec(installSpec, repo, commit)) {
        throw new UpdaterError('github-unreachable', 'The selected GitHub install transport did not name this pinned repository')
      }
      // Both inspection and the transport probe awaited. Re-check after them so
      // two simultaneous pin requests cannot each start an install.
      purgeJobs()
      const afterTransportPin = [...pinJobs.values()].find(pin => pin.state === 'running')
      if (afterTransportPin !== undefined) {
        return { started: false, busy: true, requestId: afterTransportPin.requestId }
      }
      const job = {
        requestId,
        name: SELF_NAME,
        state: 'running',
        fromVersion: version,
        toVersion: version,
        commit,
        enabled,
        startedAt: now(),
      }
      pinJobs.set(requestId, job)
      queueMicrotask(() => {
        runPin(job, manager, installSpec).catch((error) => {
          job.state = 'failed'
          job.error = { code: 'internal', message: messageOf(error) }
          job.finishedAt = now()
        })
      })
      return { started: true, requestId, commit, version }
    } finally {
      startingPins.delete(pinStartToken)
    }
  }

  async function runPin(job, manager, installSpec) {
    let outcome
    let thrown
    try {
      outcome = await manager.installBundle(installSpec, {
        enabled: job.enabled,
        expected: { name: SELF_NAME, version: job.fromVersion },
        requestId: job.requestId,
      })
    } catch (error) {
      thrown = error
    }
    job.finishedAt = now()
    if (thrown === undefined && isPlainObject(outcome) && isSuccessApplication(outcome.application)) {
      job.state = 'succeeded'
      job.result = { application: outcome.application }
      return
    }
    const failure = thrown !== undefined
      ? errorFromException(thrown, 'operation-error')
      : errorFromResult(outcome, { code: 'operation-error', message: 'self-pin installation did not complete' })
    job.state = 'failed'
    job.error = { code: failure.code, message: failure.message }
  }

  /* ---------------------------- self-status ----------------------------- */

  function trackInstall(manager, requestId) {
    const existing = installWaiters.get(requestId)
    if (existing !== undefined) return existing
    const entry = { done: false, result: undefined, error: undefined, waiters: new Set() }
    installWaiters.set(requestId, entry)
    Promise.resolve()
      .then(() => manager.waitForInstall(requestId))
      .then(
        (result) => {
          entry.done = true
          entry.result = result
          for (const wake of [...entry.waiters]) wake()
          entry.waiters.clear()
        },
        (error) => {
          entry.done = true
          entry.error = error
          for (const wake of [...entry.waiters]) wake()
          entry.waiters.clear()
        },
      )
    return entry
  }

  function waitForEntry(entry, ms) {
    if (entry.done) return Promise.resolve()
    return new Promise((resolve) => {
      let timer
      const wake = () => {
        clearTimeout(timer)
        resolve()
      }
      timer = setTimeout(() => {
        entry.waiters.delete(wake)
        resolve()
      }, ms)
      entry.waiters.add(wake)
    })
  }

  function installedVersionOf(bundle) {
    return isPlainObject(bundle) && bundle.installed === true && bundle.availability === 'profile'
      && typeof bundle.version === 'string' && bundle.version !== ''
      ? bundle.version
      : undefined
  }

  function succeededResult(installedVersion, requiresRestart) {
    return { status: 'succeeded', installedVersion, requiresRestart: requiresRestart === true }
  }

  async function selfStatus(body) {
    const input = requireBodyObject(body)
    if (input.name !== SELF_NAME) {
      throw new UpdaterError('invalid-request', `self-status only supports ${SELF_NAME}`)
    }
    const requestId = validateUuid(input.requestId)
    const fromVersion = requireString(input.fromVersion, 'fromVersion')
    const toVersion = requireString(input.toVersion, 'toVersion')
    const targetCommitRaw = requireString(input.targetCommit, 'targetCommit')
    if (!COMMIT_PATTERN.test(targetCommitRaw)) {
      throw new UpdaterError('invalid-request', 'targetCommit must be a 40-character hex commit')
    }
    if (typeof input.startedAt !== 'number' || !Number.isFinite(input.startedAt)) {
      throw new UpdaterError('invalid-request', 'startedAt must be a finite number')
    }
    const targetCommit = targetCommitRaw.toLowerCase()
    purgeJobs()
    const pinJob = pinJobs.get(requestId)
    if (pinJob !== undefined && pinJob.name === SELF_NAME && pinJob.state === 'running') {
      return { status: 'in-progress', installedVersion: pinJob.fromVersion }
    }
    if ([...startingPins.values()].some(entry => entry.requestId === requestId)) {
      return { status: 'in-progress' }
    }
    const startingUpdate = [...startingUpdates.values()].find(entry => entry.name === SELF_NAME && entry.requestId === requestId)
    if (startingUpdate !== undefined) {
      return { status: 'in-progress', installedVersion: startingUpdate.fromVersion }
    }
    const manager = managerOf()
    const matches = [...jobs.values()].filter((job) => job.name === SELF_NAME && job.requestId === requestId)
    const activeJob = matches.filter(isActiveJob).sort((a, b) => b._seq - a._seq)[0]
    const terminalJob = matches
      .filter((job) => job.state === 'succeeded' || job.state === 'failed')
      .sort((a, b) => b._seq - a._seq)[0]

    let fresh = null
    if (isPlainObject(manager)) fresh = await readFreshBundle(manager, SELF_NAME)
    const current = fresh !== null && fresh.ok && isPlainObject(fresh.bundle) ? fresh.bundle : undefined
    const observedVersion = installedVersionOf(current)
    const inProgress = () => ({
      status: 'in-progress',
      ...(observedVersion === undefined ? {} : { installedVersion: observedVersion }),
    })

    if (activeJob !== undefined) return inProgress()
    if (terminalJob !== undefined && terminalJob.state === 'succeeded') {
      const version = typeof terminalJob.installedVersion === 'string' && terminalJob.installedVersion !== ''
        ? terminalJob.installedVersion
        : terminalJob.toVersion
      return succeededResult(version, terminalJob.requiresRestart === true)
    }
    if (!isPlainObject(manager)) return inProgress()
    if (fresh === null || !fresh.ok) {
      // A manager/list read can fail transiently while pnpm is rewriting
      // profile files. Keep polling instead of discarding the recovery record.
      return inProgress()
    }

    if (terminalJob !== undefined) {
      // A known failed job is terminal: classify against the live bundle.
      return classifySelf(fresh.bundle, {
        fromVersion,
        toVersion,
        targetCommit,
        requiresRestart: false,
        missingStatus: 'unknown',
      })
    }

    // No job in this Host: the old plugin instance may have been unloaded.
    // Ask the built-in manager whether the target install is still active,
    // racing it against a short bound so polling stays prompt.
    let waitResult
    if (typeof manager.waitForInstall === 'function') {
      const entry = trackInstall(manager, requestId)
      if (!entry.done) await waitForEntry(entry, selfStatusWaitMs)
      if (!entry.done) return inProgress()
      installWaiters.delete(requestId)
      if (entry.error !== undefined) {
        return inProgress()
      }
      waitResult = entry.result
      fresh = await readFreshBundle(manager, SELF_NAME)
      if (!fresh.ok) return inProgress()
    }
    const requiresRestart = (isPlainObject(waitResult) && waitResult.application === 'restart-required')
      || (pinJob !== undefined && pinJob.state === 'succeeded' && pinJob.result?.application === 'restart-required')
    return classifySelf(fresh.bundle, { fromVersion, toVersion, targetCommit, requiresRestart })
  }

  function classifySelf(bundle, { fromVersion, toVersion, targetCommit, requiresRestart, missingStatus }) {
    const current = isPlainObject(bundle) ? bundle : undefined
    if (current === undefined || current.installed !== true || current.availability !== 'profile') {
      // The bundle is temporarily absent (or unreadable) during replacement;
      // keep polling rather than declaring a rollback.
      return { status: missingStatus === 'unknown' ? 'unknown' : 'in-progress' }
    }
    if (typeof current.version === 'string' && current.version === toVersion
      && isSourcePinnedTo(current.source, targetCommit)) {
      return succeededResult(current.version, requiresRestart)
    }
    if (typeof current.version === 'string' && current.version === fromVersion) {
      return { status: 'rolled-back', installedVersion: current.version }
    }
    const version = typeof current.version === 'string' && current.version !== '' ? current.version : undefined
    return { status: 'unknown', ...(version === undefined ? {} : { installedVersion: version }) }
  }

  /* ------------------------ manager event hook -------------------------- */

  function noteManagerUpdateState(progress) {
    if (!isPlainObject(progress) || typeof progress.requestId !== 'string') return
    const phaseByStep = {
      checking: 'preparing',
      removing: 'removing',
      installing: 'installing',
      restoring: 'restoring',
    }
    const phase = phaseByStep[progress.step]
    if (phase === undefined) return
    for (const job of jobs.values()) {
      if (job.requestId !== progress.requestId || job.state !== 'running') continue
      if (job.phase === 'waiting-approval' || job.phase === 'done') continue
      job.phase = phase
    }
  }

  return {
    inspect,
    listGithubBundles,
    check,
    startPin,
    startUpdate,
    getJob,
    approveBuilds,
    selfStatus,
    noteManagerUpdateState,
    /** Read-only diagnostics used by tests and the Host wiring. */
    _internal: { jobs, pinJobs, startingUpdates, startingPins, purgeJobs, latestJobFor, nextSequence },
  }
}
