# dsh-plugin-updater

[English](README.md)

一个用于 **DeepSeek Harness（DSH）中从 GitHub 安装的插件**的更新入口。在受支持的插件详情页头部，**检查更新**和**更新**按钮显示在原生**卸载**控件之前的操作区。除非你主动点击，否则不会检查或安装任何东西。

> 非官方第三方插件，与 DeepSeek 没有隶属或背书关系。它只使用 DSH 的公开 slot 和 `pluginManager` 服务，不自行修改 profile 文件，也不读取或改写其他插件的 DOM。

## 覆盖范围

| 安装来源 | 本插件是否处理 |
| --- | --- |
| `github:owner/repo` —— 跟随仓库默认分支 | 支持 |
| `github:owner/repo#<40 位 commit>` —— 固定提交 | 支持 |
| npm registry、DSH 官方 bundle、本地链接/路径、tarball、私有仓库、其他 Git 托管站、分支/标签引用、monorepo 子目录 | 不显示新增控件，继续使用原有入口 |

仅支持 bundle 位于仓库根目录的**公网 GitHub** 仓库。已启用和已禁用的已安装 bundle 都可更新，更新后保持原来的启停状态。控件只出现在 bundle 详情页，不出现在单个插件行或官方插件页。不提供 agent 工具。

## 使用方法

打开 **Plugins → Installed**，再打开一个受支持的、从 GitHub 安装的插件。详情页头部会显示：

- **检查更新**：向 GitHub 查询默认分支当前 HEAD，读取该提交的 `package.json`，判断是否有更新的稳定版且与当前 DSH 兼容。
- **更新**：检查发现可用更新后按钮可用，按钮文字会标出目标版本。点击后先弹出确认框，确认前不会改变任何内容。

提示信息位于 **检查更新** 和 **更新** 之前，是普通文本，不采用按钮或填充面板的样式。非中性状态在文字前带一个小的状态色圆点，正文保持清晰的辅助文字色。头部会测量原生操作区旁的实际可用宽度，而不依赖视口断点：可用宽度至少 400px 时，状态与按钮保持在同一行；更窄时状态移到按钮行上方且不改变按钮行高度，所以我们的两个按钮与原生 **卸载**/启用开关仍在同一条对齐的 28px 行上。紧凑布局中状态最多显示两行（完整文案仍保留在 `title`、无障碍名称和 **详情** 中）；可用宽度低于 180px 时我们的两个按钮收为图标按钮，并保留 `title` 和 `aria-label`。按钮组固定在右侧，所以提示变化不会推动我们的按钮或原生控件。每个非「尚未检查」的状态都会与文字在同一次渲染中显示独立的 **关闭提示** 图标按钮（`×`），包括正在检查的进度。检查或更新进行中时该图标可见但禁用，并说明操作结束后才可关闭，进度信息不会消失。状态结束后点击它只隐藏当前提示，绝不会取消操作或禁用按钮；下一次检查或更新会重新显示状态。初始的「尚未检查」没有 `×`。

只检查默认分支 **HEAD**；跳过预发布版本，不查询 GitHub Releases、标签或更新日志。若 HEAD 与当前 DSH 不兼容，会显示原因但不提供更新。版本号必须符合 SemVer；在提供更新前会校验目标清单中的 bundle 与兼容性声明。

只有点击时才检查，没有轮询、后台检查或静默更新。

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

对话框会显示当前阶段，并提示更新期间不要关闭页面或重启 Host。没有取消按钮：DSH 在移除开始后无法取消更新。若更新失败，由 DSH 或首次更新恢复流程装回旧版；如果恢复也失败，对话框会明确说明，此时可能需要手动重新安装插件。请保持页面打开直到看到结果。

### 更新更新器自身

自更新使用 DSH 的原子 `updateBundle`，因此更新器自己必须**固定到完整 commit**（或等效的、DSH 能重建的来源）。发起前，页面会把待确认记录（请求 id、旧版、目标版、目标 commit）保存在浏览器本地存储。DSH 替换插件后，界面重新加载，再根据待确认记录和实际安装版本报告成功或已回滚。自更新时旧界面可能消失，由新界面完成结果提示。若更新器以滚动来源 `github:mathangler/dsh-plugin-updater` 安装，它的详情页会提供下面一次性的**固定当前提交**操作，而不是自更新按钮。

### 从插件面板首次安装

面板的 **Add plugin** 接受 `github:mathangler/dsh-plugin-updater`，也可以据此从默认分支安装更新器。面板不会自动把来源改写成某个 commit。对于这种未固定安装，更新器自己的详情页会一次性提供 **固定当前提交**：

1. 更新器从 profile 的 `pnpm-lock.yaml` 读取当前实际安装的确切提交。
2. 确认后，DSH 通过 `installBundle` 把**同一版本**重新安装并固定到该提交。操作会短暂重载更新器，页面依靠待确认记录自动恢复并核对。
3. 成功后来源已固定，按钮消失，可以在之后正常自更新；未来自更新不需要再次固定。

这个按钮只用于更新器自己。其他未固定 GitHub 插件首次迁移时，直接用 **检查更新 → 更新** 完成固定。若固定失败，DSH 会恢复之前的未固定文件，按钮仍可重试。标签或分支来源不符合条件：请用仓库滚动地址安装，或直接用下面的完整 commit，不要用 tag 引用。

## 安装

要求：在 `web` profile 上运行 DSH `0.3.0-rc.4` 或兼容的 0.3 版本，Node.js 20+，`PATH` 中有 `git`，DSH 的包管理器（`pnpm`）可用。不需要发布到 npm。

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
