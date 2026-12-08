/**
 * Keyword completion (VS Code–style prefix) + Ctrl+/ line comments.
 */
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';

/** Monarch-aligned + common globals; no snippet templates. */
const KEYWORDS = {
  javascript: [
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
    'debugger', 'default', 'delete', 'do', 'else', 'export', 'extends', 'false',
    'finally', 'for', 'from', 'function', 'get', 'if', 'import', 'in', 'instanceof',
    'let', 'new', 'null', 'of', 'return', 'set', 'static', 'super', 'switch', 'symbol',
    'this', 'throw', 'true', 'try', 'typeof', 'undefined', 'var', 'void', 'while',
    'with', 'yield',
    'console', 'Array', 'Object', 'String', 'Number', 'Boolean', 'Math', 'JSON',
    'Promise', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Date', 'RegExp', 'Error', 'BigInt',
    'Symbol', 'Reflect', 'Proxy', 'Intl', 'globalThis', 'setTimeout', 'clearTimeout',
    'setInterval', 'clearInterval', 'fetch', 'requestAnimationFrame',
    'Array.from', 'Array.isArray', 'Object.assign', 'Object.keys', 'Object.values',
    'Object.entries', 'String.prototype', 'Number.parseInt', 'Number.parseFloat',
    'JSON.parse', 'JSON.stringify', 'Promise.all', 'Promise.race', 'Promise.resolve',
    'Promise.reject', 'then', 'catch', 'finally', 'map', 'filter', 'reduce', 'forEach',
    'some', 'every', 'find', 'findIndex', 'includes', 'slice', 'splice', 'concat',
    'join', 'split', 'replace', 'trim', 'startsWith', 'endsWith', 'toUpperCase',
    'toLowerCase', 'addEventListener', 'removeEventListener', 'querySelector',
    'querySelectorAll',
  ],
  typescript: [
    'abstract', 'any', 'as', 'async', 'await', 'boolean', 'break', 'case', 'catch',
    'class', 'const', 'constructor', 'continue', 'debugger', 'declare', 'default', 'delete',
    'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'from', 'function',
    'get', 'if', 'implements', 'import', 'in', 'instanceof', 'interface', 'keyof', 'let',
    'module', 'namespace', 'never', 'new', 'null', 'number', 'object', 'of', 'package',
    'private', 'protected', 'public', 'readonly', 'return', 'set', 'static', 'string',
    'super', 'switch', 'symbol', 'this', 'throw', 'true', 'try', 'type', 'typeof',
    'undefined', 'unique', 'unknown', 'var', 'void', 'while', 'with', 'yield',
    'console', 'Array', 'Object', 'String', 'Number', 'Boolean', 'Math', 'JSON',
    'Promise', 'Map', 'Set', 'Date', 'RegExp', 'Error', 'BigInt',
  ],
  html: [
    'template', 'script', 'style', 'div', 'span', 'p', 'a', 'img', 'ul', 'li', 'input',
    'button', 'form', 'label', 'select', 'option', 'table', 'thead', 'tbody', 'tr', 'td',
    'h1', 'h2', 'h3', 'header', 'footer', 'main', 'section', 'article', 'nav', 'link', 'meta',
    'v-if', 'v-else', 'v-else-if', 'v-show', 'v-for', 'v-bind', 'v-model', 'v-on', 'v-slot',
    'v-html', 'v-text', 'v-cloak', 'v-pre', 'v-once', 'key', 'ref', 'is', 'slot',
    ':class', ':style', '@click', '@input', '@change', '@submit',
  ],
  css: [
    'color', 'background', 'background-color', 'margin', 'padding', 'display', 'flex', 'grid',
    'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height',
    'font', 'font-size', 'font-weight', 'font-family', 'line-height', 'text-align',
    'border', 'border-radius', 'position', 'top', 'left', 'right', 'bottom', 'z-index',
    'absolute', 'relative', 'fixed', 'sticky', 'block', 'inline', 'inline-block', 'none',
    'important', 'inherit', 'initial', 'unset', 'box-sizing', 'overflow', 'opacity',
    'transform', 'transition', 'animation', 'cursor', 'gap', 'justify-content', 'align-items',
  ],
  python: [
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
    'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import',
    'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'True',
    'try', 'while', 'with', 'yield', 'print', 'len', 'range', 'str', 'int', 'float', 'list',
    'dict', 'set', 'tuple',
  ],
};

/** Common code snippets for Vue/HTML/CSS/JS. */
const SNIPPETS = {
  javascript: [
    ['log', 'console.log(${1:value})', 'console.log'],
    ['fn', 'function ${1:name}(${2:args}) {\n\t$0\n}', 'function'],
    ['af', 'async function ${1:name}(${2:args}) {\n\t$0\n}', 'async function'],
    ['ar', '() => {\n\t$0\n}', 'arrow function'],
    ['for', 'for (const ${1:item} of ${2:items}) {\n\t$0\n}', 'for of'],
    ['if', 'if (${1:condition}) {\n\t$0\n}', 'if'],
    ['try', 'try {\n\t$0\n} catch (${1:error}) {\n\tconsole.error(${1:error})\n}', 'try catch'],
    ['imp', "import { ${1:name} } from '${2:module}'", 'import'],
    ['exp', 'export default ${1:value}', 'export default'],
  ],
  typescript: [
    ['log', 'console.log(${1:value})', 'console.log'],
    ['fn', 'function ${1:name}(${2:args}): ${3:void} {\n\t$0\n}', 'function'],
    ['af', 'async function ${1:name}(${2:args}): Promise<${3:void}> {\n\t$0\n}', 'async function'],
    ['iface', 'interface ${1:Name} {\n\t$0\n}', 'interface'],
    ['type', 'type ${1:Name} = ${2:unknown}', 'type alias'],
    ['imp', "import { ${1:name} } from '${2:module}'", 'import'],
  ],
  html: [
    ['vue3', '<template>\n\t<div>$0</div>\n</template>\n\n<script setup>\n$1\n</script>\n\n<style scoped>\n$2\n</style>', 'Vue 3 SFC'],
    ['vif', 'v-if="${1:condition}"', 'v-if'],
    ['vfor', 'v-for="(${1:item}, ${2:index}) in ${3:items}" :key="${4:item.id}"', 'v-for'],
    ['vbind', ':${1:prop}="${2:value}"', 'v-bind'],
    ['von', '@${1:event}="${2:handler}"', 'v-on'],
    ['vshow', 'v-show="${1:condition}"', 'v-show'],
    ['ref', 'ref="${1:name}"', 'ref'],
  ],
  css: [
    ['flex', 'display: flex;\nalign-items: ${1:center};\njustify-content: ${2:center};', 'flex center'],
    ['grid', 'display: grid;\ngrid-template-columns: ${1:repeat(2, 1fr)};\ngap: ${2:12px};', 'grid'],
    ['tr', 'transition: ${1:all} ${2:0.2s} ${3:ease};', 'transition'],
  ],
};

const registered = new Set();

function filterKeywords(list, prefix) {
  const p = prefix.toLowerCase();
  // No prefix (e.g. right after `console.`) must NOT dump the whole word list:
  // that would outrank real member completions from the language service.
  if (p.length < 1) return [];
  const starts = list.filter((k) => k.toLowerCase().startsWith(p));
  const contains = list.filter(
    (k) => !k.toLowerCase().startsWith(p) && k.toLowerCase().includes(p),
  );
  return [...starts, ...contains].slice(0, 30);
}

export function registerKeywordCompletion() {
  const registerStatic = (langId, words) => {
    if (registered.has(langId)) return;
    registered.add(langId);
    monaco.languages.registerCompletionItemProvider(langId, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const prefix = word.word;
        const range = new monaco.Range(
          position.lineNumber,
          word.startColumn,
          position.lineNumber,
          word.endColumn,
        );
        const hits = filterKeywords(words, prefix);
        return {
          suggestions: hits.map((label) => ({
            label,
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: label,
            range,
            sortText: `0_${label}`,
          })),
        };
      },
    });
  };

  // JS/TS are served by the real TypeScript language service; adding a static
  // keyword provider there would flood member lists and hide real symbols.
  const SERVICE_LANGS = new Set(['javascript', 'typescript']);
  for (const [langId, words] of Object.entries(KEYWORDS)) {
    if (!SERVICE_LANGS.has(langId)) registerStatic(langId, words);
  }
  registerStatic('html', [...KEYWORDS.html, ...KEYWORDS.javascript, ...KEYWORDS.css]);

  const registerSnippets = (langId, snippets) => {
    const key = `snippet:${langId}`;
    if (registered.has(key)) return;
    registered.add(key);
    monaco.languages.registerCompletionItemProvider(langId, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const range = new monaco.Range(
          position.lineNumber,
          word.startColumn,
          position.lineNumber,
          word.endColumn,
        );
        const prefix = word.word.toLowerCase();
        return {
          suggestions: snippets
            .filter(([trigger]) => prefix.length > 0 && trigger.toLowerCase().startsWith(prefix))
            .map(([trigger, insertText, detail]) => ({
              label: trigger,
              kind: monaco.languages.CompletionItemKind.Snippet,
              insertText,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              detail,
              documentation: insertText,
              range,
              sortText: `1_${trigger}`,
            })),
        };
      },
    });
  };

  for (const [langId, snippets] of Object.entries(SNIPPETS)) registerSnippets(langId, snippets);
  registerSnippets('html', [
    ...(SNIPPETS.html || []),
    ...(SNIPPETS.javascript || []),
    ...(SNIPPETS.css || []),
  ]);
}

const LINE_COMMENT = {
  javascript: '//',
  typescript: '//',
  html: '<!--',
  css: '/* ',
  scss: '//',
  less: '//',
  markdown: '<!--',
  python: '#',
  shell: '#',
  java: '//',
  cpp: '//',
  php: '//',
  rust: '//',
  sql: '--',
  xml: '<!--',
  yaml: '#',
  powershell: '#',
};

function toggleLineComment(editor) {
  const model = editor.getModel();
  if (!model) return;
  const lang = model.getLanguageId();
  const selections = editor.getSelections();
  if (!selections?.length) return;

  const edits = [];
  for (const sel of selections) {
    const start = sel.startLineNumber;
    const end = sel.endLineNumber;
    let allCommented = true;
    for (let line = start; line <= end; line++) {
      const text = model.getLineContent(line);
      if (!text.trim()) continue;
      if (lang === 'html' || lang === 'markdown' || lang === 'xml') {
        if (!/^\s*<!--/.test(text)) {
          allCommented = false;
          break;
        }
      } else if (lang === 'css') {
        if (!/^\s*\/\*/.test(text)) {
          allCommented = false;
          break;
        }
      } else {
        const prefix = LINE_COMMENT[lang] || '//';
        const re = new RegExp(`^\\s*${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
        if (!re.test(text)) {
          allCommented = false;
          break;
        }
      }
    }

    for (let line = start; line <= end; line++) {
      const lineLen = model.getLineLength(line);
      const range = {
        startLineNumber: line,
        startColumn: 1,
        endLineNumber: line,
        endColumn: lineLen + 1,
      };
      let text = model.getLineContent(line);
      if (!text.trim()) continue;

      if (lang === 'html' || lang === 'markdown' || lang === 'xml') {
        if (allCommented) {
          text = text.replace(/^\s*<!--\s?/, '').replace(/\s?-->\s*$/, '');
        } else {
          const m = text.match(/^(\s*)/);
          const indent = m ? m[1] : '';
          text = `${indent}<!-- ${text.trimStart()} -->`;
        }
      } else if (lang === 'css') {
        if (allCommented) {
          text = text.replace(/^\s*\/\*\s?/, '').replace(/\s?\*\/\s*$/, '');
        } else {
          const m = text.match(/^(\s*)/);
          const indent = m ? m[1] : '';
          text = `${indent}/* ${text.trimStart()} */`;
        }
      } else {
        const prefix = LINE_COMMENT[lang] || '//';
        const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`^(\\s*)${esc}\\s?`);
        if (allCommented && re.test(text)) {
          text = text.replace(re, '$1');
        } else if (!allCommented) {
          const m = text.match(/^(\s*)/);
          text = `${m ? m[1] : ''}${prefix} ${text.trimStart()}`;
        }
      }
      edits.push({ range, text });
    }
  }

  if (edits.length) {
    editor.pushUndoStop();
    editor.executeEdits('toggle-comment', edits);
    editor.pushUndoStop();
  }
}

export function bindEditorCommands(editor) {
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Slash, () => {
    toggleLineComment(editor);
  });
}

/** Auto-open suggest while typing (debounced). */
export function bindAutoSuggest(editor) {
  let timer = 0;
  editor.onDidChangeModelContent((e) => {
    if (e.isFlush) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const model = editor.getModel();
      const pos = editor.getPosition();
      if (!model || !pos) return;
      const word = model.getWordUntilPosition(pos);
      if (word.word.length < 1) return;
      editor.trigger('keyword-suggest', 'editor.action.triggerSuggest', {});
    }, 50);
  });
}
