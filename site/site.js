/* antigravity-sidebench site: tab strip in the preview, copy button, EN/中文. No framework. */

const I18N = {
  en: {
    skip: 'Skip to content',
    'nav.features': 'Features',
    'nav.install': 'Install',
    'nav.keys': 'Keys',
    'nav.changelog': 'Changelog',
    'nav.glass': 'Glass version',
    'hero.eyebrow': 'Antigravity plugin',
    'hero.title': 'Files, Git and a terminal, in the side panel.',
    'hero.lede': 'antigravity-sidebench turns the side panel into a small workbench: every project’s files, a Monaco editor that checks the file before it writes, image/SVG/README previews, Git for each folder, and a real PowerShell session. The agent works in the same sandbox you do.',
    'hero.cta.install': 'Install antigravity-sidebench',
    'hero.cta.source': 'View source',
    'hero.meta.agent': 'MCP tools included',
    'panel.tab.editor': 'Editor',
    'panel.tab.diff': 'Diff',
    'panel.tab.terminal': 'Terminal',
    'panel.status.saved': 'Saved',
    'panel.caption': 'Preview of the antigravity-sidebench panel: a project file tree beside an editor, with Diff and Terminal tabs.',
    'features.eyebrow': 'What it does',
    'features.title': 'A workbench, not a preview pane.',
    'features.lede': 'Seven things the panel does, all against the project folders Antigravity already knows about.',
    'f1.title': 'One tree, every project',
    'f1.body': 'antigravity-sidebench reads Antigravity’s project registry and groups folders by project. A folder shared by two projects appears under both and edits the same files.',
    'f2.title': 'Nothing hidden',
    'f2.body': 'node_modules, .git, dist, binaries: every file is listed. Each folder is read when you expand it, so a large repository still opens at once.',
    'f3.title': 'An editor that checks first',
    'f3.body': 'Monaco brings highlighting, find and replace. Ctrl+S verifies the file’s hash before writing, so a change made outside the panel is never overwritten.',
    'f4.title': 'Diffs and history',
    'f4.body': 'Working-tree changes render with diff2html. Open a file’s history, or a commit, without leaving the panel.',
    'f5.title': 'Git for each folder',
    'f5.body': 'Status, stage, unstage, commit, pull, push, revert, log, show, branches and checkout — per repository, not per workspace.',
    'f6.title': 'A real terminal',
    'f6.body': 'PowerShell 7 in a PTY, with tabs and its own font and theme settings, running beside your code and independent of the agent.',
    'f7.title': 'Images, SVG and README, rendered',
    'f7.body': 'PNG, JPG, GIF, WebP and BMP preview up to 10 MB on a transparency checkerboard; SVG and README render by default with a one-click switch back to source. Relative images are inlined, and remote ones are fetched by the local server.',
    'install.eyebrow': 'Install',
    'install.title': 'Four steps, about two minutes.',
    'install.lede': 'Node.js 20 or newer and PowerShell 7 on your PATH. Git, for the source-control features.',
    'install.s1.title': 'Download the package',
    'install.s1.body': 'The panel inside is already built, so there is nothing to compile on your machine and no source archive to fetch.',
    'install.s1.download': 'Download the latest version',
    'install.s1.size': '3.7 MB',
    'install.s2.title': 'Unzip into the plugins folder',
    'install.s2.body': 'The archive already carries the plugin folder, so unzipping here puts it in place. If the file landed somewhere else, change the path in the second line.',
    'install.s2.note': 'On macOS or Linux the plugins folder is ~/.gemini/config/plugins — unzip it there instead.',
    'install.s3.title': 'Install the runtime dependency',
    'install.s3.body': 'Only the native dependency the terminal needs, about 8 MB. No build toolchain, no editor or site sources.',
    'install.s4.title': 'Restart and enable',
    'install.s4.body': 'Restart Antigravity, open Customizations → Plugins and enable antigravity-sidebench.',
    'install.s4.note': 'Then start the MCP server antigravity-sidebench_editor and open the panel from the sidebar, or let the agent call open_editor.',
    'copy.action': 'Copy the install commands',
    'keys.eyebrow': 'Keys',
    'keys.title': 'Two shortcuts do most of the work.',
    'keys.p': 'Quick open a file in the current project.',
    'keys.s': 'Save, after the hash check.',
    'changelog.eyebrow': 'Changelog',
    'changelog.title': 'Every release, in one place.',
    'changelog.lede': 'What changed in each published version, newest first.',
    'changelog.latest': 'Latest',
    'limits.eyebrow': 'Boundaries',
    'limits.title': 'What it touches.',
    'limits.1': 'Reads and writes run in the local MCP server; the panel never touches the filesystem directly.',
    'limits.2': 'Every path must resolve inside a project folder Antigravity registered. Traversal above those roots is rejected.',
    'limits.3': 'Symlinks are skipped. The editor opens UTF-8 text up to 8 MB and images up to 10 MB; larger files stay listed in the tree. Remote README images are fetched by the local server (http/https, 5 MB, public hosts only).',
    'limits.4': 'The terminal runs with your account and full shell privileges — commands typed there count as commands typed anywhere.',
    'footer.docs': 'Documentation',
    'footer.glass': 'Liquid Glass version',
    'footer.license': 'License',
    'footer.fine': 'Independent project, not affiliated with or endorsed by Google. Antigravity is a Google product. Google Sans Flex and Google Sans Code are used under the SIL Open Font License 1.1.',
    'copy.copied': 'Copied',
    'copy.failed': 'Copy failed',
    'theme.auto': 'system',
    'theme.light': 'light',
    'theme.dark': 'dark',
    'theme.aria': 'Theme: {name} — switch to {next}',
  },
  zh: {
    skip: '跳到正文',
    'nav.features': '功能',
    'nav.install': '安装',
    'nav.keys': '快捷键',
    'nav.changelog': '更新日志',
    'nav.glass': '玻璃版',
    'hero.eyebrow': 'Antigravity 插件',
    'hero.title': '文件、Git 与终端，都在侧边栏里。',
    'hero.lede': 'antigravity-sidebench 把侧边栏变成一张小工作台：每个项目的文件、写入前会校验的 Monaco 编辑器、图片 / SVG / README 预览、按文件夹独立的 Git，以及一个真实的 PowerShell 会话。Agent 与你共用同一个沙箱。',
    'hero.cta.install': '安装 antigravity-sidebench',
    'hero.cta.source': '查看源码',
    'hero.meta.agent': '自带 MCP 工具',
    'panel.tab.editor': '编辑器',
    'panel.tab.diff': '差异',
    'panel.tab.terminal': '终端',
    'panel.status.saved': '已保存',
    'panel.caption': '面板预览：项目文件树与编辑器并排，另有「差异」和「终端」两个标签页。',
    'features.eyebrow': '它做什么',
    'features.title': '是工作台，不是预览窗。',
    'features.lede': '面板能做七件事，全部作用在 Antigravity 已登记的项目文件夹上。',
    'f1.title': '一棵树，装下所有项目',
    'f1.body': 'antigravity-sidebench 读取 Antigravity 的项目登记表，按项目分组文件夹。被两个项目共用的文件夹会同时出现在两边，编辑的是同一份文件。',
    'f2.title': '一个文件都不少',
    'f2.body': 'node_modules、.git、dist、二进制文件都会列出。每个文件夹在展开时才读取，所以再大的仓库也能立刻打开。',
    'f3.title': '写入前先校验的编辑器',
    'f3.body': 'Monaco 提供高亮、查找与替换。Ctrl+S 会先校验文件哈希再写入，面板之外的改动不会被静默覆盖。',
    'f4.title': '差异与历史',
    'f4.body': '工作区改动由 diff2html 渲染。查看单个文件的历史或某次提交，不用离开面板。',
    'f5.title': '每个文件夹独立 Git',
    'f5.body': '状态、暂存、取消暂存、提交、拉取、推送、撤销、log、show、分支与切换——按仓库而不是按工作区。',
    'f6.title': '真正的终端',
    'f6.body': '运行在 PTY 里的 PowerShell 7，多个标签页，字体与主题独立配置，就摆在代码旁边，不依赖 Agent 会话。',
    'f7.title': '图片、SVG 与 README 直接渲染',
    'f7.body': 'PNG、JPG、GIF、WebP、BMP 等图片可在透明棋盘格上预览（上限 10 MB）；SVG 与 README 默认渲染，一键切回源码。相对图片就地内联，外部图片由本地服务代取。',
    'install.eyebrow': '安装',
    'install.title': '四步，大约两分钟。',
    'install.lede': '需要 Node.js 20 以上、PATH 中的 PowerShell 7；使用源码管理功能时还需 Git。',
    'install.s1.title': '下载插件包',
    'install.s1.body': '包里的面板已经构建好，不需要在本机编译，也不需要下载源码。',
    'install.s1.download': '下载最新版本',
    'install.s1.size': '3.7 MB',
    'install.s2.title': '解压到插件目录',
    'install.s2.body': '包内已经带着插件目录这一层，解压到这里就位。压缩包不在「下载」目录时，把第二行里的路径换成实际位置。',
    'install.s2.note': 'macOS 或 Linux：插件目录是 ~/.gemini/config/plugins，用 unzip 解压到那里即可。',
    'install.s3.title': '安装运行依赖',
    'install.s3.body': '只装终端用到的原生依赖，约 8 MB，不需要构建工具链，也不需要编辑器或官网的源码。',
    'install.s4.title': '重启并启用',
    'install.s4.body': '重启 Antigravity，打开「Customizations → Plugins」启用 antigravity-sidebench。',
    'install.s4.note': '再启动 MCP 服务器 antigravity-sidebench_editor，从侧栏打开面板；也可以让 Agent 调用 open_editor。',
    'copy.action': '复制安装命令',
    'keys.eyebrow': '快捷键',
    'keys.title': '两个快捷键完成大部分操作。',
    'keys.p': '在当前项目里快速打开文件。',
    'keys.s': '校验哈希后保存。',
    'changelog.eyebrow': '更新日志',
    'changelog.title': '每一版改了什么。',
    'changelog.lede': '按时间倒序，记录每个已发布版本的变化。',
    'changelog.latest': '最新',
    'limits.eyebrow': '边界',
    'limits.title': '它会碰到什么。',
    'limits.1': '读写都发生在本地 MCP 服务里，面板不直接访问文件系统。',
    'limits.2': '所有路径都必须落在 Antigravity 已登记的项目文件夹内，越过这些根目录的路径一律拒绝。',
    'limits.3': '符号链接会被跳过。编辑器能打开 8 MB 以内的 UTF-8 文本，图片可预览 10 MB 以内的常见格式；更大的文件仍然留在树里。外部图片由本地服务代取（仅 http/https、5 MB、限公网地址）。',
    'limits.4': '终端以你的账号和完整 shell 权限运行——在这里敲的命令，等同于在任何终端里敲的命令。',
    'footer.docs': '文档',
    'footer.glass': '液态玻璃版',
    'footer.license': '许可',
    'footer.fine': '独立项目，与 Google 无隶属关系，也未获得其背书。Antigravity 是 Google 的产品。Google Sans Flex 与 Google Sans Code 依 SIL Open Font License 1.1 使用。',
    'copy.copied': '已复制',
    'copy.failed': '复制失败',
    'theme.auto': '跟随系统',
    'theme.light': '浅色',
    'theme.dark': '深色',
    'theme.aria': '主题：{name}，点击切换到{next}',
  },
};

const langToggle = document.getElementById('lang-toggle');
const themeToggle = document.getElementById('theme-toggle');
const themeMeta = document.getElementById('theme-color-meta');
const THEME_ORDER = ['auto', 'light', 'dark'];

/* Release data is generated from CHANGELOG.md by scripts/changelog.mjs. */
const changelogData = Array.isArray(window.SIDEBENCH_CHANGELOG) ? window.SIDEBENCH_CHANGELOG : [];

function currentPref() {
  const pref = document.documentElement.dataset.themePref;
  return THEME_ORDER.includes(pref) ? pref : 'auto';
}

function prefersDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function updateThemeButton(pref) {
  if (!themeToggle) return;
  const lang = document.documentElement.lang === 'zh' ? 'zh' : 'en';
  const dict = I18N[lang];
  const next = THEME_ORDER[(THEME_ORDER.indexOf(pref) + 1) % THEME_ORDER.length];
  const icon = themeToggle.querySelector('use');
  if (icon) {
    icon.setAttribute('href', pref === 'auto' ? '#i-monitor' : pref === 'light' ? '#i-sun' : '#i-moon');
  }
  const label = dict['theme.aria']
    .replace('{name}', dict[`theme.${pref}`])
    .replace('{next}', dict[`theme.${next}`]);
  themeToggle.setAttribute('aria-label', label);
  themeToggle.setAttribute('title', label);
}

function paintTheme(pref) {
  const dark = pref === 'dark' || (pref === 'auto' && prefersDark());
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.themePref = pref;
  root.style.colorScheme = dark ? 'dark' : 'light';
  if (themeMeta) themeMeta.setAttribute('content', dark ? '#0d1117' : '#ffffff');
  try { localStorage.setItem('sidebench.theme', pref); } catch { /* ignore */ }
  updateThemeButton(pref);
}

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(currentPref()) + 1) % THEME_ORDER.length];
    paintTheme(next);
  });
}

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
if (darkQuery.addEventListener) {
  darkQuery.addEventListener('change', () => {
    if (currentPref() === 'auto') paintTheme('auto');
  });
}

function renderChangelog(lang) {
  const list = document.getElementById('changelog-list');
  if (!list) return;
  const dict = I18N[lang] || I18N.en;
  list.replaceChildren();
  for (const [index, release] of changelogData.entries()) {
    const item = document.createElement('li');
    item.className = 'release';

    const head = document.createElement('div');
    head.className = 'release-head';
    const version = document.createElement('span');
    version.className = 'release-version';
    version.textContent = `v${release.version}`;
    head.append(version);

    if (index === 0) {
      const latest = document.createElement('span');
      latest.className = 'release-latest';
      latest.textContent = dict['changelog.latest'] || 'Latest';
      head.append(latest);
    }

    const date = document.createElement('time');
    date.className = 'release-date';
    date.dateTime = release.date;
    date.textContent = release.date;
    head.append(date);
    item.append(head);

    const notes = document.createElement('ul');
    notes.className = 'release-notes';
    const lines = (lang === 'zh' ? release.zh : release.en) || [];
    for (const line of (lines.length ? lines : release.en)) {
      const note = document.createElement('li');
      note.textContent = line;
      notes.append(note);
    }
    item.append(notes);
    list.append(item);
  }
  // Generated data missing: drop the empty section instead of showing a blank list.
  if (!changelogData.length) document.getElementById('changelog')?.remove();
}

function applyLang(lang) {
  const dict = I18N[lang] || I18N.en;
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-i18n]')) {
    const value = dict[el.getAttribute('data-i18n')];
    if (typeof value === 'string') el.textContent = value;
  }
  renderChangelog(lang);
  if (langToggle) {
    langToggle.textContent = lang === 'zh' ? 'EN' : '中文';
    langToggle.setAttribute('aria-label', lang === 'zh' ? 'Switch to English' : '切换到中文');
  }
  updateThemeButton(currentPref());
  try { localStorage.setItem('sidebench.lang', lang); } catch { /* ignore */ }
}

if (langToggle) {
  langToggle.addEventListener('click', () => {
    applyLang(document.documentElement.lang === 'zh' ? 'en' : 'zh');
  });
}

applyLang(document.documentElement.lang === 'zh' ? 'zh' : 'en');
paintTheme(currentPref());

/* ------------------------------------------------------------ scroll motion */

/* Reveal elements are tagged by site.js so the page stays visible when
   JavaScript is disabled. Reduced-motion users get an instant, static page. */
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const header = document.querySelector('.site-header');
const reducedMotion = () => motionQuery.matches;
let revealObserver = null;

function setupScrollMotion() {
  if (revealObserver) {
    revealObserver.disconnect();
    revealObserver = null;
  }
  if (reducedMotion()) {
    document.documentElement.classList.remove('motion-ok');
    return;
  }

  document.documentElement.classList.add('motion-ok');

  const groups = [
    '.section .section-head',
    '.feature-grid .feature',
    '.steps > li',
    '.keys .key-row',
    '.limits li',
    '.site-footer',
  ];
  const revealItems = [];

  for (const selector of groups) {
    const items = [...document.querySelectorAll(selector)];
    items.forEach((item, index) => {
      item.classList.add('reveal');
      if (items.length > 1) {
        item.style.setProperty('--reveal-delay', `${Math.min(index, 5) * 70}ms`);
      }
      revealItems.push(item);
    });
  }

  revealItems.push(...document.querySelectorAll('.hero-copy, .panel-figure'));

  if (!('IntersectionObserver' in window)) {
    for (const item of revealItems) {
      item.classList.add('is-visible', 'is-settled');
    }
    return;
  }

  revealObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const target = entry.target;
      revealObserver.unobserve(target);
      /* Let the hidden state paint once before starting the transition. */
      requestAnimationFrame(() => {
        target.classList.add('is-visible');
        target.addEventListener('transitionend', () => {
          target.classList.add('is-settled');
        }, { once: true });
      });
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

  for (const item of revealItems) revealObserver.observe(item);
}

function setupHeaderScroll() {
  if (!header) return;
  const sync = () => header.classList.toggle('is-scrolled', window.scrollY > 4);
  sync();
  window.addEventListener('scroll', sync, { passive: true });
}

setupScrollMotion();
setupHeaderScroll();

if (motionQuery.addEventListener) {
  motionQuery.addEventListener('change', () => setupScrollMotion());
}

/* ---------------------------------------------------------------- preview tabs */

const tabs = [...document.querySelectorAll('.panel-tabs [role="tab"]')];
const panes = [...document.querySelectorAll('.pane')];

function selectTab(tab, focus = false) {
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
  }
  for (const pane of panes) {
    pane.hidden = pane.id !== tab.getAttribute('aria-controls');
  }
  if (focus) tab.focus();
}

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = tabs[(index + step + tabs.length) % tabs.length];
    selectTab(next, true);
  });
}

/* --------------------------------------------------------------- copy script */

/* Clipboard API needs a secure context and permission; fall back to a
   temporary textarea when the host refuses it. */
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* try the fallback */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

for (const button of document.querySelectorAll('[data-copy-target]')) {
  button.addEventListener('click', async () => {
    const target = document.getElementById(button.getAttribute('data-copy-target'));
    if (!target) return;
    const lang = document.documentElement.lang === 'zh' ? 'zh' : 'en';
    const dict = I18N[lang];
    const status = button.parentElement.querySelector('[data-copy-status]');
    const icon = button.querySelector('use');
    try {
      const ok = await copyText(target.textContent);
      if (!ok) throw new Error('copy failed');
      button.dataset.copied = 'true';
      if (status) status.textContent = dict['copy.copied'];
      if (icon) icon.setAttribute('href', '#i-check');
    } catch {
      if (status) status.textContent = dict['copy.failed'];
    }
    setTimeout(() => {
      delete button.dataset.copied;
      if (status) status.textContent = '';
      if (icon) icon.setAttribute('href', '#i-copy');
    }, 1800);
  });
}
