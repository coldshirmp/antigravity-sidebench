/**
 * Interactive PTY sessions for the antigravity-sidebench terminal pane.
 * Sessions live for the lifetime of the MCP server process.
 */

import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import * as pty from '@homebridge/node-pty-prebuilt-multiarch';

/** @type {Map<string, TerminalSession>} */
const sessions = new Map();

function ptyOutputToBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (typeof data !== 'string') return Buffer.from(String(data));
  // node-pty (Windows ConPTY)：字符串按单字节通道传递
  return Buffer.from(data, 'latin1');
}

/** 仅用于侧栏 Tab 文案，不解析裸 ANSI */
function sanitizeSessionTitle(raw) {
  if (!raw) return '';
  return raw
    .replace(/\x1b\][^\x07]*\x07/g, '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .trim();
}

function looksLikeAnsiGarbage(title) {
  if (!title) return true;
  if (/^\[\??\d/.test(title)) return true;
  if (/\x1b/.test(title)) return true;
  if (title.length < 2) return true;
  return false;
}

const MAX_BUFFER_BYTES = 2_000_000;

function resolvePwsh() {
  const candidates = [
    process.env.PWSH_PATH,
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'PowerShell', '7', 'pwsh.exe'),
    path.join(process.env['ProgramFiles(x86)'] || '', 'PowerShell', '7', 'pwsh.exe'),
    'pwsh.exe',
    'pwsh',
  ].filter(Boolean);
  for (const c of candidates) {
    if (c.includes(path.sep) || c.includes('/')) {
      if (existsSync(c)) return c;
    } else {
      return c;
    }
  }
  return 'pwsh.exe';
}

class TerminalSession {
  constructor({ cwd, displayName, cols = 80, rows = 24 }) {
    this.id = randomUUID();
    this.cwd = cwd;
    this.displayName = displayName || path.basename(cwd) || 'pwsh';
    this.title = this.displayName;
    this.alive = true;
    this.exitCode = null;
    /** @type {{ seq: number, data: Buffer }[]} */
    this.chunks = [];
    this.seq = 0;
    this.bufferBytes = 0;

    const shell = resolvePwsh();
    this.proc = pty.spawn(shell, ['-NoLogo'], {
      name: 'xterm-256color',
      cwd: cwd || process.env.USERPROFILE || process.cwd(),
      cols,
      rows,
      useConpty: process.platform === 'win32',
      env: {
        ...process.env,
        TERM: 'xterm-256color',
        LANG: 'en_US.UTF-8',
        LC_ALL: 'en_US.UTF-8',
        WT_PROFILE_ID: process.env.WT_PROFILE_ID,
        POSH_SESSION_ID: process.env.POSH_SESSION_ID,
      },
    });

    this.proc.onData((data) => {
      const buf = ptyOutputToBuffer(data);
      this.seq += 1;
      this.chunks.push({ seq: this.seq, data: buf });
      this.bufferBytes += buf.length;
      this.trimBuffer();
    });

    this.proc.onExit(({ exitCode }) => {
      this.alive = false;
      this.exitCode = exitCode ?? 0;
      this.seq += 1;
      this.chunks.push({ seq: this.seq, data: Buffer.from(`\r\n[进程已退出，代码 ${this.exitCode}]\r\n`, 'utf8') });
    });
  }

  trimBuffer() {
    while (this.bufferBytes > MAX_BUFFER_BYTES && this.chunks.length > 1) {
      const drop = this.chunks.shift();
      if (drop) this.bufferBytes -= drop.data.length;
    }
  }

  maybeTitle(data) {
    const text = Buffer.isBuffer(data) ? data.toString('utf8') : String(data);
    const osc = /\x1b\]0;([^\x07]+)\x07/.exec(text);
    if (osc?.[1]) {
      const t = sanitizeSessionTitle(osc[1]);
      if (!looksLikeAnsiGarbage(t)) this.title = t;
      return;
    }
    const plain = sanitizeSessionTitle(text);
    if (plain.length >= 4 && plain.includes('@') && !looksLikeAnsiGarbage(plain)) {
      const snippet = plain.slice(0, 72);
      if (snippet.length > this.title.length || this.title === 'pwsh') this.title = snippet;
    }
  }

  writeBase64(b64) {
    if (!this.alive) return;
    this.proc.write(Buffer.from(b64, 'base64'));
  }

  resize(cols, rows) {
    if (cols > 0 && rows > 0) this.proc.resize(cols, rows);
  }

  close() {
    if (!this.alive) return;
    try {
      this.proc.kill();
    } catch {
      /* already dead */
    }
    this.alive = false;
  }

  readSince(sinceSeq) {
    const out = [];
    for (const chunk of this.chunks) {
      if (chunk.seq > sinceSeq) {
        out.push({ seq: chunk.seq, data: chunk.data.toString('base64') });
      }
    }
    const latest = this.seq;
    return {
      chunks: out,
      latest,
      alive: this.alive,
      exitCode: this.exitCode,
      title: this.displayName,
      displayName: this.displayName,
      cwd: this.cwd,
    };
  }

  snapshot() {
    return {
      id: this.id,
      title: this.displayName,
      displayName: this.displayName,
      cwd: this.cwd,
      alive: this.alive,
      exitCode: this.exitCode,
    };
  }
}

export function createTerminalSession({ cwd, displayName, cols, rows }) {
  const session = new TerminalSession({ cwd, displayName, cols, rows });
  sessions.set(session.id, session);
  return session.snapshot();
}

export function listTerminalSessions() {
  return [...sessions.values()].map((s) => s.snapshot());
}

export function getTerminalSession(id) {
  return sessions.get(id) ?? null;
}

export function terminalWrite(id, dataBase64) {
  const s = sessions.get(id);
  if (!s) throw new Error('终端会话不存在或已关闭。');
  s.writeBase64(dataBase64);
  return { ok: true };
}

export function terminalRead(id, since = 0) {
  const s = sessions.get(id);
  if (!s) throw new Error('终端会话不存在或已关闭。');
  return s.readSince(since);
}

export function terminalResize(id, cols, rows) {
  const s = sessions.get(id);
  if (!s) throw new Error('终端会话不存在或已关闭。');
  s.resize(cols, rows);
  return { ok: true };
}

export function terminalClose(id) {
  const s = sessions.get(id);
  if (!s) return { ok: true };
  s.close();
  sessions.delete(id);
  return { ok: true };
}

export function closeAllTerminalSessions() {
  for (const s of sessions.values()) s.close();
  sessions.clear();
}

process.on('exit', () => closeAllTerminalSessions());
