/**
 * Markdown preview for the side panel.
 *
 * The panel runs in a sandboxed frame: there is no `file://` access and the CSP
 * blocks network requests, so the renderer works in three steps:
 *
 *   1. markdown-it renders GFM-ish Markdown (tables, strikethrough, task lists);
 *   2. DOMPurify sanitizes the result, so a README can never inject script;
 *   3. local image references are resolved through the server (`read_image`)
 *      and swapped in as data URLs; anything else becomes a readable note.
 */
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import DOMPurify from 'dompurify';

const md = new MarkdownIt({
  html: true,
  linkify: true,
  breaks: false,
});

// Read-only checkboxes: the preview is not an editor for task state.
md.use(taskLists, { enabled: false, label: false });

const EXTERNAL_SRC = /^(?:https?:)?\/\//i;
const ABSOLUTE_SRC = /^(?:data:|blob:|#)/i;
const MARKDOWN_LINK = /\.(?:md|mdx|markdown)(?:[?#].*)?$/i;
const IMAGE_CONCURRENCY = 4;

/** Strip a query/fragment and percent-encoding from an image/link target. */
function cleanTarget(value) {
  let raw = String(value || '').split('#')[0].split('?')[0].trim();
  if (!raw) return '';
  try {
    raw = decodeURI(raw);
  } catch {
    /* keep the raw value when it is not valid percent-encoding */
  }
  return raw;
}

function separatorFor(path) {
  return path.includes('\\') ? '\\' : '/';
}

/**
 * Resolve a relative reference against the document's folder. References that
 * start with `/` are treated as project-root relative, the way GitHub resolves
 * them for a repository.
 */
export function resolveRelative(baseDir, rootDir, target) {
  const raw = cleanTarget(target);
  if (!raw) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return '';
  const fromRoot = raw.startsWith('/');
  const start = fromRoot ? rootDir || baseDir : baseDir;
  if (!start) return '';
  const sep = separatorFor(start);
  const parts = start.split(/[\\/]+/).filter(Boolean);
  for (const segment of raw.split(/[\\/]+/)) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (parts.length > 1) parts.pop();
      continue;
    }
    if (/^[a-z]:$/i.test(segment)) continue;
    parts.push(segment);
  }
  return parts.join(sep);
}

/** Run `worker` over `items` with a small concurrency pool. */
async function eachLimit(items, limit, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const item = items[cursor];
      cursor += 1;
      await worker(item);
    }
  });
  await Promise.all(runners);
}

function imageNote(text) {
  const note = document.createElement('span');
  note.className = 'md-image-note';
  note.textContent = text;
  return note;
}

function applyImage(img, assetPromise) {
  return assetPromise
    .then((asset) => {
      if (!asset?.dataUrl) throw new Error('图片内容为空');
      img.src = asset.dataUrl;
      img.classList.remove('md-image-pending');
      img.loading = 'lazy';
    })
    .catch((error) => {
      img.replaceWith(imageNote(error?.message || '图片无法显示'));
    });
}

function bindImages(root, { baseDir, rootDir, resolveImage, resolveRemote }) {
  const local = [];
  const remote = [];

  for (const img of [...root.querySelectorAll('img')]) {
    const src = img.getAttribute('src') || '';
    if (!src.trim()) {
      img.replaceWith(imageNote('图片缺少地址'));
      continue;
    }
    if (ABSOLUTE_SRC.test(src)) continue;
    if (EXTERNAL_SRC.test(src)) {
      if (typeof resolveRemote !== 'function') {
        img.replaceWith(imageNote('外部图片无法在面板内显示'));
        continue;
      }
      // Drop the src right away so the sandbox never requests the remote host
      // itself (blocked by CSP) while the server fetches the bytes.
      img.removeAttribute('src');
      img.classList.add('md-image-pending');
      remote.push({ img, url: src.startsWith('//') ? `https:${src}` : src });
      continue;
    }
    if (typeof resolveImage !== 'function') continue;
    const abs = resolveRelative(baseDir, rootDir, src);
    if (!abs) {
      img.replaceWith(imageNote('图片地址无法解析'));
      continue;
    }
    // Drop the relative src right away: leaving it in place makes the sandbox
    // request a URL that cannot resolve (and logs a 404) before the data URL
    // arrives.
    img.removeAttribute('src');
    img.classList.add('md-image-pending');
    local.push({ img, abs });
  }

  return Promise.all([
    eachLimit(local, IMAGE_CONCURRENCY, ({ img, abs }) => applyImage(img, resolveImage(abs))),
    eachLimit(remote, IMAGE_CONCURRENCY, ({ img, url }) => applyImage(img, resolveRemote(url))),
  ]);
}

function bindLinks(root, onLink) {
  for (const link of root.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href') || '';
    link.removeAttribute('target');
    link.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      onLink?.(href);
    });
  }
}

/**
 * @param {string} source Markdown text.
 * @param {{
 *   baseDir?: string,
 *   rootDir?: string,
 *   resolveImage?: (abs: string) => Promise<{ dataUrl: string }>,
 *   resolveRemote?: (url: string) => Promise<{ dataUrl: string }>,
 *   onLink?: (href: string) => void,
 * }} options
 * @returns {HTMLElement} sanitized content, ready to mount
 */
export function renderMarkdown(source, options = {}) {
  const html = DOMPurify.sanitize(md.render(String(source ?? '')), {
    ADD_ATTR: ['target'],
    FORBID_TAGS: ['style', 'form', 'button'],
  });
  const root = document.createElement('div');
  root.className = 'md-body';
  root.innerHTML = html;
  bindLinks(root, options.onLink);
  // Image resolution stays async; the mount point updates as data URLs arrive.
  void bindImages(root, options);
  return root;
}

/** True when a Markdown link points at another Markdown document. */
export function isMarkdownLink(href) {
  return MARKDOWN_LINK.test(cleanTarget(href));
}
