import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import {
  syntaxHighlighting,
  defaultHighlightStyle,
  bracketMatching,
  foldGutter,
  indentOnInput,
} from '@codemirror/language';
import { autocompletion, completionKeymap } from '@codemirror/autocomplete';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { java } from '@codemirror/lang-java';
import { cpp } from '@codemirror/lang-cpp';
import { php } from '@codemirror/lang-php';
import { rust } from '@codemirror/lang-rust';
import { sql } from '@codemirror/lang-sql';
import { xml } from '@codemirror/lang-xml';
import { HighlightStyle } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';

const SNIPPETS = [
  { label: 'import', type: 'keyword', detail: 'ES module', apply: 'import {  } from \'\';\n' },
  { label: 'export', type: 'keyword', detail: 'export', apply: 'export ' },
  { label: 'const', type: 'keyword', apply: 'const  = ' },
  { label: 'function', type: 'keyword', apply: 'function () {\n  \n}' },
  { label: 'async function', type: 'keyword', apply: 'async function () {\n  \n}' },
  { label: 'class', type: 'keyword', apply: 'class  {\n  constructor() {\n    \n  }\n}' },
  { label: 'console.log', type: 'function', apply: 'console.log();' },
  { label: 'if', type: 'keyword', apply: 'if () {\n  \n}' },
  { label: 'for', type: 'keyword', apply: 'for (let i = 0; i < length; i++) {\n  \n}' },
  { label: 'foreach', type: 'keyword', detail: 'for…of', apply: 'for (const item of items) {\n  \n}' },
  { label: 'try', type: 'keyword', apply: 'try {\n  \n} catch (error) {\n  \n}' },
  { label: 'return', type: 'keyword', apply: 'return ' },
  { label: 'interface', type: 'keyword', apply: 'interface  {\n  \n}' },
  { label: 'type', type: 'keyword', apply: 'type  = ' },
];

const JS_KEYWORDS = [
  'break', 'case', 'catch', 'continue', 'debugger', 'default', 'delete', 'do',
  'else', 'finally', 'for', 'function', 'if', 'in', 'instanceof', 'new', 'return',
  'switch', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
  'let', 'const', 'await', 'async', 'class', 'extends', 'import', 'export',
  'from', 'as', 'interface', 'type', 'enum', 'implements', 'public', 'private',
  'protected', 'readonly', 'declare', 'namespace', 'module',
].map((label) => ({ label, type: 'keyword' }));

function snippetSource(context) {
  const word = context.matchBefore(/[\w$]{1,40}/);
  if (!word && !context.explicit) return null;
  const from = word ? word.from : context.pos;
  const filter = (list) =>
    list.filter((o) => !word || o.label.startsWith(word.text));
  return { from, options: [...filter(SNIPPETS), ...filter(JS_KEYWORDS)] };
}

const highlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: 'var(--cm-keyword)' },
  { tag: [t.name, t.deleted, t.character, t.macroName], color: 'var(--cm-name)' },
  { tag: [t.propertyName], color: 'var(--cm-property)' },
  { tag: [t.function(t.variableName), t.labelName], color: 'var(--cm-func)' },
  { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: 'var(--cm-constant)' },
  { tag: [t.definition(t.name), t.separator], color: 'var(--cm-def)' },
  { tag: [t.typeName, t.className, t.number, t.changed, t.annotation, t.modifier, t.self, t.namespace], color: 'var(--cm-type)' },
  { tag: [t.operator, t.operatorKeyword, t.url, t.escape, t.regexp, t.link, t.special(t.string)], color: 'var(--cm-operator)' },
  { tag: [t.meta, t.comment], color: 'var(--cm-comment)', fontStyle: 'italic' },
  { tag: t.strong, fontWeight: 'bold' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: [t.atom, t.bool, t.special(t.variableName)], color: 'var(--cm-atom)' },
  { tag: [t.processingInstruction, t.string, t.inserted], color: 'var(--cm-string)' },
  { tag: t.invalid, color: 'var(--cm-invalid)' },
]);

function baseTheme() {
  return EditorView.theme({
    '&': {
      height: '100%',
      width: '100%',
      fontSize: 'var(--fs-md)',
      backgroundColor: 'transparent',
    },
    '&.cm-editor': { outline: 'none' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily: 'var(--mono)',
      lineHeight: 'var(--lh-md)',
    },
    '.cm-content': {
      padding: '12px 0',
      caretColor: 'var(--fg)',
      color: 'var(--fg)',
    },
    '.cm-line': { padding: '0 14px 0 4px' },
    '.cm-gutters': {
      backgroundColor: 'transparent',
      border: 'none',
      color: 'var(--fg-mute)',
      minWidth: '42px',
    },
    '.cm-gutterElement': { padding: '0 8px 0 10px' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent' },
    '.cm-activeLine': {
      backgroundColor: 'color-mix(in srgb, var(--bg-hover) 55%, transparent)',
    },
    '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--fg)' },
    '&.cm-focused .cm-selectionBackground, ::selection': {},
    '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
      backgroundColor: 'color-mix(in srgb, var(--ring) 22%, transparent) !important',
    },
    '.cm-tooltip-autocomplete': {
      border: '1px solid var(--line)',
      backgroundColor: 'var(--bg)',
      color: 'var(--fg)',
      fontFamily: 'var(--font)',
      fontSize: 'var(--fs-sm)',
    },
    '.cm-completionLabel': { fontFamily: 'var(--mono)' },
    '.cm-completionDetail': { color: 'var(--fg-mute)', fontStyle: 'normal' },
  }, { dark: typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' });
}

function extForFile(abs) {
  const m = abs.match(/\.([^.\\/]+)$/i);
  return m ? `.${m[1].toLowerCase()}` : '';
}

function languageExtensions(ext) {
  try {
    switch (ext) {
    case '.js':
    case '.jsx':
    case '.mjs':
    case '.cjs':
      return [javascript({ jsx: ext === '.jsx', typescript: false })];
    case '.ts':
    case '.tsx':
      return [javascript({ typescript: true, jsx: ext === '.tsx' })];
    case '.vue':
      // html + js modes are more stable than full SFC parsing in iframe.
      return [html(), javascript({ jsx: true, typescript: true })];
    case '.json':
    case '.jsonc':
    case '.json5':
      return [json()];
    case '.html':
    case '.htm':
      return [html()];
    case '.css':
    case '.scss':
    case '.less':
      return [css()];
    case '.md':
    case '.mdx':
      return [markdown()];
    case '.py':
    case '.pyi':
      return [python()];
    case '.java':
    case '.kt':
      return [java()];
    case '.c':
    case '.h':
    case '.cpp':
    case '.hpp':
    case '.cc':
      return [cpp()];
    case '.php':
      return [php()];
    case '.rs':
      return [rust()];
    case '.sql':
      return [sql()];
    case '.xml':
    case '.svg':
      return [xml()];
    case '.yaml':
    case '.yml':
      return [javascript()]; // loose structure highlight via JS parser fallback
    case '.sh':
    case '.ps1':
    case '.graphql':
    case '.gql':
      return [javascript()];
    default:
      return [];
    }
  } catch {
    return [];
  }
}

/**
 * @param {HTMLElement} parent
 * @param {{ onChange: () => void, onSave: () => void }} handlers
 */
export function createCodeEditor(parent, handlers) {
  const languageCompartment = new Compartment();
  const readOnlyCompartment = new Compartment();
  const themeCompartment = new Compartment();

  const themeExt = () => baseTheme();

  const saveMod = keymap.of([{
    key: 'Mod-s',
    preventDefault: true,
    run: () => {
      handlers.onSave?.();
      return true;
    },
  }]);

  const startState = EditorState.create({
    doc: '',
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightActiveLine(),
      drawSelection(),
      bracketMatching(),
      foldGutter(),
      indentOnInput(),
      history(),
      syntaxHighlighting(highlightStyle, { fallback: true }),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      autocompletion({ override: [snippetSource], activateOnTyping: true }),
      themeCompartment.of(themeExt()),
      saveMod,
      keymap.of([...defaultKeymap, ...historyKeymap, ...completionKeymap, indentWithTab]),
      languageCompartment.of([]),
      readOnlyCompartment.of(EditorState.readOnly.of(false)),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) handlers.onChange?.();
      }),
    ],
  });

  const view = new EditorView({ state: startState, parent });

  return {
    view,
    languageCompartment,
    readOnlyCompartment,
    getValue() {
      return view.state.doc.toString();
    },
    setValue(text) {
      const cur = view.state.doc.toString();
      if (cur === text) return;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
      });
    },
    setLanguageForPath(abs) {
      try {
        const lang = languageExtensions(extForFile(abs));
        view.dispatch({ effects: languageCompartment.reconfigure(lang) });
      } catch {
        view.dispatch({ effects: languageCompartment.reconfigure([]) });
      }
    },
    setReadOnly(ro) {
      view.dispatch({ effects: readOnlyCompartment.reconfigure(EditorState.readOnly.of(ro)) });
    },
    focus() {
      view.focus();
    },
    scrollTop() {
      view.scrollDOM.scrollTop = 0;
    },
    destroy() {
      view.destroy();
    },
    refreshTheme() {
      view.dispatch({ effects: themeCompartment.reconfigure(themeExt()) });
    },
  };
}
