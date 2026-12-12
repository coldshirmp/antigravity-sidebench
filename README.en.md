# antigravity-sidebench

**Files, Git and a terminal for every Antigravity project — right in the side panel.**

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org/)

antigravity-sidebench is an [Antigravity](https://antigravity.google) plugin that turns the side panel into a
small workbench: browse every project Antigravity knows about, edit files with Monaco, review diffs, run
Git per folder, and keep a PowerShell session next to your code. The same capabilities are exposed as MCP
tools, so the agent works against the same project-scoped sandbox you do.

English · [简体中文](README.md) · [Website](https://coldshirmp.github.io/antigravity-sidebench/) · [Liquid Glass version](https://coldshirmp.github.io/antigravity-sidebench/liquid-glass/) · [Changelog](CHANGELOG.md)

## Features

- **One tree for all projects** — reads `~/.gemini/config/projects/*.json` and groups every project by
  name; folders shared by several projects show up under each of them and edit the same files.
  Folders are read one level at a time as you expand them, so a huge `node_modules` or `.git` costs
  nothing until you open it.
- **Monaco editor** — syntax highlighting for js/ts/vue/json/html/css/md, plus py/java/cpp/php/rs/sql
  and other common text formats; keyword completion, find/replace, optional minimap and ligatures.
- **Image, SVG and README preview** — png/jpg/gif/webp/bmp/ico/avif images open right in the panel
  (checkerboard backdrop, click to switch between fit and 1:1); `.svg` and README files render by
  default with a one-click switch back to source, other Markdown starts in source; relative and
  remote images inside a README are both shown in place.
- **Safe manual save** — `Ctrl+S` writes through the local MCP server and verifies a content hash first,
  so an external change never gets silently overwritten.
- **Diff and history** — working-tree diffs rendered with diff2html, per-file history and commit views.
- **Git per folder** — status, stage/unstage, commit, pull/push, revert a single file, diff, log, show,
  branches and checkout, for each project folder that is a repository.
- **Integrated terminal** — a real PTY running PowerShell 7 (`pwsh`), with multiple tabs and its own
  theme/font settings; independent of the agent session.
- **Quick open** — `Ctrl+P` jumps to any file in the current project, images included.
- **Appearance settings** — UI and code fonts, font sizes, density, light/dark theme (follows Antigravity
  by default), editor and terminal options, each restorable to its default.
- **Agent-friendly** — `open_editor`, `load_all`, `read_file`, `read_image`, `save_file`, `create_file`,
  `terminal_*`, `git_*` and `settings_*` tools let the agent do the same work from chat.

## Requirements

- Antigravity with plugin/MCP-app support
- Node.js 20 or newer
- PowerShell 7 (`pwsh`) on `PATH` for the terminal tab
- Git, if you want the source-control features

## Install

### Option 1: prebuilt plugin (recommended)

1. Download [antigravity-sidebench-plugin.zip](https://github.com/coldshirmp/antigravity-sidebench/releases/latest/download/antigravity-sidebench-plugin.zip) — a fixed filename that always points at the latest release; the same archive is also attached with its version in the name.
2. Unzip it into your Antigravity plugins directory (the archive already contains the `antigravity-sidebench/` folder):

   ```powershell
   cd $env:USERPROFILE\.gemini\config\plugins
   Expand-Archive antigravity-sidebench-plugin.zip -DestinationPath .
   cd antigravity-sidebench
   npm install --omit=dev
   ```

   On macOS/Linux unzip it with `unzip`; the plugins directory is `~/.gemini/config/plugins`.
   `--omit=dev` installs only the native terminal binding (about 8 MB) — no build step and no site or editor sources.

3. Restart Antigravity, open **Customizations → Plugins**, and enable **antigravity-sidebench**.
4. Start the MCP server `antigravity-sidebench_editor` (the prefix comes from the plugin folder name).
5. Open the panel from the sidebar, or ask the agent to call `open_editor`.

### Option 2: from source

Needs Node.js 20 and the full build toolchain (about 150 MB of dependencies):

1. Clone the repository into your Antigravity plugins directory:

   ```powershell
   cd $env:USERPROFILE\.gemini\config\plugins
   git clone https://github.com/coldshirmp/antigravity-sidebench.git
   cd antigravity-sidebench
   npm install
   npm run build
   ```

   On macOS/Linux the plugins directory is `~/.gemini/config/plugins`.

2. Restart Antigravity, open **Customizations → Plugins**, and enable **antigravity-sidebench**.
3. Start the MCP server `antigravity-sidebench_editor` (the prefix comes from the plugin folder name).
4. Open the panel from the sidebar, or ask the agent to call `open_editor`.

After changing UI or server code, run `npm run build` again and restart the MCP server.

## Usage

| Action | How |
| --- | --- |
| Switch project | Project selector in the top bar (the number is pending changes) |
| Open a file | Click it in the tree, or `Ctrl+P` |
| Save | `Ctrl+S` or the **Save** button |
| New file | **New file** in the top bar |
| Preview | **Source / Preview** switch at the right of the editor chrome |
| Diff / history | Tabs above the editor |
| Git | **Source control** section of the tree |
| Terminal | **Terminal** tab, then `+` for another session |
| Settings | Gear icon in the top bar |

## Settings and data

Panel settings are stored by the local MCP server, so they survive restarts:

- Windows: `%APPDATA%\antigravity-sidebench\settings.json`
- macOS: `~/Library/Application Support/antigravity-sidebench/settings.json`
- Linux: `${XDG_CONFIG_HOME:-~/.config}/antigravity-sidebench/settings.json`

Set `SIDEBENCH_DATA_DIR` to use a different directory. `localStorage` is only a per-session cache,
because storage inside the panel iframe is not always available.

## Security model

- All file access happens in the MCP server; the iframe never touches the filesystem.
- Every path must resolve inside a project folder Antigravity has registered — `..` traversal and paths
  outside those roots are rejected.
- Every file appears in the tree, binaries and oversized files included. Opening is limited to UTF-8
  text up to 8 MB and images up to 10 MB; anything else says it cannot be opened.
- The tree lists everything — `node_modules`, `.git`, `dist`, `build`, virtualenvs and the rest. Only
  symlinks are skipped, so nothing in the tree can point outside the project folder.
- The `Ctrl+P` index only covers source: dependency, build and cache folders (`node_modules`, `.git`,
  `dist`, `build`, virtualenvs, ...) are skipped as a whole, while the tree still shows them. Set
  `SIDEBENCH_INDEX_ALL=1` before starting the server to index everything.
- Remote images referenced by a README are fetched by the local MCP server (http/https only, 5 MB per
  image) and loopback/private addresses are refused; the panel itself never reaches the network.
- The terminal runs with your user account and full shell privileges. Treat commands typed there like
  commands typed in any other terminal.

## Fonts

The panel self-hosts two open-source fonts, so nothing is fetched from a CDN:

- **Google Sans Flex** for UI text (Latin; CJK falls back to system sans-serif)
- **Google Sans Code** for the editor, diffs and terminal

Both are licensed under the SIL Open Font License 1.1; see `assets/fonts/OFL-googlesansflex.txt` and
`assets/fonts/OFL-googlesanscode.txt`. The build inlines the woff2 files into `dist/app.html` as
base64 because the host CSP blocks external resources.

## Development

```powershell
npm install
npm run build   # bundles ui/ + src/ into dist/app.html and dist/server.mjs
npm run pack    # writes out/antigravity-sidebench-<version>-plugin.zip (prebuilt plugin)
npm test        # end-to-end MCP test against a temporary fixture home
npm run changelog  # after editing CHANGELOG.md, refresh the data both sites read
```

When a real project fails to read, drive `dist/server.mjs` from a throwaway script instead of leaving it in
`scripts/`: a probe without assertions rots silently as the tool surface changes. Anything reusable belongs
in `scripts/test.mjs`.

Publishing a release:

1. Add a section for the new version to `CHANGELOG.md` (English + 中文), then run `npm run changelog`
2. Bump `version` in `package.json` and `plugin.json`
3. Commit, tag `vX.Y.Z` and push — the release workflow reads the changelog, publishes those notes and attaches both the source and the prebuilt plugin zip

Working on the Liquid Glass site:

```powershell
npm ci --prefix site-app
npm run dev --prefix site-app              # local preview at the root path
npm run build --prefix site-app            # builds into site/liquid-glass/ (CI runs this)
```

Project layout:

```text
antigravity-sidebench/
├── assets/fonts/        # self-hosted Google Sans Flex / Code (OFL)
├── assets/logo.svg
├── scripts/             # build and test scripts
├── src/                 # MCP server: files, Git, terminal, settings
├── ui/                  # panel UI: shell, editor, terminal, settings
├── site/                # landing page: site/index.html, no build step
├── site-app/            # Liquid Glass version: React 19 + Tailwind v4 + liquid-glass
│                        # builds into site/liquid-glass/ (generated, not committed)
├── CHANGELOG.md         # per-version notes in English and 中文 (releases + sites)
├── dist/                # build output (generated)
├── out/                 # packaged plugin zip (generated)
├── mcp_config.json
├── plugin.json
└── LICENSE
```

## Contributing

Issues and pull requests are welcome. Please keep a change focused, run `npm test` before opening a PR,
and describe the user-visible effect in the PR body.

## License

[MIT](LICENSE) © 2026 coldshirmp. The bundled fonts are under the SIL Open Font License 1.1.

antigravity-sidebench is an independent project and is not affiliated with or endorsed by Google.
Antigravity is a product of Google.
