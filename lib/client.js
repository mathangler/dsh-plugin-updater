/**
 * dsh-plugin-updater — browser half.
 *
 * Classic DSH client bundle. It contributes the native "GitHub updates" tab
 * to the Plugins page. Fixed-commit Git updates are executed by DSH's own
 * Plugins page through the tab owner's `update()` action, so native
 * confirmation, progress, logging, recovery, build approvals and self-update
 * reloads stay on the DSH side. Rolling-source migration and the updater's
 * one-time pin still use this plugin's small Host API.
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-updater',
  factory(require) {
    const React = require('react');
    const module = { exports: {} };
    const exports = module.exports;
    const h = React.createElement;
    const NS = 'dshPluginUpdater';
    const API_PREFIX = '/plugin-updater';
    const SELF_NAME = 'dsh-plugin-updater';
    const ENTRY_ID = 'dsh-plugin-updater';
    const PIN_PENDING_KEY = 'dsh-plugin-updater:pin-pending';
    const TAB_ID = 'github-updater';

    const EN = {
      tabTitle: 'GitHub updates',
      heading: 'GitHub plugin updates',
      intro: 'Check installed public GitHub plugins for newer stable commits. Fixed-commit updates open DSH\'s native update dialog with its progress, rollback and build-script approval.',
      refresh: 'Refresh list',
      loading: 'Loading installed GitHub plugins…',
      loadError: 'Could not load installed GitHub plugins: {message}',
      empty: 'No installed GitHub source plugins were found.',
      selfBadge: 'this updater',
      rollingBadge: 'rolling',
      pinnedBadge: 'pinned',
      check: 'Check for updates',
      recheck: 'Check again',
      checking: 'Checking for updates…',
      upToDate: 'Up to date',
      upToDateWithVersion: 'Up to date · v{version}',
      updateTo: 'Update to v{version}',
      updateAria: 'Update {name} to v{version}',
      nativeUpdateHint: 'Opens DSH\'s native update confirmation, progress and rollback.',
      migrationHint: 'First update from a rolling source uses the migration flow.',
      viewProgress: 'View progress',
      jobRunningBadge: 'Update running',
      jobAwaitingBadge: 'Waiting for build approval',
      checkFailed: 'Check failed: {message}',
      updateUnavailable: 'This update cannot be handled by the native Git update flow.',
      selfPinnedPinned: 'Installed from a pinned commit.',
      sourceLabel: 'Source',
      versionLabel: 'Installed',
      pinAction: 'Pin current commit',
      pinAvailableHint: 'First pin the updater to its currently installed commit. Later self-updates then use DSH\'s native update dialog.',
      pinNoCandidate: 'Cannot pin yet: {detail}',
      pinConfirmTitle: 'Pin the updater\'s current commit?',
      pinConfirmIntro: 'The updater keeps version v{version} but is reinstalled pinned to the commit already installed.',
      pinCurrentCommit: 'Installed commit',
      pinWarning: 'DSH replaces the updater in place and briefly reloads it. The version does not change; later self-updates use the native flow. Do not close the page or restart DSH.',
      pinConfirmAction: 'Pin this commit',
      pinPendingTitle: 'Pinning the current commit…',
      pinPendingBody: 'Reinstalling {name} v{version} at pinned commit {commit}. Do not close this page or restart DSH.',
      pinPendingError: 'Update status is temporarily unavailable; retrying.',
      pinPendingExhausted: 'Still cannot confirm the pin result. Keep this page open and retry the status check later.',
      pinRetryStatus: 'Retry status check',
      pinSuccessTitle: 'Current commit pinned',
      pinSuccessBody: '{name} v{version} is now pinned to {commit}.',
      pinSuccessRestart: 'The pinned source is saved; restart DSH for it to take effect.',
      pinSuccessActive: 'The pinned source is active. Later self-updates use DSH\'s native update flow.',
      pinRollbackTitle: 'Pin did not complete',
      pinRollbackBody: 'The rolling v{version} installation is still in place. You can try pinning again.',
      pinUnknownTitle: 'Could not confirm the pin result',
      pinUnknownBody: 'Reload the Plugins page and check the updater source before trying again.',
      pinErrorTitle: 'Could not pin the current commit',

      migrateConfirmTitle: 'First update from a rolling source',
      migrateConfirmBody: 'Update {name} from v{from} to v{to}? This first update removes the current rolling installation, installs the target pinned to {commit}, and restores the pinned old commit if the target fails. Later updates use DSH\'s native update flow.',
      migrateConfirmNote: 'A failed target can trigger build-script approval. Nothing changes until you confirm.',
      migrateConfirmAction: 'Migrate and update',

      blockedPrerelease: 'The newest commit is a prerelease; this updater only installs stable versions.',
      blockedIncompatible: 'The newest version does not declare compatibility with this DSH runtime.',
      blockedNotBundle: 'The newest version is not a DSH bundle.',
      blockedNameMismatch: 'The remote package name does not match the installed package.',
      blockedVersionInvalid: 'The newest version is not valid semver.',
      blockedInvalidManifest: 'The remote package.json is not a valid bundle manifest.',
      blockedOldCommitUnavailable: 'Cannot verify the old commit in pnpm-lock.yaml, so migration was not offered.',
      blockedUnsupported: 'This package is not supported by the GitHub updater.',
      blockedUnknown: 'The check was blocked ({code}).',
      blockedRequirements: 'Declared requirements: {requirements}',
      unsupportedUpdate: 'This bundle cannot be updated from this GitHub source.',
      checkErrorTitle: 'Could not check for updates',

      errNetwork: 'Could not reach the update service. Check your connection and try again.',
      errGithubUnreachable: 'GitHub or the remote package manifest could not be reached.',
      errManifestTooLarge: 'The remote package.json exceeds the size limit.',
      errManifestInvalid: 'The remote package.json is not a valid manifest.',
      errManagerUnavailable: 'The DSH plugin manager is currently unavailable.',
      errPinBusy: 'Another pin operation is already running. Wait for it to finish.',
      errInvalidState: 'The plugin state changed. Refresh the list and try again.',
      errOldCommitUnavailable: 'The currently installed commit could not be confirmed from pnpm-lock.yaml, so pinning was not started.',
      errGeneric: 'The operation could not be completed.',
      errUnknown: 'Unknown error.',
      errAborted: 'The request was cancelled.',

      phasePreparing: 'Preparing…',
      phaseRemoving: 'Removing the rolling installation…',
      phaseInstalling: 'Installing the pinned version…',
      phaseRestoring: 'Restoring the previous pinned version…',
      phaseVerifying: 'Verifying the installed result…',
      phaseWaitingApproval: 'Waiting for build-script approval',
      phaseDone: 'Finished',
      jobViewTitle: '{name} · {phase}',
      jobRunningWarning: 'The update is running in the background. Do not close this page or restart DSH; it cannot be cancelled.',
      jobReconnectWarning: 'Connection to the update service was interrupted; retrying…',
      jobLostTitle: 'Update progress is unavailable',
      jobLostBody: 'The Host no longer knows this migration job. It may have finished in the background; close this panel, refresh the list and check the installed version.',
      startStale: 'The update target changed since it was checked. Refresh the list and check again.',
      startBusy: 'Another update for this plugin is already running.',
      startFailedTitle: 'Could not start the update',

      approvalTitle: 'Build-script approval required',
      approvalIntro: 'Installing the target version was blocked by these build scripts. Check the names before deciding:',
      approvalListLabel: 'Scripts waiting for approval',
      approvalNone: 'No pending scripts were reported. Reopen this panel later to refresh the job state.',
      approvalWarning: 'Approving allows these scripts for future installations too, not only this one. Approve only scripts you trust.',
      approvalNoApprove: 'Decide later',
      approvalApprove: 'Allow scripts and retry',
      approving: 'Approving…',
      approvalError: 'Could not submit build approval: {message}',
      approvalRollbackNote: 'The target failed and the previous pinned version v{version} was restored. Approving retries the target from that pinned version.',

      successTitle: 'Update completed',
      successBody: 'Installed {name} v{version}.',
      successRestart: 'The new version is installed and takes effect after restarting DSH.',
      successActive: 'The new version is installed and active.',
      successMigrated: 'First migration completed. Later updates use DSH\'s native update flow.',
      done: 'Done',
      cancel: 'Cancel',
      close: 'Close',

      failedTitle: 'Update failed',
      failedCriticalTitle: 'Critical: the previous version was not confirmed restored',
      failedBody: 'Could not install target version v{version}.',
      failedNoRollback: 'No rollback result was confirmed. Review the error before retrying.',
      failedPreserved: 'The update stopped before replacing the installed version; v{version} is still installed.',
      failedRestored: 'The previous version was restored to v{version}.',
      failedRollbackAttempt: 'The update did not complete and the previous version could not be confirmed restored.',
      failedCritical: 'The plugin may be missing or its installation state unknown. Check the Plugins page before using it.',
      failedCriticalMore: 'Check the Plugins page and DSH logs first; do not immediately retry.',
      errorLabel: 'Error',
      rollbackLabel: 'Rollback',
      rollbackRestored: 'Restored to v{version}.',
      rollbackFailed: 'Rollback failed.',
      installedVersionLabel: 'Installed version',
      retryHint: 'Close this panel, refresh the list and check before retrying.',
    };

    const ZH = {
      tabTitle: 'GitHub 更新',
      heading: 'GitHub 插件更新',
      intro: '检查已安装的公网 GitHub 插件是否有更新的稳定提交。固定到提交的更新会打开 DSH 原生更新对话框，复用其进度、失败恢复和构建脚本审批。',
      refresh: '刷新列表',
      loading: '正在读取已安装的 GitHub 插件…',
      loadError: '无法读取已安装的 GitHub 插件：{message}',
      empty: '没有找到可管理的已安装 GitHub 插件。',
      selfBadge: '更新器自身',
      rollingBadge: '未固定',
      pinnedBadge: '已固定',
      check: '检查更新',
      recheck: '重新检查',
      checking: '正在检查更新…',
      upToDate: '已是最新版本',
      upToDateWithVersion: '已是最新版本 · v{version}',
      updateTo: '更新到 v{version}',
      updateAria: '将 {name} 更新到 v{version}',
      nativeUpdateHint: '将打开 DSH 原生更新确认、进度与回滚流程。',
      migrationHint: '从未固定来源首次更新会使用迁移流程。',
      viewProgress: '查看进度',
      jobRunningBadge: '更新进行中',
      jobAwaitingBadge: '等待批准构建脚本',
      checkFailed: '检查失败：{message}',
      updateUnavailable: '此更新无法使用原生 Git 更新流程处理。',
      selfPinnedPinned: '当前从固定提交安装。',
      sourceLabel: '来源',
      versionLabel: '已安装版本',
      pinAction: '固定当前提交',
      pinAvailableHint: '先把更新器固定到当前已安装的提交，后续自更新即可使用 DSH 原生更新对话框。',
      pinNoCandidate: '暂时无法固定：{detail}',
      pinConfirmTitle: '固定更新器的当前提交？',
      pinConfirmIntro: '更新器保持 v{version} 版本不变，但会固定重新安装到当前已安装的提交。',
      pinCurrentCommit: '已安装提交',
      pinWarning: 'DSH 会原地替换更新器并短暂重载，版本号不变；之后的自更新会使用原生流程。操作期间请勿关闭页面或重启 DSH。',
      pinConfirmAction: '固定到这个提交',
      pinPendingTitle: '正在固定当前提交…',
      pinPendingBody: '正在把 {name} v{version} 固定重新安装到提交 {commit}。请勿关闭页面或重启 DSH。',
      pinPendingError: '暂时无法读取固定状态，正在重试。',
      pinPendingExhausted: '多次尝试后仍无法确认固定结果。请保持页面打开，稍后重试状态查询。',
      pinRetryStatus: '重试状态查询',
      pinSuccessTitle: '当前提交已固定',
      pinSuccessBody: '{name} v{version} 已固定到 {commit}。',
      pinSuccessRestart: '固定来源已保存，需要重启 DSH 后生效。',
      pinSuccessActive: '固定来源已生效，后续自更新将使用 DSH 原生更新流程。',
      pinRollbackTitle: '固定未完成',
      pinRollbackBody: '原来的未固定 v{version} 安装仍然保留，可以再次尝试固定。',
      pinUnknownTitle: '无法确认固定结果',
      pinUnknownBody: '请重新加载插件页并核对更新器来源后再试。',
      pinErrorTitle: '无法固定当前提交',

      migrateConfirmTitle: '首次从未固定来源更新',
      migrateConfirmBody: '将 {name} 从 v{from} 更新到 v{to}？首次更新会移除当前未固定安装，再安装固定到提交 {commit} 的目标版本；目标安装失败时会恢复固定到旧提交的版本。完成后的后续更新将使用 DSH 原生更新流程。',
      migrateConfirmNote: '目标安装失败时可能需要批准构建脚本。确认前不会修改任何内容。',
      migrateConfirmAction: '迁移并更新',

      blockedPrerelease: '最新提交是预发布版本；更新器只安装稳定版本。',
      blockedIncompatible: '最新版本未声明与当前 DSH 运行时兼容。',
      blockedNotBundle: '最新版本不是 DSH bundle。',
      blockedNameMismatch: '远端包名与已安装的包不一致。',
      blockedVersionInvalid: '最新版本号不是有效的 semver。',
      blockedInvalidManifest: '远端 package.json 不是有效的 bundle 清单。',
      blockedOldCommitUnavailable: '无法从 pnpm-lock.yaml 验证旧提交，因此未提供迁移。',
      blockedUnsupported: '当前包不受 GitHub 更新器支持。',
      blockedUnknown: '检查已被阻止（{code}）。',
      blockedRequirements: '声明的兼容要求：{requirements}',
      unsupportedUpdate: '该 bundle 无法通过此 GitHub 来源更新。',
      checkErrorTitle: '无法检查更新',

      errNetwork: '无法连接更新服务，请检查网络后重试。',
      errGithubUnreachable: '无法访问 GitHub 或读取远端插件清单。',
      errManifestTooLarge: '远端 package.json 超出大小限制。',
      errManifestInvalid: '远端 package.json 不是有效的包清单。',
      errManagerUnavailable: 'DSH 插件管理器当前不可用。',
      errPinBusy: '另一个固定操作正在进行，请等待它完成。',
      errInvalidState: '插件状态已经变化，请刷新列表后重试。',
      errOldCommitUnavailable: '无法从 pnpm-lock.yaml 确认当前已安装提交，因此未开始固定。',
      errGeneric: '无法完成此操作。',
      errUnknown: '未知错误。',
      errAborted: '请求已取消。',

      phasePreparing: '准备中…',
      phaseRemoving: '正在移除未固定安装…',
      phaseInstalling: '正在安装固定版本…',
      phaseRestoring: '正在恢复旧固定版本…',
      phaseVerifying: '正在验证安装结果…',
      phaseWaitingApproval: '等待批准构建脚本',
      phaseDone: '已结束',
      jobViewTitle: '{name} · {phase}',
      jobRunningWarning: '更新正在后台运行，请勿关闭页面或重启 DSH；此流程无法取消。',
      jobReconnectWarning: '与更新服务的连接中断，正在重试…',
      jobLostTitle: '无法读取更新进度',
      jobLostBody: 'Host 已找不到此迁移任务，它可能已在后台结束。请关闭此面板、刷新列表并核对已安装版本。',
      startStale: '检查后更新目标已经变化，请刷新列表后重新检查。',
      startBusy: '此插件已有更新正在运行。',
      startFailedTitle: '无法开始更新',

      approvalTitle: '需要批准构建脚本',
      approvalIntro: '安装目标版本时被以下构建脚本阻止。请先核对名称再决定：',
      approvalListLabel: '等待批准的脚本',
      approvalNone: '没有返回待批准的脚本，请稍后重新打开此面板刷新任务状态。',
      approvalWarning: '批准后这些脚本会在之后的安装中继续获准运行，不仅这一次。只应批准你信任的脚本。',
      approvalNoApprove: '稍后决定',
      approvalApprove: '允许这些脚本并重试',
      approving: '正在批准…',
      approvalError: '无法提交构建脚本批准：{message}',
      approvalRollbackNote: '目标安装失败，已恢复旧固定版本 v{version}。批准后会从该固定版本重试目标版本。',

      successTitle: '更新完成',
      successBody: '已安装 {name} v{version}。',
      successRestart: '新版本已安装，需要重启 DSH 后生效。',
      successActive: '新版本已安装并生效。',
      successMigrated: '首次迁移完成，后续更新将使用 DSH 原生更新流程。',
      done: '完成',
      cancel: '取消',
      close: '关闭',

      failedTitle: '更新失败',
      failedCriticalTitle: '严重：未能确认旧版本已恢复',
      failedBody: '无法安装目标版本 v{version}。',
      failedNoRollback: '没有确认到回滚结果，请在重试前查看错误信息。',
      failedPreserved: '更新在替换已安装版本之前停止，v{version} 仍保持安装。',
      failedRestored: '已恢复到旧版本 v{version}。',
      failedRollbackAttempt: '更新未完成，且未能确认旧版本已恢复。',
      failedCritical: '插件可能缺失或安装状态无法确认，使用前请检查插件页。',
      failedCriticalMore: '请先检查插件页和 DSH 日志，不要立即重试。',
      errorLabel: '错误',
      rollbackLabel: '回滚',
      rollbackRestored: '已恢复到 v{version}。',
      rollbackFailed: '回滚失败。',
      installedVersionLabel: '当前已安装版本',
      retryHint: '请关闭此面板、刷新列表并重新检查后再决定是否重试。',
    };

    const BLOCKED_KEYS = {
      prerelease: 'blockedPrerelease',
      incompatible: 'blockedIncompatible',
      'not-bundle': 'blockedNotBundle',
      'name-mismatch': 'blockedNameMismatch',
      'version-invalid': 'blockedVersionInvalid',
      'invalid-manifest': 'blockedInvalidManifest',
      'old-commit-unavailable': 'blockedOldCommitUnavailable',
      unsupported: 'blockedUnsupported',
    };
    const ERROR_KEYS = {
      network: 'errNetwork',
      'github-unreachable': 'errGithubUnreachable',
      'manifest-too-large': 'errManifestTooLarge',
      'manifest-invalid': 'errManifestInvalid',
      'manager-unavailable': 'errManagerUnavailable',
      'pin-busy': 'errPinBusy',
      'invalid-state': 'errInvalidState',
      'old-commit-unavailable': 'errOldCommitUnavailable',
      aborted: 'errAborted',
      unknown: 'errUnknown',
      internal: 'errUnknown',
      'start-stale': 'startStale',
      'start-busy': 'startBusy',
    };
    const PHASE_KEYS = {
      preparing: 'phasePreparing',
      removing: 'phaseRemoving',
      installing: 'phaseInstalling',
      restoring: 'phaseRestoring',
      verifying: 'phaseVerifying',
      'waiting-approval': 'phaseWaitingApproval',
      done: 'phaseDone',
    };

    const CSS = [
      '.dshpu-tab{box-sizing:border-box;display:flex;flex-direction:column;gap:14px;width:100%;max-width:920px;padding:2px 0 28px;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.55}',
      '.dshpu-tab *{box-sizing:border-box}',
      '.dshpu-tabHead{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:10px 16px}',
      '.dshpu-tabHeading{margin:0;font-size:17px;line-height:1.35;font-weight:650;color:var(--dsw-alias-label-primary)}',
      '.dshpu-tabIntro{margin:5px 0 0;max-width:680px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65}',
      '.dshpu-tabTools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
      '.dshpu-muted{color:var(--dsw-alias-label-secondary)}',
      '.dshpu-small{font-size:12px}',
      '.dshpu-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;overflow-wrap:anywhere}',
      '.dshpu-list{display:flex;flex-direction:column;gap:10px}',
      '.dshpu-card{display:flex;flex-direction:column;gap:9px;padding:14px 16px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:transparent;min-width:0}',
      '.dshpu-cardHead{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 14px;min-width:0}',
      '.dshpu-cardIdentity{display:flex;flex-wrap:wrap;align-items:center;gap:6px 9px;min-width:0}',
      '.dshpu-name{font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.dshpu-version{font-size:12px;line-height:18px;padding:0 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;color:var(--dsw-alias-label-secondary)}',
      '.dshpu-badge{font-size:11px;line-height:18px;padding:0 7px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);color:var(--dsw-alias-label-secondary)}',
      '.dshpu-source{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.dshpu-cardBody{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-width:0}',
      '.dshpu-cardNote{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}',
      '.dshpu-statusInline{display:inline-flex;align-items:center;gap:6px;min-height:24px;font-size:12px;color:var(--dsw-alias-label-secondary);min-width:0}',
      '.dshpu-statusInline.bad{color:var(--dsw-alias-state-error-primary)}',
      '.dshpu-dot{display:inline-block;flex:none;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-success-primary)}',
      '.dshpu-dot.warn{background:var(--dsw-alias-state-warn-primary)}',
      '.dshpu-dot.bad{background:var(--dsw-alias-state-error-primary)}',
      '.dshpu-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-height:28px;padding:0 10px;flex:none;margin:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;font-weight:400;white-space:nowrap;cursor:pointer}',
      '.dshpu-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}',
      '.dshpu-btn:active:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}',
      '.dshpu-btn:focus-visible,.dshpu-link:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
      '.dshpu-btn:disabled{opacity:.42;cursor:not-allowed}',
      '.dshpu-btnPrimary{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-label-primary)}',
      '.dshpu-btnPrimary:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 86%,var(--dsw-alias-bg-layer-1))}',
      '.dshpu-flow{display:flex;flex-direction:column;gap:10px;padding:14px 16px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);min-width:0}',
      '.dshpu-flow.ok{border-color:var(--dsw-alias-state-success-primary)}',
      '.dshpu-flow.bad{border-color:var(--dsw-alias-state-error-primary)}',
      '.dshpu-flowTitle{margin:0;font-size:14px;line-height:1.4;font-weight:650;color:var(--dsw-alias-label-primary)}',
      '.dshpu-flowText{margin:0;color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.65;overflow-wrap:anywhere}',
      '.dshpu-flowNote{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65;overflow-wrap:anywhere}',
      '.dshpu-flowError{margin:0;padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,transparent);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.6;overflow-wrap:anywhere}',
      '.dshpu-flowWarn{margin:0;padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,transparent);color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.6;overflow-wrap:anywhere}',
      '.dshpu-flowActions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
      '.dshpu-flowFacts{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 12px;margin:0;font-size:12px}',
      '.dshpu-flowFacts dt{color:var(--dsw-alias-label-secondary);margin:0}',
      '.dshpu-flowFacts dd{margin:0;color:var(--dsw-alias-label-primary);min-width:0;overflow-wrap:anywhere}',
      '.dshpu-builds{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}',
      '.dshpu-builds code{display:inline-block;padding:2px 6px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary)}',
      '.dshpu-banner{padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}',
      '.dshpu-spinner{display:inline-block;flex:none;width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:dshpu-spin .8s linear infinite}',
      '@keyframes dshpu-spin{to{transform:rotate(360deg)}}',
      '@media (prefers-reduced-motion:reduce){.dshpu-spinner{animation:none}}',
      '@media (max-width:560px){.dshpu-tab{gap:12px}.dshpu-card{padding:12px}.dshpu-flow{padding:12px}.dshpu-cardBody{align-items:flex-start}}',
    ].join('');

    const changeListeners = new Set();

    function interpolate(text, vars) {
      if (!vars || typeof vars !== 'object') return String(text);
      return String(text).replace(/\{([A-Za-z0-9_]+)\}/g, function (match, key) {
        return Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match;
      });
    }

    function translate(t, key, vars) {
      let value;
      if (typeof t === 'function') {
        try { value = t(key, vars); } catch (_error) { value = undefined; }
      }
      if (typeof value !== 'string' || value === '' || value === key) value = EN[key] || key;
      return interpolate(value, vars);
    }

    function tr(t, key, vars) { return translate(t, key, vars); }
    function plain(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
    function messageOf(error) {
      if (error instanceof Error && error.message !== '') return error.message;
      if (typeof error === 'string') return error;
      return '';
    }
    function shortCommit(commit) {
      return typeof commit === 'string' && commit.length > 7 ? commit.slice(0, 7) : String(commit || '');
    }
    function normalizeError(input) {
      const value = plain(input) ? input : {};
      return {
        code: typeof value.code === 'string' && value.code !== '' ? value.code : 'unknown',
        message: typeof value.message === 'string' ? value.message : (typeof value.detail === 'string' ? value.detail : ''),
      };
    }
    function errorText(t, error) {
      const normalized = normalizeError(error);
      const key = ERROR_KEYS[normalized.code];
      if (key) return tr(t, key);
      return normalized.message || tr(t, 'errGeneric');
    }
    function blockedText(t, check) {
      if (!plain(check)) return tr(t, 'blockedUnknown', { code: 'unknown' });
      const key = BLOCKED_KEYS[check.code];
      let text = key ? tr(t, key) : tr(t, 'blockedUnknown', { code: check.code || 'unknown' });
      if (check.code === 'incompatible' && plain(check.requirements)) {
        const requirements = Object.keys(check.requirements).map(function (name) {
          return name + ' ' + String(check.requirements[name]);
        }).join(', ');
        if (requirements !== '') text += ' ' + tr(t, 'blockedRequirements', { requirements: requirements });
      } else if (typeof check.detail === 'string' && check.detail !== '') {
        text += ' — ' + check.detail;
      }
      return text;
    }
    function phaseText(t, job) {
      const key = PHASE_KEYS[job && job.phase] || 'phasePreparing';
      return tr(t, key);
    }
    function randomRequestId() {
      if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
      // Fallback only for old browsers; DSH's supported Chromium has randomUUID.
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0;
        return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
      });
    }
    function isValidUuid(value) {
      return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    }
    function loadPinPending() {
      try {
        if (!globalThis.localStorage) return null;
        const raw = globalThis.localStorage.getItem(PIN_PENDING_KEY);
        if (typeof raw !== 'string' || raw === '') return null;
        const parsed = JSON.parse(raw);
        if (!plain(parsed) || !isValidUuid(parsed.requestId)) return null;
        if (typeof parsed.fromVersion !== 'string' || parsed.fromVersion === '') return null;
        if (typeof parsed.toVersion !== 'string' || parsed.toVersion === '' || parsed.toVersion !== parsed.fromVersion) return null;
        if (typeof parsed.targetCommit !== 'string' || !/^[0-9a-f]{40}$/i.test(parsed.targetCommit)) return null;
        if (typeof parsed.startedAt !== 'number' || !Number.isFinite(parsed.startedAt)) return null;
        return {
          name: SELF_NAME,
          requestId: parsed.requestId,
          fromVersion: parsed.fromVersion,
          toVersion: parsed.toVersion,
          targetCommit: parsed.targetCommit.toLowerCase(),
          startedAt: parsed.startedAt,
        };
      } catch (_error) {
        return null;
      }
    }
    function savePinPending(pending) {
      try {
        if (!globalThis.localStorage) return false;
        globalThis.localStorage.setItem(PIN_PENDING_KEY, JSON.stringify(pending));
        return true;
      } catch (_error) {
        return false;
      }
    }
    function clearPinPending() {
      try {
        if (globalThis.localStorage) globalThis.localStorage.removeItem(PIN_PENDING_KEY);
      } catch (_error) { /* ignore */ }
    }
    function subscribePluginChanges(listener) {
      changeListeners.add(listener);
      return function () { changeListeners.delete(listener); };
    }
    function notifyPluginChanged() {
      for (const listener of Array.from(changeListeners)) {
        try { listener(); } catch (_error) { /* one tab's subscriber must not break others */ }
      }
    }

    /** POST one updater endpoint and unwrap the Host's response envelope. */
    async function postJson(fetchImpl, endpoint, body, signal) {
      let response;
      try {
        response = await fetchImpl(API_PREFIX + '/' + endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body === undefined ? {} : body),
          signal: signal,
        });
      } catch (error) {
        if (error && error.name === 'AbortError') {
          return { ok: false, error: { code: 'aborted', message: '' }, aborted: true, transport: true };
        }
        return { ok: false, error: { code: 'network', message: messageOf(error) }, transport: true };
      }
      let raw = '';
      try { raw = await response.text(); } catch (error) {
        return { ok: false, error: { code: 'network', message: messageOf(error) }, transport: true };
      }
      let parsed = null;
      if (raw.trim() !== '') {
        try { parsed = JSON.parse(raw); } catch (_error) { parsed = null; }
      }
      if (parsed && typeof parsed === 'object' && parsed.ok === true) {
        return { ok: true, value: parsed.value };
      }
      if (parsed && typeof parsed === 'object' && parsed.ok === false) {
        return { ok: false, error: normalizeError(parsed.error), status: response.status };
      }
      return {
        ok: false,
        error: { code: 'unknown', message: raw.trim().slice(0, 300) || 'HTTP ' + String(response.status || 0) },
        status: response.status,
      };
    }

    function normalizeCheckResult(input) {
      if (!plain(input)) return { status: 'unknown' };
      const statuses = ['update-available', 'up-to-date', 'blocked', 'unsupported', 'error'];
      if (statuses.indexOf(input.status) === -1) return { status: 'unknown' };
      if (input.status === 'update-available') {
        if (!plain(input.bundle) || typeof input.bundle.version !== 'string' || !plain(input.target)
          || typeof input.target.version !== 'string' || typeof input.target.commit !== 'string'
          || typeof input.target.spec !== 'string') return { status: 'unknown' };
      }
      return input;
    }

    function normalizeSelfStatus(input) {
      if (!plain(input)) return { status: 'in-progress' };
      if (['in-progress', 'succeeded', 'rolled-back', 'unknown'].indexOf(input.status) === -1) return { status: 'in-progress' };
      return input;
    }

    function buildMigrationExpected(item, check) {
      if (!plain(item) || !plain(item.bundle) || !plain(check) || check.status !== 'update-available' || check.mode !== 'migrate' || !plain(check.target)) return null;
      if (typeof item.bundle.version !== 'string' || typeof check.target.commit !== 'string' || typeof check.target.spec !== 'string' || typeof check.target.version !== 'string') return null;
      return {
        fromVersion: item.bundle.version,
        targetVersion: check.target.version,
        commit: check.target.commit,
        spec: check.target.spec,
        mode: 'migrate',
      };
    }

    function chooseItemAction(item, checkState, props) {
      if (!plain(item)) return { kind: 'none' };
      if (item.selfUnpinned === true) return item.pin ? { kind: 'pin', pin: item.pin } : { kind: 'none' };
      if (item.supported !== true || !plain(item.bundle)) return { kind: 'none' };
      const state = plain(checkState) ? checkState : { phase: 'idle' };
      if (state.phase === 'idle' || state.phase === 'error') return { kind: 'check' };
      if (state.phase === 'checking') return { kind: 'checking' };
      const check = state.phase === 'ready' ? state.check : null;
      if (!plain(check)) return { kind: 'check' };
      if (check.status === 'update-available') {
        if (check.mode === 'migrate') {
          return item.bundle.mode === 'rolling'
            ? { kind: 'migrate', target: check.target }
            : { kind: 'unsupported-update' };
        }
        if (item.bundle.mode === 'pinned' && typeof props.update === 'function') {
          return { kind: 'native-update', packageName: item.bundle.name, version: check.target.version, spec: check.target.spec };
        }
        return { kind: 'unsupported-update' };
      }
      if (check.status === 'up-to-date') return { kind: 'up-to-date', version: check.bundle?.version || item.bundle.version };
      if (check.status === 'blocked') return { kind: 'blocked', check: check };
      if (check.status === 'error') return { kind: 'check-error', error: check.error || { code: check.code, message: check.message } };
      return { kind: 'unsupported-update' };
    }

    function spinner() { return h('span', { className: 'dshpu-spinner', 'aria-hidden': 'true' }); }
    function actionButton(label, onClick, opts) {
      const options = plain(opts) ? opts : {};
      return h('button', {
        type: 'button',
        className: 'dshpu-btn' + (options.primary ? ' dshpu-btnPrimary' : ''),
        disabled: options.disabled === true,
        title: options.title,
        'aria-label': options.ariaLabel,
        onClick: onClick,
      }, options.busy === true ? spinner() : null, label);
    }
    function statusInline(text, tone, busy) {
      return h('span', { className: 'dshpu-statusInline' + (tone === 'bad' ? ' bad' : '') },
        busy ? spinner() : h('span', { className: 'dshpu-dot' + (tone ? ' ' + tone : ''), 'aria-hidden': 'true' }),
        h('span', null, text));
    }
    function fact(label, value) {
      return h(React.Fragment, null,
        h('dt', null, label),
        h('dd', null, value));
    }

    function FlowPanel(props) {
      const flow = props.flow;
      const t = props.t;
      if (!flow || typeof flow !== 'object') return null;
      const content = [];
      if (flow.type === 'confirm-migrate') {
        const target = flow.check.target;
        content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'migrateConfirmTitle')));
        content.push(h('p', { key: 'body', className: 'dshpu-flowText' },
          tr(t, 'migrateConfirmBody', { name: flow.item.bundle.name, from: flow.item.bundle.version, to: target.version, commit: shortCommit(flow.check.target.commit) })));
        content.push(h('p', { key: 'note', className: 'dshpu-flowNote' }, tr(t, 'migrateConfirmNote')));
        if (flow.error) content.push(h('p', { key: 'err', className: 'dshpu-flowError', role: 'alert' }, errorText(t, flow.error)));
        content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' },
          actionButton(tr(t, 'migrateConfirmAction'), props.onConfirmMigration, { primary: true, busy: flow.busy === true, disabled: flow.busy === true }),
          actionButton(tr(t, 'cancel'), props.onClose, { disabled: flow.busy === true })));
      } else if (flow.type === 'confirm-pin') {
        const pin = flow.item.pin;
        content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'pinConfirmTitle')));
        content.push(h('p', { key: 'intro', className: 'dshpu-flowText' }, tr(t, 'pinConfirmIntro', { version: pin.version })));
        content.push(h('dl', { key: 'facts', className: 'dshpu-flowFacts' },
          fact(tr(t, 'pinCurrentCommit'), h('code', { className: 'dshpu-mono' }, shortCommit(pin.commit)))));
        content.push(h('p', { key: 'warning', className: 'dshpu-flowWarn' }, tr(t, 'pinWarning')));
        if (flow.error) content.push(h('p', { key: 'err', className: 'dshpu-flowError', role: 'alert' }, errorText(t, flow.error)));
        content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' },
          actionButton(tr(t, 'pinConfirmAction'), props.onConfirmPin, { primary: true, busy: flow.busy === true, disabled: flow.busy === true }),
          actionButton(tr(t, 'cancel'), props.onClose, { disabled: flow.busy === true })));
      } else if (flow.type === 'job') {
        const job = flow.job;
        if (!job) {
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'jobLostTitle')));
          content.push(h('p', { key: 'body', className: 'dshpu-flowText' }, tr(t, 'jobLostBody')));
          content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' },
            actionButton(tr(t, 'close'), props.onClose)));
        } else if (job.state === 'awaiting-builds') {
          const pending = Array.isArray(job.pendingBuilds) ? job.pendingBuilds : [];
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'approvalTitle')));
          content.push(h('p', { key: 'intro', className: 'dshpu-flowText' }, pending.length > 0 ? tr(t, 'approvalIntro') : tr(t, 'approvalNone')));
          if (pending.length > 0) {
            content.push(h('ul', { key: 'builds', className: 'dshpu-builds', 'aria-label': tr(t, 'approvalListLabel') },
              pending.map(function (name) { return h('li', { key: name }, h('code', null, name)); })));
            content.push(h('p', { key: 'warning', className: 'dshpu-flowWarn' }, tr(t, 'approvalWarning')));
          }
          if (job.rollback && job.rollback.succeeded === true && typeof job.rollback.version === 'string') {
            content.push(h('p', { key: 'rollbackNote', className: 'dshpu-flowNote' }, tr(t, 'approvalRollbackNote', { version: job.rollback.version })));
          }
          if (flow.approvalError) content.push(h('p', { key: 'err', className: 'dshpu-flowError', role: 'alert' }, tr(t, 'approvalError', { message: errorText(t, flow.approvalError) })));
          content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' },
            actionButton(flow.approving === true ? tr(t, 'approving') : tr(t, 'approvalApprove'), props.onApprove, { primary: true, busy: flow.approving === true, disabled: flow.approving === true || pending.length === 0 }),
            actionButton(tr(t, 'approvalNoApprove'), props.onClose, { disabled: flow.approving === true })));
        } else if (job.state === 'succeeded') {
          const restart = job.requiresRestart === true;
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'successTitle')));
          content.push(h('p', { key: 'body', className: 'dshpu-flowText' }, tr(t, 'successBody', { name: job.name, version: job.installedVersion || job.toVersion })));
          content.push(h('p', { key: 'active', className: 'dshpu-flowNote' }, restart ? tr(t, 'successRestart') : tr(t, 'successActive')));
          if (job.mode === 'migrate') content.push(h('p', { key: 'migrated', className: 'dshpu-flowNote' }, tr(t, 'successMigrated')));
          content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' }, actionButton(tr(t, 'done'), props.onClose, { primary: true })));
        } else if (job.state === 'failed') {
          const rollback = plain(job.rollback) ? job.rollback : null;
          const critical = rollback !== null && rollback.attempted === true && rollback.succeeded !== true;
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, critical ? tr(t, 'failedCriticalTitle') : tr(t, 'failedTitle')));
          content.push(h('p', { key: 'body', className: 'dshpu-flowText' }, tr(t, 'failedBody', { version: job.toVersion })));
          if (rollback !== null) {
            if (rollback.succeeded === true) {
              content.push(h('p', { key: 'rollback', className: 'dshpu-flowText' }, tr(t, 'failedRestored', { version: rollback.version || job.fromVersion })));
            } else if (rollback.attempted === true) {
              content.push(h('p', { key: 'rollback', className: 'dshpu-flowText' }, tr(t, 'failedRollbackAttempt')));
              content.push(h('p', { key: 'critical', className: 'dshpu-flowText' }, tr(t, 'failedCritical')));
              content.push(h('p', { key: 'criticalMore', className: 'dshpu-flowNote' }, tr(t, 'failedCriticalMore')));
            } else {
              content.push(h('p', { key: 'preserved', className: 'dshpu-flowText' }, tr(t, 'failedPreserved', { version: job.fromVersion })));
            }
          } else if (typeof job.installedVersion === 'string' && job.installedVersion === job.fromVersion) {
            content.push(h('p', { key: 'preserved', className: 'dshpu-flowText' }, tr(t, 'failedPreserved', { version: job.fromVersion })));
          } else {
            content.push(h('p', { key: 'noRollback', className: 'dshpu-flowNote' }, tr(t, 'failedNoRollback')));
          }
          if (plain(job.error)) {
            content.push(h('p', { key: 'error', className: 'dshpu-flowError', role: 'alert' }, tr(t, 'errorLabel') + ': ' + (job.error.message || job.error.code || '') + (job.error.detail ? ' — ' + job.error.detail : '')));
          }
          if (typeof job.installedVersion === 'string') {
            content.push(h('dl', { key: 'installed', className: 'dshpu-flowFacts' },
              fact(tr(t, 'installedVersionLabel'), 'v' + job.installedVersion)));
          }
          content.push(h('p', { key: 'retry', className: 'dshpu-flowNote' }, tr(t, 'retryHint')));
          content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' }, actionButton(tr(t, 'close'), props.onClose)));
        } else {
          // Running a Host migration (the last step has no status after the job vanished).
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'jobViewTitle', { name: job.name, phase: phaseText(t, job) })));
          content.push(h('p', { key: 'warning', className: 'dshpu-flowWarn' }, tr(t, 'jobRunningWarning')));
          if (flow.netError) content.push(h('p', { key: 'network', className: 'dshpu-flowError', role: 'status' }, tr(t, 'jobReconnectWarning')));
          if (flow.jobMissing === true) content.push(h('p', { key: 'lost', className: 'dshpu-flowNote' }, tr(t, 'jobLostBody')));
        }
      } else if (flow.type === 'pin') {
        const pending = flow.pending;
        if (flow.phase === 'succeeded') {
          const value = plain(flow.value) ? flow.value : {};
          const restart = value.requiresRestart === true;
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'pinSuccessTitle')));
          content.push(h('p', { key: 'body', className: 'dshpu-flowText' }, tr(t, 'pinSuccessBody', { name: SELF_NAME, version: value.installedVersion || pending.fromVersion, commit: shortCommit(pending.targetCommit) })));
          content.push(h('p', { key: 'note', className: 'dshpu-flowNote' }, restart ? tr(t, 'pinSuccessRestart') : tr(t, 'pinSuccessActive')));
          content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' }, actionButton(tr(t, 'done'), props.onClose, { primary: true })));
        } else if (flow.phase === 'rolled-back') {
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'pinRollbackTitle')));
          content.push(h('p', { key: 'body', className: 'dshpu-flowText' }, tr(t, 'pinRollbackBody', { version: pending.fromVersion })));
          content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' }, actionButton(tr(t, 'done'), props.onClose, { primary: true })));
        } else if (flow.phase === 'unknown') {
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'pinUnknownTitle')));
          content.push(h('p', { key: 'body', className: 'dshpu-flowText' }, tr(t, 'pinUnknownBody')));
          content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' }, actionButton(tr(t, 'done'), props.onClose, { primary: true })));
        } else if (flow.phase === 'error') {
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'pinErrorTitle')));
          content.push(h('p', { key: 'body', className: 'dshpu-flowError', role: 'alert' }, errorText(t, flow.error)));
          content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' }, actionButton(tr(t, 'close'), props.onClose, { primary: true })));
        } else if (flow.phase === 'exhausted') {
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'pinPendingTitle')));
          content.push(h('p', { key: 'body', className: 'dshpu-flowText' }, tr(t, 'pinPendingExhausted')));
          content.push(h('div', { key: 'actions', className: 'dshpu-flowActions' },
            actionButton(tr(t, 'pinRetryStatus'), props.onRetryPin, { primary: true }),
            actionButton(tr(t, 'close'), props.onClose)));
        } else {
          content.push(h('h3', { key: 'title', className: 'dshpu-flowTitle' }, tr(t, 'pinPendingTitle')));
          content.push(h('p', { key: 'body', className: 'dshpu-flowText' }, tr(t, 'pinPendingBody', { name: SELF_NAME, version: pending.fromVersion, commit: shortCommit(pending.targetCommit) })));
          if (flow.warning) content.push(h('p', { key: 'warn', className: 'dshpu-flowWarn', role: 'status' }, tr(t, 'pinPendingError')));
        }
      }
      const tone = flow.type === 'job' && flow.job && flow.job.state === 'succeeded'
        ? ' ok'
        : ((flow.type === 'job' && flow.job && flow.job.state === 'failed') || flow.type === 'pin' && (flow.phase === 'rolled-back' || flow.phase === 'error') ? ' bad' : '');
      return h('section', { className: 'dshpu-flow' + tone, 'aria-live': 'polite' }, ...content);
    }

    function GithubUpdaterTab(props) {
      const t = props.t;
      const updateNative = props.update;
      const [reloadTick, setReloadTick] = React.useState(0);
      const [nativeTick, setNativeTick] = React.useState(0);
      const [snapshot, setSnapshot] = React.useState({ phase: 'loading', items: [], error: null });
      const [checks, setChecks] = React.useState({});
      const [flow, setFlow] = React.useState(null);
      const flowRef = React.useRef(null);
      flowRef.current = flow;
      const alive = React.useRef(true);
      React.useEffect(function () { alive.current = true; return function () { alive.current = false; }; }, []);

      React.useEffect(function () {
        return subscribePluginChanges(function () { if (alive.current) setNativeTick(function (n) { return n + 1; }); });
      }, []);

      React.useEffect(function () {
        let cancelled = false;
        const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
        setSnapshot(function (prev) { return { phase: 'loading', items: prev.items || [], error: null }; });
        postJson(globalThis.fetch, 'list', {}, controller && controller.signal).then(function (result) {
          if (cancelled || !alive.current) return;
          if (!result.ok) {
            setSnapshot(function (prev) { return { phase: 'error', items: prev.items || [], error: result.error || { code: 'unknown', message: '' } }; });
            return;
          }
          const items = Array.isArray(result.value) ? result.value : (plain(result.value) && Array.isArray(result.value.items) ? result.value.items : []);
          setSnapshot({ phase: 'ready', items: items, error: null });
          setChecks({});
        });
        return function () {
          cancelled = true;
          if (controller) controller.abort();
        };
      }, [reloadTick, nativeTick]);

      // Resume a pin that was running when the updater reloaded or the page refreshed.
      React.useEffect(function () {
        const pending = loadPinPending();
        if (pending !== null && flowRef.current === null) {
          setFlow({ type: 'pin', pending: pending, phase: 'in-progress', warning: null, attempts: 0 });
        }
      }, []);

      const reloadList = React.useCallback(function () { setReloadTick(function (n) { return n + 1; }); }, []);

      const runCheck = React.useCallback(async function (name) {
        const token = name;
        setChecks(function (prev) { return { ...prev, [token]: { phase: 'checking' } }; });
        let result;
        try { result = await postJson(globalThis.fetch, 'check', { name: name }); } catch (error) {
          result = { ok: false, error: { code: 'network', message: messageOf(error) }, transport: true };
        }
        if (!alive.current) return;
        if (!result.ok) {
          setChecks(function (prev) { return { ...prev, [token]: { phase: 'error', error: result.error || { code: 'unknown', message: '' } } }; });
          return;
        }
        const check = normalizeCheckResult(result.value);
        setChecks(function (prev) { return { ...prev, [token]: { phase: 'ready', check: check } }; });
      }, []);

      const openJob = React.useCallback(function (job) {
        if (!plain(job) || typeof job.id !== 'string') return;
        setFlow({ type: 'job', jobId: job.id, name: job.name, job: job, netError: null, jobMissing: false, approving: false, approvalError: null });
      }, []);

      const startMigration = React.useCallback(async function () {
        const current = flowRef.current;
        if (!current || current.type !== 'confirm-migrate' || current.busy === true) return;
        const expected = buildMigrationExpected(current.item, current.check);
        if (expected === null) { setFlow({ type: 'confirm-migrate', item: current.item, check: current.check, busy: false, error: { code: 'invalid-state', message: '' } }); return; }
        setFlow(function (f) { return f && f.type === 'confirm-migrate' ? { ...f, busy: true, error: null } : f; });
        let result;
        try { result = await postJson(globalThis.fetch, 'update/start', { name: current.item.bundle.name, expected: expected }); } catch (error) {
          result = { ok: false, error: { code: 'network', message: messageOf(error) }, transport: true };
        }
        if (!alive.current) return;
        if (!result.ok) {
          setFlow(function (f) { return f && f.type === 'confirm-migrate' ? { ...f, busy: false, error: result.error || { code: 'unknown', message: '' } } : f; });
          return;
        }
        const value = plain(result.value) ? result.value : {};
        if (value.started === true && plain(value.job)) { openJob(value.job); return; }
        if (value.busy === true && plain(value.job)) { openJob(value.job); return; }
        setFlow(function (f) {
          if (!f || f.type !== 'confirm-migrate') return f;
          return { ...f, busy: false, error: { code: value.stale === true ? 'start-stale' : 'start-busy', message: '' } };
        });
        reloadList();
      }, [openJob, reloadList]);

      const startPin = React.useCallback(async function () {
        const current = flowRef.current;
        if (!current || current.type !== 'confirm-pin' || current.busy === true) return;
        const pin = current.item.pin;
        const requestId = randomRequestId();
        const pending = {
          name: SELF_NAME,
          requestId: requestId,
          fromVersion: pin.version,
          toVersion: pin.version,
          targetCommit: String(pin.commit).toLowerCase(),
          startedAt: Date.now(),
        };
        savePinPending(pending);
        setFlow(function (f) { return f && f.type === 'confirm-pin' ? { ...f, busy: true, error: null } : f; });
        let result;
        try { result = await postJson(globalThis.fetch, 'pin/start', { name: SELF_NAME, requestId: requestId }); } catch (error) {
          result = { ok: false, error: { code: 'network', message: messageOf(error) }, transport: true };
        }
        if (!alive.current) return;
        if (!result.ok) {
          clearPinPending();
          setFlow(function (f) { return f && f.type === 'confirm-pin' ? { ...f, busy: false, error: result.error || { code: 'unknown', message: '' } } : f; });
          return;
        }
        const value = plain(result.value) ? result.value : {};
        if (value.started === true) {
          const pendingValue = { ...pending, requestId: typeof value.requestId === 'string' ? value.requestId : requestId };
          savePinPending(pendingValue);
          setFlow({ type: 'pin', pending: pendingValue, phase: 'in-progress', warning: null, attempts: 0, value: null, error: null });
          return;
        }
        clearPinPending();
        setFlow(function (f) { return f && f.type === 'confirm-pin' ? { ...f, busy: false, error: value.busy === true ? { code: 'pin-busy', message: '' } : { code: 'invalid-state', message: '' } } : f; });
      }, []);

      // Poll a custom Host migration job only while it is running. Native
      // fixed-commit updates never pass through this loop.
      const jobId = flow && flow.type === 'job' && flow.job && typeof flow.job.id === 'string' ? flow.job.id : null;
      const jobState = flow && flow.type === 'job' && flow.job ? flow.job.state : null;
      React.useEffect(function () {
        if (jobId === null || jobState !== 'running' || flow === null) return undefined;
        let cancelled = false;
        let timer = null;
        const poll = async function () {
          let result;
          try { result = await postJson(globalThis.fetch, 'job', { jobId: jobId }); } catch (error) {
            result = { ok: false, error: { code: 'network', message: messageOf(error) }, transport: true };
          }
          if (cancelled || !alive.current) return;
          if (!result.ok) {
            setFlow(function (f) {
              if (!f || f.type !== 'job' || f.jobId !== jobId) return f;
              return { ...f, netError: result.error || { code: 'unknown', message: '' } };
            });
            timer = setTimeout(poll, 1000);
            return;
          }
          const value = plain(result.value) ? result.value : {};
          if (!plain(value.job)) {
            setFlow(function (f) {
              if (!f || f.type !== 'job' || f.jobId !== jobId) return f;
              return { ...f, jobMissing: true, job: null, netError: null };
            });
            return;
          }
          const job = value.job;
          setFlow(function (f) {
            if (!f || f.type !== 'job' || f.jobId !== jobId) return f;
            return { ...f, job: job, netError: null, jobMissing: false };
          });
          if (job.state === 'running') {
            timer = setTimeout(poll, 500);
          } else {
            reloadList();
          }
        };
        timer = setTimeout(poll, 200);
        return function () { cancelled = true; if (timer !== null) clearTimeout(timer); };
      }, [jobId, jobState, reloadList]);

      // Poll the one-time pin through self-status; only this custom bootstrap
      // path needs it, native self-updates use the DSH manager's own dialog.
      const pinRequestId = flow && flow.type === 'pin' && flow.phase === 'in-progress' ? flow.pending.requestId : null;
      React.useEffect(function () {
        if (pinRequestId === null) return undefined;
        let cancelled = false;
        let timer = null;
        let attempts = 0;
        const poll = async function () {
          let result;
          try {
            result = await postJson(globalThis.fetch, 'self-status', {
              name: SELF_NAME,
              requestId: pinRequestId,
              fromVersion: flow.pending.fromVersion,
              toVersion: flow.pending.toVersion,
              targetCommit: flow.pending.targetCommit,
              startedAt: flow.pending.startedAt,
            });
          } catch (error) {
            result = { ok: false, error: { code: 'network', message: messageOf(error) }, transport: true };
          }
          if (cancelled || !alive.current) return;
          if (!result.ok) {
            if (result.transport === true || result.status === undefined || result.status >= 500 || result.status === 404) {
              attempts += 1;
              if (attempts >= 90) { setFlow(function (f) { return f && f.type === 'pin' && f.phase === 'in-progress' ? { ...f, phase: 'exhausted', attempts: attempts } : f; }); return; }
              setFlow(function (f) { return f && f.type === 'pin' && f.phase === 'in-progress' ? { ...f, warning: result.error || { code: 'network', message: '' }, attempts: attempts } : f; });
              timer = setTimeout(poll, 1000);
              return;
            }
            clearPinPending();
            setFlow(function (f) { return f && f.type === 'pin' ? { ...f, phase: 'error', error: result.error || { code: 'unknown', message: '' } } : f; });
            return;
          }
          const value = normalizeSelfStatus(result.value);
          if (value.status === 'in-progress') {
            attempts += 1;
            if (attempts >= 120) { setFlow(function (f) { return f && f.type === 'pin' && f.phase === 'in-progress' ? { ...f, phase: 'exhausted', attempts: attempts } : f; }); return; }
            setFlow(function (f) { return f && f.type === 'pin' && f.phase === 'in-progress' ? { ...f, warning: null, attempts: attempts } : f; });
            timer = setTimeout(poll, 1000);
            return;
          }
          clearPinPending();
          if (value.status === 'succeeded') {
            setFlow(function (f) { return f && f.type === 'pin' ? { ...f, phase: 'succeeded', value: value, warning: null } : f; });
            reloadList();
            return;
          }
          if (value.status === 'rolled-back') {
            setFlow(function (f) { return f && f.type === 'pin' ? { ...f, phase: 'rolled-back', value: value, warning: null } : f; });
            reloadList();
            return;
          }
          setFlow(function (f) { return f && f.type === 'pin' ? { ...f, phase: 'unknown', value: value, warning: null } : f; });
          reloadList();
        };
        timer = setTimeout(poll, 250);
        return function () { cancelled = true; if (timer !== null) clearTimeout(timer); };
      }, [pinRequestId, reloadList]);

      const approve = React.useCallback(async function () {
        const current = flowRef.current;
        if (!current || current.type !== 'job' || !current.job || current.job.state !== 'awaiting-builds' || current.approving === true) return;
        const job = current.job;
        const builds = Array.isArray(job.pendingBuilds) ? job.pendingBuilds.slice() : [];
        setFlow(function (f) { return f && f.type === 'job' && f.jobId === job.id ? { ...f, approving: true, approvalError: null } : f; });
        let result;
        try { result = await postJson(globalThis.fetch, 'job/approve', { jobId: job.id, builds: builds }); } catch (error) {
          result = { ok: false, error: { code: 'network', message: messageOf(error) }, transport: true };
        }
        if (!alive.current) return;
        if (!result.ok) {
          setFlow(function (f) { return f && f.type === 'job' && f.jobId === job.id ? { ...f, approving: false, approvalError: result.error || { code: 'unknown', message: '' } } : f; });
          return;
        }
        setFlow(function (f) { return f && f.type === 'job' && f.jobId === job.id ? { ...f, approving: false, approvalError: null, job: plain(result.value) ? result.value : f.job } : f; });
      }, []);

      const closeFlow = React.useCallback(function () {
        const current = flowRef.current;
        if (current && current.type === 'pin' && current.phase === 'exhausted') return; // keep the pending record and retry affordance
        setFlow(null);
      }, []);
      const retryPin = React.useCallback(function () {
        setFlow(function (f) { return f && f.type === 'pin' ? { ...f, phase: 'in-progress', warning: null } : f; });
      }, []);

      const confirmMigration = React.useCallback(function (item, check) {
        if (flowRef.current !== null) return;
        setFlow({ type: 'confirm-migrate', item: item, check: check, busy: false, error: null });
      }, []);
      const confirmPin = React.useCallback(function (item) {
        if (flowRef.current !== null) return;
        setFlow({ type: 'confirm-pin', item: item, busy: false, error: null });
      }, []);

      function renderItem(item) {
        const bundle = plain(item.bundle) ? item.bundle : {};
        const name = typeof bundle.name === 'string' ? bundle.name : '';
        const version = typeof bundle.version === 'string' ? bundle.version : null;
        const checkState = checks[name] || { phase: 'idle' };
        const flowBusy = flow !== null;
        const modeBadge = item.selfUnpinned === true
          ? tr(t, 'rollingBadge')
          : (bundle.mode === 'pinned' ? tr(t, 'pinnedBadge') : (bundle.mode === 'rolling' ? tr(t, 'rollingBadge') : null));
        const title = h('div', { className: 'dshpu-cardIdentity' },
          h('span', { className: 'dshpu-name' }, name === SELF_NAME ? name + ' (' + tr(t, 'selfBadge') + ')' : name),
          version !== null ? h('span', { className: 'dshpu-version' }, 'v' + version) : null,
          modeBadge !== null ? h('span', { className: 'dshpu-badge' }, modeBadge) : null);
        const source = typeof bundle.source === 'string' && bundle.source !== ''
          ? h('span', { className: 'dshpu-source', title: tr(t, 'sourceLabel') + ': ' + bundle.source }, bundle.source)
          : null;
        const head = h('div', { className: 'dshpu-cardHead' }, title, source);
        const body = [];
        if (item.selfUnpinned === true) {
          body.push(h('p', { key: 'hint', className: 'dshpu-cardNote' }, tr(t, 'pinAvailableHint')));
          if (plain(item.pin)) {
            body.push(h('div', { key: 'actions', className: 'dshpu-cardBody' },
              actionButton(tr(t, 'pinAction'), function () { confirmPin(item); }, { disabled: flowBusy })));
          } else {
            body.push(h('p', { key: 'noPin', className: 'dshpu-cardNote' }, tr(t, 'pinNoCandidate', { detail: item.pinDetail || item.detail || '' })));
          }
        } else if (item.supported === true) {
          const activeJob = plain(item.job) && (item.job.state === 'running' || item.job.state === 'awaiting-builds') ? item.job : null;
          if (activeJob !== null) {
            body.push(h('div', { key: 'active', className: 'dshpu-cardBody' },
              statusInline(activeJob.state === 'awaiting-builds' ? tr(t, 'jobAwaitingBadge') : tr(t, 'jobRunningBadge') + ' · ' + phaseText(t, activeJob), activeJob.state === 'awaiting-builds' ? 'warn' : null, false),
              actionButton(tr(t, 'viewProgress'), function () { openJob(activeJob); }, { disabled: flowBusy })));
          } else if (checkState.phase === 'checking') {
            body.push(h('div', { key: 'checking', className: 'dshpu-cardBody' }, statusInline(tr(t, 'checking'), null, true)));
          } else if (checkState.phase === 'error') {
            body.push(h('div', { key: 'checkErr', className: 'dshpu-cardBody' },
              statusInline(tr(t, 'checkFailed', { message: errorText(t, checkState.error) }), 'bad'),
              actionButton(tr(t, 'recheck'), function () { runCheck(name); }, { disabled: flowBusy })));
          } else {
            const action = chooseItemAction(item, checkState, { update: updateNative });
            if (action.kind === 'check') {
              body.push(h('div', { key: 'actions', className: 'dshpu-cardBody' },
                actionButton(tr(t, 'check'), function () { runCheck(name); }, { disabled: flowBusy })));
            } else if (action.kind === 'migrate') {
              body.push(h('div', { key: 'migrate', className: 'dshpu-cardBody' },
                actionButton(tr(t, 'updateTo', { version: action.target.version }), function () { confirmMigration(item, checkState.check); }, { primary: true, disabled: flowBusy }),
                h('span', { className: 'dshpu-cardNote' }, tr(t, 'migrationHint'))));
            } else if (action.kind === 'native-update') {
              body.push(h('div', { key: 'native', className: 'dshpu-cardBody' },
                actionButton(tr(t, 'updateTo', { version: action.version }), function () {
                  updateNative({ packageName: action.packageName, version: action.version, spec: action.spec });
                }, {
                  primary: true,
                  disabled: flowBusy,
                  title: tr(t, 'nativeUpdateHint'),
                  ariaLabel: tr(t, 'updateAria', { name: name, version: action.version }),
                }),
                h('span', { className: 'dshpu-cardNote' }, tr(t, 'nativeUpdateHint'))));
            } else if (action.kind === 'up-to-date') {
              body.push(h('div', { key: 'uptodate', className: 'dshpu-cardBody' },
                statusInline(tr(t, 'upToDateWithVersion', { version: action.version }), null, false),
                actionButton(tr(t, 'recheck'), function () { runCheck(name); }, { disabled: flowBusy })));
            } else if (action.kind === 'blocked') {
              body.push(h('div', { key: 'blocked', className: 'dshpu-cardBody' },
                statusInline(blockedText(t, action.check), 'bad'),
                actionButton(tr(t, 'recheck'), function () { runCheck(name); }, { disabled: flowBusy })));
            } else if (action.kind === 'check-error') {
              body.push(h('div', { key: 'err', className: 'dshpu-cardBody' },
                statusInline(tr(t, 'checkFailed', { message: errorText(t, action.error) }), 'bad'),
                actionButton(tr(t, 'recheck'), function () { runCheck(name); }, { disabled: flowBusy })));
            } else {
              body.push(h('div', { key: 'unsupported', className: 'dshpu-cardBody' },
                h('span', { className: 'dshpu-cardNote' }, tr(t, 'updateUnavailable'))));
            }
          }
        } else {
          body.push(h('p', { key: 'unsupported', className: 'dshpu-cardNote' }, tr(t, 'unsupportedUpdate')));
        }
        return h('article', { key: name, className: 'dshpu-card', 'data-dshpu-item': name }, head, ...body);
      }

      let loadBanner = null;
      if (snapshot.phase === 'error') {
        loadBanner = h('div', { className: 'dshpu-banner', role: 'alert' },
          tr(t, 'loadError', { message: errorText(t, snapshot.error) }) + ' ',
          actionButton(tr(t, 'refresh'), reloadList));
      } else if (snapshot.phase === 'loading' && snapshot.items.length === 0) {
        loadBanner = h('div', { className: 'dshpu-banner', role: 'status' }, tr(t, 'loading'));
      }
      const items = snapshot.items.length > 0
        ? h('div', { className: 'dshpu-list' }, ...snapshot.items.map(renderItem))
        : (snapshot.phase === 'ready' ? h('div', { className: 'dshpu-banner' }, tr(t, 'empty')) : null);
      return h('div', { className: 'dshpu-tab', 'data-dshpu-tab': '' },
        h('div', { className: 'dshpu-tabHead' },
          h('div', null,
            h('h2', { className: 'dshpu-tabHeading' }, tr(t, 'heading')),
            h('p', { className: 'dshpu-tabIntro' }, tr(t, 'intro'))),
          h('div', { className: 'dshpu-tabTools' },
            actionButton(tr(t, 'refresh'), reloadList, { disabled: snapshot.phase === 'loading' }))),
        flow !== null ? h(FlowPanel, {
          flow: flow,
          t: t,
          onClose: closeFlow,
          onConfirmMigration: startMigration,
          onConfirmPin: startPin,
          onApprove: approve,
          onRetryPin: retryPin,
        }) : null,
        loadBanner,
        items);
    }

    const inject = ['slots', 'locale', 'remote'];

    function apply(ctx) {
      ctx.effect(function () {
        const tag = document.createElement('style');
        tag.setAttribute('data-plugin', ENTRY_ID);
        tag.textContent = CSS;
        document.head.appendChild(tag);
        return function () { tag.remove(); };
      }, 'dsh-plugin-updater: styles');
      ctx.effect(function () {
        return ctx.locale.register(NS, { en: EN, zh: ZH });
      }, 'dsh-plugin-updater: locale');
      if (ctx.remote && typeof ctx.remote.$on === 'function') {
        ctx.effect(function () {
          const dispose = ctx.remote.$on('plugin-manager/changed', notifyPluginChanged);
          return function () { if (typeof dispose === 'function') dispose(); };
        }, 'dsh-plugin-updater: plugin-manager changes');
      }
      const labelTranslate = typeof ctx.locale.bind === 'function'
        ? ctx.locale.bind(NS)
        : function (key) { return EN[key] || key; };
      ctx.slots.inject('plugins.tab', function () {
        return ctx.slots.register({
          name: 'plugins.tab',
          id: TAB_ID,
          order: 20,
          label: function () { return labelTranslate('tabTitle'); },
          locale: NS,
        }, GithubUpdaterTab);
      });
    }

    exports.apply = apply;
    exports.inject = inject;
    Object.defineProperty(exports, '__test', {
      enumerable: false,
      value: {
        NS: NS,
        ENTRY_ID: ENTRY_ID,
        TAB_ID: TAB_ID,
        API_PREFIX: API_PREFIX,
        SELF_NAME: SELF_NAME,
        PIN_PENDING_KEY: PIN_PENDING_KEY,
        EN: EN,
        ZH: ZH,
        CSS: CSS,
        BLOCKED_KEYS: BLOCKED_KEYS,
        ERROR_KEYS: ERROR_KEYS,
        PHASE_KEYS: PHASE_KEYS,
        translate: translate,
        interpolate: interpolate,
        normalizeError: normalizeError,
        normalizeCheckResult: normalizeCheckResult,
        normalizeSelfStatus: normalizeSelfStatus,
        buildMigrationExpected: buildMigrationExpected,
        chooseItemAction: chooseItemAction,
        errorText: errorText,
        blockedText: blockedText,
        phaseText: phaseText,
        loadPinPending: loadPinPending,
        savePinPending: savePinPending,
        clearPinPending: clearPinPending,
        postJson: postJson,
        notifyPluginChanged: notifyPluginChanged,
        subscribePluginChanges: subscribePluginChanges,
      },
    });
    return module.exports;
  },
});
