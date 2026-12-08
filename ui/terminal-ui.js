import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { iconEl, hydrateIcons } from './icons.js';
import { terminalFontOverride as resolveTerminalFont, terminalPalette } from './settings.js';

/**
 * @typedef {object} TerminalPaneDeps
 * @property {(name: string, args?: object) => Promise<object>} callTool
 * @property {() => string} getDefaultCwd
 * @property {{ terminalList: HTMLElement, terminalSubTabs: HTMLElement, terminalStage: HTMLElement, terminalNewBtn: HTMLButtonElement, terminalNewBtnSide?: HTMLButtonElement }} els
 * @property {(text: string) => void} [onStatus]
 * @property {(text: string) => void} [onActionStart]
 * @property {() => void} [onActionEnd]
 */

/**
 * @param {TerminalPaneDeps} deps
 */
export function createTerminalManager(deps) {
  const { callTool, els, onStatus, onActionStart, onActionEnd } = deps;

  const folderPickerEl = document.getElementById('folderPicker');
  const folderPickerList = document.getElementById('folderPickerList');
  const folderPickerCancel = document.getElementById('folderPickerCancel');
  const folderPickerSearch = document.getElementById('folderPickerSearch');
  /** @type {{ path: string, label: string, basename: string }[]} */
  let folderPickerAll = [];
  const termEmptyEl = document.getElementById('termEmpty');
  let folderPickResolve = null;
  let pickerBusy = false;

  function closeFolderPicker(result) {
    folderPickerEl?.classList.add('hidden');
    const resolve = folderPickResolve;
    folderPickResolve = null;
    pickerBusy = false;
    resolve?.(result ?? null);
  }

  folderPickerCancel?.addEventListener('click', () => closeFolderPicker(null));

  folderPickerEl?.addEventListener('click', (e) => {
    if (e.target === folderPickerEl) closeFolderPicker(null);
  });

  /** @type {Map<string, { id: string, tabLabel: string, folderLabel: string, seq: number, tabEl: HTMLElement, listEl: HTMLButtonElement, host: HTMLElement, term: Terminal, fit: import('@xterm/addon-fit').FitAddon, alive: boolean, pollTimer: ReturnType<typeof setInterval> | null }>} */
  const sessions = new Map();
  let activeId = '';
  let pollBusy = false;
  let visible = false;
  let bootstrapped = false;
  /** @type {{ face: string, size: number }} */
  let termFont = { face: 'Cascadia Mono', size: 12 };

  function termFontFamily() {
    const override = resolveTerminalFont(termFont);
    if (override) return override.family;
    const f = termFont.face.replace(/"/g, '').trim();
    const stack = [
      f,
      f.includes('NFM') ? 'JetBrainsMono NFM' : '',
      'JetBrainsMono NFM',
      'JetBrainsMono NF',
      'MesloLGM NF',
      'Cascadia Code NF',
      'Cascadia Mono',
      'Consolas',
    ].filter(Boolean);
    const unique = [...new Set(stack)];
    return unique.map((name) => `"${name}"`).join(', ');
  }

  function applyTermFontCss() {
    const root = document.documentElement;
    root.style.setProperty('--term-font', termFontFamily());
  }

  /** 终端底色/前景同步到 CSS 变量，使终端容器边框内侧与 xterm 画布一致。 */
  function applyTermThemeCss() {
    const palette = terminalPalette();
    const root = document.documentElement;
    root.style.setProperty('--term-bg', palette.background);
    root.style.setProperty('--term-fg', palette.foreground);
  }

  async function ensureTerminalFont() {
    try {
      const data = await callTool('terminal_font');
      if (data?.face) {
        termFont = {
          face: String(data.face),
          size: Number(data.size) || 12,
        };
        applyTermFontCss();
      }
    } catch {
      applyTermFontCss();
    }
  }

  function terminalOptions() {
    return {
      cursorBlink: true,
      fontFamily: termFontFamily(),
      fontSize: resolveTerminalFont(termFont)?.size ?? termFont.size,
      lineHeight: 1.2,
      theme: { ...terminalPalette() },
      allowProposedApi: true,
    };
  }

  function setStatus(text) {
    onStatus?.(text);
  }

  function bytesFromBase64(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function mergeChunkBytes(chunks) {
    if (!Array.isArray(chunks) || !chunks.length) return null;
    const merged = [];
    let total = 0;
    for (const c of chunks) {
      if (!c?.data) continue;
      const bytes = bytesFromBase64(c.data);
      merged.push(bytes);
      total += bytes.length;
    }
    if (!total) return null;
    const flat = new Uint8Array(total);
    let off = 0;
    for (const bytes of merged) {
      flat.set(bytes, off);
      off += bytes.length;
    }
    return flat;
  }

  function updateTermEmpty() {
    termEmptyEl?.classList.toggle('hidden', sessions.size > 0);
  }

  function nextTabDisplayName(folderLabel) {
    let count = 0;
    for (const rec of sessions.values()) {
      if (rec.folderLabel === folderLabel) count += 1;
    }
    if (count === 0) return folderLabel;
    return `${folderLabel} (${count + 1})`;
  }

  function folderPickerQuery() {
    return (folderPickerSearch?.value || '').trim().toLowerCase();
  }

  function filterFolderPickerRows(folders, query) {
    if (!query) return folders;
    return folders.filter(
      (f) => f.label.toLowerCase().includes(query)
        || f.basename.toLowerCase().includes(query)
        || f.path.toLowerCase().includes(query),
    );
  }

  function renderFolderPickerRows(folders) {
    folderPickerList?.replaceChildren();
    const query = folderPickerQuery();
    const visible = filterFolderPickerRows(folders, query);
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.className = 'folder-empty';
      empty.textContent = folders.length
        ? '没有匹配的文件夹，请调整搜索关键词。'
        : '没有可用的项目文件夹。请先在 Antigravity 中注册项目。';
      folderPickerList?.append(empty);
      return;
    }
    for (const f of visible) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'folder-picker-row';
      btn.setAttribute('role', 'option');
      const rowHead = document.createElement('span');
      rowHead.className = 'folder-picker-row-head';
      rowHead.append(iconEl('folder', 'ic-sm'));
      const lab = document.createElement('span');
      lab.className = 'folder-picker-label';
      lab.textContent = f.label;
      rowHead.append(lab);
      const pth = document.createElement('span');
      pth.className = 'folder-picker-path';
      pth.textContent = f.path;
      btn.append(rowHead, pth);
      const choose = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!pickerBusy) return;
        closeFolderPicker({ path: f.path, label: f.label, basename: f.basename });
      };
      btn.addEventListener('pointerdown', choose);
      btn.addEventListener('click', choose);
      folderPickerList?.append(btn);
    }
  }

  async function pickFolder() {
    if (pickerBusy) return null;
    pickerBusy = true;
    return new Promise((resolve) => {
      folderPickResolve = resolve;
      folderPickerList?.replaceChildren();
      const loading = document.createElement('p');
      loading.className = 'folder-empty';
      loading.textContent = '正在加载文件夹列表…';
      folderPickerList?.append(loading);
      if (folderPickerSearch) {
        folderPickerSearch.value = '';
        folderPickerSearch.oninput = () => renderFolderPickerRows(folderPickerAll);
      }
      folderPickerEl?.classList.remove('hidden');
      hydrateIcons(folderPickerEl);
      requestAnimationFrame(() => folderPickerSearch?.focus());
      void (async () => {
        try {
          const data = await callTool('terminal_folders');
          if (!folderPickResolve) return;
          folderPickerAll = data.folders || [];
          renderFolderPickerRows(folderPickerAll);
        } catch (error) {
          if (!folderPickResolve) return;
          folderPickerList?.replaceChildren();
          const err = document.createElement('p');
          err.className = 'folder-empty';
          err.textContent = error?.message || '无法加载文件夹列表';
          folderPickerList?.append(err);
          setStatus(error?.message || '无法加载文件夹列表');
        }
      })();
    });
  }

  async function createTerminalViaPicker() {
    try {
      const choice = await pickFolder();
      if (!choice) return;
      await openNewTerminal(choice);
    } catch (error) {
      setStatus(error?.message || '无法新建终端');
    }
  }

  async function onNewTerminalClick() {
    await createTerminalViaPicker();
  }

  function refreshTabLabels() {
    for (const rec of sessions.values()) {
      const label = rec.tabLabel;
      const tabLabelEl = rec.tabEl.querySelector('.term-tab-label');
      const listLabel = rec.listEl.querySelector('.term-list-label');
      if (tabLabelEl) tabLabelEl.textContent = label;
      if (listLabel) listLabel.textContent = label;
      rec.tabEl.title = label;
      rec.listEl.title = label;
    }
  }

  function selectSession(id) {
    if (!sessions.has(id)) return;
    activeId = id;
    for (const [sid, rec] of sessions) {
      const on = sid === id;
      rec.host.classList.toggle('hidden', !on);
      rec.tabEl.classList.toggle('active', on);
      rec.tabEl.setAttribute('aria-selected', on ? 'true' : 'false');
      rec.listEl.classList.toggle('active', on);
      rec.listEl.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    const rec = sessions.get(id);
    if (rec) {
      requestAnimationFrame(() => {
        try {
          rec.fit.fit();
          syncResize(rec);
        } catch {
          /* */
        }
        rec.term.focus();
      });
    }
  }

  async function syncResize(rec) {
    if (!rec?.alive) return;
    const cols = rec.term.cols;
    const rows = rec.term.rows;
    if (cols < 2 || rows < 2) return;
    try {
      await callTool('terminal_resize', { id: rec.id, cols, rows });
    } catch {
      /* */
    }
  }

  async function pollSession(rec) {
    if (!rec || !visible) return;
    try {
      const data = await callTool('terminal_read', { id: rec.id, since: rec.seq });
      if (Array.isArray(data.chunks) && data.chunks.length) {
        const bytes = mergeChunkBytes(data.chunks);
        if (bytes?.length) rec.term.write(bytes);
        const latest = Number(data.latest);
        if (Number.isFinite(latest)) rec.seq = latest;
      }
      if (data.alive === false) {
        rec.alive = false;
        rec.tabEl.classList.add('ended');
        rec.listEl.classList.add('ended');
      }
      refreshTabLabels();
    } catch {
      /* session gone */
    }
  }

  async function pollAll() {
    if (pollBusy || !visible) return;
    pollBusy = true;
    try {
      for (const rec of sessions.values()) {
        await pollSession(rec);
      }
    } finally {
      pollBusy = false;
    }
  }

  let globalPoll = null;

  function ensurePollLoop() {
    if (globalPoll) return;
    globalPoll = setInterval(() => { void pollAll(); }, 45);
  }

  function stopPollLoop() {
    if (!globalPoll) return;
    clearInterval(globalPoll);
    globalPoll = null;
  }

  function wireTerminalInput(rec) {
    rec.term.onData((data) => {
      if (!rec.alive) return;
      const b64 = btoa(unescape(encodeURIComponent(data)));
      void callTool('terminal_write', { id: rec.id, data: b64 }).catch(() => {
        rec.term.write('\r\n[无法写入终端，会话可能已结束]\r\n');
      });
    });
    rec.term.onResize(({ cols, rows }) => {
      if (!rec.alive) return;
      void callTool('terminal_resize', { id: rec.id, cols, rows }).catch(() => {});
    });
  }

  function createHost() {
    const host = document.createElement('div');
    host.className = 'term-host hidden';
    els.terminalStage.append(host);
    return host;
  }

  function createTabButton(id, tabLabel) {
    const btn = document.createElement('div');
    btn.className = 'term-subtab';
    btn.setAttribute('role', 'tab');
    btn.tabIndex = 0;
    btn.dataset.termId = id;
    const label = document.createElement('span');
    label.className = 'term-tab-label';
    label.textContent = tabLabel;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'term-subtab-close icon-only ghost';
    close.title = '关闭';
    close.setAttribute('aria-label', '关闭终端');
    close.append(iconEl('x', 'ic-sm'));
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      void closeSession(id);
    });
    btn.append(label, close);
    btn.addEventListener('click', (e) => {
      if (e.target === close || close.contains(e.target)) return;
      selectSession(id);
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectSession(id);
      }
    });
    els.terminalSubTabs.append(btn);
    return btn;
  }

  function createListButton(id, tabLabel) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'term-list-row';
    btn.setAttribute('role', 'option');
    btn.dataset.termId = id;
    const ic = document.createElement('span');
    ic.className = 'kind';
    ic.append(iconEl('terminal', 'ic-sm'));
    const label = document.createElement('span');
    label.className = 'term-list-label';
    label.textContent = tabLabel;
    btn.append(ic, label);
    btn.addEventListener('click', () => selectSession(id));
    els.terminalList.append(btn);
    return btn;
  }

  function attachTerminalUi(id, session, initial, tabLabel, folderLabel) {
    const term = new Terminal(terminalOptions());
    const fit = new FitAddon();
    term.loadAddon(fit);
    const host = createHost();
    term.open(host);
    fit.fit();

    const tabEl = createTabButton(id, tabLabel);
    const listEl = createListButton(id, tabLabel);

    const rec = {
      id,
      tabLabel,
      folderLabel,
      seq: 0,
      tabEl,
      listEl,
      host,
      term,
      fit,
      alive: true,
      pollTimer: null,
    };
    sessions.set(id, rec);
    wireTerminalInput(rec);

    if (initial?.chunks?.length) {
      const bytes = mergeChunkBytes(initial.chunks);
      if (bytes?.length) term.write(bytes);
      if (Number.isFinite(Number(initial.latest))) rec.seq = Number(initial.latest);
    }

    refreshTabLabels();
    selectSession(id);
    ensurePollLoop();
    updateTermEmpty();
    return rec;
  }

  async function openNewTerminal(choice) {
    const folderLabel = choice.label;
    const tabLabel = nextTabDisplayName(folderLabel);
    onActionStart?.('正在启动 PowerShell…');
    setStatus('正在启动 PowerShell…');
    try {
      const created = await callTool('terminal_create', {
        cwd: choice.path,
        displayName: tabLabel,
        cols: 120,
        rows: 30,
      });
      setStatus('终端已就绪');
      return attachTerminalUi(created.session.id, created.session, created, tabLabel, folderLabel);
    } finally {
      onActionEnd?.();
    }
  }

  async function openSessionFromServer(existing) {
    const tabLabel = existing.displayName || existing.title || '终端';
    const folderLabel = tabLabel.replace(/\s\(\d+\)$/, '');
    const initial = await callTool('terminal_read', { id: existing.id, since: 0 });
    return attachTerminalUi(existing.id, existing, initial, tabLabel, folderLabel);
  }

  async function closeSession(id) {
    const rec = sessions.get(id);
    if (!rec) return;
    try {
      await callTool('terminal_close', { id });
    } catch {
      /* */
    }
    rec.term.dispose();
    rec.tabEl.remove();
    rec.listEl.remove();
    rec.host.remove();
    sessions.delete(id);
    if (activeId === id) {
      const next = sessions.keys().next().value;
      if (next) selectSession(next);
      else activeId = '';
    }
    if (!sessions.size) stopPollLoop();
    refreshTabLabels();
    updateTermEmpty();
  }

  async function bootstrapFromServer() {
    try {
      await ensureTerminalFont();
      const data = await callTool('terminal_list');
      const list = data.sessions || [];
      for (const s of list) {
        await openSessionFromServer(s);
      }
      if (!list.length) {
        await createTerminalViaPicker();
      }
      updateTermEmpty();
    } catch (error) {
      setStatus('终端加载失败');
      throw error;
    }
  }

  async function onShow() {
    visible = true;
    ensurePollLoop();
    if (!bootstrapped) {
      bootstrapped = true;
      els.terminalList.replaceChildren();
      if (!sessions.size) await bootstrapFromServer();
    }
    if (activeId) selectSession(activeId);
    else if (sessions.size) selectSession(sessions.keys().next().value);
    void pollAll();
  }

  function onHide() {
    visible = false;
  }

  function onWindowResize() {
    const rec = sessions.get(activeId);
    if (!rec) return;
    try {
      rec.fit.fit();
      void syncResize(rec);
    } catch {
      /* */
    }
  }

  function applyTheme() {
    applyTermFontCss();
    applyTermThemeCss();
    const opts = terminalOptions();
    for (const rec of sessions.values()) {
      rec.term.options.fontFamily = opts.fontFamily;
      rec.term.options.fontSize = opts.fontSize;
      rec.term.options.theme = { ...opts.theme };
    }
  }

  const onNewTerminal = (e) => {
    e?.preventDefault?.();
    void onNewTerminalClick();
  };
  els.terminalNewBtn?.addEventListener('click', onNewTerminal);
  els.terminalNewBtnSide?.addEventListener('click', onNewTerminal);
  termEmptyEl?.querySelector('[data-action="term-new"]')?.addEventListener('click', onNewTerminal);

  window.addEventListener('resize', () => onWindowResize());

  applyTermFontCss();
  applyTermThemeCss();

  return {
    onShow,
    onHide,
    applyTheme,
    getFontInfo() {
      const override = resolveTerminalFont(termFont);
      return override
        ? { face: override.family, size: override.size, source: 'custom' }
        : { face: termFont.face, size: termFont.size, source: 'windows-terminal' };
    },
    onWindowResize,
    newTerminal: () => onNewTerminalClick(),
    dispose() {
      stopPollLoop();
      for (const id of [...sessions.keys()]) void closeSession(id);
    },
  };
}
