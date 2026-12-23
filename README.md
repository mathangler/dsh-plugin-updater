# dsh-plugin-updater

[中文](README.zh.md)

A native **GitHub updates** tab for **GitHub-installed plugins in DeepSeek Harness (DSH)**. It checks manually for newer stable commits, sends fixed-commit updates through DSH's own `update()` dialog, and keeps only the jobs DSH's native Git update cannot express: rolling-source migration and the updater's one-time self-pin.

> Unofficial third-party plugin. It is not affiliated with or endorsed by DeepSeek. It uses DSH's public slots and `pluginManager` service, never edits profile files or another plugin's DOM.

The package deliberately declares **no `engines.dsh` range**. It does not opt itself out after a DSH upgrade; check compatibility against your running DSH yourself and decide whether to keep, disable, or update it. It is developed and tested against DSH `0.4.0-alpha.1`; actual update execution depends on the native plugin-manager APIs in your DSH version.

## What it covers

| Installed from | In this plugin |
| --- | --- |
| `github:owner/repo` — the repository's default branch, rolling | Supported; first update migrates to a pinned commit, the updater itself can first be pinned |
| `github:owner/repo#<40-character commit>` — pinned | Supported; updates call the native Plugins page `update()` action |
| npm registry, official DSH bundles, local links/paths, tarballs, private repositories, other Git hosts, branch/tag refs, monorepo subpaths | Not listed; keep using their existing controls |

Only **public GitHub** repositories with the bundle at the repository root are covered. Enabled and disabled installed profile bundles are both listed; native updates preserve the bundle's enabled state. The plugin adds a tab to the Plugins page and exposes no agent tool.

## Use

Open **Plugins → GitHub updates**. The tab lists installed supported GitHub bundles with their installed version, rolling/pinned badge and source. **Refresh list** reloads it; DSH's `plugin-manager/changed` events also refresh it automatically. The updater itself is listed as well when it has an action to offer.

Checks are per-card and happen only when you click **Check for updates**. A check asks GitHub for the default branch **HEAD** commit, reads `package.json` at that commit, and offers an update only when the version is a strictly newer stable SemVer version, the package name matches, and the candidate passes DSH compatibility checks against the running DSH (exact-version exemptions included). Prereleases, tags, GitHub Releases and commits without a version bump are not updates. There is no caching, background checking or silent update.

- **Pinned bundle:** after a newer version is found, **Update to vX.Y.Z** calls the native Plugins page `update({ packageName, version, spec })`. DSH itself owns the confirmation, progress, logs, rollback and build-script approval. This updater does not draw its own update dialog or poll a Host job for this path.
- **Rolling bundle (not the updater itself):** after a newer version is found, **Update to vX.Y.Z** asks for confirmation in the updater's small panel and starts a Host migration job. After success the bundle is pinned to the target commit, so later updates use the native path. See below.
- **Updater itself:** a pinned updater updates like any other pinned bundle through the native `update()` action. A rolling installation instead offers a one-time **Pin current commit** action; after successful pinning that action disappears permanently for that installation and future self-updates use the native path.

### Rolling-source migration

A rolling `github:owner/repo` source cannot be updated atomically in place because reinstalling the rolling source could fetch the same broken HEAD. The updater's migration flow:

1. Verifies the exact installed commit from the profile's `pnpm-lock.yaml` and snapshots the bundle's enabled state. If recovery cannot be verified, it refuses before changing anything.
2. Removes the old package and installs the target commit fixed in the dependency.
3. If installing or starting the target fails, reinstalls the **old commit** and restores the enabled state. If recovery itself fails, the panel says so explicitly.
4. If DSH stops on unapproved build scripts, the panel lists the exact `pendingBuilds` entries and waits. You must explicitly approve those names before the job retries; approval is never automatic. DSH keeps build-script approvals in the profile even if a later step fails.

Keep the page open while a migration runs. The updater polls its small Host job while it is active; progress is not cancellable after removal begins. A rolling migration is not atomic; interrupting the Host during the short remove/install/restore window can leave the bundle removed.

### Updating the updater itself

A pinned updater self-update uses the same native `update()` path as any pinned bundle. DSH handles the replacement, confirmation, progress and recovery; when the plugin is reloaded, the native flow owns the result.

A rolling updater is offered **Pin current commit** once. After confirmation:

1. The updater verifies the exact currently installed commit from the profile's `pnpm-lock.yaml`.
2. DSH reinstalls the **same version**, fixed to that commit, preserving enabled state. A pending pin record is kept in browser `localStorage` before the request; after a reload the client resumes polling `self-status` until the outcome is known.
3. On success the source is pinned and the button disappears. On failure DSH restores the previous rolling files and the action remains available for retry. A tag or branch source is not eligible; install the repository rolling or with a full commit.

### Unknown or blocked checks

`blocked` results show the reason instead of an update button, including prerelease targets, invalid manifests/versions, name mismatches and incompatible DSH requirements. Component and runtime compatibility checks mirror DSH's `engines.dsh`/peer rule; they describe whether the **candidate plugin** fits the running DSH. The updater's own package intentionally has no DSH version range.

## Install

Requirements: Node.js 20+, `git` on `PATH`, a working DSH package manager (`pnpm`), and the DSH `web` profile. DSH `0.4.0-alpha.1` is the tested runtime. No npm publication is required.

Install from the Plugins panel with the rolling repository address and use the one-time pin, or install a full commit directly so the updater is immediately updatable through the native path:

```sh
SHA=$(gh api repos/mathangler/dsh-plugin-updater/commits/HEAD --jq .sha)
dsh plugin --profile web add "github:mathangler/dsh-plugin-updater#${SHA}"
```

Restart DSH (for example, run `dsh web` again). Then open **Plugins** and check that the **GitHub updates** tab appears with its icon.

If `github.com` HTTPS is unreachable from your network but SSH is configured, configure Git URL rewriting first (for example, `git config --global url."git@github.com:".insteadOf https://github.com/`) and install the canonical pinned address above. Current DSH/pnpm resolves every GitHub dependency spec through HTTPS, including `git+ssh` specs, so the updater uses only the canonical `github:` source; its HTTPS probe follows the same Git rewrite.

In the panel's **Add plugin** field you can paste a full commit directly: `github:mathangler/dsh-plugin-updater#<40-character commit SHA>`. A tag name, branch name, short SHA, `git+ssh` address or bare repository address does not satisfy the pinned form. After a panel installation, choose **Enable now** if asked.

For development, a local directory can be linked instead:

```sh
npm install
dsh plugin --profile web add "$PWD"
```

A linked directory is intentionally not an updatable source; the updater can still update other GitHub plugins, but its own card has no update or pin action.

## Network and privacy

A check uses the already-authenticated `gh` CLI (`gh api`) when `gh` is installed and logged in; the updater never reads or stores your token. If `gh` is unavailable or not logged in, checks fall back to the unauthenticated public GitHub REST API, `raw.githubusercontent.com`, the contents API and `git ls-remote`. Only public repository data is requested; no telemetry or new credential store is added.

For migration and pin jobs, the Host probes the canonical GitHub HTTPS URL (following Git URL rewrites) before changing anything and refuses when HTTPS is unreachable. An SSH probe may add diagnostic text, but an SSH spec is never sent to pnpm. Native fixed-commit updates are probed and executed by DSH itself. Build-script approval for native updates is handled by DSH; approval for migration jobs is handled by the updater's Host job panel.

## Limitations

- Only installed profile bundles from public GitHub root specs are listed.
- The unauthenticated GitHub API allows 60 requests per hour; an authenticated `gh` CLI allowance applies instead when available. When `gh`, HTTP endpoints and Git are all unavailable or rate-limited, a check fails with a network diagnostic.
- The updater checks the default branch **HEAD only** and skips prereleases, tags, releases and moving commits without a higher stable SemVer version.
- Rolling migration is not atomic; see above. Pending build-script approval for a migration job is kept in updater Host memory and is lost if the Host restarts; DSH may still list pending scripts for a later retry. Native fixed-commit updates use DSH's own approval persistence.
- A target update may require a DSH restart. The native dialog or migration job reports it when DSH supplies `restart-required`.
- Updating DSH itself or other built-in updaters is out of scope.
- Because the package does not constrain DSH versions, an incompatible future DSH change will only surface when the updater runs. Disable or remove it from the profile if that happens.

## Development

```sh
npm install
npm test        # unit tests
npm run check   # syntax checks
```

The Host half lives in `lib/index.js`, `lib/core.js` and `lib/host.js`; the browser half is the classic ModuleLoader script `lib/client.js`. The internal Host/Client contract is in [`docs/CONTRACT.md`](docs/CONTRACT.md). Tests do not change the current DSH profile; any real update-flow verification must use an isolated DSH home/profile and disposable test repositories.

## License

MIT © 2026 mathangler. See [LICENSE](LICENSE).
