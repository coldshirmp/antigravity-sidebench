const SIDEBAR_MIN = 168;
const SIDEBAR_MAX = 560;
const SIDEBAR_DEFAULT = 264;

/** @typedef {'editor' | 'terminal'} SidebarWidthMode */

/** @type {Record<SidebarWidthMode, string>} */
export const sidebarWidthCssVar = {
  editor: '--editor-sidebar-w',
  terminal: '--terminal-sidebar-w',
};

/** @type {Record<SidebarWidthMode, string>} */
export const sidebarWidthStorageKey = {
  editor: 'sidebench:sidebar-w-editor',
  terminal: 'sidebench:sidebar-w-terminal',
};

/**
 * @param {number} width
 */
export function clampSidebarWidth(width) {
  const n = Number(width);
  if (!Number.isFinite(n)) return SIDEBAR_DEFAULT;
  return Math.round(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, n)));
}

/**
 * @param {SidebarWidthMode} mode
 * @param {number} width
 */
export function applySidebarWidthPx(mode, width) {
  const w = clampSidebarWidth(width);
  document.documentElement.style.setProperty(sidebarWidthCssVar[mode], `${w}px`);
  return w;
}

/**
 * @param {SidebarWidthMode} mode
 */
function readAppliedWidth(mode) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(sidebarWidthCssVar[mode]);
  const n = parseFloat(raw);
  if (Number.isFinite(n) && n > 0) return clampSidebarWidth(n);
  return SIDEBAR_DEFAULT;
}

/**
 * @param {SidebarWidthMode} mode
 */
export function loadStoredSidebarWidth(mode) {
  try {
    const raw = localStorage.getItem(sidebarWidthStorageKey[mode]);
    if (raw != null && raw !== '') return clampSidebarWidth(parseFloat(raw));
  } catch {
    /* iframe storage */
  }
  return SIDEBAR_DEFAULT;
}

/**
 * @param {SidebarWidthMode} mode
 */
export function persistSidebarWidth(mode) {
  try {
    const w = readAppliedWidth(mode);
    localStorage.setItem(sidebarWidthStorageKey[mode], String(w));
  } catch {
    /* iframe storage */
  }
}

/** 启动时恢复编辑器与终端各自的侧栏宽度 */
export function applyStoredSidebarWidths() {
  applySidebarWidthPx('editor', loadStoredSidebarWidth('editor'));
  applySidebarWidthPx('terminal', loadStoredSidebarWidth('terminal'));
}

/**
 * @param {SidebarWidthMode} mode
 * @param {() => boolean} isSidebarCollapsed
 * @param {() => void} [onAfterResize]
 */
function wireSplitter(mode, isSidebarCollapsed, onAfterResize) {
  const splitter = document.querySelector(`[data-sidebar-splitter="${mode}"]`);
  if (!splitter) return;

  let dragging = false;

  function finish() {
    if (!dragging) return;
    dragging = false;
    document.body.classList.remove('sidebar-resizing');
    splitter.removeAttribute('data-resize-active');
    onAfterResize?.();
  }

  /**
   * @param {number} clientX
   * @param {number} originX
   * @param {number} originW
   */
  function resizeTo(clientX, originX, originW) {
    applySidebarWidthPx(mode, originW + (clientX - originX));
    onAfterResize?.();
  }

  splitter.addEventListener('pointerdown', (e) => {
    if (isSidebarCollapsed()) return;
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    document.body.classList.add('sidebar-resizing');
    splitter.setAttribute('data-resize-active', 'true');
    const originX = e.clientX;
    const originW = readAppliedWidth(mode);
    splitter.setPointerCapture(e.pointerId);

    const onMove = (ev) => {
      if (!dragging) return;
      resizeTo(ev.clientX, originX, originW);
    };
    const onUp = (ev) => {
      splitter.releasePointerCapture(ev.pointerId);
      splitter.removeEventListener('pointermove', onMove);
      splitter.removeEventListener('pointerup', onUp);
      splitter.removeEventListener('pointercancel', onUp);
      finish();
    };
    splitter.addEventListener('pointermove', onMove);
    splitter.addEventListener('pointerup', onUp);
    splitter.addEventListener('pointercancel', onUp);
  });

  splitter.addEventListener('keydown', (e) => {
    if (isSidebarCollapsed()) return;
    const step = e.shiftKey ? 32 : 12;
    const cur = readAppliedWidth(mode);
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      applySidebarWidthPx(mode, cur - step);
      onAfterResize?.();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      applySidebarWidthPx(mode, cur + step);
      onAfterResize?.();
    } else if (e.key === 'Home') {
      e.preventDefault();
      applySidebarWidthPx(mode, SIDEBAR_MIN);
      onAfterResize?.();
    } else if (e.key === 'End') {
      e.preventDefault();
      applySidebarWidthPx(mode, SIDEBAR_MAX);
      onAfterResize?.();
    }
  });

  splitter.addEventListener('dblclick', () => {
    if (isSidebarCollapsed()) return;
    applySidebarWidthPx(mode, SIDEBAR_DEFAULT);
    onAfterResize?.();
  });
}

/**
 * @param {() => boolean} isEditorSidebarCollapsed
 * @param {{ editor?: () => void, terminal?: () => void }} [callbacks]
 */
export function initSidebarResize(isEditorSidebarCollapsed, callbacks) {
  wireSplitter('editor', isEditorSidebarCollapsed, () => {
    persistSidebarWidth('editor');
    callbacks?.editor?.();
  });
  wireSplitter('terminal', () => false, () => {
    persistSidebarWidth('terminal');
    callbacks?.terminal?.();
  });
}
