# dsh-plugin-updater

[English](README.md)

一个为 **DeepSeek Harness（DSH）中从 GitHub 安装的插件**提供更新的入口。受支持插件的详情页会出现原生风格的 **版本信息** 卡片和 **重新检查** 按钮；发现更新时，原生控件旁会显示原生主按钮 **升级到 X**。打开受支持插件的详情页会自动检查一次；确认前不会安装任何内容。

> 非官方第三方插件，与 DeepSeek 没有隶属或背书关系。它只使用 DSH 的公开 slot 和 `pluginManager` 服务，不自行修改 profile 文件，也不读取或改写其他插件的 DOM。

本包刻意**不声明 `engines.dsh` 范围**，不会在 DSH 升级后主动把自己排除加载。请自行核对它与当前 DSH 的兼容性，并决定继续使用、停用还是更新。本版本针对 DSH `0.4.0-alpha.1` 开发和实测。

## 覆盖范围

| 安装来源 | 本插件是否处理 |
| --- | --- |
| `github:owner/repo` —— 跟随仓库默认分支 | 支持 |
| `github:owner/repo#<40 位 commit>` —— 固定提交 | 支持 |
| npm registry、DSH 官方 bundle、本地链接/路径、tarball、私有仓库、其他 Git 托管站、分支/标签引用、monorepo 子目录 | 不显示新增控件，继续使用原有入口 |

仅支持 bundle 位于仓库根目录的**公网 GitHub** 仓库。已启用和已禁用的已安装 bundle 都可更新，更新后保持原来的启停状态。控件只出现在 bundle 详情页，不出现在单个插件行或官方插件页。不提供 agent 工具。

## 使用方法

打开 **Plugins → Installed**，再打开一个受支持的、从 GitHub 安装的插件。详情页会出现原生风格的 **版本信息** 卡片；检查到新版本时，详情操作区会出现原生主按钮 **升级到 X**。这些控件直接使用 DSH 的 `Button`、`Modal`、`StateDot` 和图标 primitives，并采用与原生 npm 插件更新相同的文案：

- **版本信息** 卡片显示实时检查状态（正在检查、可更新、已是最新版本、被阻止或失败），并提供 **重新检查** 按钮。
- 详情页的 **升级到 X** 按钮使用原生主按钮样式，点击后先打开原生 `Modal` 确认，确认前不会修改内容；按钮文字标出目标版本。

打开受支持的 GitHub 插件详情页时，会自动执行一次检查。成功的结果按已安装的包名/版本/模式/来源缓存在页面内存中 5 分钟，所以重新打开同一详情会复用它；插件管理器变更、更新完成、已安装版本变化或缓存过期都会触发新的检查。**重新检查** 始终忽略缓存重新查询。更新对话框挂载在框架级覆盖层中，原生插件管理器在安装期间刷新页面也不会关闭进度或结果；打开另一个插件的详情时不会显示前一个插件的任务或自更新状态。

更新对话框对齐原生 npm 插件更新：版本变化（`从 → 到`）、安装来源、相同的成功/失败文案，以及相同的步骤列表——检查、停止并移除、从来源安装，恢复时显示重新安装。底部使用原生 `Button`（更新、正在更新、完成）。构建脚本审批使用相同的原生风格审批卡片和重试按钮。滚动来源首次迁移会额外显示一段说明，解释首次迁移和固定提交；其余模态框布局与原生一致。

只检查默认分支 **HEAD**；跳过预发布版本，不查询 GitHub Releases、标签或更新日志。若 HEAD 与当前 DSH 不兼容，会显示原因但不提供更新。版本号必须符合 SemVer；在提供更新前会校验目标清单中的 bundle 与兼容性声明。

打开受支持的详情页会自动检查（受上面的短缓存约束），也可以点击 **重新检查**。没有周期性后台轮询，也没有静默更新。

### 跟随默认分支与固定提交

跟随默认分支的 `github:owner/repo` 第一次更新不是原子操作：

1. 更新器从 profile 的 `pnpm-lock.yaml` 确认当前安装的确切提交，并记录 bundle 的启停状态。
2. 移除旧包，再安装已固定到目标提交的新包。
3. 若目标安装或启动失败，则装回**旧提交**并恢复启停状态。
4. 首次更新成功后，插件来源固定在新提交。后续更新由 DSH 的 `updateBundle` 执行：移除旧版、安装新版，失败时恢复旧固定版本。

如果无法从锁文件确认旧提交，会在移除任何内容前拒绝更新。不能靠重新安装滚动来源 `github:owner/repo` 来恢复，因为那会重新拉取当前 HEAD，可能又拿到同一个有问题的版本。

### 安装脚本审批

绝不会自动批准构建或安装脚本。如果更新因为 DSH 报告待批准的构建脚本而停止，对话框会列出 DSH 报告的精确 `pendingBuilds` 条目（对 Git 包通常是包引用和 tarball 地址），并要求再次明确点击**允许这些脚本并重试**。DSH 会把批准保存在 profile 的 `allowBuilds` 中；按 DSH 自身的行为，即使随后更新失败，该批准也会保留。批准前请核对这些条目。

### 更新进行期间

对话框以原生风格的步骤列表和结果展示进度，并提示更新期间不要关闭页面或重启 Host。没有取消按钮：DSH 在移除开始后无法取消更新。若更新失败，由 DSH 或首次更新恢复流程装回旧版；如果恢复也失败，对话框会明确说明，此时可能需要手动重新安装插件。请保持页面打开直到看到结果。

### 更新更新器自身

自更新使用 DSH 的原子 `updateBundle`，因此更新器自己必须**固定到完整 commit**（或等效的、DSH 能重建的来源）。发起前，页面会把待确认记录（请求 id、旧版、目标版、目标 commit）保存在浏览器本地存储。DSH 替换插件后，界面重新加载，再根据待确认记录和实际安装版本报告成功或已回滚。自更新时旧界面可能消失，由新界面完成结果提示。若更新器以滚动来源 `github:mathangler/dsh-plugin-updater` 安装，它的详情页会提供下面一次性的**固定当前提交**操作，而不是自更新按钮。

### 从插件面板首次安装

面板的 **Add plugin** 接受 `github:mathangler/dsh-plugin-updater`，也可以据此从默认分支安装更新器。面板不会自动把来源改写成某个 commit。对于这种未固定安装，更新器自己的详情页会一次性提供 **固定当前提交**：

1. 更新器从 profile 的 `pnpm-lock.yaml` 读取当前实际安装的确切提交。
2. 确认后，DSH 通过 `installBundle` 把**同一版本**重新安装并固定到该提交。操作会短暂重载更新器，页面依靠待确认记录自动恢复并核对。
3. 成功后来源已固定，按钮消失，可以在之后正常自更新；未来自更新不需要再次固定。

这个按钮只用于更新器自己。其他未固定 GitHub 插件首次迁移时，直接用 **重新检查 → 升级到 X** 完成固定。若固定失败，DSH 会恢复之前的未固定文件，按钮仍可重试。标签或分支来源不符合条件：请用仓库滚动地址安装，或直接用下面的完整 commit，不要用 tag 引用。

## 安装

要求：使用 DSH 的 `web` profile，Node.js 20+，`PATH` 中有 `git`，DSH 的包管理器（`pnpm`）可用。已测试的运行环境是 DSH `0.4.0-alpha.1`；本包刻意不限制 DSH 版本，升级 DSH 后请自行验证兼容性。不需要发布到 npm。

可以从插件面板用仓库滚动地址安装，再使用上面的一次性固定；也可以直接用完整 commit 安装，让更新器立刻具备自更新条件：

```sh
SHA=$(gh api repos/mathangler/dsh-plugin-updater/commits/HEAD --jq .sha)
dsh plugin --profile web add "github:mathangler/dsh-plugin-updater#${SHA}"
```

重启 DSH（例如重新运行 `dsh web`）。打开 **Plugins**，确认出现带图标的 **GitHub 插件更新**。

如果所在网络无法访问 `github.com` 的 HTTPS、但已配置 SSH，请先配置 Git URL 重写（例如 `git config --global url."git@github.com:".insteadOf https://github.com/`），再安装上面的规范固定地址。当前 DSH/pnpm 会把所有 GitHub 依赖规格（包括 `git+ssh`）按 HTTPS 解析，所以更新器只使用规范的 `github:` 来源；它的 HTTPS 探测也会遵循同一 Git 重写。

在面板的 **Add plugin** 地址栏也可以直接粘贴完整 commit：`github:mathangler/dsh-plugin-updater#<40 位 commit SHA>`。标签名、分支名、短 SHA、`git+ssh` 地址和裸仓库地址都不算固定提交。面板安装完成后，如有提示请点击 **Enable now**。

开发时也可以链接本地目录：

```sh
npm install
dsh plugin --profile web add "$PWD"
```

本地目录链接按设计不属于可更新来源。这种方式下更新器仍可更新其他 GitHub 插件，但自己的详情页不提供自更新控件。

## 隐私与网络

当本机已安装并登录 `gh` 时，检查会使用这个已登录的 `gh` CLI（`gh api`）读取 `GET /repos/<owner>/<repo>/commits/HEAD` 与该提交的 `package.json`；更新器自身从不读取或保存你的令牌，由 `gh` 处理自己的登录。若 `gh` 不可用或未登录，则回退到未登录的公开 GitHub REST API、`raw.githubusercontent.com`、contents API 和 `git ls-remote`。更新或固定前会通过规范 GitHub HTTPS 地址检查 Git 访问（遵循用户的 Git URL 重写）；不可用时在修改任何内容前拒绝更新。SSH 探测只用于提供诊断提示，绝不会把 SSH 规格交给 pnpm。只请求公开仓库数据；不增加遥测或新的凭据存储。真正的更新由 DSH 插件管理器执行，使用其已配置的包管理器、registry、Git 凭据和网络。构建脚本审批完全在本地通过 DSH 处理。

## 限制

- DSH 的公开详情插槽没有暴露原生 npm 的 `VersionSection`、`UpdateDialog` 或 Git `update()` 句柄。因此本插件使用 DSH 的公开 primitives 和相同文案，通过 `plugins.detail.section` 渲染原生风格的 **版本信息** 区域，并由本插件渲染原生 `Modal`。该卡片出现在详情正文下方，而不是原生右侧栏内；侧边栏列表的更新圆点和顶部按钮顺序仍只由原生代码控制，对话框实现属于本插件而不是 DSH 内置控制器。要完全复用内置 npm UI，需要使用原生 `plugins.tab` 的更新句柄。
- 只对公网 GitHub 根目录来源的已安装 profile bundle 提供更新。
- 未登录的 GitHub API 限额为每小时 60 次；有已登录的 `gh` CLI 时改用它对应的限额。若 `gh`、HTTP 端点与 Git 都不可用或受到限流，检查会以网络诊断失败；没有 `gh` 时的 raw 或 Git 回退可能使检查变慢。
- 不处理 DSH 自身或其他内置更新器。
- 只有默认分支 HEAD 声明了更高的稳定 SemVer 版本时才算可更新；仅移动提交但不提升版本不算更新。
- 滚动来源的第一次更新不是原子操作，详见上文。若在该窗口中断 Host，重启后插件可能仍处于已移除状态。
- 待批准的构建脚本提示保存在更新器的内存中；重启 Host 会丢失该提示（DSH 仍可能在之后手动重试时列出待批准脚本）。
- 目标版本可能要求重启 DSH；DSH 返回 `restart-required` 时对话框会提示。

## 开发

```sh
npm install
npm test        # 单元测试
npm run check   # 语法检查
```

Host 半边位于 `lib/index.js`、`lib/core.js`、`lib/host.js`；浏览器半边是经典 ModuleLoader 脚本 `lib/client.js`。Host/Client 内部契约见 [`docs/CONTRACT.md`](docs/CONTRACT.md)。测试不会修改当前 DSH profile；任何真实更新流程的验证都必须使用隔离的 DSH home/profile 和可丢弃的测试仓库。

## 许可证

MIT © 2026 mathangler，详见 [LICENSE](LICENSE)。
