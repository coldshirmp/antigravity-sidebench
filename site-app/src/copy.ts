import { CHANGELOG } from './changelog'

export type Lang = 'en' | 'zh'

export type Copy = {
  nav: { features: string; install: string; keys: string; changelog: string; github: string; classic: string }
  hero: {
    eyebrow: string
    title: string
    lede: string
    install: string
    source: string
    meta: string
  }
  panel: { editor: string; diff: string; terminal: string; label: string }
  features: { eyebrow: string; title: string; lede: string; items: { title: string; body: string }[] }
  install: {
    eyebrow: string
    title: string
    lede: string
    copy: string
    copied: string
    download: string
    size: string
    s1: { title: string; body: string }
    s2: { title: string; body: string; note: string }
    s3: { title: string; body: string }
    s4: { title: string; body: string; note: string }
  }
  keys: { eyebrow: string; title: string; items: { keys: string[]; body: string }[] }
  changelog: { eyebrow: string; title: string; lede: string; latest: string }
  limits: { eyebrow: string; title: string; items: string[] }
  footer: { docs: string; license: string; fine: string; classic: string }
  language: string
}

export const COPY: Record<Lang, Copy> = {
  en: {
    nav: { features: 'Features', install: 'Install', keys: 'Keys', changelog: 'Changelog', github: 'GitHub', classic: 'Classic version' },
    hero: {
      eyebrow: 'Antigravity plugin',
      title: 'Files, Git and a terminal, in the side panel.',
      lede: 'antigravity-sidebench turns the side panel into a small workbench: every project’s files, a Monaco editor that checks the file before it writes, Git for each folder, and a real PowerShell session. The agent works in the same sandbox you do.',
      install: 'Install antigravity-sidebench',
      source: 'View source',
      meta: 'MIT · Node.js 20+ · PowerShell 7 · MCP tools included',
    },
    panel: { editor: 'Editor', diff: 'Diff', terminal: 'Terminal', label: 'Panel views' },
    features: {
      eyebrow: 'What it does',
      title: 'A workbench, not a preview pane.',
      lede: 'Six things the panel does, all against the project folders Antigravity already knows about.',
      items: [
        {
          title: 'One tree, every project',
          body: 'antigravity-sidebench reads Antigravity’s project registry and groups folders by project. A folder shared by two projects appears under both and edits the same files.',
        },
        {
          title: 'Nothing hidden',
          body: 'node_modules, .git, dist, binaries: every file is listed. Each folder is read when you expand it, so a large repository still opens at once.',
        },
        {
          title: 'An editor that checks first',
          body: 'Monaco brings highlighting, find and replace. Ctrl+S verifies the file’s hash before writing, so a change made outside the panel is never overwritten.',
        },
        {
          title: 'Diffs and history',
          body: 'Working-tree changes render with diff2html. Open a file’s history, or a commit, without leaving the panel.',
        },
        {
          title: 'Git for each folder',
          body: 'Status, stage, unstage, commit, pull, push, revert, log, show, branches and checkout — per repository, not per workspace.',
        },
        {
          title: 'A real terminal',
          body: 'PowerShell 7 in a PTY, with tabs and its own font and theme settings, running beside your code and independent of the agent.',
        },
      ],
    },
    install: {
      eyebrow: 'Install',
      title: 'Four steps, about two minutes.',
      lede: 'Node.js 20 or newer and PowerShell 7 on your PATH. Git, for the source-control features.',
      copy: 'Copy install commands',
      copied: 'Copied',
      download: 'Download the latest version',
      size: '3.7 MB',
      s1: {
        title: 'Download the package',
        body: 'The panel inside is already built, so there is nothing to compile on your machine and no source archive to fetch.',
      },
      s2: {
        title: 'Unzip into the plugins folder',
        body: 'The archive already carries the plugin folder, so unzipping here puts it in place. If the file landed somewhere else, change the path in the second line.',
        note: 'On macOS or Linux the plugins folder is ~/.gemini/config/plugins — unzip it there instead.',
      },
      s3: {
        title: 'Install the runtime dependency',
        body: 'Only the native dependency the terminal needs, about 8 MB. No build toolchain, no editor or site sources.',
      },
      s4: {
        title: 'Restart and enable',
        body: 'Restart Antigravity, open Customizations → Plugins and enable antigravity-sidebench.',
        note: 'Then start the MCP server antigravity-sidebench_editor and open the panel from the sidebar, or let the agent call open_editor.',
      },
    },
    keys: {
      eyebrow: 'Keys',
      title: 'Two shortcuts do most of the work.',
      items: [
        { keys: ['Ctrl', 'P'], body: 'Quick open a file in the current project.' },
        { keys: ['Ctrl', 'S'], body: 'Save, after the hash check.' },
      ],
    },
    changelog: {
      eyebrow: 'Changelog',
      title: 'Every release, in one place.',
      lede: 'What changed in each published version, newest first.',
      latest: 'Latest',
    },
    limits: {
      eyebrow: 'Boundaries',
      title: 'What it touches.',
      items: [
        'Reads and writes run in the local MCP server; the panel never touches the filesystem directly.',
        'Every path must resolve inside a project folder Antigravity registered. Traversal above those roots is rejected.',
        'Symlinks are skipped. The editor opens UTF-8 text up to 8 MB; binary and larger files stay listed in the tree.',
        'The terminal runs with your account and full shell privileges — commands typed there count as commands typed anywhere.',
      ],
    },
    footer: {
      docs: 'Documentation',
      license: 'License',
      fine: 'Independent project, not affiliated with or endorsed by Google. Antigravity is a Google product. Google Sans Flex and Google Sans Code are used under the SIL Open Font License 1.1.',
      classic: 'Classic version',
    },
    language: '中文',
  },
  zh: {
    nav: { features: '功能', install: '安装', keys: '快捷键', changelog: '更新日志', github: 'GitHub', classic: '经典版' },
    hero: {
      eyebrow: 'Antigravity 插件',
      title: '文件、Git 与终端，都在侧边栏里。',
      lede: 'antigravity-sidebench 把侧边栏变成一张小工作台：每个项目的文件、写入前会校验的 Monaco 编辑器、按文件夹独立的 Git，以及一个真实的 PowerShell 会话。Agent 与你共用同一个沙箱。',
      install: '安装 antigravity-sidebench',
      source: '查看源码',
      meta: 'MIT · Node.js 20+ · PowerShell 7 · 自带 MCP 工具',
    },
    panel: { editor: '编辑器', diff: '差异', terminal: '终端', label: '面板视图' },
    features: {
      eyebrow: '它做什么',
      title: '是工作台，不是预览窗。',
      lede: '面板能做六件事，全部作用在 Antigravity 已登记的项目文件夹上。',
      items: [
        {
          title: '一棵树，装下所有项目',
          body: 'antigravity-sidebench 读取 Antigravity 的项目登记表，按项目分组文件夹。被两个项目共用的文件夹会同时出现在两边，编辑的是同一份文件。',
        },
        {
          title: '一个文件都不少',
          body: 'node_modules、.git、dist、二进制文件都会列出。每个文件夹在展开时才读取，所以再大的仓库也能立刻打开。',
        },
        {
          title: '写入前先校验的编辑器',
          body: 'Monaco 提供高亮、查找与替换。Ctrl+S 会先校验文件哈希再写入，面板之外的改动不会被静默覆盖。',
        },
        {
          title: '差异与历史',
          body: '工作区改动由 diff2html 渲染。查看单个文件的历史或某次提交，不用离开面板。',
        },
        {
          title: '每个文件夹独立 Git',
          body: '状态、暂存、取消暂存、提交、拉取、推送、撤销、log、show、分支与切换——按仓库而不是按工作区。',
        },
        {
          title: '真正的终端',
          body: '运行在 PTY 里的 PowerShell 7，多个标签页，字体与主题独立配置，就摆在代码旁边，不依赖 Agent 会话。',
        },
      ],
    },
    install: {
      eyebrow: '安装',
      title: '四步，大约两分钟。',
      lede: '需要 Node.js 20 以上、PATH 中的 PowerShell 7；使用源码管理功能时还需 Git。',
      copy: '复制安装命令',
      copied: '已复制',
      download: '下载最新版本',
      size: '3.7 MB',
      s1: {
        title: '下载插件包',
        body: '包里的面板已经构建好，不需要在本机编译，也不需要下载源码。',
      },
      s2: {
        title: '解压到插件目录',
        body: '包内已经带着插件目录这一层，解压到这里就位。压缩包不在「下载」目录时，把第二行里的路径换成实际位置。',
        note: 'macOS 或 Linux：插件目录是 ~/.gemini/config/plugins，用 unzip 解压到那里即可。',
      },
      s3: {
        title: '安装运行依赖',
        body: '只装终端用到的原生依赖，约 8 MB，不需要构建工具链，也不需要编辑器或官网的源码。',
      },
      s4: {
        title: '重启并启用',
        body: '重启 Antigravity，打开「Customizations → Plugins」启用 antigravity-sidebench。',
        note: '再启动 MCP 服务器 antigravity-sidebench_editor，从侧栏打开面板；也可以让 Agent 调用 open_editor。',
      },
    },
    keys: {
      eyebrow: '快捷键',
      title: '两个快捷键完成大部分操作。',
      items: [
        { keys: ['Ctrl', 'P'], body: '在当前项目里快速打开文件。' },
        { keys: ['Ctrl', 'S'], body: '校验哈希后保存。' },
      ],
    },
    changelog: {
      eyebrow: '更新日志',
      title: '每一版改了什么。',
      lede: '按时间倒序，记录每个已发布版本的变化。',
      latest: '最新',
    },
    limits: {
      eyebrow: '边界',
      title: '它会碰到什么。',
      items: [
        '读写都发生在本地 MCP 服务里，面板不直接访问文件系统。',
        '所有路径都必须落在 Antigravity 已登记的项目文件夹内，越过这些根目录的路径一律拒绝。',
        '符号链接会被跳过。编辑器能打开 8 MB 以内的 UTF-8 文本；二进制与更大的文件仍然留在树里。',
        '终端以你的账号和完整 shell 权限运行——在这里敲的命令，等同于在任何终端里敲的命令。',
      ],
    },
    footer: {
      docs: '文档',
      license: '许可',
      fine: '独立项目，与 Google 无隶属关系，也未获得其背书。Antigravity 是 Google 的产品。Google Sans Flex 与 Google Sans Code 依 SIL Open Font License 1.1 使用。',
      classic: '经典版',
    },
    language: 'EN',
  },
}

export const REPO = 'https://github.com/coldshirmp/antigravity-sidebench'

export const DOWNLOAD_FILE = `antigravity-sidebench-${CHANGELOG[0].version}-plugin.zip`

/** Same two steps the README prints, against the file the browser just downloaded. */
export const UNZIP_COMMANDS = `cd $HOME\\.gemini\\config\\plugins
Expand-Archive "$HOME\\Downloads\\${DOWNLOAD_FILE}" .`

export const INSTALL_COMMANDS = `cd antigravity-sidebench
npm install --omit=dev`

/** One package per release, so the link names the version it belongs to. */
export const DOWNLOAD_URL = `${REPO}/releases/download/v${CHANGELOG[0].version}/${DOWNLOAD_FILE}`
