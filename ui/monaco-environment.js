/**
 * Monaco web workers for the bundled single-file MCP app (CSP: no external scripts).
 *
 * Each worker source is built, minified, gzipped and base64-inlined at build time
 * (__MONACO_<NAME>_WORKER_B64__). Inlining gzip keeps the document under the
 * host's 10 MiB limit while still shipping the real TypeScript language service.
 */

/** @type {Record<string, string>} */
const WORKERS = {
  // eslint-disable-next-line no-undef
  editor: typeof __MONACO_EDITOR_WORKER_B64__ !== 'undefined' ? __MONACO_EDITOR_WORKER_B64__ : '',
  // eslint-disable-next-line no-undef
  css: typeof __MONACO_CSS_WORKER_B64__ !== 'undefined' ? __MONACO_CSS_WORKER_B64__ : '',
  // eslint-disable-next-line no-undef
  html: typeof __MONACO_HTML_WORKER_B64__ !== 'undefined' ? __MONACO_HTML_WORKER_B64__ : '',
  // eslint-disable-next-line no-undef
  json: typeof __MONACO_JSON_WORKER_B64__ !== 'undefined' ? __MONACO_JSON_WORKER_B64__ : '',
  // eslint-disable-next-line no-undef
  ts: typeof __MONACO_TS_WORKER_B64__ !== 'undefined' ? __MONACO_TS_WORKER_B64__ : '',
};

/** Cache of inflight/created worker blob URLs, keyed by worker name. */
/** @type {Record<string, Promise<string>>} */
const blobUrls = {};

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function inflateToBlobUrl(base64) {
  const bytes = base64ToBytes(base64);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const source = await new Response(stream).text();
  return URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
}

function blobUrlFor(name) {
  if (!blobUrls[name]) {
    const base64 = WORKERS[name];
    if (!base64) return Promise.reject(new Error(`Monaco worker source is missing: ${name}`));
    blobUrls[name] = inflateToBlobUrl(base64);
  }
  return blobUrls[name];
}

/** Map a Monaco worker label to the inlined worker that serves it. */
function workerNameFor(label) {
  if (label === 'typescript' || label === 'javascript') return 'ts';
  if (label === 'css' || label === 'scss' || label === 'less') return 'css';
  if (label === 'html' || label === 'handlebars' || label === 'razor') return 'html';
  if (label === 'json') return 'json';
  return 'editor';
}

globalThis.MonacoEnvironment = {
  getWorker(_workerId, label) {
    return blobUrlFor(workerNameFor(label)).then((url) => new Worker(url));
  },
};
