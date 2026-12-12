/**
 * antigravity-sidebench MCP server — file tree, editor, terminal and Git for Antigravity projects.
 *
 * Design: no "current workspace" concept. The editor shows ALL folders from
 * every Antigravity project, grouped by project name. Files are addressed by
 * their absolute OS path; the sandbox check verifies that the path falls under
 * one of the known project folders.
 */

import { readFile, writeFile, mkdir, readdir, stat, realpath, rename, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  assertRepoAllowed,
  gitCommit,
  gitPull,
  gitPush,
  gitRevertWorktree,
  gitRevertWorktreeMany,
  gitStage,
  gitStatusSnapshot,
  gitTopLevel,
  gitUnstage,
  gitFileDiffSides,
  gitDiffNumstat,
  gitUnifiedPatch,
  gitAllDiffSides,
  gitLog,
  gitShowCommit,
  gitListBranches,
  gitCheckout,
} from './git.mjs';
import {
  createTerminalSession,
  listTerminalSessions,
  terminalWrite,
  terminalRead,
  terminalResize,
  terminalClose,
} from './terminal.mjs';
import { readPwshTerminalFont } from './terminal-font.mjs';
import { buildUniqueTerminalFolders, normalizeTerminalFolderKey } from './terminal-folders.mjs';

const HTML_PATH = fileURLToPath(new URL('../dist/app.html', import.meta.url));
const UI_URI = 'ui://antigravity-sidebench/app.html';
const MAX_TEXT_BYTES = 8_000_000;
const MAX_TEXT_LABEL = `${MAX_TEXT_BYTES / 1_000_000} MB`;
// The tree shows everything — `node_modules`, `.git`, `dist`, virtualenvs and
// friends included. Folders are read on demand, one level at a time, so the
// only remaining guards are generous and reported as `truncated`.
const MAX_TREE_DEPTH = 32;
const MAX_TREE_ENTRIES = 60_000;
const MAX_DIR_ENTRIES = 5_000;
// Ctrl+P 索引跳过的依赖/构建目录：这些目录几乎不会有人用快速打开去找源码，
// 却往往占掉索引的绝大多数条目（一个 node_modules 就上万）。只影响索引，
// 左侧文件树依旧完整展示；需要搜依赖时可设 SIDEBENCH_INDEX_ALL=1 关掉跳过。
const INDEX_SKIP_DIRS = new Set([
  // 依赖
  'node_modules', 'bower_components', 'jspm_packages', 'vendor', 'pods', 'site-packages',
  // 构建产物
  'dist', 'out', 'build', 'obj', 'target', 'coverage',
  '.next', '.nuxt', '.output', '.svelte-kit', '.angular', '.nx', '.turbo', '.parcel-cache',
  '.vercel', '.netlify', '.expo', '.dart_tool', '.gradle', '.terraform', 'deriveddata',
  // 缓存与虚拟环境
  '.git', '.hg', '.svn', '.cache', '.yarn', '.pnpm-store', '.nyc_output',
  '__pycache__', '.pytest_cache', '.mypy_cache', '.ruff_cache', '.tox',
  '.venv', 'venv', 'virtualenv',
]);
const INDEX_INCLUDE_ALL = /^(?:1|true|yes|on)$/i.test(process.env.SIDEBENCH_INDEX_ALL?.trim() || '');
// 一页只回一小段：宿主的 JSON-RPC 单行有上限，整份索引直接返回会撑爆一帧并断开连接。
// 按字节切页，客户端拿 next 游标循环取完为止。
const INDEX_PAGE_BYTES = 128 * 1024;
const INDEX_PAGE_ENTRIES = 4_000;
// 翻页期间目录遍历结果缓存，避免每一页都重新扫盘；过期后下次 Ctrl+P 重新建立。
const INDEX_CACHE_TTL_MS = 60_000;
const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.mdx', '.markdown',
  '.json', '.jsonc', '.json5', '.yaml', '.yml', '.toml', '.ini',
  '.env', '.example',
  '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.vue', '.svelte',
  '.html', '.css', '.scss', '.less', '.svg', '.xml',
  '.py', '.pyi', '.go', '.rs', '.java', '.kt',
  '.c', '.h', '.cpp', '.hpp', '.cs', '.php', '.rb',
  '.sh', '.ps1', '.bat', '.sql', '.graphql', '.gql', '.proto',
  '.lock',
]);

// Binary image formats the panel can preview (SVG stays text-editable and is
// handled by the editor, so it is not part of this set).
const IMAGE_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico', '.avif',
]);
const MAX_IMAGE_BYTES = 10_000_000;
const MAX_IMAGE_LABEL = `${MAX_IMAGE_BYTES / 1_000_000} MB`;
// Used by `read_image`, which also serves SVG so README previews can inline
// relative images instead of only raster formats.
const IMAGE_MIME = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.gif', 'image/gif'],
  ['.webp', 'image/webp'],
  ['.bmp', 'image/bmp'],
  ['.ico', 'image/x-icon'],
  ['.avif', 'image/avif'],
  ['.svg', 'image/svg+xml'],
]);

// Remote images referenced by a README are fetched by the server (the panel
// iframe cannot reach the network). Only public http(s) hosts are allowed and
// the body is capped, so a document cannot turn the panel into an SSRF proxy.
const MAX_REMOTE_IMAGE_BYTES = 5_000_000;
const MAX_REMOTE_IMAGE_LABEL = '5 MB';
const REMOTE_IMAGE_TIMEOUT_MS = 8_000;
const REMOTE_IMAGE_MAX_REDIRECTS = 3;
const REMOTE_IMAGE_CACHE_LIMIT = 200;
/** url → { url, mime, bytes, base64 } */
const remoteImageCache = new Map();

/* ------------------------------------------------------------------ settings */

const SETTINGS_MAX_BYTES = 64 * 1024;

/** 面板设置目录：SIDEBENCH_DATA_DIR 优先，否则用各平台的用户数据目录。 */
function userDataDir() {
  const override = process.env.SIDEBENCH_DATA_DIR?.trim();
  if (override) return override;
  const home = process.env.USERPROFILE || process.env.HOME || '';
  if (process.platform === 'win32') {
    const base = process.env.APPDATA || (home ? path.join(home, 'AppData', 'Roaming') : '');
    return base ? path.join(base, 'antigravity-sidebench') : '';
  }
  if (process.platform === 'darwin') {
    return home ? path.join(home, 'Library', 'Application Support', 'antigravity-sidebench') : '';
  }
  const base = process.env.XDG_CONFIG_HOME || (home ? path.join(home, '.config') : '');
  return base ? path.join(base, 'antigravity-sidebench') : '';
}

function settingsFilePath() {
  const dir = userDataDir();
  return dir ? path.join(dir, 'settings.json') : '';
}

/** 读取已保存的面板设置；文件不存在时返回 null。 */
async function readStoredSettings() {
  const file = settingsFilePath();
  if (!file) return null;
  let raw;
  try {
    raw = await readFile(file, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
  if (Buffer.byteLength(raw) > SETTINGS_MAX_BYTES) throw new Error('设置文件过大');
  const parsed = JSON.parse(raw);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
}

/** 原子写入（临时文件 + rename），避免半写状态。 */
async function writeStoredSettings(settings) {
  const file = settingsFilePath();
  if (!file) throw new Error('无法确定设置存储目录');
  const body = `${JSON.stringify(settings, null, 2)}\n`;
  if (Buffer.byteLength(body) > SETTINGS_MAX_BYTES) throw new Error('设置数据过大');
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, body, 'utf8');
  await rename(tmp, file);
  return file;
}

/* ------------------------------------------------------------------ diagnostics */

const DIAG_MAX_BYTES = 256 * 1024;

/** 追加一条面板诊断记录；超过上限时只保留最近 40 条。 */
async function appendClientDiag(payload) {
  const dir = userDataDir();
  if (!dir) throw new Error('无法确定日志目录');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, 'diag.jsonl');
  let existing = '';
  try {
    existing = await readFile(file, 'utf8');
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  let next = `${existing}${JSON.stringify({ at: new Date().toISOString(), ...payload })}\n`;
  if (Buffer.byteLength(next) > DIAG_MAX_BYTES) {
    next = `${next.trim().split('\n').slice(-40).join('\n')}\n`;
  }
  await writeFile(file, next, 'utf8');
  return file;
}

/* ------------------------------------------------------------------ projects */

function projectsDir() {
  const home = process.env.USERPROFILE || process.env.HOME;
  return home ? path.join(home, '.gemini', 'config', 'projects') : '';
}

/**
 * Returns every Antigravity project with its folder list.
 * Projects are sorted by name; each project lists all its registered folders.
 */
async function loadProjects() {
  const dir = projectsDir();
  if (!dir) return [];

  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const projects = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const filePath = path.join(dir, entry.name);
    try {
      const raw = JSON.parse(await readFile(filePath, 'utf8'));
      const folders = [];

      for (const resource of raw?.projectResources?.resources ?? []) {
        const uri = resource?.folderUri ?? resource?.gitFolder?.folderUri;
        if (!uri?.startsWith('file:')) continue;
        try {
          const folder = await realpath(fileURLToPath(uri));
          if ((await stat(folder)).isDirectory()) {
            folders.push(folder);
          }
        } catch { /* moved or deleted */ }
      }

      if (!folders.length) continue;

      projects.push({
        id: raw?.id ?? entry.name.replace(/\.json$/, ''),
        name: raw?.name || path.basename(folders[0]),
        folders,
      });
    } catch { /* malformed file */ }
  }

  projects.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  return projects;
}

/* ----------------------------------------------------------------- file tree */

/**
 * One directory level: sub-folders and every file (binary or not). The panel
 * asks for a folder only when it is expanded, so a large `node_modules` costs
 * nothing until someone opens it.
 */
async function listChildren(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return { items: [], truncated: false };
  }
  entries.sort((a, b) =>
    a.isDirectory() === b.isDirectory()
      ? a.name.localeCompare(b.name)
      : a.isDirectory() ? -1 : 1,
  );

  const items = [];
  let truncated = false;
  for (const entry of entries) {
    if (items.length >= MAX_DIR_ENTRIES) {
      truncated = true;
      break;
    }
    // Symlinks stay out of the tree: following them could loop, or point at
    // files outside the project folder the sandbox allows.
    if (entry.isSymbolicLink()) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      items.push({ abs: full, type: 'directory' });
      continue;
    }
    if (!entry.isFile()) continue;
    // Every file is listed, binaries and oversized files included, so the tree
    // never looks like it lost something. `readable` only tells the panel
    // whether the editor can open it.
    const kind = fileKind(entry.name);
    let size;
    let readable = false;
    if (kind) {
      try {
        const info = await stat(full);
        size = info.size;
        const limit = kind === 'image' ? MAX_IMAGE_BYTES : MAX_TEXT_BYTES;
        readable = info.size <= limit;
      } catch { /* unreadable, still list it */ }
    }
    items.push({
      abs: full,
      type: 'file',
      ...(size === undefined ? {} : { size }),
      readable,
      ...(kind ? { kind } : {}),
    });
  }

  return { items, truncated };
}

/** Run `worker` over `list` with a small concurrency pool. */
async function mapLimit(list, limit, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (cursor < list.length) {
      const index = cursor;
      cursor += 1;
      await worker(list[index], index);
    }
  });
  await Promise.all(runners);
}

/**
 * Every openable file under `root`, used to build the Ctrl+P index on demand.
 * 依赖/构建/缓存目录整棵跳过（见 INDEX_SKIP_DIRS）；SIDEBENCH_INDEX_ALL=1 时全量遍历。
 */
async function listFilesRecursive(root) {
  const paths = [];
  let truncated = false;

  async function visit(dir, depth) {
    if (depth > MAX_TREE_DEPTH) {
      truncated = true;
      return;
    }
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (paths.length >= MAX_TREE_ENTRIES) {
        truncated = true;
        return;
      }
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        // 依赖/构建/缓存目录整棵跳过：它们占条目绝大多数，却不是要编辑的源码。
        if (!INDEX_INCLUDE_ALL && INDEX_SKIP_DIRS.has(entry.name.toLowerCase())) continue;
        await visit(full, depth + 1);
        continue;
      }
      if (entry.isFile() && fileKind(entry.name)) paths.push(full);
    }
  }

  await visit(root, 0);

  // Sizes are only needed to drop oversized files, so stat them in parallel
  // instead of paying one round trip per file.
  const files = [];
  await mapLimit(paths, 64, async (full) => {
    try {
      const info = await stat(full);
      const kind = fileKind(full);
      const limit = kind === 'image' ? MAX_IMAGE_BYTES : MAX_TEXT_BYTES;
      // 只回路径与类型：体积只用于这里过滤，客户端不需要，少一份就少一截帧。
      if (info.size <= limit) files.push({ abs: full, kind });
    } catch { /* skip */ }
  });
  files.sort((a, b) => a.abs.localeCompare(b.abs));
  return { files, truncated };
}

/** `text` (editor), `image` (preview) or empty for files the panel cannot open. */
function fileKind(name) {
  const ext = path.extname(String(name).toLowerCase());
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (TEXT_EXTENSIONS.has(ext) || ext === '') return 'text';
  return '';
}

/* ------------------------------------------------------ remote images (SSRF) */

function isPrivateAddress(address) {
  const family = isIP(address);
  if (family === 4) {
    return /^(?:0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address);
  }
  if (family === 6) {
    const lower = String(address).toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (/^f[cd][0-9a-f]{2}:/.test(lower)) return true;
    if (/^fe[89ab][0-9a-f]:/.test(lower)) return true;
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
  }
  return false;
}

/** Reject loopback/LAN hosts so a README cannot probe the local network. */
async function assertPublicHost(hostname) {
  const host = String(hostname || '').replace(/^\[|\]$/g, '');
  if (!host) throw new Error('图片地址无效。');
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error('该图片地址位于本地网络，已跳过加载。');
    return;
  }
  let addresses;
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new Error('无法解析图片地址。');
  }
  if (!addresses.length) throw new Error('无法解析图片地址。');
  for (const entry of addresses) {
    if (isPrivateAddress(entry.address)) throw new Error('该图片地址位于本地网络，已跳过加载。');
  }
}

/** Read a response body, aborting as soon as it exceeds `limit`. */
async function readCappedBody(response, limit) {
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) throw new Error(`外部图片超过 ${MAX_REMOTE_IMAGE_LABEL}。`);
      chunks.push(Buffer.from(value));
    }
  } finally {
    try {
      await reader.cancel();
    } catch { /* already closed */ }
  }
  return Buffer.concat(chunks);
}

async function fetchRemoteImage(rawUrl) {
  const key = String(rawUrl || '');
  const cached = remoteImageCache.get(key);
  if (cached) return cached;

  let start;
  try {
    start = new URL(key);
  } catch {
    throw new Error('图片地址无效。');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REMOTE_IMAGE_TIMEOUT_MS);
  try {
    let current = start;
    for (let hop = 0; hop <= REMOTE_IMAGE_MAX_REDIRECTS; hop += 1) {
      if (current.protocol !== 'http:' && current.protocol !== 'https:') {
        throw new Error('只支持 http(s) 图片地址。');
      }
      await assertPublicHost(current.hostname);
      const response = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: { accept: 'image/*', 'user-agent': 'antigravity-sidebench/0.0.6' },
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) throw new Error('图片地址重定向无效。');
        current = new URL(location, current);
        continue;
      }
      if (!response.ok) throw new Error(`图片获取失败（HTTP ${response.status}）。`);
      const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!mime.startsWith('image/')) throw new Error('该地址不是图片。');
      const declared = Number(response.headers.get('content-length') || 0);
      if (declared > MAX_REMOTE_IMAGE_BYTES) throw new Error(`外部图片超过 ${MAX_REMOTE_IMAGE_LABEL}。`);
      const bytes = await readCappedBody(response, MAX_REMOTE_IMAGE_BYTES);
      const asset = {
        url: current.href,
        mime,
        bytes: bytes.length,
        base64: bytes.toString('base64'),
      };
      if (remoteImageCache.size >= REMOTE_IMAGE_CACHE_LIMIT) remoteImageCache.clear();
      remoteImageCache.set(key, asset);
      return asset;
    }
    throw new Error('图片地址重定向过多。');
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('图片加载超时。');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------- path / sandbox util */

function hash(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

/**
 * Verify that `absPath` is within one of the project folders.
 * Returns the resolved path if safe, throws otherwise.
 */
async function safeAbsPath(absPath, allowedRoots, { mustExist = false } = {}) {
  if (!path.isAbsolute(absPath)) {
    throw new Error('请提供绝对路径。');
  }

  let realTarget;
  try {
    realTarget = await realpath(absPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (mustExist) throw new Error('文件不存在，可能已被移动或删除。');
    // Not yet existing: check the nearest existing ancestor.
    let ancestor = path.dirname(absPath);
    while (true) {
      try {
        const realAncestor = await realpath(ancestor);
        if (!allowedRoots.some((r) => realAncestor === r || realAncestor.startsWith(`${r}${path.sep}`))) {
          throw new Error('路径超出了所有项目文件夹的范围。');
        }
        return absPath; // safe, just not yet created
      } catch (ancestorError) {
        if (ancestorError.code !== 'ENOENT') throw ancestorError;
        const parent = path.dirname(ancestor);
        if (parent === ancestor) throw new Error('无法找到有效的父目录。');
        ancestor = parent;
      }
    }
  }

  if (!allowedRoots.some((r) => realTarget === r || realTarget.startsWith(`${r}${path.sep}`))) {
    throw new Error('路径超出了所有项目文件夹的范围。');
  }
  return realTarget;
}

/* ----------------------------------------------------------------- file ops */

async function readDocument(absPath, allowedRoots) {
  const safe = await safeAbsPath(absPath, allowedRoots, { mustExist: true });
  const info = await stat(safe);
  if (!info.isFile()) throw new Error('请选择一个文件，而不是目录。');
  if (info.size > MAX_TEXT_BYTES) throw new Error(`文件超过 ${MAX_TEXT_LABEL} 的编辑器上限。`);
  const bytes = await readFile(safe);
  if (bytes.includes(0)) throw new Error('该文件看起来是二进制文件，无法作为文本编辑。');
  let content;
  try {
    content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('文件不是有效的 UTF-8 文本。');
  }
  return { abs: safe, content, version: hash(bytes), bytes: info.size };
}

/* ------------------------------------------------------------------- git */

async function gitInfoForFolder(folder, allowedRoots, cache) {
  const top = await gitTopLevel(folder);
  if (!top) return null;
  try {
    const repoRoot = await assertRepoAllowed(top, allowedRoots);
    if (cache.has(repoRoot)) return cache.get(repoRoot);
    const snap = await gitStatusSnapshot(repoRoot);
    const info = { repoRoot, branch: snap.branch, changes: snap.changes, dirtyCount: snap.dirtyCount };
    cache.set(repoRoot, info);
    return info;
  } catch {
    return null;
  }
}

async function resolveRepoFromArg(repoRoot, folder, allowedRoots) {
  let root = repoRoot;
  if (!root && folder) root = await gitTopLevel(folder);
  if (!root) throw new Error('未找到 Git 仓库。');
  return assertRepoAllowed(root, allowedRoots);
}

const agentAndModel = { ui: { visibility: ['app', 'model'] } };

const server = new McpServer({ name: 'antigravity-sidebench', version: '0.0.1' });

server.registerResource('editor-app', UI_URI, {}, async (uri) => ({
  contents: [{ uri: uri.href, mimeType: 'text/html;profile=mcp-app', text: await readFile(HTML_PATH, 'utf8') }],
}));

const paneMeta = {
  ui: { resourceUri: UI_URI },
  'com.google.antigravity/ui': {
    entrypoints: [
      { type: 'aux_pane', title: 'antigravity-sidebench' },
      { type: 'global', title: 'antigravity-sidebench' },
    ],
  },
};

const appOnly = { ui: { visibility: ['app'] } };

/** Open the editor and load all projects. */
server.registerTool('open_editor', {
  title: '打开 antigravity-sidebench',
  description: '在 Antigravity 右侧边栏打开 antigravity-sidebench：项目文件、Git 与终端。',
  inputSchema: {},
  _meta: paneMeta,
}, async () => {
  const projects = await loadProjects();
  return {
    content: [{ type: 'text', text: `antigravity-sidebench 已打开，共 ${projects.length} 个项目。` }],
    structuredContent: {
      projects: projects.map(({ id, name, folders }) => ({ id, name, folders })),
    },
  };
});

/**
 * Load every project with the root level of each folder.
 * Deeper levels are fetched by `list_dir` when the panel expands them.
 */
server.registerTool('load_all', {
  title: '加载所有项目文件',
  description: '读取 Antigravity 中所有项目、文件夹及其根级内容；子目录按需展开。',
  inputSchema: {},
  _meta: appOnly,
}, async () => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const gitCache = new Map();
    const groups = await Promise.all(
      projects.map(async (project) => {
        const folderTrees = await Promise.all(
          project.folders.map(async (folder) => {
            const { items, truncated } = await listChildren(folder);
            const git = await gitInfoForFolder(folder, allowedRoots, gitCache);
            return {
              folder,
              items,
              ...(truncated ? { truncated: true } : {}),
              ...(git ? { git } : {}),
            };
          }),
        );
        return { id: project.id, name: project.name, folders: folderTrees };
      }),
    );
    return {
      content: [{ type: 'text', text: '项目文件已加载。' }],
      structuredContent: { groups },
    };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: 'text', text: error?.message || String(error) }],
    };
  }
});

/** One directory level, fetched when the panel expands that folder. */
server.registerTool('list_dir', {
  title: '读取目录',
  description: '读取文件夹下的直接子文件夹、可编辑文本文件与可预览图片，用于按需展开文件树。',
  inputSchema: { abs: z.string().min(1).max(2000) },
  _meta: appOnly,
}, async ({ abs }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const safe = await safeAbsPath(abs, allowedRoots, { mustExist: true });
    const info = await stat(safe);
    if (!info.isDirectory()) throw new Error('该路径不是文件夹。');
    const { items, truncated } = await listChildren(safe);
    return {
      content: [{ type: 'text', text: `已读取 ${items.length} 项。` }],
      structuredContent: {
        abs: safe,
        items,
        ...(truncated ? { truncated: true } : {}),
      },
    };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: 'text', text: error?.message || String(error) }],
    };
  }
});

/** folder → 已遍历的可编辑文件；翻页与二次打开都复用这份缓存。 */
const indexFolderCache = new Map();

async function indexedFolder(folder) {
  const cached = indexFolderCache.get(folder);
  if (cached && Date.now() - cached.at < INDEX_CACHE_TTL_MS) return cached;
  const { files, truncated } = await listFilesRecursive(folder);
  const entry = { at: Date.now(), files, truncated };
  indexFolderCache.set(folder, entry);
  return entry;
}

/** 解析 `<文件夹序号>:<文件序号>` 进度；无效时报错。 */
function parseIndexCursor(cursor, folderCount) {
  if (!cursor) return { folderIndex: 0, fileIndex: 0 };
  const match = /^(\d{1,9}):(\d{1,9})$/.exec(String(cursor).trim());
  if (!match) throw new Error('无效的索引位置。');
  const folderIndex = Number(match[1]);
  const fileIndex = Number(match[2]);
  if (folderIndex > folderCount) throw new Error('无效的索引位置。');
  return { folderIndex, fileIndex };
}

/**
 * Every editable file of every project folder, fetched for Ctrl+P on demand.
 * The index can be tens of megabytes on a machine with a few `node_modules`,
 * far beyond what one JSON-RPC frame may carry, so it is returned in pages:
 * pass the `next` cursor back to continue where the last page stopped.
 */
server.registerTool('index_files', {
  title: '建立文件索引',
  description: '分页递归列出所有项目文件夹中的可编辑文本文件与可预览图片（跳过依赖与构建目录），供快速打开使用；按返回的 next 继续取下一页。',
  inputSchema: {
    cursor: z.string().max(64).optional(),
  },
  _meta: appOnly,
}, async ({ cursor } = {}) => {
  try {
    const projects = await loadProjects();
    // 同一文件夹可能被多个项目登记，只遍历一次，客户端再按项目归类。
    const folders = [...new Set(projects.flatMap((project) => project.folders))];
    let { folderIndex, fileIndex } = parseIndexCursor(cursor, folders.length);

    const page = [];
    let bytes = 0;
    let total = 0;
    // 每页按 JSON 体积切分；单个文件再长也至少占一格，保证游标一定前进。
    while (folderIndex < folders.length && bytes < INDEX_PAGE_BYTES) {
      const folder = folders[folderIndex];
      const entry = await indexedFolder(folder);
      const slice = [];
      while (fileIndex < entry.files.length) {
        const file = entry.files[fileIndex];
        const cost = file.abs.length + 32;
        if (slice.length && bytes + cost > INDEX_PAGE_BYTES) break;
        if (slice.length >= INDEX_PAGE_ENTRIES) break;
        slice.push(file);
        bytes += cost;
        fileIndex += 1;
      }
      if (slice.length) {
        page.push({ folder, files: slice, ...(entry.truncated ? { truncated: true } : {}) });
        total += slice.length;
      }
      if (fileIndex < entry.files.length) break;
      folderIndex += 1;
      fileIndex = 0;
    }

    const next = folderIndex < folders.length ? `${folderIndex}:${fileIndex}` : null;
    return {
      content: [{
        type: 'text',
        text: next ? `已索引 ${total} 个文件，继续取下一页。` : `已索引 ${total} 个文件。`,
      }],
      structuredContent: { folders: page, next, done: !next },
    };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: 'text', text: error?.message || String(error) }],
    };
  }
});

server.registerTool('read_file', {
  title: '读取文件',
  description: '读取绝对路径所指的 UTF-8 文本文件，并返回版本哈希。',
  inputSchema: { abs: z.string().min(1).max(2000) },
  _meta: appOnly,
}, async ({ abs }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const doc = await readDocument(abs, allowedRoots);
    return {
      content: [{ type: 'text', text: `已打开 ${doc.abs}` }],
      structuredContent: doc,
    };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: 'text', text: error?.message || String(error) }],
    };
  }
});

// Reads an image (or an SVG referenced by a README) as base64 for in-panel preview.
server.registerTool('read_image', {
  title: '读取图片',
  description: '读取项目文件夹内的图片，返回 base64 数据供面板预览。',
  inputSchema: { abs: z.string().min(1).max(2000) },
  _meta: appOnly,
}, async ({ abs }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const safe = await safeAbsPath(abs, allowedRoots, { mustExist: true });
    const info = await stat(safe);
    if (!info.isFile()) throw new Error('请选择一张图片，而不是文件夹。');
    const mime = IMAGE_MIME.get(path.extname(safe).toLowerCase());
    if (!mime) throw new Error('该文件不是可预览的图片格式。');
    if (info.size > MAX_IMAGE_BYTES) {
      throw new Error(`图片超过 ${MAX_IMAGE_LABEL}，暂不支持预览。`);
    }
    const bytes = await readFile(safe);
    return {
      content: [{ type: 'text', text: `已打开 ${safe}` }],
      structuredContent: {
        abs: safe,
        mime,
        bytes: info.size,
        base64: bytes.toString('base64'),
      },
    };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: 'text', text: error?.message || String(error) }],
    };
  }
});

// Downloads a README image through the server: the sandboxed panel has no
// network access, so the host process fetches public images instead.
server.registerTool('read_remote_image', {
  title: '读取外部图片',
  description: '下载 README 引用的 http(s) 图片，返回 base64 数据供面板预览。',
  inputSchema: { url: z.string().min(1).max(2000) },
  _meta: appOnly,
}, async ({ url }) => {
  try {
    const asset = await fetchRemoteImage(url);
    return {
      content: [{ type: 'text', text: `已读取 ${asset.url}` }],
      structuredContent: asset,
    };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: 'text', text: error?.message || String(error) }],
    };
  }
});

server.registerTool('save_file', {
  title: '保存文件',
  description: '保存文本文件；仅当文件版本未被外部修改时才写入。',
  inputSchema: {
    abs: z.string().min(1).max(2000),
    content: z.string().max(MAX_TEXT_BYTES),
    expectedVersion: z.string().length(64),
  },
  _meta: appOnly,
}, async ({ abs, content, expectedVersion }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const safe = await safeAbsPath(abs, allowedRoots, { mustExist: true });
    const before = await readFile(safe);
    if (hash(before) !== expectedVersion) {
      throw new Error('文件在编辑期间已被外部修改。请重新加载后再保存。');
    }
    const data = new TextEncoder().encode(content);
    if (data.byteLength > MAX_TEXT_BYTES) throw new Error(`文件超过 ${MAX_TEXT_LABEL} 的编辑器上限。`);
    await writeFile(safe, data);
    const doc = await readDocument(safe, allowedRoots);
    return {
      content: [{ type: 'text', text: `已保存 ${safe}` }],
      structuredContent: doc,
    };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: 'text', text: error?.message || String(error) }],
    };
  }
});

server.registerTool('create_file', {
  title: '新建文件',
  description: '在项目文件夹内创建新的 UTF-8 文本文件，不覆盖已有文件。',
  inputSchema: {
    abs: z.string().min(1).max(2000),
    content: z.string().max(MAX_TEXT_BYTES).optional(),
  },
  _meta: appOnly,
}, async ({ abs, content = '' }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const target = await safeAbsPath(abs, allowedRoots);
    await mkdir(path.dirname(target), { recursive: true });
    // safeAbsPath with the final path again after mkdir to handle new symlinks.
    await writeFile(target, new TextEncoder().encode(content), { flag: 'wx' });
    const doc = await readDocument(target, allowedRoots);
    return {
      content: [{ type: 'text', text: `已创建 ${target}` }],
      structuredContent: doc,
    };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: 'text', text: error?.message || String(error) }],
    };
  }
});

/** Shared helper for app-only file-tree mutations. */
function fileMutation(handler) {
  return async (args) => {
    try {
      return await handler(args);
    } catch (error) {
      return {
        isError: true,
        content: [{ type: 'text', text: error?.message || String(error) }],
      };
    }
  };
}

async function allowedRootsNow() {
  const projects = await loadProjects();
  return projects.flatMap((p) => p.folders);
}

async function assertDistinctPaths(from, to) {
  const a = path.resolve(from).toLowerCase();
  const b = path.resolve(to).toLowerCase();
  if (a === b || b.startsWith(`${a}${path.sep.toLowerCase()}`)) {
    throw new Error('目标位置不能位于源目录内部。');
  }
}

server.registerTool('create_dir', {
  title: '新建文件夹',
  description: '在项目文件夹内新建目录，不覆盖已有目录。',
  inputSchema: { abs: z.string().min(1).max(2000) },
  _meta: appOnly,
}, fileMutation(async ({ abs }) => {
  const target = await safeAbsPath(abs, await allowedRootsNow());
  await mkdir(target, { recursive: false });
  return {
    content: [{ type: 'text', text: `已创建 ${target}` }],
    structuredContent: { abs: target },
  };
}));

server.registerTool('rename_path', {
  title: '重命名',
  description: '重命名项目内的文件或文件夹。',
  inputSchema: {
    abs: z.string().min(1).max(2000),
    nextAbs: z.string().min(1).max(2000),
  },
  _meta: appOnly,
}, fileMutation(async ({ abs, nextAbs }) => {
  const roots = await allowedRootsNow();
  const from = await safeAbsPath(abs, roots, { mustExist: true });
  const to = await safeAbsPath(nextAbs, roots);
  if (path.dirname(from) !== path.dirname(to)) throw new Error('重命名只能修改名称，不能移动位置。');
  if (from === to) throw new Error('名称没有变化。');
  await assertDistinctPaths(from, to);
  await rename(from, to);
  return {
    content: [{ type: 'text', text: `已重命名为 ${to}` }],
    structuredContent: { abs: to },
  };
}));

server.registerTool('move_path', {
  title: '移动文件',
  description: '将项目内的文件或文件夹移动到另一个目录。',
  inputSchema: {
    abs: z.string().min(1).max(2000),
    targetDir: z.string().min(1).max(2000),
  },
  _meta: appOnly,
}, fileMutation(async ({ abs, targetDir }) => {
  const roots = await allowedRootsNow();
  const from = await safeAbsPath(abs, roots, { mustExist: true });
  const dir = await safeAbsPath(targetDir, roots, { mustExist: true });
  if (!(await stat(dir)).isDirectory()) throw new Error('目标不是文件夹。');
  const to = path.join(dir, path.basename(from));
  await assertDistinctPaths(from, to);
  if (from === to) return {
    content: [{ type: 'text', text: '文件已在该目录中。' }],
    structuredContent: { abs: from, moved: false },
  };
  await rename(from, to);
  return {
    content: [{ type: 'text', text: `已移动到 ${to}` }],
    structuredContent: { abs: to, moved: true },
  };
}));

server.registerTool('delete_path', {
  title: '删除文件',
  description: '删除项目内的文件或文件夹；文件夹会递归删除。',
  inputSchema: { abs: z.string().min(1).max(2000) },
  _meta: appOnly,
}, fileMutation(async ({ abs }) => {
  const target = await safeAbsPath(abs, await allowedRootsNow(), { mustExist: true });
  await rm(target, { recursive: true, force: false });
  return {
    content: [{ type: 'text', text: `已删除 ${target}` }],
    structuredContent: { abs: target },
  };
}));

server.registerTool('reveal_path', {
  title: '在资源管理器中显示',
  description: '在系统文件管理器中显示项目内的文件或文件夹。',
  inputSchema: { abs: z.string().min(1).max(2000) },
  _meta: appOnly,
}, fileMutation(async ({ abs }) => {
  const target = await safeAbsPath(abs, await allowedRootsNow(), { mustExist: true });
  const { spawn } = await import('node:child_process');
  if (process.platform === 'win32') {
    spawn('explorer.exe', [`/select,${target}`], { detached: true, stdio: 'ignore' }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', ['-R', target], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [path.dirname(target)], { detached: true, stdio: 'ignore' }).unref();
  }
  return {
    content: [{ type: 'text', text: `已在文件管理器中显示 ${target}` }],
    structuredContent: { abs: target },
  };
}));

/* Git tools (UI + Agent): status, stage, diff, log, branches, etc. */

const repoRootSchema = z.string().min(1).max(2000).optional();
const folderSchema = z.string().min(1).max(2000).optional();

server.registerTool('git_status', {
  title: 'Git 状态',
  description: '获取指定项目文件夹或 Git 仓库根的 branch 与改动文件列表（porcelain）。',
  inputSchema: {
    repoRoot: repoRootSchema,
    folder: folderSchema,
  },
  _meta: agentAndModel,
}, async ({ repoRoot, folder }) => {
  try {
    if (!repoRoot && !folder) throw new Error('请提供 repoRoot 或 folder。');
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await resolveRepoFromArg(repoRoot, folder, allowedRoots);
    const snap = await gitStatusSnapshot(root);
    return {
      content: [{ type: 'text', text: `${root} @ ${snap.branch} · ${snap.dirtyCount} 个改动` }],
      structuredContent: { repoRoot: root, ...snap },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_stage', {
  title: 'Git 暂存',
  description: '暂存指定文件的改动（git add）。paths 为绝对路径数组。',
  inputSchema: {
    repoRoot: z.string().min(1).max(2000),
    paths: z.array(z.string().min(1).max(2000)).min(1).max(500),
  },
  _meta: agentAndModel,
}, async ({ repoRoot, paths }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    for (const p of paths) await safeAbsPath(p, allowedRoots, { mustExist: false });
    await gitStage(root, paths);
    const snap = await gitStatusSnapshot(root);
    return {
      content: [{ type: 'text', text: `已暂存 ${paths.length} 个路径。` }],
      structuredContent: { repoRoot: root, ...snap },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_unstage', {
  title: 'Git 取消暂存',
  description: '从暂存区移除文件（git restore --staged）。',
  inputSchema: {
    repoRoot: z.string().min(1).max(2000),
    paths: z.array(z.string().min(1).max(2000)).min(1).max(500),
  },
  _meta: agentAndModel,
}, async ({ repoRoot, paths }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    for (const p of paths) await safeAbsPath(p, allowedRoots, { mustExist: false });
    await gitUnstage(root, paths);
    const snap = await gitStatusSnapshot(root);
    return {
      content: [{ type: 'text', text: `已取消暂存 ${paths.length} 个路径。` }],
      structuredContent: { repoRoot: root, ...snap },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_commit', {
  title: 'Git 提交',
  description: '在已暂存改动上创建本地提交（git commit -m）。',
  inputSchema: {
    repoRoot: z.string().min(1).max(2000),
    message: z.string().min(1).max(5000),
  },
  _meta: agentAndModel,
}, async ({ repoRoot, message }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    await gitCommit(root, message);
    const snap = await gitStatusSnapshot(root);
    return {
      content: [{ type: 'text', text: `已提交：${message.trim().slice(0, 80)}` }],
      structuredContent: { repoRoot: root, ...snap },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_pull', {
  title: 'Git 拉取',
  description: '从远程拉取当前分支（git pull --no-rebase，不使用 force）。',
  inputSchema: { repoRoot: z.string().min(1).max(2000) },
  _meta: agentAndModel,
}, async ({ repoRoot }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    await gitPull(root);
    const snap = await gitStatusSnapshot(root);
    return {
      content: [{ type: 'text', text: `拉取完成：${root}` }],
      structuredContent: { repoRoot: root, ...snap },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_push', {
  title: 'Git 推送',
  description: '推送到远程（git push，不使用 force）。',
  inputSchema: { repoRoot: z.string().min(1).max(2000) },
  _meta: agentAndModel,
}, async ({ repoRoot }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    await gitPush(root);
    const snap = await gitStatusSnapshot(root);
    return {
      content: [{ type: 'text', text: `推送完成：${root}` }],
      structuredContent: { repoRoot: root, ...snap },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_revert', {
  title: 'Git 丢弃工作区改动',
  description: '丢弃文件的工作区改动，恢复为 HEAD（未跟踪文件会被删除）。传 paths 可一次丢弃多个文件（危险，需 UI 确认）。',
  inputSchema: {
    abs: z.string().min(1).max(2000).optional(),
    repoRoot: z.string().min(1).max(2000).optional(),
    paths: z.array(z.string().min(1).max(2000)).min(1).max(500).optional(),
  },
  _meta: agentAndModel,
}, async ({ abs, repoRoot, paths }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);

    if (paths?.length) {
      if (!repoRoot) throw new Error('缺少仓库路径。');
      const root = await assertRepoAllowed(repoRoot, allowedRoots);
      const before = await gitStatusSnapshot(root);
      const untrackedKeys = new Set(
        (before.changes ?? [])
          .filter((c) => c.kind === 'untracked')
          .map((c) => path.normalize(c.abs).toLowerCase()),
      );
      const entries = [];
      for (const target of paths) {
        // 删除过的文件不存在于磁盘，因此不能要求 mustExist。
        const safe = await safeAbsPath(target, allowedRoots);
        if (path.relative(root, safe).startsWith('..')) {
          throw new Error('文件不在该 Git 仓库内。');
        }
        entries.push({ abs: safe, untracked: untrackedKeys.has(path.normalize(safe).toLowerCase()) });
      }
      const result = await gitRevertWorktreeMany(root, entries);
      const snap = await gitStatusSnapshot(root);
      const done = result.restored + result.deleted;
      const parts = [`已丢弃 ${done} 个文件的改动`];
      if (result.deleted) parts.push(`删除 ${result.deleted} 个未跟踪文件`);
      if (result.failed.length) parts.push(`${result.failed.length} 个文件未能丢弃`);
      return {
        content: [{ type: 'text', text: parts.join('，') }],
        structuredContent: {
          repoRoot: root,
          restored: result.restored,
          deleted: result.deleted,
          failed: result.failed,
          ...snap,
        },
      };
    }

    if (!abs) throw new Error('缺少文件路径。');
    const safe = await safeAbsPath(abs, allowedRoots, { mustExist: true });
    // git rev-parse 的 cwd 必须是目录；传文件路径会导致 spawn 失败误报“不在仓库”。
    const root = await gitTopLevel(path.dirname(safe));
    if (!root) throw new Error('文件不在 Git 仓库内。');
    const repo = await assertRepoAllowed(root, allowedRoots);
    await gitRevertWorktree(repo, safe);
    const snap = await gitStatusSnapshot(repo);
    return {
      content: [{ type: 'text', text: `已撤销工作区改动：${safe}` }],
      structuredContent: { repoRoot: repo, abs: safe, ...snap },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_diff', {
  title: 'Git 文件 Diff',
  description: '返回用于并排预览的 original/modified 文本（工作区、暂存区或某次提交）。',
  inputSchema: {
    repoRoot: z.string().min(1).max(2000),
    abs: z.string().min(1).max(2000),
    mode: z.enum(['worktree', 'staged', 'commit']).optional(),
    commit: z.string().min(1).max(80).optional(),
  },
  _meta: agentAndModel,
}, async ({ repoRoot, abs, mode = 'worktree', commit }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    await safeAbsPath(abs, allowedRoots, { mustExist: false });
    const sides = await gitFileDiffSides(root, abs, {
      mode,
      commit: mode === 'commit' ? commit : undefined,
    });
    const stat = mode === 'commit'
      ? null
      : await gitDiffNumstat(root, sides.rel, mode === 'staged' ? 'staged' : 'worktree');
    let patch = '';
    if (mode === 'commit' && commit) {
      const { stdout } = await import('./git.mjs').then((m) => m.runGit(root,
        ['show', '--format=', '--no-color', '-U3', commit, '--', sides.rel], { allowFail: true }));
      patch = stdout ?? '';
    } else {
      patch = await gitUnifiedPatch(root, { rel: sides.rel, mode: mode === 'staged' ? 'staged' : 'worktree' });
    }
    return {
      content: [{ type: 'text', text: `Diff ${sides.rel}` }],
      structuredContent: {
        repoRoot: root, abs, mode, ...sides, patch,
        added: stat?.added ?? 0,
        removed: stat?.removed ?? 0,
      },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_diff_all', {
  title: 'Git 全量 Diff',
  description: '返回仓库所有改动文件的 original/modified 文本（工作区或暂存区），用于多文件 Diff 页面。',
  inputSchema: {
    repoRoot: z.string().min(1).max(2000),
    mode: z.enum(['worktree', 'staged']).optional(),
  },
  _meta: agentAndModel,
}, async ({ repoRoot, mode = 'worktree' }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    const data = await gitAllDiffSides(root, { mode });
    return {
      content: [{ type: 'text', text: `${data.files.length} files · ${data.mode}` }],
      structuredContent: data,
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_log', {
  title: 'Git 提交历史',
  description: '列出最近提交（hash、作者、时间、说明）。',
  inputSchema: {
    repoRoot: z.string().min(1).max(2000),
    limit: z.number().int().min(1).max(200).optional(),
  },
  _meta: agentAndModel,
}, async ({ repoRoot, limit = 50 }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    const commits = await gitLog(root, limit);
    return {
      content: [{ type: 'text', text: `${commits.length} commits` }],
      structuredContent: { repoRoot: root, commits },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_show', {
  title: 'Git 查看提交',
  description: '单次提交的元数据、变更文件列表与完整 patch。',
  inputSchema: {
    repoRoot: z.string().min(1).max(2000),
    commit: z.string().min(1).max(80),
  },
  _meta: agentAndModel,
}, async ({ repoRoot, commit }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    const info = await gitShowCommit(root, commit);
    return {
      content: [{ type: 'text', text: info.subject || commit }],
      structuredContent: { repoRoot: root, ...info },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_branches', {
  title: 'Git 分支列表',
  description: '列出本地分支与当前分支。',
  inputSchema: { repoRoot: z.string().min(1).max(2000) },
  _meta: agentAndModel,
}, async ({ repoRoot }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    const data = await gitListBranches(root);
    return {
      content: [{ type: 'text', text: `当前分支 ${data.current}` }],
      structuredContent: { repoRoot: root, ...data },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('git_checkout', {
  title: 'Git 切换分支',
  description: 'checkout 到指定本地分支（危险操作需用户知情）。',
  inputSchema: {
    repoRoot: z.string().min(1).max(2000),
    branch: z.string().min(1).max(200),
  },
  _meta: agentAndModel,
}, async ({ repoRoot, branch }) => {
  try {
    const projects = await loadProjects();
    const allowedRoots = projects.flatMap((p) => p.folders);
    const root = await assertRepoAllowed(repoRoot, allowedRoots);
    await gitCheckout(root, branch);
    const snap = await gitStatusSnapshot(root);
    const branches = await gitListBranches(root);
    return {
      content: [{ type: 'text', text: `已切换到 ${branch}` }],
      structuredContent: { repoRoot: root, ...snap, ...branches },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

/* Terminal (UI only — same as local pwsh, not exposed to Agent) */

server.registerTool('terminal_font', {
  title: '终端字体',
  description: '读取本机 Windows Terminal / 控制台配置，供侧栏 xterm 与 pwsh 对齐。',
  inputSchema: {},
  _meta: appOnly,
}, async () => {
  const font = await readPwshTerminalFont();
  return {
    content: [{ type: 'text', text: `${font.face} ${font.size}px` }],
    structuredContent: font,
  };
});

server.registerTool('terminal_folders', {
  title: '终端可选文件夹',
  description: '列出所有 Antigravity 项目注册文件夹（路径去重），含侧栏展示用 label。',
  inputSchema: {},
  _meta: appOnly,
}, async () => {
  const projects = await loadProjects();
  const folders = buildUniqueTerminalFolders(projects);
  return {
    content: [{ type: 'text', text: `${folders.length} 个文件夹` }],
    structuredContent: { folders },
  };
});

server.registerTool('terminal_list', {
  title: '终端会话列表',
  description: '列出当前 MCP 进程内的交互式终端会话。',
  inputSchema: {},
  _meta: appOnly,
}, async () => {
  const sessions = listTerminalSessions();
  return {
    content: [{ type: 'text', text: `${sessions.length} 个终端` }],
    structuredContent: { sessions },
  };
});

server.registerTool('terminal_create', {
  title: '新建终端',
  description: '在指定项目文件夹内启动本机 pwsh；须由用户选择 cwd。',
  inputSchema: {
    cwd: z.string().min(1).max(2000),
    displayName: z.string().min(1).max(200).optional(),
    cols: z.number().int().min(20).max(400).optional(),
    rows: z.number().int().min(5).max(200).optional(),
  },
  _meta: appOnly,
}, async ({ cwd, displayName, cols = 120, rows = 30 }) => {
  try {
    const projects = await loadProjects();
    const start = await realpath(cwd.trim());
    const startKey = normalizeTerminalFolderKey(start);
    const folders = buildUniqueTerminalFolders(projects);
    /** @type {typeof folders[number] | undefined} */
    let match;
    for (const f of folders) {
      const registryKey = normalizeTerminalFolderKey(f.path);
      if (registryKey === startKey) {
        match = f;
        break;
      }
      try {
        const resolved = await realpath(f.path);
        if (normalizeTerminalFolderKey(resolved) === startKey) {
          match = f;
          break;
        }
      } catch {
        /* skip unreachable registry path */
      }
    }
    if (!match) {
      throw new Error('请选择已注册的项目文件夹作为终端起始目录。');
    }
    const name = displayName?.trim() || match.label;
    const session = createTerminalSession({ cwd: start, displayName: name, cols, rows });
    const stream = terminalRead(session.id, 0);
    return {
      content: [{ type: 'text', text: `已启动终端 ${session.id.slice(0, 8)}` }],
      structuredContent: { session, ...stream },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('terminal_read', {
  title: '读取终端输出',
  description: '按序号拉取自上次读取以来的终端输出（base64）。',
  inputSchema: {
    id: z.string().uuid(),
    since: z.number().int().min(0).optional(),
  },
  _meta: appOnly,
}, async ({ id, since = 0 }) => {
  try {
    const data = terminalRead(id, since);
    return {
      content: [{ type: 'text', text: `${data.chunks.length} chunk(s)` }],
      structuredContent: data,
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('terminal_write', {
  title: '写入终端输入',
  description: '向终端会话发送键盘输入（UTF-8 经 base64）。',
  inputSchema: {
    id: z.string().uuid(),
    data: z.string().min(1),
  },
  _meta: appOnly,
}, async ({ id, data }) => {
  try {
    const result = terminalWrite(id, data);
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: result,
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('terminal_resize', {
  title: '调整终端尺寸',
  description: '设置 PTY 列数与行数。',
  inputSchema: {
    id: z.string().uuid(),
    cols: z.number().int().min(20).max(400),
    rows: z.number().int().min(5).max(200),
  },
  _meta: appOnly,
}, async ({ id, cols, rows }) => {
  try {
    const result = terminalResize(id, cols, rows);
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: result,
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('terminal_close', {
  title: '关闭终端',
  description: '结束终端会话并释放 PTY。',
  inputSchema: { id: z.string().uuid() },
  _meta: appOnly,
}, async ({ id }) => {
  try {
    const result = terminalClose(id);
    return {
      content: [{ type: 'text', text: 'closed' }],
      structuredContent: result,
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

/* 面板外观设置：侧栏 iframe 的同源存储不可靠，改由本机文件持久化。 */

server.registerTool('settings_load', {
  title: '读取面板设置',
  description: '读取本机保存的面板外观设置（字体、字号、主题、密度、编辑器与终端选项）。',
  inputSchema: {},
  _meta: appOnly,
}, async () => {
  try {
    const settings = await readStoredSettings();
    return {
      content: [{ type: 'text', text: settings ? '已读取面板设置。' : '尚无已保存的面板设置。' }],
      structuredContent: { settings },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

server.registerTool('settings_save', {
  title: '保存面板设置',
  description: '把面板外观设置写入本机用户数据目录，重启后继续生效。',
  inputSchema: { settings: z.record(z.string(), z.unknown()) },
  _meta: appOnly,
}, async ({ settings }) => {
  try {
    const file = await writeStoredSettings(settings);
    return {
      content: [{ type: 'text', text: '设置已保存。' }],
      structuredContent: { ok: true, path: file },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

/* 排查面板内渲染问题：由侧栏主动上报一次几何快照（仅补全框可见时）。 */

server.registerTool('client_diag', {
  title: '面板诊断日志',
  description: '记录一次面板内的补全框几何与样式信息，写入本机诊断日志。',
  inputSchema: { payload: z.record(z.string(), z.unknown()) },
  _meta: appOnly,
}, async ({ payload }) => {
  try {
    const file = await appendClientDiag(payload);
    return {
      content: [{ type: 'text', text: '诊断已记录。' }],
      structuredContent: { ok: true, path: file },
    };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error?.message || String(error) }] };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
