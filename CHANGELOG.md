# Changelog

Every published version of antigravity-sidebench, newest first. The release
workflow reads this file, so GitHub releases and both sites stay in sync.
`npm run changelog` regenerates the site data after an edit.

## 0.1.3 — 2026-12-12

### English
- The download button on both sites fetches the build it names: `antigravity-sidebench-<version>-plugin.zip`, 3.7 MB with the panel already built. The wording is a download, not a trip to a release page.
- A release now carries one package — the plugin zip. The source archives are the ones GitHub generates from the tag, so nothing is duplicated.
- `npm run build` clears `dist/` first and `npm run pack` warns about unexpected files there, so an archive can no longer pick up leftovers from an older build (that shipped the same plugin at 6.7 MB instead of 3.7 MB).

### 中文
- 两套官网的下载按钮直接下载它标注的那个版本：`antigravity-sidebench-<version>-plugin.zip`，3.7 MB，面板已构建好；文案统一成「下载最新版本」，不再跳去 Release 页面。
- 一个 Release 只挂一个插件包；源码归档用 GitHub 从标签自动生成的两份，不再重复上传。
- 构建前清空 `dist/`，打包时对多余文件给出警告，插件包不会再混入旧构建的残留（此前同一份插件包会出现 6.7 MB 与 3.7 MB 两种体积）。

## 0.1.2 — 2026-12-12

### English
- Both sites gained a one-click download button for the prebuilt plugin package, so installing no longer starts with a clone and a build.
- The sites document the prebuilt package only now — download, unzip, `npm install --omit=dev`, restart — and the source build lives in the README.

### 中文
- 两套官网加了「一键下载」按钮，安装不再从克隆仓库和构建开始。
- 官网只保留构建版安装说明：下载、解压、`npm install --omit=dev`、重启；从源码构建的做法放在 README 里。

## 0.1.1 — 2026-12-12

### English
- Build-free install: every release now ships `antigravity-sidebench-<version>-plugin.zip`, a 3.7 MB archive with `dist/`, `plugin.json` and the docs already built, so you unzip it into the plugins directory and run `npm install --omit=dev`.
- Runtime dependencies are trimmed to node-pty alone: Monaco, xterm, the MCP SDK, markdown-it, diff2html and dompurify are bundled into `dist/` and now live in devDependencies. Installing drops from about 155 MB of dependencies plus a build to 7.7 MB in a couple of seconds.
- `npm run pack` builds the plugin archive locally, and the release workflow attaches it to every GitHub release next to the source zip.
- Both READMEs split installation into "plugin package" and "from source", and the release notes document both paths.

### 中文
- 新增免构建安装：每个 Release 都附带 `antigravity-sidebench-<version>-plugin.zip`，3.7 MB，内含已构建好的 `dist/`、`plugin.json` 与文档，解压到插件目录后执行 `npm install --omit=dev` 即可使用。
- 运行时依赖只剩 node-pty：Monaco、xterm、MCP SDK、markdown-it、diff2html、dompurify 全部打进 `dist/`，改为 devDependencies。安装从约 155 MB 依赖再加一次构建，降到 7.7 MB、几秒完成。
- 本地可用 `npm run pack` 生成插件包，发布工作流会把它连同源码包一起挂到每个 GitHub Release。
- 中英文 README 的安装说明拆成「安装包」与「从源码」两条路径，Release 说明同步更新。

## 0.1.0 — 2026-12-12

### English
- File icons follow the file type across the tree, the editor tabs and Ctrl+P: dedicated multi-colour glyphs for languages, configs, markup, images, archives and fonts, plus folder glyphs that show expanded and repository state.
- Four complete icon sets — Material, VS Code Icons, Catppuccin and Tabler — switchable under Settings → Interface; the choice previews instantly and is remembered per user.
- Light theme readability: icon colours are now darkened at runtime to a contrast target against white instead of a fixed brightness filter. A new Light contrast slider (1.4–5.5, default 3.2:1) tunes that target, previews while dragging, and rolls back when you cancel.
- Fixed VS Code Icons and Tabler rendering: both are drawn on 32px and 24px grids but were rendered inside a 16px viewBox, so strokes looked oversized and glyphs were clipped at the edges. Grids now come from the source sets.
- The New File / New Folder row uses the same monochrome line icons as the rest of the chrome.

### 中文
- 文件图标按类型区分，覆盖文件树、编辑器标签栏与 Ctrl+P：语言、配置、标记、图片、压缩包、字体各有专用多色图标，文件夹图标还会区分展开状态与仓库根目录。
- 四套完整图标主题：Material、VS Code Icons、Catppuccin、Tabler，可在「设置 → 界面」切换，切换即时预览并按用户记忆。
- 浅色主题可读性：不再用固定的亮度滤镜压暗，改为在运行时把图标颜色压到对白底的目标对比度。新增「浅色对比度」滑块（1.4–5.5，默认 3.2:1），拖动时即时预览，取消后回到已保存的值。
- 修复 VS Code Icons 与 Tabler 的显示问题：两套图标分别绘制在 32px 与 24px 网格上，此前被渲染进 16px 的 viewBox，导致线条偏粗、边缘被裁切；现在按源集合的网格渲染。
- 「新建文件 / 新建文件夹」输入行改用与界面一致的单色线性图标。

## 0.0.9 — 2026-12-12

### English
- File tree: right-click a file or folder to create files/folders, rename, copy path, reveal in the system file manager, or delete with confirmation.
- Drag files and folders onto another folder to move them inside the same project sandbox; open tabs follow renamed and moved paths.
- Added app-only file operations (`create_dir`, `rename_path`, `move_path`, `delete_path`, `reveal_path`) with sandbox checks.
- Each project folder row now has inline New File / New Folder actions; the name input appears directly in the tree at its sorted position, like VS Code. Right-click menus close on outside click, support clipboard fallback, and flip upward near the bottom edge.

### 中文
- 文件树：右键文件或文件夹可新建文件/文件夹、重命名、复制路径、在资源管理器中显示，以及带确认的删除。
- 支持把文件和文件夹拖到另一个文件夹内移动（仍受项目沙箱约束）；已打开的标签会跟随重命名与移动。
- 新增仅供面板使用的文件操作（`create_dir`、`rename_path`、`move_path`、`delete_path`、`reveal_path`），全部沿用沙箱校验。
- 每个项目文件夹行都带「新建文件 / 新建文件夹」入口；输入行直接出现在文件树的排序位置，体验接近 VS Code。右键菜单支持点击外部关闭、剪贴板降级复制，并会在靠近底部时向上展开。

## 0.0.8 — 2026-12-12

### English
- Multi-tab editor: open several files in one editor column with a scrollable tab bar; preview tabs (single-click in the tree) vs pinned tabs (double-click, edit, Ctrl+P, or Git).
- Per-project tab sessions persist in the browser (`localStorage`): switching projects restores that project's tabs and active file.
- Close tabs with the × button, middle-click, or Ctrl+W.

### 中文
- 多标签编辑：编辑区顶部标签栏可同时打开多个文件；单击树为预览标签（斜体、可被替换），双击/编辑/Ctrl+P/Git 打开为固定标签。
- 按项目记住标签与当前文件（`localStorage`），切换项目后恢复各自会话。
- 可用标签上的 ×、中键或 Ctrl+W 关闭标签。

## 0.0.7 — 2026-12-10

### English
- Source control lines up with the file tree, with a select-all checkbox in the staged and unstaged sections.
- Discard several changes at once: the red “Discard selected” action asks for confirmation, restores tracked files from HEAD and deletes untracked ones.
- Every changed file shows its own `+added −removed` counts, each section shows the total, and untracked files count as additions.
- The branch switcher is a dropdown with the full branch name — no truncation, wrapping for long names, and it opens upward when the panel bottom is close.
- Row actions cover the line counts on hover instead of reserving width, so file names get more room; rows also highlight on keyboard focus.
- Git paths with non-ASCII names resolve correctly, so badges and line counts work for Chinese file names.
- `git_revert` accepts several paths and reports per-file failures; `git_status` and `load_all` include line counts per change.

### 中文
- 源代码管理面板与文件树左对齐，已暂存 / 未暂存两个分区都带全选框。
- 支持一次丢弃多个改动：红色「丢弃所选」先弹确认，已跟踪文件恢复为 HEAD，未跟踪文件会被删除。
- 每个改动文件显示 `+新增 -删除` 行数，分区标题显示合计，未跟踪文件按新增计。
- 分支切换改为下拉列表，完整显示分支名、不截断，长名字换行，靠近底部时向上展开。
- 行内操作按钮悬停时覆盖在行数上，不再预留宽度，文件名可用空间更大；键盘聚焦时整行高亮。
- 修复中文文件名在 Git 状态中的路径解析，徽标和行数统计都能正确匹配。
- `git_revert` 支持传入多个路径并逐个报告失败；`git_status`、`load_all` 返回每个改动的行数统计。

## 0.0.6 — 2026-12-09

### English
- Liquid Glass variant of the site at `/liquid-glass`, linked from the classic site.
- Paged Ctrl+P index, so quick open stays responsive in very large projects.
- READMEs updated for both sites.

### 中文
- 新增 `/liquid-glass` 液态玻璃版官网，并与经典版互相链接。
- Ctrl+P 快速打开改为分页索引，超大项目里也保持响应。
- 两个 README 同步更新。

## 0.0.5 — 2026-12-09

### English
- Image, SVG and README previews: PNG/JPG/GIF/WebP/BMP up to 10 MB on a transparency checkerboard, rendered SVG and Markdown with one-click switch back to source. Relative images are inlined; remote images are fetched by the local server.
- Site: scroll reveals and header polish.

### 中文
- 图片、SVG 与 README 预览：10 MB 以内的 PNG/JPG/GIF/WebP/BMP 带透明棋盘格，SVG 与 Markdown 默认渲染，可一键切回源码；相对图片内联，远程图片由本地服务抓取。
- 官网增加滚动出现动画，打磨头部细节。

## 0.0.4 — 2026-12-08

### English
- Full product name everywhere, and a Chinese README by default.
- Landing page deployed to GitHub Pages, with canonical URL and social metadata.

### 中文
- 统一使用完整产品名，README 默认中文。
- 官网部署到 GitHub Pages，补齐 canonical 与社交分享元信息。

## 0.0.3 — 2026-12-08

### English
- Landing page with light/dark theme switching and a live panel preview.

### 中文
- 上线官网：支持明暗主题切换与面板预览。

## 0.0.2 — 2026-12-08

### English
- The tree lists every file and reads folders on demand, so large repositories open instantly.
- Release workflow builds on tag and publishes a source package only.

### 中文
- 文件树列出所有文件、目录按需加载，大仓库也能立即打开。
- 发布流程：打标签即构建，仅发布源码包。

## 0.0.1 — 2026-12-08

### English
- First release: multi-project file tree, Monaco editor with hash-checked saves, per-folder Git, a PowerShell 7 terminal and MCP tools.

### 中文
- 首个版本：多项目文件树、带哈希校验保存的 Monaco 编辑器、按文件夹的 Git、PowerShell 7 终端与 MCP 工具。
