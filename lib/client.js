/**
 * dsh-plugin-updater — browser half.
 *
 * Classic DSH client bundle. It contributes actions, a first-screen warning
 * strip and an inline status section to the Plugin Manager's detail page,
 * plus the frame-wide overlay that owns update dialogs and the one native
 * Toast for a manual up-to-date check. Opening a supported bundle checks for updates
 * automatically (with a short-lived in-memory result cache), and the buttons
 * run the same updateBundle-backed confirmation, progress, rollback and
 * build-approval flow for GitHub sources. No Harness Client package is
 * imported outside the public UI primitives.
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
    const Toast = UI.Toast;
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
      updateOutput: 'View installation output',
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
      sectionTitle: 'GitHub updates',
      sectionBlockedTitle: 'A newer version cannot be installed',
      sectionCurrentToTarget: 'Current {from} → {to}',
      currentVersionLabel: 'Current version',
      targetVersionLabel: 'Target version',
      codeFieldLabel: 'Code',
      retrying: 'Retrying…',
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
      updateOutput: '查看安装输出',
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
      sectionTitle: 'GitHub 更新',
      sectionBlockedTitle: '发现新版本，但当前无法更新',
      sectionCurrentToTarget: '当前 {from} → {to}',
      currentVersionLabel: '当前版本',
      targetVersionLabel: '目标版本',
      codeFieldLabel: '代码',
      retrying: '正在重试…',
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
    let checkRunner = null;

    /**
     * Run update checks independently of the mounted plugin detail. Each
     * installed-bundle identity owns at most one request; completed answers
     * (including typed errors) are cached for the same identity and only
     * dispatched when that plugin is the active detail.
     */
    function createCheckRunner(options) {
      const dispatch = options.dispatch;
      const cache = options.cache;
      const post = options.post;
      const now = typeof options.now === 'function' ? options.now : function () { return Date.now(); };
      const tasks = new Map();
      let generation = 0;

      function isRunning(key) {
        const task = tasks.get(key);
        return !!task && task.generation === generation && !task.controller.signal.aborted;
      }

      function start(input) {
        const name = input && typeof input.name === 'string' ? input.name : '';
        const key = input && typeof input.key === 'string' ? input.key : '';
        if (name === '' || key === '' || isRunning(key)) return false;
        const task = { generation: generation, controller: new AbortController() };
        tasks.set(key, task);
        Promise.resolve()
          .then(function () { return post(name, task.controller.signal); })
          .then(function (result) {
            if (tasks.get(key) !== task || task.generation !== generation) return;
            tasks.delete(key);
            if (task.controller.signal.aborted) return;
            let value;
            if (result && result.ok) value = normalizeCheckResult(result.value);
            else if (result && result.aborted) return;
            else if (result && result.error) {
              value = { status: 'error', code: result.error.code || 'unknown', detail: result.error.message || '' };
            } else value = { status: 'error', code: 'unknown', detail: '' };
            cache.write(key, value, now());
            dispatch({ type: 'CHECK_RESULT', key: key, name: name, result: value });
          })
          .catch(function (error) {
            if (tasks.get(key) !== task || task.generation !== generation) return;
            tasks.delete(key);
            if (task.controller.signal.aborted) return;
            const value = {
              status: 'error',
              code: 'unknown',
              detail: error && typeof error.message === 'string' ? error.message : '',
            };
            cache.write(key, value, now());
            dispatch({ type: 'CHECK_RESULT', key: key, name: name, result: value });
          });
        return true;
      }

      return {
        start: start,
        isRunning: isRunning,
        invalidateAll: function () {
          generation += 1;
          for (const task of tasks.values()) task.controller.abort();
          tasks.clear();
        },
        size: function () { return tasks.size; },
      };
    }

    function subscribeManagerChanges(listener) {
      managerChangeListeners.add(listener);
      return function () { managerChangeListeners.delete(listener); };
    }

    function notifyManagerChanges() {
      AUTO_CHECK_CACHE.clear();
      if (checkRunner !== null) checkRunner.invalidateAll();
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
        checkKey: '',
        checkEpoch: 0,
        checkManual: false,
        checkManualName: '',
        inspectNonce: 0,
        inspect: { phase: 'loading' },
        check: null,
        job: null,
        jobMissing: false,
        jobNetError: null,
        dialog: null,
        starting: false,
        startError: null,
        pinError: null,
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
        checkKey: '',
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
            checkKey: '',
            checkManual: false,
            checkManualName: '',
            startError: null,
            pinError: null,
          };
          if (next.dialog && (next.dialog.kind === 'details'
            || next.dialog.kind === 'confirm'
            || next.dialog.kind === 'pin')) {
            next = { ...next, dialog: null };
          }
          if (next.dialog === null) {
            if (next.job && (next.jobMissing || !isJobActive(next.job))) {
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
            checkKey: '',
            checkManual: false,
            checkManualName: '',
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
        case 'INSPECT_LOADING':
          return {
            ...state,
            inspect: state.inspect && (state.inspect.error || state.inspect.retrying === true)
              ? { ...state.inspect, phase: 'loading' }
              : { phase: 'loading' },
          };
        case 'INSPECT_RETRY': {
          const current = state.inspect && typeof state.inspect === 'object' ? state.inspect : {};
          const inspect = { phase: 'loading', retrying: true };
          if (current.error) inspect.error = current.error;
          if (current.value) inspect.value = current.value;
          return {
            ...state,
            inspect: inspect,
            inspectNonce: (Number(state.inspectNonce) || 0) + 1,
          };
        }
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
              : (sameJob && (currentTerminal || state.jobMissing)));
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
          if (!attachRemoteJob && state.jobMissing && next.dialog === null) {
            next = { ...next, job: null, jobMissing: false, jobNetError: null, approving: false, approvalError: null };
          }
          const disabledBundle = !!info.bundle && typeof info.bundle === 'object' && info.bundle.enabled === false;
          if ((info.supported === false && info.selfUnpinned !== true) || disabledBundle) {
            next = { ...next, check: null, checkKey: '', checkManual: false, checkManualName: '', startError: null };
          }
          if (disabledBundle && next.dialog
            && (next.dialog.kind === 'details' || next.dialog.kind === 'confirm' || next.dialog.kind === 'pin')) {
            next = { ...next, dialog: null };
          }
          return next;
        }
        case 'CHECK_START': {
          const actionKey = typeof action.key === 'string' ? action.key : '';
          const actionName = typeof action.name === 'string' ? action.name : '';
          if (actionName !== '' && state.activeName !== actionName) return state;
          let next = {
            ...state,
            check: { status: 'checking' },
            checkKey: actionKey,
            checkManual: action.manual === true,
            checkManualName: action.manual === true && typeof action.name === 'string' ? action.name : '',
            checkEpoch: (Number(state.checkEpoch) || 0) + 1,
            startError: null,
          };
          if (next.dialog === null && next.job && (next.jobMissing || !isJobActive(next.job))) {
            next = { ...next, job: null, jobMissing: false, jobNetError: null, approving: false, approvalError: null };
          }
          if (next.dialog === null && !next.selfPending && next.selfStatus) {
            next = { ...next, selfStatus: null, selfRecord: null, selfNetError: null, selfExhausted: false };
          }
          return next;
        }
        case 'CHECK_RESULT': {
          const actionKey = typeof action.key === 'string' ? action.key : '';
          const actionName = typeof action.name === 'string' ? action.name : '';
          if (actionName !== '' && state.activeName !== actionName) return state;
          if (actionKey !== '' && state.checkKey !== '' && state.checkKey !== actionKey) return state;
          const result = normalizeCheckResult(action.result);
          if (result.status === 'unsupported') return hideUnsupported({ ...state, check: null }, result);
          let next = {
            ...state,
            check: result,
            checkKey: actionKey !== '' ? actionKey : state.checkKey,
            checkManual: action.manual === false ? false : state.checkManual === true,
            checkManualName: action.manual === false ? '' : state.checkManualName === undefined ? '' : state.checkManualName,
            startError: null,
          };
          if (next.dialog === null && next.job && (next.jobMissing || !isJobActive(next.job))) {
            next = { ...next, job: null, jobMissing: false, jobNetError: null, approving: false, approvalError: null };
          }
          if (next.dialog === null && !next.selfPending && next.selfStatus) {
            next = { ...next, selfStatus: null, selfRecord: null, selfNetError: null, selfExhausted: false };
          }
          return next;
        }
        case 'CHECK_CLEAR': {
          if (state.check === null && state.checkKey === '') return state;
          return { ...state, check: null, checkKey: '', checkManual: false, checkManualName: '', startError: null };
        }
        case 'DIALOG_OPEN_CONFIRM':
          if (!state.check || state.check.status !== 'update-available'
            || state.starting || hasActiveJob(state) || state.selfPending) return state;
          return { ...state, dialog: { kind: 'confirm' }, startError: null };
        case 'DIALOG_OPEN_PIN': {
          const info = state.inspect && state.inspect.value;
          if (!info || info.selfUnpinned !== true || !info.pin) return state;
          if (state.dialog !== null || state.starting || hasActiveJob(state) || state.selfPending) return state;
          return { ...state, dialog: { kind: 'pin' }, pinError: null };
        }
        case 'DIALOG_OPEN_DETAILS':
          return { ...state, dialog: { kind: 'details' } };
        case 'DIALOG_OPEN_JOB':
          return state.job ? { ...state, dialog: { kind: 'job' }, approvalError: null } : state;
        case 'DIALOG_OPEN_SELF':
          return state.selfRecord || state.selfStatus ? { ...state, dialog: { kind: 'self' } } : state;
        case 'DIALOG_CLOSE': {
          if (!canCloseDialog(state)) return state;
          let next = { ...state, dialog: null, approvalError: null, pinError: null };
          if (state.jobMissing && state.dialog && state.dialog.kind === 'job') {
            next = {
              ...next,
              job: null,
              jobMissing: false,
              jobNetError: null,
              approving: false,
              check: null,
              checkKey: '',
              checkManual: false,
              checkManualName: '',
            };
          }
          return next;
        }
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
          return { ...state, starting: true, pinError: null };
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
          return { ...state, starting: true, startError: null };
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
            checkManual: false,
            checkManualName: '',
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

    /** The installed bundle as verified by the Host, with a full-commit pin candidate when available. */
    function verifiedPin(info) {
      return !!info && info.selfUnpinned === true
        && !!info.pin && typeof info.pin === 'object'
        && typeof info.pin.commit === 'string' && /^[0-9a-f]{40}$/i.test(info.pin.commit)
        && typeof info.pin.version === 'string' && info.pin.version !== ''
        && !!info.pin.repo && typeof info.pin.repo === 'object'
        && typeof info.pin.repo.owner === 'string' && typeof info.pin.repo.repo === 'string'
        ? info.pin
        : null;
    }

    /** Shared local inspection facts for the header actions, the warning strip and the status section. */
    function updaterSurface(state) {
      const inspect = state && state.inspect ? state.inspect : { phase: 'loading' };
      const inspectRetrying = inspect.phase === 'loading' && (!!inspect.error || inspect.retrying === true);
      const info = inspect.phase === 'ready' || (inspect.phase === 'loading' && inspect.retrying === true)
        ? (inspect.value && typeof inspect.value === 'object' ? inspect.value : null)
        : null;
      const inspectFailed = inspect.phase === 'failed';
      const managerUnavailable = !!info && info.supported !== true && info.code === 'manager-unavailable';
      const inspectProblem = inspectFailed || inspectRetrying || managerUnavailable
        || (!!info && info.supported !== true && info.code === 'unknown');
      const selfUnpinned = !!info && info.selfUnpinned === true;
      const supported = isSupportedBundleInfo(info);
      return {
        info: info,
        inspectFailed: inspectFailed,
        inspectRetrying: inspectRetrying,
        managerUnavailable: managerUnavailable,
        inspectProblem: inspectProblem,
        selfUnpinned: selfUnpinned,
        supported: supported,
        showControls: inspectProblem || supported || selfUnpinned,
        pin: verifiedPin(info),
      };
    }

    /** A native Toast follows only a manual check that ends at the normal up-to-date state. */
    function manualToastKey(state) {
      if (!state || typeof state.activeName !== 'string' || state.activeName === '') return '';
      if (!state.check || state.check.status !== 'up-to-date' || state.checkManual !== true) return '';
      if (state.checkManualName !== state.activeName) return '';
      return state.activeName + '|' + String(Number(state.checkEpoch) || 0);
    }

    /** Keep the manual up-to-date notice only while it still matches the live state. */
    function nextToastNotice(current, state) {
      const key = manualToastKey(state);
      if (key === '') return null;
      if (current && current.key === key && current.name === state.activeName) return current;
      return { key: key, name: state.activeName };
    }

    /** Compose the concise first-screen warning from a short label and reason. */
    function warningLine(label, reason) {
      if (label && reason && label !== reason) return label + ' — ' + reason;
      return label || reason || '';
    }

    /**
     * Build the persistent GitHub-updates section and first-screen warning
     * from the same live check state as the action buttons. Update jobs stay
     * in the update dialog; this view returns to the latest check answer once
     * a dialog closes.
     */
    function sectionViewModel(state, tr) {
      const view = headerViewState(state);
      const surface = updaterSurface(view);
      const details = [];
      const add = function (label, value, mono) {
        if (typeof value === 'string' && value !== '') details.push({ label: label, value: value, mono: mono === true });
      };
      let model = {
        visible: false,
        kind: 'hidden',
        tone: 'neutral',
        title: '',
        sub: '',
        details: [],
        canRetry: false,
        retryKind: null,
        retryBusy: false,
        busy: false,
        warningText: '',
        warningTone: 'warn',
      };
      if (!surface.showControls) return model;
      model = { ...model, visible: true };

      if (surface.inspectProblem) {
        const inspect = view.inspect || {};
        const error = inspect.error || null;
        const summary = surface.managerUnavailable ? tr('errManagerUnavailable') : tr('inspectFailed');
        add(tr('codeFieldLabel'), error && error.code ? error.code : 'unknown', true);
        add(tr('rawDetailLabel'), error ? rawDetailOf(error) : '', true);
        return {
          ...model,
          kind: 'inspect-error',
          tone: 'error',
          title: summary,
          sub: error ? tr(errorMessageKey(error.code || 'unknown')) : '',
          details: details,
          canRetry: true,
          retryKind: 'inspect',
          retryBusy: surface.inspectRetrying,
          warningText: error ? diagnosticMessage(error, tr) : summary,
          warningTone: 'error',
        };
      }

      if (surface.selfUnpinned) {
        const pin = surface.pin;
        const info = surface.info || {};
        const pinDetail = typeof info.pinDetail === 'string' && info.pinDetail !== '' ? info.pinDetail : '';
        if (pin) {
          add(tr('pinCurrentVersion'), pin.commit, true);
          add(tr('versionLabel'), pin.version, false);
          add(tr('updateSource'), 'github:' + pin.repo.owner + '/' + pin.repo.repo, false);
          if (pinDetail !== '') add(tr('rawDetailLabel'), pinDetail, true);
        } else {
          add(tr('rawDetailLabel'), tr('selfUnpinned'), false);
          if (pinDetail !== '') add(tr('rawDetailLabel'), pinDetail, true);
        }
        return {
          ...model,
          kind: 'self-pin',
          tone: pin ? 'warn' : 'error',
          title: tr('pinNeededTitle'),
          sub: tr('pinNeededDetail'),
          details: details,
          warningText: pin ? tr('pinNeededDetail') : tr('selfUnpinned'),
          warningTone: pin ? 'warn' : 'error',
        };
      }

      if (!surface.supported) return { ...model, visible: false, kind: 'hidden' };

      const check = view.check;
      if (!check) {
        return { ...model, kind: 'idle', tone: 'neutral', title: tr('idle') };
      }
      if (check.status === 'checking') {
        return { ...model, kind: 'checking', tone: 'info', title: tr('statusChecking'), busy: true };
      }
      if (check.status === 'up-to-date') {
        return {
          ...model,
          kind: 'up-to-date',
          tone: 'success',
          title: tr('statusUpToDate'),
          sub: check.checkedAt ? tr('versionsCheckedAt', { time: clockText(check.checkedAt) }) : '',
        };
      }
      if (check.status === 'update-available') {
        const target = check.target || {};
        const from = check.bundle && typeof check.bundle.version === 'string' ? check.bundle.version : '';
        let sub = from !== '' && target.version ? tr('sectionCurrentToTarget', { from: from, to: target.version }) : '';
        if (target.commit) sub += (sub !== '' ? ' · ' : '') + tr('versionsTargetCommit', { commit: shortCommit(target.commit) });
        add(tr('currentVersionLabel'), from, false);
        add(tr('targetVersionLabel'), target.version, false);
        add(tr('targetCommitLabel'), target.commit, true);
        const source = target.spec ? sourceLabelOf(target.spec) : (check.bundle && check.bundle.source ? check.bundle.source : '');
        add(tr('updateSource'), source, false);
        return {
          ...model,
          kind: 'update-available',
          tone: 'info',
          title: tr('statusUpdateAvailable', { version: target.version || '' }),
          sub: sub,
          details: details,
        };
      }
      if (check.status === 'blocked') {
        const target = check.target || {};
        add(tr('targetVersionLabel'), target.version, false);
        add(tr('targetCommitLabel'), target.commit, true);
        if (check.requirements && typeof check.requirements === 'object') {
          const requirements = Object.keys(check.requirements).map(function (key) {
            return key + ' ' + String(check.requirements[key]);
          }).join(', ');
          add(tr('requirementsLabel'), requirements, false);
        }
        add(tr('rawDetailLabel'), check.detail, true);
        add(tr('codeFieldLabel'), check.code, true);
        return {
          ...model,
          kind: 'blocked',
          tone: 'warn',
          title: tr('sectionBlockedTitle'),
          sub: tr(blockedMessageKey(check.code)),
          details: details,
          warningText: warningLine(tr('statusBlocked'), tr(blockedMessageKey(check.code))),
          warningTone: 'warn',
        };
      }
      if (check.status === 'unsupported') return { ...model, visible: false, kind: 'hidden' };

      const code = check.code ? check.code : 'unknown';
      add(tr('codeFieldLabel'), code, true);
      add(tr('rawDetailLabel'), rawDetailOf(check), true);
      return {
        ...model,
        kind: 'error',
        tone: 'error',
        title: tr('statusCheckError'),
        sub: tr(errorMessageKey(code)),
        details: details,
        canRetry: true,
        retryKind: 'check',
        warningText: warningLine(tr('statusCheckError'), tr(errorMessageKey(code))),
        warningTone: 'error',
      };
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
    checkRunner = createCheckRunner({
      dispatch: UPDATER_STORE.dispatch,
      cache: AUTO_CHECK_CACHE,
      post: function (name, signal) {
        return postJson(globalThis.fetch, 'check', { name: name }, signal);
      },
      now: function () { return Date.now(); },
    });

    /**
     * Start a user-requested check against the current mounted detail. Manual
     * checks share the runner and cache with automatic checks, but mark the
     * state so only a manual up-to-date answer produces the native Toast.
     */
    function requestManualCheck() {
      const state = UPDATER_STORE.getState();
      const name = state.activeName;
      if (typeof name !== 'string' || name === '') return false;
      if (state.starting || hasActiveJob(state) || state.selfPending || state.dialog !== null) return false;
      if (state.inspect.phase !== 'ready') return false;
      const key = checkCacheKey(state.inspect.value);
      if (key === '') return false;
      if (state.check && state.check.status === 'checking' && state.checkKey === key) return false;
      if (checkRunner !== null && checkRunner.isRunning(key)) {
        UPDATER_STORE.dispatch({ type: 'CHECK_START', key: key, name: name, manual: true });
        return true;
      }
      AUTO_CHECK_CACHE.remove(key);
      UPDATER_STORE.dispatch({ type: 'CHECK_START', key: key, name: name, manual: true });
      if (checkRunner !== null) checkRunner.start({ name: name, key: key });
      return true;
    }

    /** Retry the local Host inspection after an inspect error; the overlay owns the request. */
    function retryInspect() {
      const state = UPDATER_STORE.getState();
      if (!state || !state.inspect) return false;
      const surface = updaterSurface(state);
      if (!surface.inspectProblem || surface.inspectRetrying) return false;
      UPDATER_STORE.dispatch({ type: 'INSPECT_RETRY' });
      return true;
    }

    function useUpdaterState() {
      const [state, setState] = React.useState(UPDATER_STORE.getState);
      React.useEffect(function () {
        return UPDATER_STORE.subscribe(function () { setState(UPDATER_STORE.getState()); });
      }, []);
      return state;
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

    // Flatten the slot wrappers so the warning row joins the native action
    // flex container and wraps below the buttons without moving them.
    const CSS = [
      ':has(> [data-dshpu-portal-host]){display:contents!important}',
      '.dshpu-nativeActions{display:contents}',
      '.dshpu-firstScreenWarning{box-sizing:border-box;display:flex;align-items:flex-start;gap:8px;flex:0 0 100%;width:100%;min-width:0;padding:10px 12px;border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}',
      '.dshpu-firstScreenWarning[data-tone="error"]{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 18%,transparent);background:var(--dsw-alias-interactive-bg-hover-danger)}',
      '.dshpu-firstScreenWarning>svg{flex:none;margin-top:3px;color:var(--dsw-alias-state-warn-primary)}',
      '.dshpu-firstScreenWarning[data-tone="error"]>svg{color:var(--dsw-alias-state-error-primary)}',
      '.dshpu-firstScreenWarningText{flex:1 1 0;min-width:0;overflow-wrap:anywhere}',
      '.dshpu-section{display:flex;flex-direction:column;gap:12px;min-width:0;box-sizing:border-box;margin-top:32px}',
      '.dshpu-sectionHead{display:flex;align-items:baseline;gap:10px;min-width:0}',
      '.dshpu-sectionTitle{margin:0;font-size:14px;font-weight:500;line-height:20px}',
      '.dshpu-sectionPanel{overflow:hidden;border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-settings-card-fill)}',
      '.dshpu-sectionSummary{box-sizing:border-box;display:flex;align-items:center;gap:12px;min-width:0;min-height:64px;padding:12px 16px}',
      '.dshpu-sectionSummary[data-expanded]{background:var(--dsw-alias-bg-module-platform)}',
      '.dshpu-sectionSummaryText{display:flex;flex:1;flex-direction:column;gap:2px;min-width:0}',
      '.dshpu-sectionSummaryTitle{font-size:13px;line-height:20px;font-weight:500;overflow-wrap:anywhere}',
      '.dshpu-sectionSummarySub{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.dshpu-sectionEnd{display:inline-flex;flex:none;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}',
      '.dshpu-sectionToggle{display:inline-flex;align-items:center;gap:4px;padding:0;border:0;border-radius:var(--dsw-radius-xs);background:none;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:20px;cursor:pointer}',
      '.dshpu-sectionToggle:hover{color:var(--dsw-alias-label-primary)}',
      '.dshpu-sectionToggle:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}',
      '.dshpu-sectionChevron{flex:none;transition:transform 160ms ease}',
      '.dshpu-sectionToggle[aria-expanded="true"] .dshpu-sectionChevron{transform:rotate(180deg)}',
      '.dshpu-sectionBody{display:flex;flex-direction:column;gap:12px;min-width:0;padding:12px 16px 16px;border-top:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-module-platform)}',
      '.dshpu-sectionFacts{display:flex;flex-direction:column;gap:8px;margin:0;min-width:0}',
      '.dshpu-sectionFact{display:grid;grid-template-columns:minmax(80px,140px) minmax(0,1fr);gap:12px;min-width:0}',
      '.dshpu-sectionFact dt{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}',
      '.dshpu-sectionFact dd{margin:0;min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.dshpu-sectionFact code{font-family:var(--ds-font-family-code);font-size:11.5px;line-height:16px;overflow-wrap:anywhere}',
      '.dshpu-sectionDiagnostic{margin:0;padding:10px 12px;max-height:160px;overflow:auto;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);font-family:var(--ds-font-family-code);font-size:11.5px;line-height:16px;white-space:pre-wrap;overflow-wrap:anywhere}',
      '@media (max-width:767px){.dshpu-section{margin-top:24px}}',
      '@media (max-width:560px){.dshpu-sectionSummary{flex-wrap:wrap;align-items:flex-start}.dshpu-sectionEnd{flex-basis:100%;justify-content:flex-start;padding-inline-start:44px}.dshpu-sectionFact{grid-template-columns:minmax(0,1fr);gap:2px}}',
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
      '.dshpu-updateOutput{margin:0;min-width:0}',
      '.dshpu-updateOutputToggle{display:inline-flex;align-items:center;gap:4px;padding:0;border:0;border-radius:var(--dsw-radius-xs);background:none;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;cursor:pointer;list-style:none}',
      '.dshpu-updateOutputToggle::-webkit-details-marker{display:none}',
      '.dshpu-updateOutputToggle:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}',
      '.dshpu-updateOutputChevron{flex:none;transition:transform 160ms ease}',
      '.dshpu-updateOutput[open] .dshpu-updateOutputChevron{transform:rotate(180deg)}',
      '.dshpu-updateOutputPre{margin:16px 0 0;padding:10px 12px;max-height:200px;overflow:auto;border:0;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);font-family:var(--ds-font-family-code);font-size:11.5px;line-height:16px;white-space:pre-wrap;overflow-wrap:anywhere}',
      '@media (prefers-reduced-motion:reduce){.dshpu-updateOutputChevron,.dshpu-sectionChevron{transition:none}}',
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
    ].join('');

    const JOB_POLL_MS = 500;
    const SELF_POLL_MS = 1000;
    const SELF_POLL_MAX_ATTEMPTS = 90;
    const FOCUSABLE_SELECTOR = [
      'button:not(:disabled)',
      'input:not(:disabled)',
      'select:not(:disabled)',
      'textarea:not(:disabled)',
      '[href]',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');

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

    function UpdaterOverlay(props) {
      const state = useUpdaterState();
      const dispatch = UPDATER_STORE.dispatch;
      const name = state.activeName;
      const t = props.t;
      const useDocumentPortal = props.useDocumentPortal;
      const DocumentPortal = typeof useDocumentPortal === 'function' ? useDocumentPortal() : null;
      const [selfRetryNonce, setSelfRetryNonce] = React.useState(0);
      const [managerTick, setManagerTick] = React.useState(0);
      const [toastNotice, setToastNotice] = React.useState(null);
      const alive = React.useRef(true);
      const rootRef = React.useRef(null);
      const checkRef = React.useRef(null);
      const focusAfterDismiss = React.useRef(false);
      const dialogRef = React.useRef(null);
      const openerRef = React.useRef(null);
      const stateRef = React.useRef(state);
      stateRef.current = state;
      const tr = function (key, vars) { return translate(t, key, vars); };
      const toastKey = manualToastKey(state);
      React.useEffect(function () {
        setToastNotice(function (current) { return nextToastNotice(current, state); });
      }, [toastKey]);
      React.useEffect(function () {
        if (toastNotice && toastNotice.name !== state.activeName) setToastNotice(null);
      }, [state.activeName, toastNotice]);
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
          setManagerTick(function (value) { return value + 1; });
        });
      }, []);

      React.useEffect(function () {
        if (!name) return undefined;
        let cancelled = false;
        const controller = new AbortController();
        dispatch({ type: 'CHECK_CLEAR' });
        dispatch({ type: 'INSPECT_LOADING' });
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
      }, [name, state.inspectNonce, managerTick]);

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
          if (checkRunner !== null) checkRunner.invalidateAll();
          dispatch({ type: 'INSPECT_RETRY' });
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
                dispatch({ type: 'INSPECT_RETRY' });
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

      const handleCheck = requestManualCheck;

      const autoKey = state.inspect.phase === 'ready' ? checkCacheKey(state.inspect.value) : '';
      const autoBlocked = state.starting || hasActiveJob(state) || !!state.selfPending || state.dialog !== null;
      React.useEffect(function () {
        if (autoKey === '' || autoBlocked) return;
        if (state.checkKey === autoKey && state.check) return;
        const cached = AUTO_CHECK_CACHE.read(autoKey, Date.now());
        if (cached !== null) {
          dispatch({ type: 'CHECK_RESULT', key: autoKey, name: name, result: cached, manual: false });
          return;
        }
        if (checkRunner !== null && checkRunner.isRunning(autoKey)) {
          dispatch({ type: 'CHECK_START', key: autoKey, name: name });
          return;
        }
        dispatch({ type: 'CHECK_START', key: autoKey, name: name });
        if (checkRunner !== null) checkRunner.start({ name: name, key: autoKey });
      }, [autoKey, autoBlocked, state.checkKey, state.check && state.check.status, name]);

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

      const outputNode = function (output) {
        if (typeof output !== 'string' || output === '') return null;
        return h('details', { className: 'dshpu-updateOutput' },
          h('summary', { className: 'dshpu-updateOutputToggle' },
            h(IconChevronDownOutlineRegular, {
              className: 'dshpu-updateOutputChevron', 'aria-hidden': 'true',
            }),
            h('span', null, tr('updateOutput'))),
          h('pre', { className: 'dshpu-updateOutputPre', tabIndex: 0 }, output));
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
            const output = outputNode(job.output);
            if (output !== null) body.push(output);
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
          const body = [outcomeNode('error', title, detail)];
          const output = outputNode(job.output);
          if (output !== null) body.push(output);
          body.push(stepsNode(job));
          return {
            title: tr('updateTitle', { name: dialogName }), stateTag: 'failed',
            body,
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
      const surface = updaterSurface(state);
      const checking = !!state.check && state.check.status === 'checking';
      const jobBusy = hasActiveJob(state);
      const selfBusy = !!state.selfPending;
      const pinPending = selfBusy && state.selfPending.intent === 'pin';
      const modalOpen = state.dialog !== null;
      const canCheck = !checking && !state.starting && !jobBusy && !selfBusy && !modalOpen;
      const inspectProblem = surface.inspectProblem;
      const selfUnpinned = surface.selfUnpinned;
      const showControls = surface.showControls;
      const available = !!state.check && state.check.status === 'update-available' && !!state.check.target;
      const canUpdate = canCheck && available && buildExpected(state.check) !== null;
      const updateLabel = available ? tr('updateTo', { version: state.check.target.version }) : tr('update');
      const updateAria = available ? tr('updateAria', { name: name, version: state.check.target.version }) : updateLabel;
      const statusModel = sectionViewModel(state, tr);

      let content = null;
      if (showControls) {
        const pin = surface.pin;
        const checkDisabled = inspectProblem || selfUnpinned || !canCheck;
        const checkButton = h(Button, {
          variant: 'outline',
          size: 'md',
          icon: checking
            ? h(StateDot, { state: 'ongoing', size: 13 })
            : h(IconRefreshOutlineRegular, { size: 13, 'aria-hidden': 'true' }),
          disabled: checkDisabled,
          title: tr('check'),
          'aria-label': tr('check'),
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
            onClick: function () { dispatch({ type: 'DIALOG_OPEN_CONFIRM' }); },
          }, updateLabel);
        }
        const warning = statusModel.warningText !== ''
          ? h('div', {
            className: 'dshpu-firstScreenWarning',
            'data-tone': statusModel.warningTone,
            'data-dshpu-warning': '',
            role: statusModel.warningTone === 'error' ? 'alert' : 'status',
            'aria-atomic': 'true',
          },
          h(IconWarningOutlineRegular, { size: 14, 'aria-hidden': 'true' }),
          h('span', { className: 'dshpu-firstScreenWarningText' }, statusModel.warningText))
          : null;
        content = h('div', {
          className: 'dshpu-nativeActions',
          'data-dshpu-root': '',
          'data-state': selfUnpinned ? (pinPending ? 'pin-pending' : 'self-unpinned') : descriptor.key,
        }, checkButton, secondary, warning);
      }

      const headerTarget = state.activeName !== null && state.detailTarget && state.detailTarget.isConnected
        ? state.detailTarget
        : null;
      const headerPortal = content !== null && headerTarget !== null
        ? ReactDOM.createPortal(content, headerTarget)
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
      const toastNode = toastNotice !== null && toastKey !== '' && toastNotice.key === toastKey
        && toastNotice.name === state.activeName && state.dialog === null
        ? h(Toast, {
          key: toastNotice.key,
          text: tr('statusUpToDate'),
          tone: 'success',
          onDone: function () {
            setToastNotice(function (current) {
              return current && current.key === toastNotice.key ? null : current;
            });
          },
        })
        : null;
      return h(React.Fragment, null, headerPortal, modalNode, toastNode);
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

    function PluginUpdaterSection(props) {
      const state = useUpdaterState();
      const subject = props && props.subject;
      const valid = isUpdaterDetailSubject(subject);
      const name = valid ? subject.pkg.name : '';
      const tr = function (key, vars) { return translate(props.t, key, vars); };
      const [open, setOpen] = React.useState(false);
      React.useEffect(function () { setOpen(false); }, [name]);
      if (!valid || state.activeName !== name) return null;
      const model = sectionViewModel(state, tr);
      if (!model.visible || model.kind === 'hidden') return null;

      const hasDetails = model.details.length > 0;
      const detailsId = 'dshpu-section-details';
      let glyph;
      if (model.busy) glyph = h(StateDot, { state: 'ongoing', size: 14 });
      else if (model.kind === 'idle') glyph = h(StateDot, { state: 'idle', size: 14 });
      else glyph = outcomeGlyph(model.tone === 'neutral' ? 'info' : model.tone);

      const end = [];
      if (hasDetails) {
        end.push(h('button', {
          key: 'details',
          type: 'button',
          className: 'dshpu-sectionToggle',
          'aria-expanded': open,
          'aria-controls': detailsId,
          onClick: function () { setOpen(function (value) { return !value; }); },
        },
        h('span', null, tr('details')),
        h(IconChevronDownOutlineRegular, {
          className: 'dshpu-sectionChevron', size: 12, 'aria-hidden': 'true',
        })));
      }
      if (model.canRetry) {
        end.push(h(Button, {
          key: 'retry',
          variant: 'outline',
          size: 'sm',
          icon: model.retryBusy ? h(StateDot, { state: 'ongoing', size: 13 }) : undefined,
          disabled: model.retryBusy,
          onClick: function () {
            if (model.retryKind === 'inspect') retryInspect();
            else requestManualCheck();
          },
        }, model.retryBusy ? tr('retrying') : tr('retry')));
      }

      const detailsNode = open && hasDetails
        ? h('div', { id: detailsId, className: 'dshpu-sectionBody' },
          h('dl', { className: 'dshpu-sectionFacts' },
            ...model.details.map(function (item, index) {
              return h('div', { key: index, className: 'dshpu-sectionFact' },
                h('dt', null, item.label),
                h('dd', null, item.mono ? h('code', null, item.value) : item.value));
            })))
        : null;

      return h('section', {
        className: 'dshpu-section',
        'aria-labelledby': 'dshpu-section-title',
        'data-dshpu-section': '',
        'data-state': model.kind,
      },
      h('div', { className: 'dshpu-sectionHead' },
        h('h4', { id: 'dshpu-section-title', className: 'dshpu-sectionTitle' }, tr('sectionTitle'))),
      h('div', { className: 'dshpu-sectionPanel' },
        h('div', {
          className: 'dshpu-sectionSummary',
          role: 'status',
          'aria-live': 'polite',
          'aria-atomic': 'true',
          'data-expanded': open && hasDetails ? 'true' : undefined,
        },
        h('span', {
          className: 'dshpu-versionGlyph', 'data-tone': model.tone, 'aria-hidden': 'true',
        }, glyph),
        h('span', { className: 'dshpu-sectionSummaryText' },
          h('span', { className: 'dshpu-sectionSummaryTitle' }, model.title),
          model.sub !== '' ? h('span', { className: 'dshpu-sectionSummarySub' }, model.sub) : null),
        end.length > 0 ? h('span', { className: 'dshpu-sectionEnd' }, ...end) : null),
        detailsNode));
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
      ctx.slots.inject('plugins.detail.section', function () {
        return ctx.slots.register({
          name: 'plugins.detail.section',
          id: 'dsh-plugin-updater-section',
          order: 0,
          locale: NS,
        }, PluginUpdaterSection);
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
        AUTO_CHECK_TTL_MS: AUTO_CHECK_TTL_MS,
        AUTO_CHECK_CACHE: AUTO_CHECK_CACHE,
        UPDATER_STORE: UPDATER_STORE,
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
        createCheckRunner: createCheckRunner,
        CHECK_RUNNER: checkRunner,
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
        headerDescriptor: headerDescriptor,
        headerViewState: headerViewState,
        verifiedPin: verifiedPin,
        updaterSurface: updaterSurface,
        manualToastKey: manualToastKey,
        nextToastNotice: nextToastNotice,
        sectionViewModel: sectionViewModel,
        requestManualCheck: requestManualCheck,
        retryInspect: retryInspect,
        dialogFocusKey: dialogFocusKey,
        blockedMessageKey: blockedMessageKey,
        errorMessageKey: errorMessageKey,
        rawDetailOf: rawDetailOf,
        diagnosticMessage: diagnosticMessage,
        translate: translate,
        getFocusable: getFocusable,
      },
    });
    return module.exports;
  },
});
