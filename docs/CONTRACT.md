# dsh-plugin-updater internal contract

This document is the implementation contract between the Host and Client halves.
It is not end-user documentation.

## Ownership and boundaries

- `lib/index.js`, `lib/core.js`, `lib/host.js`: Host half (Cordis plugin, local HTTP API, migration/pin job state).
- `lib/client.js`: browser half (classic ModuleLoader script, React UI, native `plugins.tab` registration).
- `test/`, docs, package metadata: repository maintenance.

All visible UI text is localized Chinese/English. Source comments may be English.
The plugin never imports another Harness Client package, modifies another plugin's DOM, or edits profile files itself. It uses only public DSH slots, events and the `pluginManager` service.

`package.json` intentionally has **no `engines.dsh` field** and no DSH peer range. The package declares only its Node.js requirement. Compatibility with a running DSH is the user's decision; checks for candidate plugins still use the running DSH version and `pluginManager` exemptions.

## Host API

- Route prefix: `/plugin-updater`, registered with `ctx.webServer.register({ kind: 'prefix', path, auth: 'required', ... })`.
- Only `POST`, `content-type: application/json`, bounded body (<= 64 KiB), and `peer.principal.kind === 'owner'`.
- Response envelope: `{ ok: true, value }` or `{ ok: false, error: { code, message } }`.
- Endpoints: `inspect`, `list`, `check`, `pin/start`, `update/start`, `job`, `job/approve`, `self-status`. The Client posts to `/plugin-updater/<endpoint>`.

### BundleSummary

```ts
{
  name: string,
  version?: string,
  enabled: boolean,
  source: string,
  repo: { owner: string, repo: string },
  mode: 'rolling' | 'pinned',
  commit?: string // pinned only
}
```

Supported GitHub source grammar is deliberately narrow:

- `github:owner/repo` (rolling)
- `github:owner/repo#<40 hex>` (pinned)

`owner`/`repo` match `/^[A-Za-z0-9_.-]+$/`. Only installed, non-official profile bundles with `availability === 'profile'`, no `readOnlyReason`, and whose `BundleInfo.source` matches this grammar are supported. Registry, local/link/path, tarball, official/installation, private/other hosts, branch/tag refs and subpaths are unsupported.

### `inspect` — local only, never network

Request `{ name }`.

Response:

```ts
{
  supported: boolean,
  self: boolean,
  selfUnpinned?: boolean,
  pin?: {
    commit: string, // full commit verified from pnpm-lock.yaml
    version: string,
    enabled: boolean,
    repo: { owner: string, repo: string },
  },
  pinDetail?: string,
  code?: string,
  detail?: string,
  bundle?: BundleSummary,
  job?: JobSnapshot | null,
}
```

- Pinned updater itself (`name === 'dsh-plugin-updater'`): `supported:true, self:true`, pinned bundle.
- Rolling updater itself: `supported:false, self:true, selfUnpinned:true`, with `bundle` and, when the installed commit can be verified from the profile's `pnpm-lock.yaml`, a `pin` candidate and `bundle`. If verification fails, `pin` is absent and `pinDetail` explains why. The client shows the rolling card with a **Pin current commit** action only when `pin` exists; otherwise only the hint.
- Other unsupported/absent bundles: `supported:false` with a diagnostic code, or omitted from `list`.
- `includeJob` defaults to true and adds the latest Host job snapshot when one exists.

### `list`

Request is an ignored/empty JSON object. Response is an array sorted by bundle name, containing entries shaped like `inspect` results plus optional `job` for active jobs only. It lists installed bundles that are `supported === true` or `selfUnpinned === true`, and ignores unsupported/candidate-unavailable entries. It is local only and never touches GitHub. Manager read failures use the error envelope (`manager-unavailable`/`unknown`).

### `check` — manual network check

Request `{ name }`.

Response variants:

```ts
{ status:'unsupported', code:string, detail?:string }
{ status:'up-to-date', bundle:BundleSummary, checkedAt:number,
  head:{ branch:string, commit:string, version:string } }
{ status:'update-available', bundle:BundleSummary, checkedAt:number,
  mode:'atomic'|'migrate'|'self',
  target:{ version:string, commit:string, spec:string, branch:string } }
{ status:'blocked', bundle:BundleSummary, code:string,
  detail?:string, target?:{ version?:string, commit?:string, branch?:string },
  requirements?:Record<string,string> }
```

Transport/lookup failures use the error envelope (`network`, `github-unreachable`, `manifest-too-large`, `manifest-invalid`, `manager-unavailable`, `unknown`). The client normalizer may flatten a failed envelope for display.

Rules:

1. Resolve public GitHub default-branch HEAD with authenticated `gh api repos/<owner>/<repo>/commits/HEAD` when `gh` is available and logged in; fall back to the public GitHub REST API and then `git ls-remote --symref https://github.com/<owner>/<repo>.git HEAD`. Read `package.json` at that full commit through `gh api` when available, otherwise `raw.githubusercontent.com` (bounded), then the public GitHub contents API. The plugin never reads or stores GitHub tokens itself. No caching; a check never changes profile state.
2. Candidate must have the same package name, valid SemVer version, be strictly newer than installed, be non-prerelease, declare a DSH bundle, and pass compatibility against the running DSH: own `engines.dsh` decides alone when present; else every `peerDependencies` name equal to `@deepseek-ai/dsh` or starting `@deepseek-ai/dsh-` must match, using `semver.satisfies` with `includePrerelease:true`. `workspace:^`, `workspace:~`, `workspace:*` are allowed for peer deps and mean the running version. Respect exact `name@version` exemptions from `pluginManager.listVersionExemptions()`. Malformed fields block the candidate.
3. If candidate version is <= installed: `up-to-date` (even when HEAD is a prerelease).
4. `target.spec` is canonical `github:<owner>/<repo>#<head commit>`. `mode` is `migrate` for rolling non-self, `atomic` for pinned non-self, `self` for pinned self.
5. For rolling non-self bundles, `check` must verify the installed commit can be recovered from `<profileDir>/pnpm-lock.yaml` before returning `update-available`: the importer dependency has the rolling source specifier, and its resolved tarball points to the same owner/repo at a 40-hex commit with package version equal to the installed version. Otherwise return blocked `old-commit-unavailable`.

### Native fixed-commit updates (Client to DSH, not Host)

For a checked `update-available` pinned bundle, the **new client does not call `update/start`**. On button click it calls the `plugins.tab` slot owner's action:

```ts
props.update({
  packageName: bundle.name,
  version: check.target.version,
  spec: check.target.spec,
})
```

DSH's own Plugins page then opens its native update confirmation and executes `updateBundle` with the pinned spec, handling progress, logs, rollback, `approvedBuilds` and any self-reload. The updater draws no dialog, runs no Host job, and does not poll `self-status` for this path. If `props.update` is not a function, the client offers no update action. The same native path applies to a pinned updater's self-update.

### `update/start` — Host migration path (and legacy modes)

The new client uses this endpoint only with `mode:'migrate'` for rolling non-self bundles. The Host still accepts `atomic` and `self` for backward compatibility/API tests; the new client never sends those modes.

Request:

```ts
{
  name: string,
  expected: {
    fromVersion: string,
    targetVersion: string,
    commit: string,
    spec: string,
    mode: 'atomic'|'migrate'|'self'
  },
  requestId?: string
}
```

`requestId` is a client-generated UUID (Host generates one when omitted) and is validated. Before mutation the Host re-runs Check and refuses without changing anything when target/current details no longer match `expected`, returning `{ started:false, stale:true, check }`. If another active job exists for the name, return `{ started:false, busy:true, job }`. Otherwise return `{ started:true, job:JobSnapshot }` immediately and execute asynchronously; clients poll `job`. Do not await the whole update in an HTTP handler.

The Host probes the canonical GitHub HTTPS URL (`git ls-remote HEAD`, following Git URL rewrites) before mutation and refuses if HTTPS is unavailable; SSH is diagnostic only and never passed to pnpm. The canonical pinned target spec is always used for install and rollback.

### `job`

Request `{ jobId }`. Response `{ job: JobSnapshot | null }`. Unknown/expired jobs are `null`.

### `job/approve`

Request `{ jobId, builds: string[] }`.

- Allowed only while `job.state === 'awaiting-builds'`.
- `builds` must exactly equal the job's pending set after sorting/deduplicating; otherwise return the error envelope with code `invalid-builds`.
- Resumes the same job with explicit DSH `approvedBuilds`, returning the updated snapshot.
- Never pass `approvedBuilds` unless this endpoint was explicitly called with the exact names.

### `pin/start`

Request `{ name:'dsh-plugin-updater', requestId?: string }`.

One-shot bootstrap for a rolling installation of the updater itself:

1. Only the rolling updater with a verified `pin` candidate is eligible. Already-pinned installs are refused with `invalid-state`; unverified old commit is refused with `old-commit-unavailable` before mutation.
2. Probe canonical GitHub HTTPS as above; refuse with `github-unreachable` if unavailable.
3. Remember a pin job keyed by validated request id, return `{ started:true, requestId, commit, version }` immediately, then call DSH `installBundle(pinnedSpec, { enabled: current, expected:{ name, version }, requestId })` in the background.
4. `installBundle` may replace the existing Git package; no separate removal is performed. On success DSH saves the canonical pinned `github:` source. On failure DSH restores the rolling files and enabled state.
5. If a pin job is already running, return `{ started:false, busy:true, requestId }`. Pin jobs are not put into the update `jobs` map. The client uses `self-status` with the same request/pin fields to recover after reload.

### `self-status`

Request:

```ts
{
  name: 'dsh-plugin-updater',
  requestId: string,
  fromVersion: string,
  toVersion: string,
  targetCommit: string,
  startedAt: number
}
```

Response:

```ts
{ status:'in-progress', installedVersion?:string }
{ status:'succeeded', installedVersion:string, requiresRestart:boolean }
{ status:'rolled-back', installedVersion:string }
{ status:'unknown', installedVersion?:string }
```

The new client uses this only for pin recovery: it persists `{ name:'dsh-plugin-updater', requestId, fromVersion, toVersion, targetCommit, startedAt }` under `localStorage['dsh-plugin-updater:pin-pending']` before calling `pin/start`; for a pin, `fromVersion === toVersion === pin.version`. If a pending record exists on mount, the client resumes polling. While the Host route is unloaded/reloading, HTTP/transport/404 or malformed responses are treated as `in-progress` and polling is bounded (~120 attempts at 1s); exhaustion keeps the pending record and offers retry of status checking. Terminal `succeeded`/`rolled-back`/`unknown` clears the record and refreshes the list. A pre-start refusal clears the record.

The endpoint uses `pluginManager.waitForInstall(requestId)`, fresh `listBundles`, and in-memory jobs/pin jobs. It must not classify the old version as rolled back while a matching active job is running. Missing/transiently unreadable bundle while not proven terminal is `in-progress`; `unknown` requires a definite observation. A still-running pin job returns `in-progress`; once settled, outcome is classified from the fresh installed bundle. Keep calls prompt (bounded race against `waitForInstall`).

### JobSnapshot

```ts
{
  id: string,
  name: string,
  requestId: string,
  mode: 'atomic'|'migrate'|'self',
  fromVersion: string,
  toVersion: string,
  targetCommit: string,
  targetSpec: string,
  enabled: boolean,
  state: 'running'|'awaiting-builds'|'succeeded'|'failed',
  phase: 'preparing'|'removing'|'installing'|'restoring'|'verifying'|'waiting-approval'|'done',
  pendingBuilds?: string[],
  rollback?: { attempted: boolean, succeeded: boolean, version?: string, detail?: string },
  requiresRestart?: boolean,
  installedVersion?: string,
  error?: { code: string, message: string, detail?: string },
  startedAt: number,
  finishedAt?: number,
}
```

`state` is authoritative; `phase` is progress copy. Keep recent jobs in memory for at least 30 minutes. The client polls an active migration job about every 500ms while its panel is showing.

## Host job workflows

### Rolling migration (new client's `update/start` path)

1. Before removal, verify old commit from lockfile (same checks as `check`) and snapshot `bundle.enabled`.
2. `phase:'removing'`: call `pluginManager.removeBundle(name)`; stop on failed/cancelled removal. If the bundle is absent after failure/cancellation, still attempt recovery.
3. `phase:'installing'`: call `pluginManager.installBundle(targetSpec, { enabled: original, expected:{ name, version:targetVersion }, requestId })`.
4. On success (`applied` or `restart-required`), verify installed version, pinned source and enabled state.
5. On target failure (including pending builds), `phase:'restoring'`: call `installBundle('github:<owner>/<repo>#<oldCommit>', { enabled: original, expected:{ name, version:fromVersion } })` and verify old version/enabled state.
   - If rollback succeeded and target failed due to pending builds: `awaiting-builds`, record exact names and rollback info. Approval retries via `updateBundle` with the now-pinned old source, target spec and `approvedBuilds` under a fresh request id.
   - Other failure: `failed` with rollback result.
   - Rollback failure: `failed`, `rollback.attempted=true, succeeded=false`, no `installedVersion`; no build retry offered.
6. Successful migration leaves the target pinned; later updates go through DSH's native path, not a Host job.

### Legacy Host atomic / self modes

The Host still implements its earlier `atomic`/`self` update path using `pluginManager.updateBundle` with its own job snapshot, pending-build approval and recovery. It is not used by the new client (fixed updates use native `update()`, including self-update); it remains only for compatibility with older callers and existing regression tests. New documentation and UI must not present it as the current fixed-update execution path.

## Client behavior

- Classic `window.__ModuleLoader__.load({ id:'dsh-plugin-updater', factory })`. No second app root and no browser-only DSH package imports.
- `inject = ['slots','locale','remote']`. `apply(ctx)` effects:
  - inject one `<style data-plugin="dsh-plugin-updater">` using only DSH theme CSS variables (`--dsw-alias-*`, focus-ring tokens); no raw colors; remove on dispose.
  - register the `dshPluginUpdater` locale namespace with matching `en`/`zh` keys and placeholders.
  - if `ctx.remote.$on` exists, subscribe to `plugin-manager/changed`; dispose the listener on cleanup. Native manager events are forwarded to subscribed tab components, which reload `list` and clear stale check results. No DOM MutationObserver or polling of other plugins.
  - register exactly one native Plugins-page tab: `ctx.slots.inject('plugins.tab', () => ctx.slots.register({ name:'plugins.tab', id:'github-updater', order:20, label:()=>localizedTabTitle, locale:'dshPluginUpdater' }, GithubUpdaterTab))`. It does not register `plugins.detail.actions`.
- Component receives owner props including `t` (localized lookup for the namespace) and `update`. It renders a header, Refresh list button, optional inline flow panel, error/loading/empty messages and cards. Each card shows name, optional self badge, installed version, rolling/pinned badge, source, and at most one primary action plus check status.
- On mount and on list-refresh ticks, POST `list` (local only). Per-card Check is manual only: POST `check`, show checking, normalize result, and offer actions:
  - `selfUnpinned` with a verified `pin`: **Pin current commit** (confirmation flow); without candidate: hint only.
  - `update-available` with `mode:'migrate'` and rolling bundle: **Update to vX** opens the migration confirm panel; confirm calls `update/start` with `expected` built from the check and a generated requestId.
  - `update-available` with pinned bundle and a function `props.update`: **Update to vX** directly calls `props.update({ packageName, version, spec })`; no custom confirm/progress UI.
  - `up-to-date`, `blocked`, or check error: status text/reason plus **Check again**. Unsupported update shape: explanatory text.
- Flow panel is a small inline `<section aria-live="polite">` (not a modal, no focus trap). It shows:
  - migration confirmation; errors from refused/stale/busy start; then the active job's phase/progress, pending build names with explicit approval + decline actions, success/restart notice, failed/rollback/critical state and error; job missing notice. Closing is blocked while a pin status is exhausted? (Client keeps pending record; closing an exhausted pin panel is not allowed; other panels can close when not busy.)
  - pin confirmation with current short commit and warning; pin in-progress/exhausted/succeeded/rolled-back/unknown/error states; retry status on exhaustion; pending state persists across HMR.
  - The component polls `job` (~500ms) only while the visible flow is a running migration job; it reloads `list` when the job settles. It polls `self-status` (~1s) only while a pin flow is in progress or a saved pending record is being resumed.
- No detail-header measurement, no DOM parent traversal, no inline detail status/close button, no self-update pending record (`self-pending`), no custom modal portal or focus trap. Native `update()` owns confirmation/progress for fixed and self updates; DSH's `plugin-manager/changed` event brings the card back with fresh data.
- All text uses `t(key, vars)` via the namespace; English and Chinese dictionaries must have identical keys/placeholders. No `dangerouslySetInnerHTML`; errors/details are plain text.
