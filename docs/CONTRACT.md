# dsh-plugin-updater internal contract

This document is the implementation contract between the Host and Client halves.
It is not end-user documentation.

## Ownership

- `lib/index.js`, `lib/core.js`, `lib/host.js`: Host half (Cordis plugin + local HTTP API + update state machine).
- `lib/client.js`: browser half (classic ModuleLoader script, React UI).
- `test/`, docs, package metadata: Lead.

All visible UI text is localized Chinese/English. Source code comments may be English.
The plugin must never import another Harness Client package, modify another plugin's DOM, or write profile files itself.
The package declares no `engines.dsh` range and no DSH peer dependency; it deliberately does not constrain which DSH version may load it. Candidate-plugin checks still evaluate the running DSH version.

## Host API

- Route prefix: `/plugin-updater` registered with `ctx.webServer.register({kind:'prefix', path, auth:'required', ...})`.
- Only `POST`, `content-type: application/json`, bounded body (<= 64 KiB), and `peer.principal.kind === 'owner'`.
- Response envelope: `{ok:true,value}` or `{ok:false,error:{code,message}}`.
- Endpoints are `inspect`, `list`, `check`, `pin/start`, `update/start`, `job`, `job/approve` and `self-status`. The Client uses `fetch('/plugin-updater/' + endpoint, ...)` for `inspect`, `check`, `pin/start`, `update/start`, `job`, `job/approve` and `self-status`. `list` is a read-only local helper returning supported installed GitHub entries with active jobs; the current detail-page client does not depend on it.

### BundleSummary

```ts
{
  name: string,
  version: string,
  enabled: boolean,
  source: string,
  repo: { owner: string, repo: string },
  mode: 'rolling' | 'pinned',
  commit?: string, // present for pinned GitHub source
}
```

Supported source grammar is deliberately narrow:

- `github:owner/repo` (rolling)
- `github:owner/repo#<40 lowercase/uppercase hex>` (pinned)

Owner/repo match `/^[A-Za-z0-9_.-]+$/`. The source must be the `BundleInfo.source` of a profile-installed, non-official bundle with `availability === 'profile'`. Npm registry, local/link/path, tarball, official/installation, private/other hosts, branch/tag refs and monorepo subpaths are unsupported. The browser must render nothing for unsupported subjects, except the special self-unpinned hint below.

### `inspect` — local only, never network

Request: `{ name }`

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
  bundle?: BundleSummary,
  job?: JobSnapshot | null,
}
```

- Supported means buttons can be shown.
- The updater's own bundle (`name === 'dsh-plugin-updater'`):
  - pinned: supported, `self:true`, mode `self`.
  - rolling: `supported:false, self:true, selfUnpinned:true`. Inspect tries to verify the exact installed commit from `<profileDir>/pnpm-lock.yaml` and returns it as `pin` (with installed version, enabled state and repo). If verification fails, `pin` is absent and `pinDetail` explains why. Client shows a compact hint plus a **Pin current commit** button only when `pin` is present; otherwise only the hint.
- Other unsupported/invalid/absent bundles: `supported:false` with a diagnostic code, no UI.

### `check` — manual network check

Request: `{ name }`

Response variants:

```ts
{ status:'unsupported', code:string, detail?:string }
{ status:'up-to-date', bundle:BundleSummary, checkedAt:number,
  head:{ branch:string, commit:string, version:string } }
{ status:'update-available', bundle:BundleSummary, checkedAt:number,
  mode:'atomic'|'migrate'|'self',
  target:{ version:string, commit:string, spec:string, branch:string } }
{ status:'blocked', bundle:BundleSummary, code:string,
  detail?:string, target?:{version?:string, commit?:string, branch?:string},
  requirements?:Record<string,string> }
```

`blocked` codes include `prerelease`, `incompatible`, `not-bundle`, `name-mismatch`,
`version-invalid`, `invalid-manifest`, `old-commit-unavailable`.

A transport or lookup failure uses the envelope `{ok:false,error:{code,message}}` on the HTTP route;
when the Client helper flattens that envelope for display it may treat it as
`{status:'error', code, message}`. Codes include `network`, `github-unreachable`, `manifest-too-large`,
`manifest-invalid`, `manager-unavailable`, `unknown`.

Rules:

1. Resolve public GitHub default branch HEAD with an authenticated `gh api repos/<owner>/<repo>/commits/HEAD` when the `gh` CLI is available and logged in; otherwise use the unauthenticated public GitHub REST API (`/commits/HEAD`) and then `git ls-remote --symref https://github.com/<owner>/<repo>.git HEAD` as fallbacks. Read `package.json` at that **full commit** through `gh api` when available, otherwise from raw.githubusercontent.com (bounded size, timeout), then the public GitHub contents API. The plugin never reads or stores GitHub tokens itself; `gh` handles its own login. Any failure that cannot fall back is a typed lookup error.
2. Candidate must have the same package name, valid semver version, be strictly newer than installed, be non-prerelease, declare a DSH bundle, and pass compatibility against the running DSH version using DSH's rule: own `engines.dsh` decides alone when present; else every `peerDependencies` name equal to `@deepseek-ai/dsh` or starting `@deepseek-ai/dsh-` must match. Use `includePrerelease:true` and `semver.satisfies`. `workspace:^`, `workspace:~`, `workspace:*` are allowed for peer deps only and mean the running version. Respect exact `name@version` exemptions from `pluginManager.listVersionExemptions()`. Malformed fields are blocked, not crashes.
3. If candidate semver is <= installed: up-to-date (even if that HEAD happens to be a prerelease).
4. The check advertises canonical target spec `github:<owner>/<repo>#<head commit>` (the newest default-branch commit at check time). At `update/start`, before creating the job, the Host probes the canonical GitHub HTTPS URL with `git ls-remote HEAD` (which follows any user-configured Git URL rewrite). Only that canonical pinned spec is passed to DSH. pnpm 12 resolves every GitHub dependency form, including `git+ssh`, through HTTPS, so an SSH spec is never used as a transport choice. If SSH is reachable but HTTPS is not, the refusal message explains the Git URL-rewrite requirement. The start is refused before any mutation unless the HTTPS probe works. Rollout and rollback use the canonical pinned spec.
5. For rolling non-self bundles, `check` must verify the installed commit can be recovered from `<profileDir>/pnpm-lock.yaml` before returning update-available. Verify the importer dependency for `name` has the rolling source as specifier and its resolved tarball points at the same owner/repo with a 40-hex commit; verify the package record version equals the installed version. If not, return blocked `old-commit-unavailable`; never offer an update without a recovery point.
6. `mode` is `migrate` for rolling non-self, `atomic` for pinned non-self, `self` for pinned self.
7. No caching and no background check. Each call reads the live installed bundle first. A check never changes profile state.

### `pin/start`

Request: `{ name: 'dsh-plugin-updater', requestId?: string }`.

This is a one-shot bootstrap for an unpinned installation of the updater itself, not an update:

1. Only the rolling updater (`selfUnpinned:true`) with a verified `pin` candidate is eligible. Already-pinned installs are refused with `invalid-state`; a missing/unverified lockfile commit is refused with `old-commit-unavailable` before mutation.
2. Probe canonical GitHub HTTPS exactly as for update spec selection (an SSH probe may enrich diagnostics). If HTTPS does not work, refuse with `github-unreachable`; never pass an SSH spec to installBundle.
3. Remember a pin job keyed by the validated request id, return `{started:true, requestId, commit, version}` immediately, then call DSH `installBundle(pinnedSpec, { enabled: <current enabled>, expected: { name, version }, requestId })` in the background. Use the same version and enabled state.
4. `installBundle` may replace an existing Git package whose name is only discovered after pnpm runs. No separate removal is performed. On success DSH saves the canonical pinned `github:` source. On failure DSH restores the previous rolling files and enabled state.
5. Return `{started:false, busy:true, requestId}` if another pin job is already running. The Client may use `self-status` with the same request/pin fields to recover after reload: `fromVersion === toVersion === pin.version`, `targetCommit === pin.commit`. Do not put pin jobs into the update `jobs` map.

### `update/start`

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

`requestId` is a Client-generated UUID. The Client MUST generate it, persist its self-update
pending record with that exact id, and then send it here, so an unloaded old UI cannot lose the
only identifier. The Host validates the UUID shape (non-UUID is refused as `invalid-request-id`),
uses it as the job's `requestId`, and passes it to DSH `updateBundle`/install operations. If a
different active job already uses the id, return the busy result. If omitted, the Host generates
one. The same job `requestId` is reused for an approved-build retry of that job (the previous DSH
operation has settled). The Client prefers `job.requestId` from the response if it differs.

Before any mutation, re-run a fresh Check. Refuse without changing anything if the target/current details no longer match `expected`, returning
`{started:false, stale:true, check:CheckResponse}`. If another active job exists for `name`, return `{started:false, busy:true, job:JobSnapshot}`.

Otherwise create a job with a random request id and return `{started:true, job:JobSnapshot}` immediately; the update continues in the background and is polled with `job`. **Do not await the whole update in the HTTP handler.** The Host service must own the async work.

### `job`

Request `{ jobId }`. Response `{job: JobSnapshot | null}`. Unknown/expired jobs are `null`.

### `job/approve`

Request `{ jobId, builds: string[] }`.

- Allowed only while job.state is `awaiting-builds`.
- `builds` must be exactly the job's pending set after sorting/deduplicating; otherwise return `{ok:false, error:{code:'invalid-builds', ...}}` via the envelope helper (Host handler may throw a typed error).
- Resume the same job with explicit DSH `approvedBuilds`, returning the updated JobSnapshot.
- Never pass `approvedBuilds` unless this endpoint was called explicitly with the exact names.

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

The Client generates `requestId`, persists a pending self-update record in `localStorage`
**before** calling `update/start`, and sends the same id there. After HMR/new UI load it calls
`self-status` until terminal. While our Host route is unloaded during the gap between removal and
reinstallation, the Client treats HTTP/transport/404 failures or a non-envelope response for this
endpoint as `in-progress` and keeps polling (bounded), not as a terminal error.

This endpoint uses `pluginManager.waitForInstall(requestId)` (active target installation) plus
fresh `listBundles` and in-memory jobs/pin jobs. It must not classify the old version as rolled back while
an active job in this Host is still running. A start request reserves its `requestId` as in-progress
before its first network await and releases the reservation only after a job exists or the request is
refused, so a reload during the probe cannot clear the pending record early. If the manager or list read
is temporarily unavailable (or `waitForInstall` fails transiently), return `in-progress` and let the
Client keep polling; `unknown` requires a definite bundle observation. If the job map vanished because the old Host was
unloaded, old version stable + no active job means rolled back; missing bundle is still in-progress;
target version + matching repo/commit means succeeded. A still-running in-memory pin job returns
`in-progress`; after it settles, success/failure is classified from the fresh installed bundle.
During polling, return promptly rather than
waiting minutes on `waitForInstall` (bounded race); repeated calls are expected.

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

`state` is authoritative. `phase` is for progress copy. Keep recent jobs in memory for at least 30 minutes; an active job is returned by `inspect.job` for its package. The UI polls `job` every ~500ms.

## Update workflows

### Atomic (pinned non-self)

1. Call `pluginManager.updateBundle(name, targetVersion, {spec:targetSpec, requestId})`.
2. Success only when the install step's `ChangeResult.application` is `applied` or `restart-required`, and fresh `listBundles` confirms target version.
3. Pending build scripts: target install failed with non-empty `pendingBuilds`; old pinned version was restored (or no restore was needed) and verified installed. Set `awaiting-builds` with exact names. `job/approve` retries `updateBundle` with `approvedBuilds` and a fresh requestId. Never auto-approve.
4. Restore failure or a non-pending failure is `failed`; include rollback status. Do not offer build retry when rollback failed or the old version is not installed.

### First migration (rolling non-self)

1. Before removing, obtain exact old commit from the verified lockfile entry (same checks as `check`).
2. Snapshot bundle.enabled. `phase:'removing'`, call `pluginManager.removeBundle(name)`; stop on failed/cancelled removal. If the bundle is actually absent after a failed/cancelled removal, still attempt recovery.
3. `phase:'installing'`, call `pluginManager.installBundle(targetSpec, {enabled: original.enabled, expected:{name, version:targetVersion}, requestId})`.
4. On target success (applied/restart-required), verify installed version, pinned source, and enabled state. Success.
5. On target failure (including pending builds), `phase:'restoring'`, call `installBundle('github:<owner>/<repo>#<oldCommit>', {enabled: original.enabled, expected:{name, version:fromVersion}})`. Verify installed old version and enabled state.
   - If rollback succeeded and target failed because of pendingBuilds: state `awaiting-builds`, record exact names and rollback info. Approval retries through **updateBundle** with the now-pinned old source, target spec and approvedBuilds (fresh requestId).
   - Other failure: state `failed`, record rollback result.
   - If rollback fails: state `failed`, rollback attempted/succeeded false, `installedVersion` absent; make the critical state explicit.
6. Successful migration leaves the target installed from its pinned spec; later updates use Atomic.

### Self (pinned self)

Use the Atomic call, record the job and return. The old plugin may be unloaded mid-call; the built-in manager keeps executing. Do not rely on post-await code for user-visible self-update success. The Client pending record + `self-status` owns result recovery. Approved build retry for self is inherently limited (the job map may be gone if the target was installed/rolled back); if an awaiting-builds self job is visible in the old UI, approval may be attempted; the new UI's pending result handles the final state. Before starting self, the Client must persist the pending record.

### Pin rolling self (one-time bootstrap)

The rolling updater's detail page offers **Pin current commit** only when Inspect returned a verified
`pin` candidate. After confirmation, the Client persists a pending record with `intent:'pin'`,
`fromVersion === toVersion === pin.version` and `targetCommit === pin.commit` **before** calling
`pin/start`. The same pending fields are sent to `self-status`; `fromVersion === toVersion` is valid
for this operation. On `succeeded`, the source is pinned and the action disappears permanently for
that installation. On `rolled-back`, the previous rolling files are intact and the Client says the
pin did not complete (not that an update rolled back). On `unknown`, it says the state cannot be
confirmed. After any terminal result refresh Inspect. A pin failure/refusal before start clears the
pending record. A pin pending record has `intent:'pin'`; legacy records without `intent` mean an
ordinary self-update.

## Client behavior

- Register exactly one `plugins.detail.actions` entry with own id and `locale` namespace, plus one `shell.overlay` entry that hosts the updater's dialog and portal-rendered detail header. There is no contributed tab. Owner props for the detail entry include `subject`; the overlay entry receives standard props including `useDocumentPortal`.
- Return null unless `subject.kind === 'bundle'` with a non-empty package name. The detail entry renders only a `display:contents` bridge host and registers that DOM target with the module-level updater store on mount, unregistering on cleanup. The overlay subscribes to the store and renders the header into the detail slot target through `ReactDOM.createPortal`. Because the store and overlay outlive the detail slot, a native `plugin-manager/changed` refresh that drops the detail page does not drop an active job dialog or its progress/result; unrelated package status is not shown in another package's header.
- On detail mount/name change the overlay calls `inspect` (local only, no network). Supported bundles get an automatic `check`: a successful result is cached in memory for 5 minutes keyed by installed name/version/mode/source. Reopening the same detail reuses it; cache expiry, changed installed version/source, update completion or `plugin-manager/changed` clears/invalidates it and rechecks. **Check for updates** always removes the cache entry and performs a fresh network check. Auto checks are blocked while a dialog, update job, pin or self-recovery is active and run after it settles. There is no periodic background polling.
- For supported bundles show a compact header in this order: a short inline status first, then a right-aligned action group containing `检查更新` followed by `更新`/`更新到 vX.Y.Z`, adjacent to the native uninstall button. The actions group has its own container so changing status text does not shift either button; they stay together in one row, at 28px high, always aligned with the native uninstall and enable controls. Measure the actual available budget beside those native controls (including any side panel) with a ResizeObserver, not a viewport breakpoint: at budget ≥400px keep the status on the same row; below 400px set the `stack` layout; below 180px set the `dense` icon-only mode. The hidden `contents` slot wrappers and the expected flex row/head ancestors are host integration details; when the host structure cannot be measured, leave the existing static CSS behavior instead of guessing widths. Keep only theme tokens (no hard-coded colours) and work in light/dark.
- The inline status is plain neutral text (secondary label color) with a small tone-colored dot only when the tone is non-neutral; it is not boxed and has no button-like border/background. In the inline (row) layout text may wrap without ellipsis. In the compact stack layout it is absolutely positioned above the button row, clamped to two lines with ellipsis; the full text stays in `title`, the accessible name and the optional `Details` dialog. The optional `Details` link is an ordinary underlined link. A separate `×` icon button (`28×28`, same secondary color) renders in the same render as every non-idle descriptor including checking/in-progress (idle `尚未检查` has none). While `isStatusBusy` is true the button is visibly present but disabled with a hint that it becomes available after the operation; progress must remain visible. On a settled status, `DISMISS_STATUS` records the descriptor identity (`key`, `tone`, params) and hides only that message; it never cancels the operation, clears the check result, or disables actions. A changed status identity is visible again, and `CHECK_START`, opening a confirm/pin dialog, `START_BEGIN`, or `PIN_START_BEGIN` clears the dismissed identity. Dismissing returns focus to Check for updates (or a focusable container while that button is disabled).
- Unsupported: render null. Self rolling with a verified `pin` candidate: show one compact hint and
  **Pin current commit**; without the candidate show only a hint explaining that self-update needs a
  pinned commit. The pin action is never shown for other plugins and never appears after pinning.
- Checking: disable both buttons and show checking state. Checks are manual or the automatic detail-open check above; no periodic update polling. Starting a new check clears a terminal update summary that is no longer behind a dialog.
- `update-available`: enable update; confirmation dialog shows package, current → target, target short commit, preserved enabled state, mode-specific warning; restart/self wording as specified in the design. Revalidate via Host; stale result shows new state without starting.
- `blocked`/`error`: compact inline result plus a dismissible details dialog or clear accessible detail; no update button action.
- Update dialog uses `useDocumentPortal`, role dialog, aria-modal, labelled title, focus on a sensible action, Escape/backdrop only when not busy, restores focus. Running shows phase, no cancel, disables closing/repeat; warn not to close/restart. Pending builds require an explicit second approval listing exact script names and the persistent-approval warning. Success/failure/critical rollback states must be clear.
- Poll `job` while running/awaiting. Restore an active job from `inspect.job` when a detail opens so navigating away/back shows progress/results; terminal summaries stay attached only while relevant and are cleared when a fresh detail opens without an open dialog or a new check starts. On success, refresh local bundle state (or re-inspect when that detail is opened again). On failure with rollback, update state must reflect old version and allow a fresh check/retry.
- Self: before start, persist a pending record in localStorage. After start/new UI load, call `self-status` until terminal. Show success or rollback notice based on it; clear the record only after terminal handling. Do not depend on the old component's promise. If update/start refuses, clear the pending record. The pin action uses the same recovery mechanism with `intent:'pin'`, but reports pin-specific success/failure wording.
- All text via locale namespace; supply English and Chinese, follow active DSH language. No `dangerouslySetInnerHTML`; error/detail strings are plain text.
