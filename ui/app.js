import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  applyHostFonts,
} from '@modelcontextprotocol/ext-apps';
import './monaco-environment.js';
import { createCodeEditor, preloadEditorFont, refreshMonacoAppearance, setDiagReporter } from './monaco-setup.js';
import { renderFileDiff2Html, renderFileDiffBody } from './diff2html-view.js';
import { hydrateIcons, icon, iconEl } from './icons.js';
import { dirIconEl, fileIconEl, setIconContrast, setIconSet } from './file-icons.js';
import { renderMarkdown, isMarkdownLink, resolveRelative } from './markdown-view.js';
import { createTerminalManager } from './terminal-ui.js';
import {
  applyStoredSidebarWidths,
  initSidebarResize,
} from './sidebar-resize.js';
import {
  applyAppearance,
  bindSettingsStorage,
  getSettings,
  hydrateSettings,
  initSettingsPanel,
  noteHostTheme,
  openSettings,
} from './settings.js';

/* ------------------------------------------------------------------ helpers */

const $ = (id) => document.getElementById(id);

const STORAGE_PROJECT = 'sidebench:project-id';
const STORAGE_SIDEBAR = 'sidebench:sidebar-collapsed';
const STORAGE_FILE_TABS = 'sidebench:file-tabs:v1';

const el = {
  bootScreen: $('bootScreen'),
  app: $('app'),
  modeEditor: $('modeEditor'),
  modeTerminal: $('modeTerminal'),
  editorTopbar: $('editorTopbar'),
  editorShell: $('editorShell'),
  terminalShell: $('terminalShell'),
  sidebar: $('sidebar'),
  collapseSidebar: $('collapseSidebar'),
  expandSidebar: $('expandSidebar'),
  projectSelectWrap: $('projectSelectWrap'),
  projectSelectBtn: $('projectSelectBtn'),
  projectSelectLabel: $('projectSelectLabel'),
  projectSelectCount: $('projectSelectCount'),
  projectSelectList: $('projectSelectList'),
  historyRepoSelectWrap: $('historyRepoSelectWrap'),
  historyRepoSelectBtn: $('historyRepoSelectBtn'),
  historyRepoSelectLabel: $('historyRepoSelectLabel'),
  historyRepoSelectList: $('historyRepoSelectList'),
  head: $('head'),
  settingsBtn: $('settingsBtn'),
  refresh: $('refresh'),
  save: $('save'),
  newFile: $('newFile'),
  newFileBar: $('newFileBar'),
  newFileIcon: $('newFileIcon'),
  newFileTarget: $('newFileTarget'),
  newFilePath: $('newFilePath'),
  newFileCreate: $('newFileCreate'),
  newFileCancel: $('newFileCancel'),
  tree: $('tree'),
  treeMenu: $('treeMenu'),
  terminalList: $('terminalList'),
  sideTitle: $('sideTitle'),
  dot: $('dot'),
  fileState: $('fileState'),
  empty: $('empty'),
  code: $('code'),
  editorMount: $('editorMount'),
  tabEditor: $('tabEditor'),
  tabDiff: $('tabDiff'),
  tabHistory: $('tabHistory'),
  paneEditor: $('paneEditor'),
  fileTabsBar: $('fileTabsBar'),
  viewToggle: $('viewToggle'),
  viewSourceBtn: $('viewSourceBtn'),
  viewPreviewBtn: $('viewPreviewBtn'),
  preview: $('preview'),
  previewImage: $('previewImage'),
  previewImageEl: $('previewImageEl'),
  previewMarkdown: $('previewMarkdown'),
  previewNotice: $('previewNotice'),
  previewNoticeText: $('previewNoticeText'),
  paneDiff: $('paneDiff'),
  paneHistory: $('paneHistory'),
  terminalSubTabs: $('terminalSubTabs'),
  terminalStage: $('terminalStage'),
  terminalNewBtn: $('terminalNewBtn'),
  terminalNewBtnSide: $('terminalNewBtnSide'),
  diffFileName: $('diffFileName'),
  diffFilePath: $('diffFilePath'),
  diffModeBadge: $('diffModeBadge'),
  diffStats: $('diffStats'),
  diffViewInline: $('diffViewInline'),
  diffViewSplit: $('diffViewSplit'),
  diffAllFiles: $('diffAllFiles'),
  diffAllEmpty: $('diffAllEmpty'),
  diffClose: $('diffClose'),
  historyList: $('historyList'),
  historyRepos: $('historyRepos'),
  historyMeta: $('historyMeta'),
  historyFiles: $('historyFiles'),
  historyPatch: $('historyPatch'),
  status: $('status'),
  foot: $('foot'),
  loadingOverlay: $('loadingOverlay'),
  loadingLabel: $('loadingLabel'),
  toast: $('toast'),
  quickOpen: $('quickOpen'),
  quickOpenInput: $('quickOpenInput'),
  quickOpenList: $('quickOpenList'),
  quickOpenCount: $('quickOpenCount'),
  overlay: $('overlay'),
  overlayTitle: $('overlayTitle'),
  overlayMsg: $('overlayMsg'),
  overlayOk: $('overlayOk'),
  overlayCancel: $('overlayCancel'),
};

const app = new App({ name: 'antigravity-sidebench', version: '0.1.2' }, {});

/* ---------------------------------------------------------------- app state */

const state = {
  /** Array of { id, name, folders: [{ folder, items: [{abs, type, size}], git?, truncated? }] } */
  groups: [],
  selectedProjectId: '',
  expanded: new Set(),
  /** 已读取的目录：key → { items, truncated }（展开时才请求，见 ensureDirLoaded） */
  dirCache: new Map(),
  /** 正在请求子项的目录 key */
  dirLoading: new Set(),
  openAbs: '',
  version: '',
  dirty: false,
  saving: false,
  conflicted: false,
  toastTimer: null,
  loadingDoc: false,
  discardResolver: null,
  /** repoRoot (lower) → Set of abs paths selected for stage+commit */
  scmPick: new Map(),
  /** repoRoot (lower) → commit message draft */
  scmMessage: new Map(),
  /** repoRoot (lower) → SCM panel expanded */
  scmExpanded: new Set(),
  sidebarCollapsed: false,
  /** pending git revert abs */
  revertTarget: '',
  /** pending batch revert: { repoRoot, paths } */
  revertBatch: null,
  /** editor | diff | history */
  viewMode: 'editor',
  /** text | image —— 图片走预览通道，不进编辑器 */
  docKind: 'text',
  /** source | preview —— Markdown / SVG 的当前查看方式 */
  fileView: 'source',
  /** pathKey(abs) → data URL，图片预览与 README 相对图片共用 */
  imageCache: new Map(),
  imageMeta: null,
  imageBytes: 0,
  imageError: '',
  /** 递增令牌：内容变化后丢弃过期的 Markdown 渲染 */
  mdRenderToken: 0,
  mdTimer: null,
  /** editor | terminal — 最顶栏工作区 */
  surfaceMode: 'editor',
  diffContext: null,
  historyRepo: '',
  historyRepos: [],
  historyCommits: [],
  selectedCommit: '',
  checkoutPending: null,
  /** Last diff payload for re-layout / option toggles */
  lastDiffPayload: null,
  diffSideBySide: false,
  diffAllContext: null,
  diffAllExpanded: new Set(),
  /** Ctrl+P 快速打开：已构建的文件索引与当前结果 */
  quickOpenAll: [],
  quickOpenResults: [],
  quickOpenActive: 0,
  quickOpenBusy: false,
  /** 快速打开索引是否已就绪（刷新后重新建立） */
  quickOpenReady: false,
  /** projectId → { tabs: TabRecord[], activeAbs } */
  tabSessions: new Map(),
  tabPersistTimer: null,
  treeDragAbs: '',
  treeMenuAbs: '',
  treeInputResolver: null,
  treeSelectedAbs: '',
  treeSelectedType: '',
  treeInlineCreate: null,
};

let codeEditor = null;
/** 与服务端 MAX_TEXT_BYTES 对齐：超过此大小只能看名字，不能在编辑器里打开。 */
const MAX_OPEN_MB = 8;
/** 图片预览上限（与服务端 MAX_IMAGE_BYTES 对齐）。 */
const MAX_IMAGE_MB = 10;
/** 图片类扩展名：这些文件只能预览，不能在编辑器里编辑。 */
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif']);
/** Markdown 类扩展名：支持「源码 / 预览」切换。 */
const MARKDOWN_EXT = new Set(['md', 'mdx', 'markdown']);
/** 超过此大小的文件打开后会提示可能变慢。 */
const LARGE_FILE_MB = 2;
/** @type {ReturnType<typeof createTerminalManager> | null} */
let termManager = null;

function editorValue() {
  return codeEditor?.getValue() ?? '';
}

function setEditorValue(text, options) {
  codeEditor?.setValue(text, options);
}

function extOfPath(abs) {
  const match = String(abs || '').match(/\.([^.\\/]+)$/);
  return match ? match[1].toLowerCase() : '';
}

function isImagePath(abs) {
  return IMAGE_EXT.has(extOfPath(abs));
}

function isMarkdownPath(abs) {
  return MARKDOWN_EXT.has(extOfPath(abs));
}

function isSvgPath(abs) {
  return extOfPath(abs) === 'svg';
}

/** 支持「源码 / 预览」切换的文件（Markdown 与 SVG）。 */
function canPreviewInPlace(abs) {
  return Boolean(abs) && (isMarkdownPath(abs) || isSvgPath(abs));
}

/** README 与 SVG 默认先看渲染结果，其余 Markdown 从源码开始。 */
function defaultsToPreview(abs) {
  const name = basename(abs).toLowerCase();
  return isSvgPath(abs) || (isMarkdownPath(abs) && name.startsWith('readme'));
}

/* ------------------------------------------------------------------ helpers */

function pathSepFor(abs) {
  return abs.includes('\\') ? '\\' : '/';
}

/** Windows-friendly path compare for expand state */
function normalizeAbs(abs) {
  return abs.replace(/\//g, '\\').replace(/\\+$/, '');
}

/** 跨平台比较键：统一正斜杠、去掉末尾分隔符并转小写 */
function pathKey(abs) {
  return abs.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function pathEquals(a, b) {
  return pathKey(a) === pathKey(b);
}

/** 目录缓存的键 */
function dirKey(abs) {
  return pathKey(abs);
}

function isExpandedPath(abs) {
  const key = pathKey(abs);
  for (const entry of state.expanded) {
    if (pathKey(entry) === key) return true;
  }
  return false;
}

function rememberExpanded(abs) {
  state.expanded.add(abs.replace(/[\\/]+$/, ''));
}

function findRootFolderFor(abs) {
  const target = pathKey(abs);
  for (const group of state.groups) {
    for (const { folder } of group.folders) {
      const rootKey = pathKey(folder);
      if (target === rootKey || target.startsWith(`${rootKey}/`)) return folder;
    }
  }
  return '';
}

/** 找到包含某个路径的所有文件夹条目（同一文件夹可能被多个项目引用）。 */
function findFolderEntries(abs) {
  const out = [];
  const target = pathKey(abs);
  for (const group of state.groups ?? []) {
    for (const entry of group.folders ?? []) {
      const rootKey = pathKey(entry.folder);
      if (target !== rootKey && !target.startsWith(`${rootKey}/`)) continue;
      out.push({ group, entry, root: entry.folder.replace(/[\\/]+$/, '') });
    }
  }
  return out;
}

function findFolderEntry(abs) {
  const entries = findFolderEntries(abs);
  return entries.reduce((best, item) => (!best || item.root.length > best.root.length ? item : best), null);
}

async function expandPathTo(abs) {
  const root = findRootFolderFor(abs);
  if (!root) return;
  const rootPath = root.replace(/[\\/]+$/, '');
  const sep = pathSepFor(rootPath);
  rememberExpanded(rootPath);
  const absClean = abs.replace(/[\\/]+$/, '');
  const rel = absClean.length > rootPath.length ? absClean.slice(rootPath.length) : '';
  const parts = rel.split(/[\\/]/).filter(Boolean);
  const chain = [rootPath];
  let current = rootPath;
  for (let i = 0; i < parts.length - 1; i++) {
    current = `${current}${sep}${parts[i]}`;
    rememberExpanded(current);
    chain.push(current);
  }
  // 子目录按需读取，逐层补齐后路径才会在树里可见。
  for (const dir of chain) await ensureDirLoaded(dir);
}

function parentOf(abs) {
  const sep = pathSepFor(abs);
  const index = abs.lastIndexOf(sep);
  return index > 0 ? abs.slice(0, index) : '';
}

function basename(abs) {
  const sep = pathSepFor(abs);
  return abs.replace(/[\\/]+$/, '').split(sep).pop() || abs;
}

function isChildOf(child, parent) {
  return child !== parent && (child.startsWith(parent + '\\') || child.startsWith(parent + '/'));
}

function setStatus(text) {
  if (el.status) {
    el.status.textContent = text;
    el.status.title = text;
  }
}

function showLoading(text = '加载中…') {
  if (el.loadingLabel) el.loadingLabel.textContent = text;
  el.loadingOverlay?.classList.remove('hidden');
  el.loadingOverlay?.setAttribute('aria-busy', 'true');
}

function hideLoading() {
  el.loadingOverlay?.classList.add('hidden');
  el.loadingOverlay?.setAttribute('aria-busy', 'false');
}

function startAction(text) {
  setStatus(text);
  showLoading(text);
}

function finishAction() {
  hideLoading();
}

/** Compact relative time for commit rows ("3 天前"). Falls back to the raw value. */
function formatWhen(value) {
  if (!value) return '';
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return String(value);
  const diff = Date.now() - t;
  const min = Math.round(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} 天前`;
  const d = new Date(t);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function setFileState(text, kind = '') {
  el.fileState.textContent = text;
  el.fileState.title = text;
  el.dot.className = 'dot' + (kind ? ' ' + kind : '');
}

function openDialog({ title, message, okLabel, cancelLabel = '取消' }) {
  el.overlayTitle.textContent = title;
  el.overlayMsg.textContent = message;
  el.overlayOk.textContent = okLabel;
  el.overlayCancel.textContent = cancelLabel;
  el.overlay.classList.remove('hidden');
  el.overlayOk.focus();
}

function setSidebarCollapsed(collapsed) {
  state.sidebarCollapsed = collapsed;
  el.app.classList.toggle('sidebar-collapsed', collapsed);
  el.expandSidebar.classList.toggle('hidden', !collapsed);
  try {
    localStorage.setItem(STORAGE_SIDEBAR, collapsed ? '1' : '0');
  } catch {
    /* iframe storage */
  }
  requestAnimationFrame(() => {
    codeEditor?.editor?.layout?.();
    termManager?.onWindowResize?.();
  });
}

function afterEditorSidebarLayout() {
  requestAnimationFrame(() => codeEditor?.editor?.layout?.());
}

function afterTerminalSidebarLayout() {
  requestAnimationFrame(() => termManager?.onWindowResize?.());
}

function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2800);
}

/**
 * Iframe 里原生 confirm 常不可用，用面板内对话框代替。
 * @returns {Promise<boolean>} true = 放弃未保存
 */
function confirmDiscardUnsaved(fileLabel) {
  return new Promise((resolve) => {
    if (state.discardResolver) {
      state.discardResolver(false);
    }
    state.discardResolver = resolve;
    openDialog({
      title: '放弃未保存的更改？',
      message: `「${fileLabel}」有未保存的更改，继续操作会丢失这些修改。`,
      okLabel: '放弃并继续',
    });
  });
}

function closeDiscardDialog(result) {
  el.overlay.classList.add('hidden');
  if (state.discardResolver) {
    const resolve = state.discardResolver;
    state.discardResolver = null;
    resolve(result);
  }
}

function repoKey(repoRoot) {
  return normalizeAbs(repoRoot).toLowerCase();
}

/* --------------------------------------------------------- tree mutations */

function closeTreeMenu() {
  if (!el.treeMenu) return;
  el.treeMenu.classList.add('hidden');
  el.treeMenu.replaceChildren();
  state.treeMenuAbs = '';
}

document.addEventListener('mousedown', (event) => {
  if (!el.treeMenu || el.treeMenu.classList.contains('hidden')) return;
  if (el.treeMenu.contains(event.target)) return;
  closeTreeMenu();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeTreeMenu();
});

function defaultCreateTarget() {
  const group = findGroupById(state.selectedProjectId);
  return group?.folders?.[0]?.folder || '';
}

function setTreeTarget(abs, type) {
  state.treeSelectedAbs = abs || '';
  state.treeSelectedType = type || '';
  for (const row of document.querySelectorAll('.tree-row.tree-target')) row.classList.remove('tree-target');
  if (abs) {
    const row = [...document.querySelectorAll('.tree-row')]
      .find((node) => pathEquals(node.dataset.abs || node.title || '', abs));
    row?.classList.add('tree-target');
  }
}

function currentTreeCreateParent() {
  const abs = state.treeSelectedAbs;
  if (abs) return state.treeSelectedType === 'file' ? parentOf(abs) : abs;
  if (state.openAbs) return parentOf(state.openAbs);
  return defaultCreateTarget();
}

function requireTreeCreateParent() {
  const parent = currentTreeCreateParent();
  if (!parent) {
    toast('请先选择文件或文件夹。');
    return '';
  }
  return parent;
}

function beginInlineCreate(kind, parent = currentTreeCreateParent()) {
  if (!parent) {
    toast('请先选择文件或文件夹。');
    return;
  }
  state.treeInlineCreate = { parent, kind };
  state.expanded.add(parent);
  renderTree();
  void ensureDirLoaded(parent).then(() => {
    renderTree();
    const input = el.tree.querySelector('.tree-inline-input');
    input?.focus();
    input?.select();
  });
}

function treeEntryCompare(a, b) {
  const ad = a.type === 'directory' ? 0 : 1;
  const bd = b.type === 'directory' ? 0 : 1;
  if (ad !== bd) return ad - bd;
  return String(a.name || '').localeCompare(String(b.name || ''), 'zh');
}

function placeInlineRow(parent, row, childRows, name, kind) {
  const virtual = { type: kind === 'dir' ? 'directory' : 'file', name };
  let before = null;
  for (const child of childRows) {
    if (treeEntryCompare(child.entry, virtual) > 0) { before = child.start; break; }
  }
  if (before) {
    if (row !== before) parent.insertBefore(row, before);
    return;
  }
  if (childRows.length) {
    const last = childRows[childRows.length - 1].end;
    const anchor = last && last !== row ? last.nextSibling : null;
    if (anchor) parent.insertBefore(row, anchor);
    else parent.append(row);
  } else {
    parent.append(row);
  }
}

function createInlineCreateRow(parentAbs, depth, parent, childRows) {
  const row = document.createElement('div');
  row.className = 'tree-row tree-inline-create';
  row.style.paddingLeft = `${4 + depth * 14}px`;
  const kindIcon = document.createElement('span');
  kindIcon.className = 'kind';
  kindIcon.append(iconEl(state.treeInlineCreate.kind === 'dir' ? 'folder' : 'file'));
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'tree-inline-input';
  input.value = state.treeInlineCreate.kind === 'dir' ? 'new-folder' : 'new-file.txt';
  input.setAttribute('aria-label', '名称');
  let submitting = false;
  const finish = () => {
    state.treeInlineCreate = null;
    renderTree();
  };
  const refocus = () => requestAnimationFrame(() => {
    if (document.contains(input) && !submitting && !input.disabled) {
      input.focus();
      const end = input.value.length;
      input.setSelectionRange(end, end);
    }
  });
  const submit = async () => {
    const name = input.value.trim();
    if (!name) { toast('请填写名称。'); return; }
    if (name === '.' || name === '..' || /[\\/]/.test(name)) {
      toast('名称不能包含路径分隔符。');
      return;
    }
    const kind = state.treeInlineCreate.kind;
    const target = `${parentAbs}${pathSepFor(parentAbs)}${name}`;
    submitting = true;
    input.disabled = true;
    try {
      if (kind === 'dir') {
        await callTool('create_dir', { abs: target });
        setTreeTarget(target, 'directory');
        state.expanded.add(target);
      } else {
        await callTool('create_file', { abs: target, content: '' });
        setTreeTarget(target, 'file');
      }
      invalidateDirCache(parentAbs);
      state.expanded.add(parentAbs);
      state.treeInlineCreate = null;
      await loadAll(true);
      await reloadExpandedDirs();
      renderTree();
      if (kind === 'file') await requestOpenFile(target, { pinned: true });
      toast(`已创建 ${name}`);
    } catch (error) {
      input.disabled = false;
      submitting = false;
      toast(error.message || '创建失败');
      refocus();
    }
  };
  input.addEventListener('input', () => {
    placeInlineRow(parent, row, childRows, input.value.trim(), state.treeInlineCreate.kind);
    refocus();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); void submit(); }
    if (e.key === 'Escape') { e.preventDefault(); finish(); }
  });
  row.append(kindIcon, input);
  placeInlineRow(parent, row, childRows, input.value, state.treeInlineCreate.kind);
  refocus();
  return row;
}
function treeTargetFromEvent(event) {
  const row = event.target instanceof Element ? event.target.closest('.tree-row') : null;
  if (!row) return { abs: defaultCreateTarget(), type: 'root' };
  const abs = row.dataset.abs || row.title || '';
  if (!abs) return { abs: defaultCreateTarget(), type: 'root' };
  const type = row.classList.contains('dir') ? (row.classList.contains('root') ? 'root' : 'directory') : 'file';
  return { abs, type };
}

function showRootTreeMenu(x, y) {
  const target = requireTreeCreateParent();
  if (!target) return;
  showTreeMenu(target, 'directory', x, y);
}

function showTreeMenu(abs, type, x, y) {
  if (!el.treeMenu) return;
  closeTreeMenu();
  state.treeMenuAbs = abs;
  const addItem = (label, iconName, danger, handler) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = danger ? 'danger' : '';
    btn.setAttribute('role', 'menuitem');
    btn.innerHTML = icon(iconName) + `<span>${label}</span>`;
    btn.addEventListener('click', () => {
      closeTreeMenu();
      void handler();
    });
    el.treeMenu.append(btn);
  };
  addItem('新建文件', 'file-plus', false, () => promptTreeInput('新建文件', '文件名', 'new-file.txt', (name) => void createTreeNode(abs, type, name, 'file')));
  addItem('新建文件夹', 'folder', false, () => promptTreeInput('新建文件夹', '文件夹名', 'new-folder', (name) => void createTreeNode(abs, type, name, 'dir')));
  if (type !== 'root') {
    addItem('重命名', 'pencil', false, () => promptTreeInput('重命名', '新名称', basename(abs), (name) => void renameTreeNode(abs, name)));
    addItem('复制路径', 'copy', false, () => copyText(abs));
    addItem('在资源管理器中显示', 'external-link', false, () => void revealTreeNode(abs));
    addItem('删除', 'trash', true, () => confirmTreeDelete(abs, type));
  }
  el.treeMenu.classList.remove('hidden');
  const rect = el.treeMenu.getBoundingClientRect();
  const width = rect.width || 200;
  const height = rect.height || 0;
  const left = Math.max(4, Math.min(x, window.innerWidth - width - 4));
  const top = Math.max(4, Math.min(y, window.innerHeight - height - 4));
  el.treeMenu.style.left = `${left}px`;
  el.treeMenu.style.top = `${top}px`;
  el.treeMenu.querySelector('button')?.focus();
}

function promptTreeInput(title, label, initial, onSubmit) {
  openDialog({ title, message: label, okLabel: '确定' });
  const input = document.createElement('input');
  input.type = 'text';
  input.value = initial;
  input.setAttribute('aria-label', label);
  input.style.width = '100%';
  input.style.marginTop = '8px';
  el.overlayMsg.append(input);
  const finish = (ok) => {
    el.overlayOk.removeEventListener('click', onOk);
    el.overlayCancel.removeEventListener('click', onCancel);
    input.removeEventListener('keydown', onKey);
    el.overlay.classList.add('hidden');
    if (ok) onSubmit(input.value.trim());
  };
  const onOk = () => finish(true);
  const onCancel = () => finish(false);
  const onKey = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  };
  el.overlayOk.addEventListener('click', onOk);
  el.overlayCancel.addEventListener('click', onCancel);
  input.addEventListener('keydown', onKey);
  requestAnimationFrame(() => { input.focus(); input.select(); });
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      toast('路径已复制');
      return;
    }
  } catch {
    /* iframe 里剪贴板 API 常被拒绝，继续走 execCommand 降级。 */
  }
  try {
    const input = document.createElement('textarea');
    input.value = text;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.top = '-1000px';
    input.style.opacity = '0';
    document.body.append(input);
    input.select();
    input.setSelectionRange(0, input.value.length);
    const ok = document.execCommand('copy');
    input.remove();
    if (ok) {
      toast('路径已复制');
      return;
    }
  } catch {
    /* ignore */
  }
  toast('复制失败，请手动复制：' + text);
}

function parentForCreate(abs, type) {
  return type === 'directory' || type === 'root' ? abs : parentOf(abs);
}

async function createTreeNode(abs, type, name, kind) {
  if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) {
    toast('名称不能包含路径分隔符。');
    return;
  }
  const parent = parentForCreate(abs, type);
  const sep = pathSepFor(parent);
  const next = `${parent}${sep}${name}`;
  try {
    if (kind === 'file') await callTool('create_file', { abs: next, content: '' });
    else await callTool('create_dir', { abs: next });
    invalidateDirCache(parent);
    state.expanded.add(parent);
    await loadAll(true);
    await reloadExpandedDirs();
    toast(`已创建 ${name}`);
  } catch (error) {
    toast(error.message || '创建失败');
  }
}

async function renameTreeNode(abs, name) {
  if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) {
    toast('名称不能包含路径分隔符。');
    return;
  }
  try {
    const result = await callTool('rename_path', { abs, nextAbs: `${parentOf(abs)}${pathSepFor(abs)}${name}` });
    await updateTabsAfterPathMove(abs, result.abs);
    invalidateDirCache(parentOf(abs));
    if (isExpandedPath(abs)) {
      state.expanded.delete(abs);
      state.expanded.add(result.abs);
    }
    await loadAll(true);
    await reloadExpandedDirs();
    toast(`已重命名为 ${name}`);
  } catch (error) {
    toast(error.message || '重命名失败');
  }
}

function confirmTreeDelete(abs, type) {
  openDialog({
    title: type === 'directory' ? '删除文件夹？' : '删除文件？',
    message: `「${basename(abs)}」将被删除${type === 'directory' ? '，其中的所有内容也会一起删除' : ''}。此操作无法撤销。`,
    okLabel: '删除',
  });
  const onOk = async () => {
    el.overlayOk.removeEventListener('click', onOk);
    await callTool('delete_path', { abs });
    el.overlay.classList.add('hidden');
    await removeTabsUnder(abs);
    invalidateDirCache(parentOf(abs));
    await loadAll(true);
    await reloadExpandedDirs();
    toast('已删除');
  };
  el.overlayOk.addEventListener('click', onOk);
}

async function revealTreeNode(abs) {
  try {
    await callTool('reveal_path', { abs });
    toast('已在文件管理器中显示');
  } catch (error) {
    toast(error.message || '无法在文件管理器中显示');
  }
}

async function moveTreeEntry(from, targetDir) {
  if (targetDir === from || targetDir.startsWith(from + '\\') || targetDir.startsWith(from + '/')) {
    toast('目标位置不能位于源目录内部。');
    return;
  }
  try {
    const result = await callTool('move_path', { abs: from, targetDir });
    if (!result.moved) return;
    await updateTabsAfterPathMove(from, result.abs);
    invalidateDirCache(parentOf(from));
    invalidateDirCache(targetDir);
    state.expanded.add(targetDir);
    await loadAll(true);
    await reloadExpandedDirs();
    toast(`已移动到 ${basename(targetDir)}`);
  } catch (error) {
    toast(error.message || '移动失败');
  }
}

function invalidateDirCache(abs) {
  const key = pathKey(abs);
  for (const k of [...state.dirCache.keys()]) {
    if (k === key || k.startsWith(`${key}/`)) state.dirCache.delete(k);
  }
}

async function updateTabsAfterPathMove(from, to) {
  for (const sess of state.tabSessions.values()) {
    for (const tab of sess.tabs) {
      if (tab.abs === from || tab.abs.startsWith(from + '\\') || tab.abs.startsWith(from + '/')) {
        tab.abs = to + tab.abs.slice(from.length);
        tab.cache = null;
      }
    }
    if (sess.activeAbs === from || sess.activeAbs.startsWith(from + '\\') || sess.activeAbs.startsWith(from + '/')) {
      sess.activeAbs = to + sess.activeAbs.slice(from.length);
    }
  }
  if (state.openAbs && (state.openAbs === from || state.openAbs.startsWith(from + '\\') || state.openAbs.startsWith(from + '/'))) {
    state.openAbs = to + state.openAbs.slice(from.length);
    state.dirty = false;
  }
  renderFileTabs();
  schedulePersistTabSessions();
}

async function removeTabsUnder(abs) {
  for (const sess of state.tabSessions.values()) {
    sess.tabs = sess.tabs.filter((t) => !(t.abs === abs || t.abs.startsWith(abs + '\\') || t.abs.startsWith(abs + '/')));
    if (!sess.tabs.some((t) => pathEquals(t.abs, sess.activeAbs))) sess.activeAbs = sess.tabs[0]?.abs || '';
  }
  if (state.openAbs && (state.openAbs === abs || state.openAbs.startsWith(abs + '\\') || state.openAbs.startsWith(abs + '/'))) {
    closeEditorPane();
  }
  renderFileTabs();
  schedulePersistTabSessions();
}

function gitBadgeForAbs(git, abs) {
  if (!git?.changes?.length) return '';
  const key = normalizeAbs(abs).toLowerCase();
  const hit = git.changes.find((c) => normalizeAbs(c.abs).toLowerCase() === key);
  if (!hit) return '';
  if (hit.index === '?' && hit.worktree === '?') return '未跟踪';
  if (hit.index !== ' ' && hit.index !== '?') return '已暂存';
  if (hit.worktree === 'M') return '已修改';
  if (hit.worktree === 'D') return '已删除';
  return '改动';
}

function badgeClass(label) {
  if (label === '已暂存') return 'badge ok';
  if (label === '未跟踪') return 'badge accent';
  if (label === '已删除') return 'badge err';
  return 'badge warn';
}

function scmPickSet(repoRoot) {
  const k = repoKey(repoRoot);
  if (!state.scmPick.has(k)) state.scmPick.set(k, new Set());
  return state.scmPick.get(k);
}

function patchGitInGroups(repoRoot, snap) {
  const key = repoKey(repoRoot);
  for (const group of state.groups) {
    for (const folderEntry of group.folders) {
      if (folderEntry.git && repoKey(folderEntry.git.repoRoot) === key) {
        folderEntry.git = {
          repoRoot: snap.repoRoot || repoRoot,
          branch: snap.branch,
          changes: snap.changes ?? [],
          dirtyCount: snap.dirtyCount ?? (snap.changes?.length ?? 0),
        };
      }
    }
  }
}

async function refreshGitRepo(repoRoot) {
  const data = await callTool('git_status', { repoRoot });
  patchGitInGroups(repoRoot, data);
  renderTree();
  // 仓库改动数变了，同步下拉里的红色数字。
  renderProjectOptions();
  syncProjectSelectLabel();
}

async function refreshGitForOpenFile() {
  if (!state.openAbs) return;
  const group = findGroupById(state.selectedProjectId);
  if (!group) return;
  for (const { git } of group.folders) {
    if (!git) continue;
    const root = normalizeAbs(git.repoRoot).toLowerCase();
    const abs = normalizeAbs(state.openAbs).toLowerCase();
    if (abs === root || abs.startsWith(`${root}\\`) || abs.startsWith(`${root}/`)) {
      try {
        await refreshGitRepo(git.repoRoot);
      } catch {
        /* ignore */
      }
      return;
    }
  }
}

function formatSize(bytes) {
  if (typeof bytes !== 'number') return '';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function stagedChanges(changes) {
  return (changes ?? []).filter((c) => c.index !== ' ' && c.index !== '?');
}

function unstagedChanges(changes) {
  return (changes ?? []).filter((c) => {
    if (c.index === '?' && c.worktree === '?') return true;
    return c.worktree !== ' ' && c.worktree !== '?';
  });
}

/** The diff view is rendered by diff2html; these options re-render from the cached payload. */
function applyDiffDisplayOptions() {
  syncDiffViewButtons();
  if (state.viewMode !== 'diff' || !el.diffAllFiles) return;
  if (state.diffAllContext) {
    renderAllDiffFiles(state.diffAllContext);
  } else if (state.lastDiffPayload && state.diffContext) {
    const { repoRoot, abs } = state.diffContext;
    renderFileDiff2Html(el.diffAllFiles, {
      patch: state.lastDiffPayload.patch || '',
      rel: relPathInRepo(repoRoot, abs),
      abs,
      added: state.lastDiffPayload.added,
      removed: state.lastDiffPayload.removed,
      skipped: state.lastDiffPayload.skipped,
    }, diffRenderOptions());
  }
}

function diffRenderOptions() {
  return { sideBySide: state.diffSideBySide };
}

function syncDiffViewButtons() {
  el.diffViewInline?.classList.toggle('active', !state.diffSideBySide);
  el.diffViewSplit?.classList.toggle('active', state.diffSideBySide);
}

function clearDiffAll() {
  if (el.diffAllFiles) el.diffAllFiles.replaceChildren();
}

function renderDiffStats(stats) {
  if (!el.diffStats) return;
  const ctx = state.diffAllContext;
  if (ctx) {
    const added = Number.isFinite(ctx.added) ? ctx.added : 0;
    const removed = Number.isFinite(ctx.removed) ? ctx.removed : 0;
    const count = ctx.files?.length ?? 0;
    el.diffStats.className = 'diff-stats';
    el.diffStats.innerHTML = `<span class="total">${count} 个文件</span> <span class="add">+${added}</span> <span class="del">−${removed}</span>`;
    return;
  }
  const { added = 0, removed = 0 } = stats || {};
  if (!added && !removed) {
    el.diffStats.className = 'diff-stats mute';
    el.diffStats.textContent = originalModifiedEqual() ? '内容一致' : '无改动';
    return;
  }
  el.diffStats.className = 'diff-stats';
  el.diffStats.innerHTML = `<span class="add">+${added}</span> <span class="del">−${removed}</span>`;
}

function originalModifiedEqual() {
  const p = state.lastDiffPayload;
  if (!p) return false;
  return (p.original ?? '') === (p.modified ?? '');
}

function diffModeLabel(mode) {
  if (mode === 'staged') return '暂存区';
  if (mode === 'commit') return '提交';
  return '工作区';
}

function relPathInRepo(repoRoot, abs) {
  const root = normalizeAbs(repoRoot);
  const target = normalizeAbs(abs);
  if (target.toLowerCase() === root.toLowerCase()) return basename(abs);
  const sep = pathSepFor(root);
  const prefix = `${root}${sep}`;
  if (target.startsWith(prefix)) return target.slice(prefix.length);
  return basename(abs);
}

function updateDiffChrome(data, abs, mode) {
  if (el.diffFileName) el.diffFileName.textContent = basename(abs);
  if (el.diffFilePath) {
    const rel = state.diffContext?.repoRoot
      ? relPathInRepo(state.diffContext.repoRoot, abs)
      : abs;
    el.diffFilePath.textContent = rel;
    el.diffFilePath.title = abs;
  }
  if (el.diffModeBadge) {
    el.diffModeBadge.textContent = diffModeLabel(mode);
    el.diffModeBadge.classList.remove('hidden');
  }
  renderDiffStats({
    added: Number.isFinite(data.added) ? data.added : 0,
    removed: Number.isFinite(data.removed) ? data.removed : 0,
  });
}

function updatePaneTabs() {
  const hasDiff = Boolean(state.openAbs);
  el.tabEditor.classList.toggle('active', state.viewMode === 'editor');
  el.tabDiff.classList.toggle('active', state.viewMode === 'diff');
  el.tabHistory.classList.toggle('active', state.viewMode === 'history');
  el.tabEditor.setAttribute('aria-selected', state.viewMode === 'editor' ? 'true' : 'false');
  el.tabDiff.setAttribute('aria-selected', state.viewMode === 'diff' ? 'true' : 'false');
  el.tabHistory.setAttribute('aria-selected', state.viewMode === 'history' ? 'true' : 'false');
  el.tabDiff.disabled = !hasDiff && state.viewMode !== 'diff';
  el.paneEditor.classList.toggle('hidden', state.viewMode !== 'editor');
  el.paneDiff.classList.toggle('hidden', state.viewMode !== 'diff');
  el.paneHistory.classList.toggle('hidden', state.viewMode !== 'history');
  updateViewToggle();
}

function updateSurfaceChrome() {
  const isTerminal = state.surfaceMode === 'terminal';
  el.modeEditor?.classList.toggle('active', !isTerminal);
  el.modeTerminal?.classList.toggle('active', isTerminal);
  el.modeEditor?.setAttribute('aria-selected', isTerminal ? 'false' : 'true');
  el.modeTerminal?.setAttribute('aria-selected', isTerminal ? 'true' : 'false');
  el.editorShell?.classList.toggle('hidden', isTerminal);
  el.terminalShell?.classList.toggle('hidden', !isTerminal);
  el.save?.classList.toggle('hidden', isTerminal);
  el.newFile?.classList.toggle('hidden', isTerminal);
  el.refresh?.classList.toggle('hidden', isTerminal);
  el.historyRepoSelectWrap?.classList.toggle('hidden', isTerminal || state.viewMode !== 'history');
  el.editorTopbar?.classList.toggle('hidden', isTerminal);
  el.projectSelectWrap?.classList.toggle('hidden', isTerminal);
  el.app?.classList.toggle('terminal-mode', isTerminal);
  if (isTerminal) {
    el.newFileBar?.classList.add('hidden');
    void termManager?.onShow();
    setStatus('PowerShell 终端');
  } else {
    termManager?.onHide();
  }
}

function switchSurfaceMode(mode) {
  if (state.surfaceMode === mode) return;
  state.surfaceMode = mode;
  updateSurfaceChrome();
  if (mode === 'editor' && state.viewMode === 'history') {
    updateHistoryRepoSelectVisibility();
  }
}

function getDefaultTerminalCwd() {
  const group = findGroupById(state.selectedProjectId);
  if (!group?.folders?.length) return '';
  const folder = group.folders[0].folder;
  return folder || '';
}

function switchViewMode(mode) {
  state.viewMode = mode;
  if (mode !== 'history') {
    el.historyRepos?.classList.add('hidden');
    setHistoryRepoSelectOpen(false);
    if (state.surfaceMode !== 'terminal') {
      el.historyRepoSelectWrap?.classList.add('hidden');
    }
  } else {
    updateHistoryRepoSelectVisibility();
  }
  updatePaneTabs();
}

function diffTabAvailable() {
  if (!state.openAbs) return false;
  return Boolean(findRepoRootForAbs(state.openAbs));
}

function findRepoRootForAbs(abs) {
  const group = findGroupById(state.selectedProjectId);
  if (!group) return '';
  const target = normalizeAbs(abs).toLowerCase();
  for (const { git } of group.folders) {
    if (!git?.repoRoot) continue;
    const root = normalizeAbs(git.repoRoot).toLowerCase();
    if (target === root || target.startsWith(`${root}\\`) || target.startsWith(`${root}/`)) {
      return git.repoRoot;
    }
  }
  return '';
}

async function openAllGitDiff({ repoRoot, mode = 'worktree' }) {
  if (!repoRoot) return;
  clearDiffAll();
  state.diffAllContext = null;
  state.diffContext = null;
  state.lastDiffPayload = null;
  startAction('正在加载全部文件对比…');
  try {
    const data = await callTool('git_diff_all', { repoRoot, mode });
    state.diffAllContext = { ...data, repoRoot, mode };
    state.diffAllExpanded = new Set();
    if (el.diffAllFiles) el.diffAllFiles.classList.add('hidden');
    if (el.diffAllEmpty) el.diffAllEmpty.classList.add('hidden');
    switchViewMode('diff');
    if (el.diffAllFiles) el.diffAllFiles.classList.remove('hidden');
    renderAllDiffFiles(data);
    el.diffFileName.textContent = '全部改动';
    el.diffFilePath.textContent = data.branch || '';
    el.diffFilePath.title = repoRoot;
    el.diffModeBadge.textContent = mode === 'staged' ? '暂存区' : '工作区';
    el.diffModeBadge.classList.remove('hidden');
    renderDiffStats({ added: 0, removed: 0 });
    setFileState(`全部改动 · ${data.files?.length ?? 0} 个文件`);
    setStatus(`${data.branch || 'HEAD'} · ${data.files?.length ?? 0} 个改动文件`);
  } catch (error) {
    toast(error.message || '无法加载全部对比');
  } finally {
    finishAction();
  }
}

function diffFileKey(file) {
  return (file.abs || file.rel || '').toLowerCase();
}

/** 对比页里代替 diff 内容的说明（图片等无法逐行对比的文件）。 */
function diffImageNotice() {
  const box = document.createElement('div');
  box.className = 'hint';
  box.style.padding = '16px 12px';
  box.textContent = '图片文件不支持文本对比，可在文件视图中直接预览。';
  return box;
}

function renderAllDiffFiles(data) {
  if (!el.diffAllFiles) return;
  el.diffAllFiles.classList.remove('diff-single-view');
  const files = data.files ?? [];
  if (el.diffAllEmpty) el.diffAllEmpty.classList.toggle('hidden', files.length > 0);
  if (!files.length) {
    el.diffAllFiles.replaceChildren();
    state.diffAllExpanded.clear();
    return;
  }
  if (!state.diffAllExpanded.size) {
    state.diffAllExpanded.add(diffFileKey(files[0]));
  }
  const accordion = document.createElement('div');
  accordion.className = 'diff-accordion';
  for (const file of files) {
    const key = diffFileKey(file);
    const item = document.createElement('div');
    item.className = 'diff-acc-item' + (state.diffAllExpanded.has(key) ? ' expanded' : '');
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'diff-acc-head';
    const chev = document.createElement('span');
    chev.className = 'diff-acc-chevron ic-slot';
    chev.dataset.icon = 'chevron-right';
    const name = document.createElement('span');
    name.className = 'diff-acc-name';
    name.textContent = file.rel || basename(file.abs || '');
    name.title = file.abs || '';
    const stats = document.createElement('span');
    stats.className = 'diff-acc-stats';
    stats.innerHTML = '<span class="add">+' + (file.added ?? 0) + '</span> <span class="del">−' + (file.removed ?? 0) + '</span>';
    head.append(chev, name, stats);
    const body = document.createElement('div');
    body.className = 'diff-acc-body';
    const renderBody = () => {
      if (body.dataset.rendered) return;
      renderFileDiffBody(body, file, diffRenderOptions());
      body.dataset.rendered = '1';
    };
    head.addEventListener('click', () => {
      const nowExpanded = item.classList.toggle('expanded');
      if (nowExpanded) {
        state.diffAllExpanded.add(key);
        renderBody();
      } else {
        state.diffAllExpanded.delete(key);
      }
    });
    if (state.diffAllExpanded.has(key)) renderBody();
    item.append(head, body);
    accordion.append(item);
  }
  el.diffAllFiles.replaceChildren(accordion);
  hydrateIcons(accordion);
}

async function openGitDiff({ repoRoot, abs, mode = 'worktree', commit }) {
  if (!repoRoot || !abs) return;
  if (isImagePath(abs)) {
    clearDiffAll();
    state.diffAllContext = null;
    state.diffContext = { repoRoot, abs, mode, commit: commit ?? '' };
    state.lastDiffPayload = null;
    switchViewMode('diff');
    if (el.diffAllEmpty) el.diffAllEmpty.classList.add('hidden');
    if (el.diffAllFiles) {
      el.diffAllFiles.classList.remove('hidden');
      el.diffAllFiles.classList.remove('diff-single-view');
      el.diffAllFiles.replaceChildren(diffImageNotice());
    }
    updateDiffChrome({ added: 0, removed: 0 }, abs, mode);
    setFileState(`对比 · ${basename(abs)}`);
    setStatus('图片文件不支持文本对比');
    return;
  }
  clearDiffAll();
  state.diffAllContext = null;
  if (el.diffAllFiles) el.diffAllFiles.classList.add('hidden');
  if (el.diffAllEmpty) el.diffAllEmpty.classList.add('hidden');
  startAction('正在加载对比…');
  try {
    const payload = { repoRoot, abs, mode };
    if (mode === 'commit' && commit) payload.commit = commit;
    const data = await callTool('git_diff', payload);
    state.diffContext = { repoRoot, abs, mode, commit: commit ?? '' };
    state.lastDiffPayload = data;
    switchViewMode('diff');
    // 单文件对比也用 diff2html 渲染 git 原生 patch。
    if (el.diffAllFiles) el.diffAllFiles.classList.remove('hidden');
    updateDiffChrome(data, abs, mode);
    renderFileDiff2Html(el.diffAllFiles, {
      patch: data.patch || '',
      rel: relPathInRepo(repoRoot, abs),
      abs,
      added: data.added,
      removed: data.removed,
      skipped: data.skipped,
    }, diffRenderOptions());
    setFileState(`对比 · ${basename(abs)}`);
    setStatus(`对比 ${relPathInRepo(repoRoot, abs)}`);
  } catch (error) {
    toast(error.message || '无法加载对比');
  } finally {
    finishAction();
  }
}

async function openHistoryForRepo(repoRoot) {
  if (!repoRoot) return;
  // 先切换视图并显示即时反馈，再异步加载（避免 MCP 冷启动时看似无响应）。
  state.historyRepo = repoRoot;
  switchViewMode('history');
  setFileState(`提交历史 · ${basename(repoRoot)}`);
  startAction('正在读取提交历史…');
  el.historyFiles.replaceChildren();
  el.historyPatch.textContent = '';
  el.historyList.replaceChildren();
  const loading = document.createElement('div');
  loading.className = 'hint';
  loading.textContent = '正在加载提交历史…';
  el.historyList.append(loading);
  try {
    const data = await callTool('git_log', { repoRoot, limit: 80 });
    state.historyCommits = data.commits ?? [];
    state.selectedCommit = '';
    renderHistoryRepos();
    renderHistoryList();
    setStatus(`${state.historyCommits.length} 条提交`);
    if (state.historyCommits.length) {
      await selectHistoryCommit(state.historyCommits[0].hash);
    }
  } catch (error) {
    toast(error.message || '读取历史失败');
  } finally {
    finishAction();
  }
}

function setHistoryRepoSelectOpen(open) {
  if (!el.historyRepoSelectList) return;
  el.historyRepoSelectList.classList.toggle('open', open);
  el.historyRepoSelectBtn?.setAttribute('aria-expanded', String(open));
}

function syncHistoryRepoSelectLabel() {
  if (!el.historyRepoSelectLabel) return;
  const repos = state.historyRepos?.length ? state.historyRepos : collectHistoryRepos();
  const active = repos.find((r) => pathEquals(r.repoRoot, state.historyRepo));
  const label = active?.label || basename(state.historyRepo) || '仓库';
  el.historyRepoSelectLabel.textContent = label;
  el.historyRepoSelectLabel.title = state.historyRepo || label;
}

function renderHistoryRepoSelectOptions() {
  if (!el.historyRepoSelectList) return;
  const list = el.historyRepoSelectList;
  list.replaceChildren();
  const repos = state.historyRepos?.length ? state.historyRepos : collectHistoryRepos();
  for (const repo of repos) {
    const selected = pathEquals(repo.repoRoot, state.historyRepo);
    const row = document.createElement('div');
    row.className = 'select-option';
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(selected));
    row.dataset.repoRoot = repo.repoRoot;
    row.title = repo.repoRoot;

    const name = document.createElement('span');
    name.className = 'opt-name';
    name.textContent = repo.label;

    if (selected) row.append(iconEl('check', 'ic-sm'));
    row.append(name);
    list.append(row);
  }
}

function updateHistoryRepoSelectVisibility() {
  if (!el.historyRepoSelectWrap) return;
  const repos = collectHistoryRepos();
  const show = state.viewMode === 'history' && repos.length > 0;
  el.historyRepoSelectWrap.classList.toggle('hidden', !show);
  if (el.historyRepoSelectBtn) el.historyRepoSelectBtn.disabled = repos.length <= 1;
  if (show) {
    syncHistoryRepoSelectLabel();
    renderHistoryRepoSelectOptions();
  } else {
    setHistoryRepoSelectOpen(false);
  }
}

function renderHistoryRepos() {
  const repos = collectHistoryRepos();
  state.historyRepos = repos;
  el.historyRepos?.classList.add('hidden');
  el.historyRepos?.replaceChildren();
  updateHistoryRepoSelectVisibility();
}

function collectHistoryRepos() {
  const group = findGroupById(state.selectedProjectId);
  const folders = group?.folders ?? [];
  const seen = new Map();
  const add = (folderEntry, index) => {
    const git = folderEntry?.git;
    if (!git?.repoRoot) return;
    const key = normalizeAbs(git.repoRoot).toLowerCase();
    if (seen.has(key)) return;
    const folderName = basename(folderEntry.folder || git.repoRoot) || `文件夹 ${index + 1}`;
    seen.set(key, {
      repoRoot: git.repoRoot,
      folder: folderEntry.folder || git.repoRoot,
      label: folderName,
    });
  };
  folders.forEach(add);
  if (!seen.size) {
    for (const g of state.groups ?? []) {
      (g.folders ?? []).forEach(add);
    }
  }
  if (state.historyRepo && !seen.has(normalizeAbs(state.historyRepo).toLowerCase())) {
    seen.set(normalizeAbs(state.historyRepo).toLowerCase(), {
      repoRoot: state.historyRepo,
      folder: state.historyRepo,
      label: basename(state.historyRepo) || '仓库',
    });
  }
  return [...seen.values()];
}

function preferredHistoryRepo() {
  const repos = collectHistoryRepos();
  if (!repos.length) return '';
  if (state.openAbs) {
    const hit = repos.find((r) => {
      const root = normalizeAbs(r.repoRoot).toLowerCase();
      const abs = normalizeAbs(state.openAbs).toLowerCase();
      return abs === root || abs.startsWith(`${root}\\`) || abs.startsWith(`${root}/`);
    });
    if (hit) return hit.repoRoot;
  }
  return repos[0].repoRoot;
}
function renderHistoryList() {
  el.historyList.replaceChildren();
  if (!state.historyCommits.length) {
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = '暂无提交';
    el.historyList.append(hint);
    el.historyMeta.textContent = '该仓库尚无提交记录';
    return;
  }
  for (const c of state.historyCommits) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'history-item';
    if (c.hash === state.selectedCommit) btn.classList.add('active');
    const subject = document.createElement('span');
    subject.className = 'subject';
    subject.textContent = c.subject || '(no message)';
    subject.title = c.subject || '';
    const meta = document.createElement('span');
    meta.className = 'meta';
    const hash = document.createElement('span');
    hash.className = 'hash';
    hash.textContent = (c.hash || '').slice(0, 7);
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = c.author || '';
    const when = document.createElement('span');
    when.textContent = formatWhen(c.date);
    when.title = c.date || '';
    meta.append(hash, who, when);
    btn.append(subject, meta);
    btn.addEventListener('click', () => void selectHistoryCommit(c.hash));
    el.historyList.append(btn);
  }
}

async function selectHistoryCommit(hash) {
  if (!state.historyRepo || !hash) return;
  state.selectedCommit = hash;
  renderHistoryList();
  startAction('正在读取提交详情…');
  el.historyFiles.replaceChildren();
  el.historyPatch.textContent = '';
  const loading = document.createElement('div');
  loading.className = 'hint';
  loading.textContent = '正在加载提交详情…';
  el.historyFiles.append(loading);
  try {
    const info = await callTool('git_show', { repoRoot: state.historyRepo, commit: hash });
    const short = (info.hash || hash).slice(0, 7);
    el.historyMeta.innerHTML = `
      <strong>${escapeHtml(info.subject || '')}</strong>
      <span class="sub">
        <span class="hash">${escapeHtml(short)}</span>
        <span>${escapeHtml(info.author || '')}</span>
        <span title="${escapeHtml(info.date || '')}">${escapeHtml(formatWhen(info.date))}</span>
      </span>`;
    el.historyPatch.textContent = info.patch || '';
    renderHistoryFiles(info, hash);
    setStatus(`提交 ${short}`);
  } catch (error) {
    toast(error.message || '读取提交失败');
  } finally {
    renderHistoryRepos();
    finishAction();
  }
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderHistoryFiles(info, commit) {
  el.historyFiles.replaceChildren();
  const files = info.files ?? [];
  if (!files.length) {
    const empty = document.createElement('div');
    empty.className = 'hint';
    empty.style.padding = '4px 14px';
    empty.textContent = '无文件列表';
    el.historyFiles.append(empty);
    return;
  }
  for (const f of files) {
    const row = document.createElement('div');
    row.className = 'history-file';
    row.title = `查看该文件的改动：${f.path}`;
    const st = document.createElement('span');
    const letter = (f.status || '?').slice(0, 1);
    st.className = `status${letter === 'A' ? ' added' : letter === 'D' ? ' deleted' : ''}`;
    st.textContent = letter === 'A' ? '新增' : letter === 'D' ? '删除' : letter === 'M' ? '修改' : '改动';
    const name = document.createElement('span');
    name.className = 'path';
    name.textContent = f.path;
    row.append(st, name);
    row.addEventListener('click', () => {
      const abs = pathJoinRepo(state.historyRepo, f.path);
      void openGitDiff({ repoRoot: state.historyRepo, abs, mode: 'commit', commit });
    });
    el.historyFiles.append(row);
  }
}

function pathJoinRepo(repoRoot, rel) {
  const sep = pathSepFor(repoRoot);
  return normalizeAbs(`${repoRoot}${sep}${rel.replace(/\//g, sep)}`);
}

async function populateBranchMenu(list, repoRoot, currentBranch) {
  const loading = document.createElement('div');
  loading.className = 'select-option scm-branch-option';
  loading.textContent = '加载中…';
  list.replaceChildren(loading);
  try {
    const data = await callTool('git_branches', { repoRoot });
    const current = data.current || currentBranch;
    const rows = [];
    for (const b of data.branches ?? []) {
      const row = document.createElement('div');
      row.className = 'select-option scm-branch-option';
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(b.name === current));
      row.dataset.branch = b.name;
      row.title = b.name;
      if (b.name === current) row.append(iconEl('check', 'ic-sm'));
      const name = document.createElement('span');
      name.className = 'opt-name';
      name.textContent = b.name;
      row.append(name);
      rows.push(row);
    }
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'select-option scm-branch-option';
      empty.textContent = currentBranch;
      rows.push(empty);
    }
    list.replaceChildren(...rows);
  } catch {
    const row = document.createElement('div');
    row.className = 'select-option scm-branch-option';
    row.dataset.branch = currentBranch;
    row.textContent = currentBranch;
    list.replaceChildren(row);
  }
}

/** 分支下拉：不受 select 原生宽度限制，触发器按内容撑开，名字完整显示。 */
function buildBranchPicker(git) {
  const wrap = document.createElement('div');
  wrap.className = 'scm-branch-wrap';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'select-trigger scm-branch-trigger';
  btn.setAttribute('role', 'combobox');
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', '分支');
  btn.title = `当前分支：${git.branch || '未知'}（选择以切换）`;

  const label = document.createElement('span');
  label.className = 'select-label';
  label.textContent = git.branch || '未知分支';

  const chevron = document.createElement('span');
  chevron.className = 'select-chevron';
  chevron.append(iconEl('chevrons-up-down'));
  btn.append(label, chevron);

  const list = document.createElement('div');
  list.className = 'select-list scm-branch-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', '分支列表');

  const setOpen = (open) => {
    list.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    if (!open) list.classList.remove('up');
  };

  btn.addEventListener('click', () => {
    const open = !list.classList.contains('open');
    if (!open) {
      setOpen(false);
      return;
    }
    void populateBranchMenu(list, git.repoRoot, git.branch);
    setOpen(true);
    // 面板底部空间不足时向上展开，避免被文件树滚动容器裁掉。
    const host = el.tree.getBoundingClientRect();
    const anchor = btn.getBoundingClientRect();
    const height = Math.min(list.scrollHeight, host.height);
    if (anchor.bottom + height + 6 > host.bottom - 8 && anchor.top - height - 6 > host.top + 8) {
      list.classList.add('up');
    }
  });

  list.addEventListener('click', (event) => {
    const row = event.target.closest('.scm-branch-option');
    const next = row?.dataset.branch;
    if (!next) return;
    setOpen(false);
    btn.focus();
    if (next !== git.branch) confirmCheckout(git.repoRoot, next, git.branch);
  });

  wrap.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !list.classList.contains('open')) return;
    event.stopPropagation();
    setOpen(false);
    btn.focus();
  });

  wrap.append(btn, list);
  return wrap;
}

function confirmCheckout(repoRoot, branch, current) {
  state.checkoutPending = { repoRoot, branch };
  state.revertTarget = '';
  state.revertBatch = null;
  openDialog({
    title: '切换分支',
    message: `将切换到「${branch}」。未提交的本地改动可能导致切换失败。`,
    okLabel: '切换分支',
  });
}

async function runCheckoutIfPending() {
  const pending = state.checkoutPending;
  state.checkoutPending = null;
  if (!pending) return;
  startAction('正在切换分支…');
  try {
    await callTool('git_checkout', { repoRoot: pending.repoRoot, branch: pending.branch });
    toast(`已切换到 ${pending.branch}`);
    await loadAll(true);
    await refreshGitRepo(pending.repoRoot);
    if (state.viewMode === 'history' && state.historyRepo === pending.repoRoot) {
      await openHistoryForRepo(pending.repoRoot);
    }
  } catch (error) {
    toast(error.message || '切换分支失败');
  } finally {
    finishAction();
  }
}

async function scmStagePaths(repoRoot, paths) {
  if (!paths.length) return;
  startAction('正在暂存…');
  try {
    await callTool('git_stage', { repoRoot, paths });
    toast(`已暂存 ${paths.length} 个文件`);
    await refreshGitRepo(repoRoot);
  } catch (error) {
    toast(error.message || '暂存失败');
  } finally {
    finishAction();
  }
}

async function scmUnstagePaths(repoRoot, paths) {
  if (!paths.length) return;
  startAction('正在取消暂存…');
  try {
    await callTool('git_unstage', { repoRoot, paths });
    toast(`已取消暂存 ${paths.length} 个文件`);
    await refreshGitRepo(repoRoot);
  } catch (error) {
    toast(error.message || '取消暂存失败');
  } finally {
    finishAction();
  }
}

function scmActionButton(iconName, title, onClick, extraClass = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = extraClass;
  btn.innerHTML = icon(iconName, 'ic-sm');
  btn.title = title;
  btn.setAttribute('aria-label', title);
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return btn;
}

/** Icon button with a visible text label (used for the SCM action grid). */
function scmLabeledButton(iconName, label, title, onClick, extraClass = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = extraClass;
  btn.innerHTML = `${icon(iconName, 'ic-sm')}<span>${label}</span>`;
  btn.title = title;
  btn.addEventListener('click', onClick);
  return btn;
}

/** 统计某个文件在一侧的增删行数。 */
function scmCountsFor(ch, side) {
  const added = side === 'staged' ? ch.stagedAdded : ch.worktreeAdded;
  const removed = side === 'staged' ? ch.stagedRemoved : ch.worktreeRemoved;
  return {
    added: Number.isFinite(added) ? added : 0,
    removed: Number.isFinite(removed) ? removed : 0,
    known: Number.isFinite(added) && Number.isFinite(removed),
  };
}

/** +12 -3 形式的行数统计。 */
function scmStatEl(added, removed, titleText) {
  const stat = document.createElement('span');
  stat.className = 'scm-stat';
  if (added) {
    const plus = document.createElement('span');
    plus.className = 'add';
    plus.textContent = `+${added}`;
    stat.append(plus);
  }
  if (removed) {
    const minus = document.createElement('span');
    minus.className = 'del';
    minus.textContent = `-${removed}`;
    stat.append(minus);
  }
  stat.title = titleText;
  // 点在统计数字上不应该顺带切换勾选。
  stat.addEventListener('click', (e) => e.preventDefault());
  return stat;
}

function appendScmChangeRow(wrap, git, ch, side = 'unstaged') {
  const isStaged = ch.index !== ' ' && ch.index !== '?';
  const isUntracked = ch.index === '?' && ch.worktree === '?';
  const row = document.createElement('div');
  row.className = 'scm-change';
  const lab = document.createElement('label');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.title = '勾选后可直接暂存或提交';
  cb.dataset.abs = ch.abs;
  const pick = scmPickSet(git.repoRoot);
  cb.checked = pick.has(ch.abs);
  cb.addEventListener('change', () => {
    if (cb.checked) pick.add(ch.abs);
    else pick.delete(ch.abs);
    const section = row.closest('.scm-section');
    if (section) syncScmSectionChecks(section);
  });
  const badge = document.createElement('span');
  const b = gitBadgeForAbs(git, ch.abs) || '改动';
  badge.className = badgeClass(b);
  badge.textContent = b;
  const pathSpan = document.createElement('span');
  pathSpan.className = 'path';
  pathSpan.textContent = basename(ch.abs);
  pathSpan.title = ch.abs;
  pathSpan.addEventListener('click', (e) => {
    e.preventDefault();
    if (ch.kind !== 'deleted' && ch.worktree !== 'D') void requestOpenFile(ch.abs, { pinned: true });
  });
  lab.append(cb, badge, pathSpan);

  const counts = scmCountsFor(ch, side);
  if (counts.known && (counts.added || counts.removed)) {
    lab.append(scmStatEl(counts.added, counts.removed, `新增 ${counts.added} 行，删除 ${counts.removed} 行`));
  }

  const actions = document.createElement('span');
  actions.className = 'scm-row-actions';
  if (isStaged) {
    actions.append(scmActionButton('minus', '取消暂存', () => void scmUnstagePaths(git.repoRoot, [ch.abs])));
    actions.append(scmActionButton('git-compare-arrows', '暂存区对比', () => void openGitDiff({
      repoRoot: git.repoRoot, abs: ch.abs, mode: 'staged',
    })));
  } else {
    actions.append(scmActionButton('plus', '暂存', () => void scmStagePaths(git.repoRoot, [ch.abs])));
    if (ch.worktree !== 'D' && ch.kind !== 'deleted') {
      actions.append(scmActionButton('git-compare-arrows', '工作区对比', () => void openGitDiff({
        repoRoot: git.repoRoot, abs: ch.abs, mode: 'worktree',
      })));
    }
  }
  if (!isUntracked) {
    actions.append(scmActionButton('undo-2', '丢弃改动', () => confirmGitRevert(ch.abs), 'danger'));
  }
  row.append(lab, actions);
  wrap.append(row);
}

function markDirty() {
  if (!state.openAbs) return;
  if (state.loadingDoc) return;
  if (state.docKind === 'image') return;
  if (!state.dirty) {
    state.dirty = true;
    state.conflicted = false;
    el.save.disabled = false;
    setFileState(`${basename(state.openAbs)} · 未保存`, 'dirty');
    setStatus('有未保存的更改 · Ctrl+S 保存');
    pinActiveTabIfNeeded();
    renderFileTabs();
  }
  scheduleMarkdownPreview();
}

/* ------------------------------------------------------------------ MCP */

async function callTool(name, args = {}) {
  const result = await app.callServerTool({ name, arguments: args });
  if (result?.isError) {
    const msg = (result.content || []).map((c) => c.text || '').filter(Boolean).join('\n');
    const error = new Error(msg || '工具调用失败');
    error.result = result;
    throw error;
  }
  const sc = result?.structuredContent;
  if (sc && typeof sc === 'object' && (
    'content' in sc || 'groups' in sc || 'abs' in sc || 'commits' in sc
    || 'original' in sc || 'repoRoot' in sc || 'patch' in sc
    || 'sessions' in sc || 'chunks' in sc || 'session' in sc || 'face' in sc || 'folders' in sc
  )) {
    return sc;
  }
  if (name === 'read_file') {
    throw new Error('服务端未返回文件内容（可能被宿主截断，请缩小文件或重试）');
  }
  return sc ?? {};
}

function findGroupById(id) {
  return state.groups.find((g) => g.id === id);
}

function isAbsInProject(abs, group) {
  if (!group) return false;
  const target = pathKey(abs);
  for (const { folder } of group.folders) {
    const rootKey = pathKey(folder);
    if (target === rootKey || target.startsWith(`${rootKey}/`)) return true;
  }
  return false;
}

function isAbsInSelectedProject(abs) {
  const g = findGroupById(state.selectedProjectId);
  return isAbsInProject(abs, g);
}

/**
 * Pick default project: host workspace overlap, then localStorage, then first.
 */
function pickDefaultProjectId(groups) {
  if (!groups.length) return '';
  const host = app.getHostContext?.() || {};
  const hints = [];
  for (const key of [
    host.workspacePath,
    host.workspaceFolder,
    host.cwd,
    host.rootPath,
    typeof host.workspace === 'string' ? host.workspace : host.workspace?.path,
  ]) {
    if (typeof key === 'string' && key.trim()) hints.push(normalizeAbs(key));
  }
  for (const h of hints) {
    const hit = groups.find((g) => g.folders.some((f) => {
      const folder = normalizeAbs(f.folder);
      return h === folder || h.startsWith(`${folder}${pathSepFor(f.folder)}`);
    }));
    if (hit) return hit.id;
  }
  try {
    const saved = localStorage.getItem(STORAGE_PROJECT);
    if (saved && groups.some((g) => g.id === saved)) return saved;
  } catch {
    /* iframe storage */
  }
  return groups[0].id;
}

/** 某项目（含其所有文件夹）的待提交改动数：同一仓库只计一次，避免共用文件夹重复累加。 */
function projectDirtyCount(group) {
  if (!group?.folders?.length) return 0;
  const seen = new Set();
  let total = 0;
  for (const { git } of group.folders) {
    if (!git?.repoRoot) continue;
    const key = repoKey(git.repoRoot);
    if (seen.has(key)) continue;
    seen.add(key);
    total += git.dirtyCount ?? git.changes?.length ?? 0;
  }
  return total;
}

/** 只写红色数字；0 个改动时不显示。 */
function setCountText(node, count) {
  const n = Number.isFinite(count) ? count : 0;
  node.textContent = n > 0 ? String(n) : '';
  node.classList.toggle('hidden', n <= 0);
  node.title = n > 0 ? `${n} 个改动` : '';
}

function syncProjectSelectLabel() {
  const active = findGroupById(state.selectedProjectId);
  el.projectSelectLabel.textContent = active ? active.name : '无项目';
  setCountText(el.projectSelectCount, active ? projectDirtyCount(active) : 0);
}

function renderProjectOptions() {
  const list = el.projectSelectList;
  const wasOpen = list.classList.contains('open');
  list.replaceChildren();
  if (!state.groups.length) {
    const empty = document.createElement('div');
    empty.className = 'select-option';
    empty.textContent = '无项目';
    list.append(empty);
    return;
  }  for (const g of state.groups) {
    const count = projectDirtyCount(g);
    const row = document.createElement('div');
    row.className = 'select-option';
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(g.id === state.selectedProjectId));
    row.dataset.projectId = g.id;

    const name = document.createElement('span');
    name.className = 'opt-name';
    name.textContent = g.name;

    const num = document.createElement('span');
    num.className = 'badge err';
    setCountText(num, count);

    if (g.id === state.selectedProjectId) row.append(iconEl('check', 'ic-sm'));

    row.append(name, num);
    list.append(row);
  }
  list.classList.toggle('open', wasOpen);
}

function setProjectSelectOpen(open) {
  el.projectSelectList.classList.toggle('open', open);
  el.projectSelectBtn.setAttribute('aria-expanded', String(open));
}

function populateProjectSelect() {
  const btn = el.projectSelectBtn;
  if (!state.groups.length) {
    state.selectedProjectId = '';
    el.projectSelectLabel.textContent = '无项目';
    setCountText(el.projectSelectCount, 0);
    el.projectSelectList.replaceChildren();
    setProjectSelectOpen(false);
    btn.disabled = true;
    return;
  }
  btn.disabled = false;
  const prev = state.selectedProjectId;
  const next = prev && state.groups.some((g) => g.id === prev)
    ? prev
    : pickDefaultProjectId(state.groups);
  state.selectedProjectId = next;
  renderProjectOptions();
  syncProjectSelectLabel();
}

function closeEditorPane() {
  state.openAbs = '';
  state.version = '';
  state.dirty = false;
  state.conflicted = false;
  state.saving = false;
  state.docKind = 'text';
  state.fileView = 'source';
  state.imageMeta = null;
  state.imageBytes = 0;
  state.imageError = '';
  state.mdRenderToken += 1;
  if (state.mdTimer) {
    clearTimeout(state.mdTimer);
    state.mdTimer = null;
  }
  el.save.disabled = true;
  setEditorValue('', { silent: true });
  el.code.classList.add('hidden');
  el.preview.classList.add('hidden');
  el.previewMarkdown.replaceChildren();
  el.previewImageEl.removeAttribute('src');
  el.empty.classList.remove('hidden');
  setFileState('未选择文件');
  updateViewToggle();
  if (state.viewMode !== 'history') {
    switchViewMode('editor');
  }
  const sess = getCurrentProjectSession();
  if (sess) {
    sess.activeAbs = '';
    schedulePersistTabSessions();
  }
  renderFileTabs();
}

/* ----------------------------------------------------------- file tabs */

/**
 * @typedef {{ abs: string, pinned: boolean, cache?: TabEditorCache | null }} TabRecord
 * @typedef {{ version: string, dirty: boolean, conflicted: boolean, docKind: 'text'|'image', fileView: string, text: string, imageBytes: number, imageError: string }} TabEditorCache
 */

function getCurrentProjectSession() {
  const id = state.selectedProjectId;
  if (!id) return null;
  if (!state.tabSessions.has(id)) {
    state.tabSessions.set(id, { tabs: [], activeAbs: '' });
  }
  return state.tabSessions.get(id);
}

function loadTabSessionsFromStorage() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_FILE_TABS) || '');
    if (!raw?.byProject || typeof raw.byProject !== 'object') return;
    for (const [pid, sess] of Object.entries(raw.byProject)) {
      if (!sess || !Array.isArray(sess.tabs)) continue;
      const tabs = sess.tabs
        .filter((t) => t?.abs)
        .map((t) => ({
          abs: t.abs,
          pinned: t.pinned !== false,
          cache: null,
        }));
      state.tabSessions.set(pid, {
        tabs,
        activeAbs: typeof sess.activeAbs === 'string' ? sess.activeAbs : '',
      });
    }
  } catch {
    /* ignore corrupt storage */
  }
}

function schedulePersistTabSessions() {
  if (state.tabPersistTimer) clearTimeout(state.tabPersistTimer);
  state.tabPersistTimer = setTimeout(() => {
    state.tabPersistTimer = null;
    persistTabSessionsNow();
  }, 200);
}

function persistTabSessionsNow() {
  const byProject = {};
  for (const [pid, sess] of state.tabSessions) {
    byProject[pid] = {
      tabs: sess.tabs.map(({ abs, pinned }) => ({ abs, pinned })),
      activeAbs: sess.activeAbs || '',
    };
  }
  try {
    localStorage.setItem(STORAGE_FILE_TABS, JSON.stringify({ v: 1, byProject }));
  } catch {
    /* iframe storage */
  }
}

function findTabRecord(abs) {
  const sess = getCurrentProjectSession();
  if (!sess) return null;
  return sess.tabs.find((t) => pathEquals(t.abs, abs)) || null;
}

function tabShowsDirty(rec) {
  if (!rec) return false;
  if (state.openAbs && pathEquals(rec.abs, state.openAbs)) return state.dirty;
  return Boolean(rec.cache?.dirty);
}

function flushEditorToTabRecord() {
  if (!state.openAbs) return;
  const rec = findTabRecord(state.openAbs);
  if (!rec) return;
  rec.cache = {
    version: state.version,
    dirty: state.dirty,
    conflicted: state.conflicted,
    docKind: state.docKind,
    fileView: state.fileView,
    text: state.docKind === 'text' ? editorValue() : '',
    imageBytes: state.imageBytes,
    imageError: state.imageError,
  };
}

function pinFileTab(abs) {
  const sess = getCurrentProjectSession();
  if (!sess) return false;
  const rec = sess.tabs.find((t) => pathEquals(t.abs, abs));
  if (!rec || rec.pinned) return false;
  rec.pinned = true;
  renderFileTabs();
  schedulePersistTabSessions();
  return true;
}

function pinActiveTabIfNeeded() {
  if (!state.openAbs) return;
  pinFileTab(state.openAbs);
}

function renderFileTabs() {
  if (!el.fileTabsBar) return;
  const sess = getCurrentProjectSession();
  const tabs = sess?.tabs ?? [];
  el.fileTabsBar.classList.toggle('hidden', !tabs.length);
  el.fileTabsBar.replaceChildren();
  if (!tabs.length) return;

  for (const rec of tabs) {
    const active = state.openAbs && pathEquals(rec.abs, state.openAbs);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `file-tab${active ? ' active' : ''}${rec.pinned ? '' : ' preview'}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(active));
    btn.title = rec.pinned ? rec.abs : `${rec.abs}\n双击固定标签`;
    btn.dataset.abs = rec.abs;

    const kind = document.createElement('span');
    kind.className = 'file-tab-kind';
    kind.append(fileIconEl(basename(rec.abs)));

    const name = document.createElement('span');
    name.className = 'file-tab-name';
    name.textContent = basename(rec.abs);

    const dot = document.createElement('span');
    dot.className = `file-tab-dot${tabShowsDirty(rec) ? '' : ' hidden'}`;
    dot.setAttribute('aria-hidden', 'true');

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'file-tab-close';
    close.title = '关闭';
    close.setAttribute('aria-label', `关闭 ${basename(rec.abs)}`);
    close.append(iconEl('x', 'ic-sm'));
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      void closeFileTab(rec.abs);
    });

    btn.append(kind, name, dot, close);
    btn.addEventListener('click', () => {
      if (active) return;
      void activateFileTab(rec.abs);
    });
    btn.addEventListener('dblclick', (event) => {
      event.preventDefault();
      event.stopPropagation();
      pinFileTab(rec.abs);
    });
    btn.addEventListener('auxclick', (event) => {
      if (event.button === 1) {
        event.preventDefault();
        void closeFileTab(rec.abs);
      }
    });
    el.fileTabsBar.append(btn);
  }
}

async function ensureCanLeaveActiveFile() {
  if (!state.openAbs || !state.dirty) return true;
  const ok = await confirmDiscardUnsaved(basename(state.openAbs));
  if (!ok) {
    toast('请先保存（Ctrl+S）或确认放弃未保存内容后再切换文件。');
    return false;
  }
  state.dirty = false;
  el.save.disabled = true;
  return true;
}

async function restoreEditorFromCache(abs, cache) {
  state.openAbs = abs;
  state.version = cache.version || '';
  state.dirty = cache.dirty;
  state.conflicted = cache.conflicted;
  state.docKind = cache.docKind || 'text';
  state.fileView = cache.fileView || 'source';
  state.imageBytes = cache.imageBytes || 0;
  state.imageError = cache.imageError || '';
  state.saving = false;
  state.imageMeta = null;
  state.mdRenderToken += 1;
  switchViewMode('editor');
  el.empty.classList.add('hidden');
  if (state.docKind === 'image') {
    setEditorValue('', { silent: true });
    el.save.disabled = true;
    applyFileView();
    refreshFileStateLabel();
    renderTree();
    return;
  }
  applyDocToEditor(abs, cache.text ?? '');
  applyFileView();
  el.save.disabled = !state.dirty;
  refreshFileStateLabel();
  setStatus(abs);
  renderTree();
  if (state.fileView === 'source') codeEditor.focus();
}

async function activateFileTab(abs, { skipDiscard = false } = {}) {
  if (state.openAbs && pathEquals(abs, state.openAbs)) return true;
  if (!skipDiscard) {
    const ok = await ensureCanLeaveActiveFile();
    if (!ok) return false;
  }
  flushEditorToTabRecord();
  const sess = getCurrentProjectSession();
  if (!sess) return false;
  const rec = sess.tabs.find((t) => pathEquals(t.abs, abs));
  if (!rec) return false;
  sess.activeAbs = abs;
  if (rec.cache) {
    await restoreEditorFromCache(abs, rec.cache);
  } else {
    await loadFileIntoEditor(abs);
  }
  renderFileTabs();
  schedulePersistTabSessions();
  return true;
}

async function closeFileTab(abs) {
  const sess = getCurrentProjectSession();
  if (!sess) return;
  const idx = sess.tabs.findIndex((t) => pathEquals(t.abs, abs));
  if (idx < 0) return;

  if (state.openAbs && pathEquals(abs, state.openAbs) && state.dirty) {
    const ok = await confirmDiscardUnsaved(basename(abs));
    if (!ok) return;
    state.dirty = false;
    el.save.disabled = true;
  }

  const wasActive = state.openAbs && pathEquals(abs, state.openAbs);
  sess.tabs.splice(idx, 1);
  if (wasActive) {
    const next = sess.tabs[idx] || sess.tabs[idx - 1];
    if (next) {
      await activateFileTab(next.abs, { skipDiscard: true });
    } else {
      sess.activeAbs = '';
      closeEditorPane();
    }
  } else {
    renderFileTabs();
  }
  schedulePersistTabSessions();
}

async function requestOpenFile(abs, { pinned = true } = {}) {
  if (!abs) return;
  const sess = getCurrentProjectSession();
  if (!sess) return;

  const existing = sess.tabs.find((t) => pathEquals(t.abs, abs));
  if (existing) {
    if (pinned) existing.pinned = true;
    if (state.openAbs && pathEquals(abs, state.openAbs)) {
      renderFileTabs();
      schedulePersistTabSessions();
      return;
    }
    await activateFileTab(abs);
    return;
  }

  if (pinned) {
    if (!(await ensureCanLeaveActiveFile())) return;
    flushEditorToTabRecord();
    sess.tabs.push({ abs, pinned: true, cache: null });
    sess.activeAbs = abs;
    await loadFileIntoEditor(abs);
  } else {
    if (!(await ensureCanLeaveActiveFile())) return;
    flushEditorToTabRecord();
    sess.tabs = sess.tabs.filter((t) => t.pinned);
    sess.tabs.push({ abs, pinned: false, cache: null });
    sess.activeAbs = abs;
    await loadFileIntoEditor(abs);
  }
  renderFileTabs();
  schedulePersistTabSessions();
}

async function restoreProjectTabsIfAny() {
  const sess = getCurrentProjectSession();
  if (!sess?.tabs.length) {
    renderFileTabs();
    return;
  }
  renderFileTabs();
  let active = sess.activeAbs;
  if (!active || !sess.tabs.some((t) => pathEquals(t.abs, active))) {
    active = sess.tabs[sess.tabs.length - 1].abs;
  }
  try {
    await activateFileTab(active, { skipDiscard: true });
  } catch {
    sess.tabs = sess.tabs.filter((t) => !pathEquals(t.abs, active));
    sess.activeAbs = '';
    closeEditorPane();
    renderFileTabs();
    schedulePersistTabSessions();
  }
}

function renderTree() {
  el.tree.replaceChildren();

  if (!state.groups.length) {
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = '没有找到 Antigravity 项目。请先在 Antigravity 中创建项目。';
    el.tree.append(hint);
    return;
  }

  const group = findGroupById(state.selectedProjectId);
  if (!group) {
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = '请从上方下拉框选择一个项目。';
    el.tree.append(hint);
    return;
  }

  group.folders.forEach(({ folder, git, truncated }, index) => {
    // Each registered folder gets its own block so shared folders stay distinguishable.
    const block = document.createElement('div');
    block.className = 'folder-block';
    const isExpanded = isExpandedPath(folder);
    const rootRow = makeRow({
      abs: folder,
      type: 'directory',
      label: basename(folder),
      depth: 0,
      isExpanded,
      isRoot: true,
      gitBadge: git?.dirtyCount ? String(git.dirtyCount) : '',
      onClick: () => toggleFolder(folder),
    });
    const rootActions = document.createElement('div');
    rootActions.className = 'tree-root-actions';
    const newFileBtn = document.createElement('button');
    newFileBtn.type = 'button';
    newFileBtn.title = '在此文件夹新建文件';
    newFileBtn.setAttribute('aria-label', '在此文件夹新建文件：' + basename(folder));
    newFileBtn.innerHTML = icon('file-plus', 'ic-sm');
    newFileBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setTreeTarget(folder, 'root');
      beginInlineCreate('file', folder);
    });
    const newFolderBtn = document.createElement('button');
    newFolderBtn.type = 'button';
    newFolderBtn.title = '在此文件夹新建文件夹';
    newFolderBtn.setAttribute('aria-label', '在此文件夹新建文件夹：' + basename(folder));
    newFolderBtn.innerHTML = icon('folder', 'ic-sm');
    newFolderBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setTreeTarget(folder, 'root');
      beginInlineCreate('dir', folder);
    });
    rootActions.append(newFileBtn, newFolderBtn);
    rootRow.append(rootActions);
    block.append(rootRow);

    if (isExpanded) {
      if (git?.repoRoot) block.append(buildScmPanel(git));
      renderChildren(folder, 1, git, block);
      if (truncated) appendHintRow(block, 1, '目录内容过多，未完整显示。');
    }
    el.tree.append(block);
  });
  const pad = document.createElement('div');
  pad.className = 'tree-empty-space';
  pad.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    showRootTreeMenu(e.clientX, e.clientY);
  });
  el.tree.append(pad);
  el.tree.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.tree-row') || e.target.closest('.tree-empty-space')) return;
    e.preventDefault();
    showRootTreeMenu(e.clientX, e.clientY);
  });
}

/** 逐层渲染：子项始终紧跟在父文件夹下面，而不是追加到树尾。 */
function renderChildren(dirAbs, depth, git, parent) {
  const key = dirKey(dirAbs);
  if (state.dirLoading.has(key)) {
    appendHintRow(parent, depth, '加载中…');
    if (state.treeInlineCreate && pathEquals(state.treeInlineCreate.parent, dirAbs)) {
      createInlineCreateRow(dirAbs, depth, parent, []);
    }
    return;
  }
  const entry = state.dirCache.get(key);
  if (!entry) {
    if (state.treeInlineCreate && pathEquals(state.treeInlineCreate.parent, dirAbs)) {
      createInlineCreateRow(dirAbs, depth, parent, []);
    }
    return;
  }

  const childRows = [];
  for (const item of entry.items) {
    const isExpanded = item.type === 'directory' ? isExpandedPath(item.abs) : false;
    const badge = item.type === 'file' && git ? gitBadgeForAbs(git, item.abs) : '';
    const row = makeRow({
      abs: item.abs,
      type: item.type,
      label: basename(item.abs),
      depth,
      isExpanded,
      gitBadge: badge,
      onClick: item.type === 'directory'
        ? () => toggleFolder(item.abs)
        : item.readable === false
          ? () => toast(item.kind === 'image'
            ? `图片超过 ${MAX_IMAGE_MB} MB，暂不支持预览。`
            : `该文件是二进制或超过 ${MAX_OPEN_MB} MB，无法在编辑器中打开。`)
          : () => void requestOpenFile(item.abs, { pinned: false }),
      onOpenFilePinned: item.type === 'file' && item.readable !== false
        ? () => void requestOpenFile(item.abs, { pinned: true })
        : null,
    });
    parent.append(row);
    const rowStart = row;
    let rowEnd = row;
    if (item.type === 'file' && item.readable === false) {
      row.classList.add('unreadable');
      row.title = item.kind === 'image'
        ? `${item.abs}\n图片超过 ${MAX_IMAGE_MB} MB，暂不支持预览`
        : `${item.abs}\n二进制或超过 ${MAX_OPEN_MB} MB，无法在编辑器中打开`;
    }
    if (item.type === 'directory' && isExpanded) {
      renderChildren(item.abs, depth + 1, git, parent);
      rowEnd = parent.lastElementChild || row;
    }
    childRows.push({ entry: { type: item.type, name: basename(item.abs) }, start: rowStart, end: rowEnd });
  }

  if (!entry.items.length) appendHintRow(parent, depth, '空文件夹');
  if (state.treeInlineCreate && pathEquals(state.treeInlineCreate.parent, dirAbs)) {
    createInlineCreateRow(dirAbs, depth, parent, childRows);
  }
}

/** 文件树里的缩进提示行（加载中 / 内容过多）。 */
function appendHintRow(parent, depth, text) {
  const hint = document.createElement('div');
  hint.className = 'hint tree-hint';
  hint.style.paddingLeft = `${4 + depth * 14}px`;
  hint.textContent = text;
  parent.append(hint);
}

function makeRow({ abs, type, label, depth, isExpanded, onClick, onOpenFilePinned = null, gitBadge = '', isRoot = false }) {
  const row = document.createElement('div');
  row.className = `tree-row ${type === 'directory' ? 'dir' : 'file'}${isRoot ? ' root' : ''}`;
  row.setAttribute('role', 'treeitem');
  row.tabIndex = 0;
  row.style.paddingLeft = `${4 + depth * 14}px`;
  row.title = abs;
  row.dataset.abs = abs;
  if (state.treeSelectedAbs && pathEquals(state.treeSelectedAbs, abs)) row.classList.add('tree-target');

  if (type === 'directory') {
    const twist = document.createElement('span');
    twist.className = 'twist';
    twist.append(iconEl('chevron-right'));
    row.append(twist);
    row.setAttribute('aria-expanded', String(isExpanded));
  } else {
    // Keep file names aligned with directory names one level up.
    const spacer = document.createElement('span');
    spacer.className = 'twist';
    row.append(spacer);
  }

  const kind = document.createElement('span');
  kind.className = 'kind';
  kind.append(
    type === 'directory'
      ? dirIconEl(label, isExpanded, isRoot)
      : fileIconEl(label),
  );

  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = label;

  row.append(kind, name);

  if (gitBadge) {
    const badge = document.createElement('span');
    badge.className = isRoot ? 'badge warn' : badgeClass(gitBadge);
    badge.textContent = gitBadge;
    badge.title = isRoot
      ? `${gitBadge} 个改动`
      : gitBadge;
    row.append(badge);
  }

  if (type === 'file' && pathEquals(abs, state.openAbs)) {
    row.setAttribute('aria-selected', 'true');
  }

  row.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const t = type === 'directory' ? (isRoot ? 'root' : 'directory') : 'file';
    setTreeTarget(abs, t);
    showTreeMenu(abs, t, e.clientX, e.clientY);
  });
  row.draggable = true;
  row.addEventListener('dragstart', (e) => {
    state.treeDragAbs = abs;
    row.classList.add('dragging');
    try { e.dataTransfer?.setData('text/plain', abs); } catch { /* ignore */ }
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.dropEffect = 'move';
    }
  });
  row.addEventListener('dragend', () => {
    state.treeDragAbs = '';
    row.classList.remove('dragging');
    for (const node of document.querySelectorAll('.tree-row.drag-over')) node.classList.remove('drag-over');
  });
  if (type === 'directory' || type === 'root') {
    row.addEventListener('dragover', (e) => {
      if (!state.treeDragAbs || state.treeDragAbs === abs) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      row.classList.add('drag-over');
    });
    row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      row.classList.remove('drag-over');
      const from = state.treeDragAbs;
      state.treeDragAbs = '';
      if (!from || from === abs) return;
      void moveTreeEntry(from, abs);
    });
  }
  row.addEventListener('click', (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const t = type === 'directory' ? (isRoot ? 'root' : 'directory') : 'file';
    setTreeTarget(abs, t);
    if (onOpenFilePinned) {
      if (row._fileOpenTimer) clearTimeout(row._fileOpenTimer);
      row._fileOpenTimer = setTimeout(() => {
        row._fileOpenTimer = null;
        onClick();
      }, 280);
      return;
    }
    onClick();
  });
  if (onOpenFilePinned) {
    row.addEventListener('dblclick', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (row._fileOpenTimer) {
        clearTimeout(row._fileOpenTimer);
        row._fileOpenTimer = null;
      }
      onOpenFilePinned();
    });
  }
  row.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  });

  return row;
}

/** 同步分区表头的全选框：全选 / 半选 / 未选。 */
function syncScmSectionChecks(section) {
  const boxes = [...section.querySelectorAll('.scm-change input[type="checkbox"]')];
  const head = section.querySelector('.scm-checkall');
  if (!head || !boxes.length) return;
  const picked = boxes.filter((box) => box.checked).length;
  head.checked = picked === boxes.length;
  head.indeterminate = picked > 0 && picked < boxes.length;
}

/** 一段改动列表（已暂存 / 未暂存），表头带全选框。 */
function appendScmSection(body, git, label, changes, { canDiscard = false, side = 'unstaged' } = {}) {
  const section = document.createElement('div');
  section.className = 'scm-section';

  const title = document.createElement('div');
  title.className = 'scm-section-title';
  const all = document.createElement('input');
  all.type = 'checkbox';
  all.className = 'scm-checkall';
  all.title = `全选${label}的文件`;
  all.setAttribute('aria-label', `全选${label}的文件`);
  const text = document.createElement('span');
  text.className = 'scm-section-label';
  text.textContent = `${label} ${changes.length}`;
  title.append(all, text);

  // 分区合计（包含未跟踪文件）。
  const total = changes.reduce((acc, ch) => {
    const counts = scmCountsFor(ch, side);
    if (counts.known) {
      acc.added += counts.added;
      acc.removed += counts.removed;
    }
    return acc;
  }, { added: 0, removed: 0 });
  if (total.added || total.removed) {
    const stat = scmStatEl(total.added, total.removed,
      `合计：新增 ${total.added} 行，删除 ${total.removed} 行`);
    stat.classList.add('scm-stat-total');
    title.append(stat);
  }

  if (canDiscard) {
    const discard = document.createElement('button');
    discard.type = 'button';
    discard.className = 'scm-section-action';
    discard.title = '丢弃勾选的改动（未跟踪文件会被删除）';
    discard.innerHTML = `${icon('undo-2', 'ic-sm')}<span>丢弃所选</span>`;
    discard.addEventListener('click', () => {
      const picked = [...section.querySelectorAll('.scm-change input[type="checkbox"]')]
        .filter((box) => box.checked)
        .map((box) => box.dataset.abs)
        .filter(Boolean);
      confirmDiscardSelected(git.repoRoot, picked);
    });
    title.append(discard);
  }

  section.append(title);

  for (const ch of changes) appendScmChangeRow(section, git, ch, side);

  all.addEventListener('change', () => {
    const pick = scmPickSet(git.repoRoot);
    for (const box of section.querySelectorAll('.scm-change input[type="checkbox"]')) {
      box.checked = all.checked;
      const abs = box.dataset.abs;
      if (!abs) continue;
      if (all.checked) pick.add(abs);
      else pick.delete(abs);
    }
    syncScmSectionChecks(section);
  });

  // 上一次留下的勾选可能只覆盖部分文件，首次渲染就对齐全选框状态。
  syncScmSectionChecks(section);
  body.append(section);
  return section;
}

function buildScmPanel(git) {
  const key = repoKey(git.repoRoot);
  const expanded = state.scmExpanded.has(key);
  const wrap = document.createElement('div');
  wrap.className = `scm-block${expanded ? ' expanded' : ''}`;

  const head = document.createElement('div');
  head.className = 'scm-head';
  const titleBtn = document.createElement('button');
  titleBtn.type = 'button';
  titleBtn.className = 'scm-toggle';
  titleBtn.setAttribute('aria-expanded', String(expanded));
  titleBtn.title = expanded ? '收起源代码管理' : '展开源代码管理';
  titleBtn.innerHTML = `${icon('chevron-right', 'ic-sm')}<span class="label">源代码管理</span>`;
  const dirty = git.dirtyCount ?? git.changes?.length ?? 0;
  if (dirty) {
    const count = document.createElement('span');
    count.className = 'badge warn';
    count.textContent = String(dirty);
    count.title = `${dirty} 个改动`;
    titleBtn.append(count);
  }
  titleBtn.addEventListener('click', () => {
    if (state.scmExpanded.has(key)) state.scmExpanded.delete(key);
    else state.scmExpanded.add(key);
    renderTree();
  });
  const branchWrap = buildBranchPicker(git);
  head.append(titleBtn, branchWrap);
  wrap.append(head);

  const body = document.createElement('div');
  body.className = 'scm-body';
  wrap.append(body);

  if (expanded) {
    const msg = document.createElement('input');
    msg.className = 'scm-msg';
    msg.type = 'text';
    msg.placeholder = '提交说明';
    msg.setAttribute('aria-label', '提交说明');
    msg.value = state.scmMessage.get(key) ?? '';
    msg.addEventListener('input', () => state.scmMessage.set(key, msg.value));

    const actions = document.createElement('div');
    actions.className = 'scm-actions';
    actions.append(
      scmLabeledButton('plus', '暂存所选', '暂存勾选的文件', () => void scmStageSelected(git.repoRoot)),
      scmLabeledButton('git-commit-horizontal', '提交', '提交已暂存的更改（勾选的文件会先暂存）', () => void scmCommit(git.repoRoot), 'primary'),
      scmLabeledButton('download', '拉取', '从远端拉取', () => void scmPull(git.repoRoot)),
      scmLabeledButton('upload', '推送', '推送到远端', () => void scmPush(git.repoRoot)),
      scmLabeledButton('history', '历史', '查看提交历史', () => void openHistoryForRepo(git.repoRoot)),
      scmLabeledButton('git-compare-arrows', '全部对比', '查看仓库所有未提交改动', () => void openAllGitDiff({ repoRoot: git.repoRoot, mode: 'worktree' })),
    );
    body.append(msg, actions);

    const changes = git.changes ?? [];
    if (!changes.length) {
      const empty = document.createElement('div');
      empty.className = 'hint';
      empty.style.padding = '8px 2px 2px';
      empty.textContent = '工作区干净，没有未提交的改动';
      body.append(empty);
    } else {
      const staged = stagedChanges(changes);
      const unstaged = unstagedChanges(changes);
      if (staged.length) appendScmSection(body, git, '已暂存', staged, { side: 'staged' });
      if (unstaged.length) appendScmSection(body, git, '未暂存', unstaged, { canDiscard: true, side: 'unstaged' });
    }
  }

  return wrap;
}

async function scmStageSelected(repoRoot) {
  const paths = [...scmPickSet(repoRoot)];
  if (!paths.length) {
    toast('请先勾选要暂存的文件。');
    return;
  }
  startAction('正在暂存…');
  try {
    await callTool('git_stage', { repoRoot, paths });
    toast(`已暂存 ${paths.length} 个文件`);
    await refreshGitRepo(repoRoot);
  } catch (error) {
    toast(error.message || '暂存失败');
  } finally {
    finishAction();
  }
}

async function scmCommit(repoRoot) {
  const key = repoKey(repoRoot);
  const message = (state.scmMessage.get(key) ?? '').trim();
  if (!message) {
    toast('请填写提交说明。');
    return;
  }
  const paths = [...scmPickSet(repoRoot)];
  startAction('正在提交…');
  try {
    if (paths.length) await callTool('git_stage', { repoRoot, paths });
    await callTool('git_commit', { repoRoot, message });
    state.scmMessage.set(key, '');
    scmPickSet(repoRoot).clear();
    toast('提交完成');
    await loadAll(true);
    await refreshGitRepo(repoRoot);
  } catch (error) {
    toast(error.message || '提交失败');
  } finally {
    finishAction();
  }
}

async function scmPull(repoRoot) {
  startAction('正在拉取…');
  try {
    await callTool('git_pull', { repoRoot });
    toast('拉取完成');
    await loadAll(true);
    await refreshGitRepo(repoRoot);
  } catch (error) {
    toast(error.message || '拉取失败');
  } finally {
    finishAction();
  }
}

async function scmPush(repoRoot) {
  startAction('正在推送…');
  try {
    await callTool('git_push', { repoRoot });
    toast('推送完成');
    await refreshGitRepo(repoRoot);
  } catch (error) {
    toast(error.message || '推送失败');
  } finally {
    finishAction();
  }
}

function confirmGitRevert(abs) {
  state.revertTarget = abs;
  state.revertBatch = null;
  openDialog({
    title: '丢弃改动？',
    message: `「${basename(abs)}」将恢复为最近一次提交的内容，此操作无法撤销。`,
    okLabel: '丢弃改动',
  });
}

/** 批量丢弃：只处理当前分区里勾选的文件。 */
function confirmDiscardSelected(repoRoot, paths) {
  if (!paths.length) {
    toast('请先勾选要丢弃的文件。');
    return;
  }
  state.revertBatch = { repoRoot, paths };
  state.revertTarget = '';
  openDialog({
    title: '丢弃所选改动？',
    message: `将丢弃 ${paths.length} 个文件的改动：已跟踪文件恢复为最近一次提交的内容，`
      + '未跟踪文件会被删除。此操作无法撤销。',
    okLabel: '丢弃改动',
  });
}

/** 丢弃后如果正打开着这些文件，刷新或关闭编辑器。 */
async function reloadAfterRevert(paths) {
  const sess = getCurrentProjectSession();
  for (const p of paths) {
    const rec = sess?.tabs.find((t) => pathEquals(t.abs, p));
    if (rec) rec.cache = null;
  }
  if (!state.openAbs || !paths.some((p) => pathEquals(p, state.openAbs))) return;
  try {
    const doc = await callTool('read_file', { abs: state.openAbs });
    applyDocToEditor(state.openAbs, doc.content);
    state.version = doc.version;
    state.dirty = false;
    renderFileTabs();
  } catch {
    void closeFileTab(state.openAbs);
  }
}

async function runGitRevertIfPending() {
  const batch = state.revertBatch;
  const abs = state.revertTarget;
  state.revertBatch = null;
  state.revertTarget = '';

  if (batch) {
    startAction('正在丢弃改动…');
    try {
      const result = await callTool('git_revert', { repoRoot: batch.repoRoot, paths: batch.paths });
      const pick = scmPickSet(batch.repoRoot);
      for (const p of batch.paths) pick.delete(p);
      await reloadAfterRevert(batch.paths);
      const parts = [`已丢弃 ${result.restored ?? 0} 个文件的改动`];
      if (result.deleted) parts.push(`删除 ${result.deleted} 个未跟踪文件`);
      if (result.failed?.length) parts.push(`${result.failed.length} 个文件未能丢弃`);
      toast(parts.join('，'));
      await loadAll(true);
      await refreshGitRepo(batch.repoRoot);
    } catch (error) {
      toast(error.message || '丢弃失败');
    } finally {
      finishAction();
    }
    return;
  }

  if (!abs) return;
  try {
    await callTool('git_revert', { abs });
    toast(`已撤销：${basename(abs)}`);
    await reloadAfterRevert([abs]);
    await loadAll(true);
  } catch (error) {
    toast(error.message || '撤销失败');
  }
}

function toggleFolder(abs) {
  if (isExpandedPath(abs)) {
    const key = pathKey(abs);
    for (const entry of [...state.expanded]) {
      const ek = pathKey(entry);
      if (ek === key || ek.startsWith(`${key}/`)) state.expanded.delete(entry);
    }
    renderTree();
    return;
  }
  rememberExpanded(abs);
  renderTree();
  void ensureDirLoaded(abs);
}

/** 展开目录时才向服务端要子项；已经读过的目录直接用缓存。 */
async function ensureDirLoaded(abs) {
  const key = dirKey(abs);
  if (state.dirCache.has(key) || state.dirLoading.has(key)) return;
  const targets = findFolderEntries(abs);
  if (!targets.length) return;

  state.dirLoading.add(key);
  renderTree();
  setStatus('正在读取目录…');
  try {
    const data = await callTool('list_dir', { abs });
    const items = Array.isArray(data.items) ? data.items : [];
    state.dirCache.set(key, { items, truncated: Boolean(data.truncated) });
    if (data.truncated) {
      for (const found of targets) found.entry.truncated = true;
    }
  } catch (error) {
    toast(error.message || '读取目录失败');
  } finally {
    state.dirLoading.delete(key);
    renderTree();
    renderStatus();
  }
}

/** 刷新后重新读取之前展开过的目录，保证展开状态不变。 */
async function reloadExpandedDirs() {
  const dirs = [...state.expanded].filter((abs) => {
    const found = findFolderEntry(abs);
    return found && dirKey(found.root) !== dirKey(abs);
  });
  for (const abs of dirs) await ensureDirLoaded(abs);
}

/* ------------------------------------------------------------------ loading */

async function loadAll(quiet = false) {
  if (!quiet) setStatus('正在读取项目…');
  try {
    const data = await callTool('load_all');
    state.groups = data.groups ?? [];
    // 目录缓存随刷新重置；根目录直接用 load_all 的结果。
    state.dirCache = new Map();
    state.dirLoading = new Set();
    state.quickOpenAll = [];
    state.quickOpenReady = false;
    state.imageCache.clear();
    for (const g of state.groups) {
      for (const f of g.folders) {
        state.dirCache.set(dirKey(f.folder), {
          items: Array.isArray(f.items) ? f.items : [],
          truncated: Boolean(f.truncated),
        });
        if (f.git?.dirtyCount > 0 && f.git.repoRoot) {
          state.scmExpanded.add(repoKey(f.git.repoRoot));
        }
      }
    }
    populateProjectSelect();
    renderTree();
    renderStatus();
    // 刷新后把之前展开过的目录重新读回来，折叠状态不变。
    if (state.expanded.size) await reloadExpandedDirs();
  } catch (error) {
    setStatus('读取项目失败');
    if (!quiet) toast(error.message || '读取项目失败');
  }
}

function renderStatus() {
  const active = findGroupById(state.selectedProjectId);
  if (!active) {
    setStatus(`${state.groups.length} 个项目`);
    return;
  }
  setStatus(`${active.name} · ${active.folders.length} 个文件夹 · 共 ${state.groups.length} 个项目`);
}

/* ------------------------------------------------------------------ editor */

function applyDocToEditor(abs, content) {
  state.loadingDoc = true;
  try {
    setEditorValue(content ?? '', { silent: true });
    try {
      codeEditor.setLanguageForPath(abs);
    } catch {
      /* plain text fallback */
    }
    codeEditor.scrollTop();
  } finally {
    state.loadingDoc = false;
  }
}

/* ------------------------------------------------------ preview (image/md) */

function imageDataUrl(asset) {
  return `data:${asset.mime};base64,${asset.base64}`;
}

/** 读取图片并缓存 data URL；图片预览与 README 相对图片共用同一份缓存。 */
async function loadImageAsset(abs) {
  const key = pathKey(abs);
  const cached = state.imageCache.get(key);
  if (cached) return cached;
  const asset = await callTool('read_image', { abs });
  if (!asset?.base64 || !asset?.mime) throw new Error('图片内容为空');
  const dataUrl = imageDataUrl(asset);
  state.imageCache.set(key, dataUrl);
  return dataUrl;
}

/** 外部图片由本地 MCP 服务代取：面板本身没有网络权限。 */
async function loadRemoteImage(url) {
  const key = `remote:${url}`;
  const cached = state.imageCache.get(key);
  if (cached) return cached;
  const asset = await callTool('read_remote_image', { url });
  if (!asset?.base64 || !asset?.mime) throw new Error('图片内容为空');
  const dataUrl = imageDataUrl(asset);
  state.imageCache.set(key, dataUrl);
  return dataUrl;
}

/** 相对链接与相对图片的解析基准：项目文件夹根，找不到时退回文件所在目录。 */
function rootFolderFor(abs) {
  return findRootFolderFor(abs) || parentOf(abs);
}

function svgDataUrl(source) {
  const bytes = new TextEncoder().encode(String(source ?? ''));
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function hidePreviewLayers() {
  el.previewImage.classList.add('hidden');
  el.previewMarkdown.classList.add('hidden');
  el.previewNotice.classList.add('hidden');
}

function showPreviewNotice(text) {
  hidePreviewLayers();
  el.previewImageEl.removeAttribute('src');
  el.previewNoticeText.textContent = text;
  el.previewNotice.classList.remove('hidden');
  el.preview.classList.remove('hidden');
}

function showImagePreview(dataUrl) {
  hidePreviewLayers();
  el.previewImageEl.alt = state.openAbs ? basename(state.openAbs) : '';
  el.previewImageEl.src = dataUrl;
  el.previewImage.classList.remove('hidden');
  el.preview.classList.remove('hidden');
}

function renderMarkdownPreview() {
  const abs = state.openAbs;
  if (!isMarkdownPath(abs)) return;
  const token = ++state.mdRenderToken;
  const root = renderMarkdown(editorValue(), {
    baseDir: parentOf(abs),
    rootDir: rootFolderFor(abs),
    resolveImage: async (target) => ({ dataUrl: await loadImageAsset(target) }),
    resolveRemote: async (url) => ({ dataUrl: await loadRemoteImage(url) }),
    onLink: (href) => {
      void handlePreviewLink(href);
    },
  });
  if (token !== state.mdRenderToken) return;
  el.previewMarkdown.replaceChildren(root);
}

function showPreviewView() {
  const abs = state.openAbs;
  if (!abs) return;
  if (state.docKind === 'image') {
    if (state.imageError) {
      showPreviewNotice(state.imageError);
      return;
    }
    const cached = state.imageCache.get(pathKey(abs));
    if (cached) {
      showImagePreview(cached);
      return;
    }
    showPreviewNotice('图片正在加载…');
    loadImageAsset(abs)
      .then((dataUrl) => {
        if (pathEquals(state.openAbs, abs) && state.docKind === 'image') showImagePreview(dataUrl);
      })
      .catch((error) => {
        if (!pathEquals(state.openAbs, abs) || state.docKind !== 'image') return;
        state.imageError = error?.message || '图片无法显示';
        showPreviewNotice(state.imageError);
      });
    return;
  }
  if (isSvgPath(abs)) {
    showImagePreview(svgDataUrl(editorValue()));
    return;
  }
  if (isMarkdownPath(abs)) {
    hidePreviewLayers();
    el.previewMarkdown.classList.remove('hidden');
    el.preview.classList.remove('hidden');
    renderMarkdownPreview();
  }
}

function applyFileView() {
  const abs = state.openAbs;
  if (!abs) {
    updateViewToggle();
    return;
  }
  el.empty.classList.add('hidden');
  const wantPreview = state.docKind === 'image'
    || (canPreviewInPlace(abs) && state.fileView === 'preview');
  el.code.classList.toggle('hidden', wantPreview);
  el.preview.classList.toggle('hidden', !wantPreview);
  updateViewToggle();
  if (wantPreview) {
    showPreviewView();
    return;
  }
  el.previewImageEl.removeAttribute('src');
  state.mdRenderToken += 1;
}

function updateViewToggle() {
  if (!el.viewToggle) return;
  const available = canPreviewInPlace(state.openAbs);
  el.viewToggle.classList.toggle('hidden', !available);
  if (!available) return;
  const preview = state.fileView === 'preview';
  el.viewSourceBtn.classList.toggle('active', !preview);
  el.viewPreviewBtn.classList.toggle('active', preview);
  el.viewSourceBtn.setAttribute('aria-pressed', String(!preview));
  el.viewPreviewBtn.setAttribute('aria-pressed', String(preview));
}

function refreshFileStateLabel() {
  const abs = state.openAbs;
  if (!abs || state.docKind === 'image') return;
  const flags = [];
  if (state.dirty) flags.push('未保存');
  else if (state.fileView === 'preview') flags.push('预览');
  const label = flags.length ? `${basename(abs)} · ${flags.join(' · ')}` : basename(abs);
  setFileState(label, state.dirty ? 'dirty' : 'saved');
}

function setFileView(mode) {
  const abs = state.openAbs;
  if (!canPreviewInPlace(abs) || mode === state.fileView) return;
  state.fileView = mode;
  applyFileView();
  refreshFileStateLabel();
  if (mode === 'source') codeEditor?.focus();
}

function scheduleMarkdownPreview() {
  if (state.fileView !== 'preview' || !isMarkdownPath(state.openAbs)) return;
  if (state.mdTimer) clearTimeout(state.mdTimer);
  state.mdTimer = setTimeout(() => {
    state.mdTimer = null;
    if (state.fileView === 'preview' && isMarkdownPath(state.openAbs)) renderMarkdownPreview();
  }, 250);
}

function noteImageDimensions() {
  if (state.docKind !== 'image' || !state.openAbs) return;
  const width = el.previewImageEl.naturalWidth;
  const height = el.previewImageEl.naturalHeight;
  if (!width || !height) return;
  state.imageMeta = { width, height };
  const size = state.imageBytes ? ` · ${formatSize(state.imageBytes)}` : '';
  setFileState(`${basename(state.openAbs)} · 只读 · ${width}×${height}${size}`, 'saved');
  setStatus(`${state.openAbs} · 只读 · ${width}×${height}${size}`);
}

async function handlePreviewLink(href) {
  const target = String(href || '').trim();
  if (!target) return;
  if (/^(?:https?:)?\/\//i.test(target)) {
    try {
      await app.openLink({ url: target });
    } catch {
      /* 宿主拒绝打开外链时保持预览不动 */
    }
    return;
  }
  if (target.startsWith('#')) return;
  if (!isMarkdownLink(target)) return;
  const abs = resolveRelative(parentOf(state.openAbs), rootFolderFor(state.openAbs), target);
  if (!abs || pathEquals(abs, state.openAbs)) return;
  await requestOpenFile(abs, { pinned: true });
}

async function loadImageIntoEditor(abs) {
  try {
    const asset = await callTool('read_image', { abs });
    if (!asset?.base64 || !asset?.mime) throw new Error('未收到图片内容');
    const dataUrl = imageDataUrl(asset);
    state.imageCache.set(pathKey(asset.abs), dataUrl);
    state.openAbs = asset.abs;
    state.docKind = 'image';
    state.fileView = 'preview';
    state.version = '';
    state.dirty = false;
    state.conflicted = false;
    state.saving = false;
    state.imageMeta = null;
    state.imageBytes = asset.bytes ?? 0;
    state.imageError = '';
    state.mdRenderToken += 1;
    setEditorValue('', { silent: true });
    el.save.disabled = true;
    el.previewImage.classList.remove('actual');
    switchViewMode('editor');
    applyFileView();
    // 尺寸在图片解码完成后补上，先给出文件大小。
    el.empty.classList.add('hidden');
    setFileState(`${basename(asset.abs)} · 只读`, 'saved');
    setStatus(`${asset.abs} · 只读 · ${formatSize(state.imageBytes)}`);
    renderTree();
  } catch (error) {
    // 仍然把这个文件标为已打开，并在预览区说明原因，便于对照文件树。
    state.openAbs = abs;
    state.docKind = 'image';
    state.fileView = 'preview';
    state.version = '';
    state.dirty = false;
    state.conflicted = false;
    state.imageMeta = null;
    state.imageBytes = 0;
    state.imageError = error?.message || '图片无法显示';
    state.mdRenderToken += 1;
    setEditorValue('', { silent: true });
    el.save.disabled = true;
    switchViewMode('editor');
    applyFileView();
    setFileState(`${basename(abs)} · 无法预览`, 'error');
    setStatus(state.imageError);
    renderTree();
  }
  renderFileTabs();
}

/** 将文件内容载入当前编辑器（标签切换与 requestOpenFile 调用；不负责标签栏逻辑）。 */
async function loadFileIntoEditor(abs) {
  if (isImagePath(abs)) {
    setStatus('正在打开图片…');
    try {
      await expandPathTo(abs);
    } catch {
      /* 展开失败不影响直接预览 */
    }
    await loadImageIntoEditor(abs);
    return;
  }

  setStatus('正在打开文件…');
  try {
    await expandPathTo(abs);
    const doc = await callTool('read_file', { abs });
    if (typeof doc.content !== 'string') {
      throw new Error('未收到文件内容');
    }
    state.openAbs = doc.abs;
    state.docKind = 'text';
    state.version = doc.version;
    state.dirty = false;
    state.conflicted = false;
    state.imageMeta = null;
    state.imageBytes = 0;
    state.imageError = '';
    state.fileView = defaultsToPreview(doc.abs) ? 'preview' : 'source';
    state.mdRenderToken += 1;
    applyDocToEditor(doc.abs, doc.content);
    if (doc.bytes > LARGE_FILE_MB * 1_000_000) {
      toast(`文件较大（${formatSize(doc.bytes)}），编辑器可能会变慢。`);
    }
    el.empty.classList.add('hidden');
    switchViewMode('editor');
    applyFileView();
    el.save.disabled = true;
    refreshFileStateLabel();
    setStatus(`${doc.abs} · ${formatSize(doc.bytes)} · UTF-8`);
    renderTree();
    renderFileTabs();
    if (state.fileView === 'source') codeEditor.focus();
  } catch (error) {
    setStatus('打开文件失败');
    toast(error.message || '无法打开此文件');
    throw error;
  }
}

/* ------------------------------------------------------- quick open (Ctrl+P) */

const QUICK_OPEN_LIMIT = 60;

/** 文件夹 → 所属项目（与文件树的归类规则一致，共享文件夹取第一个项目）。 */
function quickOpenOwner(folder) {
  const key = dirKey(folder);
  for (const group of state.groups ?? []) {
    for (const folderEntry of group.folders ?? []) {
      if (dirKey(folderEntry.folder) === key) {
        return {
          root: normalizeAbs(folderEntry.folder),
          projectId: group.id,
          project: group.name,
        };
      }
    }
  }
  return null;
}

/** 把一条索引记录展开后追加到快速打开列表（跨项目、跨页去重）。 */
function appendQuickOpenEntry(file, owner, seen) {
  const abs = normalizeAbs(file.abs);
  const key = abs.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  const rel = abs.length > owner.root.length + 1 ? abs.slice(owner.root.length + 1) : basename(abs);
  state.quickOpenAll.push({
    abs: file.abs,
    kind: file.kind || '',
    label: basename(abs),
    rel: rel.replace(/\\/g, '/'),
    projectId: owner.projectId,
    project: owner.project,
  });
}

/** 第一次按 Ctrl+P 时才让服务端遍历目录；索引较大，逐页取回并累加（刷新后缓存作废）。 */
async function buildQuickOpenIndex() {
  if (state.quickOpenBusy) return;
  state.quickOpenBusy = true;
  state.quickOpenReady = false;
  state.quickOpenAll = [];
  renderQuickOpen();
  const seen = new Set();
  const owners = new Map();
  let lastRender = Date.now();
  try {
    let cursor = null;
    let pages = 0;
    do {
      const data = await callTool('index_files', cursor ? { cursor } : {});
      for (const entry of data.folders ?? []) {
        const key = dirKey(entry.folder);
        let owner = owners.get(key);
        if (owner === undefined) {
          owner = quickOpenOwner(entry.folder);
          owners.set(key, owner);
        }
        if (!owner) continue;
        for (const file of entry.files ?? []) appendQuickOpenEntry(file, owner, seen);
      }
      // 大索引有上百页；筛选要对全量列表打分，渲染节流到 250ms。
      if (Date.now() - lastRender > 250) {
        lastRender = Date.now();
        if (!el.quickOpen.classList.contains('hidden')) renderQuickOpen();
      }
      cursor = data.next || null;
      pages += 1;
      if (pages > 2_000) throw new Error('文件索引过大，已停止建立');
    } while (cursor);
    state.quickOpenReady = true;
  } catch (error) {
    state.quickOpenAll = [];
    toast(error.message || '无法建立文件索引');
  } finally {
    state.quickOpenBusy = false;
    if (!el.quickOpen.classList.contains('hidden')) renderQuickOpen();
  }
}

/** 子序列模糊匹配（类似 VS Code 的打分）；不匹配返回 null。 */
function fuzzyMatch(text, query) {
  const target = text.toLowerCase();
  const needle = query.toLowerCase();
  if (!needle) return { score: 0, hits: [] };
  const hits = [];
  let score = 0;
  let cursor = 0;
  let prev = -2;
  for (const ch of needle) {
    const found = target.indexOf(ch, cursor);
    if (found === -1) return null;
    if (found === prev + 1) score += 6;
    else score += 1;
    if (found === 0) score += 9;
    else if (/[\\/._\-\s]/.test(target[found - 1])) score += 5;
    score -= Math.min(found - cursor, 5) * 0.5;
    hits.push(found);
    prev = found;
    cursor = found + 1;
  }
  return { score: score - text.length * 0.01, hits };
}

function appendMatchHighlight(target, text, hits) {
  if (!hits.length) {
    target.textContent = text;
    return;
  }
  const marked = new Set(hits);
  let run = '';
  let runMarked = false;
  const flush = () => {
    if (!run) return;
    if (runMarked) {
      const mark = document.createElement('span');
      mark.className = 'qo-hit';
      mark.textContent = run;
      target.append(mark);
    } else {
      target.append(run);
    }
    run = '';
  };
  [...text].forEach((ch, index) => {
    const isMarked = marked.has(index);
    if (isMarked !== runMarked) {
      flush();
      runMarked = isMarked;
    }
    run += ch;
  });
  flush();
}

function quickOpenFilter(query) {
  const q = query.trim();
  if (!q) {
    // 空查询按路径列出全部文件，行为可预期。
    return state.quickOpenAll
      .slice()
      .sort((a, b) => a.rel.localeCompare(b.rel))
      .slice(0, QUICK_OPEN_LIMIT)
      .map((entry) => ({ entry, score: 0, nameHit: null, pathHit: null }));
  }
  const scored = [];
  for (const entry of state.quickOpenAll) {
    const nameHit = fuzzyMatch(entry.label, q);
    const pathHit = nameHit ? null : fuzzyMatch(entry.rel, q);
    if (!nameHit && !pathHit) continue;
    const score = (nameHit ? nameHit.score + 100 : 0) + (pathHit ? pathHit.score : 0);
    scored.push({ entry, score, nameHit, pathHit });
  }
  scored.sort((a, b) => b.score - a.score
    || a.entry.rel.length - b.entry.rel.length
    || a.entry.rel.localeCompare(b.entry.rel));
  return scored.slice(0, QUICK_OPEN_LIMIT);
}

function setQuickOpenActive(index) {
  const count = state.quickOpenResults.length;
  if (!count) return;
  state.quickOpenActive = Math.max(0, Math.min(index, count - 1));
  const rows = el.quickOpenList.querySelectorAll('.quick-open-row');
  rows.forEach((row, i) => {
    const active = i === state.quickOpenActive;
    row.classList.toggle('active', active);
    row.setAttribute('aria-selected', String(active));
    if (active) row.scrollIntoView({ block: 'nearest' });
  });
}

function renderQuickOpen() {
  const results = quickOpenFilter(el.quickOpenInput.value);
  state.quickOpenResults = results;
  state.quickOpenActive = Math.min(state.quickOpenActive, Math.max(results.length - 1, 0));
  el.quickOpenList.replaceChildren();

  if (!results.length) {
    const empty = document.createElement('div');
    empty.className = 'quick-open-empty';
    empty.textContent = state.quickOpenBusy
      ? '正在建立文件索引…'
      : state.quickOpenAll.length ? '没有匹配的文件' : '没有可打开的文件';
    el.quickOpenList.append(empty);
  } else {
    results.forEach(({ entry, nameHit, pathHit }, index) => {
      const row = document.createElement('div');
      row.className = `quick-open-row${index === state.quickOpenActive ? ' active' : ''}`;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(index === state.quickOpenActive));
      row.title = entry.abs;

      const kind = document.createElement('span');
      kind.className = 'quick-open-kind';
      kind.append(fileIconEl(entry.label));

      const name = document.createElement('span');
      name.className = 'quick-open-name';
      appendMatchHighlight(name, entry.label, nameHit?.hits ?? []);

      const path = document.createElement('span');
      path.className = 'quick-open-path';
      appendMatchHighlight(path, entry.rel, pathHit?.hits ?? []);

      const project = document.createElement('span');
      project.className = 'quick-open-project';
      project.textContent = entry.project;

      row.append(kind, name, path, project);
      row.addEventListener('mousemove', () => {
        if (state.quickOpenActive !== index) setQuickOpenActive(index);
      });
      row.addEventListener('mousedown', (event) => {
        event.preventDefault();
        void acceptQuickOpen(index);
      });
      el.quickOpenList.append(row);
    });
  }

  el.quickOpenCount.textContent = results.length
    ? `${results.length} / ${state.quickOpenAll.length}`
    : '';
}

function moveQuickOpen(delta) {
  setQuickOpenActive(state.quickOpenActive + delta);
}

function openQuickOpen() {
  if (!el.quickOpen) return;
  if (!el.quickOpen.classList.contains('hidden')) {
    el.quickOpenInput.select();
    return;
  }
  // 第一次打开时才建立索引，之后直接用缓存；刷新会清空缓存。
  state.quickOpenResults = [];
  state.quickOpenActive = 0;
  el.quickOpenInput.value = '';
  el.quickOpen.classList.remove('hidden');
  if (state.quickOpenReady) renderQuickOpen();
  else void buildQuickOpenIndex();
  el.quickOpenInput.focus();
}

function closeQuickOpen(returnFocus = true) {
  if (!el.quickOpen || el.quickOpen.classList.contains('hidden')) return;
  el.quickOpen.classList.add('hidden');
  el.quickOpenInput.value = '';
  state.quickOpenResults = [];
  if (returnFocus) codeEditor?.focus();
}

async function acceptQuickOpen(index) {
  const pick = state.quickOpenResults[index]?.entry;
  if (!pick) return;
  closeQuickOpen(false);
  if (pathEquals(pick.abs, state.openAbs)) {
    codeEditor?.focus();
    return;
  }
  if (pick.projectId && pick.projectId !== state.selectedProjectId) {
    flushEditorToTabRecord();
    schedulePersistTabSessions();
    state.selectedProjectId = pick.projectId;
    try {
      localStorage.setItem(STORAGE_PROJECT, pick.projectId);
    } catch {
      /* iframe storage */
    }
    populateProjectSelect();
    renderTree();
    renderFileTabs();
  }
  await requestOpenFile(pick.abs, { pinned: true });
}

async function saveCurrentFile() {
  if (!state.openAbs || !state.dirty) return;
  if (state.docKind === 'image') return;
  if (state.conflicted) {
    toast('文件已被外部修改，请先刷新再保存。');
    return;
  }
  if (state.saving) return;

  state.saving = true;
  el.save.disabled = true;
  setFileState(`${basename(state.openAbs)} · 保存中…`, 'dirty');

  try {
    const doc = await callTool('save_file', {
      abs: state.openAbs,
      content: editorValue(),
      expectedVersion: state.version,
    });
    state.version = doc.version;
    state.dirty = false;
    state.conflicted = false;
    // 该文件可能被 README 当作图片引用，保存后丢弃旧缓存。
    state.imageCache.delete(pathKey(doc.abs));
    refreshFileStateLabel();
    setStatus(`${doc.abs} · ${formatSize(doc.bytes)} · 已保存`);
    flushEditorToTabRecord();
    renderFileTabs();
    await refreshGitForOpenFile();
  } catch (error) {
    state.conflicted = true;
    setFileState(`${basename(state.openAbs)} · 冲突`, 'error');
    setStatus('外部修改冲突 · 请刷新');
    toast(error.message || '保存失败');
    el.save.disabled = false;
  } finally {
    state.saving = false;
  }
}

/* ------------------------------------------------------------------ events */

async function onProjectSelectChange(nextId) {
  if (!nextId || nextId === state.selectedProjectId) {
    setProjectSelectOpen(false);
    return;
  }

  if (state.dirty) {
    toast('有未保存的更改，无法切换项目。请先 Ctrl+S 保存。');
    setProjectSelectOpen(false);
    syncProjectSelectLabel();
    renderProjectOptions();
    return;
  }

  flushEditorToTabRecord();
  schedulePersistTabSessions();

  state.selectedProjectId = nextId;
  try {
    localStorage.setItem(STORAGE_PROJECT, nextId);
  } catch {
    /* ignore */
  }
  renderProjectOptions();
  syncProjectSelectLabel();
  setProjectSelectOpen(false);
  renderTree();
  await restoreProjectTabsIfAny();
  const active = findGroupById(nextId);
  if (active) {
    setStatus(`已切换到 ${active.name}`);
  }
  if (state.viewMode === 'history') {
    renderHistoryRepos();
    const repo = preferredHistoryRepo();
    if (repo) void openHistoryForRepo(repo);
  }
}

/* ---------------------------------------------------------- quick open UI */

el.quickOpenInput?.addEventListener('input', () => {
  state.quickOpenActive = 0;
  renderQuickOpen();
});

el.quickOpenInput?.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    moveQuickOpen(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    moveQuickOpen(-1);
  } else if (event.key === 'Home') {
    event.preventDefault();
    setQuickOpenActive(0);
  } else if (event.key === 'End') {
    event.preventDefault();
    setQuickOpenActive(state.quickOpenResults.length - 1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    void acceptQuickOpen(state.quickOpenActive);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    closeQuickOpen();
  }
});

el.quickOpen?.addEventListener('mousedown', (event) => {
  if (event.target === el.quickOpen) closeQuickOpen();
});

// 编辑器内的 Ctrl+P 由 Monaco 命令处理；这里覆盖焦点在侧栏/按钮上的情况。
document.addEventListener('keydown', (event) => {
  const mod = event.ctrlKey || event.metaKey;
  if (!mod || event.altKey) return;
  if (!event.shiftKey && (event.key === 'p' || event.key === 'P')) {
    if (state.surfaceMode !== 'editor') return;
    if (!el.quickOpen.classList.contains('hidden')) return;
    event.preventDefault();
    openQuickOpen();
    return;
  }
  if (!event.shiftKey && (event.key === 'w' || event.key === 'W')) {
    if (state.surfaceMode !== 'editor' || !state.openAbs) return;
    if (state.viewMode !== 'editor') return;
    event.preventDefault();
    void closeFileTab(state.openAbs);
  }
});

el.projectSelectBtn.addEventListener('click', () => {
  if (el.projectSelectBtn.disabled) return;
  const open = !el.projectSelectList.classList.contains('open');
  // 每次展开都按当前 git 数据重绘，红色数字始终是最新的。
  if (open) renderProjectOptions();
  setProjectSelectOpen(open);
});

el.projectSelectList.addEventListener('click', (event) => {
  const row = event.target.closest('.select-option');
  if (!row?.dataset.projectId) return;
  void onProjectSelectChange(row.dataset.projectId);
});

el.projectSelectWrap.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    setProjectSelectOpen(false);
    el.projectSelectBtn.focus();
  }
});

/* 点击外部收起下拉。 */
document.addEventListener('mousedown', (event) => {
  if (!el.projectSelectList.classList.contains('open')) return;
  if (el.projectSelectWrap.contains(event.target)) return;
  setProjectSelectOpen(false);
});

el.historyRepoSelectBtn?.addEventListener('click', () => {
  if (el.historyRepoSelectBtn.disabled) return;
  const open = !el.historyRepoSelectList?.classList.contains('open');
  if (open) renderHistoryRepoSelectOptions();
  setHistoryRepoSelectOpen(open);
});

el.historyRepoSelectList?.addEventListener('click', (event) => {
  const row = event.target.closest('.select-option');
  if (!row?.dataset.repoRoot) return;
  const next = row.dataset.repoRoot;
  setHistoryRepoSelectOpen(false);
  if (pathEquals(next, state.historyRepo)) return;
  void openHistoryForRepo(next);
});

el.historyRepoSelectWrap?.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    setHistoryRepoSelectOpen(false);
    el.historyRepoSelectBtn?.focus();
  }
});

document.addEventListener('mousedown', (event) => {
  if (!el.historyRepoSelectList?.classList.contains('open')) return;
  if (el.historyRepoSelectWrap?.contains(event.target)) return;
  setHistoryRepoSelectOpen(false);
});

/* 源代码管理里的分支下拉：点外部收起。面板每次重绘都会重建，统一在 document 上处理。 */
document.addEventListener('mousedown', (event) => {
  for (const list of document.querySelectorAll('.scm-branch-list.open')) {
    const wrap = list.closest('.scm-branch-wrap');
    if (wrap?.contains(event.target)) continue;
    list.classList.remove('open', 'up');
    wrap?.querySelector('.scm-branch-trigger')?.setAttribute('aria-expanded', 'false');
  }
});

el.overlayOk.addEventListener('click', async () => {
  if (state.checkoutPending) {
    el.overlay.classList.add('hidden');
    await runCheckoutIfPending();
    return;
  }
  if (state.revertTarget || state.revertBatch) {
    el.overlay.classList.add('hidden');
    await runGitRevertIfPending();
    return;
  }
  closeDiscardDialog(true);
});
el.overlayCancel.addEventListener('click', () => {
  if (state.checkoutPending) {
    state.checkoutPending = null;
    el.overlayOk.textContent = '放弃未保存并继续';
    el.overlay.classList.add('hidden');
    return;
  }
  if (state.revertTarget || state.revertBatch) {
    state.revertTarget = '';
    state.revertBatch = null;
    el.overlayOk.textContent = '放弃未保存并继续';
    el.overlay.classList.add('hidden');
    return;
  }
  closeDiscardDialog(false);
});

el.tabEditor.addEventListener('click', () => {
  if (state.viewMode === 'editor') return;
  switchViewMode('editor');
});
el.tabDiff.addEventListener('click', () => {
  if (!state.openAbs) {
    toast('请先从左侧选择一个文件。');
    return;
  }
  const repoRoot = findRepoRootForAbs(state.openAbs);
  if (!repoRoot) {
    toast('当前文件不在 Git 仓库中，无法对比。');
    return;
  }
  switchViewMode('diff');
  void openGitDiff({ repoRoot, abs: state.openAbs, mode: 'worktree' });
});
el.modeEditor?.addEventListener('click', () => {
  if (state.surfaceMode === 'editor') return;
  switchSurfaceMode('editor');
});

el.modeTerminal?.addEventListener('click', () => {
  if (state.surfaceMode === 'terminal') return;
  switchSurfaceMode('terminal');
});

el.tabHistory.addEventListener('click', () => {
  const repo = preferredHistoryRepo();
  switchViewMode('history');
  if (!repo) {
    el.historyMeta.textContent = '当前项目文件夹不在 Git 仓库中，或 Git 信息尚未加载。';
    el.historyList.replaceChildren();
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = '未检测到 Git 仓库';
    el.historyList.append(hint);
    toast('当前项目文件夹不在 Git 仓库中。');
    return;
  }
  void openHistoryForRepo(repo);
});
el.diffClose.addEventListener('click', () => {
  if (state.openAbs) switchViewMode('editor');
  else if (state.historyRepo) switchViewMode('history');
  else switchViewMode('editor');
});

el.diffViewInline?.addEventListener('click', () => {
  state.diffSideBySide = false;
  applyDiffDisplayOptions();
});

el.diffViewSplit?.addEventListener('click', () => {
  state.diffSideBySide = true;
  applyDiffDisplayOptions();
});

el.collapseSidebar?.addEventListener('click', () => setSidebarCollapsed(true));
el.expandSidebar?.addEventListener('click', () => setSidebarCollapsed(false));

function repoFromSelectedProject() {
  const group = findGroupById(state.selectedProjectId);
  if (!group) return '';
  for (const { git } of group.folders) {
    if (git?.repoRoot) return git.repoRoot;
  }
  return '';
}

/** 兜底：扫描所有项目里任意 Git 仓库（首次点击历史、SCM 尚未加载时用）。 */
function findAnyGitRepo() {
  for (const group of state.groups ?? []) {
    for (const { git } of group.folders ?? []) {
      if (git?.repoRoot) return git.repoRoot;
    }
  }
  return '';
}

el.save.addEventListener('click', () => saveCurrentFile());

for (const btn of document.querySelectorAll('[data-settings-open]')) {
  btn.addEventListener('click', () => openSettings());
}

el.refresh.addEventListener('click', async () => {
  if (state.dirty) {
    const ok = await confirmDiscardUnsaved(basename(state.openAbs));
    if (!ok) {
      toast('未刷新：请先保存或放弃未保存的更改。');
      return;
    }
    state.dirty = false;
    el.save.disabled = true;
  }
  await loadAll();
  if (state.openAbs) {
    try {
      const doc = await callTool('read_file', { abs: state.openAbs });
      state.version = doc.version;
      state.dirty = false;
      state.conflicted = false;
      applyDocToEditor(doc.abs, doc.content);
      if (doc.bytes > LARGE_FILE_MB * 1_000_000) {
        toast(`文件较大（${formatSize(doc.bytes)}），编辑器可能会变慢。`);
      }
      el.save.disabled = true;
      setFileState(basename(doc.abs), 'saved');
    } catch {
      /* file may have been deleted */
    }
  }
});

function openTreeCreateBar(kind) {
  const parent = requireTreeCreateParent();
  if (!parent) return;
  el.newFileBar.classList.remove('hidden');
  el.newFileBar.dataset.kind = kind;
  el.newFileBar.dataset.parent = parent;
  el.newFileIcon?.replaceChildren(iconEl(kind === 'dir' ? 'folder' : 'file-plus'));
  el.newFileTarget.textContent = `位置：${basename(parent)}`;
  el.newFileTarget.title = parent;
  el.newFilePath.value = kind === 'dir' ? 'new-folder' : 'new-file.txt';
  el.newFilePath.focus();
  el.newFilePath.select();
}

el.newFileCancel.addEventListener('click', () => el.newFileBar.classList.add('hidden'));

el.newFilePath.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    createFile();
  }
  if (e.key === 'Escape') el.newFileBar.classList.add('hidden');
});

el.newFileCreate.addEventListener('click', () => createFile());

async function createFile() {
  const name = el.newFilePath.value.trim();
  if (!name) {
    toast('请填写名称。');
    return;
  }
  if (name === '.' || name === '..' || /[\\/]/.test(name)) {
    toast('名称不能包含路径分隔符。');
    return;
  }
  if (state.dirty) {
    const ok = await confirmDiscardUnsaved(basename(state.openAbs));
    if (!ok) return;
    state.dirty = false;
    el.save.disabled = true;
  }
  const parent = el.newFileBar.dataset.parent || requireTreeCreateParent();
  if (!parent) return;
  const abs = `${parent}${pathSepFor(parent)}${name}`;
  try {
    const kind = el.newFileBar.dataset.kind || 'file';
    let doc;
    if (kind === 'dir') {
      await callTool('create_dir', { abs });
      doc = { abs };
    } else {
      doc = await callTool('create_file', { abs, content: '' });
    }
    el.newFileBar.classList.add('hidden');
    setTreeTarget(doc.abs, kind === 'dir' ? 'directory' : 'file');
    setStatus(`已创建 ${doc.abs}`);
    toast(`已创建 ${basename(doc.abs)}`);
    invalidateDirCache(parent);
    state.expanded.add(parent);
    await loadAll(true);
    await reloadExpandedDirs();
    if (kind === 'dir') {
      state.expanded.add(doc.abs);
      await reloadExpandedDirs();
      renderTree();
      setTreeTarget(doc.abs, 'directory');
    } else {
      await requestOpenFile(doc.abs, { pinned: true });
      codeEditor.focus();
    }
  } catch (error) {
    toast(error.message || '创建失败');
  }
}
/* ------------------------------------------------------------------ host */

/** Repaint the surfaces that show file / folder glyphs. */
function renderIconSurfaces() {
  renderTree();
  renderFileTabs();
  if (state.quickOpenReady && !el.quickOpen.classList.contains('hidden')) renderQuickOpen();
}

/** Apply the saved icon settings, then repaint. */
function refreshFileGlyphs() {
  setIconSet(getSettings().iconTheme);
  setIconContrast(getSettings().iconContrast);
  renderIconSurfaces();
}

function syncAppearance(ctx) {
  if (!ctx) return;
  try {
    if (ctx.theme) applyDocumentTheme(ctx.theme);
  } catch {
    /* older SDK */
  }
  try {
    if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables, document.documentElement);
  } catch {
    /* ignore */
  }
  try {
    if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
  } catch {
    /* ignore */
  }
  if (ctx.theme === 'dark' || ctx.theme === 'light') {
    document.documentElement.dataset.theme = ctx.theme;
  }
  // 宿主主题变化后重新施加插件设置：强制浅/深色时插件颜色必须盖过宿主变量。
  noteHostTheme(ctx.theme);
  applyAppearance();
  // 统一刷新 Monaco 主题与字体（必须在 host 变量注入之后）。
  refreshMonacoAppearance();
  // diff2html 的配色跟随当前主题重绘。
  applyDiffDisplayOptions();
  termManager?.applyTheme();
  refreshFileGlyphs();
}

app.onhostcontextchanged = (ctx) => syncAppearance(ctx);

app.ontoolinput = () => {};
app.ontoolresult = () => {};

/* ------------------------------------------------------------------ boot */

function initEditor() {
  codeEditor = createCodeEditor(el.editorMount, {
    onChange: markDirty,
    onSave: saveCurrentFile,
    onQuickOpen: openQuickOpen,
  });
}

function hideBootScreen() {
  document.body.classList.add('boot-ready');
  if (el.bootScreen) {
    el.bootScreen.setAttribute('aria-busy', 'false');
  }
}

async function boot() {
  hydrateIcons();
  applyStoredSidebarWidths();
  applyAppearance();
  refreshFileGlyphs();
  bindSettingsStorage({
    load: async () => (await callTool('settings_load'))?.settings ?? null,
    save: (settings) => callTool('settings_save', { settings }),
  });
  initSettingsPanel({
    onApply: () => {
      refreshMonacoAppearance();
      applyDiffDisplayOptions();
      termManager?.applyTheme();
      termManager?.onWindowResize?.();
      refreshFileGlyphs();
    },
    onPersistResult: (persisted) => {
      toast(persisted ? '设置已应用' : '设置已应用，但未能保存到磁盘');
    },
    // 设置面板里拖动对比度或切换图标主题时先即时预览，取消则恢复。
    onPreviewIcons: (theme, contrast) => {
      setIconSet(theme);
      setIconContrast(contrast);
      renderIconSurfaces();
    },
    getTerminalInfo: () => termManager?.getFontInfo?.(),
  });
  try {
    setSidebarCollapsed(localStorage.getItem(STORAGE_SIDEBAR) === '1');
  } catch {
    /* iframe storage */
  }
  await preloadEditorFont();
  initEditor();
  el.viewSourceBtn?.addEventListener('click', () => setFileView('source'));
  el.viewPreviewBtn?.addEventListener('click', () => setFileView('preview'));
  el.previewImage?.addEventListener('click', () => {
    if (state.docKind !== 'image' || !state.openAbs) return;
    el.previewImage.classList.toggle('actual');
  });
  el.previewImageEl?.addEventListener('load', noteImageDimensions);
  updateViewToggle();
  syncDiffViewButtons();
  updatePaneTabs();
  updateSurfaceChrome();
  setStatus('正在连接 antigravity-sidebench…');
  try {
    await app.connect();
    setDiagReporter((payload) => {
      void callTool('client_diag', { payload }).catch(() => {});
    });
    // 本地文件里的设置优先于本次会话的默认值。
    if (await hydrateSettings()) {
      applyAppearance();
      refreshMonacoAppearance();
      applyDiffDisplayOptions();
    }
    syncAppearance(app.getHostContext?.());
    termManager = createTerminalManager({
      callTool,
      els: {
        terminalList: el.terminalList,
        terminalSubTabs: el.terminalSubTabs,
        terminalStage: el.terminalStage,
        terminalNewBtn: el.terminalNewBtn,
        terminalNewBtnSide: el.terminalNewBtnSide,
      },
      onStatus: setStatus,
      onActionStart: startAction,
      onActionEnd: finishAction,
    });
    initSidebarResize(() => state.sidebarCollapsed, {
      editor: afterEditorSidebarLayout,
      terminal: afterTerminalSidebarLayout,
    });
    loadTabSessionsFromStorage();
    await loadAll();
    await restoreProjectTabsIfAny();
    hideBootScreen();
  } catch (error) {
    hideBootScreen();
    setStatus('antigravity-sidebench 连接失败');
    toast(error?.message || '请确认 MCP 服务已启动。');
  }
}

void boot();
