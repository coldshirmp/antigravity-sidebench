/**
 * Plugin appearance settings: UI font, sizes, theme, density, editor and
 * terminal preferences.
 *
 * Everything is stored in localStorage (same origin as the panel iframe) and
 * applied by writing CSS variables on <html>. Antigravity injects its own
 * variables inline on the same element, so `applyAppearance()` must be called
 * again after every host-context update — otherwise a forced light/dark theme
 * would be silently replaced by the host palette.
 */

import { icon } from './icons.js';
import { ICON_SET_IDS } from './icon-sets.js';

const STORAGE_KEY = ['sidebench', 'settings', 'v1'].join('.');

const CJK =
  '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", sans-serif';

export const UI_FONTS = {
  'google-sans-flex': `"Google Sans Text", "Google Sans", "Google Sans Flex", "Segoe UI", ${CJK}`,
  'segoe-ui': `"Segoe UI", ${CJK}`,
  'microsoft-yahei': `"Microsoft YaHei", "Segoe UI", sans-serif`,
  'system-sans': `ui-sans-serif, system-ui, -apple-system, "Segoe UI", ${CJK}`,
  'follow-host': '',
};

export const MONO_FONTS = {
  'google-sans-code': '"Google Sans Code", "Cascadia Mono", "Cascadia Code", Consolas, monospace',
  'cascadia-mono': '"Cascadia Mono", "Cascadia Code", Consolas, monospace',
  consolas: 'Consolas, "Cascadia Mono", monospace',
  'jetbrains-mono': '"JetBrainsMono NFM", "JetBrains Mono", "Cascadia Mono", Consolas, monospace',
  'follow-host': '',
};

export const DEFAULTS = {
  version: 1,
  updatedAt: 0,
  uiFont: 'google-sans-flex',
  codeFont: 'google-sans-code',
  uiFontSize: null, // null = follow Antigravity
  codeFontSize: null, // null = follow UI size
  density: 'standard', // compact | standard | comfortable
  theme: 'follow', // follow | light | dark
  iconTheme: 'material', // one of ICON_SET_IDS
  iconContrast: 3.2, // light-mode tint target, contrast against white
  editor: {
    wordWrap: false,
    minimap: false,
    tabSize: 2,
    ligatures: false,
  },
  terminal: {
    theme: 'follow', // follow | light | dark
    fontMode: 'windows-terminal', // windows-terminal | custom
    fontFace: 'google-sans-code',
    fontSize: null, // null = follow Windows Terminal
  },
};

const LIMITS = {
  uiFontSize: [11, 18],
  codeFontSize: [10, 20],
  terminalFontSize: [9, 24],
};

/** Light / dark palettes in the same GitHub-ish range the plugin already uses. */
const PALETTE = {
  light: {
    '--fg': '#1f2328',
    '--fg-soft': '#59636e',
    '--fg-mute': '#6e7781',
    '--bg': '#ffffff',
    '--bg-hover': '#f6f8fa',
    '--bg-active': '#eaeef2',
    '--bg-inverse': '#1f2328',
    '--line': '#d1d9e0',
    '--line-soft': '#e6eaef',
    '--ok': '#1a7f37',
    '--warn': '#9a6700',
    '--err': '#cf222e',
    '--ring': '#0969da',
    '--accent-fg': '#ffffff',
    '--color-scrim': 'rgba(31, 35, 40, .42)',
  },
  dark: {
    '--fg': '#e6edf3',
    '--fg-soft': '#9198a1',
    '--fg-mute': '#7d8590',
    '--bg': '#0d1117',
    '--bg-hover': '#151b23',
    '--bg-active': '#1e252e',
    '--bg-inverse': '#e6edf3',
    '--line': '#30363d',
    '--line-soft': '#21262d',
    '--ok': '#3fb950',
    '--warn': '#d29922',
    '--err': '#f85149',
    '--ring': '#4184e4',
    '--accent-fg': '#ffffff',
    '--color-scrim': 'rgba(1, 4, 9, .6)',
  },
};

/* ------------------------------------------------------------------ terminal */

/**
 * xterm未解析var()，终端配色必须是具体颜色值，因此按主题维护两套 ANSI 色板。
 * 浅色沿用 GitHub Light，深色沿用 GitHub Dark，与插件界面同一色系。
 */
export const TERMINAL_PALETTE = {
  light: {
    background: '#ffffff',
    foreground: '#1f2328',
    cursor: '#1f2328',
    cursorAccent: '#ffffff',
    selectionBackground: 'rgba(9, 105, 218, .22)',
    black: '#24292f',
    red: '#cf222e',
    green: '#116329',
    yellow: '#7d4e00',
    blue: '#0969da',
    magenta: '#8250df',
    cyan: '#1b7c83',
    white: '#6e7781',
    brightBlack: '#57606a',
    brightRed: '#a40e26',
    brightGreen: '#1a7f37',
    brightYellow: '#976a00',
    brightBlue: '#218bff',
    brightMagenta: '#a475f9',
    brightCyan: '#3192aa',
    brightWhite: '#8c959f',
  },
  dark: {
    background: '#0d1117',
    foreground: '#e6edf3',
    cursor: '#e6edf3',
    cursorAccent: '#0d1117',
    selectionBackground: 'rgba(65, 132, 228, .34)',
    black: '#484f58',
    red: '#ff7b72',
    green: '#3fb950',
    yellow: '#d29922',
    blue: '#58a6ff',
    magenta: '#bc8cff',
    cyan: '#39c5cf',
    white: '#b1bac4',
    brightBlack: '#6e7681',
    brightRed: '#ffa198',
    brightGreen: '#56d364',
    brightYellow: '#e3b341',
    brightBlue: '#79c0ff',
    brightMagenta: '#d2a8ff',
    brightCyan: '#56d4dd',
    brightWhite: '#f0f6fc',
  },
};

let state = null;
let lastHostTheme = '';
let probeEl = null;
let storageBridge = null;
let persistReporter = null;
let iconPreviewHandler = null;

const clone = (value) => JSON.parse(JSON.stringify(value));

function clamp(value, [min, max]) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function normalize(raw) {
  const base = clone(DEFAULTS);
  if (!raw || typeof raw !== 'object') return base;
  base.updatedAt = Number(raw.updatedAt) || 0;
  if (raw.uiFont in UI_FONTS) base.uiFont = raw.uiFont;
  if (raw.codeFont in MONO_FONTS) base.codeFont = raw.codeFont;
  base.uiFontSize = raw.uiFontSize == null ? null : clamp(raw.uiFontSize, LIMITS.uiFontSize);
  base.codeFontSize = raw.codeFontSize == null ? null : clamp(raw.codeFontSize, LIMITS.codeFontSize);
  if (['compact', 'standard', 'comfortable'].includes(raw.density)) base.density = raw.density;
  if (['follow', 'light', 'dark'].includes(raw.theme)) base.theme = raw.theme;
  if (ICON_SET_IDS.includes(raw.iconTheme)) base.iconTheme = raw.iconTheme;
  const iconContrast = Number(raw.iconContrast);
  if (Number.isFinite(iconContrast)) {
    base.iconContrast = Math.min(5.5, Math.max(1.4, Math.round(iconContrast * 10) / 10));
  }
  const ed = raw.editor || {};
  base.editor.wordWrap = ed.wordWrap === true;
  base.editor.minimap = ed.minimap === true;
  base.editor.tabSize = Number(ed.tabSize) === 4 ? 4 : 2;
  base.editor.ligatures = ed.ligatures === true;
  const term = raw.terminal || {};
  if (['follow', 'light', 'dark'].includes(term.theme)) base.terminal.theme = term.theme;
  base.terminal.fontMode = term.fontMode === 'custom' ? 'custom' : 'windows-terminal';
  if (term.fontFace in MONO_FONTS && term.fontFace !== 'follow-host') base.terminal.fontFace = term.fontFace;
  base.terminal.fontSize = term.fontSize == null ? null : clamp(term.fontSize, LIMITS.terminalFontSize);
  return base;
}

export function getSettings() {
  if (!state) loadSettings();
  return state;
}

export function loadSettings() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch {
    raw = null;
  }
  state = normalize(raw);
  return state;
}

export function saveSettings(next) {
  state = normalize(next);
  state.updatedAt = Date.now();
  writeLocal(state);
  return state;
}

/** localStorage 只当缓存：沙箱 iframe 里它常常直接抛 SecurityError。 */
function writeLocal(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* 没有可用存储时忽略 */
  }
}

/**
 * 把真实的持久化通道（本地 MCP 服务的 settings_load / settings_save）接进来。
 */
export function bindSettingsStorage(bridge) {
  storageBridge = bridge || null;
}

/** 启动时从磁盘拉回设置；确实覆盖了内存中的值时返回 true。 */
export async function hydrateSettings() {
  if (!storageBridge?.load) return false;
  let remote = null;
  try {
    remote = await storageBridge.load();
  } catch {
    return false;
  }
  if (!remote || typeof remote !== 'object') return false;
  const local = getSettings();
  if ((Number(local.updatedAt) || 0) > (Number(remote.updatedAt) || 0)) {
    void persistSettings(local);
    return false;
  }
  state = normalize(remote);
  writeLocal(state);
  return true;
}

/** 写入本机设置文件；没有可用通道时视为成功（localStorage 就是存储）。 */
export async function persistSettings(value = getSettings()) {
  if (!storageBridge?.save) return true;
  try {
    await storageBridge.save(JSON.parse(JSON.stringify(value)));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ sizing */

function hostPx(varName) {
  if (!probeEl) {
    probeEl = document.createElement('div');
    probeEl.setAttribute('aria-hidden', 'true');
    probeEl.style.cssText =
      'position:absolute;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none;'
      + 'margin:0;padding:0;border:0;line-height:normal';
    (document.body || document.documentElement).appendChild(probeEl);
  }
  probeEl.style.fontSize = `var(${varName})`;
  const value = Number.parseFloat(getComputedStyle(probeEl).fontSize);
  probeEl.style.fontSize = '';
  return Number.isFinite(value) && value >= 8 && value <= 32 ? value : null;
}

export function hostBaseFontSize() {
  const fromVar = hostPx('--font-text-md-size');
  if (fromVar) return fromVar;
  const body = document.body ? Number.parseFloat(getComputedStyle(document.body).fontSize) : NaN;
  return Number.isFinite(body) && body >= 8 && body <= 32 ? body : 12;
}

export function resolvedUiFontSize() {
  const s = getSettings();
  return s.uiFontSize ?? hostBaseFontSize();
}

export function resolvedCodeFontSize() {
  const s = getSettings();
  return s.codeFontSize ?? resolvedUiFontSize();
}

export function getEditorOptions() {
  const e = getSettings().editor;
  return {
    wordWrap: e.wordWrap ? 'on' : 'off',
    minimap: { enabled: e.minimap },
    tabSize: e.tabSize,
    insertSpaces: true,
    fontLigatures: e.ligatures,
  };
}

/** Terminal font override; `fallback` comes from Windows Terminal. */
export function terminalFontOverride(fallback = {}) {
  const t = getSettings().terminal;
  if (t.fontMode !== 'custom') return null;
  return {
    family: MONO_FONTS[t.fontFace] || MONO_FONTS['google-sans-code'],
    size: t.fontSize ?? fallback.size ?? 12,
  };
}

/* ------------------------------------------------------------------ theme */

/** 界面实际生效的明暗：强制主题优先，其次是宿主主题，最后看系统偏好。 */
export function effectiveTheme() {
  const s = getSettings();
  if (s.theme === 'light' || s.theme === 'dark') return s.theme;
  if (lastHostTheme === 'light' || lastHostTheme === 'dark') return lastHostTheme;
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)')?.matches;
  return prefersDark ? 'dark' : 'light';
}

/** 终端实际生效的明暗：跟随界面，或在设置里单独指定。 */
export function effectiveTerminalTheme() {
  const t = getSettings().terminal;
  return t.theme === 'light' || t.theme === 'dark' ? t.theme : effectiveTheme();
}

export function terminalPalette() {
  return TERMINAL_PALETTE[effectiveTerminalTheme()];
}

/* ------------------------------------------------------------------ apply */

function setVar(name, value) {
  const root = document.documentElement;
  if (value) root.style.setProperty(name, value);
  else root.style.removeProperty(name);
}

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'follow') {
    for (const name of Object.keys(PALETTE.dark)) root.style.removeProperty(name);
    if (lastHostTheme === 'light' || lastHostTheme === 'dark') {
      root.dataset.theme = lastHostTheme;
      root.style.colorScheme = lastHostTheme;
    }
    return;
  }
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  for (const [name, value] of Object.entries(PALETTE[theme])) root.style.setProperty(name, value);
}

/** Called from the host-context handler so "follow" can restore the host theme. */
export function noteHostTheme(theme) {
  if (theme === 'light' || theme === 'dark') lastHostTheme = theme;
}

export function applyAppearance() {
  const s = getSettings();
  const base = resolvedUiFontSize();
  const px = (v) => `${Math.round(v * 10) / 10}px`;

  setVar('--fs-md', px(base));
  setVar('--fs-sm', px(Math.max(9, base - 0.5)));
  setVar('--fs-xs', px(Math.max(9, base - 1)));
  setVar('--fs-lg', px(base + 1));
  setVar('--font', UI_FONTS[s.uiFont] || UI_FONTS[DEFAULTS.uiFont]);
  setVar('--mono', MONO_FONTS[s.codeFont] || MONO_FONTS[DEFAULTS.codeFont]);

  document.documentElement.dataset.density = s.density;
  applyTheme(s.theme);
}

/* ------------------------------------------------------------------ modal */

const els = {};
let draft = null;
let applyHandler = null;
let terminalInfoGetter = null;
let openFlag = false;

function getPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
}

function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((acc, key) => acc[key], obj);
  target[last] = value;
}

function defaultFor(path) {
  return getPath(DEFAULTS, path);
}

function hostSizeText(path) {
  if (path === 'uiFontSize') return `自动 · ${Math.round(hostBaseFontSize())}px`;
  if (path === 'codeFontSize') {
    const base = draft?.uiFontSize ?? hostBaseFontSize();
    return `跟随界面 · ${Math.round(base)}px`;
  }
  if (path === 'terminal.fontSize') {
    const info = terminalInfoGetter?.();
    return `跟随终端 · ${Math.round(info?.size || 12)}px`;
  }
  return '自动';
}

function previewFonts() {
  const text = els.previewText;
  const code = els.previewCode;
  if (!text || !code) return;
  text.style.fontFamily = UI_FONTS[draft.uiFont] || '';
  text.style.fontSize = `${draft.uiFontSize ?? hostBaseFontSize()}px`;
  code.style.fontFamily = MONO_FONTS[draft.codeFont] || '';
  code.style.fontSize = `${draft.codeFontSize ?? draft.uiFontSize ?? hostBaseFontSize()}px`;
}

function updateValueLabel(path, input, label) {
  if (!label) return;
  const value = getPath(draft, path);
  label.textContent = value == null ? hostSizeText(path) : `${value}px`;
  if (path === 'terminal.fontSize' && input) input.disabled = draft.terminal.fontMode !== 'custom';
}

function syncResetButtons() {
  for (const btn of document.querySelectorAll('[data-reset]')) {
    const path = btn.dataset.reset;
    const def = defaultFor(path);
    btn.disabled = getPath(draft, path) === def;
  }
}

function syncControls() {
  const s = draft;
  if (!els.overlay) return;

  els.uiFont.value = s.uiFont;
  els.codeFont.value = s.codeFont;

  els.uiFontSize.value = String(s.uiFontSize ?? Math.round(hostBaseFontSize()));
  els.codeFontSize.value = String(s.codeFontSize ?? Math.round(s.uiFontSize ?? hostBaseFontSize()));
  els.terminalFontSize.value = String(s.terminal.fontSize ?? Math.round(terminalInfoGetter?.()?.size || 12));
  updateValueLabel('uiFontSize', els.uiFontSize, els.uiFontSizeValue);
  updateValueLabel('codeFontSize', els.codeFontSize, els.codeFontSizeValue);
  updateValueLabel('terminal.fontSize', els.terminalFontSize, els.terminalFontSizeValue);

  for (const btn of els.densityGroup.querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.value === s.density));
  }
  for (const btn of els.themeGroup.querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.value === s.theme));
  }
  for (const btn of els.iconThemeGroup.querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.value === s.iconTheme));
  }
  els.iconContrast.value = String(s.iconContrast);
  if (els.iconContrastValue) els.iconContrastValue.textContent = `${s.iconContrast.toFixed(1)}:1`;
  for (const btn of els.terminalThemeGroup.querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.value === s.terminal.theme));
  }
  for (const btn of els.tabSizeGroup.querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.value) === s.editor.tabSize));
  }
  els.wordWrap.setAttribute('aria-pressed', String(s.editor.wordWrap));
  els.minimap.setAttribute('aria-pressed', String(s.editor.minimap));
  els.ligatures.setAttribute('aria-pressed', String(s.editor.ligatures));

  els.terminalFont.value = s.terminal.fontMode === 'custom' ? s.terminal.fontFace : 'windows-terminal';
  els.terminalFontSize.disabled = s.terminal.fontMode !== 'custom';

  previewFonts();
  syncResetButtons();
}

function cacheEls() {
  const byId = (id) => document.getElementById(id);
  els.overlay = byId('settingsOverlay');
  els.uiFont = byId('setUiFont');
  els.codeFont = byId('setCodeFont');
  els.uiFontSize = byId('setUiFontSize');
  els.uiFontSizeValue = byId('setUiFontSizeValue');
  els.codeFontSize = byId('setCodeFontSize');
  els.codeFontSizeValue = byId('setCodeFontSizeValue');
  els.terminalFont = byId('setTerminalFont');
  els.terminalFontSize = byId('setTerminalFontSize');
  els.terminalFontSizeValue = byId('setTerminalFontSizeValue');
  els.densityGroup = byId('setDensity');
  els.themeGroup = byId('setTheme');
  els.iconThemeGroup = byId('setIconTheme');
  els.iconContrast = byId('setIconContrast');
  els.iconContrastValue = byId('setIconContrastValue');
  els.terminalThemeGroup = byId('setTerminalTheme');
  els.tabSizeGroup = byId('setTabSize');
  els.wordWrap = byId('setWordWrap');
  els.minimap = byId('setMinimap');
  els.ligatures = byId('setLigatures');
  els.previewText = byId('settingsPreviewText');
  els.previewCode = byId('settingsPreviewCode');
  els.apply = byId('settingsApply');
  els.cancel = byId('settingsCancel');
  els.close = byId('settingsClose');
}

function bindControls() {
  els.uiFont.addEventListener('change', () => {
    draft.uiFont = els.uiFont.value;
    syncControls();
  });
  els.codeFont.addEventListener('change', () => {
    draft.codeFont = els.codeFont.value;
    syncControls();
  });
  els.uiFontSize.addEventListener('input', () => {
    draft.uiFontSize = clamp(els.uiFontSize.value, LIMITS.uiFontSize);
    syncControls();
  });
  els.codeFontSize.addEventListener('input', () => {
    draft.codeFontSize = clamp(els.codeFontSize.value, LIMITS.codeFontSize);
    syncControls();
  });
  els.terminalFontSize.addEventListener('input', () => {
    draft.terminal.fontSize = clamp(els.terminalFontSize.value, LIMITS.terminalFontSize);
    syncControls();
  });
  els.terminalFont.addEventListener('change', () => {
    const value = els.terminalFont.value;
    if (value === 'windows-terminal') {
      draft.terminal.fontMode = 'windows-terminal';
      draft.terminal.fontSize = null;
    } else {
      draft.terminal.fontMode = 'custom';
      draft.terminal.fontFace = value;
    }
    syncControls();
  });

  const segBind = (group, onPick) => {
    group.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-value]');
      if (!btn) return;
      onPick(btn.dataset.value);
      syncControls();
    });
  };
  segBind(els.densityGroup, (value) => {
    draft.density = value;
  });
  segBind(els.themeGroup, (value) => {
    draft.theme = value;
  });
  segBind(els.iconThemeGroup, (value) => {
    draft.iconTheme = value;
    iconPreviewHandler?.(draft.iconTheme, draft.iconContrast);
  });
  els.iconContrast.addEventListener('input', () => {
    draft.iconContrast = Math.min(5.5, Math.max(1.4, Math.round(Number(els.iconContrast.value) * 10) / 10));
    syncControls();
    iconPreviewHandler?.(draft.iconTheme, draft.iconContrast);
  });
  segBind(els.terminalThemeGroup, (value) => {
    draft.terminal.theme = value;
  });
  segBind(els.tabSizeGroup, (value) => {
    draft.editor.tabSize = Number(value) === 4 ? 4 : 2;
  });

  const switchBind = (node, path) => {
    node.addEventListener('click', () => {
      setPath(draft, path, !getPath(draft, path));
      syncControls();
    });
  };
  switchBind(els.wordWrap, 'editor.wordWrap');
  switchBind(els.minimap, 'editor.minimap');
  switchBind(els.ligatures, 'editor.ligatures');

  for (const btn of document.querySelectorAll('[data-reset]')) {
    if (!btn.querySelector('svg')) btn.innerHTML = icon('undo-2');
    btn.addEventListener('click', () => {
      const path = btn.dataset.reset;
      if (path === 'terminal.fontMode') {
        draft.terminal.fontMode = DEFAULTS.terminal.fontMode;
        draft.terminal.fontFace = DEFAULTS.terminal.fontFace;
        draft.terminal.fontSize = DEFAULTS.terminal.fontSize;
      } else {
        setPath(draft, path, defaultFor(path));
      }
      syncControls();
    });
  }

  els.apply?.addEventListener('click', async () => {
    const saved = saveSettings(draft);
    applyAppearance();
    applyHandler?.(saved);
    closeSettings(true);
    const persisted = await persistSettings(saved);
    persistReporter?.(persisted);
  });
  els.cancel?.addEventListener('click', () => closeSettings(false));
  els.close?.addEventListener('click', () => closeSettings(false));
  els.overlay?.addEventListener('click', (event) => {
    if (event.target === els.overlay) closeSettings(false);
  });
  document.addEventListener('keydown', (event) => {
    if (!openFlag) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeSettings(false);
    }
  }, true);
}

export function openSettings() {
  if (!els.overlay) return;
  draft = clone(getSettings());
  openFlag = true;
  syncControls();
  els.overlay.classList.remove('hidden');
  requestAnimationFrame(() => els.uiFont?.focus());
}

export function closeSettings(applied) {
  openFlag = false;
  els.overlay?.classList.add('hidden');
  if (!applied) {
    draft = null;
    // 未应用就关闭：把预览过的图标恢复成已保存的设置。
    const saved = getSettings();
    iconPreviewHandler?.(saved.iconTheme, saved.iconContrast);
  }
}

export function initSettingsPanel({ onApply, getTerminalInfo, onPersistResult, onPreviewIcons } = {}) {
  applyHandler = onApply || null;
  terminalInfoGetter = getTerminalInfo || null;
  persistReporter = onPersistResult || null;
  iconPreviewHandler = onPreviewIcons || null;
  cacheEls();
  if (!els.overlay) return;
  if (!els.overlay.dataset.bound) {
    els.overlay.dataset.bound = '1';
    bindControls();
  }
  els.overlay.classList.add('hidden');
}
