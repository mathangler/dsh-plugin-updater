/**
 * dsh-plugin-updater — browser half.
 *
 * Classic DSH client bundle. It registers one React component in the Plugin
 * Manager's detail-page action slot and talks only to the updater's own Host
 * API. Opening a supported bundle checks for updates automatically (with a
 * short-lived in-memory result cache), and the buttons run the same
 * updateBundle-backed confirmation, progress, rollback and build-approval
 * flow for GitHub sources. No Harness Client package is imported.
 */
window.__ModuleLoader__.load({
  id: 'dsh-plugin-updater',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const UI = require('@deepseek-ai/dsh-client-ui-primitives/client');
    const Button = UI.Button;
    const Modal = UI.Modal;
    const StateDot = UI.StateDot;
    const IconArrowBigUpOutlineRegular = UI.IconArrowBigUpOutlineRegular;
    const IconRefreshOutlineRegular = UI.IconRefreshOutlineRegular;
    const IconDownloadOutlineRegular = UI.IconDownloadOutlineRegular;
    const IconCheckOutlineRegular = UI.IconCheckOutlineRegular;
    const IconCloseOutlineRegular = UI.IconCloseOutlineRegular;
    const IconWarningOutlineRegular = UI.IconWarningOutlineRegular;
    const IconChevronRightOutlineRegular = UI.IconChevronRightOutlineRegular;
    const IconChevronDownOutlineRegular = UI.IconChevronDownOutlineRegular;
    const module = { exports: {} };
    const exports = module.exports;
    const h = React.createElement;
    const NS = 'dshPluginUpdater';
    const API_PREFIX = '/plugin-updater';
    const SELF_NAME = 'dsh-plugin-updater';
    const SELF_PENDING_KEY = 'dsh-plugin-updater:self-pending';
    const ENTRY_ID = 'dsh-plugin-updater';

    const EN = {
      versionsTitle: 'Version information',
      versionsRecheck: 'Check again',
      versionsCheckedAt: 'Last checked at {time}',
      versionsTargetCommit: 'Target commit {commit}',
      updateTitle: 'Update {name}',
      updateSource: 'Install source',
      updateDescription: 'The update replaces {from} with {to}; the plugin may stop briefly. If the installation fails, {from} is kept or installed again.',
      updateRunning: 'Updating',
      updateFinish: 'Done',
      stepChecking: 'Check {version}',
      stepRemoving: 'Stop and remove {version}',
      stepInstalling: 'Install {version} from {source}',
      stepRestoring: 'Install {version} again',
      updateDone: 'Updated to {version}',
      updateDoneDetail: 'The new version is running.',
      updateRestart: '{version} installed; it takes effect after a restart',
      updateRefused: 'Cannot update to {version}',
      updateRemoveFailed: 'Could not remove {version}',
      updateRestored: 'Update failed; restored {version}',
      updateRestoredDetail: '{to} failed to install; {from} was installed again.',
      updateKept: 'Could not update to {version}',
      updateKeptDetail: '{from} was not removed and stays in use. {reason}',
      updateBroken: 'Update failed; the plugin is not installed',
      updateBrokenDetail: '{to} failed to install, and installing {from} again failed too. Install {name} again from Add plugin.',
      updateLost: 'The update result is unknown',
      updateLostDetail: 'The connection to DSH was interrupted: {reason}. Refresh the plugin list to see the installed version.',
      pinNeededTitle: 'Pin the current commit first',
      pinNeededDetail: 'This rolling install must be pinned once before self-updates can be checked.',
      pinCurrentVersion: 'Installed commit',
      check: 'Check for updates',
      checking: 'Checking…',
      update: 'Update',
      updateTo: 'Update to {version}',
      updateAria: 'Update {name} to {version}',
      idle: 'Not checked',
      statusChecking: 'Checking for updates',
      statusUpToDate: 'Up to date',
      statusUpdateAvailable: 'Update to {version} available',
      statusBlocked: 'Update blocked',
      statusCheckError: 'Could not check for updates',
      statusStarting: 'Starting update…',
      statusStartError: 'Could not start update',
      statusJobRunning: 'Updating…',
      statusJobApproval: '{count} build script(s) need approval',
      statusJobSuccess: 'Updated to v{version}',
      statusJobRestart: 'Installed v{version}; restart to apply',
      statusJobFailedRestore: 'Update failed; restored v{version}',
      statusJobFailedPreserved: 'Update failed; v{version} was kept',
      statusJobFailed: 'Update failed',
      statusCritical: 'Update did not finish; old version not confirmed',
      statusJobUnknown: 'Update status unknown',
      statusSelfInProgress: 'Recovering self-update…',
      statusSelfSuccess: 'Self-update succeeded (v{version})',
      statusSelfRestart: 'Self-update v{version} installed; restart to apply',
      statusSelfRolledBack: 'Self-update rolled back to v{version}',
      statusSelfUnknown: 'Self-update outcome unknown',
      statusSelfUnreachable: 'Self-update status unavailable',
      selfUnpinned: 'Self-update needs a pinned install. Reinstall this updater from a full commit.',
      inspectFailed: 'Could not load update controls.',
      retry: 'Retry',
      details: 'Details',
      detailsAria: 'View update details',
      close: 'Close',
      dismissStatus: 'Dismiss status',
      dismissStatusHint: 'Hide this notice; it does not cancel the operation',
      dismissBusyHint: 'Available after this operation finishes',
      dismissStatusAria: 'Dismiss update status: {status}',

      detailsBlockedTitle: 'Cannot update {name}',
      detailsErrorTitle: 'Update check failed',
      detailsStartTitle: 'Could not start the update',
      detailsJobTitle: 'Update details',
      codeLabel: 'Code: {code}',
      rawDetailLabel: 'Diagnostic',
      requirementsLabel: 'Compatibility requirements',
      targetLabel: 'Target',
      targetValue: 'v{version} · {commit}',

      blockedPrerelease: 'The newer version is a prerelease, so the updater will not install it automatically.',
      blockedIncompatible: 'The newer version is incompatible with this DSH version.',
      blockedNotBundle: 'The newer package.json does not declare a DSH bundle.',
      blockedNameMismatch: 'The remote package name does not match the installed package.',
      blockedVersionInvalid: 'The remote version is not valid semver.',
      blockedInvalidManifest: 'The remote package.json could not be read as a valid manifest.',
      blockedOldCommitUnavailable: 'The installed rolling commit cannot be recovered from the lockfile, so there is no safe rollback point.',
      blockedUnsupported: 'This package source is not supported by the updater.',
      blockedUnknown: 'The update is blocked for an unrecognized reason.',

      errNetwork: 'Could not reach the update service. Check your connection and try again.',
      errGithubUnreachable: 'GitHub or the remote package manifest could not be reached.',
      errManifestTooLarge: 'The remote package.json exceeds the size limit.',
      errManifestInvalid: 'The remote package.json is not a valid manifest.',
      errManagerUnavailable: 'The DSH plugin manager is currently unavailable.',
      errSelfStorage: 'The recovery record could not be saved in this browser, so the self-update was not started.',
      errGeneric: 'The update operation could not be completed.',
      errUnknown: 'An unknown error occurred.',

      confirmTitle: 'Update {name}',
      confirmIntro: 'A newer version will be installed from GitHub. Review these details before continuing:',
      packageLabel: 'Package',
      versionLabel: 'Version',
      targetCommitLabel: 'Target commit',
      stateLabel: 'Activation',
      keepEnabled: 'Keep enabled',
      keepDisabled: 'Keep disabled',
      modeLabel: 'Update method',
      modeAtomic: 'Pinned replacement',
      modeMigrate: 'First migration',
      modeSelf: 'Self-update',
      atomicWarning: 'The current pinned version is replaced by the target commit. If installation or verification fails, DSH restores the installed version.',
      migrateWarning: 'This first migration moves a rolling GitHub install to a pinned commit. The current plugin is removed before the target is installed, and the updater attempts to restore the old version on failure. The plugin will be briefly unavailable.',
      selfWarning: 'The updater will update itself, so this page or its connection may drop briefly. Progress is saved in this browser and recovered after the plugin reloads. Do not close the page or restart DSH while it runs.',
      restartNotice: 'Some updates require restarting DSH before they take effect.',
      cancel: 'Cancel',
      confirmUpdate: 'Update now',
      startingUpdate: 'Starting update…',

      jobTitle: 'Updating {name}',
      jobTarget: 'Target: v{version} ({commit})',
      phasePreparing: 'Preparing the update…',
      phaseRemoving: 'Removing the installed version…',
      phaseInstalling: 'Installing v{version}…',
      phaseRestoring: 'Restoring v{version}…',
      phaseVerifying: 'Verifying the installation…',
      phaseWaitingApproval: 'Waiting for build-script approval',
      phaseDone: 'Update finished',
      runningWarning: 'The update is running in the background. Do not close this page or restart DSH. This dialog cannot be closed or cancelled while it runs.',
      jobReconnectWarning: 'Lost connection to the update service. Retrying…',
      jobLostTitle: 'Update progress unavailable',
      jobLostBody: 'The Host can no longer find this update job. It may still be running in the background; check for updates again and verify the plugin status.',

      approvalTitle: 'Build-script approval required',
      approvalIntro: 'Installing the target was blocked by these build scripts. Review the exact names before deciding:',
      approvalListLabel: 'Scripts awaiting approval',
      approvalNone: 'No pending scripts were reported. Reopen the dialog later to refresh the job state.',
      approvalWarning: 'If approved, these scripts stay allowed for future installations, not only this one. Approve only scripts you trust.',
      approvalNoApprove: 'Decide later',
      approvalApprove: 'Allow these scripts and retry',
      approving: 'Approving…',
      approvalError: 'Could not submit build-script approval: {message}',
      approvalRollbackNote: 'Installing the target failed and v{version} was restored. Approval retries the target from this pinned version.',

      successTitle: 'Update succeeded',
      successBody: 'Installed {name} v{version}.',
      successRestart: 'The update is installed and will take effect after DSH restarts.',
      successActive: 'The new version is installed and active.',
      successMigrated: 'Migration is complete. Future updates use the pinned version.',
      done: 'Done',

      failedTitle: 'Update failed',
      failedCriticalTitle: 'Critical: previous version not confirmed',
      failedBody: 'Could not install target v{version}.',
      failedNoRollback: 'No rollback was confirmed. Review the error before trying again.',
      failedPreserved: 'The update stopped before the installed copy was replaced. v{version} is still installed; no rollback was needed.',
      failedRestored: 'The plugin was restored to v{version}.',
      failedRollbackAttempt: 'The update did not finish, and the previous version could not be confirmed as restored.',
      failedCritical: 'The plugin may be missing, or its installed state may be uncertain. Check the Plugins page before using it.',
      failedCriticalMore: 'Inspect the Plugins page and DSH logs first; do not repeat the update.',
      errorLabel: 'Error',
      rollbackLabel: 'Rollback',
      rollbackRestored: 'Restored to v{version}.',
      rollbackFailed: 'Rollback failed.',
      installedVersionLabel: 'Installed version',
      retryHint: 'After closing, check for updates again before retrying.',

      selfPendingTitle: 'Recovering self-update',
      selfPendingBody: 'Confirming the self-update of {name} from v{from} to v{to}. Do not repeat the update or stop DSH.',
      selfPendingObserved: 'Currently observed version: v{version}',
      selfPendingError: 'The self-update status is temporarily unavailable. Retrying automatically.',
      selfPendingExhausted: 'The self-update status is still unavailable after repeated attempts. Keep the pending record and retry status later.',
      selfHide: 'Hide',
      selfRetryStatus: 'Retry status',
      selfSuccessTitle: 'Self-update succeeded',
      selfSuccessBody: 'Installed {name} v{version}.',
      selfSuccessRestart: 'The new version is installed and requires a DSH restart to take effect.',
      selfSuccessActive: 'The new version is installed and running.',
      selfRollbackTitle: 'Self-update rolled back',
      selfRollbackBody: 'The update was not applied and v{version} was restored. Close this notice and check again.',
      selfUnknownTitle: 'Self-update outcome unknown',
      selfUnknownBody: 'The new version state could not be determined. Reload the page and verify the installed version.',
      pinAction: 'Pin current commit',
      pinHint: 'This install follows the rolling default branch. Pin v{version} to its installed commit once to enable safe self-updates.',
      pinConfirmTitle: 'Pin current commit?',
      pinConfirmIntro: 'The updater will be reinstalled at the same version, fixed to the commit that is already installed.',
      pinCurrentCommitLabel: 'Installed commit',
      pinWarning: 'DSH will replace the updater in place and briefly reload it. No version change is intended. After success this button is no longer needed; future self-updates keep the pinned source. Do not close the page or restart DSH while it runs.',
      pinConfirmAction: 'Pin this commit',
      pinStarting: 'Pinning current commit…',
      pinPendingTitle: 'Pinning current commit',
      pinPendingBody: 'Reinstalling {name} v{version} from pinned commit {commit}. This page will recover and verify the result after the updater reloads. Do not repeat the action or stop DSH.',
      pinPendingError: 'The pin status is temporarily unavailable. Retrying automatically.',
      pinPendingExhausted: 'The pin status is still unavailable after repeated attempts. Keep this page open and retry status, or reload the Plugins page later.',
      pinSuccessTitle: 'Current commit pinned',
      pinSuccessBody: '{name} v{version} is now pinned to commit {commit}.',
      pinSuccessRestart: 'The pinned source is saved and requires a DSH restart to take effect.',
      pinSuccessActive: 'The pinned source is active. This button will not appear again; normal self-updates are now available.',
      pinRollbackTitle: 'Pin did not complete',
      pinRollbackBody: 'The pinned replacement was not applied, so the previous rolling v{version} install was kept. Close this notice and try the pin again.',
      pinUnknownTitle: 'Pin outcome unknown',
      pinUnknownBody: 'The pinned state could not be confirmed. Reload the page and check the updater source before trying again.',
      statusPinInProgress: 'Pinning current commit…',
      statusPinSuccess: 'Pinned to commit {commit}',
      statusPinRestart: 'Pinned to commit {commit}; restart to apply',
      statusPinFailedPreserved: 'Pin did not finish; rolling install kept',
      statusPinUnknown: 'Pin outcome unknown',
      statusPinUnreachable: 'Pin status unavailable',
      errPinBusy: 'Another pin operation is already in progress. Wait for it to finish.',
      errInvalidState: 'The updater state changed. Reload the Plugins page and try again.',
      errOldCommitUnavailable: 'The installed commit could not be verified from pnpm-lock.yaml, so the pin was not started.',
      jobStatusLabel: 'Current status',
    };

    const ZH = {
      versionsTitle: '版本信息',
      versionsRecheck: '重新检查',
      versionsCheckedAt: '上次检查于 {time}',
      versionsTargetCommit: '目标提交 {commit}',
      updateTitle: '更新 {name}',
      updateSource: '安装来源',
      updateDescription: '将从 {from} 更新到 {to}，期间插件可能短暂停止。安装失败时会保留或重新安装 {from}。',
      updateRunning: '正在更新',
      updateFinish: '完成',
      stepChecking: '检查 {version}',
      stepRemoving: '停止并移除 {version}',
      stepInstalling: '从 {source} 安装 {version}',
      stepRestoring: '重新安装 {version}',
      updateDone: '已更新到 {version}',
      updateDoneDetail: '新版本已经开始运行。',
      updateRestart: '已安装 {version}，重启后生效',
      updateRefused: '无法更新到 {version}',
      updateRemoveFailed: '无法移除 {version}',
      updateRestored: '更新失败，已恢复到 {version}',
      updateRestoredDetail: '{to} 安装失败，插件已重新安装 {from}。',
      updateKept: '无法更新到 {version}',
      updateKeptDetail: '{from} 未被移除，仍在使用。{reason}',
      updateBroken: '更新失败，插件未安装',
      updateBrokenDetail: '{to} 安装失败，重新安装 {from} 也未成功。请从“添加插件”重新安装 {name}。',
      updateLost: '无法确认更新结果',
      updateLostDetail: '与 DSH 的连接中断：{reason}。刷新插件列表可查看当前版本。',
      pinNeededTitle: '需要先固定当前提交',
      pinNeededDetail: '当前是滚动安装，固定一次后才能安全检查和执行自更新。',
      pinCurrentVersion: '已安装提交',
      check: '检查更新',
      checking: '检查中…',
      update: '更新',
      updateTo: '升级到 {version}',
      updateAria: '将 {name} 升级到 {version}',
      idle: '尚未检查',
      statusChecking: '正在检查更新',
      statusUpToDate: '已是最新版本',
      statusUpdateAvailable: '可更新到 {version}',
      statusBlocked: '暂不能更新',
      statusCheckError: '无法检查更新',
      statusStarting: '正在开始更新…',
      statusStartError: '无法开始更新',
      statusJobRunning: '正在更新…',
      statusJobApproval: '等待批准 {count} 项构建脚本',
      statusJobSuccess: '已更新到 v{version}',
      statusJobRestart: '已安装 v{version}，重启后生效',
      statusJobFailedRestore: '更新失败，已恢复到 v{version}',
      statusJobFailedPreserved: '更新失败，v{version} 保持不变',
      statusJobFailed: '更新失败',
      statusCritical: '更新未完成，未确认旧版本状态',
      statusJobUnknown: '无法确认更新状态',
      statusSelfInProgress: '正在恢复自更新状态…',
      statusSelfSuccess: '自更新成功（v{version}）',
      statusSelfRestart: '自更新已安装 v{version}，重启后生效',
      statusSelfRolledBack: '自更新已回滚到 v{version}',
      statusSelfUnknown: '无法确认自更新结果',
      statusSelfUnreachable: '暂时无法读取自更新状态',
      selfUnpinned: '自更新需要固定到完整提交的安装。请从此仓库的固定提交重新安装更新器。',
      inspectFailed: '无法读取更新状态。',
      retry: '重试',
      details: '详情',
      detailsAria: '查看更新详情',
      close: '关闭',
      dismissStatus: '关闭提示',
      dismissStatusHint: '隐藏此提示，不会取消操作',
      dismissBusyHint: '操作完成后可关闭',
      dismissStatusAria: '关闭提示：{status}',

      detailsBlockedTitle: '无法更新 {name}',
      detailsErrorTitle: '检查更新失败',
      detailsStartTitle: '无法开始更新',
      detailsJobTitle: '更新详情',
      codeLabel: '代码：{code}',
      rawDetailLabel: '诊断信息',
      requirementsLabel: '兼容性要求',
      targetLabel: '目标版本',
      targetValue: 'v{version} · {commit}',

      blockedPrerelease: '新版本是预发布版本，更新器不会自动安装。',
      blockedIncompatible: '新版本与当前 DSH 版本不兼容。',
      blockedNotBundle: '新版本的 package.json 没有声明 DSH 插件包（dsh.bundle）。',
      blockedNameMismatch: '远端 package.json 的包名与已安装插件不一致。',
      blockedVersionInvalid: '远端版本号不是有效的 semver。',
      blockedInvalidManifest: '无法把远端 package.json 解析为有效清单。',
      blockedOldCommitUnavailable: '无法从锁文件确认当前滚动版本对应的提交，因此没有安全的回滚点。',
      blockedUnsupported: '更新器不支持此插件来源。',
      blockedUnknown: '更新因未识别的原因被阻止。',

      errNetwork: '无法连接更新服务，请检查网络后重试。',
      errGithubUnreachable: '无法访问 GitHub 或读取远端插件清单。',
      errManifestTooLarge: '远端 package.json 超出大小限制。',
      errManifestInvalid: '远端 package.json 不是有效的包清单。',
      errManagerUnavailable: 'DSH 插件管理器当前不可用。',
      errSelfStorage: '无法在此浏览器保存恢复记录，因此未开始自更新。',
      errGeneric: '无法完成更新操作。',
      errUnknown: '发生未知错误。',

      confirmTitle: '更新 {name}',
      confirmIntro: '将从 GitHub 安装新版本。继续前请确认以下信息：',
      packageLabel: '插件',
      versionLabel: '版本',
      targetCommitLabel: '目标提交',
      stateLabel: '启用状态',
      keepEnabled: '保持启用',
      keepDisabled: '保持停用',
      modeLabel: '更新方式',
      modeAtomic: '固定版本替换',
      modeMigrate: '首次迁移',
      modeSelf: '自更新',
      atomicWarning: '更新器会把当前固定版本替换为目标提交；如果安装或验证失败，DSH 会恢复已安装版本。',
      migrateWarning: '这是把滚动 GitHub 安装迁移到固定提交的首次更新。更新器会先移除当前插件，再安装目标版本；若安装失败，会尝试恢复原版本，期间插件会短暂不可用。',
      selfWarning: '更新器将更新自身，页面或连接可能短暂中断。进度会保存在此浏览器中，并在插件重新加载后恢复。运行期间请勿关闭页面或重启 DSH。',
      restartNotice: '部分更新需要重新启动 DSH 后才会生效。',
      cancel: '取消',
      confirmUpdate: '确认更新',
      startingUpdate: '正在开始更新…',

      jobTitle: '正在更新 {name}',
      jobTarget: '目标：v{version}（{commit}）',
      phasePreparing: '正在准备更新…',
      phaseRemoving: '正在移除已安装版本…',
      phaseInstalling: '正在安装 v{version}…',
      phaseRestoring: '正在恢复 v{version}…',
      phaseVerifying: '正在验证安装结果…',
      phaseWaitingApproval: '等待批准构建脚本',
      phaseDone: '更新已结束',
      runningWarning: '更新正在后台运行，请勿关闭页面或重启 DSH。运行期间无法关闭此对话框，也无法取消更新。',
      jobReconnectWarning: '与更新服务的连接中断，正在重试…',
      jobLostTitle: '无法读取更新进度',
      jobLostBody: 'Host 已找不到此更新任务。更新可能仍在后台进行，请稍后重新检查更新并核对插件状态。',

      approvalTitle: '需要批准构建脚本',
      approvalIntro: '安装目标版本时被以下构建脚本阻止。请先核对脚本名称，再决定是否允许：',
      approvalListLabel: '待批准的脚本',
      approvalNone: '没有返回待批准的脚本。请稍后重新打开对话框以刷新任务状态。',
      approvalWarning: '批准后，这些脚本会在之后的安装中持续获准运行，而不仅是这一次。只应批准你信任的脚本。',
      approvalNoApprove: '稍后决定',
      approvalApprove: '允许这些脚本并重试',
      approving: '正在批准…',
      approvalError: '无法提交构建脚本批准：{message}',
      approvalRollbackNote: '安装目标版本失败，已恢复到 v{version}。批准后，更新器会从这个固定版本重试安装目标版本。',

      successTitle: '更新成功',
      successBody: '已安装 {name} v{version}。',
      successRestart: '更新已安装，需要重新启动 DSH 后生效。',
      successActive: '新版本已安装并生效。',
      successMigrated: '首次迁移完成，后续更新会按固定版本进行。',
      done: '完成',

      failedTitle: '更新失败',
      failedCriticalTitle: '严重：未能确认旧版本已恢复',
      failedBody: '无法安装目标版本 v{version}。',
      failedNoRollback: '没有确认到回滚结果，请查看错误信息后再决定是否重试。',
      failedPreserved: '更新在替换已安装版本之前停止，v{version} 仍保持安装，无需回滚。',
      failedRestored: '插件已恢复到 v{version}。',
      failedRollbackAttempt: '更新未完成，且未能确认旧版本已恢复。',
      failedCritical: '插件可能缺失，或安装状态无法确认。使用前请检查“插件”页。',
      failedCriticalMore: '请先检查“插件”页和 DSH 日志，不要重复更新。',
      errorLabel: '错误',
      rollbackLabel: '回滚',
      rollbackRestored: '已恢复到 v{version}。',
      rollbackFailed: '回滚失败。',
      installedVersionLabel: '当前已安装版本',
      retryHint: '关闭后请重新检查更新，再决定是否重试。',

      selfPendingTitle: '正在恢复自更新',
      selfPendingBody: '正在确认 {name} 从 v{from} 更新到 v{to} 的结果。请勿重复操作或停止 DSH。',
      selfPendingObserved: '当前观察到的版本：v{version}',
      selfPendingError: '暂时无法读取自更新状态，将自动重试。',
      selfPendingExhausted: '多次尝试后仍无法读取自更新状态。待处理记录会保留，请稍后重试状态查询。',
      selfHide: '隐藏',
      selfRetryStatus: '重试状态查询',
      selfSuccessTitle: '自更新成功',
      selfSuccessBody: '已安装 {name} v{version}。',
      selfSuccessRestart: '新版本已安装，需要重新启动 DSH 后生效。',
      selfSuccessActive: '新版本已安装并正在运行。',
      selfRollbackTitle: '自更新已回滚',
      selfRollbackBody: '更新未应用，已恢复到 v{version}。关闭此提示后可以重新检查更新。',
      selfUnknownTitle: '无法确认自更新结果',
      selfUnknownBody: '未能确定新版本状态。请重新加载页面并核对已安装版本。',
      pinAction: '固定当前提交',
      pinHint: '当前安装跟随默认分支。将 v{version} 固定到当前提交一次，之后即可安全自更新。',
      pinConfirmTitle: '固定当前提交？',
      pinConfirmIntro: '更新器会保持同一版本重新安装，并固定到当前已经安装的提交。',
      pinCurrentCommitLabel: '已安装提交',
      pinWarning: 'DSH 会原地替换更新器并短暂重载。不会改变版本号。成功后不再需要此按钮，后续自更新会继续保留固定来源。操作期间请勿关闭页面或重启 DSH。',
      pinConfirmAction: '固定到这个提交',
      pinStarting: '正在固定当前提交…',
      pinPendingTitle: '正在固定当前提交',
      pinPendingBody: '正在将 {name} v{version} 重新安装为固定提交 {commit}。更新器重载后，页面会自动恢复并核对结果。请勿重复操作或停止 DSH。',
      pinPendingError: '暂时无法确认固定状态，正在自动重试。',
      pinPendingExhausted: '多次尝试后仍无法确认固定状态。请保留此页面并稍后重试状态，或稍后重新加载插件页。',
      pinSuccessTitle: '当前提交已固定',
      pinSuccessBody: '{name} v{version} 已固定到提交 {commit}。',
      pinSuccessRestart: '固定来源已经保存，需要重新启动 DSH 后生效。',
      pinSuccessActive: '固定来源已经生效。此按钮不会再次出现，之后可以使用正常的自更新。',
      pinRollbackTitle: '固定未完成',
      pinRollbackBody: '固定重装没有应用，原来的未固定 v{version} 安装仍保留。关闭此提示后可以再次尝试固定。',
      pinUnknownTitle: '无法确认固定结果',
      pinUnknownBody: '未能确认是否已固定。请重新加载页面并核对更新器来源后再试。',
      statusPinInProgress: '正在固定当前提交…',
      statusPinSuccess: '已固定到提交 {commit}',
      statusPinRestart: '已固定到提交 {commit}，重启后生效',
      statusPinFailedPreserved: '固定未完成，原未固定安装仍保留',
      statusPinUnknown: '无法确认固定结果',
      statusPinUnreachable: '无法查询固定状态',
      errPinBusy: '另一个固定操作正在进行，请等待它完成。',
      errInvalidState: '更新器状态已变化，请刷新插件页后重试。',
      errOldCommitUnavailable: '无法从 pnpm-lock.yaml 确认当前已安装提交，因此未开始固定。',
      jobStatusLabel: '当前状态',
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
      'self-storage': 'errSelfStorage',
      'pin-busy': 'errPinBusy',
      'invalid-state': 'errInvalidState',
      'old-commit-unavailable': 'errOldCommitUnavailable',
    };

    const MODE_KEYS = { atomic: 'modeAtomic', migrate: 'modeMigrate', self: 'modeSelf' };
    const PHASE_KEYS = {
      preparing: 'phasePreparing',
      removing: 'phaseRemoving',
      installing: 'phaseInstalling',
      restoring: 'phaseRestoring',
      verifying: 'phaseVerifying',
      'waiting-approval': 'phaseWaitingApproval',
      done: 'phaseDone',
    };

    function messageOf(error) {
      if (error && typeof error.message === 'string' && error.message !== '') return error.message;
      return String(error === undefined ? '' : error);
    }

    function interpolate(text, vars) {
      if (!vars) return text;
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

    function normalizeError(input) {
      const value = input && typeof input === 'object' ? input : {};
      const code = typeof value.code === 'string' && value.code !== '' ? value.code : 'unknown';
      const message = typeof value.message === 'string'
        ? value.message
        : (typeof value.detail === 'string' ? value.detail : '');
      return { code: code, message: message };
    }

    function normalizeCheckResult(input) {
      if (!input || typeof input !== 'object') {
        return { status: 'error', code: 'unknown', detail: '' };
      }
      const status = input.status;
      if (status === 'unsupported') {
        return {
          status: 'unsupported',
          code: typeof input.code === 'string' ? input.code : 'unsupported',
          detail: typeof input.detail === 'string' ? input.detail : '',
        };
      }
      if (status === 'up-to-date' || status === 'blocked') return input;
      if (status === 'update-available') {
        const target = input.target;
        if (!target || typeof target !== 'object'
          || typeof target.version !== 'string' || typeof target.commit !== 'string'
          || typeof target.spec !== 'string'
          || (input.mode !== 'atomic' && input.mode !== 'migrate' && input.mode !== 'self')) {
          return { status: 'error', code: 'unknown', detail: 'Malformed update-available response' };
        }
        return input;
      }
      if (status === 'error') {
        return {
          status: 'error',
          code: typeof input.code === 'string' ? input.code : 'unknown',
          detail: typeof input.detail === 'string'
            ? input.detail
            : (typeof input.message === 'string' ? input.message : ''),
        };
      }
      const detail = typeof input.detail === 'string'
        ? input.detail
        : (typeof input.message === 'string' ? input.message : '');
      return { status: 'error', code: 'unknown', detail: detail };
    }

    function normalizeSelfStatus(input) {
      if (!input || typeof input !== 'object') return null;
      const status = input.status;
      if (status === 'in-progress') {
        return {
          status: status,
          installedVersion: typeof input.installedVersion === 'string' ? input.installedVersion : undefined,
        };
      }
      if (status === 'succeeded') {
        if (typeof input.installedVersion !== 'string' || input.installedVersion === '') return null;
        return {
          status: status,
          installedVersion: input.installedVersion,
          requiresRestart: input.requiresRestart === true,
        };
      }
      if (status === 'rolled-back') {
        if (typeof input.installedVersion !== 'string' || input.installedVersion === '') return null;
        return { status: status, installedVersion: input.installedVersion };
      }
      if (status === 'unknown') {
        return {
          status: status,
          installedVersion: typeof input.installedVersion === 'string' ? input.installedVersion : undefined,
        };
      }
      return null;
    }

    function isSelfTerminal(status) {
      return status === 'succeeded' || status === 'rolled-back' || status === 'unknown';
    }

    /**
     * POST one updater endpoint and unwrap the Host's response envelope.
     * Transport failures stay distinct from explicit Host refusals so a lost
     * self-update response does not discard its recovery record.
     */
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
      try {
        raw = await response.text();
      } catch (error) {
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
      const note = raw.trim().slice(0, 300);
      return {
        ok: false,
        error: {
          code: 'unknown',
          message: note !== '' ? note : 'HTTP ' + String(response.status || 0),
        },
        status: response.status,
      };
    }

    function buildExpected(check) {
      if (!check || check.status !== 'update-available' || !check.bundle || !check.target) return null;
      const modes = ['atomic', 'migrate', 'self'];
      if (modes.indexOf(check.mode) === -1) return null;
      if (typeof check.bundle.version !== 'string' || check.bundle.version === '') return null;
      if (typeof check.target.version !== 'string' || check.target.version === '') return null;
      if (typeof check.target.commit !== 'string' || check.target.commit === '') return null;
      if (typeof check.target.spec !== 'string' || check.target.spec === '') return null;
      return {
        fromVersion: check.bundle.version,
        targetVersion: check.target.version,
        commit: check.target.commit,
        spec: check.target.spec,
        mode: check.mode,
      };
    }

    function uniqueBuilds(builds) {
      if (!Array.isArray(builds)) return [];
      const seen = new Set();
      const result = [];
      for (const name of builds) {
        if (typeof name !== 'string' || name === '' || seen.has(name)) continue;
        seen.add(name);
        result.push(name);
      }
      return result.sort();
    }

    function shortCommit(commit, length) {
      const text = typeof commit === 'string' ? commit : '';
      const n = typeof length === 'number' && length > 0 ? length : 7;
      return text.slice(0, n);
    }

    function makeAttemptId() {
      try {
        const cryptoImpl = globalThis.crypto;
        if (cryptoImpl && typeof cryptoImpl.randomUUID === 'function') return cryptoImpl.randomUUID();
      } catch (_error) { /* fall through */ }
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (token) {
        const random = Math.floor(Math.random() * 16);
        const value = token === 'x' ? random : ((random & 3) | 8);
        return value.toString(16);
      });
    }

    function storageOrNull(storage) {
      if (storage !== undefined) return storage;
      try { return globalThis.localStorage || null; } catch (_error) { return null; }
    }

    function loadSelfPending(name, storage) {
      if (name !== SELF_NAME) return null;
      const store = storageOrNull(storage);
      if (!store) return null;
      let raw;
      try { raw = store.getItem(SELF_PENDING_KEY); } catch (_error) { return null; }
      if (raw === null || raw === undefined || raw === '') return null;
      let record;
      try { record = JSON.parse(raw); } catch (_error) { record = null; }
      const valid = record && typeof record === 'object'
        && record.name === SELF_NAME
        && typeof record.requestId === 'string' && record.requestId !== ''
        && typeof record.fromVersion === 'string' && record.fromVersion !== ''
        && typeof record.toVersion === 'string' && record.toVersion !== ''
        && typeof record.targetCommit === 'string' && record.targetCommit !== ''
        && typeof record.startedAt === 'number' && Number.isFinite(record.startedAt) && record.startedAt > 0;
      if (!valid) {
        try { store.removeItem(SELF_PENDING_KEY); } catch (_error) { /* ignore */ }
        return null;
      }
      return {
        name: SELF_NAME,
        requestId: record.requestId,
        intent: record.intent === 'pin' ? 'pin' : 'update',
        fromVersion: record.fromVersion,
        toVersion: record.toVersion,
        targetCommit: record.targetCommit,
        startedAt: record.startedAt,
      };
    }

    function saveSelfPending(record, storage) {
      const store = storageOrNull(storage);
      if (!store || !record) return false;
      try {
        store.setItem(SELF_PENDING_KEY, JSON.stringify({
          name: SELF_NAME,
          requestId: record.requestId,
          intent: record.intent === 'pin' ? 'pin' : 'update',
          fromVersion: record.fromVersion,
          toVersion: record.toVersion,
          targetCommit: record.targetCommit,
          startedAt: record.startedAt,
        }));
        return true;
      } catch (_error) {
        return false;
      }
    }

    function clearSelfPendingIf(requestId, storage) {
      if (typeof requestId !== 'string' || requestId === '') return false;
      const store = storageOrNull(storage);
      if (!store) return false;
      try {
        const raw = store.getItem(SELF_PENDING_KEY);
        if (raw === null || raw === undefined || raw === '') return false;
        const record = JSON.parse(raw);
        if (!record || record.name !== SELF_NAME || record.requestId !== requestId) return false;
        store.removeItem(SELF_PENDING_KEY);
        return true;
      } catch (_error) {
        return false;
      }
    }

    const AUTO_CHECK_TTL_MS = 5 * 60 * 1000;

    /** Short-lived cache of successful automatic check answers, keyed by the installed bundle identity. */
    function createAutoCheckCache(ttlMs) {
      const entries = new Map();
      const lifetime = typeof ttlMs === 'number' && Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : AUTO_CHECK_TTL_MS;
      const timeOf = function (now) {
        return typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
      };
      const validKey = function (key) { return typeof key === 'string' && key !== ''; };
      return {
        read: function (key, now) {
          if (!validKey(key)) return null;
          const entry = entries.get(key);
          if (!entry) return null;
          if (timeOf(now) - entry.savedAt > lifetime) {
            entries.delete(key);
            return null;
          }
          return entry.value;
        },
        write: function (key, value, now) {
          if (!validKey(key) || value === undefined) return false;
          entries.set(key, { savedAt: timeOf(now), value: value });
          return true;
        },
        remove: function (key) {
          if (validKey(key)) entries.delete(key);
        },
        clear: function () { entries.clear(); },
        size: function () { return entries.size; },
      };
    }

    /** A supported target is an enabled GitHub bundle; disabled bundles are inert. */
    function isSupportedBundleInfo(info) {
      return !!info && info.supported === true
        && !!info.bundle && typeof info.bundle === 'object'
        && info.bundle.enabled !== false;
    }

    /**
     * Detail pages receive the package facts only. Official and non-profile
     * entries are ignored here so DSH never mounts a bridge for them; npm
     * registry entries still need the Host's local source inspection.
     */
    function isUpdaterDetailSubject(subject) {
      if (!subject || subject.kind !== 'bundle' || !subject.pkg || typeof subject.pkg !== 'object') return false;
      const pkg = subject.pkg;
      return typeof pkg.name === 'string' && pkg.name !== ''
        && pkg.installed === true
        && pkg.availability === 'profile'
        && pkg.official !== true
        && pkg.enabled === true;
    }

    function checkCacheKey(info) {
      if (!isSupportedBundleInfo(info)) return '';
      const bundle = info.bundle;
      if (typeof bundle.name !== 'string' || bundle.name === '') return '';
      return [
        bundle.name,
        typeof bundle.version === 'string' ? bundle.version : '',
        typeof bundle.mode === 'string' ? bundle.mode : '',
        typeof bundle.source === 'string' ? bundle.source : '',
      ].join('|');
    }

    const AUTO_CHECK_CACHE = createAutoCheckCache(AUTO_CHECK_TTL_MS);
    const managerChangeListeners = new Set();

    function subscribeManagerChanges(listener) {
      managerChangeListeners.add(listener);
      return function () { managerChangeListeners.delete(listener); };
    }

    function notifyManagerChanges() {
      AUTO_CHECK_CACHE.clear();
      for (const listener of Array.from(managerChangeListeners)) {
        try { listener(); } catch (_error) { /* one detail page must not break others */ }
      }
    }

    function selfPendingFromExpected(expected, requestId, startedAt) {
      if (!expected || expected.mode !== 'self') return null;
      return {
        name: SELF_NAME,
        requestId: requestId,
        intent: 'update',
        fromVersion: expected.fromVersion,
        toVersion: expected.targetVersion,
        targetCommit: expected.commit,
        startedAt: startedAt,
      };
    }

    function selfPinPending(pin, requestId, startedAt) {
      if (!pin || typeof pin !== 'object'
        || typeof pin.commit !== 'string' || !/^[0-9a-f]{40}$/i.test(pin.commit)
        || typeof pin.version !== 'string' || pin.version === ''
        || typeof requestId !== 'string' || requestId === ''
        || typeof startedAt !== 'number' || !Number.isFinite(startedAt) || startedAt <= 0) return null;
      return {
        name: SELF_NAME,
        requestId: requestId,
        intent: 'pin',
        fromVersion: pin.version,
        toVersion: pin.version,
        targetCommit: pin.commit.toLowerCase(),
        startedAt: startedAt,
      };
    }

    function makeInitialState() {
      return {
        activeName: null,
        detailTarget: null,
        sectionName: null,
        sectionTarget: null,
        checkEpoch: 0,
        inspect: { phase: 'loading' },
        check: null,
        job: null,
        jobMissing: false,
        jobNetError: null,
        dialog: null,
        starting: false,
        startError: null,
        pinError: null,
        statusDismissedKey: null,
        approving: false,
        approvalError: null,
        selfPending: null,
        selfRecord: null,
        selfStatus: null,
        selfNetError: null,
        selfExhausted: false,
      };
    }

    function initUpdaterState(arg) {
      const name = arg && typeof arg.name === 'string' ? arg.name : '';
      const state = makeInitialState();
      const pending = loadSelfPending(name, arg && arg.storage);
      if (pending) {
        state.selfPending = pending;
        state.selfRecord = pending;
      }
      return state;
    }

    function isJobActive(job) {
      return !!job && (job.state === 'running' || job.state === 'awaiting-builds');
    }

    function hasActiveJob(state) {
      return isJobActive(state.job) && !state.jobMissing;
    }

    function canCloseDialog(state) {
      if (!state.dialog) return true;
      if (state.dialog.kind === 'confirm') return !state.starting;
      if (state.dialog.kind === 'pin') return !state.starting;
      if (state.dialog.kind === 'job') {
        if (state.approving) return false;
        if (state.jobMissing) return true;
        return !state.job || state.job.state !== 'running';
      }
      return true;
    }

    function hideUnsupported(state, check) {
      if (!check || check.status !== 'unsupported') return state;
      const info = state.inspect && state.inspect.value;
      if (!info) return state;
      return {
        ...state,
        inspect: { ...state.inspect, value: { ...info, supported: false } },
        check: null,
        startError: null,
      };
    }

    function alignPendingWithJob(pending, job) {
      if (!pending || !job || job.name !== SELF_NAME || typeof job.requestId !== 'string' || job.requestId === '') {
        return pending;
      }
      // A pin request runs as an install, not as an update job; an unrelated
      // historical job must never take over its requestId.
      if (pending.intent === 'pin') return pending;
      const next = { ...pending, requestId: job.requestId }
      if (typeof job.fromVersion === 'string' && job.fromVersion !== '') next.fromVersion = job.fromVersion
      if (typeof job.toVersion === 'string' && job.toVersion !== '') next.toVersion = job.toVersion
      if (typeof job.targetCommit === 'string' && /^[0-9a-f]{40}$/i.test(job.targetCommit)) {
        next.targetCommit = job.targetCommit.toLowerCase()
      }
      next.intent = 'update'
      return next.fromVersion === pending.fromVersion
        && next.toVersion === pending.toVersion
        && next.targetCommit === pending.targetCommit
        && next.requestId === pending.requestId
        && next.intent === pending.intent
        ? pending
        : next;
    }

    function pendingMatchesJob(pending, job) {
      return !!pending && !!job
        && pending.fromVersion === job.fromVersion
        && pending.toVersion === job.toVersion
        && pending.targetCommit === job.targetCommit;
    }

    function reducer(state, action) {
      switch (action.type) {
        case 'DETAIL_MOUNT': {
          const name = typeof action.name === 'string' && action.name !== '' ? action.name : null;
          const target = action.target || null;
          if (name === null || target === null) return state;
          let next = {
            ...state,
            activeName: name,
            detailTarget: target,
            inspect: { phase: 'loading' },
            check: null,
            startError: null,
            pinError: null,
          };
          if (next.dialog && (next.dialog.kind === 'details'
            || next.dialog.kind === 'confirm'
            || next.dialog.kind === 'pin')) {
            next = { ...next, dialog: null };
          }
          if (next.dialog === null) {
            if (next.job && (next.job.state === 'succeeded' || next.job.state === 'failed')) {
              next = { ...next, job: null, jobMissing: false, jobNetError: null, approving: false, approvalError: null };
            }
            if (!next.selfPending && next.selfStatus) {
              next = { ...next, selfStatus: null, selfRecord: null, selfNetError: null, selfExhausted: false };
            }
          }
          return next;
        }
        case 'DETAIL_UNMOUNT': {
          if (state.detailTarget !== action.target) return state;
          let next = {
            ...state,
            activeName: null,
            detailTarget: null,
            inspect: { phase: 'loading' },
            check: null,
            startError: null,
            pinError: null,
          };
          if (next.dialog && (next.dialog.kind === 'details'
            || next.dialog.kind === 'confirm'
            || next.dialog.kind === 'pin')) {
            next = { ...next, dialog: null };
          }
          return next;
        }
        case 'DETAIL_SECTION_MOUNT': {
          const name = typeof action.name === 'string' && action.name !== '' ? action.name : null;
          const target = action.target || null;
          if (name === null || target === null) return state;
          return { ...state, sectionName: name, sectionTarget: target };
        }
        case 'DETAIL_SECTION_UNMOUNT': {
          if (state.sectionTarget !== action.target) return state;
          return { ...state, sectionName: null, sectionTarget: null };
        }
        case 'INSPECT_LOADING':
          return { ...state, inspect: { phase: 'loading' } };
        case 'INSPECT_FAIL':
          return { ...state, inspect: { phase: 'failed', error: normalizeError(action.error) } };
        case 'INSPECT_OK': {
          const info = action.info && typeof action.info === 'object' ? action.info : { supported: false };
          let next = { ...state, inspect: { phase: 'ready', value: info } };
          const remoteJob = info.job;
          const currentTerminal = !!state.job
            && (state.job.state === 'succeeded' || state.job.state === 'failed');
          const sameJob = !!state.job && state.job.id === remoteJob?.id;
          const regressing = currentTerminal && isJobActive(remoteJob);
          const newerJob = !state.job || (Number(remoteJob?.startedAt) || 0) >= (Number(state.job.startedAt) || 0);
          const remoteActive = isJobActive(remoteJob);
          // A terminal historical job is inline detail, never a fresh alert:
          // do not resurrect one after the detail reopened or a new check ran.
          const attachRemoteJob = !!remoteJob && typeof remoteJob === 'object'
            && typeof remoteJob.id === 'string'
            && (remoteActive
              ? ((sameJob && !regressing) || (!state.job && newerJob)
                || (!sameJob && state.job && newerJob))
              : (sameJob && currentTerminal));
          if (attachRemoteJob) {
            next = {
              ...next,
              job: remoteJob,
              jobMissing: false,
              jobNetError: null,
              approving: false,
              approvalError: null,
            };
            if (isJobActive(remoteJob)) next = { ...next, dialog: { kind: 'job' } };
            if (next.selfPending && next.selfPending.intent !== 'pin'
              && (isJobActive(remoteJob) || pendingMatchesJob(next.selfPending, remoteJob))) {
              const aligned = alignPendingWithJob(next.selfPending, remoteJob);
              if (aligned !== next.selfPending) {
                next = { ...next, selfPending: aligned, selfRecord: aligned };
              }
            }
          }
          const disabledBundle = !!info.bundle && typeof info.bundle === 'object' && info.bundle.enabled === false;
          if ((info.supported === false && info.selfUnpinned !== true) || disabledBundle) {
            next = { ...next, check: null, startError: null };
          }
          if (disabledBundle && next.dialog
            && (next.dialog.kind === 'details' || next.dialog.kind === 'confirm' || next.dialog.kind === 'pin')) {
            next = { ...next, dialog: null };
          }
          return next;
        }
        case 'CHECK_START': {
          let next = {
            ...state,
            check: { status: 'checking' },
            checkEpoch: (Number(state.checkEpoch) || 0) + 1,
            startError: null,
            statusDismissedKey: null,
          };
          if (next.dialog === null && next.job && (next.job.state === 'succeeded' || next.job.state === 'failed')) {
            next = { ...next, job: null, jobMissing: false, jobNetError: null, approving: false, approvalError: null };
          }
          if (next.dialog === null && !next.selfPending && next.selfStatus) {
            next = { ...next, selfStatus: null, selfRecord: null, selfNetError: null, selfExhausted: false };
          }
          return next;
        }
        case 'CHECK_RESULT': {
          const result = normalizeCheckResult(action.result);
          if (result.status === 'unsupported') return hideUnsupported({ ...state, check: null }, result);
          let next = { ...state, check: result, startError: null };
          if (next.dialog === null && next.job && (next.job.state === 'succeeded' || next.job.state === 'failed')) {
            next = { ...next, job: null, jobMissing: false, jobNetError: null, approving: false, approvalError: null };
          }
          if (next.dialog === null && !next.selfPending && next.selfStatus) {
            next = { ...next, selfStatus: null, selfRecord: null, selfNetError: null, selfExhausted: false };
          }
          return next;
        }
        case 'DIALOG_OPEN_CONFIRM':
          if (!state.check || state.check.status !== 'update-available'
            || state.starting || hasActiveJob(state) || state.selfPending) return state;
          return { ...state, dialog: { kind: 'confirm' }, startError: null, statusDismissedKey: null };
        case 'DIALOG_OPEN_PIN': {
          const info = state.inspect && state.inspect.value;
          if (!info || info.selfUnpinned !== true || !info.pin) return state;
          if (state.dialog !== null || state.starting || hasActiveJob(state) || state.selfPending) return state;
          return { ...state, dialog: { kind: 'pin' }, pinError: null, statusDismissedKey: null };
        }
        case 'DISMISS_STATUS':
          if (!canDismissStatus(headerViewState(state))) return state;
          return { ...state, statusDismissedKey: statusIdentity(headerDescriptor(headerViewState(state))) };
        case 'DIALOG_OPEN_DETAILS':
          return { ...state, dialog: { kind: 'details' } };
        case 'DIALOG_OPEN_JOB':
          return state.job ? { ...state, dialog: { kind: 'job' }, approvalError: null } : state;
        case 'DIALOG_OPEN_SELF':
          return state.selfRecord || state.selfStatus ? { ...state, dialog: { kind: 'self' } } : state;
        case 'DIALOG_CLOSE':
          if (!canCloseDialog(state)) return state;
          return { ...state, dialog: null, approvalError: null, pinError: null };
        case 'SELF_PENDING_SET': {
          const pending = action.pending || null;
          if (!pending) return state;
          let next = {
            ...state,
            selfPending: pending,
            selfRecord: pending,
          };
          if (action.resetStatus === true) {
            next = { ...next, selfStatus: null, selfNetError: null, selfExhausted: false };
          }
          if (action.open === true && next.dialog === null) next = { ...next, dialog: { kind: 'self' } };
          return next;
        }
        case 'SELF_PENDING_ALIGNED': {
          const pending = action.pending || state.selfPending;
          if (!pending) return state;
          return { ...state, selfPending: pending, selfRecord: pending };
        }
        case 'PIN_START_BEGIN':
          if (state.starting) return state;
          return { ...state, starting: true, pinError: null, statusDismissedKey: null };
        case 'PIN_STARTED':
          return { ...state, starting: false, pinError: null, dialog: { kind: 'self' } };
        case 'PIN_START_FAIL':
          return {
            ...state,
            starting: false,
            pinError: normalizeError(action.error),
            dialog: { kind: 'pin' },
            selfPending: null,
            selfRecord: null,
            selfStatus: null,
            selfNetError: null,
            selfExhausted: false,
          };
        case 'START_BEGIN':
          return { ...state, starting: true, startError: null, statusDismissedKey: null };
        case 'START_UNCONFIRMED':
          if (state.selfPending) {
            return {
              ...state,
              starting: false,
              startError: null,
              dialog: { kind: 'self' },
            };
          }
          return {
            ...state,
            starting: false,
            startError: normalizeError(action.error),
            dialog: { kind: 'details' },
          };
        case 'START_FAIL': {
          let next = {
            ...state,
            starting: false,
            approving: false,
            approvalError: null,
            startError: normalizeError(action.error),
            dialog: { kind: 'details' },
          };
          if (action.clearPending === true) {
            next = { ...next, selfPending: null };
            if (!next.selfStatus) next = { ...next, selfRecord: null };
          }
          return next;
        }
        case 'START_STALE': {
          const result = normalizeCheckResult(action.check);
          let next = {
            ...state,
            starting: false,
            startError: null,
            selfPending: action.clearPending === true ? null : state.selfPending,
            dialog: null,
            check: result,
          };
          if (result.status === 'unsupported') next = hideUnsupported({ ...next, check: null }, result);
          return next;
        }
        case 'JOB_ACCEPTED': {
          const job = action.job;
          if (!job || typeof job !== 'object') return state;
          let next = {
            ...state,
            starting: false,
            approving: false,
            approvalError: null,
            startError: null,
            job: job,
            dialog: { kind: 'job' },
            jobMissing: false,
            jobNetError: null,
          };
          if (job.state === 'succeeded' || job.state === 'failed') next = { ...next, check: null };
          if (action.clearPending === true) {
            next = { ...next, selfPending: null };
            if (!next.selfStatus) next = { ...next, selfRecord: null };
          }
          if (next.selfPending) {
            const aligned = alignPendingWithJob(next.selfPending, job);
            if (aligned !== next.selfPending) next = { ...next, selfPending: aligned, selfRecord: aligned };
          }
          return next;
        }
        case 'JOB_POLL_OK': {
          const job = action.job;
          if (!job || typeof job !== 'object') return state;
          if (state.job && typeof state.job.id === 'string' && job.id !== state.job.id) return state;
          let next = {
            ...state,
            job: job,
            jobMissing: false,
            jobNetError: null,
          };
          if (job.state === 'succeeded' || job.state === 'failed') {
            next = { ...next, check: null, approving: false, approvalError: null };
            if (job.state === 'succeeded') next = { ...next, startError: null };
          } else if (job.state === 'running') {
            next = { ...next, approving: false, approvalError: null };
          }
          if (next.selfPending) {
            const aligned = alignPendingWithJob(next.selfPending, job);
            if (aligned !== next.selfPending) next = { ...next, selfPending: aligned, selfRecord: aligned };
          }
          return next;
        }
        case 'JOB_POLL_FAIL': {
          if (action.jobId && state.job && state.job.id !== action.jobId) return state;
          return { ...state, jobNetError: normalizeError(action.error) };
        }
        case 'JOB_MISSING': {
          if (action.jobId && state.job && state.job.id !== action.jobId) return state;
          return { ...state, jobMissing: true, jobNetError: null, approving: false, approvalError: null };
        }
        case 'APPROVAL_BEGIN':
          if (!state.job || state.job.state !== 'awaiting-builds' || state.approving) return state;
          return { ...state, approving: true, approvalError: null };
        case 'APPROVAL_ERR':
          return { ...state, approving: false, approvalError: normalizeError(action.error) };
        case 'APPROVAL_OK': {
          const job = action.job;
          if (!job || typeof job !== 'object') return state;
          let next = {
            ...state,
            approving: false,
            approvalError: null,
            job: job,
            jobMissing: false,
            jobNetError: null,
          };
          if (job.state === 'succeeded' || job.state === 'failed') next = { ...next, check: null };
          return next;
        }
        case 'SELF_STATUS': {
          const value = normalizeSelfStatus(action.value);
          if (!value) return state;
          const record = action.record || state.selfRecord;
          const terminal = isSelfTerminal(value.status);
          let next = {
            ...state,
            selfRecord: record || state.selfRecord,
            selfStatus: value,
            selfNetError: null,
            selfExhausted: false,
          };
          if (terminal) next = { ...next, selfPending: null };
          const selfOwnsJobDialog = terminal && next.dialog && next.dialog.kind === 'job'
            && next.job && next.job.name === SELF_NAME;
          if (action.open === true && (next.dialog === null
            || (next.dialog && next.dialog.kind === 'self') || selfOwnsJobDialog)) {
            next = { ...next, dialog: { kind: 'self' } };
          }
          if (terminal && next.check && next.check.status === 'checking') next = { ...next, check: null };
          return next;
        }
        case 'SELF_STATUS_ERROR':
          return {
            ...state,
            selfNetError: normalizeError(action.error),
            selfExhausted: action.exhausted === true,
          };
        case 'SELF_RETRY':
          return { ...state, selfNetError: null, selfExhausted: false };
        default:
          return state;
      }
    }

    function blockedMessageKey(code) {
      return Object.prototype.hasOwnProperty.call(BLOCKED_KEYS, code) ? BLOCKED_KEYS[code] : 'blockedUnknown';
    }

    function errorMessageKey(code) {
      if (Object.prototype.hasOwnProperty.call(ERROR_KEYS, code)) return ERROR_KEYS[code];
      return code === 'unknown' ? 'errUnknown' : 'errGeneric';
    }

    function blockedSummary(tr, check) {
      if (!check || check.status !== 'blocked') return '';
      let text = tr(blockedMessageKey(check.code));
      if (check.code === 'incompatible' && check.requirements && typeof check.requirements === 'object') {
        const requirements = Object.keys(check.requirements).map(function (key) {
          return key + ' ' + String(check.requirements[key]);
        }).join(', ');
        if (requirements !== '') text += ' ' + tr('requirementsLabel') + ': ' + requirements;
      } else if (typeof check.detail === 'string' && check.detail !== '') {
        text += ' — ' + check.detail;
      }
      return text;
    }

    function rawDetailOf(value) {
      if (!value || typeof value !== 'object') return '';
      if (typeof value.detail === 'string' && value.detail.trim() !== '') return value.detail;
      if (typeof value.message === 'string' && value.message.trim() !== '') return value.message;
      return '';
    }

    function diagnosticMessage(error, tr) {
      const code = error && error.code ? error.code : 'unknown';
      const raw = rawDetailOf(error);
      let main = tr(errorMessageKey(code));
      if (raw !== '') main += ' ' + raw;
      if (code && code !== 'unknown' && errorMessageKey(code) === 'errGeneric') {
        main += ' (' + tr('codeLabel', { code: code }) + ')';
      }
      return main;
    }

    function headerDescriptor(state) {
      const job = state.job;
      const pinIntent = (!!state.selfPending && state.selfPending.intent === 'pin')
        || (!!state.selfRecord && state.selfRecord.intent === 'pin')
        || (state.starting && !!state.dialog && state.dialog.kind === 'pin');
      if (state.starting) {
        return { key: pinIntent ? 'statusPinInProgress' : 'statusStarting', params: {}, tone: 'info', details: null };
      }
      if (state.selfPending && state.selfPending.intent === 'pin') {
        if (state.selfExhausted) {
          return { key: 'statusPinUnreachable', params: {}, tone: 'error', details: 'self' };
        }
        return {
          key: 'statusPinInProgress',
          params: {},
          tone: state.selfNetError ? 'warn' : 'info',
          details: 'self',
        };
      }
      if (state.selfStatus && isSelfTerminal(state.selfStatus.status) && !state.selfPending) {
        const self = state.selfStatus;
        const commit = shortCommit(state.selfRecord && state.selfRecord.targetCommit);
        if (self.status === 'succeeded') {
          if (pinIntent) {
            return self.requiresRestart
              ? { key: 'statusPinRestart', params: { commit: commit }, tone: 'warn', details: 'self' }
              : { key: 'statusPinSuccess', params: { commit: commit }, tone: 'success', details: 'self' };
          }
          return self.requiresRestart
            ? { key: 'statusSelfRestart', params: { version: self.installedVersion || '' }, tone: 'warn', details: 'self' }
            : { key: 'statusSelfSuccess', params: { version: self.installedVersion || '' }, tone: 'success', details: 'self' };
        }
        if (self.status === 'rolled-back') {
          if (pinIntent) {
            return { key: 'statusPinFailedPreserved', params: {}, tone: 'warn', details: 'self' };
          }
          return {
            key: 'statusSelfRolledBack',
            params: { version: self.installedVersion || '' },
            tone: 'warn',
            details: 'self',
          };
        }
        if (pinIntent) return { key: 'statusPinUnknown', params: {}, tone: 'error', details: 'self' };
        return { key: 'statusSelfUnknown', params: {}, tone: 'error', details: 'self' };
      }
      if (job) {
        if (state.jobMissing) {
          return { key: 'statusJobUnknown', params: {}, tone: 'error', details: 'job' };
        }
        if (job.state === 'running') {
          return { key: 'statusJobRunning', params: {}, tone: 'info', details: 'job' };
        }
        if (job.state === 'awaiting-builds') {
          return {
            key: 'statusJobApproval',
            params: { count: uniqueBuilds(job.pendingBuilds).length },
            tone: 'warn',
            details: 'job',
          };
        }
        if (job.state === 'succeeded') {
          const version = job.installedVersion || job.toVersion || '';
          return job.requiresRestart
            ? { key: 'statusJobRestart', params: { version: version }, tone: 'warn', details: 'job' }
            : { key: 'statusJobSuccess', params: { version: version }, tone: 'success', details: 'job' };
        }
        if (job.state === 'failed') {
          const rb = job.rollback;
          if (rb && rb.attempted === true && rb.succeeded === true) {
            const version = rb.version || job.installedVersion || job.fromVersion || '';
            return {
              key: 'statusJobFailedRestore',
              params: { version: version },
              tone: 'warn',
              details: 'job',
            };
          }
          if (rb && rb.attempted === false && rb.succeeded === true) {
            const version = rb.version || job.installedVersion || job.fromVersion || '';
            return {
              key: 'statusJobFailedPreserved',
              params: { version: version },
              tone: 'warn',
              details: 'job',
            };
          }
          // A failed restore, a missing rollback report, or a rollback that
          // could not be verified are all "previous version not confirmed".
          return { key: 'statusCritical', params: {}, tone: 'error', details: 'job' };
        }
        return { key: 'statusJobUnknown', params: {}, tone: 'error', details: 'job' };
      }
      if (state.selfPending) {
        if (state.selfExhausted) {
          return { key: 'statusSelfUnreachable', params: {}, tone: 'error', details: 'self' };
        }
        return {
          key: 'statusSelfInProgress',
          params: {},
          tone: state.selfNetError ? 'warn' : 'info',
          details: 'self',
        };
      }
      if (state.startError) {
        return { key: 'statusStartError', params: {}, tone: 'error', details: 'check' };
      }
      const self = state.selfStatus;
      if (self) {
        if (self.status === 'succeeded') {
          return self.requiresRestart
            ? { key: 'statusSelfRestart', params: { version: self.installedVersion || '' }, tone: 'warn', details: 'self' }
            : { key: 'statusSelfSuccess', params: { version: self.installedVersion || '' }, tone: 'success', details: 'self' };
        }
        if (self.status === 'rolled-back') {
          return {
            key: 'statusSelfRolledBack',
            params: { version: self.installedVersion || '' },
            tone: 'warn',
            details: 'self',
          };
        }
        if (self.status === 'unknown') {
          return { key: 'statusSelfUnknown', params: {}, tone: 'error', details: 'self' };
        }
        return { key: 'statusSelfInProgress', params: {}, tone: 'info', details: 'self' };
      }
      const check = state.check;
      if (!check) return { key: 'idle', params: {}, tone: 'neutral', details: null };
      if (check.status === 'checking') {
        return { key: 'statusChecking', params: {}, tone: 'info', details: null };
      }
      if (check.status === 'up-to-date') {
        return { key: 'statusUpToDate', params: {}, tone: 'success', details: null };
      }
      if (check.status === 'update-available') {
        return {
          key: 'statusUpdateAvailable',
          params: { version: check.target && check.target.version ? check.target.version : '' },
          tone: 'info',
          details: null,
        };
      }
      if (check.status === 'blocked') {
        return { key: 'statusBlocked', params: {}, tone: 'warn', details: 'check' };
      }
      return { key: 'statusCheckError', params: {}, tone: 'error', details: 'check' };
    }

    /** Header/detail status belongs only to the package currently open in the native detail page. */
    function headerViewState(state) {
      if (typeof state.activeName !== 'string' || state.activeName === '') return state;
      let view = state;
      if (state.activeName !== SELF_NAME) {
        view = {
          ...view,
          selfPending: null,
          selfRecord: null,
          selfStatus: null,
          selfNetError: null,
          selfExhausted: false,
          pinError: null,
        };
      }
      if (view.job && view.job.name !== state.activeName) {
        view = { ...view, job: null, jobMissing: false, jobNetError: null };
      }
      return view;
    }

    function createUpdaterStore() {
      let state = initUpdaterState({ name: SELF_NAME });
      const listeners = new Set();
      return {
        getState: function () { return state; },
        subscribe: function (listener) {
          listeners.add(listener);
          return function () { listeners.delete(listener); };
        },
        dispatch: function (action) {
          const next = reducer(state, action);
          if (next === state) return state;
          state = next;
          for (const listener of Array.from(listeners)) {
            try { listener(); } catch (_error) { /* keep other subscribers alive */ }
          }
          return state;
        },
      };
    }

    const UPDATER_STORE = createUpdaterStore();

    function useUpdaterState() {
      const [state, setState] = React.useState(UPDATER_STORE.getState);
      React.useEffect(function () {
        return UPDATER_STORE.subscribe(function () { setState(UPDATER_STORE.getState()); });
      }, []);
      return state;
    }

    function statusIdentity(descriptor) {
      if (!descriptor || typeof descriptor.key !== 'string') return '';
      return descriptor.key + '|' + (descriptor.tone || '') + '|' + JSON.stringify(descriptor.params || {});
    }

    function isStatusBusy(state) {
      if (!state) return false;
      if (state.starting || hasActiveJob(state) || state.selfPending) return true;
      return !!(state.check && state.check.status === 'checking');
    }

    /** Its button is visible for every non-idle status, but disabled while busy. */
    function showsDismissStatus(state) {
      if (!state) return false;
      const viewState = headerViewState(state);
      const descriptor = headerDescriptor(viewState);
      return !!descriptor && typeof descriptor.key === 'string' && descriptor.key !== 'idle';
    }

    function canDismissStatus(state) {
      return showsDismissStatus(state) && !isStatusBusy(state);
    }

    function isStatusDismissed(state) {
      if (!state || !state.statusDismissedKey) return false;
      return state.statusDismissedKey === statusIdentity(headerDescriptor(state));
    }

    function phaseText(job, tr) {
      const key = Object.prototype.hasOwnProperty.call(PHASE_KEYS, job && job.phase)
        ? PHASE_KEYS[job.phase]
        : 'phasePreparing';
      return tr(key, {
        version: job && job.phase === 'restoring' ? job.fromVersion : job && job.toVersion,
      });
    }

    function clockText(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '';
      const date = new Date(value);
      const pad = function (n) { return String(n).padStart(2, '0'); };
      return pad(date.getHours()) + ':' + pad(date.getMinutes());
    }

    function sourceLabelOf(spec) {
      if (typeof spec !== 'string') return '';
      if (spec.startsWith('github:')) return spec.replace(/#.*$/s, '');
      return spec.replace(/^git\+/i, '').replace(/#.*$/s, '').replace(/^[a-z]+:\/\//i, '').replace(/\.git$/i, '');
    }

    function outcomeGlyph(tone) {
      if (tone === 'info') return h(IconDownloadOutlineRegular, { size: 14, 'aria-hidden': 'true' });
      if (tone === 'success') return h(IconCheckOutlineRegular, { size: 14, 'aria-hidden': 'true' });
      if (tone === 'warn') return h(IconWarningOutlineRegular, { size: 14, 'aria-hidden': 'true' });
      if (tone === 'error') return h(IconCloseOutlineRegular, { size: 14, 'aria-hidden': 'true' });
      return h(StateDot, { state: 'ongoing', size: 14 });
    }

    const HINT_INFO_MS = 5000;
    const HINT_WARN_MS = 8000;

    /**
     * Out-of-flow status bubble. It auto-hides after a short timeout and has an
     * explicit dismiss button. A new status identity shows the bubble again.
     */
    function NativeHint(props) {
      const identity = props.identity;
      const tone = props.tone;
      const busy = props.busy === true;
      const text = props.text;
      const tr = props.tr;
      const [dismissed, setDismissed] = React.useState('');
      const identityRef = React.useRef(identity);
      React.useEffect(function () {
        if (identityRef.current !== identity) {
          identityRef.current = identity;
          setDismissed('');
        }
      }, [identity]);
      const visible = text !== '' && dismissed !== identity;
      React.useEffect(function () {
        if (!visible) return undefined;
        const timer = setTimeout(function () {
          setDismissed(identity);
        }, tone === 'warn' || tone === 'error' ? HINT_WARN_MS : HINT_INFO_MS);
        return function () { clearTimeout(timer); };
      }, [visible, identity, tone]);
      if (!visible) return null;
      const glyph = busy
        ? h(StateDot, { state: 'ongoing', size: 13 })
        : outcomeGlyph(tone === 'neutral' ? 'info' : tone);
      return h('div', {
        id: 'dshpu-hint',
        className: 'dshpu-hint',
        role: 'status',
        'aria-live': 'polite',
        'aria-atomic': 'true',
        'data-tone': tone,
        'data-dshpu-hint': '',
      },
      h('span', { className: 'dshpu-hintGlyph', 'data-tone': tone, 'aria-hidden': 'true' }, glyph),
      h('span', { className: 'dshpu-hintText' }, text),
      h('button', {
        type: 'button',
        className: 'dshpu-hintClose',
        'aria-label': tr('dismissStatus'),
        title: tr('dismissStatusHint'),
        onClick: function () { setDismissed(identity); },
      }, h(IconCloseOutlineRegular, { size: 12, 'aria-hidden': 'true' })));
    }

    const CSS = [
      '.dshpu-root{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:flex-end;gap:6px;min-width:0;max-width:min(470px,var(--dshpu-budget,calc(100vw - 252px)));flex:none;vertical-align:middle;font:inherit;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary)}',
      '.dshpu-root *,.dshpu-dialog *{box-sizing:border-box}',
      '.dshpu-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;min-height:28px;padding:0 10px;flex:none;margin:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;font-weight:400;white-space:nowrap;cursor:pointer}',
      '.dshpu-btnText{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dshpu-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent)}',
      '.dshpu-btn:active:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}',
      '.dshpu-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
      '.dshpu-btn:disabled{opacity:.42;cursor:not-allowed}',
      '.dshpu-btnPrimary{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-label-primary)}',
      '.dshpu-btnPrimary:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 86%,var(--dsw-alias-bg-layer-1))}',
      '.dshpu-btnPrimary:active:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 78%,var(--dsw-alias-bg-layer-1))}',
      '.dshpu-icon{display:inline-block;flex:none;width:13px;height:13px;overflow:visible}',
      '.dshpu-status{--dshpu-tone:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:flex-end;gap:4px;flex:1 1 120px;min-width:0;min-height:36px;max-width:300px;color:var(--dsw-alias-label-secondary)}',
      '.dshpu-statusText{min-width:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.dshpu-tone-success{--dshpu-tone:var(--dsw-alias-state-success-primary)}',
      '.dshpu-tone-warn{--dshpu-tone:var(--dsw-alias-state-warn-primary)}',
      '.dshpu-tone-error{--dshpu-tone:var(--dsw-alias-state-error-primary)}',
      '.dshpu-tone-info{--dshpu-tone:var(--dsw-alias-brand-primary)}',
      '.dshpu-tone-dot{display:inline-block;flex:none;width:6px;height:6px;border-radius:50%;background:var(--dshpu-tone)}',
      '.dshpu-link{flex:none;display:inline-flex;align-items:center;min-height:24px;margin:0;padding:0 4px;border:0;border-radius:3px;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;line-height:18px;text-decoration:underline;text-underline-offset:2px;cursor:pointer}',
      '.dshpu-link:hover{color:var(--dsw-alias-label-primary)}',
      '.dshpu-link:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
      '.dshpu-status .dshpu-link{color:var(--dsw-alias-brand-primary);padding:0 2px}',
      '.dshpu-status .dshpu-link:hover{color:var(--dsw-alias-label-primary)}',
      '.dshpu-dismiss{display:inline-flex;flex:none;align-items:center;justify-content:center;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}',
      '.dshpu-dismiss:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);color:var(--dsw-alias-label-primary)}',
      '.dshpu-dismiss:disabled{opacity:.42;cursor:not-allowed}',
      '.dshpu-dismiss:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
      '.dshpu-dismiss svg{display:block;width:14px;height:14px}',
      '.dshpu-root:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}',
      '.dshpu-actions{display:inline-flex;flex:none;align-items:center;gap:6px}',
      '.dshpu-hint{display:inline-block;flex:0 1 auto;min-width:0;max-width:min(360px,calc(100vw - 252px));font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.dshpu-inspectError{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:min(360px,calc(100vw - 252px))}',
      '.dshpu-inspectError .dshpu-statusText{flex:1 1 auto}',
      '.dshpu-spinner{display:inline-block;flex:none;width:13px;height:13px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 25%,transparent);border-top-color:var(--dsw-alias-label-secondary);animation:dshpuSpin .8s linear infinite}',
      '@keyframes dshpuSpin{to{transform:rotate(360deg)}}',
      '.dshpu-overlay{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--dsw-alias-bg-mask-1,color-mix(in srgb,var(--dsw-alias-bg-base) 58%,transparent));backdrop-filter:var(--dsw-mask-blur,blur(2px));pointer-events:auto}',
      '.dshpu-dialog{position:relative;display:flex;flex-direction:column;width:min(460px,100%);max-height:min(760px,calc(100vh - 48px));overflow:hidden;border:0;border-radius:var(--dsw-radius-panel,14px);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent,none);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;outline:none}',
      '.dshpu-dialog:focus{outline:none}',
      '.dshpu-dialogHead{display:flex;flex:none;align-items:flex-start;justify-content:space-between;gap:12px;padding:20px 20px 10px}',
      '.dshpu-dialogTitle{flex:1 1 auto;min-width:0;margin:0;font:inherit;font-size:16px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.dshpu-dialogTitleError{color:var(--dsw-alias-state-error-primary)}',
      '.dshpu-iconBtn{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin:-2px -4px 0 0;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}',
      '.dshpu-iconBtn:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);color:var(--dsw-alias-label-primary)}',
      '.dshpu-iconBtn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
      '.dshpu-iconBtn svg{display:block;width:14px;height:14px}',
      '.dshpu-dialogBody{display:flex;flex:1 1 auto;flex-direction:column;gap:12px;min-width:0;min-height:0;padding:0 20px 18px;overflow:auto;overflow-wrap:anywhere}',
      '.dshpu-dialogBody p{margin:0}',
      '.dshpu-lead{font-size:14px;line-height:22px;font-weight:500;color:var(--dsw-alias-label-primary)}',
      '.dshpu-muted{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.dshpu-errorText{font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}',
      '.dshpu-tone-warn.dshpu-errorText{color:var(--dsw-alias-state-warn-primary)}',
      '.dshpu-note{padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.dshpu-noteWarn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary)}',
      '.dshpu-noteError{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary)}',
      '.dshpu-noteSuccess{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 42%,var(--dsw-alias-border-l2));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 9%,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary)}',
      '.dshpu-facts{display:flex;flex-direction:column;gap:7px;margin:0;min-width:0}',
      '.dshpu-fact{display:grid;grid-template-columns:minmax(86px,auto) minmax(0,1fr);gap:10px;align-items:start;min-width:0}',
      '.dshpu-fact dt{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.dshpu-fact dd{margin:0;min-width:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.dshpu-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:18px;padding:0 4px;border:1px solid var(--dsw-alias-border-l1);border-radius:4px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.dshpu-detail{margin:0;max-height:220px;overflow:auto;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:18px;white-space:pre-wrap;overflow-wrap:anywhere}',
      '.dshpu-sectionLabel{font-size:12px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-secondary)}',
      '.dshpu-stack{display:flex;flex-direction:column;gap:5px;min-width:0}',
      '.dshpu-scripts{display:flex;flex-direction:column;gap:5px;min-width:0}',
      '.dshpu-scripts ul{margin:0;padding:8px 10px 8px 28px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}',
      '.dshpu-scripts li{margin:0;padding:1px 0;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.dshpu-progress{display:flex;align-items:center;gap:8px;min-height:24px;font-size:14px;line-height:22px;font-weight:500;color:var(--dsw-alias-label-primary)}',
      '.dshpu-dialogFoot{display:flex;flex:none;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;padding:0 20px 18px}',
      '.dshpu-dialogFoot .dshpu-btn{max-width:100%;height:auto;min-height:28px;white-space:normal;padding:4px 10px}',
      '.dshpu-arrow{color:var(--dsw-alias-label-secondary);padding:0 3px}',
      '.dshpu-inlineError{color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px}',
      '@media (prefers-reduced-motion:reduce){.dshpu-spinner{animation:none}}',
      '@media (max-width:1080px){.dshpu-root{flex-direction:column;align-items:stretch;gap:4px;width:min(300px,calc(100vw - 252px));max-width:min(300px,calc(100vw - 252px))}.dshpu-actions{display:flex;flex:none;flex-wrap:wrap;align-items:stretch;gap:6px;width:100%}.dshpu-root>.dshpu-btn{flex:1 1 100%;width:100%;min-width:0;white-space:normal;height:auto;min-height:28px;padding:4px 8px;line-height:16px}.dshpu-actions>.dshpu-btn{flex:1 1 80px;width:auto;min-width:0;white-space:normal;height:auto;min-height:28px;padding:4px 8px;line-height:16px}.dshpu-status{justify-content:flex-start;flex:0 1 auto;max-width:100%;width:100%;min-width:0}.dshpu-statusText{max-width:100%}.dshpu-hint,.dshpu-inspectError{max-width:min(300px,calc(100vw - 252px))}}',
      '@media (max-width:820px){.dshpu-root{width:max(80px,min(180px,calc(100vw - 272px)));max-width:max(80px,min(180px,calc(100vw - 272px)))}.dshpu-hint,.dshpu-inspectError{max-width:max(80px,min(180px,calc(100vw - 272px)))}}',
      '@media (max-width:520px){.dshpu-root{width:max(80px,min(180px,calc(100vw - 292px)));max-width:max(80px,min(180px,calc(100vw - 292px)))}.dshpu-hint,.dshpu-inspectError{max-width:max(80px,min(180px,calc(100vw - 292px)))}}',
      '@media (max-width:520px){.dshpu-overlay{padding:12px}.dshpu-dialog{max-height:calc(100vh - 24px);border-radius:12px}.dshpu-dialogHead{padding:16px 16px 8px}.dshpu-dialogBody{padding:0 16px 16px}.dshpu-dialogFoot{padding:0 16px 16px}.dshpu-dialogFoot .dshpu-btn{flex:1 1 auto}.dshpu-fact{grid-template-columns:1fr;gap:1px}}',
      '.dshpu-actionsRoot[data-dshpu-layout="row"]{flex-direction:row;align-items:center;gap:6px;width:auto;max-width:min(470px,var(--dshpu-budget,calc(100vw - 252px)));min-height:28px}',
      '.dshpu-actionsRoot[data-dshpu-layout="row"]>.dshpu-status{position:static;flex:1 1 120px;width:auto;max-width:300px;min-height:36px;justify-content:flex-end}',
      '.dshpu-actionsRoot[data-dshpu-layout="row"] .dshpu-actions{display:flex;flex:none;flex-wrap:nowrap;align-items:center;gap:6px;width:auto;min-width:0}',
      '.dshpu-actionsRoot[data-dshpu-layout="row"] .dshpu-actions>.dshpu-btn{flex:none;width:auto;min-width:0;height:28px;min-height:28px;padding:0 10px;white-space:nowrap;line-height:18px;overflow:hidden}',
      '.dshpu-actionsRoot[data-dshpu-layout="row"] .dshpu-btnText{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
      '@media (max-width:1080px){.dshpu-actionsRoot[data-dshpu-layout="row"]>.dshpu-status{min-height:28px}}',
      '.dshpu-actionsRoot[data-dshpu-layout="stack"]{position:relative;flex-direction:column;align-items:stretch;gap:0;width:min(300px,max(62px,var(--dshpu-budget,calc(100vw - 252px))));max-width:min(300px,max(62px,var(--dshpu-budget,calc(100vw - 252px))));height:28px;min-height:28px}',
      '.dshpu-actionsRoot[data-dshpu-layout="stack"]>.dshpu-status{position:absolute;left:0;right:0;bottom:calc(100% + 4px);width:auto;max-width:none;min-height:36px;justify-content:flex-start;flex:0 0 auto}',
      '.dshpu-actionsRoot[data-dshpu-layout="stack"] .dshpu-statusText{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;white-space:normal;flex:1 1 auto;min-width:0}',
      '.dshpu-actionsRoot[data-dshpu-layout="stack"] .dshpu-actions{display:flex;flex:none;flex-wrap:nowrap;align-items:stretch;gap:6px;width:100%}',
      '.dshpu-actionsRoot[data-dshpu-layout="stack"] .dshpu-actions>.dshpu-btn{flex:1 1 0;width:auto;min-width:0;height:28px;min-height:28px;padding:0 6px;white-space:nowrap;line-height:18px;overflow:hidden}',
      '.dshpu-actionsRoot[data-dshpu-layout="stack"] .dshpu-btnText{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
      '.dshpu-actionsRoot[data-dshpu-dense="true"] .dshpu-btnText{display:none}',
      '.dshpu-actionsRoot[data-dshpu-dense="true"] .dshpu-actions>.dshpu-btn{flex:1 1 0;min-width:28px;padding:0}',
      '.dshpu-nativeActions{position:relative;display:inline-flex;align-items:center;gap:8px;flex:none;flex-wrap:nowrap;vertical-align:middle}',
      '.dshpu-hintLayer{position:fixed;right:24px;bottom:24px;z-index:1000;display:flex;justify-content:flex-end;max-width:min(380px,calc(100vw - 32px));pointer-events:none}',
      '.dshpu-hintLayer:empty{display:none}',
      '.dshpu-hint{position:relative;display:flex;align-items:flex-start;gap:6px;width:max-content;max-width:min(380px,calc(100vw - 32px));padding:7px 10px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-3);box-shadow:var(--dsw-elevation-prominent,none);color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;text-align:left;pointer-events:none;white-space:normal}',
      '.dshpu-hintGlyph{display:inline-flex;flex:none;align-items:center;justify-content:center;width:16px;height:18px;color:var(--dsw-alias-label-secondary)}',
      '.dshpu-hintGlyph[data-tone="info"]{color:var(--dsw-alias-state-business-primary)}',
      '.dshpu-hintGlyph[data-tone="success"]{color:var(--dsw-alias-state-success-primary)}',
      '.dshpu-hintGlyph[data-tone="warn"]{color:var(--dsw-alias-state-warn-primary)}',
      '.dshpu-hintGlyph[data-tone="error"]{color:var(--dsw-alias-state-error-primary)}',
      '.dshpu-hintText{min-width:0;overflow-wrap:anywhere}',
      '.dshpu-hintLayer .dshpu-hint .dshpu-hintClose{display:inline-flex;flex:none;align-items:center;justify-content:center;width:20px;height:20px;min-height:0;margin:-1px -4px -1px 0;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;pointer-events:auto}',
      '.dshpu-hintClose:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);color:var(--dsw-alias-label-primary)}',
      '.dshpu-hintClose:active{background:color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent)}',
      '.dshpu-hintClose:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
      '@media (max-width:640px){.dshpu-hintLayer{right:12px;bottom:12px;max-width:calc(100vw - 24px)}.dshpu-hint{max-width:calc(100vw - 24px)}}',
      '.dshpu-versionOverview{display:flex;flex-direction:column;gap:12px;width:100%;max-width:420px;min-width:0;margin-left:auto}',
      '.dshpu-sectionHead{display:flex;align-items:baseline;gap:10px;min-width:0}',
      '.dshpu-sectionTitle{margin:0;font-size:14px;font-weight:500;line-height:20px}',
      '.dshpu-versionSpacer{flex:1}',
      '.dshpu-versionPanel{overflow:hidden;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill)}',
      '.dshpu-versionSummary{box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:12px 16px;color:inherit;font:inherit;text-align:left}',
      '.dshpu-versionGlyph{display:inline-flex;flex:none;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);corner-shape:round}',
      '.dshpu-versionGlyph[data-tone="info"]{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 10%,transparent);color:var(--dsw-alias-state-business-primary)}',
      '.dshpu-versionGlyph[data-tone="success"]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 10%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.dshpu-versionGlyph[data-tone="warn"]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 12%,transparent);color:var(--dsw-alias-state-warn-primary)}',
      '.dshpu-versionGlyph[data-tone="error"]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}',
      '.dshpu-versionSummaryText{display:flex;flex:1;flex-direction:column;gap:2px;min-width:0}',
      '.dshpu-versionSummaryTitle{font-size:13px;line-height:20px;font-weight:500}',
      '.dshpu-versionSummarySub{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.dshpu-nativeDialog{width:min(460px,100%);max-height:min(800px,100%)}',
      '.dshpu-nativeDialogContent{min-height:0;overflow-y:auto}',
      '.dshpu-updateBody{display:flex;flex-direction:column;gap:16px;min-width:0}',
      '.dshpu-updateVersions{display:flex;align-items:center;justify-content:center;gap:16px;padding:20px 16px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-tertiary)}',
      '.dshpu-versionNumber{font-family:var(--ds-font-family-code);font-size:13px;line-height:20px;font-weight:500;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}',
      '.dshpu-updateVersions .dshpu-versionNumber{font-size:16px;line-height:24px;color:var(--dsw-alias-label-primary)}',
      '.dshpu-updateVersions .dshpu-versionNumber[data-old]{color:var(--dsw-alias-label-tertiary)}',
      '.dshpu-updateText{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.dshpu-updateOutcome{display:flex;align-items:flex-start;gap:12px}',
      '.dshpu-updateSteps{display:flex;flex-direction:column;gap:12px;margin:0;padding:12px 16px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);list-style:none}',
      '.dshpu-updateStep{display:flex;align-items:center;gap:10px;font-size:13px;line-height:20px}',
      '.dshpu-updateStep>:last-child{min-width:0;overflow-wrap:anywhere}',
      '.dshpu-updateStepDot{display:inline-flex;flex:none;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;color:var(--dsw-alias-label-secondary);corner-shape:round}',
      '.dshpu-updateStep[data-state="done"] .dshpu-updateStepDot{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.dshpu-updateStep[data-state="failed"] .dshpu-updateStepDot{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}',
      '.dshpu-updateStep[data-state="unknown"] .dshpu-updateStepDot{border:.5px solid var(--dsw-alias-border-l3)}',
      '.dshpu-versionFact{display:inline-flex;align-items:center;gap:8px;margin:0;font-size:12px;line-height:18px}',
      '.dshpu-versionFact dt{color:var(--dsw-alias-label-tertiary)}',
      '.dshpu-versionFact dd{display:inline-flex;align-items:center;gap:6px;margin:0;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}',
      '.dshpu-approval{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border:.5px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 40%,transparent);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-state-warn-tertiary)}',
      '.dshpu-approvalTitle{margin:0;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.dshpu-approvalText{margin:0;font-size:12.5px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}',
      '.dshpu-approvalCaution{margin:0;font-size:12.5px;line-height:18px;font-weight:500;color:var(--dsw-alias-label-secondary)}',
      '.dshpu-approvalList{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}',
      '.dshpu-approvalList code{display:inline-block;padding:2px 8px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-3);font-family:var(--ds-font-family-code);font-size:12px;color:var(--dsw-alias-label-primary)}',
      '.dshpu-approvalError{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}',
      '.dshpu-approvalAction{display:flex;min-width:0}',
      '.dshpu-wide{width:100%}',
      '@media (max-width:560px){.dshpu-versionOverview{max-width:none;margin-left:0}}',
    ].join('');

    const JOB_POLL_MS = 500;
    const SELF_POLL_MS = 1000;
    const SELF_POLL_MAX_ATTEMPTS = 90;
    const DIALOG_TITLE_ID = 'dshpu-dialog-title';
    const FOCUSABLE_SELECTOR = [
      'button:not(:disabled)',
      'input:not(:disabled)',
      'select:not(:disabled)',
      'textarea:not(:disabled)',
      '[href]',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');

    function refreshGlyph() {
      return h('svg', {
        className: 'dshpu-icon', width: 13, height: 13, viewBox: '0 0 16 16',
        fill: 'none', 'aria-hidden': 'true', focusable: 'false',
      },
      h('path', {
        d: 'M12.8 6.4A5.2 5.2 0 1 0 13 9.6',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M12.8 3.1v3.5H9.3',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }

    function updateGlyph() {
      return h('svg', {
        className: 'dshpu-icon', width: 13, height: 13, viewBox: '0 0 16 16',
        fill: 'none', 'aria-hidden': 'true', focusable: 'false',
      },
      h('path', {
        d: 'M8 12.6V3.7M4.6 7 8 3.6 11.4 7',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }

    function closeGlyph() {
      return h('svg', {
        viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false',
      },
      h('path', {
        d: 'm4 4 8 8M12 4l-8 8',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round',
      }));
    }

    function spinnerGlyph() {
      return h('span', { className: 'dshpu-spinner', 'aria-hidden': 'true' });
    }

    function getFocusable(root) {
      if (!root || typeof root.querySelectorAll !== 'function') return [];
      const nodes = Array.prototype.slice.call(root.querySelectorAll(FOCUSABLE_SELECTOR));
      return nodes.filter(function (element) {
        if (element.closest && element.closest('[hidden], [inert]')) return false;
        if (typeof element.getClientRects === 'function' && element.getClientRects().length === 0) return false;
        return true;
      });
    }

    function dialogFocusKey(state) {
      if (!state.dialog) return '';
      let key = state.dialog.kind;
      if (key === 'confirm') key += '|' + (state.starting ? 'starting' : 'idle');
      if (key === 'pin') key += '|' + (state.starting ? 'starting' : 'idle') + '|' + (state.pinError ? 'error' : 'ready');
      if (key === 'job') {
        if (state.jobMissing) key += '|missing';
        else {
          key += '|' + (state.job ? state.job.state : 'none');
          if (state.job && state.job.state === 'awaiting-builds') {
            key += '|' + (state.approving ? 'approving' : 'idle');
          }
        }
      }
      if (key === 'self') {
        key += '|' + (state.selfStatus ? state.selfStatus.status : 'pending')
          + '|' + (state.selfExhausted ? 'exhausted' : 'live');
      }
      if (key === 'details') key += '|' + (state.startError ? 'start' : 'check');
      return key;
    }

    const HEADER_ROW_MIN_BUDGET = 400;
    const HEADER_DENSE_BELOW = 180;

    function chooseHeaderLayout(budget) {
      const value = typeof budget === 'number' && Number.isFinite(budget) ? Math.max(0, budget) : 0;
      return { layout: value >= HEADER_ROW_MIN_BUDGET ? 'row' : 'stack', dense: value < HEADER_DENSE_BELOW };
    }

    /**
     * Find the host's detail-action flex row. Slot wrappers use display:contents
     * and have no box of their own, so the nearest boxed ancestor is the row.
     */
    function headerLayoutHosts(root) {
      if (!root || !root.parentElement) return null;
      let actions = root.parentElement;
      while (actions && getComputedStyle(actions).display === 'contents') actions = actions.parentElement;
      if (!actions || !actions.parentElement) return null;
      return { actions: actions, head: actions.parentElement };
    }

    function headerLayoutBudget(root) {
      const hosts = headerLayoutHosts(root);
      if (!hosts) return null;
      const head = hosts.head;
      const actions = hosts.actions;
      const headChildren = Array.prototype.slice.call(head.children);
      const branch = headChildren.find(function (child) {
        return child === actions || (typeof child.contains === 'function' && child.contains(actions));
      });
      if (!branch || branch !== actions) return null;
      const headStyle = getComputedStyle(head);
      const headPadLeft = parseFloat(headStyle.paddingLeft) || 0;
      const headPadRight = parseFloat(headStyle.paddingRight) || 0;
      const headGap = parseFloat(headStyle.columnGap) || parseFloat(headStyle.gap) || 0;
      let otherHeadWidth = 0;
      for (const child of headChildren) {
        if (child !== branch) otherHeadWidth += child.getBoundingClientRect().width;
      }
      const actionsAllowance = head.clientWidth - headPadLeft - headPadRight
        - otherHeadWidth - Math.max(0, headChildren.length - 1) * headGap;
      const actionStyle = getComputedStyle(actions);
      const actionGap = parseFloat(actionStyle.columnGap) || parseFloat(actionStyle.gap) || 0;
      let otherActionWidth = 0;
      for (const child of actions.children) {
        if (!(typeof child.contains === 'function' && child.contains(root))) {
          otherActionWidth += child.getBoundingClientRect().width;
        }
      }
      const budget = actionsAllowance - otherActionWidth
        - Math.max(0, actions.children.length - 1) * actionGap;
      return Math.max(0, budget);
    }

    function UpdaterOverlay(props) {
      const state = useUpdaterState();
      const dispatch = UPDATER_STORE.dispatch;
      const name = state.activeName;
      const t = props.t;
      const useDocumentPortal = props.useDocumentPortal;
      const DocumentPortal = typeof useDocumentPortal === 'function' ? useDocumentPortal() : null;
      const [inspectAttempt, setInspectAttempt] = React.useState(0);
      const [selfRetryNonce, setSelfRetryNonce] = React.useState(0);
      const [managerTick, setManagerTick] = React.useState(0);
      const alive = React.useRef(true);
      const checkSeq = React.useRef(0);
      const autoCheckedRef = React.useRef('');
      const rootRef = React.useRef(null);
      const checkRef = React.useRef(null);
      const focusAfterDismiss = React.useRef(false);
      const dialogRef = React.useRef(null);
      const openerRef = React.useRef(null);
      const stateRef = React.useRef(state);
      stateRef.current = state;
      const tr = function (key, vars) { return translate(t, key, vars); };
      const focusKey = dialogFocusKey(state);
      const pending = state.selfPending;
      const pendingRequestId = pending ? pending.requestId : '';
      const pendingStartedAt = pending ? pending.startedAt : 0;
      const job = state.job;
      const dialogName = (job && typeof job.name === 'string' && job.name !== '' ? job.name : '')
        || (state.check && state.check.bundle && typeof state.check.bundle.name === 'string' ? state.check.bundle.name : '')
        || (typeof name === 'string' ? name : '');

      React.useEffect(function () {
        alive.current = true;
        return function () { alive.current = false; };
      }, []);

      React.useEffect(function () {
        return subscribeManagerChanges(function () {
          if (!alive.current) return;
          autoCheckedRef.current = '';
          setManagerTick(function (value) { return value + 1; });
        });
      }, []);

      React.useEffect(function () {
        if (!name) return undefined;
        let cancelled = false;
        const controller = new AbortController();
        (async function () {
          const result = await postJson(globalThis.fetch, 'inspect', { name: name }, controller.signal);
          if (cancelled) return;
          if (!result.ok) {
            if (!result.aborted) dispatch({ type: 'INSPECT_FAIL', error: result.error });
            return;
          }
          const info = result.value && typeof result.value === 'object' ? result.value : { supported: false };
          if (info.job && info.job.name === SELF_NAME && typeof info.job.requestId === 'string') {
            const stored = loadSelfPending(name);
            if (stored && stored.requestId !== info.job.requestId) {
              saveSelfPending({ ...stored, requestId: info.job.requestId });
            }
          }
          dispatch({ type: 'INSPECT_OK', info: info });
        })();
        return function () {
          cancelled = true;
          controller.abort();
        };
      }, [name, inspectAttempt, managerTick]);

      React.useEffect(function () {
        if (!job || typeof job.id !== 'string') return undefined;
        if (job.state !== 'running' && job.state !== 'awaiting-builds') return undefined;
        if (state.jobMissing) return undefined;
        let dead = false;
        let timer = null;
        let controller = null;
        let delay = JOB_POLL_MS;
        const tick = async function () {
          controller = new AbortController();
          const result = await postJson(globalThis.fetch, 'job', { jobId: job.id }, controller.signal);
          if (dead) return;
          let stop = false;
          if (result.ok) {
            const value = result.value;
            const next = value && Object.prototype.hasOwnProperty.call(value, 'job') ? value.job : null;
            if (next === null || next === undefined) {
              dispatch({ type: 'JOB_MISSING', jobId: job.id });
              stop = true;
            } else if (next && typeof next === 'object' && next.id === job.id) {
              dispatch({ type: 'JOB_POLL_OK', job: next });
              if (next.state !== 'running' && next.state !== 'awaiting-builds') stop = true;
            } else {
              dispatch({ type: 'JOB_POLL_FAIL', jobId: job.id, error: { code: 'unknown', message: '' } });
            }
            delay = JOB_POLL_MS;
          } else if (!result.aborted) {
            dispatch({ type: 'JOB_POLL_FAIL', jobId: job.id, error: result.error });
            delay = Math.min(2000, Math.max(1000, delay * 2));
          }
          if (!dead && !stop) timer = setTimeout(tick, delay);
        };
        timer = setTimeout(tick, JOB_POLL_MS);
        return function () {
          dead = true;
          if (timer !== null) clearTimeout(timer);
          if (controller) controller.abort();
        };
      }, [name, job && job.id, job && job.state, state.jobMissing]);

      const terminalTag = job && (job.state === 'succeeded' || job.state === 'failed')
        ? job.id + ':' + job.state
        : '';
      React.useEffect(function () {
        if (terminalTag !== '') {
          AUTO_CHECK_CACHE.clear();
          autoCheckedRef.current = '';
          setInspectAttempt(function (value) { return value + 1; });
        }
      }, [terminalTag]);

      React.useEffect(function () {
        if (!pending || state.starting || state.selfExhausted) return undefined;
        if (stateRef.current.dialog === null) dispatch({ type: 'DIALOG_OPEN_SELF' });
        let dead = false;
        let timer = null;
        let controller = null;
        let attempts = 0;
        let first = true;
        const record = pending;
        const tick = async function () {
          attempts += 1;
          controller = new AbortController();
          const result = await postJson(globalThis.fetch, 'self-status', {
            name: SELF_NAME,
            requestId: record.requestId,
            fromVersion: record.fromVersion,
            toVersion: record.toVersion,
            targetCommit: record.targetCommit,
            startedAt: record.startedAt,
          }, controller.signal);
          if (dead) return;
          if (result.ok) {
            const value = normalizeSelfStatus(result.value);
            if (value) {
              const terminal = isSelfTerminal(value.status);
              dispatch({ type: 'SELF_STATUS', value: value, record: record, open: first || terminal });
              first = false;
              if (terminal) {
                clearSelfPendingIf(record.requestId);
                setInspectAttempt(function (n) { return n + 1; });
                return;
              }
              timer = setTimeout(tick, SELF_POLL_MS);
              return;
            }
          }
          const failure = result.ok
            ? { code: 'unknown', message: 'Invalid self-status response' }
            : result.error;
          if (attempts >= SELF_POLL_MAX_ATTEMPTS) {
            dispatch({ type: 'SELF_STATUS_ERROR', error: failure, exhausted: true });
            return;
          }
          dispatch({ type: 'SELF_STATUS_ERROR', error: failure, exhausted: false });
          timer = setTimeout(tick, SELF_POLL_MS);
        };
        tick();
        return function () {
          dead = true;
          if (timer !== null) clearTimeout(timer);
          if (controller) controller.abort();
        };
      }, [name, pendingRequestId, pendingStartedAt, state.starting, state.selfExhausted, selfRetryNonce]);

      React.useLayoutEffect(function () {
        const isOpen = state.dialog !== null;
        if (!isOpen) return undefined;
        openerRef.current = document.activeElement;
        return function () {
          let target = openerRef.current;
          openerRef.current = null;
          if (target && (!target.isConnected || target.disabled)) {
            const root = document.querySelector('[data-dshpu-root]');
            target = root ? root.querySelector('button:not(:disabled)') : null;
          }
          if (target && target.isConnected && typeof target.focus === 'function') {
            try { target.focus({ preventScroll: true }); } catch (_error) { /* ignore */ }
          }
        };
      }, [state.dialog !== null]);

      React.useLayoutEffect(function () {
        if (focusKey === '') return;
        const dialog = dialogRef.current;
        if (!dialog) return;
        const initial = dialog.querySelector('[data-dshpu-autofocus]:not(:disabled)');
        const target = initial || getFocusable(dialog)[0] || dialog;
        try { target.focus({ preventScroll: true }); } catch (_error) { /* ignore */ }
      }, [focusKey]);

      const isTopDialog = function (dialog) {
        const all = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
        return all.length === 0 || all[all.length - 1] === dialog;
      };

      const handleDocumentKeyDown = function (event) {
        const dialog = dialogRef.current;
        if (!dialog || event.defaultPrevented) return;
        if (event.isComposing || event.keyCode === 229) return;
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        if (!isTopDialog(dialog)) return;
        const current = stateRef.current;
        if (event.key === 'Escape') {
          if (event.shiftKey) return;
          if (canCloseDialog(current)) {
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) dispatch({ type: 'DIALOG_CLOSE' });
          } else {
            event.preventDefault();
            event.stopPropagation();
          }
          return;
        }
        if (event.key !== 'Tab') return;
        const items = getFocusable(dialog);
        if (items.length === 0) {
          event.preventDefault();
          try { dialog.focus({ preventScroll: true }); } catch (_error) { /* ignore */ }
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (!dialog.contains(active)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
          return;
        }
        if (event.shiftKey && active === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      };

      const handleOverlayMouseDown = function (event) {
        if (event.target !== event.currentTarget) return;
        if (!canCloseDialog(stateRef.current)) return;
        event.preventDefault();
        dispatch({ type: 'DIALOG_CLOSE' });
      };

      const handleInspectRetry = function () {
        dispatch({ type: 'INSPECT_LOADING' });
        setInspectAttempt(function (n) { return n + 1; });
      };

      const handleCheck = async function () {
        if (state.check && state.check.status === 'checking') return;
        if (state.starting || hasActiveJob(state) || state.selfPending || state.dialog !== null) return;
        const info = state.inspect.phase === 'ready' ? state.inspect.value : null;
        const cacheKey = checkCacheKey(info);
        if (cacheKey !== '') AUTO_CHECK_CACHE.remove(cacheKey);
        const seq = ++checkSeq.current;
        dispatch({ type: 'CHECK_START' });
        const result = await postJson(globalThis.fetch, 'check', { name: name });
        if (!alive.current || seq !== checkSeq.current) return;
        if (result.ok) {
          if (cacheKey !== '') AUTO_CHECK_CACHE.write(cacheKey, result.value, Date.now());
          dispatch({ type: 'CHECK_RESULT', result: result.value });
        } else if (!result.aborted) {
          dispatch({
            type: 'CHECK_RESULT',
            result: { status: 'error', code: result.error.code, detail: result.error.message },
          });
        }
      };

      const autoKey = state.inspect.phase === 'ready' ? checkCacheKey(state.inspect.value) : '';
      const autoBlocked = state.starting || hasActiveJob(state) || !!state.selfPending || state.dialog !== null;
      React.useEffect(function () {
        if (autoKey === '' || autoBlocked) return;
        if (autoCheckedRef.current === autoKey) return;
        if (state.check && state.check.status === 'checking') return;
        autoCheckedRef.current = autoKey;
        const cached = AUTO_CHECK_CACHE.read(autoKey, Date.now());
        if (cached !== null) {
          dispatch({ type: 'CHECK_RESULT', result: cached });
          return;
        }
        const seq = ++checkSeq.current;
        dispatch({ type: 'CHECK_START' });
        postJson(globalThis.fetch, 'check', { name: name }).then(function (result) {
          if (!alive.current || seq !== checkSeq.current) return;
          if (result.ok) {
            AUTO_CHECK_CACHE.write(autoKey, result.value, Date.now());
            dispatch({ type: 'CHECK_RESULT', result: result.value });
          } else if (!result.aborted) {
            dispatch({
              type: 'CHECK_RESULT',
              result: { status: 'error', code: result.error.code, detail: result.error.message },
            });
          }
        });
      }, [autoKey, autoBlocked, state.check && state.check.status, name]);

      const handleStart = async function () {
        const expected = buildExpected(state.check);
        if (!expected || state.starting || hasActiveJob(state)) return;
        const requestId = makeAttemptId();
        const pendingRecord = selfPendingFromExpected(expected, requestId, Date.now());
        if (pendingRecord && !saveSelfPending(pendingRecord)) {
          dispatch({
            type: 'START_FAIL',
            error: { code: 'self-storage', message: '' },
            clearPending: true,
          });
          return;
        }
        if (pendingRecord) {
          dispatch({ type: 'SELF_PENDING_SET', pending: pendingRecord, open: false, resetStatus: true });
        }
        dispatch({ type: 'START_BEGIN' });
        const result = await postJson(globalThis.fetch, 'update/start', {
          name: name,
          expected: expected,
          requestId: requestId,
        });
        if (!alive.current) return;
        if (!result.ok) {
          if (pendingRecord && result.transport) {
            dispatch({ type: 'START_UNCONFIRMED', error: result.error });
            return;
          }
          if (pendingRecord) clearSelfPendingIf(requestId);
          dispatch({
            type: 'START_FAIL',
            error: result.error,
            clearPending: !!pendingRecord,
          });
          return;
        }
        const value = result.value && typeof result.value === 'object' ? result.value : {};
        if (value.started === true && value.job) {
          if (pendingRecord) {
            const aligned = alignPendingWithJob(pendingRecord, value.job);
            if (aligned !== pendingRecord) {
              saveSelfPending(aligned);
              dispatch({ type: 'SELF_PENDING_ALIGNED', pending: aligned });
            }
          }
          dispatch({ type: 'JOB_ACCEPTED', job: value.job });
          return;
        }
        if (value.started === true) {
          if (pendingRecord) dispatch({ type: 'START_UNCONFIRMED', error: { code: 'unknown', message: '' } });
          else dispatch({ type: 'START_FAIL', error: { code: 'unknown', message: '' } });
          return;
        }
        if (value.stale === true) {
          if (pendingRecord) clearSelfPendingIf(requestId);
          dispatch({ type: 'START_STALE', check: value.check, clearPending: !!pendingRecord });
          return;
        }
        if (value.busy === true && value.job) {
          if (pendingRecord && value.job.name === SELF_NAME) {
            // Another tab (or this same pending record) owns a live self job.
            // localStorage is shared: align and keep the recovery record instead
            // of deleting the only pointer to the active job.
            const aligned = alignPendingWithJob(pendingRecord, value.job);
            saveSelfPending(aligned);
            dispatch({ type: 'SELF_PENDING_ALIGNED', pending: aligned });
            dispatch({ type: 'JOB_ACCEPTED', job: value.job, clearPending: false });
            return;
          }
          if (pendingRecord) clearSelfPendingIf(requestId);
          dispatch({ type: 'JOB_ACCEPTED', job: value.job, clearPending: !!pendingRecord });
          return;
        }
        if (pendingRecord) clearSelfPendingIf(requestId);
        dispatch({
          type: 'START_FAIL',
          error: { code: 'unknown', message: '' },
          clearPending: !!pendingRecord,
        });
      };

      const handlePinStart = async function () {
        const info = state.inspect.phase === 'ready' ? state.inspect.value : null;
        const pin = info && info.selfUnpinned === true ? info.pin : null;
        if (!pin || state.starting || state.selfPending || hasActiveJob(state)) return;
        const requestId = makeAttemptId();
        const pendingRecord = selfPinPending(pin, requestId, Date.now());
        if (!pendingRecord) {
          dispatch({
            type: 'PIN_START_FAIL',
            error: { code: 'old-commit-unavailable', message: '' },
          });
          return;
        }
        if (!saveSelfPending(pendingRecord)) {
          dispatch({
            type: 'PIN_START_FAIL',
            error: { code: 'self-storage', message: '' },
          });
          return;
        }
        dispatch({ type: 'SELF_PENDING_SET', pending: pendingRecord, open: false, resetStatus: true });
        dispatch({ type: 'PIN_START_BEGIN' });
        const result = await postJson(globalThis.fetch, 'pin/start', {
          name: name,
          requestId: requestId,
        });
        if (!alive.current) return;
        if (!result.ok) {
          if (result.transport) {
            dispatch({ type: 'PIN_STARTED' });
            return;
          }
          clearSelfPendingIf(requestId);
          dispatch({ type: 'PIN_START_FAIL', error: result.error });
          return;
        }
        const value = result.value && typeof result.value === 'object' ? result.value : {};
        if (value.started === true) {
          if (typeof value.requestId === 'string' && value.requestId !== '' && value.requestId !== requestId) {
            const aligned = { ...pendingRecord, requestId: value.requestId };
            if (!saveSelfPending(aligned)) {
              clearSelfPendingIf(requestId);
              dispatch({ type: 'PIN_START_FAIL', error: { code: 'self-storage', message: '' } });
              return;
            }
            dispatch({ type: 'SELF_PENDING_ALIGNED', pending: aligned });
          }
          dispatch({ type: 'PIN_STARTED' });
          return;
        }
        if (value.busy === true) {
          clearSelfPendingIf(requestId);
          dispatch({ type: 'PIN_START_FAIL', error: { code: 'pin-busy', message: '' } });
          return;
        }
        clearSelfPendingIf(requestId);
        dispatch({ type: 'PIN_START_FAIL', error: { code: 'unknown', message: '' } });
      };

      const handleApprove = async function () {
        if (!job || job.state !== 'awaiting-builds' || state.approving) return;
        const builds = uniqueBuilds(job.pendingBuilds);
        if (builds.length === 0) return;
        dispatch({ type: 'APPROVAL_BEGIN' });
        const result = await postJson(globalThis.fetch, 'job/approve', { jobId: job.id, builds: builds });
        if (!alive.current) return;
        if (!result.ok) {
          dispatch({ type: 'APPROVAL_ERR', error: result.error });
          return;
        }
        const value = result.value;
        const next = value && typeof value === 'object' && value.job ? value.job : value;
        if (next && typeof next === 'object' && typeof next.id === 'string') {
          dispatch({ type: 'APPROVAL_OK', job: next });
        } else {
          dispatch({ type: 'APPROVAL_ERR', error: { code: 'unknown', message: '' } });
        }
      };

      const handleSelfRetry = function () {
        dispatch({ type: 'SELF_RETRY' });
        setSelfRetryNonce(function (n) { return n + 1; });
      };

      const actionButton = function (label, options) {
        const opts = options || {};
        return h('button', {
          key: opts.key,
          type: 'button',
          className: 'dshpu-btn' + (opts.primary ? ' dshpu-btnPrimary' : ''),
          disabled: opts.disabled === true,
          'aria-busy': opts.busy ? 'true' : undefined,
          'aria-label': opts.ariaLabel,
          title: opts.title,
          'data-dshpu-autofocus': opts.autofocus ? '' : undefined,
          onClick: opts.onClick,
        },
        opts.busy ? spinnerGlyph() : null,
        opts.icon ? opts.icon : null,
        h('span', null, label));
      };

      const fact = function (label, value) {
        return h('div', { className: 'dshpu-fact' }, h('dt', null, label), h('dd', null, value));
      };

      const errorBlock = function (label, error) {
        const value = error && typeof error === 'object' ? error : {};
        const raw = rawDetailOf(value);
        return h('div', { className: 'dshpu-stack' },
          h('div', { className: 'dshpu-sectionLabel' }, label),
          h('div', { className: 'dshpu-detail' }, raw !== '' ? raw : tr('errUnknown')),
          h('div', { className: 'dshpu-muted' }, tr('codeLabel', { code: value.code || 'unknown' })));
      };

      const buildDialogView = function () {
        if (!state.dialog) return null;
        const kind = state.dialog.kind;
        const body = [];
        const footer = [];

        if (kind === 'confirm') {
          const check = state.check;
          const expected = buildExpected(check);
          if (!expected) {
            return {
              title: tr('detailsErrorTitle'),
              titleError: true,
              closable: true,
              busy: false,
              body: [h('p', { key: 'body', className: 'dshpu-lead' }, tr('errGeneric'))],
              footer: [actionButton(tr('close'), {
                key: 'close', primary: true, autofocus: true,
                onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
              })],
              stateTag: 'invalid',
            };
          }
          const bundle = check.bundle || {};
          const target = check.target || {};
          const versionText = h('span', { className: 'dshpu-stack' },
            h('span', { className: 'dshpu-inline' },
              h('span', { className: 'dshpu-code' }, String(bundle.version || '')),
              h('span', { className: 'dshpu-arrow', 'aria-hidden': 'true' }, '→'),
              h('span', { className: 'dshpu-code' }, String(target.version || ''))));
          const commitText = h('span', { className: 'dshpu-stack' },
            h('span', null, h('code', { className: 'dshpu-code', title: target.commit }, shortCommit(target.commit))),
            h('span', { className: 'dshpu-muted' }, String(target.commit || '')));
          body.push(h('p', { key: 'intro', className: 'dshpu-lead' }, tr('confirmIntro')));
          body.push(h('dl', { key: 'facts', className: 'dshpu-facts' },
            fact(tr('packageLabel'), h('code', { className: 'dshpu-code' }, String(bundle.name || dialogName))),
            fact(tr('versionLabel'), versionText),
            fact(tr('targetCommitLabel'), commitText),
            fact(tr('stateLabel'), tr(bundle.enabled ? 'keepEnabled' : 'keepDisabled')),
            fact(tr('modeLabel'), tr(MODE_KEYS[expected.mode] || 'modeAtomic'))));
          const warningKey = expected.mode === 'migrate'
            ? 'migrateWarning'
            : (expected.mode === 'self' ? 'selfWarning' : 'atomicWarning');
          body.push(h('div', { key: 'warning', className: 'dshpu-note dshpu-noteWarn' }, tr(warningKey)));
          body.push(h('div', { key: 'restart', className: 'dshpu-note' }, tr('restartNotice')));
          if (state.starting) {
            body.push(h('div', { key: 'starting', className: 'dshpu-progress', role: 'status', 'aria-live': 'polite' },
              spinnerGlyph(), h('span', null, tr('startingUpdate'))));
          }
          footer.push(actionButton(tr('cancel'), {
            key: 'cancel',
            disabled: state.starting,
            autofocus: true,
            onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
          }));
          footer.push(actionButton(state.starting ? tr('startingUpdate') : tr('confirmUpdate'), {
            key: 'confirm',
            primary: true,
            disabled: state.starting || !expected,
            busy: state.starting,
            onClick: handleStart,
          }));
          return {
            title: tr('confirmTitle', { name: bundle.name || dialogName }),
            titleError: false,
            closable: !state.starting,
            busy: state.starting,
            body: body,
            footer: footer,
            stateTag: state.starting ? 'starting' : 'confirm',
          };
        }

        if (kind === 'pin') {
          const info = state.inspect && state.inspect.phase === 'ready' ? state.inspect.value : null;
          const pin = info && info.selfUnpinned === true ? info.pin : null;
          if (!pin || typeof pin.commit !== 'string' || typeof pin.version !== 'string') {
            return {
              title: tr('pinUnknownTitle'),
              titleError: true,
              closable: true,
              busy: false,
              body: [h('p', { key: 'body', className: 'dshpu-lead' }, tr('errInvalidState'))],
              footer: [actionButton(tr('close'), {
                key: 'close', primary: true, autofocus: true,
                onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
              })],
              stateTag: 'invalid',
            };
          }
          body.push(h('p', { key: 'intro', className: 'dshpu-lead' }, tr('pinConfirmIntro')));
          body.push(h('dl', { key: 'facts', className: 'dshpu-facts' },
            fact(tr('packageLabel'), h('code', { className: 'dshpu-code' }, SELF_NAME)),
            fact(tr('versionLabel'), h('code', { className: 'dshpu-code' }, String(pin.version))),
            fact(tr('pinCurrentCommitLabel'), h('span', { className: 'dshpu-stack' },
              h('code', { className: 'dshpu-code', title: pin.commit }, shortCommit(pin.commit)),
              h('span', { className: 'dshpu-muted' }, String(pin.commit))))));
          body.push(h('div', { key: 'warning', className: 'dshpu-note dshpu-noteWarn' }, tr('pinWarning')));
          if (state.pinError) {
            body.push(h('div', {
              key: 'error',
              className: 'dshpu-errorText',
              role: 'alert',
            }, diagnosticMessage(state.pinError, tr)));
          }
          if (state.starting) {
            body.push(h('div', { key: 'starting', className: 'dshpu-progress', role: 'status', 'aria-live': 'polite' },
              spinnerGlyph(), h('span', null, tr('pinStarting'))));
          }
          footer.push(actionButton(tr('cancel'), {
            key: 'cancel',
            disabled: state.starting,
            autofocus: true,
            onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
          }));
          footer.push(actionButton(state.starting ? tr('pinStarting') : tr('pinConfirmAction'), {
            key: 'confirm',
            primary: true,
            disabled: state.starting,
            busy: state.starting,
            onClick: handlePinStart,
          }));
          return {
            title: tr('pinConfirmTitle'),
            titleError: false,
            closable: !state.starting,
            busy: state.starting,
            body: body,
            footer: footer,
            stateTag: state.starting ? 'starting' : (state.pinError ? 'error' : 'confirm'),
          };
        }

        if (kind === 'details') {
          const startFailure = state.startError;
          const check = state.check;
          const problem = startFailure || check || { status: 'error', code: 'unknown', detail: '' };
          const blocked = !startFailure && problem.status === 'blocked';
          const headline = blocked
            ? tr(blockedMessageKey(problem.code))
            : tr(errorMessageKey(problem.code || 'unknown'));
          body.push(h('p', { key: 'headline', className: 'dshpu-lead' }, headline));
          const raw = rawDetailOf(problem);
          if (raw !== '') {
            body.push(h('div', { key: 'raw', className: 'dshpu-stack' },
              h('div', { className: 'dshpu-sectionLabel' }, tr('rawDetailLabel')),
              h('div', { className: 'dshpu-detail' }, raw)));
          }
          const requirements = blocked && problem.requirements && typeof problem.requirements === 'object'
            ? problem.requirements
            : null;
          if (requirements && Object.keys(requirements).length > 0) {
            const rows = Object.keys(requirements).sort().map(function (key) {
              return fact(h('code', { className: 'dshpu-code' }, key), String(requirements[key]));
            });
            body.push(h('div', { key: 'requirements', className: 'dshpu-stack' },
              h('div', { className: 'dshpu-sectionLabel' }, tr('requirementsLabel')),
              h('dl', { className: 'dshpu-facts' }, ...rows)));
          }
          if (blocked && problem.target && typeof problem.target === 'object' && problem.target.version) {
            body.push(h('dl', { key: 'target', className: 'dshpu-facts' },
              fact(tr('targetLabel'), tr('targetValue', {
                version: String(problem.target.version),
                commit: shortCommit(problem.target.commit),
              }))));
          }
          body.push(h('div', { key: 'code', className: 'dshpu-muted' },
            tr('codeLabel', { code: problem.code || 'unknown' })));
          footer.push(actionButton(tr('close'), {
            key: 'close', primary: true, autofocus: true,
            onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
          }));
          return {
            title: blocked
              ? tr('detailsBlockedTitle', { name: dialogName })
              : (startFailure ? tr('detailsStartTitle') : tr('detailsErrorTitle')),
            titleError: true,
            closable: true,
            busy: false,
            body: body,
            footer: footer,
            stateTag: problem.status === 'blocked' ? 'blocked' : 'error',
          };
        }

        if (kind === 'job') {
          if (!job) {
            return {
              title: tr('jobLostTitle'),
              titleError: true,
              closable: true,
              busy: false,
              body: [h('div', { key: 'missing', className: 'dshpu-note dshpu-noteWarn' }, tr('jobLostBody'))],
              footer: [actionButton(tr('done'), {
                key: 'done', primary: true, autofocus: true,
                onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
              })],
              stateTag: 'missing',
            };
          }
          if (state.jobMissing) {
            return {
              title: tr('jobLostTitle'),
              titleError: true,
              closable: true,
              busy: false,
              body: [
                h('div', { key: 'missing', className: 'dshpu-note dshpu-noteWarn' }, tr('jobLostBody')),
                h('div', { key: 'id', className: 'dshpu-muted' }, String(job.id || '')),
              ],
              footer: [actionButton(tr('done'), {
                key: 'done', primary: true, autofocus: true,
                onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
              })],
              stateTag: 'missing',
            };
          }
          if (job.state === 'running') {
            body.push(h('div', { key: 'phase', className: 'dshpu-progress', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
              spinnerGlyph(), h('span', null, phaseText(job, tr))));
            body.push(h('p', { key: 'target', className: 'dshpu-muted' },
              tr('jobTarget', { version: job.toVersion || '', commit: shortCommit(job.targetCommit) })));
            body.push(h('div', { key: 'warning', className: 'dshpu-note dshpu-noteWarn' }, tr('runningWarning')));
            if (state.jobNetError) {
              const raw = rawDetailOf(state.jobNetError);
              body.push(h('div', { key: 'network', className: 'dshpu-stack', role: 'alert' },
                h('div', { className: 'dshpu-errorText' }, tr('jobReconnectWarning')),
                raw !== '' ? h('div', { className: 'dshpu-muted' }, raw) : null));
            }
            return {
              title: tr('jobTitle', { name: dialogName }),
              titleError: false,
              closable: false,
              busy: true,
              body: body,
              footer: footer,
              stateTag: 'running',
            };
          }
          if (job.state === 'awaiting-builds') {
            const builds = uniqueBuilds(job.pendingBuilds);
            body.push(h('p', { key: 'intro', className: 'dshpu-lead' }, tr('approvalIntro')));
            if (job.rollback && job.rollback.attempted) {
              const rbVersion = job.rollback.version || job.installedVersion || job.fromVersion || '';
              const rbText = job.rollback.succeeded
                ? tr('approvalRollbackNote', { version: rbVersion })
                : tr('failedRollbackAttempt') + (job.rollback.detail ? ' ' + job.rollback.detail : '');
              body.push(h('div', {
                key: 'rollback',
                className: 'dshpu-note ' + (job.rollback.succeeded ? 'dshpu-noteWarn' : 'dshpu-noteError'),
              }, rbText));
            }
            if (builds.length > 0) {
              body.push(h('div', { key: 'scripts', className: 'dshpu-scripts' },
                h('div', { className: 'dshpu-sectionLabel' }, tr('approvalListLabel')),
                h('ul', null, builds.map(function (build) {
                  return h('li', { key: build }, h('code', { className: 'dshpu-code' }, build));
                }))));
            } else {
              body.push(h('div', { key: 'no-builds', className: 'dshpu-note dshpu-noteWarn' }, tr('approvalNone')));
            }
            body.push(h('div', { key: 'approval-warning', className: 'dshpu-note dshpu-noteWarn' }, tr('approvalWarning')));
            if (state.approvalError) {
              body.push(h('div', {
                key: 'approval-error', className: 'dshpu-errorText', role: 'alert',
              }, tr('approvalError', { message: diagnosticMessage(state.approvalError, tr) })));
            }
            footer.push(actionButton(tr('approvalNoApprove'), {
              key: 'defer',
              disabled: state.approving,
              autofocus: true,
              onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
            }));
            footer.push(actionButton(state.approving ? tr('approving') : tr('approvalApprove'), {
              key: 'approve',
              primary: true,
              disabled: state.approving || builds.length === 0,
              busy: state.approving,
              onClick: handleApprove,
            }));
            return {
              title: tr('approvalTitle'),
              titleError: false,
              closable: canCloseDialog(state),
              busy: false,
              body: body,
              footer: footer,
              stateTag: 'awaiting-builds',
            };
          }
          if (job.state === 'succeeded') {
            const version = job.installedVersion || job.toVersion || '';
            body.push(h('p', { key: 'lead', className: 'dshpu-lead' },
              tr('successBody', { name: dialogName, version: version })));
            body.push(h('dl', { key: 'facts', className: 'dshpu-facts' },
              fact(tr('versionLabel'), h('span', { className: 'dshpu-inline' },
                h('span', { className: 'dshpu-code' }, String(job.fromVersion || '')),
                h('span', { className: 'dshpu-arrow', 'aria-hidden': 'true' }, '→'),
                h('span', { className: 'dshpu-code' }, String(job.toVersion || version)))),
              fact(tr('targetCommitLabel'), h('code', { className: 'dshpu-code', title: job.targetCommit },
                shortCommit(job.targetCommit)))));
            if (job.mode === 'migrate') {
              body.push(h('div', { key: 'migrated', className: 'dshpu-note dshpu-noteSuccess' }, tr('successMigrated')));
            }
            body.push(h('div', {
              key: 'state',
              className: 'dshpu-note ' + (job.requiresRestart ? 'dshpu-noteWarn' : 'dshpu-noteSuccess'),
            }, tr(job.requiresRestart ? 'successRestart' : 'successActive')));
            footer.push(actionButton(tr('done'), {
              key: 'done', primary: true, autofocus: true,
              onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
            }));
            return {
              title: tr('successTitle'),
              titleError: false,
              closable: true,
              busy: false,
              body: body,
              footer: footer,
              stateTag: 'succeeded',
            };
          }
          if (job.state === 'failed') {
            const rb = job.rollback || null;
            const restored = !!(rb && rb.attempted === true && rb.succeeded === true);
            const preserved = !!(rb && rb.attempted === false && rb.succeeded === true);
            // Anything else cannot confirm the old copy is usable: a failed
            // restore attempt, an unexpected exception, or a missing report.
            const critical = !restored && !preserved;
            body.push(h('p', { key: 'lead', className: 'dshpu-lead' },
              tr('failedBody', { version: job.toVersion || '' })));
            if (critical) {
              body.push(h('div', { key: 'critical', className: 'dshpu-note dshpu-noteError', role: 'alert' },
                h('div', { className: 'dshpu-lead' }, tr('failedRollbackAttempt')),
                h('div', null, tr('failedCritical')),
                h('div', null, tr('failedCriticalMore'))));
            } else if (preserved) {
              const version = rb.version || job.installedVersion || job.fromVersion || '';
              body.push(h('div', { key: 'preserved', className: 'dshpu-note dshpu-noteWarn' },
                tr('failedPreserved', { version: version })));
            } else if (restored) {
              const version = rb.version || job.installedVersion || job.fromVersion || '';
              body.push(h('div', { key: 'restored', className: 'dshpu-note dshpu-noteWarn' },
                tr('failedRestored', { version: version })));
            } else {
              body.push(h('div', { key: 'no-rb', className: 'dshpu-note dshpu-noteWarn' },
                tr('failedNoRollback')));
            }
            if (job.error) body.push(h('div', { key: 'error' }, errorBlock(tr('errorLabel'), job.error)));
            if (rb && rb.detail) {
              body.push(h('div', { key: 'rollback-detail', className: 'dshpu-stack' },
                h('div', { className: 'dshpu-sectionLabel' }, tr('rollbackLabel')),
                h('div', { className: 'dshpu-detail' }, String(rb.detail))));
            }
            if (job.installedVersion) {
              body.push(h('dl', { key: 'installed', className: 'dshpu-facts' },
                fact(tr('installedVersionLabel'), h('code', { className: 'dshpu-code' }, 'v' + job.installedVersion))));
            }
            if (!critical) {
              body.push(h('div', { key: 'retry', className: 'dshpu-muted' }, tr('retryHint')));
            }
            footer.push(actionButton(tr('done'), {
              key: 'done', primary: true, autofocus: true,
              onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
            }));
            return {
              title: tr(critical ? 'failedCriticalTitle' : 'failedTitle'),
              titleError: true,
              closable: true,
              busy: false,
              body: body,
              footer: footer,
              stateTag: critical ? 'critical' : 'failed',
            };
          }
        }

        if (kind === 'self') {
          const record = state.selfRecord || state.selfPending || {};
          const status = state.selfStatus;
          const pinOperation = record.intent === 'pin';
          const pendingView = !status || status.status === 'in-progress';
          if (pendingView) {
            const exhausted = state.selfExhausted;
            if (pinOperation && record.fromVersion) {
              body.push(h('p', { key: 'body', className: 'dshpu-lead' },
                tr('pinPendingBody', {
                  name: SELF_NAME,
                  version: record.fromVersion,
                  commit: shortCommit(record.targetCommit),
                })));
            } else if (record.fromVersion && record.toVersion) {
              body.push(h('p', { key: 'body', className: 'dshpu-lead' },
                tr('selfPendingBody', {
                  name: SELF_NAME,
                  from: record.fromVersion,
                  to: record.toVersion,
                })));
            }
            if (status && status.installedVersion) {
              body.push(h('p', { key: 'observed', className: 'dshpu-muted' },
                tr('selfPendingObserved', { version: status.installedVersion })));
            }
            if (!exhausted) {
              body.push(h('div', { key: 'progress', className: 'dshpu-progress', role: 'status', 'aria-live': 'polite' },
                spinnerGlyph(), h('span', null, tr(pinOperation ? 'statusPinInProgress' : 'statusSelfInProgress'))));
            }
            if (state.selfNetError) {
              const raw = rawDetailOf(state.selfNetError);
              body.push(h('div', {
                key: 'network',
                className: 'dshpu-note ' + (exhausted ? 'dshpu-noteError' : 'dshpu-noteWarn'),
                role: 'alert',
              },
              h('div', null, tr(pinOperation
                ? (exhausted ? 'pinPendingExhausted' : 'pinPendingError')
                : (exhausted ? 'selfPendingExhausted' : 'selfPendingError'))),
              raw !== '' ? h('div', { className: 'dshpu-muted' }, raw) : null));
            }
            if (exhausted) {
              footer.push(actionButton(tr('selfHide'), {
                key: 'hide',
                onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
              }));
              footer.push(actionButton(tr('selfRetryStatus'), {
                key: 'retry',
                primary: true,
                autofocus: true,
                onClick: handleSelfRetry,
              }));
            } else {
              footer.push(actionButton(tr('selfHide'), {
                key: 'hide',
                primary: true,
                autofocus: true,
                onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
              }));
            }
            return {
              title: tr(pinOperation ? 'pinPendingTitle' : 'selfPendingTitle'),
              titleError: false,
              closable: true,
              busy: false,
              body: body,
              footer: footer,
              stateTag: exhausted ? 'exhausted' : 'in-progress',
            };
          }
          if (status.status === 'succeeded') {
            if (pinOperation) {
              body.push(h('p', { key: 'body', className: 'dshpu-lead' },
                tr('pinSuccessBody', {
                  name: SELF_NAME,
                  version: status.installedVersion || record.toVersion || '',
                  commit: shortCommit(record.targetCommit),
                })));
              body.push(h('div', {
                key: 'state',
                className: 'dshpu-note ' + (status.requiresRestart ? 'dshpu-noteWarn' : 'dshpu-noteSuccess'),
              }, tr(status.requiresRestart ? 'pinSuccessRestart' : 'pinSuccessActive')));
            } else {
              body.push(h('p', { key: 'body', className: 'dshpu-lead' },
                tr('selfSuccessBody', { name: SELF_NAME, version: status.installedVersion })));
              body.push(h('div', {
                key: 'state',
                className: 'dshpu-note ' + (status.requiresRestart ? 'dshpu-noteWarn' : 'dshpu-noteSuccess'),
              }, tr(status.requiresRestart ? 'selfSuccessRestart' : 'selfSuccessActive')));
            }
            footer.push(actionButton(tr('done'), {
              key: 'done', primary: true, autofocus: true,
              onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
            }));
            return {
              title: tr(pinOperation ? 'pinSuccessTitle' : 'selfSuccessTitle'),
              titleError: false,
              closable: true,
              busy: false,
              body: body,
              footer: footer,
              stateTag: 'succeeded',
            };
          }
          if (status.status === 'rolled-back') {
            body.push(h('p', { key: 'body', className: 'dshpu-lead' },
              tr(pinOperation ? 'pinRollbackBody' : 'selfRollbackBody', { version: status.installedVersion })));
            footer.push(actionButton(tr('done'), {
              key: 'done', primary: true, autofocus: true,
              onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
            }));
            return {
              title: tr(pinOperation ? 'pinRollbackTitle' : 'selfRollbackTitle'),
              titleError: false,
              closable: true,
              busy: false,
              body: body,
              footer: footer,
              stateTag: 'rolled-back',
            };
          }
          body.push(h('p', { key: 'body', className: 'dshpu-lead' }, tr(pinOperation ? 'pinUnknownBody' : 'selfUnknownBody')));
          if (status.installedVersion) {
            body.push(h('p', { key: 'observed', className: 'dshpu-muted' },
              tr('selfPendingObserved', { version: status.installedVersion })));
          }
          footer.push(actionButton(tr('done'), {
            key: 'done', primary: true, autofocus: true,
            onClick: function () { dispatch({ type: 'DIALOG_CLOSE' }); },
          }));
          return {
            title: tr(pinOperation ? 'pinUnknownTitle' : 'selfUnknownTitle'),
            titleError: true,
            closable: true,
            busy: false,
            body: body,
            footer: footer,
            stateTag: 'unknown',
          };
        }

        return null;
      };

      const nativeButton = function (label, options) {
        const opts = options || {};
        const children = [];
        if (opts.busy) children.push(h(StateDot, { key: 'busy', state: 'ongoing', size: 13 }));
        children.push(h('span', { key: 'label' }, label));
        return h(Button, {
          key: opts.key,
          variant: opts.primary ? 'primary' : 'outline',
          size: 'md',
          className: opts.wide ? 'dshpu-wide' : undefined,
          disabled: opts.disabled === true,
          'aria-label': opts.ariaLabel,
          onClick: opts.onClick,
        }, ...children);
      };

      const versionsNode = function (from, to) {
        return h('div', { className: 'dshpu-updateVersions' },
          h('span', { className: 'dshpu-versionNumber', 'data-old': '' }, String(from || '')),
          h(IconChevronRightOutlineRegular, { size: 14, 'aria-hidden': 'true' }),
          h('span', { className: 'dshpu-versionNumber' }, String(to || '')));
      };

      const factNode = function (label, value) {
        return h('dl', { className: 'dshpu-versionFact' },
          h('dt', null, label),
          h('dd', null, value));
      };

      const textNode = function (text) {
        return h('p', { className: 'dshpu-updateText' }, text);
      };

      const outcomeNode = function (tone, title, detail) {
        return h('div', { className: 'dshpu-updateOutcome', role: 'status' },
          h('span', { className: 'dshpu-versionGlyph', 'data-tone': tone, 'aria-hidden': 'true' }, outcomeGlyph(tone)),
          h('span', { className: 'dshpu-versionSummaryText' },
            h('span', { className: 'dshpu-versionSummaryTitle' }, title),
            detail ? h('span', { className: 'dshpu-versionSummarySub' }, detail) : null));
      };

      const stepGlyph = function (stepState) {
        if (stepState === 'done') return h(IconCheckOutlineRegular, { size: 12, 'aria-hidden': 'true' });
        if (stepState === 'failed') return h(IconCloseOutlineRegular, { size: 12, 'aria-hidden': 'true' });
        if (stepState === 'unknown') return null;
        return h(StateDot, { state: 'ongoing', size: 12 });
      };

      const stepsNode = function (job) {
        const steps = [];
        if (job) {
          const from = job.fromVersion || '';
          const to = job.toVersion || '';
          const source = sourceLabelOf(job.targetSpec || '');
          const phase = job.phase;
          const status = job.state;
          const running = status === 'running';
          const preparing = running && phase === 'preparing';
          const removing = running && phase === 'removing';
          const installing = running && (phase === 'installing' || phase === 'verifying');
          const restoring = running && phase === 'restoring';
          const add = function (label, stepState) { steps.push({ label: label, state: stepState }); };
          add(tr('stepChecking', { version: to }), preparing ? 'running' : 'done');
          if (!preparing) {
            add(tr('stepRemoving', { version: from }), removing ? 'running' : 'done');
            if (!removing) {
              if (restoring) {
                add(tr('stepInstalling', { version: to, source: source }), 'failed');
                add(tr('stepRestoring', { version: from }), 'running');
              } else if (installing) {
                add(tr('stepInstalling', { version: to, source: source }), 'running');
              } else if (status === 'awaiting-builds' || phase === 'waiting-approval') {
                add(tr('stepInstalling', { version: to, source: source }), 'failed');
                if (job.rollback && job.rollback.succeeded === true) add(tr('stepRestoring', { version: from }), 'done');
              } else if (status === 'succeeded') {
                add(tr('stepInstalling', { version: to, source: source }), 'done');
              } else if (status === 'failed') {
                add(tr('stepInstalling', { version: to, source: source }), 'failed');
                if (job.rollback && job.rollback.attempted === true) {
                  add(tr('stepRestoring', { version: from }), job.rollback.succeeded === true ? 'done' : 'failed');
                }
              }
            }
          }
        }
        return h('ol', { className: 'dshpu-updateSteps' },
          ...steps.map(function (step, index) {
            return h('li', { key: index, className: 'dshpu-updateStep', 'data-state': step.state },
              h('span', { className: 'dshpu-updateStepDot', 'aria-hidden': 'true' }, stepGlyph(step.state)),
              h('span', null, step.label));
          }));
      };

      const approvalNode = function (job) {
        const builds = uniqueBuilds(job.pendingBuilds);
        const children = [
          h('h3', { key: 'title', className: 'dshpu-approvalTitle' }, tr('approvalTitle')),
          h('p', { key: 'intro', className: 'dshpu-approvalText' }, builds.length > 0 ? tr('approvalIntro') : tr('approvalNone')),
        ];
        if (builds.length > 0) {
          children.push(h('ul', { key: 'list', className: 'dshpu-approvalList', 'aria-label': tr('approvalListLabel') },
            ...builds.map(function (name) { return h('li', { key: name }, h('code', null, name)); })));
          children.push(h('p', { key: 'caution', className: 'dshpu-approvalCaution' }, tr('approvalWarning')));
        }
        if (job.rollback && job.rollback.succeeded === true && typeof job.rollback.version === 'string') {
          children.push(h('p', { key: 'rollback', className: 'dshpu-approvalText' },
            tr('approvalRollbackNote', { version: job.rollback.version })));
        }
        if (state.approvalError) {
          children.push(h('p', { key: 'error', className: 'dshpu-approvalError', role: 'alert' },
            tr('approvalError', { message: diagnosticMessage(state.approvalError, tr) })));
        }
        if (builds.length > 0) {
          children.push(h('div', { key: 'button', className: 'dshpu-approvalAction' },
            nativeButton(state.approving ? tr('approving') : tr('approvalApprove'), {
              primary: true, wide: true, busy: state.approving === true,
              disabled: state.approving === true, onClick: handleApprove,
            })));
        }
        return h('section', { className: 'dshpu-approval', role: 'group', 'aria-label': tr('approvalTitle') }, ...children);
      };

      const closeDialog = function () {
        if (canCloseDialog(stateRef.current)) dispatch({ type: 'DIALOG_CLOSE' });
      };

      const buildNativeDialog = function () {
        if (!state.dialog) return null;
        const kind = state.dialog.kind;
        if (kind === 'confirm') {
          const expected = buildExpected(state.check);
          if (!expected) {
            return {
              title: tr('detailsErrorTitle'), stateTag: 'error',
              body: [outcomeNode('error', tr('detailsErrorTitle'), tr('errGeneric'))],
              footer: [nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog })],
            };
          }
          if (state.starting) {
            return {
              title: tr('updateTitle', { name: dialogName }), stateTag: 'running',
              body: [h('ol', { className: 'dshpu-updateSteps' },
                h('li', { className: 'dshpu-updateStep', 'data-state': 'running' },
                  h('span', { className: 'dshpu-updateStepDot', 'aria-hidden': 'true' }, stepGlyph('running')),
                  h('span', null, tr('stepChecking', { version: expected.targetVersion }))))],
              footer: [nativeButton(tr('updateRunning'), { disabled: true })],
            };
          }
          const body = [
            versionsNode(expected.fromVersion, expected.targetVersion),
            factNode(tr('updateSource'), sourceLabelOf(expected.spec)),
            textNode(tr('updateDescription', { from: expected.fromVersion, to: expected.targetVersion })),
          ];
          const note = expected.mode === 'migrate' ? tr('migrateWarning') : (expected.mode === 'self' ? tr('selfWarning') : '');
          if (note !== '') body.push(textNode(note));
          return {
            title: tr('updateTitle', { name: dialogName }), stateTag: 'confirm', body,
            footer: [
              nativeButton(tr('cancel'), { key: 'cancel', onClick: closeDialog }),
              nativeButton(tr('update'), { key: 'run', primary: true, onClick: handleStart }),
            ],
          };
        }
        if (kind === 'pin') {
          const info = state.inspect.phase === 'ready' ? state.inspect.value : null;
          const pin = info && info.selfUnpinned === true ? info.pin : null;
          if (!pin) {
            return {
              title: tr('pinConfirmTitle'), stateTag: 'error',
              body: [outcomeNode('error', tr('pinConfirmTitle'), tr('errOldCommitUnavailable'))],
              footer: [nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog })],
            };
          }
          const body = [
            versionsNode(pin.version, pin.version),
            factNode(tr('pinCurrentCommitLabel'), shortCommit(pin.commit)),
            textNode(tr('pinConfirmIntro')),
            textNode(tr('pinWarning')),
          ];
          return {
            title: tr('pinConfirmTitle'), stateTag: state.starting ? 'running' : 'confirm', body,
            footer: [
              nativeButton(tr('cancel'), { key: 'cancel', disabled: state.starting, onClick: closeDialog }),
              nativeButton(state.starting ? tr('pinStarting') : tr('pinConfirmAction'), {
                key: 'pin', primary: true, disabled: state.starting, busy: state.starting, onClick: handlePinStart,
              }),
            ],
          };
        }
        if (kind === 'details') {
          if (state.startError) {
            return {
              title: tr('detailsStartTitle'), stateTag: 'error',
              body: [outcomeNode('error', tr('detailsStartTitle'), diagnosticMessage(state.startError, tr))],
              footer: [nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog })],
            };
          }
          const check = state.check;
          if (check && check.status === 'blocked') {
            return {
              title: tr('detailsBlockedTitle', { name: dialogName }), stateTag: 'blocked',
              body: [outcomeNode('warn', tr('statusBlocked'), blockedSummary(tr, check))],
              footer: [nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog })],
            };
          }
          const reason = check && check.status === 'error'
            ? (check.detail || check.message || tr(errorMessageKey(check.code)))
            : tr('errUnknown');
          return {
            title: tr('detailsErrorTitle'), stateTag: 'error',
            body: [outcomeNode('error', tr('detailsErrorTitle'), reason)],
            footer: [nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog })],
          };
        }
        if (kind === 'job') {
          const job = state.job;
          if (!job || state.jobMissing) {
            return {
              title: tr('updateTitle', { name: dialogName }), stateTag: 'error',
              body: [outcomeNode('error', tr('jobLostTitle'), tr('jobLostBody'))],
              footer: [nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog })],
            };
          }
          if (job.state === 'running' || job.state === 'awaiting-builds') {
            const body = [];
            if (job.state === 'awaiting-builds') body.push(approvalNode(job));
            else if (state.jobNetError) body.push(textNode(tr('jobReconnectWarning') + ' ' + diagnosticMessage(state.jobNetError, tr)));
            body.push(stepsNode(job));
            return {
              title: tr('updateTitle', { name: dialogName }),
              stateTag: job.state === 'awaiting-builds' ? 'awaiting-builds' : 'running',
              body,
              footer: [nativeButton(tr('updateRunning'), { disabled: true })],
            };
          }
          if (job.state === 'succeeded') {
            const version = job.installedVersion || job.toVersion || '';
            const detail = job.requiresRestart
              ? tr('updateRestart', { version: version })
              : tr('updateDoneDetail');
            const body = [
              outcomeNode(job.requiresRestart ? 'warn' : 'success', tr('updateDone', { version: version }), detail),
              stepsNode(job),
            ];
            if (job.mode === 'migrate') body.push(textNode(tr('successMigrated')));
            return {
              title: tr('updateTitle', { name: dialogName }), stateTag: 'succeeded', body,
              footer: [nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog })],
            };
          }
          const rb = job.rollback || null;
          let title = tr('updateBroken');
          let detail = tr('updateBrokenDetail', {
            from: job.fromVersion || '', to: job.toVersion || '', name: dialogName,
          });
          if (rb && rb.attempted === true && rb.succeeded === true) {
            const version = rb.version || job.installedVersion || job.fromVersion || '';
            title = tr('updateRestored', { version: version });
            detail = tr('updateRestoredDetail', { to: job.toVersion || '', from: job.fromVersion || '' });
            if (job.error && job.error.code && job.error.code !== 'operation-error' && job.error.code !== 'install-failed') {
              detail += ' ' + diagnosticMessage(job.error, tr);
            }
          } else if (rb && rb.attempted === false && rb.succeeded === true) {
            title = tr('updateKept', { version: job.toVersion || '' });
            detail = tr('updateKeptDetail', {
              from: job.fromVersion || '',
              reason: job.error ? diagnosticMessage(job.error, tr) : tr('errUnknown'),
            });
          } else if (job.error) {
            detail += ' ' + diagnosticMessage(job.error, tr);
          }
          return {
            title: tr('updateTitle', { name: dialogName }), stateTag: 'failed',
            body: [outcomeNode('error', title, detail), stepsNode(job)],
            footer: [nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog })],
          };
        }
        if (kind === 'self') {
          const record = state.selfRecord || state.selfPending || {};
          const status = state.selfStatus;
          const pinOperation = record.intent === 'pin';
          const panelTitle = tr('updateTitle', { name: dialogName || SELF_NAME });
          const body = [];
          const footer = [];
          if (!status) {
            const text = pinOperation
              ? tr('pinPendingBody', {
                name: SELF_NAME, version: record.fromVersion || '', commit: shortCommit(record.targetCommit || ''),
              })
              : tr('selfPendingBody', { name: SELF_NAME, from: record.fromVersion || '', to: record.toVersion || '' });
            body.push(textNode(text));
            if (state.selfNetError) {
              body.push(textNode((pinOperation ? tr('pinPendingError') : tr('selfPendingError'))
                + ' ' + diagnosticMessage(state.selfNetError, tr)));
            }
            if (state.selfExhausted) {
              body.push(textNode(pinOperation ? tr('pinPendingExhausted') : tr('selfPendingExhausted')));
            }
            footer.push(nativeButton(state.selfExhausted ? tr('updateFinish') : tr('selfHide'), {
              key: 'hide', primary: state.selfExhausted === true, onClick: closeDialog,
            }));
            if (state.selfExhausted) {
              footer.push(nativeButton(tr('selfRetryStatus'), { key: 'retry', onClick: handleSelfRetry }));
            }
            return {
              title: panelTitle, stateTag: state.selfExhausted ? 'exhausted' : 'in-progress',
              body, footer,
            };
          }
          if (status.status === 'succeeded') {
            if (pinOperation) {
              body.push(outcomeNode(status.requiresRestart ? 'warn' : 'success',
                tr('pinSuccessTitle'),
                tr('pinSuccessBody', {
                  name: SELF_NAME,
                  version: status.installedVersion || record.fromVersion || '',
                  commit: shortCommit(record.targetCommit || ''),
                })));
              body.push(textNode(status.requiresRestart ? tr('pinSuccessRestart') : tr('pinSuccessActive')));
            } else {
              const version = status.installedVersion || '';
              body.push(outcomeNode(status.requiresRestart ? 'warn' : 'success',
                tr('updateDone', { version: version }),
                status.requiresRestart ? tr('updateRestart', { version: version }) : tr('updateDoneDetail')));
            }
            footer.push(nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog }));
          } else if (status.status === 'rolled-back') {
            if (pinOperation) {
              body.push(outcomeNode('error', tr('pinRollbackTitle'),
                tr('pinRollbackBody', { version: status.installedVersion || record.fromVersion || '' })));
            } else {
              const version = status.installedVersion || '';
              body.push(outcomeNode('error', tr('updateRestored', { version: version }),
                tr('selfRollbackBody', { version: version })));
            }
            footer.push(nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog }));
          } else if (status.status === 'unknown') {
            body.push(outcomeNode('error',
              pinOperation ? tr('pinUnknownTitle') : tr('updateLost'),
              pinOperation ? tr('pinUnknownBody') : tr('selfUnknownBody')));
            footer.push(nativeButton(tr('updateFinish'), { primary: true, onClick: closeDialog }));
          } else {
            const text = pinOperation
              ? tr('pinPendingBody', {
                name: SELF_NAME, version: record.fromVersion || '', commit: shortCommit(record.targetCommit || ''),
              })
              : tr('selfPendingBody', { name: SELF_NAME, from: record.fromVersion || '', to: record.toVersion || '' });
            body.push(textNode(text));
            footer.push(nativeButton(tr('selfHide'), { onClick: closeDialog }));
          }
          return { title: panelTitle, stateTag: status.status, body, footer };
        }
        return null;
      };

      const viewState = headerViewState(state);
      const descriptor = headerDescriptor(viewState);
      const statusText = tr(descriptor.key, descriptor.params);
      const checking = !!state.check && state.check.status === 'checking';
      const jobBusy = hasActiveJob(state);
      const selfBusy = !!state.selfPending;
      const pinPending = selfBusy && state.selfPending.intent === 'pin';
      const modalOpen = state.dialog !== null;
      const canCheck = !checking && !state.starting && !jobBusy && !selfBusy && !modalOpen;
      const info = state.inspect.phase === 'ready' ? state.inspect.value : null;
      const inspectFailed = state.inspect.phase === 'failed';
      const managerUnavailable = !!info && info.supported !== true && info.code === 'manager-unavailable';
      const inspectProblem = inspectFailed || managerUnavailable
        || (!!info && info.supported !== true && info.code === 'unknown');
      const selfUnpinned = !!info && info.selfUnpinned === true;
      const supported = isSupportedBundleInfo(info);
      const showControls = inspectProblem || supported || selfUnpinned;
      const available = !!state.check && state.check.status === 'update-available' && !!state.check.target;
      const canUpdate = canCheck && available && buildExpected(state.check) !== null;
      const updateLabel = available ? tr('updateTo', { version: state.check.target.version }) : tr('update');
      const updateAria = available ? tr('updateAria', { name: name, version: state.check.target.version }) : updateLabel;

      let content = null;
      let hintNode = null;
      if (showControls) {
        const pin = info && info.selfUnpinned && info.pin && typeof info.pin === 'object'
          && typeof info.pin.commit === 'string' && /^[0-9a-f]{40}$/i.test(info.pin.commit)
          && typeof info.pin.version === 'string' && info.pin.version !== ''
          ? info.pin
          : null;
        let hintTone = 'neutral';
        let hintBusy = false;
        let hintText = '';
        if (inspectProblem) {
          hintTone = 'error';
          hintText = managerUnavailable ? tr('errManagerUnavailable') : tr('inspectFailed');
          if (state.inspect && state.inspect.error) {
            hintText += ' — ' + diagnosticMessage(state.inspect.error, tr);
          }
        } else if (selfUnpinned) {
          if (pinPending) {
            hintTone = descriptor.tone;
            hintBusy = descriptor.key === 'statusPinInProgress' || descriptor.key === 'statusSelfInProgress';
            hintText = statusText;
            if (state.pinError) hintText += ' — ' + diagnosticMessage(state.pinError, tr);
            else if (state.selfNetError) hintText += ' — ' + diagnosticMessage(state.selfNetError, tr);
          } else if (pin) {
            hintTone = 'warn';
            hintText = tr('pinHint', { version: pin.version });
          } else {
            hintTone = 'error';
            hintText = tr('selfUnpinned');
          }
        } else if (supported) {
          const key = descriptor.key;
          hintTone = descriptor.tone;
          hintText = statusText;
          if (key === 'statusChecking') {
            hintTone = 'info';
            hintBusy = true;
            hintText = tr('statusChecking');
          } else if (key === 'statusUpdateAvailable') {
            hintText = tr('statusUpdateAvailable', { version: state.check.target.version });
            if (state.check && state.check.target && state.check.target.commit) {
              hintText += ' · ' + tr('versionsTargetCommit', { commit: shortCommit(state.check.target.commit) });
            }
          } else if (key === 'statusUpToDate') {
            hintText = tr('statusUpToDate');
            if (state.check && state.check.checkedAt) {
              hintText += ' · ' + tr('versionsCheckedAt', { time: clockText(state.check.checkedAt) });
            }
          } else if (key === 'statusBlocked') {
            const reason = blockedSummary(tr, state.check);
            if (reason !== '') hintText += ' — ' + reason;
          } else if (key === 'statusCheckError') {
            const reason = state.check && (state.check.detail || state.check.message)
              ? (state.check.detail || state.check.message)
              : '';
            if (reason !== '') hintText += ' — ' + reason;
          } else if (key !== 'idle') {
            let reason = '';
            if (key === 'statusStartError') {
              if (state.startError) reason = diagnosticMessage(state.startError, tr);
            } else if (key === 'statusJobFailed' || key === 'statusJobFailedRestore'
              || key === 'statusJobFailedPreserved' || key === 'statusCritical' || key === 'statusJobUnknown') {
              if (state.job && state.job.error) reason = diagnosticMessage(state.job.error, tr);
              else if (state.job && state.job.rollback && state.job.rollback.detail) reason = state.job.rollback.detail;
            } else if (key === 'statusSelfUnreachable' || key === 'statusPinUnreachable') {
              if (state.selfNetError) reason = diagnosticMessage(state.selfNetError, tr);
              else if (state.pinError) reason = diagnosticMessage(state.pinError, tr);
            }
            if (reason !== '') hintText += ' — ' + reason;
            hintBusy = key === 'statusStarting' || key === 'statusJobRunning' || key === 'statusSelfInProgress';
          }
        }

        const hintIdentity = hintText === ''
          ? ''
          : [
            hintText,
            hintTone,
            hintBusy ? 'busy' : 'idle',
            Number(state.checkEpoch) || 0,
            state.check && state.check.checkedAt || '',
            state.inspect && state.inspect.phase || '',
            state.job && state.job.id || '',
            state.job && state.job.state || '',
            state.job && state.job.phase || '',
            state.selfPending && state.selfPending.requestId || '',
            state.selfStatus && state.selfStatus.status || '',
            state.selfStatus && state.selfStatus.installedVersion || '',
            state.startError && state.startError.code || '',
            state.selfNetError && state.selfNetError.code || '',
            state.pinError && state.pinError.code || '',
          ].join('|');
        hintNode = hintText !== ''
          ? h(NativeHint, {
            identity: hintIdentity,
            tone: hintTone,
            busy: hintBusy,
            text: hintText,
            tr: tr,
          })
          : null;
        const describedBy = hintNode !== null ? 'dshpu-hint' : undefined;
        const checkDisabled = (selfUnpinned && !inspectProblem) || !canCheck;
        const checkButton = h(Button, {
          variant: 'outline',
          size: 'md',
          icon: checking
            ? h(StateDot, { state: 'ongoing', size: 13 })
            : h(IconRefreshOutlineRegular, { size: 13, 'aria-hidden': 'true' }),
          disabled: checkDisabled,
          title: tr('check'),
          'aria-label': tr('check'),
          'aria-describedby': describedBy,
          onClick: handleCheck,
        }, tr('check'));
        let secondary = null;
        if (selfUnpinned) {
          if (pin) {
            secondary = h(Button, {
              variant: 'primary',
              size: 'md',
              icon: h(IconArrowBigUpOutlineRegular, { size: 13, 'aria-hidden': 'true' }),
              disabled: state.starting || selfBusy || jobBusy || modalOpen,
              title: tr('pinAction'),
              'aria-label': tr('pinAction'),
              'aria-describedby': describedBy,
              onClick: function () { dispatch({ type: 'DIALOG_OPEN_PIN' }); },
            }, tr('pinAction'));
          }
        } else if (available) {
          secondary = h(Button, {
            variant: 'primary',
            size: 'md',
            icon: h(IconArrowBigUpOutlineRegular, { size: 13, 'aria-hidden': 'true' }),
            disabled: !canUpdate,
            title: updateAria,
            'aria-label': updateAria,
            'aria-describedby': describedBy,
            onClick: function () { dispatch({ type: 'DIALOG_OPEN_CONFIRM' }); },
          }, updateLabel);
        }
        content = h('div', {
          className: 'dshpu-nativeActions',
          'data-dshpu-root': '',
          'data-state': selfUnpinned ? (pinPending ? 'pin-pending' : 'self-unpinned') : descriptor.key,
        }, checkButton, secondary);
      }

      const headerTarget = state.activeName !== null && state.detailTarget && state.detailTarget.isConnected
        ? state.detailTarget
        : null;
      const headerPortal = content !== null && headerTarget !== null
        ? ReactDOM.createPortal(content, headerTarget)
        : null;
      const hintDestination = typeof document !== 'undefined' && document.body ? document.body : null;
      const hintLayer = hintNode !== null && headerTarget !== null
        && state.dialog === null && hintDestination !== null
        ? ReactDOM.createPortal(h('div', {
          className: 'dshpu-hintLayer',
          'data-dshpu-hint-layer': '',
        }, hintNode), hintDestination)
        : null;
      const dialogView = buildNativeDialog();
      const modalNode = dialogView
        ? h(Modal, {
          open: true,
          onClose: closeDialog,
          title: dialogView.title,
          closeLabel: tr('close'),
          className: 'dshpu-nativeDialog',
          contentClassName: 'dshpu-nativeDialogContent',
          footer: dialogView.footer && dialogView.footer.length > 0
            ? h(React.Fragment, null, ...dialogView.footer)
            : undefined,
        }, h('div', {
          className: 'dshpu-updateBody',
          'data-plugin-update': dialogView.stateTag,
        }, ...dialogView.body))
        : null;
      return h(React.Fragment, null, headerPortal, hintLayer, modalNode);
    }

    function PluginUpdaterActions(props) {
      const subject = props && props.subject;
      const valid = isUpdaterDetailSubject(subject);
      const name = valid ? subject.pkg.name : '';
      const hostRef = React.useRef(null);
      React.useEffect(function () {
        const target = hostRef.current;
        if (!valid || name === '' || !target) return undefined;
        UPDATER_STORE.dispatch({ type: 'DETAIL_MOUNT', name: name, target: target });
        return function () {
          UPDATER_STORE.dispatch({ type: 'DETAIL_UNMOUNT', name: name, target: target });
        };
      }, [name, valid]);
      if (!valid) return null;
      return h('div', {
        ref: hostRef,
        style: { display: 'contents' },
        'data-dshpu-portal-host': '',
      });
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
          const dispose = ctx.remote.$on('plugin-manager/changed', notifyManagerChanges);
          return function () { if (typeof dispose === 'function') dispose(); };
        }, 'dsh-plugin-updater: plugin-manager changes');
      }
      ctx.slots.inject('plugins.detail.actions', function () {
        return ctx.slots.register({
          name: 'plugins.detail.actions',
          id: ENTRY_ID,
          order: 0,
          locale: NS,
        }, PluginUpdaterActions);
      });
      ctx.slots.inject('shell.overlay', function () {
        return ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-plugin-updater-overlay',
          locale: NS,
        }, UpdaterOverlay);
      });
    }

    exports.apply = apply;
    exports.inject = inject;
    Object.defineProperty(exports, '__test', {
      enumerable: false,
      value: {
        NS: NS,
        ENTRY_ID: ENTRY_ID,
        API_PREFIX: API_PREFIX,
        SELF_NAME: SELF_NAME,
        SELF_PENDING_KEY: SELF_PENDING_KEY,
        HINT_INFO_MS: HINT_INFO_MS,
        HINT_WARN_MS: HINT_WARN_MS,
        AUTO_CHECK_TTL_MS: AUTO_CHECK_TTL_MS,
        AUTO_CHECK_CACHE: AUTO_CHECK_CACHE,
        UPDATER_STORE: UPDATER_STORE,
        DIALOG_TITLE_ID: DIALOG_TITLE_ID,
        SELF_POLL_MAX_ATTEMPTS: SELF_POLL_MAX_ATTEMPTS,
        EN: EN,
        ZH: ZH,
        CSS: CSS,
        BLOCKED_KEYS: BLOCKED_KEYS,
        ERROR_KEYS: ERROR_KEYS,
        MODE_KEYS: MODE_KEYS,
        PHASE_KEYS: PHASE_KEYS,
        postJson: postJson,
        normalizeCheckResult: normalizeCheckResult,
        normalizeSelfStatus: normalizeSelfStatus,
        isSelfTerminal: isSelfTerminal,
        buildExpected: buildExpected,
        uniqueBuilds: uniqueBuilds,
        shortCommit: shortCommit,
        selfPendingFromExpected: selfPendingFromExpected,
        selfPinPending: selfPinPending,
        loadSelfPending: loadSelfPending,
        saveSelfPending: saveSelfPending,
        clearSelfPendingIf: clearSelfPendingIf,
        createAutoCheckCache: createAutoCheckCache,
        isSupportedBundleInfo: isSupportedBundleInfo,
        isUpdaterDetailSubject: isUpdaterDetailSubject,
        checkCacheKey: checkCacheKey,
        subscribeManagerChanges: subscribeManagerChanges,
        notifyManagerChanges: notifyManagerChanges,
        makeInitialState: makeInitialState,
        initUpdaterState: initUpdaterState,
        reducer: reducer,
        isJobActive: isJobActive,
        hasActiveJob: hasActiveJob,
        canCloseDialog: canCloseDialog,
        alignPendingWithJob: alignPendingWithJob,
        pendingMatchesJob: pendingMatchesJob,
        chooseHeaderLayout: chooseHeaderLayout,
        headerDescriptor: headerDescriptor,
        headerViewState: headerViewState,
        statusIdentity: statusIdentity,
        canDismissStatus: canDismissStatus,
        showsDismissStatus: showsDismissStatus,
        isStatusBusy: isStatusBusy,
        isStatusDismissed: isStatusDismissed,
        dialogFocusKey: dialogFocusKey,
        blockedMessageKey: blockedMessageKey,
        errorMessageKey: errorMessageKey,
        rawDetailOf: rawDetailOf,
        diagnosticMessage: diagnosticMessage,
        translate: translate,
        phaseText: phaseText,
        getFocusable: getFocusable,
      },
    });
    return module.exports;
  },
});
