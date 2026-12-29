# dsh-plugin-updater internal contract

This document is the implementation contract between the Host and Client halves.
It is not end-user documentation.

## Ownership

- `lib/index.js`, `lib/core.js`, `lib/host.js`: Host half (Cordis plugin + local HTTP API + update state machine).
- `lib/client.js`: browser half (classic ModuleLoader script, React UI).
- `test/`, docs, package metadata: Lead.

All visible UI text is localized Chinese/English. Source code comments may be English.
The Client may import DSH's public UI primitives package (`@deepseek-ai/dsh-client-ui-primitives/client`) to match native controls. It must not import plugin-manager internals/controllers, modify another plugin's DOM, or write profile files itself.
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
fresh `listBundles` and the process-shared jobs/pin jobs. It must not classify the old version as rolled back while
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
  output?: string,
  startedAt: number,
  finishedAt?: number,
}
```

`state` is authoritative. `phase` is for progress copy. `output` is optional failed-run package-manager output for the dialog disclosure; see the update dialog contract below. Keep recent jobs in the process-shared in-memory registry for at least 30 minutes; an active job is returned by `inspect.job` for its package. The UI polls `job` every ~500ms.

### Host reload lifetime

Updating any profile plugin can make DSH recompose the profile and replace this Host module while the old instance's async update continues. The `jobs`, `pinJobs`, `startingUpdates`, `startingPins` maps and the monotonic job sequence therefore belong to a process-scoped registry shared by replacement instances (stored under a private `globalThis` Symbol), not to one module evaluation. A replacement Host must answer `job`, `inspect.job`, approval and pin-status queries for a live job created by the previous instance; sequence ordering must stay monotonic across instances so `latestJobFor` cannot prefer an old terminal job. A new DSH process still starts with no jobs; self-update recovery continues to rely on `self-status` and the manager's install waiter, while the Client's missing-job path remains the last-resort reconciliation for a genuinely gone task.

## Update workflows

### Atomic (pinned non-self)

1. Call `pluginManager.updateBundle(name, targetVersion, {spec:targetSpec, requestId})`.
2. Success only when the install step's `ChangeResult.application` is `applied` or `restart-required`, and fresh `listBundles` confirms target version.
3. Pending build scripts: target install failed with non-empty `pendingBuilds`; old pinned version was restored (or no restore was needed) and verified installed. Set `awaiting-builds` with exact names and retain any failed target/restore output for the dialog. `job/approve` retries `updateBundle` with `approvedBuilds` and a fresh requestId; clear the prior output. Never auto-approve.
4. Restore failure or a non-pending failure is `failed`; include rollback status and any failed target/restore output. Do not offer build retry when rollback failed or the old version is not installed.

### First migration (rolling non-self)

1. Before removing, obtain exact old commit from the verified lockfile entry (same checks as `check`).
2. Snapshot bundle.enabled. `phase:'removing'`, call `pluginManager.removeBundle(name)`; stop on failed/cancelled removal. If the bundle is actually absent after a failed/cancelled removal, still attempt recovery.
3. `phase:'installing'`, call `pluginManager.installBundle(targetSpec, {enabled: original.enabled, expected:{name, version:targetVersion}, requestId})`.
4. On target success (applied/restart-required), verify installed version, pinned source, and enabled state. Success.
5. On target failure (including pending builds), `phase:'restoring'`, call `installBundle('github:<owner>/<repo>#<oldCommit>', {enabled: original.enabled, expected:{name, version:fromVersion}})`. Verify installed old version and enabled state.
   - If rollback succeeded and target failed because of pendingBuilds: state `awaiting-builds`, record exact names, rollback info and target output. Approval retries through **updateBundle** with the now-pinned old source, target spec and approvedBuilds (fresh requestId), which clears prior output.
   - Other failure: state `failed`, record rollback result and target/restore output.
   - If rollback fails: state `failed`, rollback attempted/succeeded false, `installedVersion` absent; make the critical state explicit and retain available output.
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

- Register one `plugins.detail.actions` bridge and one `shell.overlay` host; **do not register a tab and do not register `plugins.detail.section`**. Owner props for the detail entry include `subject`; the overlay entry receives standard props including `useDocumentPortal` and locale translation.
- The detail entry returns null unless `subject.kind === 'bundle'` with a non-empty package name that is enabled (`pkg.enabled === true`), profile-installed (`pkg.installed === true`, `pkg.availability === 'profile'`) and non-official (`pkg.official !== true`). Built-in/official entries, disabled bundles, and row/item subjects never mount a bridge. npm registry packages may mount only so the Host's local `inspect` can reject their source; that returns no controls/hints and never runs `check` or network work. An eligible entry renders only a `display:contents` bridge host and registers that DOM target with the module-level updater store on mount (`DETAIL_MOUNT`), unregistering on cleanup; the effect also cleans up when eligibility changes (for example the bundle becomes disabled). The overlay subscribes to the store and renders the action group into the action-slot target with `ReactDOM.createPortal`. It renders the update dialog with DSH's public `Modal` primitive. Because the store and overlay outlive the detail slot, a native `plugin-manager/changed` refresh that drops the detail page does not dismiss an active job dialog or its progress/result; unrelated package job/self status is filtered out of another package's action group.
- Use DSH's public UI primitives (`Button`, `Modal`, `StateDot`, icons, etc. from `@deepseek-ai/dsh-client-ui-primitives/client`) to match native plugin-update styling. Do not import plugin-manager client internals/controllers or modify another plugin's DOM. DSH does not expose the native `VersionSection`, `UpdateDialog`, or a Git `update()` handle to `plugins.detail.*`; this client reproduces button/dialog presentation with public primitives and native wording. The controls are contributed after the native uninstall/overflow `···` control, while the sidebar list update dot and exact native button placement remain native-only.
- Header actions: render a single inline-flex, no-wrap `dshpu-nativeActions` root after the native controls, containing buttons in this order: **Check for updates** (`检查更新` / `Check for updates`) always first, then the secondary update/pin action when applicable.
  - **Check for updates** uses DSH's native `Button` with `variant:'outline'` and `size:'md'`, so its 36px height, radius, border, icon container and spacing match the native outline buttons to its left. Its label is constant, its icon switches between refresh and an ongoing `StateDot` without changing width, and it is disabled while checking/busy or for a rolling updater that must be pinned first. Clicking it removes a cached answer and starts a fresh check unless a request for the same installed identity is already running, in which case it attaches to that request without sending a second one.
  - When a supported bundle has an available update, the second button uses `variant:'primary'`, `size:'md'` with the arrow-up icon and native label `升级到 {version}` / `Update to {version}`. It is disabled while busy and opens the native `Modal` confirm dialog. Because it is placed after the fixed-width Check button, appearing/hiding or changing target version never shifts the native controls or Check button.
  - For a rolling updater with a verified `pin` candidate, the second button is a native primary `Button` labeled `固定当前提交` / `Pin current commit`; without a candidate only the disabled Check button and explanation hint are shown. Unsupported bundles render no controls.
- Status/hints: render a floating toast into a fixed `dshpu-hintLayer` (`position:fixed`, bottom-right viewport, `pointer-events:none`, z-index above page content) via `ReactDOM.createPortal` to `document.body`, containing a separate `dshpu-hint` bubble (`position:relative`, `pointer-events:none`, `role:'status'`, `aria-live:'polite'`) with a tone-colored glyph, plain text and a `dshpu-hintClose` × button (`20×20`, `pointer-events:auto`, localized `dismissStatus` label/title). It is not rendered inside the action root or any detail layout, and is hidden while an updater dialog is open. The bubble auto-hides after the shared info timeout (5s; warnings/errors 8s) or immediately when × is clicked; dismissing only hides the bubble and never cancels the check/update. A new hint identity (new checking epoch, text/tone/busy or job/self/pin state) clears the dismissed state and shows the bubble again. It does not affect header spacing, tabs, the size/position/wrapping of any button, or overflow into the plugin list. Hint text covers checking (`正在检查更新`), update available (`可更新到 {version}` plus target short commit), latest (`已是最新版本` plus checked time), blocked/check error reason, job/self/pin progress or failure, self-unpinned pin requirements, and inspect/manager failure. Disabled/unsupported bundles render no controls or hint. No version card is added below the detail.
- On detail mount/name change the overlay calls `inspect` (local only, no network). Only enabled supported GitHub bundles (and the rolling-updater pin hint) are active; unsupported npm/official entries render nothing and are never auto-checked. Supported bundles get an automatic `check` once inspect is ready. A module-level check runner owns in-flight work by `checkCacheKey` (installed name/version/mode/source), independently of `activeName` and the mounted detail: switching to another plugin or leaving the plugin page does not abort or discard it. The reducer tracks the displayed `checkKey`; `CHECK_START` and `CHECK_RESULT` carry `{name,key}` and are rejected unless `name` is the active detail and `key` belongs to that displayed check, so a background completion can never replace or bleed into another plugin's state. A normalized result (including a displayable error) is cached in memory for 5 minutes; returning while that identity is running dispatches `CHECK_START` for it, while returning after completion reads the cached `CHECK_RESULT`. Manual **Check for updates** and automatic checks share the same in-flight deduplication; a manual action removes the cache entry and performs a fresh network check only when no request for that identity is running. Cache expiry, changed installed version/source, update completion or `plugin-manager/changed` clears cache entries, aborts in-flight requests and discards their late answers; `plugin-manager/changed` also re-inspects the active detail. A page refresh or close loses the in-memory tasks and results. Auto checks are blocked while a dialog, update job, pin or self-recovery is active and run after it settles. A bundle disabled in the open detail immediately unmounts the bridge and clears its controls/check/hint; manager refresh while disabled must not trigger a check. Re-enabling mounts the bridge again and resumes the automatic check. Checks/updates are never periodic background work. Starting a new check clears a terminal update summary not behind a dialog. Background completions stay silent for other plugins; they never render a hint outside the owning active detail.
- Update dialog: native `Modal` (width about 460px, close on `canCloseDialog` only), native footer Buttons. Confirm shows version transition card, install source, native update description and mode-specific note (only rolling migration/self adds one). Running shows the native step list: Check, Stop and remove, Install from source, and Install again when recovering; footer has disabled `正在更新`. Awaiting build scripts renders the inline native-style approval card listing exact `pendingBuilds` with a primary approve-and-retry Button and a secondary decline path; approval is never automatic and warnings about persisted profile permission remain. Success shows a green outcome `已更新到 {version}` + `新版本已经开始运行。` (or restart wording), steps complete, primary Done; migration may add one completion note. Failure/rollback uses native wording: restored (`更新失败，已恢复到 {version}`), kept (`无法更新到 {version}` + reason), or broken (`更新失败，插件未安装`), with steps marked failed/done and primary Done. When `job.output` is present for a failed or awaiting-builds job, render a collapsed `查看安装输出` / `View installation output` `<details>` disclosure before the steps; its summary matches the native update dialog toggle (13px text, 4px gap, no padding, 180° chevron rotation, solid focus ring) and its scrollable `<pre>` matches the native failed-output block (11.5px/16px monospace, 10px 12px padding, 16px top margin, 200px max height, `--dsw-alias-bg-module-platform`, no border); output is plain React text, never HTML. Output comes from the public `ChangeResult.packageResult.output` of a failed or cancelled step only: for atomic updates prefer the failed `updateBundle` target result then `restore`; for migration prefer a failed removal/target install then rollback install. Retain at most 64,000 characters and append `…` when truncated. Clear it on success and approval retry. Job missing/reconnect and start failures use the same native Modal/outcome styling. Pin/self dialogs use the same Modal/Buttons and pin/self-specific wording for pending, success, rollback, unknown and exhausted status; pending self/pin recovery keeps its localStorage protocol.
- Poll `job` while running/awaiting. Restore an active job from `inspect.job` when a detail opens so navigating away/back shows progress/results. Terminal job/self summary stays only while relevant (cleared when a fresh detail opens without an open dialog or a new check starts), so a stale success banner never hides a later automatic check. A `jobMissing` warning is acknowledgement state, not permanent history: closing its dialog, opening a detail, a newer check start/result, or an inspect result (matching terminal recovery or no remote job) clears the lost job; closing a lost-job dialog also clears the prior check so the automatic check runs again, and a lost job must never mask a newer check result. On success, re-inspect when the detail is active/reopened. On failure with rollback, state reflects the old version and allows retry via check.
- Self: before start, persist a pending record in localStorage. After start/new UI load, call `self-status` until terminal. The overlay outlives detail unmount; the new plugin instance recovers the pending record and shows the native-style modal outcome. Clear the record only after terminal handling. If update/start refuses, clear the pending record. Pin uses the same recovery mechanism with `intent:'pin'`.
- All visible text via locale namespace; supply English and Chinese, follow active DSH language. No `dangerouslySetInnerHTML`; error/detail strings are plain text. Use DSH theme tokens and native primitives; no hard-coded colors.
