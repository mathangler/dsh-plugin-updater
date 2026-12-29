/**
 * Cordis entry for dsh-plugin-updater's Host half.
 *
 * The package's bundle patch inserts this module as `plugin-updater`. It
 * registers the owner-only local HTTP API used by ./client and delegates all
 * profile changes to the supported ctx.pluginManager service.
 */
import { readFileSync } from 'node:fs'
import { createUpdater } from './core.js'
import { createGithubClient, createRoute } from './host.js'

/** Cordis function-plugin name. */
export const name = 'plugin-updater'

/** The WebServer route carrier is the only hard service dependency. */
export const inject = ['webServer']

function contextService(ctx, key) {
  if (ctx !== null && typeof ctx === 'object' && typeof ctx.get === 'function') {
    try { return ctx.get(key) } catch (_error) { return undefined }
  }
  return undefined
}

const HOST_STATE_KEY = Symbol.for('dsh-plugin-updater.host-state.v1')

/**
 * Profile recomposition while updating any profile plugin can replace this
 * Host module while the old instance's update job keeps running. Keep the job
 * registry on the Node process so the replacement instance can still answer
 * `/job` polling for the same task.
 */
function sharedHostState() {
  let state = globalThis[HOST_STATE_KEY]
  if (state === null || typeof state !== 'object') {
    state = {
      jobs: new Map(),
      pinJobs: new Map(),
      startingUpdates: new Map(),
      startingPins: new Map(),
      sequence: 0,
    }
    Object.defineProperty(globalThis, HOST_STATE_KEY, { value: state, configurable: true })
  }
  return state
}

/**
 * Read the running DSH version from the installation manifest named by the
 * launcher-owned profileContext.installAnchor. This is the same running app
 * package version DSH compatibility checks use, without importing a private
 * DSH package or trusting a profile/node_modules copy.
 */
function runningDshVersion(ctx) {
  try {
    const profile = contextService(ctx, 'profileContext')
    if (profile === null || typeof profile !== 'object' || typeof profile.installAnchor !== 'string') return undefined
    const manifest = JSON.parse(readFileSync(profile.installAnchor, 'utf8'))
    return manifest !== null && typeof manifest === 'object' && typeof manifest.version === 'string'
      ? manifest.version
      : undefined
  } catch (_error) {
    return undefined
  }
}

/** @param {any} ctx Cordis plugin context */
export function apply(ctx) {
  const github = createGithubClient({ enableGh: true })
  const updater = createUpdater({
    getPluginManager: () => contextService(ctx, 'pluginManager'),
    github,
    sharedState: sharedHostState(),
    transportFor: ({ repo, commit }) => github.transportFor({ repo, commit }),
    profileDir: () => {
      const profile = contextService(ctx, 'profileContext')
      return profile !== null && typeof profile === 'object' && typeof profile.dir === 'string' ? profile.dir : undefined
    },
    runtimeVersion: () => runningDshVersion(ctx),
  })

  const route = createRoute({ updater, logger: ctx.logger })
  ctx.effect(() => ctx.webServer.register(route), 'plugin-updater: local HTTP API')

  if (typeof ctx.on === 'function') {
    ctx.effect(
      () => ctx.on('plugin-manager/update-state', (progress) => { updater.noteManagerUpdateState(progress) }),
      'plugin-updater: update progress',
    )
  }
}
