# antigravity-sidebench

**把 Antigravity 每个项目的文件、Git 和终端，放进侧边面板。**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org/)

antigravity-sidebench 是一个 [Antigravity](https://antigravity.google) 插件，把右侧边栏变成一个小工作台：
浏览 Antigravity 已知的所有项目、用 Monaco 编辑文件、查看 diff、按文件夹执行 Git 操作，
并在代码旁边保留一个 PowerShell 会话。同一套能力也以 MCP 工具暴露出来，Agent 和你使用同一个
项目沙箱——你手动改的文件，Agent 也能读、能存。

[English](README.en.md) · 简体中文 · [官网](https://coldshirmp.github.io/antigravity-sidebench/) · [玻璃版官网](https://coldshirmp.github.io/antigravity-sidebench/liquid-glass/) · [更新日志](CHANGELOG.md)

## 功能

- **多项目统一文件树**：读取 `~/.gemini/config/projects/*.json`，按项目名分组；同一文件夹被多个
  项目引用时会分别出现在各自项目下，编辑任意一处即同一文件。目录随展开逐层读取，`node_modules`
  这类大目录在打开前不占开销。
- **文件树操作**：右键新建文件/文件夹、重命名、复制路径、在资源管理器中显示、删除；支持拖拽移动到其他文件夹。
- **多文件标签**：顶部标签栏同时打开多个文件；单击树为预览标签，双击或开始编辑后固定；按项目记住标签会话，支持 Ctrl+W / 中键关闭。
- **Monaco 编辑器**：js/ts/vue/json/html/css/md 以及 py/java/cpp/php/rs/sql 等常见文本格式的语法高亮；
  支持关键字补全、查找替换、小地图与字体连字。
- **图片、SVG 与 README 预览**：png/jpg/gif/webp/bmp/ico/avif 图片在面板内直接查看（透明棋盘格、
  点击切换适应窗口与 1:1）；`.svg` 与 README 默认渲染，可一键切回源码；其他 Markdown 默认源码；
  README 里的相对与外部图片都会就地显示。
- **安全的手动保存**：`Ctrl+S` 经由本地 MCP 服务写入，写前校验内容哈希，外部改动不会被静默覆盖。
- **Diff 与历史**：工作区改动用 diff2html 渲染，可查看单文件历史与提交内容。
- **按文件夹独立 Git**：每个是仓库的项目文件夹单独识别，支持状态、暂存/取消暂存、提交、拉取/推送、
  单文件撤销、diff、log、show、分支与切换。
- **内嵌终端**：真实的 PTY，运行 PowerShell 7（`pwsh`），可开多个标签，主题与字体独立配置，
  与 Agent 会话无关。
- **快速打开**：`Ctrl+P` 跳转到当前项目的任意文件（含可预览图片）。
- **外观设置**：界面/代码字体、字号、密度、明暗主题（默认跟随 Antigravity）、编辑器与终端选项，
  每一项都能单独恢复默认。
- **对 Agent 友好**：`open_editor`、`load_all`、`read_file`、`read_image`、`save_file`、`create_file`、
  `terminal_*`、`git_*`、`settings_*` 等工具，让 Agent 在对话里完成同样的操作。

## 环境要求

- 支持插件 / MCP App 的 Antigravity
- Node.js 20 或更高版本
- 终端标签需要 `PATH` 中有 PowerShell 7（`pwsh`）
- 需要源码管理功能时安装 Git

## 安装

### 方式一：安装包（推荐）

1. 下载 [antigravity-sidebench-0.1.3-plugin.zip](https://github.com/coldshirmp/antigravity-sidebench/releases/download/v0.1.3/antigravity-sidebench-0.1.3-plugin.zip)（3.7 MB，包内面板已构建好；Releases 里只放这一个插件包，源码归档由 GitHub 从标签自动生成）。
2. 解压到 Antigravity 插件目录（压缩包内已包含 `antigravity-sidebench/` 这一层）：

   ```powershell
   cd $HOME\.gemini\config\plugins
   Expand-Archive "$HOME\Downloads\antigravity-sidebench-0.1.3-plugin.zip" .
   cd antigravity-sidebench
   npm install --omit=dev
   ```

   macOS/Linux 用 `unzip` 解压，插件目录是 `~/.gemini/config/plugins`。压缩包不在「下载」目录时，
   把 `Expand-Archive` 那一行的路径换成实际位置。
   `--omit=dev` 只装终端用的原生依赖（约 8 MB），不需要构建，也不需要官网和编辑器源码。

3. 重启 Antigravity，打开 **Customizations → Plugins**，启用 **antigravity-sidebench**。
4. 启动 MCP 服务器 `antigravity-sidebench_editor`（前缀来自插件目录名）。
5. 在侧栏打开面板，或让 Agent 调用 `open_editor`。

### 方式二：从源码

需要 Node.js 20 与完整构建工具链（约 150 MB 依赖）：

1. 把仓库克隆到 Antigravity 插件目录：

   ```powershell
   cd $env:USERPROFILE\.gemini\config\plugins
   git clone https://github.com/coldshirmp/antigravity-sidebench.git
   cd antigravity-sidebench
   npm install
   npm run build
   ```

   macOS/Linux 的插件目录是 `~/.gemini/config/plugins`。

2. 重启 Antigravity，打开 **Customizations → Plugins**，启用 **antigravity-sidebench**。
3. 启动 MCP 服务器 `antigravity-sidebench_editor`（前缀来自插件目录名）。
4. 在侧栏打开面板，或让 Agent 调用 `open_editor`。

改过 UI 或服务端代码后，重新执行 `npm run build` 并重启 MCP 服务。

## 使用

| 操作 | 方式 |
| --- | --- |
| 切换项目 | 顶栏项目选择器（数字为待提交改动数） |
| 打开文件 | 点击文件树，或 `Ctrl+P` |
| 保存 | `Ctrl+S` 或顶栏 **保存** |
| 新建文件 | 顶栏 **新建文件** |
| 预览 | 编辑器上方右侧的「源码 / 预览」切换 |
| Diff / 历史 | 编辑器上方标签 |
| Git | 文件树中的 **源代码管理** 区域 |
| 终端 | **终端** 标签，点 `+` 新开会话 |
| 设置 | 顶栏齿轮按钮 |

## 设置与数据

面板设置由本地 MCP 服务写入磁盘，重启后仍然生效：

- Windows：`%APPDATA%\antigravity-sidebench\settings.json`
- macOS：`~/Library/Application Support/antigravity-sidebench/settings.json`
- Linux：`${XDG_CONFIG_HOME:-~/.config}/antigravity-sidebench/settings.json`

可用环境变量 `SIDEBENCH_DATA_DIR` 指定其它目录。`localStorage` 仅作同会话缓存，因为面板 iframe
内的同源存储并不总是可用。

## 安全边界

- 读写全部发生在 MCP 服务端，iframe 不直接访问文件系统。
- 路径必须落在 Antigravity 已注册的项目文件夹内；`..` 穿越与项目目录之外的路径一律拒绝。
- 文件树列出全部文件，二进制与超大文件也在内；编辑器可以打开 8 MB 以内的 UTF-8 文本，图片可预览 10 MB 以内的常见格式，其余会提示无法打开。
- 文件树展示完整目录，包括 `node_modules`、`.git`、`dist`、`build`、虚拟环境等；只跳过符号链接，避免树中的链接指向项目文件夹之外。
- `Ctrl+P` 的索引只收录源码：`node_modules`、`.git`、`dist`、`build`、虚拟环境等依赖与构建目录整棵跳过（文件树仍完整显示）；需要连依赖一起搜索时，启动前设 `SIDEBENCH_INDEX_ALL=1`。
- README 中的外部图片由本地 MCP 服务代取（仅 http/https、单体 5 MB 以内），并拒绝本地与私有网络地址；面板本身不直接联网。
- 终端以你的用户身份和完整 shell 权限运行，在其中的操作等同于在本机任何终端里的操作。

## 字体

面板自托管两款开源字体，不依赖 CDN：

- **Google Sans Flex**：界面文字（拉丁字符；中文回退到系统无衬线字体）
- **Google Sans Code**：编辑器、diff 与终端的等宽字体

两者均以 SIL Open Font License 1.1 发布，许可原文见 `assets/fonts/OFL-googlesansflex.txt` 与
`assets/fonts/OFL-googlesanscode.txt`。宿主 CSP 禁止外部资源，构建时会把 woff2 以 base64 内联进
`dist/app.html`。

## 开发

```powershell
npm install
npm run build   # 把 ui/ 与 src/ 打包成 dist/app.html、dist/server.mjs
npm run pack    # 生成 out/antigravity-sidebench-<version>-plugin.zip（免构建插件包）
npm test        # 用临时 fixture home 跑端到端 MCP 测试
npm run changelog  # 改完 CHANGELOG.md 后同步两个官网的数据
```

排查某个真实项目读不出来时，写一次性脚本连 `dist/server.mjs` 压一遍即可，不要把它留在 `scripts/`：
没有断言的脚本会随工具接口变化静默失效。能长期复用的用例请加进 `scripts/test.mjs`。

发布新版本：

1. 在 `CHANGELOG.md` 写上新版本一节（英文 + 中文），然后 `npm run changelog`
2. 把 `package.json`、`plugin.json` 的 `version` 一起改掉
3. 提交后打标签 `vX.Y.Z` 并推送，Release 工作流会读取 CHANGELOG 生成发布说明，并附上源码包与免构建插件包

玻璃版官网开发：

```powershell
npm ci --prefix site-app
npm run dev --prefix site-app              # 本地预览，根路径
npm run build --prefix site-app            # 构建到 site/liquid-glass/（CI 会自动执行）
```

目录结构：

```text
antigravity-sidebench/
├── assets/fonts/        # 自托管的 Google Sans Flex / Code（OFL）
├── assets/logo.svg
├── scripts/             # 构建与测试脚本
├── src/                 # MCP 服务：文件、Git、终端、设置
├── ui/                  # 面板 UI：外壳、编辑器、终端、设置
├── site/                # 官网静态页面：site/index.html，无需构建
├── site-app/            # 玻璃版官网源码：React 19 + Tailwind v4 + liquid-glass
│                        # 构建到 site/liquid-glass/（生成，不提交）
├── CHANGELOG.md         # 每个版本的中英文变更记录（发布说明与官网共用）
├── dist/                # 构建产物（生成，不提交）
├── out/                 # 打包产物：免构建插件包（生成，不提交）
├── mcp_config.json
├── plugin.json
└── LICENSE
```

## 参与贡献

欢迎提 Issue 和 PR。请保持改动聚焦，提交前先跑 `npm test`，并在 PR 描述里说明用户能看到的变化。

## 许可

[MIT](LICENSE) © 2026 coldshirmp。内置字体遵循 SIL Open Font License 1.1。

antigravity-sidebench 是独立项目，与 Google 无隶属关系，也未获得 Google 背书。Antigravity 是 Google 的产品。
