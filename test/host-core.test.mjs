import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createUpdater,
  evaluateDshRequirements,
  parseBundleSource,
  parseGitHubTarballUrl,
  readLockfileRecovery,
  SELF_NAME,
  UpdaterError,
} from '../lib/core.js'

const OLD = 'a'.repeat(40)
const NEW = 'b'.repeat(40)
const OLD2 = 'c'.repeat(40)
const CLIENT_ID = '11111111-1111-4111-8111-111111111111'
const CLIENT_ID_2 = '22222222-2222-4222-8222-222222222222'
const RUNTIME = '0.3.0-rc.4'

function fixedClock(start = 1_800_000_000_000) {
  let value = start
  const clock = () => value
  clock.advance = (ms) => { value += ms }
  clock.set = (next) => { value = next }
  return clock
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function makeBundle(overrides = {}) {
  return {
    name: 'demo',
    version: '1.0.0',
    enabled: true,
    official: false,
    installed: true,
    availability: 'profile',
    source: `github:acme/demo#${OLD}`,
    removable: true,
    rows: [],
    overrides: [],
    ...overrides,
  }
}

function goodManifest(overrides = {}) {
  return {
    name: 'demo',
    version: '1.1.0',
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    ...overrides,
  }
}

function fakeGithub({ head, manifest } = {}) {
  const calls = []
  const resolveHead = async (repo) => {
    calls.push({ kind: 'head', repo })
    if (head instanceof Error) throw head
    if (typeof head === 'function') return head(repo)
    return head ?? { branch: 'main', commit: NEW }
  }
  const readManifest = async (request) => {
    calls.push({ kind: 'manifest', request })
    if (manifest instanceof Error) throw manifest
    if (typeof manifest === 'function') return manifest(request)
    return manifest ?? goodManifest()
  }
  return { client: { resolveHead, readManifest }, calls }
}

function makeManager(initial = {}) {
  const state = {
    bundles: initial.bundles ?? [],
    updateCalls: [],
    installCalls: [],
    removeCalls: [],
    listCalls: [],
    waitCalls: [],
    exemptionCalls: 0,
    exemptions: initial.exemptions ?? { exemptions: {}, warnings: [] },
    updateImpl: initial.updateImpl,
    installImpl: initial.installImpl,
    removeImpl: initial.removeImpl,
    waitImpl: initial.waitImpl,
    exemptionError: initial.exemptionError,
    listError: initial.listError,
  }
  function setBundles(bundles) { state.bundles = bundles }
  function replaceBundle(name, patch) {
    state.bundles = state.bundles.map((bundle) => bundle.name === name ? { ...bundle, ...patch } : bundle)
  }
  function removeBundleEntry(name) {
    state.bundles = state.bundles.filter((bundle) => bundle.name !== name)
  }
  const manager = {
    async listBundles(options) {
      state.listCalls.push(options)
      if (state.listError) throw state.listError
      return state.bundles.map((bundle) => ({ ...bundle }))
    },
    async listVersionExemptions() {
      state.exemptionCalls += 1
      if (state.exemptionError) throw state.exemptionError
      return state.exemptions
    },
    async updateBundle(name, version, options) {
      state.updateCalls.push({ name, version, options })
      if (state.updateImpl) return state.updateImpl(name, version, options)
      throw new Error('updateImpl missing')
    },
    async installBundle(spec, options) {
      state.installCalls.push({ spec, options })
      if (state.installImpl) return state.installImpl(spec, options)
      throw new Error('installImpl missing')
    },
    async removeBundle(name) {
      state.removeCalls.push(name)
      if (state.removeImpl) return state.removeImpl(name)
      throw new Error('removeImpl missing')
    },
    async waitForInstall(requestId) {
      state.waitCalls.push(requestId)
      if (state.waitImpl) return state.waitImpl(requestId)
      return null
    },
  }
  return { manager, state, setBundles, replaceBundle, removeBundleEntry }
}

let uuidCounter = 0
function nextUuid() {
  uuidCounter += 1
  return `00000000-0000-4000-8000-${String(uuidCounter).padStart(12, '0')}`
}

function makeUpdater({ manager, github, profileDir, runtimeVersion = RUNTIME, clock = fixedClock(), selfStatusWaitMs, uuid = nextUuid, transportFor } = {}) {
  return createUpdater({
    pluginManager: manager,
    github: github?.client ?? github ?? fakeGithub().client,
    profileDir,
    runtimeVersion,
    clock,
    uuid,
    ...(transportFor === undefined ? {} : { transportFor }),
    ...(selfStatusWaitMs === undefined ? {} : { selfStatusWaitMs }),
  })
}

async function tempProfile(t, lockText) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-updater-core-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  if (lockText !== undefined) await writeFile(join(dir, 'pnpm-lock.yaml'), lockText, 'utf8')
  return dir
}

function lockfileText({
  name = 'demo',
  owner = 'acme',
  repo = 'demo',
  source = `github:${owner}/${repo}`,
  commit = OLD,
  version = '1.0.0',
  tarball,
  recordTarball,
  recordVersion = version,
  specifier = source,
  includeRecord = true,
} = {}) {
  const url = tarball ?? `https://codeload.github.com/${owner}/${repo}/tar.gz/${commit}`
  const resolutionTarball = recordTarball ?? url
  const lines = [
    "lockfileVersion: '9.0'",
    'importers:',
    '  .:',
    '    dependencies:',
    `      ${name}:`,
    `        specifier: '${specifier}'`,
    `        version: ${url}`,
    'packages:',
  ]
  if (includeRecord) {
    lines.push(
      `  '${name}@${url}':`,
      `    resolution: {gitHosted: true, tarball: '${resolutionTarball}'}`,
      `    version: ${recordVersion}`,
    )
  }
  return `${lines.join('\n')}\n`
}

async function settleJob(updater, jobId, wanted = ['succeeded', 'failed', 'awaiting-builds']) {
  for (let i = 0; i < 500; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1))
    const { job } = updater.getJob({ jobId })
    if (job && wanted.includes(job.state)) return job
  }
  const { job } = updater.getJob({ jobId })
  throw new Error(`job ${jobId} did not settle: ${JSON.stringify(job)}`)
}

function applied(extra = {}) {
  return { changed: true, application: 'applied', stage: 'install', target: 'demo', ...extra }
}

/* -------------------------------------------------------------------------- */
/* Parsing                                                                     */
/* -------------------------------------------------------------------------- */

test('parseBundleSource accepts only the narrow GitHub grammar', () => {
  assert.deepEqual(parseBundleSource('github:acme/demo'), {
    mode: 'rolling', repo: { owner: 'acme', repo: 'demo' }, source: 'github:acme/demo',
  })
  const pinned = parseBundleSource(`github:Acme-1/demo.js#${NEW.toUpperCase()}`)
  assert.equal(pinned.mode, 'pinned')
  assert.deepEqual(pinned.repo, { owner: 'Acme-1', repo: 'demo.js' })
  assert.equal(pinned.commit, NEW)
  for (const bad of [
    'acme/demo', 'github:acme', 'github:acme/demo/sub', 'github:acme/demo#main', `github:acme/demo#${'a'.repeat(39)}`,
    `github:acme/demo#${'a'.repeat(41)}`, `github:acme/demo#${OLD}extra`, `github:acme/demo#${OLD}#x`,
    'github:acme/demo name', 'github:../demo', 'github:acme/..', 'https://github.com/acme/demo',
    'git+https://github.com/acme/demo.git', 'npm:demo@1.0.0', 'file:../demo', 'github:acme/de mo',
    `GITHUB:acme/demo#${OLD}`,
  ]) {
    assert.equal(parseBundleSource(bad), undefined, `should reject ${JSON.stringify(bad)}`)
  }
})

test('parseGitHubTarballUrl recognizes commit tarballs only', () => {
  assert.deepEqual(parseGitHubTarballUrl(`https://codeload.github.com/acme/demo/tar.gz/${NEW}`), {
    repo: { owner: 'acme', repo: 'demo' }, commit: NEW,
  })
  assert.deepEqual(parseGitHubTarballUrl(`https://codeload.github.com/acme/demo/legacy.tar.gz/${NEW.toUpperCase()}`), {
    repo: { owner: 'acme', repo: 'demo' }, commit: NEW,
  })
  assert.deepEqual(parseGitHubTarballUrl(`https://github.com/acme/demo/archive/${NEW}.tar.gz`), {
    repo: { owner: 'acme', repo: 'demo' }, commit: NEW,
  })
  for (const bad of [
    'https://example.com/acme/demo/tar.gz/' + NEW,
    'https://codeload.github.com/acme/demo/tar.gz/main',
    `https://codeload.github.com/acme/demo/tar.gz/${'a'.repeat(39)}`,
    `https://github.com/acme/demo/archive/refs/heads/main.tar.gz`,
    `git+https://codeload.github.com/acme/demo/tar.gz/${NEW}`,
    'not a url',
  ]) {
    assert.equal(parseGitHubTarballUrl(bad), undefined, `should reject ${bad}`)
  }
})

/* -------------------------------------------------------------------------- */
/* Compatibility rules                                                         */
/* -------------------------------------------------------------------------- */

test('evaluateDshRequirements mirrors the DSH engines/peer rule', () => {
  assert.deepEqual(evaluateDshRequirements({ name: 'x', version: '1.0.0' }, RUNTIME), {})
  assert.deepEqual(evaluateDshRequirements({
    engines: { dsh: '^0.3.0-rc.4' }, peerDependencies: { '@deepseek-ai/dsh-tools': '^0.3.0' },
  }, RUNTIME), {})
  // own engines.dsh decides alone, even when peers are malformed or unsatisfied
  assert.deepEqual(evaluateDshRequirements({
    engines: { dsh: '^0.3.0-rc.4' }, peerDependencies: { '@deepseek-ai/dsh': 4 },
  }, RUNTIME), {})
  assert.deepEqual(evaluateDshRequirements({ engines: { dsh: '^0.4.0' } }, RUNTIME), { 'engines.dsh': '^0.4.0' })
  assert.deepEqual(evaluateDshRequirements({ engines: { dsh: '' } }, RUNTIME), { 'engines.dsh': '' })
  assert.deepEqual(evaluateDshRequirements({ engines: { dsh: 'workspace:*' } }, RUNTIME), { 'engines.dsh': 'workspace:*' })
  // peer deps: only DSH names count; workspace forms mean running version
  assert.deepEqual(evaluateDshRequirements({
    peerDependencies: { react: '^99', '@deepseek-ai/dsh': 'workspace:*', '@deepseek-ai/dsh-tools': 'workspace:^' },
  }, RUNTIME), {})
  assert.deepEqual(evaluateDshRequirements({
    peerDependencies: { '@deepseek-ai/dsh': '^0.4.0', '@deepseek-ai/dsh-tools': '^0.3.0-rc.4' },
  }, RUNTIME), { '@deepseek-ai/dsh': '^0.4.0' })
  // engines present without dsh falls through to peers
  assert.deepEqual(evaluateDshRequirements({
    engines: { node: '>=20' }, peerDependencies: { '@deepseek-ai/dsh': '^0.4.0' },
  }, RUNTIME), { '@deepseek-ai/dsh': '^0.4.0' })
  // empty/invalid range strings are unmet, non-string values are malformed
  assert.deepEqual(evaluateDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': '' } }, RUNTIME), { '@deepseek-ai/dsh': '' })
  assert.deepEqual(evaluateDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': 'not-a-range' } }, RUNTIME), { '@deepseek-ai/dsh': 'not-a-range' })
  assert.throws(() => evaluateDshRequirements({ engines: 'x' }, RUNTIME), /engines must be an object/)
  assert.throws(() => evaluateDshRequirements({ engines: { dsh: 5 } }, RUNTIME), /engines\.dsh must be a string/)
  assert.throws(() => evaluateDshRequirements({ peerDependencies: [] }, RUNTIME), /peerDependencies must be an object/)
  assert.throws(() => evaluateDshRequirements({ peerDependencies: { '@deepseek-ai/dsh': 5 } }, RUNTIME), /must be a string/)
})

/* -------------------------------------------------------------------------- */
/* Lockfile recovery                                                           */
/* -------------------------------------------------------------------------- */

test('readLockfileRecovery verifies specifier, tarball repo/commit and package version', async (t) => {
  const dir = await tempProfile(t, lockfileText({ commit: OLD2 }))
  const result = await readLockfileRecovery({
    profileDir: dir, name: 'demo', source: 'github:acme/demo', installedVersion: '1.0.0', repo: { owner: 'acme', repo: 'demo' },
  })
  assert.deepEqual(result, { ok: true, commit: OLD2, recordKey: `demo@https://codeload.github.com/acme/demo/tar.gz/${OLD2}` })

  for (const [lock, fragment] of [
    [lockfileText({ commit: OLD, recordVersion: '0.9.0' }), /does not equal installed version/],
    [lockfileText({ commit: OLD, specifier: 'github:acme/other' }), /specifier/],
    [lockfileText({ commit: OLD, owner: 'evil', source: 'github:acme/demo' }), /points at evil\/demo/],
    [lockfileText({ commit: OLD, recordTarball: `https://codeload.github.com/acme/demo/tar.gz/main` }), /not a GitHub commit tarball/],
    [lockfileText({ commit: OLD, includeRecord: false }), /no (?:packages section|matching package record)/],
    ["lockfileVersion: '9.0'\npackages: {}\n", /no importer dependency/],
    ['{ not yaml: [', /cannot parse/],
  ]) {
    const other = await tempProfile(t, lock)
    const res = await readLockfileRecovery({
      profileDir: other, name: 'demo', source: 'github:acme/demo', installedVersion: '1.0.0', repo: { owner: 'acme', repo: 'demo' },
    })
    assert.equal(res.ok, false)
    assert.match(res.detail, fragment)
  }
  const none = await tempProfile(t)
  const res = await readLockfileRecovery({
    profileDir: none, name: 'demo', source: 'github:acme/demo', installedVersion: '1.0.0', repo: { owner: 'acme', repo: 'demo' },
  })
  assert.equal(res.ok, false)
})

/* -------------------------------------------------------------------------- */
/* inspect                                                                     */
/* -------------------------------------------------------------------------- */

test('inspect is local, reports supported summaries, and never touches GitHub', async () => {
  const github = fakeGithub({ head: new Error('must not be called') })
  const clock = fixedClock()
  const bundle = makeBundle({ version: '1.2.3', source: 'github:acme/demo' })
  const { manager } = makeManager({ bundles: [bundle] })
  const updater = makeUpdater({ manager, github, clock })
  const value = await updater.inspect({ name: 'demo' })
  assert.deepEqual(value, {
    supported: true,
    self: false,
    bundle: {
      name: 'demo', version: '1.2.3', enabled: true, source: 'github:acme/demo',
      repo: { owner: 'acme', repo: 'demo' }, mode: 'rolling',
    },
    job: null,
  })
  assert.equal(github.calls.length, 0)

  const pinned = await makeUpdater({
    manager: makeManager({ bundles: [makeBundle({ source: `github:acme/demo#${NEW.toUpperCase()}` })] }).manager,
    github,
  }).inspect({ name: 'demo' })
  assert.equal(pinned.supported, true)
  assert.equal(pinned.bundle.mode, 'pinned')
  assert.equal(pinned.bundle.commit, NEW)
  assert.equal(github.calls.length, 0)
})

test('inspect handles self pinned, self rolling hint, unsupported sources and absent bundles', async () => {
  const github = fakeGithub({ head: new Error('no network') })
  const pinnedSelf = makeUpdater({
    manager: makeManager({ bundles: [makeBundle({ name: SELF_NAME, source: `github:acme/${SELF_NAME}#${OLD}` })] }).manager,
    github,
  })
  const pinned = await pinnedSelf.inspect({ name: SELF_NAME })
  assert.equal(pinned.supported, true)
  assert.equal(pinned.self, true)
  assert.equal(pinned.selfUnpinned, undefined)
  assert.equal(pinned.bundle.mode, 'pinned')
  assert.equal(pinned.bundle.commit, OLD)

  const rollingSelf = await makeUpdater({
    manager: makeManager({ bundles: [makeBundle({ name: SELF_NAME, source: `github:acme/${SELF_NAME}` })] }).manager,
    github,
  }).inspect({ name: SELF_NAME })
  assert.equal(rollingSelf.supported, false)
  assert.equal(rollingSelf.self, true)
  assert.equal(rollingSelf.selfUnpinned, true)

  for (const [bundle, code] of [
    [makeBundle({ source: 'demo@^1.0.0' }), 'unsupported-source'],
    [makeBundle({ source: 'git+https://github.com/acme/demo.git' }), 'unsupported-source'],
    [makeBundle({ source: 'github:acme/demo#main' }), 'unsupported-source'],
    [makeBundle({ source: 'github:acme/demo/subdir' }), 'unsupported-source'],
    [makeBundle({ official: true }), 'official-unsupported'],
    [makeBundle({ readOnlyReason: 'management-required' }), 'read-only'],
    [makeBundle({ availability: 'installation' }), 'not-profile-bundle'],
    [makeBundle({ installed: false }), 'not-profile-bundle'],
    [makeBundle({ version: undefined }), 'version-invalid'],
  ]) {
    const res = await makeUpdater({
      manager: makeManager({ bundles: [bundle] }).manager, github,
    }).inspect({ name: 'demo' })
    assert.equal(res.supported, false, code)
    assert.equal(res.code, code)
  }
  const absent = await makeUpdater({ manager: makeManager({ bundles: [] }).manager, github }).inspect({ name: 'demo' })
  assert.equal(absent.supported, false)
  assert.equal(absent.code, 'not-installed')

  const noManager = await makeUpdater({ manager: undefined, github })
  const missing = await noManager.inspect({ name: 'demo' })
  assert.equal(missing.supported, false)
  assert.equal(missing.code, 'manager-unavailable')
  await assert.rejects(() => noManager.inspect({}), /name must be a non-empty string/)
})

test('check refuses npm and official bundles without contacting GitHub', async () => {
  const github = fakeGithub({ head: new Error('must not be called') })
  for (const [bundle, code] of [
    [makeBundle({ source: 'dsh-context@0.99.1' }), 'unsupported-source'],
    [makeBundle({ source: 'demo@^1.0.0' }), 'unsupported-source'],
    [makeBundle({ official: true, source: 'github:acme/demo' }), 'official-unsupported'],
    [makeBundle({ availability: 'installation', source: 'github:acme/demo' }), 'not-profile-bundle'],
  ]) {
    const { manager } = makeManager({ bundles: [bundle] })
    const updater = makeUpdater({ manager, github })
    const result = await updater.check({ name: 'demo' })
    assert.equal(result.status, 'unsupported')
    assert.equal(result.code, code)
    assert.equal(github.calls.length, 0)
  }
});

test('inspect exposes a verified self-pin candidate without touching GitHub', async (t) => {
  const bundle = makeBundle({
    name: SELF_NAME,
    version: '0.1.2',
    source: `github:acme/${SELF_NAME}`,
  })
  const github = fakeGithub({ head: new Error('network must not be used') })
  const profileDir = await tempProfile(t, lockfileText({
    name: SELF_NAME,
    owner: 'acme',
    repo: SELF_NAME,
    version: '0.1.2',
    commit: OLD,
  }))
  const res = await makeUpdater({
    manager: makeManager({ bundles: [bundle] }).manager,
    github,
    profileDir,
  }).inspect({ name: SELF_NAME })
  assert.equal(res.selfUnpinned, true)
  assert.deepEqual(res.pin, {
    commit: OLD,
    version: '0.1.2',
    enabled: true,
    repo: { owner: 'acme', repo: SELF_NAME },
  })
  assert.equal(github.calls.length, 0)

  const noLock = await makeUpdater({
    manager: makeManager({ bundles: [bundle] }).manager,
    github,
    profileDir: await tempProfile(t),
  }).inspect({ name: SELF_NAME })
  assert.equal(noLock.selfUnpinned, true)
  assert.equal(noLock.pin, undefined)
  assert.match(noLock.pinDetail, /pnpm-lock\.yaml/)
  assert.equal(github.calls.length, 0)
})

test('listGithubBundles lists supported GitHub bundles and includes pinned source and pin candidates only', async (t) => {
  const github = fakeGithub({ head: new Error('list must not touch GitHub') })
  const rolling = makeBundle({ name: 'alpha-updater', version: '1.0.0', source: 'github:acme/alpha-updater' })
  const pinned = makeBundle({ name: 'beta-updater', version: '2.0.0', source: `github:acme/beta-updater#${OLD}` })
  const selfRolling = makeBundle({ name: SELF_NAME, version: '0.1.7', source: `github:acme/${SELF_NAME}` })
  const profileDir = await tempProfile(t, lockfileText({
    name: SELF_NAME, owner: 'acme', repo: SELF_NAME, version: '0.1.7', commit: OLD,
  }))
  const ignored = [
    makeBundle({ name: 'registry-demo', source: 'demo@^1.0.0' }),
    makeBundle({ name: 'official-demo', source: 'github:acme/official-demo', official: true }),
    makeBundle({ name: 'readonly-demo', source: 'github:acme/readonly-demo', readOnlyReason: 'management-required' }),
    makeBundle({ name: 'installation-demo', source: 'github:acme/installation-demo', availability: 'installation' }),
    makeBundle({ name: 'missing-demo', source: 'github:acme/missing-demo', installed: false }),
  ]
  const { manager } = makeManager({ bundles: [rolling, pinned, selfRolling, ...ignored] })
  const updater = makeUpdater({ manager, github, profileDir })
  const items = await updater.listGithubBundles()
  assert.deepEqual(items.map((item) => item.bundle?.name || item.pin?.repo?.repo), ['alpha-updater', 'beta-updater', SELF_NAME])
  assert.equal(items[0].supported, true)
  assert.equal(items[0].bundle.mode, 'rolling')
  assert.equal(items[1].supported, true)
  assert.equal(items[1].bundle.mode, 'pinned')
  assert.equal(items[1].bundle.commit, OLD)
  const self = items[2]
  assert.equal(self.supported, false)
  assert.equal(self.selfUnpinned, true)
  assert.equal(self.bundle.name, SELF_NAME)
  assert.equal(self.bundle.mode, 'rolling')
  assert.equal(self.bundle.version, '0.1.7')
  assert.equal(self.pin.commit, OLD)
  assert.equal(github.calls.length, 0)

  updater._internal.jobs.set('job-running', {
    id: 'job-running', _seq: 1, name: 'alpha-updater', requestId: CLIENT_ID, mode: 'migrate',
    fromVersion: '1.0.0', toVersion: '1.1.0', state: 'running', phase: 'removing',
  })
  const withJob = await updater.listGithubBundles()
  assert.equal(withJob[0].job.id, 'job-running')
  assert.equal(withJob[1].job, undefined)

  const broken = makeManager({ bundles: [rolling] })
  broken.state.listError = new Error('listing unavailable')
  await assert.rejects(
    () => makeUpdater({ manager: broken.manager, github }).listGithubBundles(),
    (error) => error.code === 'manager-unavailable' && /listing unavailable/.test(error.message),
  )
})

test('self-pin reinstalls the same version from its lockfile commit exactly once', async (t) => {
  const version = '0.1.2'
  const oldSource = `github:acme/${SELF_NAME}`
  const pinnedSource = `github:acme/${SELF_NAME}#${OLD}`
  const bundle = makeBundle({ name: SELF_NAME, version, enabled: true, source: oldSource })
  const profileDir = await tempProfile(t, lockfileText({
    name: SELF_NAME, owner: 'acme', repo: SELF_NAME, version, commit: OLD,
  }))
  const gate = deferred()
  const { manager, state } = makeManager({
    bundles: [bundle],
    installImpl: async (spec, options) => {
      state.bundles = [{ ...bundle, source: pinnedSource }]
      return gate.promise
    },
  })
  const transports = []
  const updater = makeUpdater({
    manager,
    github: fakeGithub({ head: new Error('network must not be used') }),
    profileDir,
    transportFor: async ({ repo, commit }) => {
      transports.push({ repo, commit })
      return `github:acme/${SELF_NAME}#${commit}`
    },
  })
  assert.deepEqual(await updater.startPin({ name: SELF_NAME, requestId: CLIENT_ID }), {
    started: true,
    requestId: CLIENT_ID,
    commit: OLD,
    version,
  })
  while (state.installCalls.length === 0) await new Promise(resolve => setTimeout(resolve, 1))
  assert.deepEqual(transports, [{ repo: { owner: 'acme', repo: SELF_NAME }, commit: OLD }])
  assert.equal(state.installCalls.length, 1)
  assert.equal(state.installCalls[0].spec, `github:acme/${SELF_NAME}#${OLD}`)
  assert.deepEqual(state.installCalls[0].options, {
    enabled: true,
    expected: { name: SELF_NAME, version },
    requestId: CLIENT_ID,
  })
  assert.equal(state.updateCalls.length, 0)
  assert.equal(state.removeCalls.length, 0)
  const statusBody = {
    name: SELF_NAME,
    requestId: CLIENT_ID,
    fromVersion: version,
    toVersion: version,
    targetCommit: OLD,
    startedAt: 1,
  }
  assert.equal((await updater.selfStatus(statusBody)).status, 'in-progress')
  gate.resolve(applied({ target: SELF_NAME }))
  let final
  for (let i = 0; i < 100; i += 1) {
    await new Promise(resolve => setTimeout(resolve, 1))
    final = await updater.selfStatus(statusBody)
    if (final.status !== 'in-progress') break
  }
  assert.equal(final.status, 'succeeded')
  assert.equal(final.installedVersion, version)
  assert.equal(final.requiresRestart, false)
  assert.equal(state.installCalls.length, 1)
  await assert.rejects(
    async () => updater.startPin({ name: SELF_NAME, requestId: CLIENT_ID_2 }),
    (error) => error instanceof UpdaterError && error.code === 'invalid-state',
  )
})

test('self-pin failure keeps the rolling install and reports it as preserved', async (t) => {
  const version = '0.1.2'
  const bundle = makeBundle({ name: SELF_NAME, version, source: `github:acme/${SELF_NAME}` })
  const profileDir = await tempProfile(t, lockfileText({
    name: SELF_NAME, owner: 'acme', repo: SELF_NAME, version, commit: OLD,
  }))
  const { manager, state } = makeManager({
    bundles: [bundle],
    installImpl: async () => {
      state.bundles = [{ ...bundle }]
      throw new Error('pnpm failed; files restored')
    },
  })
  const updater = makeUpdater({
    manager,
    github: fakeGithub(),
    profileDir,
    transportFor: async ({ commit }) => `github:acme/${SELF_NAME}#${commit}`,
  })
  const started = await updater.startPin({ name: SELF_NAME, requestId: CLIENT_ID })
  assert.equal(started.started, true)
  let final
  for (let i = 0; i < 100; i += 1) {
    await new Promise(resolve => setTimeout(resolve, 1))
    final = await updater.selfStatus({
      name: SELF_NAME,
      requestId: CLIENT_ID,
      fromVersion: version,
      toVersion: version,
      targetCommit: OLD,
      startedAt: 1,
    })
    if (final.status !== 'in-progress') break
  }
  assert.deepEqual(final, { status: 'rolled-back', installedVersion: version })
  const pin = updater._internal.pinJobs.get(CLIENT_ID)
  assert.equal(pin.state, 'failed')
  assert.match(pin.error.message, /pnpm failed/)
  const inspected = await updater.inspect({ name: SELF_NAME })
  assert.equal(inspected.selfUnpinned, true)
  assert.equal(inspected.pin.commit, OLD)
})

test('self-pin refuses when the current commit cannot be verified or no transport works', async (t) => {
  const version = '0.1.2'
  const bundle = makeBundle({ name: SELF_NAME, version, source: `github:acme/${SELF_NAME}` })
  const github = fakeGithub()
  const withoutLock = makeUpdater({
    manager: makeManager({ bundles: [bundle] }).manager,
    github,
    profileDir: await tempProfile(t),
  })
  await assert.rejects(
    async () => withoutLock.startPin({ name: SELF_NAME, requestId: CLIENT_ID }),
    (error) => error instanceof UpdaterError && error.code === 'old-commit-unavailable' && error.status === 409,
  )
  assert.equal(withoutLock._internal.pinJobs.size, 0)
  assert.equal(github.calls.length, 0)

  const profileDir = await tempProfile(t, lockfileText({
    name: SELF_NAME, owner: 'acme', repo: SELF_NAME, version, commit: OLD,
  }))
  const { manager, state } = makeManager({ bundles: [bundle] })
  const noTransport = makeUpdater({
    manager, github, profileDir,
    transportFor: async () => { throw new Error('HTTPS and SSH both failed') },
  })
  await assert.rejects(
    async () => noTransport.startPin({ name: SELF_NAME, requestId: CLIENT_ID }),
    (error) => error instanceof UpdaterError && error.code === 'github-unreachable',
  )
  assert.equal(state.installCalls.length, 0)
  assert.equal(noTransport._internal.pinJobs.size, 0)
})

/* -------------------------------------------------------------------------- */
/* check                                                                       */
/* -------------------------------------------------------------------------- */

test('check offers migration for rolling bundle only after lockfile recovery verification', async (t) => {
  const profileDir = await tempProfile(t, lockfileText({ commit: OLD2 }))
  const clock = fixedClock(1_800_000_000_000)
  const { manager, state } = makeManager({ bundles: [makeBundle({ version: '1.0.0', enabled: false, source: 'github:acme/demo' })] })
  const github = fakeGithub({ manifest: goodManifest({ version: '1.1.0' }) })
  const updater = makeUpdater({ manager, github, profileDir, clock })
  const res = await updater.check({ name: 'demo' })
  assert.equal(res.status, 'update-available')
  assert.equal(res.mode, 'migrate')
  assert.deepEqual(res.bundle, {
    name: 'demo', version: '1.0.0', enabled: false, source: 'github:acme/demo',
    repo: { owner: 'acme', repo: 'demo' }, mode: 'rolling',
  })
  assert.equal(res.checkedAt, 1_800_000_000_000)
  assert.deepEqual(res.target, {
    version: '1.1.0', commit: NEW, spec: `github:acme/demo#${NEW}`, branch: 'main',
  })
  assert.deepEqual(github.calls, [
    { kind: 'head', repo: { owner: 'acme', repo: 'demo' } },
    { kind: 'manifest', request: { owner: 'acme', repo: 'demo', commit: NEW } },
  ])
  assert.equal(state.updateCalls.length, 0)
  assert.equal(state.removeCalls.length, 0)
  assert.equal(state.installCalls.length, 0)

  // A missing recovery point blocks before any update is offered.
  const noLock = await tempProfile(t)
  const blocked = await makeUpdater({ manager, github, profileDir: noLock, runtimeVersion: RUNTIME }).check({ name: 'demo' })
  assert.equal(blocked.status, 'blocked')
  assert.equal(blocked.code, 'old-commit-unavailable')
  assert.equal(blocked.target.version, '1.1.0')
  assert.equal(blocked.target.commit, NEW)
})

test('check pinned non-self is atomic and pinned self is self', async () => {
  const pinned = makeUpdater({
    manager: makeManager({ bundles: [makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })] }).manager,
    github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }),
  })
  const res = await pinned.check({ name: 'demo' })
  assert.equal(res.status, 'update-available')
  assert.equal(res.mode, 'atomic')
  assert.equal(res.target.spec, `github:acme/demo#${NEW}`)

  const self = makeUpdater({
    manager: makeManager({ bundles: [makeBundle({
      name: SELF_NAME, version: '1.0.0', source: `github:acme/${SELF_NAME}#${OLD}`,
    })] }).manager,
    github: fakeGithub({ manifest: goodManifest({ name: SELF_NAME, version: '1.1.0' }) }),
  })
  const selfRes = await self.check({ name: SELF_NAME })
  assert.equal(selfRes.status, 'update-available')
  assert.equal(selfRes.mode, 'self')
  assert.equal(selfRes.bundle.mode, 'pinned')

  const rollingSelf = await makeUpdater({
    manager: makeManager({ bundles: [makeBundle({ name: SELF_NAME, source: `github:acme/${SELF_NAME}` })] }).manager,
    github: fakeGithub(),
  }).check({ name: SELF_NAME })
  assert.equal(rollingSelf.status, 'unsupported')
})

test('check reports up-to-date before prerelease rejection, including equal or older versions', async () => {
  for (const [installed, candidate] of [
    ['2.0.0', '2.0.0-rc.1'],
    ['2.0.0', '2.0.0'],
    ['2.0.0', '1.9.9'],
  ]) {
    const updater = makeUpdater({
      manager: makeManager({ bundles: [makeBundle({ version: installed })] }).manager,
      github: fakeGithub({ manifest: goodManifest({ version: candidate }) }),
    })
    const res = await updater.check({ name: 'demo' })
    assert.equal(res.status, 'up-to-date', `${candidate} vs ${installed}`)
    assert.equal(res.head.version, candidate)
    assert.equal(res.head.commit, NEW)
    assert.equal(res.head.branch, 'main')
    assert.equal(typeof res.checkedAt, 'number')
  }
  // version ordering is decided before bundle declaration
  const noBundle = await makeUpdater({
    manager: makeManager({ bundles: [makeBundle({ version: '2.0.0' })] }).manager,
    github: fakeGithub({ manifest: { name: 'demo', version: '2.0.0' } }),
  }).check({ name: 'demo' })
  assert.equal(noBundle.status, 'up-to-date')
})

test('check blocks prerelease, name mismatch, invalid version, non-bundle and malformed manifests', async () => {
  const cases = [
    [goodManifest({ version: '1.1.0-beta.1' }), 'prerelease'],
    [goodManifest({ name: 'other' }), 'name-mismatch'],
    [goodManifest({ version: 'not-semver' }), 'version-invalid'],
    [goodManifest({ version: 'v1.2.0' }), undefined], // semver.valid accepts the v prefix
    [goodManifest({ name: 5 }), 'invalid-manifest'],
    [goodManifest({ dsh: undefined }), 'not-bundle'],
    [goodManifest({ dsh: { bundle: {} } }), 'not-bundle'],
    [goodManifest({ dsh: { bundle: { patch: 5 } } }), 'invalid-manifest'],
    [goodManifest({ dsh: { bundle: { patch: ['./a.yml', 5] } } }), 'invalid-manifest'],
    [goodManifest({ engines: 'oops' }), 'invalid-manifest'],
    [goodManifest({ engines: { dsh: 5 } }), 'invalid-manifest'],
    [goodManifest({ peerDependencies: { '@deepseek-ai/dsh': 5 } }), 'invalid-manifest'],
  ]
  for (const [manifest, expected] of cases) {
    const updater = makeUpdater({
      manager: makeManager({ bundles: [makeBundle({ version: '1.0.0' })] }).manager,
      github: fakeGithub({ manifest }),
    })
    const res = await updater.check({ name: 'demo' })
    if (expected === undefined) {
      assert.equal(res.status, 'update-available', `version ${manifest.version}`)
      assert.equal(res.target.version, 'v1.2.0')
    } else {
      assert.equal(res.status, 'blocked', `expected ${expected} for ${JSON.stringify(manifest)}`)
      assert.equal(res.code, expected)
      assert.equal(res.bundle.name, 'demo')
      assert.equal(res.target.commit, NEW)
      assert.equal(res.target.branch, 'main')
    }
  }
})

test('check blocks incompatible candidates and respects exact runtime exemptions', async () => {
  const manifest = goodManifest({ engines: { dsh: '^0.4.0' } })
  const github = fakeGithub({ manifest })
  let holder = makeManager({ bundles: [makeBundle({ version: '1.0.0' })] })
  const updater = makeUpdater({ manager: holder.manager, github })
  const blocked = await updater.check({ name: 'demo' })
  assert.equal(blocked.status, 'blocked')
  assert.equal(blocked.code, 'incompatible')
  assert.deepEqual(blocked.requirements, { 'engines.dsh': '^0.4.0' })
  assert.equal(blocked.target.version, '1.1.0')

  holder = makeManager({
    bundles: [makeBundle({ version: '1.0.0' })],
    exemptions: { exemptions: { 'demo@1.1.0': [RUNTIME] }, warnings: [] },
  })
  const exempted = await makeUpdater({ manager: holder.manager, github, runtimeVersion: RUNTIME }).check({ name: 'demo' })
  assert.equal(exempted.status, 'update-available')
  assert.equal(holder.state.exemptionCalls, 1)

  const wrongRuntime = makeUpdater({
    manager: makeManager({
      bundles: [makeBundle({ version: '1.0.0' })],
      exemptions: { exemptions: { 'demo@1.1.0': ['0.3.0-rc.3'] }, warnings: [] },
    }).manager,
    github,
    runtimeVersion: RUNTIME,
  })
  assert.equal((await wrongRuntime.check({ name: 'demo' })).code, 'incompatible')

  const peerManifest = goodManifest({
    engines: { node: '>=20' },
    peerDependencies: { '@deepseek-ai/dsh': 'workspace:*', '@deepseek-ai/dsh-tools': '^0.4.0' },
  })
  const peerBlocked = await makeUpdater({
    manager: makeManager({ bundles: [makeBundle({ version: '1.0.0' })] }).manager,
    github: fakeGithub({ manifest: peerManifest }),
  }).check({ name: 'demo' })
  assert.equal(peerBlocked.code, 'incompatible')
  assert.deepEqual(peerBlocked.requirements, { '@deepseek-ai/dsh-tools': '^0.4.0' })

  const malformed = await makeUpdater({
    manager: makeManager({ bundles: [makeBundle({ version: '1.0.0' })] }).manager,
    github: fakeGithub({ manifest: goodManifest({ peerDependencies: { '@deepseek-ai/dsh': 'not-a-range' } }) }),
  }).check({ name: 'demo' })
  assert.equal(malformed.code, 'incompatible')
  assert.deepEqual(malformed.requirements, { '@deepseek-ai/dsh': 'not-a-range' })
})

test('check maps transport/lookup/manager failures to typed lookup errors', async () => {
  const base = () => makeManager({ bundles: [makeBundle({ version: '1.0.0' })] })
  const expectCode = async (updater, code, fragment) => {
    await assert.rejects(() => updater.check({ name: 'demo' }), (error) => {
      assert.ok(error instanceof UpdaterError)
      assert.equal(error.code, code)
      if (fragment) assert.match(error.message, fragment)
      return true
    })
  }
  await expectCode(makeUpdater({
    manager: base().manager, github: fakeGithub({ head: new Error('connection refused') }),
  }), 'github-unreachable')
  await expectCode(makeUpdater({
    manager: base().manager,
    github: fakeGithub({ manifest: new UpdaterError('network', 'raw.githubusercontent.com returned HTTP 404') }),
  }), 'network')
  await expectCode(makeUpdater({
    manager: base().manager,
    github: fakeGithub({ manifest: new UpdaterError('manifest-too-large', 'too big') }),
  }), 'manifest-too-large')
  await expectCode(makeUpdater({
    manager: base().manager,
    github: fakeGithub({ manifest: new UpdaterError('manifest-invalid', 'bad json') }),
  }), 'manifest-invalid')
  await expectCode(makeUpdater({
    manager: base().manager, github: fakeGithub({ manifest: 'not an object' }),
  }), 'manifest-invalid')
  await expectCode(makeUpdater({ manager: undefined }), 'manager-unavailable')
  await expectCode(makeUpdater({
    manager: makeManager({
      bundles: [makeBundle({ version: '1.0.0' })],
      exemptionError: new Error('profile unreadable'),
    }).manager,
    github: fakeGithub({ manifest: goodManifest({ engines: { dsh: '^0.4.0' } }) }),
  }), 'manager-unavailable', /exemptions/)
})

test('each check reads the live bundle and GitHub state with no caching', async () => {
  const { manager, state, setBundles } = makeManager({ bundles: [makeBundle({ version: '1.0.0' })] })
  let manifest = goodManifest({ version: '1.1.0' })
  const github = fakeGithub({ manifest: () => manifest })
  const updater = makeUpdater({ manager, github })
  assert.equal((await updater.check({ name: 'demo' })).status, 'update-available')
  manifest = goodManifest({ version: '1.0.0' })
  assert.equal((await updater.check({ name: 'demo' })).status, 'up-to-date')
  setBundles([makeBundle({ version: '1.1.0' })])
  manifest = goodManifest({ version: '1.2.0' })
  const res = await updater.check({ name: 'demo' })
  assert.equal(res.status, 'update-available')
  assert.equal(res.bundle.version, '1.1.0')
  assert.equal(state.listCalls.length, 3)
  assert.equal(github.calls.filter((call) => call.kind === 'head').length, 3)
})

/* -------------------------------------------------------------------------- */
/* update/start validation                                                     */
/* -------------------------------------------------------------------------- */

function expectedFromCheck(check) {
  return {
    fromVersion: check.bundle.version,
    targetVersion: check.target.version,
    commit: check.target.commit,
    spec: check.target.spec,
    mode: check.mode,
  }
}

test('update/start validates requestId UUID and generated fallback', async () => {
  const { manager } = makeManager({ bundles: [makeBundle({ version: '1.0.0' })] })
  const github = fakeGithub()
  const updater = makeUpdater({ manager, github })
  const check = await updater.check({ name: 'demo' })
  const expected = expectedFromCheck(check)
  await assert.rejects(
    () => updater.startUpdate({ name: 'demo', expected, requestId: 'not-a-uuid' }),
    (error) => error instanceof UpdaterError && error.code === 'invalid-request-id',
  )
  await assert.rejects(() => updater.startUpdate({ name: 'demo', expected: { ...expected, mode: 'weird' } }), /expected\.mode/)
  assert.equal(manager.updateBundle, manager.updateBundle)
  // Generated requestId when omitted; use a manager whose updateBundle is controllable.
  const m = makeManager({
    bundles: [makeBundle({ version: '1.0.0' })],
    updateImpl: async () => ({ from: '1.0.0', to: '1.1.0', step: 'check', result: { changed: false, application: 'failed', stage: 'install', target: 'demo', error: { code: 'operation-error', diagnostic: 'nope' } } }),
  })
  const u2 = makeUpdater({ manager: m.manager, github, uuid: nextUuid })
  const started = await u2.startUpdate({ name: 'demo', expected })
  assert.equal(started.started, true)
  assert.match(started.job.requestId, /^[0-9a-f-]{36}$/)
  await settleJob(u2, started.job.id)
})

test('update/start uses the client requestId throughout and refuses stale or busy starts', async () => {
  const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
  const pending = deferred()
  const { manager, state } = makeManager({
    bundles: [bundle],
    updateImpl: async () => pending.promise,
  })
  const github = fakeGithub({ manifest: goodManifest({ version: '1.1.0' }) })
  const updater = makeUpdater({ manager, github })
  const check = await updater.check({ name: 'demo' })
  const expected = expectedFromCheck(check)

  // stale expected returns the fresh check and changes nothing
  const stale = await updater.startUpdate({ name: 'demo', expected: { ...expected, targetVersion: '9.9.9' } })
  assert.equal(stale.started, false)
  assert.equal(stale.stale, true)
  assert.equal(stale.check.status, 'update-available')
  assert.equal(state.updateCalls.length, 0)

  const started = await updater.startUpdate({ name: 'demo', expected, requestId: CLIENT_ID })
  assert.equal(started.started, true)
  assert.equal(started.job.requestId, CLIENT_ID)
  assert.equal(started.job.state, 'running')
  assert.equal(started.job.phase, 'preparing')
  assert.equal(started.job.enabled, true)
  assert.equal(started.job.mode, 'atomic')
  assert.equal(started.job.fromVersion, '1.0.0')
  assert.equal(started.job.toVersion, '1.1.0')
  assert.equal(started.job.targetCommit, NEW)
  assert.equal(started.job.targetSpec, `github:acme/demo#${NEW}`)

  // start returned before the updateBundle promise settled
  assert.equal(state.updateCalls.length, 1)
  assert.equal(state.updateCalls[0].options.requestId, CLIENT_ID)
  assert.equal(Object.prototype.hasOwnProperty.call(state.updateCalls[0].options, 'approvedBuilds'), false)
  assert.deepEqual(state.updateCalls[0].options, { spec: `github:acme/demo#${NEW}`, requestId: CLIENT_ID })
  assert.equal(state.updateCalls[0].name, 'demo')
  assert.equal(state.updateCalls[0].version, '1.1.0')

  // busy for same name
  const busyName = await updater.startUpdate({ name: 'demo', expected, requestId: CLIENT_ID_2 })
  assert.equal(busyName.started, false)
  assert.equal(busyName.busy, true)
  assert.equal(busyName.job.id, started.job.id)
  // same requestId from another name is also busy
  const other = makeManager({ bundles: [makeBundle({ name: 'other', source: 'github:acme/other' })] })
  const busyId = await updater.startUpdate({ name: 'other', expected: { ...expected, fromVersion: '1.0.0' }, requestId: CLIENT_ID })
  assert.equal(busyId.started, false)
  assert.equal(busyId.busy, true)
  assert.equal(busyId.job.requestId, CLIENT_ID)
  void other

  // inspect returns the active job for its package
  const inspected = await updater.inspect({ name: 'demo' })
  assert.equal(inspected.job.id, started.job.id)

  // resolving updateBundle completes the job; fresh listBundles then shows the target.
  let pendingResolved = false
  const originalList = manager.listBundles
  manager.listBundles = async (options) => {
    const list = await originalList(options)
    if (pendingResolved) return list.map((b) => b.name === 'demo' ? { ...b, version: '1.1.0', source: `github:acme/demo#${NEW}` } : b)
    return list
  }
  const jobPromise = settleJob(updater, started.job.id)
  pendingResolved = true
  pending.resolve({ from: '1.0.0', to: '1.1.0', step: 'install', result: applied({ target: 'demo' }) })
  const job = await jobPromise
  assert.equal(job.state, 'succeeded')
  assert.equal(job.phase, 'done')
  assert.equal(job.installedVersion, '1.1.0')
  assert.equal(job.requiresRestart, false)
  assert.equal(typeof job.finishedAt, 'number')
})

/* -------------------------------------------------------------------------- */
/* Atomic workflows                                                            */
/* -------------------------------------------------------------------------- */

test('concurrent update starts cannot both reserve the same install slot after transport probes', async () => {
  const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
  const gate = deferred()
  const pendingUpdate = deferred()
  let probes = 0
  const { manager, state } = makeManager({
    bundles: [bundle],
    updateImpl: async () => pendingUpdate.promise,
  })
  const updater = makeUpdater({
    manager,
    github: fakeGithub({ manifest: goodManifest({ version: '1.1.0' }) }),
    transportFor: async ({ repo, commit }) => {
      assert.deepEqual(repo, { owner: 'acme', repo: 'demo' })
      probes += 1
      await gate.promise
      return `github:acme/demo#${commit}`
    },
  })
  const check = await updater.check({ name: 'demo' })
  const expected = expectedFromCheck(check)
  const first = updater.startUpdate({ name: 'demo', expected, requestId: CLIENT_ID })
  const second = updater.startUpdate({ name: 'demo', expected, requestId: CLIENT_ID_2 })
  while (probes < 2) await new Promise((resolve) => setTimeout(resolve, 1))
  gate.resolve()
  const [one, two] = await Promise.all([first, second])
  const started = [one, two].find((result) => result.started === true)
  const busy = [one, two].find((result) => result.started === false)
  assert.ok(started, 'one request must own the install')
  assert.ok(busy, 'the concurrent request must be refused')
  assert.equal(busy.busy, true)
  assert.equal(busy.job.id, started.job.id)
  assert.equal(state.updateCalls.length, 1)
  pendingUpdate.resolve({
    from: '1.0.0', to: '1.1.0', step: 'check',
    result: { changed: false, application: 'failed', stage: 'install', target: 'demo', error: { code: 'operation-error', diagnostic: 'test cleanup' } },
  })
  await settleJob(updater, started.job.id, ['failed', 'succeeded'])
})

test('concurrent self-pin starts reserve only one install after transport probes', async (t) => {
  const version = '0.1.2'
  const bundle = makeBundle({ name: SELF_NAME, version, source: `github:acme/${SELF_NAME}` })
  const profileDir = await tempProfile(t, lockfileText({
    name: SELF_NAME, owner: 'acme', repo: SELF_NAME, version, commit: OLD,
  }))
  const gate = deferred()
  let probes = 0
  const { manager, state } = makeManager({
    bundles: [bundle],
    installImpl: async () => applied({ target: SELF_NAME }),
  })
  const updater = makeUpdater({
    manager,
    github: fakeGithub(),
    profileDir,
    transportFor: async ({ commit }) => {
      probes += 1
      await gate.promise
      return `github:acme/${SELF_NAME}#${commit}`
    },
  })
  const first = updater.startPin({ name: SELF_NAME, requestId: CLIENT_ID })
  const second = await updater.startPin({ name: SELF_NAME, requestId: CLIENT_ID_2 })
  assert.deepEqual(second, { started: false, busy: true, requestId: CLIENT_ID })
  for (let i = 0; i < 50 && probes < 1; i += 1) await new Promise((resolve) => setTimeout(resolve, 1))
  assert.equal(probes, 1, 'the second request must not begin probing while the first is reserved')
  gate.resolve()
  const one = await first
  assert.equal(one.started, true)
  await new Promise((resolve) => setTimeout(resolve, 5))
  assert.equal(state.installCalls.length, 1)
})

test('self-status stays in-progress while a self update start is still probing', async () => {
  const bundle = makeBundle({
    name: SELF_NAME, version: '1.0.0', source: `github:acme/${SELF_NAME}#${OLD}`,
  })
  const pendingUpdate = deferred()
  const gate = deferred()
  const { manager } = makeManager({
    bundles: [bundle],
    updateImpl: async () => pendingUpdate.promise,
  })
  const updater = makeUpdater({
    manager,
    github: fakeGithub({ manifest: goodManifest({ name: SELF_NAME, version: '1.1.0' }) }),
    transportFor: async ({ commit }) => {
      await gate.promise
      return `github:acme/${SELF_NAME}#${commit}`
    },
  })
  const check = await updater.check({ name: SELF_NAME })
  const expected = expectedFromCheck(check)
  const starting = updater.startUpdate({ name: SELF_NAME, expected, requestId: CLIENT_ID })
  await new Promise((resolve) => setTimeout(resolve, 5))
  const duringProbe = await updater.selfStatus({
    name: SELF_NAME, requestId: CLIENT_ID, fromVersion: '1.0.0', toVersion: '1.1.0',
    targetCommit: NEW, startedAt: 1,
  })
  assert.equal(duringProbe.status, 'in-progress')
  assert.equal(duringProbe.installedVersion, '1.0.0')
  gate.resolve()
  const started = await starting
  assert.equal(started.started, true)
  assert.equal(updater._internal.startingUpdates.size, 0)
  assert.equal((await updater.selfStatus({
    name: SELF_NAME, requestId: CLIENT_ID, fromVersion: '1.0.0', toVersion: '1.1.0',
    targetCommit: NEW, startedAt: 1,
  })).status, 'in-progress')
  pendingUpdate.resolve({
    from: '1.0.0', to: '1.1.0', step: 'check',
    result: { changed: false, application: 'failed', stage: 'install', target: SELF_NAME, error: { code: 'operation-error', diagnostic: 'test cleanup' } },
  })
  await settleJob(updater, started.job.id, ['failed', 'succeeded'])
})

test('atomic success requires target verification; restart-required is preserved', async () => {
  const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
  let targetInstalled = false
  const { manager, state } = makeManager({
    bundles: [bundle],
    updateImpl: async () => {
      targetInstalled = true
      return {
        from: '1.0.0', to: '2.0.0', step: 'install',
        result: applied({ application: 'restart-required', target: 'demo' }),
      }
    },
  })
  const originalList = manager.listBundles
  manager.listBundles = async (options) => {
    const list = await originalList(options)
    if (targetInstalled) return list.map((b) => b.name === 'demo' ? { ...b, version: '2.0.0', source: `github:acme/demo#${NEW}` } : b)
    return list
  }
  const github = fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) })
  const updater = makeUpdater({ manager, github })
  const check = await updater.check({ name: 'demo' })
  assert.equal(check.mode, 'atomic')
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const job = await settleJob(updater, started.job.id)
  assert.equal(job.state, 'succeeded')
  assert.equal(job.requiresRestart, true)
  assert.equal(job.installedVersion, '2.0.0')
  assert.equal(job.phase, 'done')
  assert.equal(state.updateCalls.length, 1)
  assert.deepEqual(state.updateCalls[0].options, { spec: `github:acme/demo#${NEW}`, requestId: CLIENT_ID })
})

test('failed atomic updates retain bounded native output with restore fallback', async () => {
  const longOutput = 'x'.repeat(70000)
  const cases = [
    { output: 'target pnpm output', restore: applied({ enabled: true }), expected: 'target pnpm output' },
    {
      restore: {
        changed: false, application: 'failed', stage: 'install', target: 'demo',
        error: { code: 'operation-error', diagnostic: 'restore failed' },
        packageResult: { kind: 'failed', output: 'restore pnpm output' },
      },
      expected: 'restore pnpm output',
    },
    { output: longOutput, restore: applied({ enabled: true }), expected: longOutput.slice(0, 64000) + '\n…' },
  ]
  for (const item of cases) {
    const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
    const { manager } = makeManager({
      bundles: [bundle],
      updateImpl: async () => ({
        from: '1.0.0', to: '2.0.0', step: 'install',
        result: {
          changed: false, application: 'failed', stage: 'install', target: 'demo',
          error: { code: 'operation-error', diagnostic: 'target failed' },
          ...(item.output === undefined ? {} : { packageResult: { kind: 'failed', output: item.output } }),
        },
        restore: item.restore,
      }),
    })
    const updater = makeUpdater({
      manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }),
    })
    const check = await updater.check({ name: 'demo' })
    const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
    const job = await settleJob(updater, started.job.id)
    assert.equal(job.state, 'failed')
    assert.equal(job.output, item.expected)
  }
})

test('atomic success verifies pinned source and enabled state, not only the version', async () => {
  for (const wrong of [
    { source: `github:acme/demo#${OLD2}`, enabled: true },
    { source: `github:acme/demo#${NEW}`, enabled: false },
  ]) {
    const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}`, enabled: true })
    let installed = false
    const { manager } = makeManager({
      bundles: [bundle],
      updateImpl: async () => {
        installed = true
        return { from: '1.0.0', to: '2.0.0', step: 'install', result: applied() }
      },
    })
    const originalList = manager.listBundles
    manager.listBundles = async (options) => {
      const list = await originalList(options)
      return installed
        ? list.map((item) => item.name === 'demo' ? { ...item, version: '2.0.0', ...wrong } : item)
        : list
    }
    const updater = makeUpdater({ manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }) })
    const check = await updater.check({ name: 'demo' })
    const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
    const job = await settleJob(updater, started.job.id)
    assert.equal(job.state, 'failed', JSON.stringify(wrong))
    assert.equal(job.error.code, 'rollback-failed')
    assert.match(job.error.detail, /verification-failed/)
    assert.match(job.error.detail, wrong.source !== `github:acme/demo#${NEW}` ? /does not match target/ : /enabled state/)
    assert.equal(job.rollback.attempted, false)
    assert.equal(job.rollback.succeeded, false)
  }
})

test('atomic success without fresh target confirmation becomes failed verification with rollback status', async () => {
  const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
  const { manager } = makeManager({
    bundles: [bundle],
    updateImpl: async () => ({
      from: '1.0.0', to: '2.0.0', step: 'install',
      result: applied(),
    }),
  })
  const updater = makeUpdater({
    manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }),
  })
  const check = await updater.check({ name: 'demo' })
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const job = await settleJob(updater, started.job.id)
  assert.equal(job.state, 'failed')
  assert.equal(job.error.code, 'verification-failed')
  assert.equal(job.rollback.attempted, false)
  assert.equal(job.rollback.succeeded, true)
  assert.equal(job.installedVersion, '1.0.0')
})

test('atomic pending builds requires explicit exact approval and reuses the same requestId', async () => {
  const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
  const { manager, state } = makeManager({
    bundles: [bundle],
    updateImpl: async (name, version, options) => {
      if (options.approvedBuilds === undefined) {
        return {
          from: '1.0.0', to: '2.0.0', step: 'install',
          result: {
            changed: false, application: 'failed', stage: 'install', target: 'demo',
            error: { code: 'operation-error', diagnostic: 'pnpm failed' },
            pendingBuilds: ['esbuild', '@scope/native', 'esbuild'],
            packageResult: { kind: 'failed', output: 'blocked build scripts output' },
          },
          restore: applied({ enabled: true }),
        }
      }
      return { from: '1.0.0', to: '2.0.0', step: 'install', result: applied() }
    },
  })
  let targetInstalled = false
  const originalList = manager.listBundles
  manager.listBundles = async (options) => {
    const list = await originalList(options)
    if (targetInstalled) return list.map((b) => b.name === 'demo' ? { ...b, version: '2.0.0', source: `github:acme/demo#${NEW}` } : b)
    return list
  }
  const updater = makeUpdater({
    manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }),
  })
  const check = await updater.check({ name: 'demo' })
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const awaiting = await settleJob(updater, started.job.id)
  assert.equal(awaiting.state, 'awaiting-builds')
  assert.equal(awaiting.phase, 'waiting-approval')
  assert.deepEqual(awaiting.pendingBuilds, ['esbuild', '@scope/native'])
  assert.equal(awaiting.error, undefined)
  assert.equal(awaiting.installedVersion, '1.0.0')
  assert.equal(awaiting.rollback.attempted, true)
  assert.equal(awaiting.rollback.succeeded, true)
  assert.equal(awaiting.rollback.version, '1.0.0')
  assert.equal(awaiting.output, 'blocked build scripts output')
  assert.equal(state.updateCalls.length, 1)
  assert.equal(Object.prototype.hasOwnProperty.call(state.updateCalls[0].options, 'approvedBuilds'), false)

  // invalid approval shapes / names never reach updateBundle
  for (const builds of [['esbuild'], ['esbuild', '@scope/native', 'extra'], 'esbuild', [5], []]) {
    await assert.rejects(
      async () => updater.approveBuilds({ jobId: started.job.id, builds }),
      (error) => error instanceof UpdaterError && error.code === 'invalid-builds' && error.status === 400,
      `invalid builds ${JSON.stringify(builds)}`,
    )
  }
  assert.equal(state.updateCalls.length, 1)

  // duplicates and reordering are accepted; canonical sorted unique names are passed.
  const approved = updater.approveBuilds({ jobId: started.job.id, builds: ['@scope/native', 'esbuild', '@scope/native'] })
  assert.equal(approved.state, 'running')
  assert.equal(approved.phase, 'preparing')
  assert.equal(approved.pendingBuilds, undefined)
  targetInstalled = true
  const done = await settleJob(updater, started.job.id)
  assert.equal(done.state, 'succeeded')
  assert.equal(done.output, undefined)
  assert.equal(done.installedVersion, '2.0.0')
  assert.equal(state.updateCalls.length, 2)
  assert.equal(state.updateCalls[1].options.requestId, CLIENT_ID)
  assert.deepEqual(state.updateCalls[1].options.approvedBuilds, ['@scope/native', 'esbuild'])
  assert.deepEqual(state.updateCalls[1].options.spec, `github:acme/demo#${NEW}`)
  assert.equal(state.updateCalls[1].version, '2.0.0')

  // approve on a non-awaiting job is an invalid-state error
  await assert.rejects(
    async () => updater.approveBuilds({ jobId: started.job.id, builds: ['esbuild'] }),
    (error) => error instanceof UpdaterError && error.code === 'invalid-state',
  )
  await assert.rejects(
    async () => updater.approveBuilds({ jobId: 'no-such-job', builds: [] }),
    (error) => error instanceof UpdaterError && error.code === 'job-not-found',
  )
})

test('atomic pending builds without a rollback reinstall awaits approval only when old remains installed', async () => {
  const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
  const { manager, state } = makeManager({
    bundles: [bundle],
    updateImpl: async () => ({
      from: '1.0.0', to: '2.0.0', step: 'install',
      result: {
        changed: false, application: 'failed', stage: 'install', target: 'demo',
        error: { code: 'operation-error', diagnostic: 'blocked build' },
        pendingBuilds: ['only-one'],
      },
    }),
  })
  const updater = makeUpdater({
    manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }),
  })
  const check = await updater.check({ name: 'demo' })
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const job = await settleJob(updater, started.job.id)
  assert.equal(job.state, 'awaiting-builds')
  assert.deepEqual(job.pendingBuilds, ['only-one'])
  assert.equal(job.rollback.attempted, false)
  assert.equal(job.rollback.succeeded, true)
  assert.equal(job.installedVersion, '1.0.0')
  assert.equal(state.updateCalls.length, 1)
})

test('atomic pending builds with failed or unverified rollback does not offer build retry', async () => {
  for (const scenario of ['restore-failed', 'old-missing']) {
    const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
    let first = true
    const { manager } = makeManager({
      bundles: [bundle],
      updateImpl: async () => {
        if (first) {
          first = false
          return {
            from: '1.0.0', to: '2.0.0', step: 'install',
            result: {
              changed: false, application: 'failed', stage: 'install', target: 'demo',
              error: { code: 'operation-error', diagnostic: 'blocked build' },
              pendingBuilds: ['esbuild'],
            },
            ...(scenario === 'restore-failed'
              ? { restore: { changed: false, application: 'failed', stage: 'install', target: 'demo', error: { code: 'operation-error', diagnostic: 'restore broke' } } }
              : {}),
          }
        }
        return { from: '1.0.0', to: '2.0.0', step: 'install', result: applied() }
      },
    })
    if (scenario === 'old-missing') {
      const original = manager.listBundles
      let removed = false
      manager.listBundles = async (options) => {
        const list = await original(options)
        if (!first && removed) return list.filter((b) => b.name !== 'demo')
        return list
      }
      const originalUpdate = manager.updateBundle
      manager.updateBundle = async (...args) => {
        removed = true
        return originalUpdate(...args)
      }
    }
    const updater = makeUpdater({
      manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }),
    })
    const check = await updater.check({ name: 'demo' })
    const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
    const job = await settleJob(updater, started.job.id)
    assert.equal(job.state, 'failed', scenario)
    assert.equal(job.pendingBuilds, undefined, scenario)
    assert.equal(job.rollback.succeeded, false, scenario)
    assert.equal(job.rollback.attempted, scenario === 'restore-failed')
    assert.equal(job.installedVersion, undefined, scenario)
    assert.equal(job.error.code, 'rollback-failed', scenario)
    assert.match(job.error.message, /previous version 1\.0\.0 is not installed/)
  }
})

test('atomic non-pending failure and pre-mutation refusal include rollback status', async () => {
  const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
  const failedInstall = {
    changed: false, application: 'failed', stage: 'install', target: 'demo',
    error: { code: 'operation-error', diagnostic: 'pnpm exploded' },
  }
  const { manager, state } = makeManager({
    bundles: [bundle],
    updateImpl: async () => ({
      from: '1.0.0', to: '2.0.0', step: 'install', result: failedInstall, restore: applied(),
    }),
  })
  const updater = makeUpdater({
    manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }),
  })
  const check = await updater.check({ name: 'demo' })
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const job = await settleJob(updater, started.job.id)
  assert.equal(job.state, 'failed')
  assert.equal(job.error.code, 'operation-error')
  assert.equal(job.error.message, 'pnpm exploded')
  assert.equal(job.rollback.attempted, true)
  assert.equal(job.rollback.succeeded, true)
  assert.equal(job.rollback.version, '1.0.0')
  assert.equal(job.installedVersion, '1.0.0')

  // check-stage refusal: nothing removed, rollback not attempted but old remains
  const { manager: m2 } = makeManager({
    bundles: [bundle],
    updateImpl: async () => ({
      from: '1.0.0', to: '2.0.0', step: 'check',
      result: { changed: false, application: 'failed', stage: 'install', target: 'demo', error: { code: 'incompatible-version', diagnostic: 'needs newer DSH' } },
    }),
  })
  const u2 = makeUpdater({ manager: m2, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }) })
  const c2 = await u2.check({ name: 'demo' })
  const s2 = await u2.startUpdate({ name: 'demo', expected: expectedFromCheck(c2), requestId: CLIENT_ID_2 })
  const j2 = await settleJob(u2, s2.job.id)
  assert.equal(j2.state, 'failed')
  assert.equal(j2.error.code, 'incompatible-version')
  assert.equal(j2.rollback.attempted, false)
  assert.equal(j2.rollback.succeeded, true)
  assert.equal(j2.installedVersion, '1.0.0')
  assert.equal(state.updateCalls.length, 1)
})

test('manager update-state events advance the active job phase', async () => {
  const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
  const pending = deferred()
  const { manager } = makeManager({ bundles: [bundle], updateImpl: async () => pending.promise })
  const updater = makeUpdater({ manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }) })
  const check = await updater.check({ name: 'demo' })
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  updater.noteManagerUpdateState({ requestId: 'other', step: 'installing' })
  assert.equal(updater.getJob({ jobId: started.job.id }).job.phase, 'preparing')
  updater.noteManagerUpdateState({ requestId: CLIENT_ID, step: 'removing' })
  assert.equal(updater.getJob({ jobId: started.job.id }).job.phase, 'removing')
  updater.noteManagerUpdateState({ requestId: CLIENT_ID, step: 'restoring' })
  assert.equal(updater.getJob({ jobId: started.job.id }).job.phase, 'restoring')
  pending.resolve({ from: '1.0.0', to: '2.0.0', step: 'install', result: applied() })
  // Fresh list must be target to succeed
  const original = manager.listBundles
  manager.listBundles = async (options) => (await original(options)).map((b) => b.name === 'demo' ? { ...b, version: '2.0.0', source: `github:acme/demo#${NEW}` } : b)
  // The pending was already resolved before listBundles switched; job will fail verification, which is fine for phase assertions.
  await settleJob(updater, started.job.id, ['succeeded', 'failed', 'awaiting-builds'])
  assert.equal(updater.getJob({ jobId: started.job.id }).job.phase, 'done')
})

/* -------------------------------------------------------------------------- */
/* Migration workflow                                                          */
/* -------------------------------------------------------------------------- */

async function migrationSetup(t, overrides = {}) {
  const profileDir = await tempProfile(t, overrides.lockText ?? lockfileText({ commit: OLD2 }))
  const bundle = makeBundle({
    version: '1.0.0', enabled: overrides.enabled ?? true, source: 'github:acme/demo',
  })
  const github = fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) })
  return { profileDir, bundle, github }
}

test('first migration removes, installs pinned target with original enabled state and verifies', async (t) => {
  const { profileDir, bundle, github } = await migrationSetup(t, { enabled: false })
  let installed = { ...bundle }
  const { manager, state } = makeManager({
    bundles: [bundle],
    removeImpl: async (name) => {
      assert.equal(name, 'demo')
      state.bundles = state.bundles.filter((b) => b.name !== 'demo')
      return { changed: true, application: 'applied', stage: 'remove', target: 'demo' }
    },
    installImpl: async (spec, options) => {
      state.installCalls.at(-1).spec === spec
      if (spec === `github:acme/demo#${NEW}`) {
        assert.deepEqual(options, {
          enabled: false,
          expected: { name: 'demo', version: '2.0.0' },
          requestId: CLIENT_ID,
        })
        installed = {
          ...bundle, version: '2.0.0', enabled: false, source: `github:acme/demo#${NEW}`,
        }
        state.bundles = [installed]
        return applied({ stage: 'install', enabled: false })
      }
      throw new Error(`unexpected install spec ${spec}`)
    },
  })
  const updater = makeUpdater({ manager, github, profileDir, runtimeVersion: RUNTIME })
  const check = await updater.check({ name: 'demo' })
  assert.equal(check.mode, 'migrate')
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  assert.equal(started.job.mode, 'migrate')
  assert.equal(started.job.enabled, false)
  const job = await settleJob(updater, started.job.id)
  assert.equal(job.state, 'succeeded')
  assert.equal(job.installedVersion, '2.0.0')
  assert.equal(job.requiresRestart, false)
  assert.equal(state.removeCalls.length, 1)
  assert.equal(state.installCalls.length, 1)
  assert.equal(state.installCalls[0].spec, `github:acme/demo#${NEW}`)
  assert.equal('requestId' in state.installCalls[0].options, true)
  assert.equal(state.installCalls[0].options.requestId, CLIENT_ID)
  assert.equal('approvedBuilds' in state.installCalls[0].options, false)
})

test('a non-canonical SSH spec is refused before any mutation', async (t) => {
  const { profileDir, bundle, github } = await migrationSetup(t)
  const { manager, state } = makeManager({ bundles: [bundle] })
  const updater = makeUpdater({
    manager,
    github,
    profileDir,
    transportFor: async ({ commit }) => `git+ssh://git@github.com/acme/demo.git#${commit}`,
  })
  const check = await updater.check({ name: 'demo' })
  await assert.rejects(
    () => updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID }),
    (error) => error.code === 'github-unreachable' && /did not name this pinned repository/.test(error.message),
  )
  assert.equal(state.removeCalls.length, 0)
  assert.equal(state.installCalls.length, 0)
  assert.equal(state.updateCalls.length, 0)
  assert.equal(updater._internal.jobs.size, 0)
  assert.equal(updater._internal.startingUpdates.size, 0)
})

test('migration target failure restores pinned old commit; pending builds then approve through updateBundle', async (t) => {
  const { profileDir, bundle, github } = await migrationSetup(t)
  const { manager, state } = makeManager({
    bundles: [bundle],
    removeImpl: async () => {
      state.bundles = state.bundles.filter((b) => b.name !== 'demo')
      return { changed: true, application: 'applied', stage: 'remove', target: 'demo' }
    },
    installImpl: async (spec, options) => {
      if (spec === `github:acme/demo#${NEW}`) {
        // Target fails due to build scripts; old version remains recoverable only via pinned old commit.
        state.bundles = []
        return {
          changed: false, application: 'failed', stage: 'install', target: 'demo',
          error: { code: 'operation-error', diagnostic: 'build scripts blocked' },
          pendingBuilds: ['esbuild', '@scope/native'],
          packageResult: { kind: 'failed', output: 'migration blocked build scripts output' },
        }
      }
      if (spec === `github:acme/demo#${OLD2}`) {
        assert.deepEqual(options, {
          enabled: true,
          expected: { name: 'demo', version: '1.0.0' },
        })
        state.bundles = [{ ...bundle, source: `github:acme/demo#${OLD2}` }]
        return applied()
      }
      throw new Error(`unexpected install spec ${spec}`)
    },
    updateImpl: async (name, version, options) => {
      // Approval retry: old is now pinned. The manager accepts updateBundle with approvedBuilds.
      if (options.approvedBuilds !== undefined) {
        assert.equal(name, 'demo')
        assert.equal(version, '2.0.0')
        assert.equal(options.spec, `github:acme/demo#${NEW}`)
        assert.equal(options.requestId, CLIENT_ID)
        assert.deepEqual(options.approvedBuilds, ['@scope/native', 'esbuild'])
        state.bundles = [{ ...bundle, version: '2.0.0', enabled: true, source: `github:acme/demo#${NEW}` }]
        return { from: '1.0.0', to: '2.0.0', step: 'install', result: applied() }
      }
      throw new Error('updateBundle should only run after approval for this migration case')
    },
  })
  const updater = makeUpdater({ manager, github, profileDir })
  const check = await updater.check({ name: 'demo' })
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const awaiting = await settleJob(updater, started.job.id)
  assert.equal(awaiting.state, 'awaiting-builds')
  assert.equal(awaiting.mode, 'migrate')
  assert.equal(awaiting.phase, 'waiting-approval')
  assert.deepEqual(awaiting.pendingBuilds, ['esbuild', '@scope/native'])
  assert.equal(awaiting.installedVersion, '1.0.0')
  assert.equal(awaiting.rollback.attempted, true)
  assert.equal(awaiting.rollback.succeeded, true)
  assert.equal(awaiting.rollback.version, '1.0.0')
  assert.equal(awaiting.output, 'migration blocked build scripts output')
  assert.equal(state.removeCalls.length, 1)
  assert.equal(state.installCalls.length, 2)
  assert.equal(state.installCalls[0].spec, `github:acme/demo#${NEW}`)
  assert.equal(state.installCalls[0].options.requestId, CLIENT_ID)
  assert.equal(state.installCalls[1].spec, `github:acme/demo#${OLD2}`)
  assert.equal(Object.prototype.hasOwnProperty.call(state.installCalls[1].options, 'requestId'), false)
  assert.equal(state.updateCalls.length, 0)

  await assert.rejects(
    async () => updater.approveBuilds({ jobId: started.job.id, builds: ['esbuild'] }),
    (error) => error instanceof UpdaterError && error.code === 'invalid-builds',
  )
  const approved = updater.approveBuilds({ jobId: started.job.id, builds: ['esbuild', '@scope/native'] })
  assert.equal(approved.state, 'running')
  assert.equal(approved.pendingBuilds, undefined)
  assert.equal(approved.installedVersion, undefined)
  const done = await settleJob(updater, started.job.id)
  assert.equal(done.state, 'succeeded')
  assert.equal(done.mode, 'migrate')
  assert.equal(done.installedVersion, '2.0.0')
  assert.equal(done.output, undefined)
  assert.equal(state.updateCalls.length, 1)
  assert.equal(state.updateCalls[0].options.requestId, CLIENT_ID)
})

test('migration rollback failure is critical, omits installedVersion and never offers approval', async (t) => {
  const { profileDir, bundle, github } = await migrationSetup(t)
  const { manager, state } = makeManager({
    bundles: [bundle],
    removeImpl: async () => {
      state.bundles = []
      return { changed: true, application: 'applied', stage: 'remove', target: 'demo' }
    },
    installImpl: async (spec) => {
      if (spec === `github:acme/demo#${NEW}`) {
        state.bundles = []
        return {
          changed: false, application: 'failed', stage: 'install', target: 'demo',
          error: { code: 'operation-error', diagnostic: 'target failed' },
          pendingBuilds: ['esbuild'],
        }
      }
      if (spec === `github:acme/demo#${OLD2}`) {
        // Restore claims failure and leaves the bundle absent.
        return {
          changed: false, application: 'failed', stage: 'install', target: 'demo',
          error: { code: 'operation-error', diagnostic: 'restore failed too' },
        }
      }
      throw new Error(`unexpected spec ${spec}`)
    },
  })
  const updater = makeUpdater({ manager, github, profileDir })
  const check = await updater.check({ name: 'demo' })
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const job = await settleJob(updater, started.job.id)
  assert.equal(job.state, 'failed')
  assert.equal(job.pendingBuilds, undefined)
  assert.equal(job.installedVersion, undefined)
  assert.equal(job.rollback.attempted, true)
  assert.equal(job.rollback.succeeded, false)
  assert.equal(typeof job.rollback.detail, 'string')
  assert.equal(job.error.code, 'rollback-failed')
  assert.match(job.error.message, /rollback to 1\.0\.0 failed/)
  assert.match(job.error.detail, /target failed/)
})

test('migration rollback must also restore the enabled state', async (t) => {
  const { profileDir, bundle, github } = await migrationSetup(t)
  const { manager, state } = makeManager({
    bundles: [bundle],
    removeImpl: async () => {
      state.bundles = []
      return { changed: true, application: 'applied', stage: 'remove', target: 'demo' }
    },
    installImpl: async (spec) => {
      if (spec === `github:acme/demo#${NEW}`) {
        state.bundles = []
        return { changed: false, application: 'failed', stage: 'install', target: 'demo', error: { code: 'operation-error', diagnostic: 'target failed' } }
      }
      state.bundles = [{ ...bundle, enabled: false, source: `github:acme/demo#${OLD2}` }]
      return applied()
    },
  })
  const updater = makeUpdater({ manager, github, profileDir })
  const check = await updater.check({ name: 'demo' })
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const job = await settleJob(updater, started.job.id)
  assert.equal(job.state, 'failed')
  assert.equal(job.rollback.attempted, true)
  assert.equal(job.rollback.succeeded, false)
  assert.equal(job.installedVersion, undefined)
  assert.equal(job.error.code, 'rollback-failed')
})

test('migration target verification requires version, pinned source and enabled state', async (t) => {
  for (const mutation of [
    { version: '2.0.0', enabled: false, source: `github:acme/demo#${NEW}` },
    { version: '2.0.0', enabled: true, source: 'github:acme/demo' },
    { version: '2.0.0', enabled: true, source: `github:other/demo#${NEW}` },
    { version: '2.0.0', enabled: true, source: `github:acme/demo#${OLD2}` },
  ]) {
    const { profileDir, bundle, github } = await migrationSetup(t)
    const { manager, state } = makeManager({
      bundles: [bundle],
      removeImpl: async () => {
        state.bundles = []
        return applied({ stage: 'remove' })
      },
      installImpl: async (spec) => {
        if (spec === `github:acme/demo#${NEW}`) {
          // Target reports success but leaves a bad installed state; restore fixes it.
          state.bundles = [{ ...bundle, ...mutation }]
          return applied()
        }
        state.bundles = [{ ...bundle, source: `github:acme/demo#${OLD2}` }]
        return applied()
      },
    })
    const updater = makeUpdater({ manager, github, profileDir })
    const check = await updater.check({ name: 'demo' })
    assert.equal(check.status, 'update-available')
    const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
    const job = await settleJob(updater, started.job.id)
    assert.equal(job.state, 'failed', JSON.stringify(mutation))
    assert.equal(job.error.code, 'verification-failed', JSON.stringify(mutation))
    assert.equal(job.rollback.attempted, true)
    assert.equal(job.rollback.succeeded, true)
    assert.equal(job.installedVersion, '1.0.0')
    assert.equal(state.installCalls.length, 2)
  }
})

test('failed or cancelled removal stops; recovery only if the bundle actually became absent', async (t) => {
  // Still present -> stop failed without recovery.
  {
    const { profileDir, bundle, github } = await migrationSetup(t)
    const { manager, state } = makeManager({
      bundles: [bundle],
      removeImpl: async () => ({
        changed: false, application: 'failed', stage: 'remove', target: 'demo',
        error: { code: 'operation-error', diagnostic: 'pnpm remove failed' },
      }),
    })
    const updater = makeUpdater({ manager, github, profileDir })
    const check = await updater.check({ name: 'demo' })
    const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
    const job = await settleJob(updater, started.job.id)
    assert.equal(job.state, 'failed')
    assert.equal(job.error.code, 'operation-error')
    assert.equal(job.error.message, 'pnpm remove failed')
    assert.equal(job.rollback.attempted, false)
    assert.equal(job.rollback.succeeded, true)
    assert.equal(job.installedVersion, '1.0.0')
    assert.equal(state.installCalls.length, 0)
  }
  // Absent after a cancelled removal -> recover pinned old commit and still report failed.
  {
    const { profileDir, bundle, github } = await migrationSetup(t)
    const { manager, state } = makeManager({
      bundles: [bundle],
      removeImpl: async () => {
        state.bundles = []
        return { changed: false, application: 'cancelled', stage: 'remove', target: 'demo' }
      },
      installImpl: async (spec, options) => {
        assert.equal(spec, `github:acme/demo#${OLD2}`)
        assert.deepEqual(options, { enabled: true, expected: { name: 'demo', version: '1.0.0' } })
        state.bundles = [{ ...bundle, source: `github:acme/demo#${OLD2}` }]
        return applied()
      },
    })
    const updater = makeUpdater({ manager, github, profileDir })
    const check = await updater.check({ name: 'demo' })
    const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
    const job = await settleJob(updater, started.job.id)
    assert.equal(job.state, 'failed')
    assert.equal(job.rollback.attempted, true)
    assert.equal(job.rollback.succeeded, true)
    assert.equal(job.rollback.version, '1.0.0')
    assert.equal(job.installedVersion, '1.0.0')
    assert.equal(state.installCalls.length, 1)
  }
})

test('invalid lockfile recovery prevents removal', async (t) => {
  const profileDir = await tempProfile(t, lockfileText({ commit: OLD2, recordVersion: '0.5.0' }))
  const bundle = makeBundle({ version: '1.0.0', source: 'github:acme/demo' })
  const { manager, state } = makeManager({ bundles: [bundle] })
  const updater = makeUpdater({ manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }), profileDir })
  const check = await updater.check({ name: 'demo' })
  assert.equal(check.status, 'blocked')
  assert.equal(check.code, 'old-commit-unavailable')
  // Even if invoked directly, the job re-verifies the lockfile before removing.
  assert.deepEqual(check.target, { version: '2.0.0', commit: NEW, branch: 'main' })
  const started = await updater.startUpdate({
    name: 'demo',
    expected: {
      fromVersion: '1.0.0', targetVersion: '2.0.0', commit: NEW,
      spec: `github:acme/demo#${NEW}`, mode: 'atomic',
    },
    requestId: CLIENT_ID,
  })
  assert.equal(started.started, false)
  assert.equal(started.stale, true)
  assert.equal(started.check.status, 'blocked')
  assert.equal(started.check.code, 'old-commit-unavailable')
  assert.equal(state.removeCalls.length, 0)
})

/* -------------------------------------------------------------------------- */
/* Job retention and lookup                                                    */
/* -------------------------------------------------------------------------- */

test('jobs are retained for 30 minutes after finishing but active jobs never expire', async () => {
  const clock = fixedClock()
  const bundle = makeBundle({ version: '1.0.0', source: `github:acme/demo#${OLD}` })
  let installed = false
  const { manager } = makeManager({
    bundles: [bundle],
    updateImpl: async () => {
      installed = true
      return { from: '1.0.0', to: '2.0.0', step: 'install', result: applied() }
    },
  })
  const original = manager.listBundles
  manager.listBundles = async (options) => {
    const list = await original(options)
    if (installed) return list.map((b) => b.name === 'demo' ? { ...b, version: '2.0.0', source: `github:acme/demo#${NEW}` } : b)
    return list
  }
  const updater = makeUpdater({ manager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }), clock })
  assert.deepEqual(updater.getJob({ jobId: 'missing' }), { job: null })
  const check = await updater.check({ name: 'demo' })
  const started = await updater.startUpdate({ name: 'demo', expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const job = await settleJob(updater, started.job.id)
  assert.equal(job.state, 'succeeded')
  const finishedAt = job.finishedAt
  clock.set(finishedAt + 30 * 60 * 1000)
  assert.notEqual(updater.getJob({ jobId: started.job.id }).job, null)
  assert.notEqual((await updater.inspect({ name: 'demo' })).job, null)
  clock.set(finishedAt + 30 * 60 * 1000 + 1)
  assert.deepEqual(updater.getJob({ jobId: started.job.id }), { job: null })
  assert.equal((await updater.inspect({ name: 'demo' })).job, null)

  // active job remains even after a long simulated wait
  const pending = deferred()
  const { manager: activeManager } = makeManager({ bundles: [bundle], updateImpl: async () => pending.promise })
  const activeUpdater = makeUpdater({ manager: activeManager, github: fakeGithub({ manifest: goodManifest({ version: '2.0.0' }) }), clock })
  const c2 = await activeUpdater.check({ name: 'demo' })
  const s2 = await activeUpdater.startUpdate({ name: 'demo', expected: expectedFromCheck(c2), requestId: CLIENT_ID_2 })
  clock.advance(24 * 60 * 60 * 1000)
  assert.notEqual(activeUpdater.getJob({ jobId: s2.job.id }).job, null)
  updater._internal.jobs.delete(s2.job.id)
})

/* -------------------------------------------------------------------------- */
/* self-status                                                                 */
/* -------------------------------------------------------------------------- */

function selfBundle(overrides = {}) {
  return makeBundle({
    name: SELF_NAME, version: '1.0.0', enabled: true,
    source: `github:acme/${SELF_NAME}#${OLD}`,
    ...overrides,
  })
}

function selfBody(overrides = {}) {
  return {
    name: SELF_NAME,
    requestId: CLIENT_ID,
    fromVersion: '1.0.0',
    toVersion: '2.0.0',
    targetCommit: NEW,
    startedAt: 1_800_000_000_000,
    ...overrides,
  }
}

test('self-status recovers terminal states from a fresh bundle when the job map vanished', async () => {
  const target = selfBundle({ version: '2.0.0', source: `github:acme/${SELF_NAME}#${NEW}` })
  const old = selfBundle()
  const cases = [
    [{ bundles: [target], waitImpl: async () => null }, { status: 'succeeded', installedVersion: '2.0.0', requiresRestart: false }],
    [{ bundles: [target], waitImpl: async () => ({ application: 'restart-required', changed: true, stage: 'install', target: SELF_NAME }) }, { status: 'succeeded', installedVersion: '2.0.0', requiresRestart: true }],
    [{ bundles: [old], waitImpl: async () => null }, { status: 'rolled-back', installedVersion: '1.0.0' }],
    [{ bundles: [], waitImpl: async () => null }, { status: 'in-progress' }],
    [{ bundles: [selfBundle({ version: '1.5.0', source: `github:acme/${SELF_NAME}#${OLD}` })], waitImpl: async () => null }, { status: 'unknown', installedVersion: '1.5.0' }],
    [{ bundles: [selfBundle({ version: '2.0.0', source: `github:acme/${SELF_NAME}` })], waitImpl: async () => null }, { status: 'unknown', installedVersion: '2.0.0' }],
  ]
  for (const [initial, expected] of cases) {
    const { manager, state } = makeManager(initial)
    const updater = makeUpdater({
      manager, github: fakeGithub(), profileDir: undefined, runtimeVersion: RUNTIME,
    })
    const result = await updater.selfStatus(selfBody())
    assert.deepEqual(result, expected, JSON.stringify(expected))
    assert.deepEqual(state.waitCalls, [CLIENT_ID])
  }
})

test('self-status keeps recovery in progress through transient manager/read failures', async () => {
  const locked = makeManager({ bundles: [selfBundle()], listError: new Error('list is locked') })
  assert.deepEqual(
    await makeUpdater({ manager: locked.manager, github: fakeGithub() }).selfStatus(selfBody()),
    { status: 'in-progress' },
  )
  assert.deepEqual(
    await makeUpdater({ manager: undefined, github: fakeGithub() }).selfStatus(selfBody()),
    { status: 'in-progress' },
  )
  const waitFailed = makeManager({
    bundles: [selfBundle()],
    waitImpl: async () => { throw new Error('wait is temporarily unavailable') },
  })
  assert.deepEqual(
    await makeUpdater({ manager: waitFailed.manager, github: fakeGithub() }).selfStatus(selfBody()),
    { status: 'in-progress', installedVersion: '1.0.0' },
  )
})

test('self-status validates request and target commit', async () => {
  const { manager } = makeManager({ bundles: [selfBundle()] })
  const updater = makeUpdater({ manager, github: fakeGithub() })
  await assert.rejects(() => updater.selfStatus(selfBody({ requestId: 'bad' })), (e) => e.code === 'invalid-request-id')
  await assert.rejects(() => updater.selfStatus(selfBody({ name: 'demo' })), (e) => e.code === 'invalid-request')
  await assert.rejects(() => updater.selfStatus(selfBody({ targetCommit: 'main' })), (e) => e.code === 'invalid-request')
  await assert.rejects(() => updater.selfStatus(selfBody({ startedAt: 'now' })), (e) => e.code === 'invalid-request')
  assert.equal((await manager.listBundles({})).length, 1)
})

test('self-status does not report rolled-back while a job or active install is running, and returns promptly', async () => {
  // Active in-memory job: old version is visible but job is still running.
  const old = selfBundle()
  const deferredUpdate = deferred()
  const { manager, state } = makeManager({
    bundles: [old],
    updateImpl: async () => deferredUpdate.promise,
  })
  const updater = makeUpdater({ manager, github: fakeGithub({ manifest: goodManifest({ name: SELF_NAME, version: '2.0.0' }) }) })
  const check = await updater.check({ name: SELF_NAME })
  const started = await updater.startUpdate({ name: SELF_NAME, expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const activeStatus = await updater.selfStatus(selfBody())
  assert.equal(activeStatus.status, 'in-progress')
  assert.equal(activeStatus.installedVersion, '1.0.0')
  // Resolve the job with an old-version rollback; known job map now terminal failed -> rolled-back.
  deferredUpdate.resolve({
    from: '1.0.0', to: '2.0.0', step: 'install',
    result: { changed: false, application: 'failed', stage: 'install', target: SELF_NAME, error: { code: 'operation-error', diagnostic: 'target failed' } },
    restore: applied(),
  })
  await settleJob(updater, started.job.id)
  // Job map has the failed job; fresh old -> rolled-back.
  const after = await updater.selfStatus(selfBody())
  assert.deepEqual(after, { status: 'rolled-back', installedVersion: '1.0.0' })
  assert.equal(state.updateCalls.length, 1)

  // No job in map, waitForInstall never settles: bounded race returns in-progress quickly.
  const stuck = new Promise(() => {})
  const { manager: m2, state: s2 } = makeManager({ bundles: [old], waitImpl: async () => stuck })
  const u2 = makeUpdater({ manager: m2, github: fakeGithub(), selfStatusWaitMs: 25 })
  const begin = Date.now()
  const pendingStatus = await u2.selfStatus(selfBody())
  const elapsed = Date.now() - begin
  assert.equal(pendingStatus.status, 'in-progress')
  assert.equal(pendingStatus.installedVersion, '1.0.0')
  assert.ok(elapsed < 1000, `took ${elapsed}ms`)
  assert.deepEqual(s2.waitCalls, [CLIENT_ID])
  // A second poll reuses the tracked pending waiter rather than issuing a new wait call.
  const again = await u2.selfStatus(selfBody())
  assert.equal(again.status, 'in-progress')
  assert.equal(s2.waitCalls.length, 1)
})

test('self-status uses fresh bundle after waitForInstall settles and terminal self jobs', async () => {
  const target = selfBundle({ version: '2.0.0', source: `github:acme/${SELF_NAME}#${NEW}` })
  const old = selfBundle()
  // Successful update with a known succeeded job in the map.
  const { manager } = makeManager({ bundles: [old] })
  const updater = makeUpdater({ manager, github: fakeGithub() })
  // Synthesize a succeeded job by running a normal update start and completion.
  const { manager: m, state } = makeManager({
    bundles: [old],
    updateImpl: async () => {
      state.bundles = [target]
      return { from: '1.0.0', to: '2.0.0', step: 'install', result: applied({ application: 'restart-required' }) }
    },
  })
  const u = makeUpdater({ manager: m, github: fakeGithub({ manifest: goodManifest({ name: SELF_NAME, version: '2.0.0' }) }) })
  const check = await u.check({ name: SELF_NAME })
  const started = await u.startUpdate({ name: SELF_NAME, expected: expectedFromCheck(check), requestId: CLIENT_ID })
  const done = await settleJob(u, started.job.id)
  assert.equal(done.state, 'succeeded')
  const status = await u.selfStatus(selfBody())
  assert.deepEqual(status, { status: 'succeeded', installedVersion: '2.0.0', requiresRestart: true })
  assert.equal(state.waitCalls.length, 0)

  // Failed job in map with bundle missing is terminal unknown, not an endless in-progress.
  let managerBundles = [old]
  const { manager: mf } = makeManager({ bundles: [old] })
  const uf = makeUpdater({ manager: mf, github: fakeGithub({ manifest: goodManifest({ name: SELF_NAME, version: '2.0.0' }) }) })
  const cf = await uf.check({ name: SELF_NAME })
  // Make update return a target failure with failed restore, then remove bundle to simulate the failed state.
  // Easier: drive a job via a manager whose updateBundle fails after removing the bundle.
  const mf2Holder = makeManager({
    bundles: [old],
    updateImpl: async () => {
      mf2Holder.state.bundles = []
      return {
        from: '1.0.0', to: '2.0.0', step: 'install',
        result: { changed: false, application: 'failed', stage: 'install', target: SELF_NAME, error: { code: 'operation-error', diagnostic: 'failed' } },
        restore: { changed: false, application: 'failed', stage: 'install', target: SELF_NAME, error: { code: 'operation-error', diagnostic: 'restore failed' } },
      }
    },
  })
  const uf2 = makeUpdater({ manager: mf2Holder.manager, github: fakeGithub({ manifest: goodManifest({ name: SELF_NAME, version: '2.0.0' }) }) })
  const cf2 = await uf2.check({ name: SELF_NAME })
  const sf2 = await uf2.startUpdate({ name: SELF_NAME, expected: expectedFromCheck(cf2), requestId: CLIENT_ID })
  const jf2 = await settleJob(uf2, sf2.job.id)
  assert.equal(jf2.state, 'failed')
  const failedStatus = await uf2.selfStatus(selfBody())
  assert.deepEqual(failedStatus, { status: 'unknown' })
  void updater; void check; void managerBundles; void old; void cf; void target
})
