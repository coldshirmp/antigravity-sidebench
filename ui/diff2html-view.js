/**
 * Render git unified patch with diff2html (GitHub/VS Code style).
 * Both the single-file and the all-files views use the native git patch, which
 * already contains only changed hunks plus 3 lines of context.
 */
import { html } from 'diff2html';

function isDark() {
  return document.documentElement.dataset.theme === 'dark';
}

/**
 * @param {{
 *   sideBySide?: boolean,
 *   hideUnchanged?: boolean,
 *   ignoreTrim?: boolean,
 * }} [opts]
 */
function configFor(opts = {}) {
  return {
    drawFileList: opts.drawFileList !== false,
    matching: 'lines',
    outputFormat: opts.sideBySide ? 'side-by-side' : 'line-by-line',
    colorScheme: isDark() ? 'dark' : 'light',
    renderNothingWhenEmpty: false,
  };
}

function renderInto(container, patch, opts) {
  if (!patch || !patch.trim()) {
    const empty = document.createElement('div');
    empty.className = 'd2h-empty';
    empty.textContent = '没有可显示的差异';
    container.append(empty);
    return;
  }
  try {
    container.innerHTML = html(patch, configFor(opts));
    bindFileListAnchors(container);
  } catch (error) {
    const err = document.createElement('div');
    err.className = 'd2h-empty';
    err.textContent = `渲染 Diff 失败：${error?.message || error}`;
    container.append(err);
  }
}

/**
 * diff2html 的文件列表是 <a href="#d2h-...">。MCP WebView 里让浏览器处理
 * 这类锚点会触发宿主导航/重载，看起来像白屏。这里只保留“点击定位到文件”。
 */
function bindFileListAnchors(container) {
  container.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const href = link.getAttribute('href') || '';
      const targetId = href.slice(1);
      if (!targetId) return;
      const target = document.getElementById(targetId);
      target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  });
}

/**
 * Render a full multi-file patch into `container`.
 * @param {HTMLElement} container
 * @param {string} patch  git unified diff (auto-generated headers OK)
 * @param {Parameters<typeof configFor>[0]} [opts]
 */
export function renderDiff2Html(container, patch, opts) {
  container.replaceChildren();
  renderInto(container, patch, opts);
}

/**
 * Render a single file's patch with a compact header row.
 * @param {HTMLElement} container
 * @param {{ patch?: string, rel?: string, abs?: string, added?: number, removed?: number, skipped?: string }} file
 * @param {Parameters<typeof configFor>[0]} [opts]
 */
/**
 * Render only the diff body (no custom header, no file list).
 * @param {HTMLElement} container
 * @param {{ patch?: string, skipped?: string }} file
 * @param {Parameters<typeof configFor>[0]} [opts]
 */
export function renderFileDiffBody(container, file, opts) {
  container.replaceChildren();
  if (file.skipped) {
    const note = document.createElement('div');
    note.className = 'd2h-empty';
    note.textContent = file.skipped;
    container.append(note);
    return;
  }
  renderInto(container, file.patch || '', { ...opts, drawFileList: false });
}

export function renderFileDiff2Html(container, file, opts) {
  container.replaceChildren();
  container.classList.add('diff-single-view');
  if (file.skipped) {
    const note = document.createElement('div');
    note.className = 'd2h-empty';
    note.textContent = file.skipped;
    container.append(note);
    return;
  }
  const body = document.createElement('div');
  body.className = 'd2h-body-custom';
  container.append(body);
  // 顶部 diff-chrome 已展示文件名与统计；不再渲染 diff2html 文件列表/重复标题。
  renderInto(body, file.patch || '', { ...opts, drawFileList: false });
}
