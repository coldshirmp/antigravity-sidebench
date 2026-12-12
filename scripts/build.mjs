import { build } from 'esbuild';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
// dist/ is entirely generated. A file left behind by an older pipeline would
// otherwise be packed into the plugin archive and inflate the download (it once
// doubled it), so the folder is rebuilt from empty every time.
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

// The app must ship as ONE self-contained HTML document: the default CSP blocks
// every external script, so the SDK and app code are bundled and inlined.
const monacoMainCssRaw = await readFile(
  path.join(root, 'node_modules', 'monaco-editor', 'min', 'vs', 'editor', 'editor.main.css'),
  'utf8',
);
// editor.main.css references codicon.ttf with a path relative to the CSS file.
// Inlined into a single HTML document those URLs 404 — gutter/folding icons show as missing glyphs.
const codiconTtf = await readFile(
  path.join(
    root,
    'node_modules',
    'monaco-editor',
    'min',
    'vs',
    'base',
    'browser',
    'ui',
    'codicons',
    'codicon',
    'codicon.ttf',
  ),
);
const codiconDataUrl = `url(data:font/ttf;base64,${codiconTtf.toString('base64')})`;
const monacoMainCss = monacoMainCssRaw.replace(
  /url\([^)]*codicon\.ttf\)/g,
  codiconDataUrl,
);
const diff2htmlCss = await readFile(
  path.join(root, 'node_modules', 'diff2html', 'bundles', 'css', 'diff2html.min.css'),
  'utf8',
);
const xtermCss = await readFile(
  path.join(root, 'node_modules', '@xterm', 'xterm', 'css', 'xterm.css'),
  'utf8',
);

// Google Sans Flex / Google Sans Code (SIL OFL 1.1) are self-hosted: the app is a
// single HTML document and CSP blocks every external asset, so the woff2 files are
// inlined as data URLs. Latin + latin-ext only — CJK falls back to system fonts.
const FONT_FACES = [
  ['Google Sans Flex', 'googlesansflex-latin.woff2', 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'],
  ['Google Sans Flex', 'googlesansflex-latin-ext.woff2', 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'],
  ['Google Sans Code', 'googlesanscode-latin.woff2', 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'],
  ['Google Sans Code', 'googlesanscode-latin-ext.woff2', 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'],
];
const fontFaceCss = (
  await Promise.all(
    FONT_FACES.map(async ([family, file, range]) => {
      const bytes = await readFile(path.join(root, 'assets', 'fonts', file));
      return `@font-face{font-family:'${family}';font-style:normal;font-weight:300 700;font-display:swap;`
        + `src:url(data:font/woff2;base64,${bytes.toString('base64')}) format('woff2');unicode-range:${range};}`;
    }),
  )
).join('\n');

const workerEntries = [
  ['editor', 'vs/editor/editor.worker.js'],
  ['css', 'vs/language/css/css.worker.js'],
  ['html', 'vs/language/html/html.worker.js'],
  ['json', 'vs/language/json/json.worker.js'],
  ['ts', 'vs/language/typescript/ts.worker.js'],
];
const workerDefines = {};
for (const [name, relative] of workerEntries) {
  const workerBundle = await build({
    absWorkingDir: root,
    entryPoints: [path.join(root, 'node_modules', 'monaco-editor', 'esm', relative)],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: ['es2022'],
    minify: true,
    legalComments: 'none',
  });
  // gzip before base64: the TypeScript worker alone is ~5.7 MB minified, which
  // would blow the 10 MiB document limit as raw base64 (~7.7 MB).
  const gzipped = gzipSync(Buffer.from(workerBundle.outputFiles[0].text), { level: 9 });
  const b64 = gzipped.toString('base64');
  workerDefines[`__MONACO_${name.toUpperCase()}_WORKER_B64__`] = JSON.stringify(b64);
}

const ui = await build({
  absWorkingDir: root,
  entryPoints: ['ui/app.js'],
  bundle: true,
  write: false,
  outfile: path.join(dist, '_app_bundle.js'),
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  minify: true,
  legalComments: 'none',
  loader: {
    '.ttf': 'dataurl',
    '.woff': 'dataurl',
    '.woff2': 'dataurl',
    '.css': 'empty',
  },
    define: workerDefines,
});

const shell = await readFile(path.join(root, 'ui', 'shell.html'), 'utf8');
const pluginMeta = JSON.parse(await readFile(path.join(root, 'plugin.json'), 'utf8'));
const marker = '<!-- APP_BUNDLE -->';
const cssMarker = '<!-- MONACO_CSS -->';
const fontMarker = '/* PLUGIN_FONT_FACE */';
const versionMarker = '<!-- PLUGIN_VERSION -->';
if (!shell.includes(marker)) throw new Error(`Missing ${marker} in ui/shell.html`);
if (!shell.includes(cssMarker)) throw new Error(`Missing ${cssMarker} in ui/shell.html`);
if (!shell.includes(fontMarker)) throw new Error(`Missing ${fontMarker} in ui/shell.html`);
if (!shell.includes(versionMarker)) throw new Error(`Missing ${versionMarker} in ui/shell.html`);

const shellWithFonts = shell.replace(fontMarker, () => fontFaceCss);
const shellWithVersion = shellWithFonts.replace(versionMarker, () => String(pluginMeta.version || '').trim());
const shellWithMonaco = shellWithVersion.replace(
  cssMarker,
  () => `<style id="monaco-css">${monacoMainCss}</style><style id="diff2html-css">${diff2htmlCss}</style><style id="xterm-css">${xtermCss}</style>`,
);

const bundle = ui.outputFiles[0].text.replaceAll('</script', '<\\/script');
// NOTE: a function replacement is required. A string replacement would expand
// `$&`, `$1`, ... that occur inside the bundle (zod's escape regex uses "$&"),
// which silently corrupts the inlined script.
const html = shellWithMonaco.replace(marker, () => `<script type="module">${bundle}</script>`);
const moduleScripts = [...html.matchAll(/<script type="module">/g)];
if (moduleScripts.length !== 1) {
  throw new Error(`Expected exactly one inlined module script, found ${moduleScripts.length}`);
}
if (!shellWithMonaco.includes(marker)) throw new Error('APP bundle marker was not replaced');
await writeFile(path.join(dist, 'app.html'), html, 'utf8');

await build({
  absWorkingDir: root,
  entryPoints: ['src/server.mjs'],
  outfile: path.join(dist, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: ['node20'],
  banner: { js: '#!/usr/bin/env node' },
  external: ['@homebridge/node-pty-prebuilt-multiarch'],
});

const htmlBytes = Buffer.byteLength(html, 'utf8');
if (htmlBytes > 10 * 1024 * 1024) throw new Error('Built app.html exceeds the 10 MiB host limit');

console.log(`Built dist/app.html (${(htmlBytes / 1024).toFixed(0)} KB) and dist/server.mjs`);
