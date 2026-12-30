# dsh-plugin-updater

[中文](README.zh.md)

Update controls for **GitHub-installed plugins in DeepSeek Harness (DSH)**. A supported plugin's detail page adds two native-style buttons after the native overflow/uninstall `···` control: **Check for updates** (same outline style as the left controls) and, when an update is found, a primary **Update to X** button. A native version-card-style **GitHub updates** section at the bottom of the detail shows the check state with a two-line summary and collapsible details; a compact warning bar appears directly under the header buttons only for anomalies, and only a manual check that reports the plugin as up to date shows DSH's native top-center Toast. Opening a supported plugin's detail page checks automatically; nothing is installed without your confirmation.

> Unofficial third-party plugin. It is not affiliated with or endorsed by DeepSeek. It uses DSH's public slot and `pluginManager` service, and never edits profile files or another plugin's DOM itself.

The package deliberately declares **no `engines.dsh` range**. It will not exclude itself after a DSH upgrade; check compatibility against your running DSH and decide whether to keep, disable or update it. It is developed and tested against DSH `0.4.1-alpha.1`.

## What it covers

| Installed from | In this plugin |
| --- | --- |
| `github:owner/repo` — the repository's default branch, rolling | Supported |
| `github:owner/repo#<40-character commit>` — pinned | Supported |
| npm registry, official DSH bundles, local links/paths, tarballs, private repositories, other Git hosts, branch/tag refs, monorepo subpaths | Not shown; keep using their existing controls |

Only **public GitHub** repositories with the bundle at the repository root are supported. Controls, the warning bar, the **GitHub updates** section and automatic checks apply only while a GitHub-installed profile bundle is **enabled**; disabled bundles, DSH built-in/official bundles, and npm registry installs get none of them. Re-enable a disabled bundle to resume. An update preserves whether the bundle was enabled. It adds controls and the section to bundle detail pages only, not to individual plugin rows or official-plugin pages. It does not expose an agent tool.

## Use

Open **Plugins → Installed**, then open a supported GitHub-installed plugin. Its detail action row gains native buttons immediately after the native overflow/uninstall `···` control, using DSH's own `Button`, `Modal`, `Toast`, `StateDot` and icon primitives and the same wording as native npm plugin updates:

- **Check for updates** is always present while an enabled supported GitHub bundle is open. It uses the native outline `md` style (36px, same height, corners and icon treatment as the native pause/uninstall `···` controls), keeps the same label and width while checking, and is disabled while a check or update runs.
- When a check finds a newer version, a native primary **Update to X** button appears to the right of **Check for updates**. Its label names the target version and it opens a native `Modal` confirmation before anything changes. The update button appearing or disappearing never moves the native controls or **Check for updates**, which stay anchored at the same coordinates.
- A compact warning bar appears inside the header action area, on its own line directly below **Check for updates** and any **Update to X** / **Pin current commit** button, and only for anomalies: the check failed, a newer version is blocked, plugin information cannot be read, or the updater itself is a rolling install that must be pinned first. It has no retry or close button. Retry from the error row of the **GitHub updates** section below; for a failed check, clicking **Check for updates** in the header also retries. Blocked updates and an unpinned updater offer no retry.
- The native version-card-style **GitHub updates** section at the bottom of the detail shows the latest check state with a status glyph and a two-line summary (title and reason or check time), plus a **Details** toggle that expands the version, target version and commit, install source, error code and diagnostic information when available. Not checked, checking, up to date, update available, blocked, check failure, unreadable plugin information and the unpinned-updater explanation all appear here. The section has no duplicate regular **Check for updates** button; check failures and unreadable plugin information carry a **Retry** action in the error row (the section's summary row). Blocked and unpinned states have no retry.
- Only clicking **Check for updates** in the header and getting an up-to-date answer shows DSH's native top-center `Toast` (“Up to date”); it stays for about 3 seconds and then fades out automatically, with no close button. Automatic checks and every other check or update result never show a Toast.
- Update progress and outcomes — success, failure and rollback, pending build-script approval and a lost-task result — appear only in the update `Modal`. Closing it does not retain that update result in the section: the section returns to the latest check state, and completing an update leads to a fresh check.

Opening a supported GitHub plugin's detail page automatically runs the check once. Checks are owned by a page-level runner keyed by installed name/version/mode/source identity: an in-flight request keeps running when you switch to another plugin or leave the plugin page, and returning shows its in-progress state before the result. A completed answer (including a displayable error) is kept in page memory for 5 minutes, so reopening the same detail reuses it without another request. Manual **Check for updates** and automatic checks share the same per-identity deduplication: an in-flight request is reused, and only when none is running does the manual action ignore the cache and check again. Plugin-manager changes, completing an update, a changed installed version/source or cache expiry invalidates the old state and leads to a fresh check; refreshing or closing the page does not preserve in-flight checks or results. A completion is stored only for its own plugin and never shows a warning bar, section state or Toast in another plugin's detail. A lost-task **The update result is unknown** notice appears only in its dialog; closing the dialog leaves no update result in the section, and reopening the detail or starting a fresh check shows the latest check state. The update dialog lives in the frame-wide overlay layer, so a native plugin-manager refresh during installation does not dismiss progress or its result. Opening details for another plugin never shows this package's job or self-update status.

The update dialog mirrors native npm plugin updates: the version transition (`from → to`), install source, the same success/failure wording, and the same step list — Check, Stop and remove, Install from source, and Install again when recovering. Its footer uses native `Button` primitives (`Update`, `Updating`, `Done`). Build-script approval appears inline in a native-style approval card with a retry action. On failure, when DSH reports package-manager output, a collapsed **View installation output** disclosure shows it (capped at about 64,000 characters). The disclosure toggle matches the native update dialog (13px text, 4px gap, 180° chevron when open), and its log block uses 11.5px/16px monospace text, a 200px maximum height, the `module-platform` background and the same padding. For rolling-source migration it adds one explanatory paragraph about the first migration and pinned commit; the rest of the modal follows the native layout.

The check is against the default branch **HEAD only**. It skips prereleases, does not inspect GitHub Releases, tags, or changelogs, and if HEAD is incompatible with the running DSH version it shows the reason without offering an update. Version numbers must follow SemVer; bundle and compatibility declarations in the target manifest are verified before an update is offered.

Checks run when a supported detail page opens (subject to the short cache above) and when you click **Check for updates**. An in-flight check survives switching plugins or leaving the plugin page, but there is no periodic background checking and no silent update.

### Rolled vs. pinned sources

A rolling `github:owner/repo` source is updated for the first time in a non-atomic way:

1. The updater verifies the exact installed commit from the profile's `pnpm-lock.yaml` and snapshots the bundle's enabled state.
2. It removes the old package and installs the target commit, fixed in the dependency.
3. If the target fails to install or fails to start, it reinstalls the **old commit** and restores the enabled state.
4. After a successful first update, the plugin stays pinned to the new commit. Later updates use DSH's `updateBundle` flow, which removes the old version, installs the new one, and restores the old pinned version on failure.

If the old commit cannot be verified from the lockfile, the update is refused before anything is removed. A rolling source cannot safely roll back by reinstalling `github:owner/repo`, because that would fetch whatever HEAD is now — possibly the same broken version.

### Install-script approval

Build or install scripts are never approved automatically. If an update stops because DSH reports pending build scripts, the dialog lists the exact `pendingBuilds` entries DSH reported (for a Git package, typically the package reference and tarball URL) and asks for a second explicit **Allow these scripts and retry** action. DSH saves that approval in the profile's `allowBuilds`; by DSH's design the approval stays even if the update later fails. Review those entries before approving.

### Updates while running

The dialog shows the native-style step list and outcome, and asks you not to close the page or restart the Host during an update. When another profile plugin is updated, DSH's profile recomposition can replace the updater Host; in-flight update jobs live in a process-scoped registry shared by replacement Host modules in the same DSH process, so the unload-then-install step is not misreported as a lost task and progress continues. There is no cancel button: DSH cannot cancel an update after removal has begun. If an update fails, DSH or the first-update recovery path restores the old version; if recovery itself fails, the dialog says so explicitly and the plugin may need to be reinstalled manually. Keep the page open until a result appears.

### Updating the updater itself

Self-update uses DSH's atomic `updateBundle`, so the updater itself must be **pinned to a full commit** (or installed as an equivalent source DSH can reconstruct). Before starting, the page saves a pending record (request id, old and target version, target commit) in browser local storage. DSH replaces the plugin; the UI reloads and reads the pending record plus the actually installed version to report success or rollback. When self-update runs, the old UI may disappear; the new UI completes the report. If the updater is installed as a rolling `github:mathangler/dsh-plugin-updater` source, its detail page shows the pin-required warning bar and section and offers the one-time **Pin current commit** action described next instead of self-update buttons.

### First installation from the panel

The panel's **Add plugin** field accepts `github:mathangler/dsh-plugin-updater` and can install the updater from the rolling default branch. The panel does not resolve a commit automatically. On that rolling install, the updater's own detail page offers **Pin current commit** once:

1. It reads the exact currently installed commit from the profile's `pnpm-lock.yaml`.
2. After confirmation, DSH reinstalls the **same version** through `installBundle`, fixed to that commit. The operation briefly reloads the updater and the page recovers through its pending record.
3. On success the source is pinned, the button disappears, and normal self-updates are available. You do not need to pin again after future self-updates.

The button only applies to the updater itself. Other rolling GitHub plugins already offer their first migration through **Check for updates → Update to X**. If the pin fails, DSH restores the previous rolling files and the button remains available for retry. A tag or branch source is not eligible: install the repository address rolling or use a full commit below, not a tag ref.

## Install

Requirements: the DSH `web` profile, Node.js 20+, `git` on `PATH`, and a working DSH package manager (`pnpm`). DSH `0.4.1-alpha.1` is the tested runtime; the package intentionally has no DSH version constraint, so after upgrading DSH verify compatibility yourself. No npm publication is required.

You can install from the panel using the rolling repository address and use the one-time pin described above, or install a full commit directly so the updater is self-updatable immediately:

```sh
SHA=$(gh api repos/mathangler/dsh-plugin-updater/commits/HEAD --jq .sha)
dsh plugin --profile web add "github:mathangler/dsh-plugin-updater#${SHA}"
```

Restart DSH (for example, run `dsh web` again). Then open **Plugins** and check that **Plugin updater for GitHub** appears with its icon.

If `github.com` HTTPS is not reachable from your network but SSH is configured, configure Git URL rewriting first (for example, `git config --global url."git@github.com:".insteadOf https://github.com/`) and install the canonical pinned address above. Current DSH/pnpm resolves every GitHub dependency spec through HTTPS, including `git+ssh` specs, so the updater deliberately uses only the canonical `github:` source; its HTTPS probe follows the same Git rewrite.

In the panel's **Add plugin** field you can also paste a full commit directly: `github:mathangler/dsh-plugin-updater#<40-character commit SHA>`. A tag name, branch name, short SHA, a `git+ssh` address, and the bare repository address do not satisfy the pinned form. After a panel installation, choose **Enable now** if asked.

For development, a local directory can be linked instead:

```sh
npm install
dsh plugin --profile web add "$PWD"
```

A linked directory is intentionally not an updatable source; in that setup the updater can update other GitHub plugins but its own detail page has no self-update controls.

## Privacy and network

A check uses the already-authenticated `gh` CLI (`gh api`) for `GET /repos/<owner>/<repo>/commits/HEAD` and for `package.json` at that commit when `gh` is installed and logged in; the updater itself never reads or stores your token, and `gh` handles its own login. If `gh` is unavailable or not logged in, the updater falls back to the unauthenticated public GitHub REST API, `raw.githubusercontent.com`, the contents API, and `git ls-remote`. Before an update or pin, it checks Git access through the canonical GitHub HTTPS URL (including any Git URL rewrite) and refuses before changing anything when that access is unavailable; an SSH probe may add a diagnostic hint, but an SSH spec is never sent to pnpm. Only public repository data is requested; no telemetry or new credential store is added. Actual updates are performed by DSH's plugin manager using its configured package manager, registries, Git credentials, and network. Build-script approval is handled entirely locally through DSH.

## Limitations

- DSH's public detail slots do not expose its native `VersionSection`, `UpdateDialog`, or Git `update()` handle. This plugin therefore renders its two header buttons and anomaly warning bar through `plugins.detail.actions`, its **GitHub updates** section through `plugins.detail.section` in the style of the native version card, and a native `Modal` itself using DSH's public primitives and wording (the manual up-to-date notice uses the native `Toast`). The buttons appear after the native overflow/uninstall `···` control rather than replacing the native primary position; the sidebar list-level update dot remains native-only, and the dialog implementation belongs to this plugin rather than DSH's built-in controller. Exact reuse of the built-in npm UI would require the native `plugins.tab` update handle.
- Only installed profile bundles from public GitHub root specs are offered updates.
- The unauthenticated GitHub API allows 60 requests per hour; an authenticated `gh` CLI allowance applies instead when available. When `gh`, HTTP endpoints, and Git are all unavailable or rate-limited, a check fails with a network diagnostic; with `gh` unavailable, raw or Git fallbacks can make a check slower.
- DSH's own updater and the DSH application itself are out of scope.
- An update can only be discovered when the default branch HEAD declares a higher stable SemVer version. Moving commits without a version bump are not called updates.
- The first update of a rolling source is not atomic; see above. Interrupting the Host during that window can leave the plugin removed even after restart.
- A pending build-script confirmation is kept in memory by the updater; restarting the Host drops it (DSH may still list pending scripts for a later manual retry).
- A target update may require a DSH restart. The dialog reports that when DSH supplies `restart-required`.

## Development

```sh
npm install
npm test        # unit tests
npm run check   # syntax checks
```

The Host half lives in `lib/index.js`, `lib/core.js`, and `lib/host.js`; the browser half is the classic ModuleLoader script `lib/client.js`. The internal Host/Client contract is in [`docs/CONTRACT.md`](docs/CONTRACT.md). Tests run without changing the current DSH profile; any real update-flow verification must use an isolated DSH home/profile and disposable test repositories.

## License

MIT © 2026 mathangler. See [LICENSE](LICENSE).
