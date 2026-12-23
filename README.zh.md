# dsh-plugin-updater

[English](README.md)

一个为 **DeepSeek Harness（DSH）中从 GitHub 安装的插件**提供原生 **GitHub 更新**标签页的插件。它手动检查默认分支是否有更新的稳定提交；固定提交的更新直接使用 DSH 原生 `update()` 对话框；只有原生 Git 更新无法表达的操作由一个很小的 Host API 处理：滚动来源首次迁移、更新器自身的一次性固定。

> 非官方第三方插件，与 DeepSeek 没有隶属或背书关系。它只使用 DSH 的公开 slot 和 `pluginManager` 服务，不会修改 profile 文件，也不会改写其他插件的 DOM。

本包**不声明任何 `engines.dsh` 范围**，因此不会在 DSH 升级后主动把自己排除加载。请自行检查插件是否适配当前 DSH，并决定是否继续使用、停用或更新。本版本针对 DSH `0.4.0-alpha.1` 开发和实测；实际更新执行取决于当前 DSH 版本提供的原生插件管理 API。

## 覆盖范围

| 安装来源 | 本插件的行为 |
| --- | --- |
| `github:owner/repo` —— 跟随仓库默认分支的滚动来源 | 支持；首次更新迁移为固定提交；更新器自身可先执行一次性固定 |
| `github:owner/repo#<40 位 commit>` —— 固定提交 | 支持；更新调用 DSH 原生插件页的 `update()` |
| npm registry、DSH 官方 bundle、本地链接/路径、tarball、私有仓库、其他 Git 托管站、分支/标签引用、monorepo 子目录 | 不显示。继续使用原有入口 |

仅支持公网 GitHub 且 bundle 位于仓库根目录的来源。已启用和已禁用的已安装 profile bundle 都会列出；原生更新会保留原来的启停状态。本插件只在插件页注册一个原生标签页，不提供 agent 工具。

## 使用方法

打开 **插件 → GitHub 更新**。列表显示所有已安装且受支持的 GitHub bundle，包括当前版本、滚动/已固定徽标和安装来源。**刷新列表** 可重新加载；DSH 的 `plugin-manager/changed` 事件也会自动触发刷新。更新器自身如果存在可执行操作，也会出现在列表中。

检查是逐个卡片的，只在你点击 **检查更新** 时发生。检查向 GitHub 查询默认分支 **HEAD**，读取该提交的 `package.json`，只有包名一致、版本是严格高于当前版本的稳定 SemVer，并且满足当前运行 DSH 的兼容性规则时（包含精确版本豁免）才提供更新。预发布版本、标签、GitHub Releases 或只移动提交但不提升版本都不算更新。没有缓存、后台检查或静默更新。

- **已固定的 bundle：** 发现新版本后，点击 **更新到 vX.Y.Z** 会调用原生插件页的 `update({ packageName, version, spec })`。确认、进度、日志、回滚和构建脚本审批全部由 DSH 处理；更新器不会为这条路径绘制自己的更新对话框或轮询 Host job。
- **滚动 bundle（非更新器自身）：** 发现新版本后，点击 **更新到 vX.Y.Z** 会先在更新器的小面板中确认，然后启动 Host 迁移任务。成功后 bundle 会固定到目标提交，之后的更新走原生路径。详见下文。
- **更新器自身：** 已固定的更新器和普通固定 bundle 一样通过原生 `update()` 更新。滚动安装的更新器则显示一次性的 **固定当前提交**；成功后这个操作永久消失，后续自更新走原生路径。

### 滚动来源首次迁移

滚动来源 `github:owner/repo` 无法原地原子更新，因为重新安装滚动来源可能再次拿到同一个有问题的 HEAD。迁移流程：

1. 从 profile 的 `pnpm-lock.yaml` 确认当前实际安装的提交，并记录 bundle 原有的启停状态。无法确认恢复点时，在改动任何内容前拒绝更新。
2. 移除旧包，再安装固定到目标提交的新包。
3. 如果安装或启动目标版本失败，则重新安装**旧提交**并恢复启停状态；如果恢复本身失败，面板会明确说明。
4. 如果 DSH 因构建脚本未获批准而暂停，面板会列出精确的 `pendingBuilds` 条目并等待。必须再次明确批准这些条目才会重试；不会自动批准。即使随后步骤失败，DSH 也会把构建脚本批准保留在 profile 中。

迁移期间请保持页面打开。更新器只在自己的小型 Host job 仍活动时轮询进度；移除开始后不能取消。滚动迁移不是原子操作；在短暂的移除、安装或恢复窗口中断 Host 进程，可能导致 bundle 处于已移除状态。

### 更新更新器自身

已固定的更新器自更新与普通固定 bundle 走同一原生 `update()` 路径，由 DSH 执行替换、确认、进度和恢复；插件重载后，结果由原生流程负责。

滚动安装的更新器会一次性显示 **固定当前提交**。确认后：

1. 更新器从 profile 的 `pnpm-lock.yaml` 验证当前已安装的确切提交。
2. DSH 把**同一个版本**重新安装并固定到该提交，同时保留启停状态。请求发出前，浏览器 `localStorage` 会保存待确认的固定记录；页面重载后，客户端通过 `self-status` 继续轮询直到得出结果。
3. 成功后来源变为固定提交，按钮永久消失；失败时 DSH 会恢复之前的滚动文件，操作仍可重试。标签或分支来源不符合条件，请用滚动地址安装或直接给完整提交。

### 无法更新或检查失败

被阻止的检查（如预发布候选、无效清单/版本、包名不一致、与当前 DSH 不兼容）会显示原因，不显示更新按钮。候选插件的兼容性判断沿用 DSH 的 `engines.dsh`/peer 规则，描述的是**候选插件**是否适配当前运行的 DSH；更新器自身的包刻意不声明 DSH 版本限制。

## 安装

要求：Node.js 20+、`PATH` 中有 `git`、DSH 包管理器（`pnpm`）可用，并使用 DSH 的 `web` profile。已测试的运行环境是 DSH `0.4.0-alpha.1`。不需要发布到 npm。

可以在插件面板用滚动仓库地址安装，再用一次性固定；也可以直接安装完整 commit，让更新器立刻具备通过原生更新路径自更新的条件：

```sh
SHA=$(gh api repos/mathangler/dsh-plugin-updater/commits/HEAD --jq .sha)
dsh plugin --profile web add "github:mathangler/dsh-plugin-updater#${SHA}"
```

重启 DSH（例如重新运行 `dsh web`），打开 **插件**，确认出现带图标的 **GitHub 更新**标签页。

如果所在网络无法访问 `github.com` 的 HTTPS、但已配置 SSH，请先配置 Git URL 重写（例如 `git config --global url."git@github.com:".insteadOf https://github.com/`），再安装上面的规范固定地址。当前 DSH/pnpm 会把所有 GitHub 依赖规格（包括 `git+ssh`）按 HTTPS 解析，因此更新器只使用规范的 `github:` 来源；它的 HTTPS 探测也遵循同一 Git 重写。

在插件面板的 **添加插件** 中也可以直接粘贴完整 commit：`github:mathangler/dsh-plugin-updater#<40 位 commit SHA>`。标签名、分支名、短 SHA、`git+ssh` 地址和裸仓库地址都不满足固定提交形式。面板安装完成后，如有提示请点击 **Enable now**。

开发时也可以链接本地目录：

```sh
npm install
dsh plugin --profile web add "$PWD"
```

本地目录链接按设计不属于可更新来源；这种安装下更新器仍能更新其他 GitHub 插件，但自身卡片不提供更新或固定操作。

## 网络与隐私

本机安装并登录 `gh` 时，检查使用已登录的 `gh` CLI（`gh api`）；更新器自身从不读取或保存你的令牌。`gh` 不可用或未登录时，回退到未登录的公开 GitHub REST API、`raw.githubusercontent.com`、contents API 和 `git ls-remote`。只请求公开仓库数据，不增加遥测或新的凭据存储。

迁移和固定任务在改动任何内容前，Host 会通过规范的 GitHub HTTPS 地址探测（遵循 Git URL 重写）；HTTPS 不可达就拒绝，SSH 探测只用于补充诊断，绝不会把 SSH 规格交给 pnpm。固定提交的原生更新由 DSH 自己探测并执行。原生更新的构建脚本审批由 DSH 处理；迁移任务的审批由更新器的 Host job 面板处理。

## 限制

- 只列出公网 GitHub 根目录来源的已安装 profile bundle。
- 未登录 GitHub API 限额为每小时 60 次；有已登录 `gh` CLI 时使用它对应的限额。若 `gh`、HTTP 端点与 Git 都不可用或受到限流，检查会以网络诊断失败。
- 只检查默认分支 **HEAD**，跳过预发布、标签、Releases 以及没有更高稳定 SemVer 的提交移动。
- 滚动迁移不是原子操作，见上文。迁移任务的待批准构建脚本保存在更新器 Host 内存中，Host 重启会丢失；DSH 仍可能在之后重试时列出待批准脚本。固定提交的原生更新使用 DSH 自身的批准持久化。
- 目标版本可能要求重启 DSH；DSH 提供 `restart-required` 时，原生对话框或迁移任务会报告。
- 不处理 DSH 自身或其他内置更新器。
- 由于本包不约束 DSH 版本，未来 DSH 的不兼容变化只会在运行时暴露；如果发生，请从 profile 中停用或移除更新器。

## 开发

```sh
npm install
npm test        # 单元测试
npm run check   # 语法检查
```

Host 半边位于 `lib/index.js`、`lib/core.js`、`lib/host.js`；浏览器半边是经典 ModuleLoader 脚本 `lib/client.js`。Host/Client 内部契约见 [`docs/CONTRACT.md`](docs/CONTRACT.md)。测试不会修改当前 DSH profile；任何真实更新流程验证都必须使用隔离的 DSH home/profile 和可丢弃的测试仓库。

## 许可证

MIT © 2026 mathangler，详见 [LICENSE](LICENSE)。
