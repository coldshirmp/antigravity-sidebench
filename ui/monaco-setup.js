/* Load editor contributions (suggest widget, core commands, etc.) — editor.api alone has NO autocomplete UI. */
import 'monaco-editor/esm/vs/editor/editor.all.js';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import { registerKeywordCompletion, bindEditorCommands } from './monaco-extras.js';
import { getEditorOptions, resolvedCodeFontSize, hostBaseFontSize } from './settings.js';

registerKeywordCompletion();

import 'monaco-editor/esm/vs/language/typescript/monaco.contribution.js';
import 'monaco-editor/esm/vs/language/css/monaco.contribution.js';
import 'monaco-editor/esm/vs/language/html/monaco.contribution.js';
import 'monaco-editor/esm/vs/language/json/monaco.contribution.js';

/* Basic syntax highlighting (Monarch) for languages without a rich language service. */
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/html/html.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/css/css.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/scss/scss.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/less/less.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/java/java.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/php/php.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/rust/rust.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/sql/sql.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/xml/xml.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/yaml/yaml.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/shell/shell.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/powershell/powershell.contribution.js';

const LANG_BY_EXT = {
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.vue': 'html',
  '.json': 'json',
  '.jsonc': 'json',
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.scss': 'scss',
  '.less': 'less',
  '.md': 'markdown',
  '.mdx': 'markdown',
  '.py': 'python',
  '.java': 'java',
  '.kt': 'java',
  '.c': 'cpp',
  '.h': 'cpp',
  '.cpp': 'cpp',
  '.hpp': 'cpp',
  '.cc': 'cpp',
  '.php': 'php',
  '.rs': 'rust',
  '.sql': 'sql',
  '.xml': 'xml',
  '.svg': 'xml',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.sh': 'shell',
  '.ps1': 'powershell',
};

function extForFile(abs) {
  const m = abs.match(/\.([^.\\/]+)$/i);
  return m ? `.${m[1].toLowerCase()}` : '';
}

// Monaco 0.52 没有 monaco.editor.getEditors()，必须自己跟踪实例，
// 否则 host 字体/主题变化无法刷新到已创建的编辑器（原字体 bug 根因）。
const trackedEditors = new Set();

// 字体/字号/行高全部跟随 Antigravity：读 host 注入的 CSS 变量（--font-mono /
// --font-text-md-size / --font-text-md-line-height）。这些变量是 var() 链，
// 直接读声明值会拿到 "var(...)" 字面量，Monaco 无法用它测量字宽，
// 所以用隐藏探针元素取「计算后」的真实值。
let fontProbe = null;

function probe() {
  if (!fontProbe) {
    fontProbe = document.createElement('div');
    fontProbe.setAttribute('aria-hidden', 'true');
    fontProbe.style.cssText =
      'position:absolute;left:-9999px;top:-9999px;visibility:hidden;' +
      'pointer-events:none;white-space:pre;margin:0;padding:0;border:0';
    (document.body || document.documentElement).appendChild(fontProbe);
  }
  return fontProbe;
}

/** 把 var(--x) 解析成计算值；解析失败时返回 fallback。 */
function resolvedCss(prop, varName, fallback) {
  const el = probe();
  el.style[prop] = `var(${varName})`;
  const value = getComputedStyle(el).getPropertyValue(prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)).trim();
  el.style[prop] = '';
  const usable = value && value !== `var(${varName})` && !value.includes('var(');
  return usable ? value : fallback;
}

function editorMonoFont() {
  const mono = resolvedCss('fontFamily', '--mono', '');
  // --mono 若没被 host 填上（只剩通用 monospace），退回界面正文字体，
  // 保证编辑器与宿主 UI 观感一致。
  if (mono && !/^(monospace|ui-monospace)$/i.test(mono)) return mono;
  const sans = document.body ? getComputedStyle(document.body).fontFamily : '';
  return sans || 'ui-monospace, Consolas, monospace';
}

function editorFontSize() {
  const n = resolvedCodeFontSize();
  if (Number.isFinite(n) && n >= 9 && n <= 32) return n;
  const body = document.body ? Number.parseFloat(getComputedStyle(document.body).fontSize) : NaN;
  return Number.isFinite(body) ? body : 12;
}

function editorLineHeight(fontSize) {
  const raw = resolvedCss('lineHeight', '--lh-md', '');
  const n = Number.parseFloat(raw);
  if (Number.isFinite(n) && n > 0) {
    if (n <= 3) return Math.round(fontSize * n);
    // Host line-height is a px value for the host font size; scale it with the
    // user's code size instead of keeping a fixed px step.
    const base = hostBaseFontSize();
    const ratio = base > 0 ? n / base : 0;
    if (ratio >= 1.2 && ratio <= 2) return Math.round(fontSize * ratio);
    return Math.round(n);
  }
  return Math.round(fontSize * 1.5);
}

function applyMonacoFont() {
  const mono = editorMonoFont();
  const fontSize = editorFontSize();
  const lineHeight = editorLineHeight(fontSize);
  const opts = getEditorOptions();
  for (const ed of trackedEditors) {
    ed.updateOptions({
      fontFamily: mono,
      fontSize,
      lineHeight,
      wordWrap: opts.wordWrap,
      minimap: opts.minimap,
      fontLigatures: opts.fontLigatures,
    });
    ed.getModel()?.updateOptions({ tabSize: opts.tabSize, insertSpaces: opts.insertSpaces });
  }
  syncFontMetrics();
}

let fontSyncToken = 0;

function monospaceFamilyName() {
  return editorMonoFont().split(',')[0].trim().replace(/^["']|["']$/g, '') || 'monospace';
}

/** 编辑器创建前先把等宽字体加载好，避免首帧用量到的回退字宽。 */
export async function preloadEditorFont() {
  const fonts = document.fonts;
  if (!fonts?.load) return;
  try {
    await fonts.load(`${editorFontSize()}px "${monospaceFamilyName()}"`);
    await fonts.ready;
  } catch {
    /* 加载失败就用回退字体，后面 syncFontMetrics 还会再试 */
  }
}

/**
 * 字体是异步解码的：Monaco 创建编辑器时量到的字宽来自回退字体，
 * 等 Google Sans Code 真正可用后列宽会变，而 Monaco 不会自己重测，
 * 于是行越长光标偏得越多（37 列就整整偏一格）。这里等字体就绪后
 * 清掉 Monaco 的字宽缓存，让它重新量。
 */
function syncFontMetrics() {
  const token = ++fontSyncToken;
  const family = monospaceFamilyName();
  const size = editorFontSize();
  const remeasure = () => {
    if (token !== fontSyncToken) return;
    try {
      monaco.editor.remeasureFonts();
    } catch {
      /* 只影响光标对齐，不能因此打断编辑器 */
    }
  };
  const fonts = document.fonts;
  if (!fonts?.load) {
    remeasure();
    return;
  }
  fonts
    .load(`${size}px "${family}"`)
    .catch(() => {})
    .then(() => fonts.ready)
    .catch(() => {})
    .then(remeasure);
}

try {
  document.fonts?.addEventListener?.('loadingdone', () => {
    try {
      monaco.editor.remeasureFonts();
    } catch {
      /* ignore */
    }
  });
} catch {
  /* older browsers */
}

/**
 * Monaco 的主题颜色只接受 #RRGGBB[AA] 形式，所以读宿主变量的「声明原值」
 * （--color-background-primary），而不是 getComputedStyle 得到的 rgb() 形式。
 */
/* ------------------------------------------------------------------ diag */

/** 补全框可见时把一次几何快照交给调用方（排查渲染异常用）。 */
let diagReporter = null;
let diagTimer = null;
let diagKey = '';

export function setDiagReporter(reporter) {
  diagReporter = typeof reporter === 'function' ? reporter : null;
  if (diagReporter && !diagTimer) {
    diagTimer = setInterval(sampleSuggestWidget, 400);
  } else if (!diagReporter && diagTimer) {
    clearInterval(diagTimer);
    diagTimer = null;
  }
}

function sampleSuggestWidget() {
  const widget = document.querySelector('.suggest-widget');
  if (!widget) return;
  const box = widget.getBoundingClientRect();
  if (box.width < 1 || box.height < 1) return;

  const r = (v) => Math.round(v * 10) / 10;
  const rectOf = (el) => {
    const x = el.getBoundingClientRect();
    return [r(x.left), r(x.top), r(x.width), r(x.height)];
  };
  const styleOf = (el, props) => {
    const s = getComputedStyle(el);
    const out = {};
    for (const p of props) out[p] = s[p];
    return out;
  };

  const rows = [...widget.querySelectorAll('.monaco-list-row')].slice(0, 4);
  const firstLabel = rows[0]?.querySelector('.label-name, .monaco-highlighted-label');
  const editorDom = document.querySelector('.monaco-editor');

  const ancestors = [];
  for (let node = widget.parentElement; node && ancestors.length < 5; node = node.parentElement) {
    const s = getComputedStyle(node);
    ancestors.push({
      cls: String(node.className).slice(0, 40),
      pos: s.position,
      overflow: `${s.overflowX}/${s.overflowY}`,
      transform: s.transform,
      contain: s.contain,
    });
  }

  const payload = {
    build: document.querySelector('.settings-version')?.textContent?.trim() || '',
    viewport: [innerWidth, innerHeight],
    dpr: window.devicePixelRatio,
    editor: editorDom
      ? { rect: rectOf(editorDom), ...styleOf(editorDom, ['fontSize', 'lineHeight', 'fontFamily']) }
      : null,
    widget: {
      rect: rectOf(widget),
      cls: widget.className,
      inline: { width: widget.style.width, height: widget.style.height, left: widget.style.left, top: widget.style.top },
      ...styleOf(widget, ['position', 'zIndex', 'transform', 'backgroundColor', 'opacity', 'visibility', 'fontSize', 'fontFamily']),
    },
    ancestors,
    rows: rows.map((row) => {
      const label = row.querySelector('.label-name, .monaco-highlighted-label');
      return {
        rect: rectOf(row),
        text: (label?.textContent || row.textContent || '').slice(0, 40),
        ...styleOf(row, ['backgroundColor', 'color', 'fontSize', 'opacity', 'display']),
        label: label
          ? { rect: rectOf(label), ...styleOf(label, ['color', 'fontSize', 'display', 'visibility', 'opacity']) }
          : null,
      };
    }),
    hitCenter: (() => {
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return hit ? `${hit.tagName}.${String(hit.className).slice(0, 40)}` : 'none';
    })(),
    hitLabel: (() => {
      if (!firstLabel) return 'no-label';
      const lr = firstLabel.getBoundingClientRect();
      const hit = document.elementFromPoint(lr.left + 2, lr.top + lr.height / 2);
      return hit ? `${hit.tagName}.${String(hit.className).slice(0, 40)}` : 'none';
    })(),
    fonts: {
      status: document.fonts?.status || '',
      mono: document.fonts?.check('12px "Google Sans Code"') ?? null,
    },
    focus: document.activeElement?.className || '',
  };

  const key = JSON.stringify({ w: payload.widget.rect, rows: payload.rows.map((row) => [row.rect, row.text]) });
  if (key === diagKey) return;
  diagKey = key;
  diagReporter(payload);
}

function hostBackground() {
  const root = getComputedStyle(document.documentElement);
  for (const name of ['--bg', '--color-background-primary']) {
    const value = root.getPropertyValue(name).trim();
    if (/^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) return value;
  }
  return '';
}

/**
 * 主题：亮/暗两套都基于 Monaco 内置主题，只把编辑区背景对齐到宿主面板背景，
 * 这样编辑器不会在面板里显出一块色差。每次调用都重新定义，宿主主题切换后立即生效。
 */
function monacoTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const name = dark ? 'live-editor-dark' : 'live-editor-light';
  const bg = hostBackground();
  const colors = {};
  if (bg) {
    colors['editor.background'] = bg;
    colors['editorGutter.background'] = bg;
  }
  // Suggest-widget colors must be set explicitly: when only editor.background is
  // supplied, Monaco's generated --vscode-editorSuggestWidget-* variables can be
  // left unset under the host theme, making completion labels invisible.
  const fg = dark ? '#d4d4d4' : '#1f2328';
  const widgetBg = dark ? '#252526' : '#ffffff';
  const widgetBorder = dark ? '#454545' : '#d0d7de';
  const accent = '#0969da';
  Object.assign(colors, {
    'editor.foreground': fg,
    'editorSuggestWidget.background': widgetBg,
    'editorSuggestWidget.foreground': fg,
    'editorSuggestWidget.border': widgetBorder,
    'editorSuggestWidget.selectedBackground': accent,
    'editorSuggestWidget.selectedForeground': '#ffffff',
    'editorSuggestWidget.highlightForeground': accent,
    'editorSuggestWidget.focusHighlightForeground': '#ffffff',
  });
  try {
    monaco.editor.defineTheme(name, {
      base: dark ? 'vs-dark' : 'vs',
      inherit: true,
      rules: [],
      colors,
    });
  } catch {
    // 主题只影响配色，绝不能因此阻断编辑器初始化。
    return dark ? 'vs-dark' : 'vs';
  }
  return name;
}

/** 由 app.js 在 host 主题/字体变化时调用。 */
export function refreshMonacoAppearance() {
  monaco.editor.setTheme(monacoTheme());
  applyMonacoFont();
}

/**
 * @param {HTMLElement} parent
 * @param {{ onChange: () => void, onSave: () => void }} handlers
 */
export function createCodeEditor(parent, handlers) {
  // Real language services (VS Code behaviour): `ex` -> `export`,
  // `console.` -> `log`. CSS/HTML/JSON/TS workers are gzip-inlined by the build.
  // Keep syntax diagnostics; semantic ones would flag every bare import
  // (there is no node_modules resolution inside this sandboxed editor).
  monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: false,
  });
  const compilerOptions = {
    target: monaco.languages.typescript.ScriptTarget.ESNext,
    allowNonTsExtensions: true,
    allowJs: true,
    checkJs: false,
    module: monaco.languages.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
    jsx: monaco.languages.typescript.JsxEmit.React,
    esModuleInterop: true,
  };
  monaco.languages.typescript.javascriptDefaults.setCompilerOptions(compilerOptions);
  monaco.languages.typescript.typescriptDefaults.setCompilerOptions(compilerOptions);
  monaco.languages.typescript.javascriptDefaults.setEagerModelSync(true);
  monaco.languages.typescript.typescriptDefaults.setEagerModelSync(true);

  monaco.languages.html.htmlDefaults.setOptions({
    validate: true,
    suggest: { html5: true, angular: false, react: false, vue: true },
  });
  monaco.languages.css.cssDefaults.setOptions({
    validate: true,
    lint: { compatibleVendorPrefixes: 'ignore', vendorPrefix: 'ignore' },
  });
  monaco.languages.json.jsonDefaults.setDiagnosticsOptions({
    validate: true,
    allowComments: true,
  });

  const editorOptions = getEditorOptions();
  const editor = monaco.editor.create(parent, {
    value: '',
    language: 'plaintext',
    theme: monacoTheme(),
    automaticLayout: true,
    fixedOverflowWidgets: true,
    minimap: editorOptions.minimap,
    scrollBeyondLastLine: false,
    wordWrap: editorOptions.wordWrap,
    tabSize: editorOptions.tabSize,
    insertSpaces: editorOptions.insertSpaces,
    fontLigatures: editorOptions.fontLigatures,
    fontSize: editorFontSize(),
    lineHeight: editorLineHeight(editorFontSize()),
    fontFamily: editorMonoFont(),
    renderWhitespace: 'selection',
    suggest: {
      showKeywords: true,
      showSnippets: true,
      showWords: true,
      preview: true,
      filterGraceful: true,
    },
    quickSuggestions: {
      other: 'on',
      comments: false,
      strings: true,
    },
    quickSuggestionsDelay: 0,
    wordBasedSuggestions: 'currentDocument',
    suggestOnTriggerCharacters: true,
    acceptSuggestionOnCommitCharacter: true,
    tabCompletion: 'on',

    scrollbar: { vertical: 'auto', horizontal: 'auto' },
  });

  trackedEditors.add(editor);
  syncFontMetrics();

  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
    handlers.onSave?.();
  });

  // Ctrl+P 快速打开文件（与 VS Code 一致）
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyP, () => {
    handlers.onQuickOpen?.();
  });

  bindEditorCommands(editor);

  editor.onDidChangeModelContent(() => {
    handlers.onChange?.();
  });

  return {
    editor,
    getValue() {
      return editor.getValue();
    },
    setValue(text, options = {}) {
      const model = editor.getModel();
      if (!model) return;
      const cur = model.getValue();
      if (cur === text) return;
      if (options.silent) {
        editor.pushUndoStop();
        editor.executeEdits('sidebench-load', [
          {
            range: model.getFullModelRange(),
            text,
          },
        ]);
        editor.pushUndoStop();
      } else {
        editor.setValue(text);
      }
    },
    setLanguageForPath(abs) {
      const model = editor.getModel();
      if (!model) return;
      const lang = LANG_BY_EXT[extForFile(abs)] || 'plaintext';
      monaco.editor.setModelLanguage(model, lang);
    },
    setReadOnly(ro) {
      editor.updateOptions({ readOnly: ro });
    },
    focus() {
      editor.focus();
    },
    scrollTop() {
      editor.setScrollTop(0);
    },
    destroy() {
      trackedEditors.delete(editor);
      editor.dispose();
    },
    refreshTheme() {
      monaco.editor.setTheme(monacoTheme());
      applyMonacoFont();
    },
  };
}
