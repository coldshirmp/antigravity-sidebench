/**
 * Git helpers for antigravity-sidebench (sandboxed to Antigravity project folders).
 * v1: status, stage, unstage, commit, pull, push, revert worktree file.
 * Reserved for extension: diff, log, checkout (stubs documented in server).
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { realpath, readFile as readFileFs, rm, stat as statFs } from 'node:fs/promises';

/**
 * @param {string} cwd
 * @param {string[]} args
 * @param {{ allowFail?: boolean }} opts
 */
export function runGit(cwd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn('git', args, {
      cwd,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    let stdout = '';
    let stderr = '';
    proc.stdout?.on('data', (d) => { stdout += String(d); });
    proc.stderr?.on('data', (d) => { stderr += String(d); });
    proc.on('error', (err) => {
      reject(new Error(`无法运行 git：${err.message}`));
    });
    proc.on('close', (code) => {
      if (code !== 0 && !opts.allowFail) {
        const msg = (stderr || stdout).trim() || `git 退出码 ${code}`;
        reject(new Error(msg));
      } else {
        resolve({ code: code ?? 1, stdout, stderr });
      }
    });
  });
}

/**
 * @param {string} folder - registered Antigravity folder
 * @returns {Promise<string|null>} repository root or null
 */
export async function gitTopLevel(folder) {
  try {
    const { stdout, code } = await runGit(folder, ['rev-parse', '--show-toplevel'], { allowFail: true });
    if (code !== 0) return null;
    const top = stdout.trim();
    return top ? path.normalize(top) : null;
  } catch {
    return null;
  }
}

/**
 * Repo must overlap at least one registered project folder (same machine path rules).
 * @param {string} repoRoot
 * @param {string[]} allowedRoots
 */
export async function assertRepoAllowed(repoRoot, allowedRoots) {
  let realRepo;
  try {
    realRepo = path.normalize(await realpath(repoRoot));
  } catch {
    throw new Error('Git 仓库路径无效。');
  }
  const sep = path.sep;
  const ok = allowedRoots.some((root) => {
    const r = root.toLowerCase();
    const repo = realRepo.toLowerCase();
    return repo === r || repo.startsWith(`${r}${sep}`) || r.startsWith(`${repo}${sep}`);
  });
  if (!ok) throw new Error('该 Git 仓库不在任何项目文件夹范围内。');
  return realRepo;
}

/**
 * @param {string} porcelainLine
 */
function parsePorcelainLine(porcelainLine) {
  if (porcelainLine.length < 4) return null;
  const index = porcelainLine[0];
  const worktree = porcelainLine[1];
  let rel = porcelainLine.slice(3);
  if (rel.includes(' -> ')) rel = rel.split(' -> ').pop().trim();
  return { index, worktree, rel };
}

/**
 * Map repo-relative path -> { added, removed } from `git diff --numstat` output.
 * Rename entries keep the new path, matching parsePorcelainLine().
 */
function parseNumstatMap(stdout) {
  /** @type {Map<string, { added: number, removed: number }>} */
  const map = new Map();
  for (const line of (stdout ?? '').split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const addedRaw = parts[0];
    const removedRaw = parts[1];
    let rel = parts.slice(2).join('\t').trim();
    if (rel.includes('=>')) {
      const brace = rel.match(/\{(.*?)\s*=>\s*(.*?)\}/);
      rel = brace ? rel.replace(/\{(.*?)\s*=>\s*(.*?)\}/, '$2') : rel.split('=>').pop().trim();
    }
    rel = rel.replace(/^"|"$/g, '');
    const added = addedRaw === '-' ? 0 : Number.parseInt(addedRaw, 10);
    const removed = removedRaw === '-' ? 0 : Number.parseInt(removedRaw, 10);
    if (!Number.isFinite(added) || !Number.isFinite(removed)) continue;
    map.set(rel.split('\\').join('/').toLowerCase(), { added, removed });
  }
  return map;
}

/**
 * 未跟踪文件没有 diff，整份文件都算新增。为避免卡顿限制文件数与体积。
 * @returns {Promise<number|null>} 行数；二进制/超大/读不到时返回 null
 */
async function countUntrackedLines(absPath) {
  const MAX_BYTES = 512 * 1024;
  try {
    const info = await statFs(absPath);
    if (!info.isFile() || info.size > MAX_BYTES) return null;
    const bytes = await readFileFs(absPath);
    if (bytes.includes(0)) return null;
    const text = bytes.toString('utf8');
    if (!text) return 0;
    const lines = text.split('\n');
    return text.endsWith('\n') ? lines.length - 1 : lines.length;
  } catch {
    return null;
  }
}

/**
 * @typedef {{ abs: string, index: string, worktree: string, kind: 'staged'|'modified'|'untracked'|'deleted'|'other',
 *   worktreeAdded?: number, worktreeRemoved?: number, stagedAdded?: number, stagedRemoved?: number }} GitChange
 */

/**
 * @param {string} repoRoot
 * @returns {Promise<{ branch: string, changes: GitChange[], dirtyCount: number }>}
 */
export async function gitStatusSnapshot(repoRoot) {
  const { stdout: branchOut } = await runGit(repoRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const branch = branchOut.trim() || 'HEAD';

  // 默认会把未跟踪目录折叠成一条（如 `?? docs/`），导致改动文件数与
  // `git diff` / 文件树看到的数量不一致；-uall 展开每个未跟踪文件。
  const { stdout } = await runGit(repoRoot, ['-c', 'core.quotepath=false', 'status', '--porcelain=v1', '-uall']);
  /** @type {GitChange[]} */
  const changes = [];
  for (const line of stdout.split('\n').filter(Boolean)) {
    const row = parsePorcelainLine(line);
    if (!row) continue;
    const abs = path.normalize(path.join(repoRoot, row.rel));
    let kind = 'other';
    if (row.index === '?' && row.worktree === '?') kind = 'untracked';
    else if (row.worktree === 'D' || row.index === 'D') kind = 'deleted';
    else if (row.index !== ' ' && row.index !== '?') kind = 'staged';
    else if (row.worktree === 'M' || row.worktree === 'A') kind = 'modified';
    changes.push({
      abs,
      index: row.index,
      worktree: row.worktree,
      kind,
    });
  }
  const dirtyCount = changes.length;

  // 行数统计：未暂存 = 索引 vs 工作区；已暂存 = HEAD vs 索引。
  // 未跟踪文件不在 diff 里，整份文件计为新增行。
  if (changes.length) {
    const [worktree, cached] = await Promise.all([
      runGit(repoRoot, ['-c', 'core.quotepath=false', 'diff', '--numstat'], { allowFail: true }),
      runGit(repoRoot, ['-c', 'core.quotepath=false', 'diff', '--numstat', '--cached'], { allowFail: true }),
    ]);
    const worktreeMap = parseNumstatMap(worktree.stdout);
    const cachedMap = parseNumstatMap(cached.stdout);
    let untrackedCounted = 0;
    for (const change of changes) {
      let rel;
      try {
        rel = pathToRepoRelative(repoRoot, change.abs).toLowerCase();
      } catch {
        continue;
      }
      if (change.kind === 'untracked') {
        if (untrackedCounted >= 100) continue;
        const lines = await countUntrackedLines(change.abs);
        if (lines !== null) {
          untrackedCounted += 1;
          change.worktreeAdded = lines;
          change.worktreeRemoved = 0;
        }
        continue;
      }
      const wt = worktreeMap.get(rel);
      if (wt) {
        change.worktreeAdded = wt.added;
        change.worktreeRemoved = wt.removed;
      }
      const st = cachedMap.get(rel);
      if (st) {
        change.stagedAdded = st.added;
        change.stagedRemoved = st.removed;
      }
    }
  }

  return { branch, changes, dirtyCount };
}

/**
 * @param {string} repoRoot
 * @param {string[]} relOrAbsPaths - paths inside repo
 */
export async function gitStage(repoRoot, relOrAbsPaths) {
  const args = ['add', '--', ...relOrAbsPaths.map((p) => pathToRepoRelative(repoRoot, p))];
  await runGit(repoRoot, args);
}

export async function gitUnstage(repoRoot, relOrAbsPaths) {
  const rel = relOrAbsPaths.map((p) => pathToRepoRelative(repoRoot, p));
  await runGit(repoRoot, ['restore', '--staged', '--', ...rel]);
}

/**
 * @param {string} message
 */
export async function gitCommit(repoRoot, message) {
  const msg = message.trim();
  if (!msg) throw new Error('提交说明不能为空。');
  if (msg.length > 5000) throw new Error('提交说明过长（上限 5000 字符）。');
  await runGit(repoRoot, ['commit', '-m', msg]);
}

export async function gitPull(repoRoot) {
  await runGit(repoRoot, ['pull', '--no-rebase']);
}

export async function gitPush(repoRoot) {
  await runGit(repoRoot, ['push']);
}

/** Discard worktree changes for one file (not unstage). */
export async function gitRevertWorktree(repoRoot, absPath) {
  const rel = pathToRepoRelative(repoRoot, absPath);
  await runGit(repoRoot, ['restore', '--worktree', '--source=HEAD', '--', rel]);
}

/**
 * Discard worktree changes for many files at once.
 * Tracked files are restored from HEAD; untracked files are deleted.
 * A path that cannot be restored (e.g. staged-new with no HEAD entry) is
 * reported instead of aborting the whole batch.
 * @param {string} repoRoot
 * @param {{ abs: string, untracked?: boolean }[]} entries
 */
export async function gitRevertWorktreeMany(repoRoot, entries) {
  let restored = 0;
  let deleted = 0;
  /** @type {string[]} */
  const failed = [];
  for (const entry of entries) {
    try {
      if (entry.untracked) {
        await rm(entry.abs, { force: true });
        deleted += 1;
        continue;
      }
      const rel = pathToRepoRelative(repoRoot, entry.abs);
      await runGit(repoRoot, ['restore', '--worktree', '--source=HEAD', '--', rel]);
      restored += 1;
    } catch {
      failed.push(entry.abs);
    }
  }
  return { restored, deleted, failed };
}

/**
 * @param {string} repoRoot
 * @param {string} filePath
 */
export function pathToRepoRelative(repoRoot, filePath) {
  const abs = path.isAbsolute(filePath) ? path.normalize(filePath) : path.join(repoRoot, filePath);
  const rel = path.relative(repoRoot, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('路径不在该 Git 仓库内。');
  }
  return rel.split(path.sep).join('/');
}

/**
 * Map abs path -> short badge for file tree (M, U, A, D, …)
 * @param {GitChange[]} changes
 * @param {string} abs
 */
export function gitBadgeForFile(changes, abs) {
  const norm = path.normalize(abs).toLowerCase();
  const hit = changes.find((c) => c.abs.toLowerCase() === norm);
  if (!hit) return '';
  if (hit.index === '?' && hit.worktree === '?') return 'U';
  if (hit.index !== ' ' && hit.index !== '?') return 'S'; // staged (index)
  if (hit.worktree === 'M') return 'M';
  if (hit.worktree === 'D') return 'D';
  return '•';
}

/** @typedef {'worktree'|'staged'|'commit'} GitDiffMode */

const MAX_DIFF_FILE_BYTES = 2 * 1024 * 1024;

function countLines(text) {
  if (!text) return 0;
  const t = text.endsWith('\n') ? text.slice(0, -1) : text;
  return t ? t.split('\n').length : 0;
}

function normalizeEol(text) {
  return typeof text === 'string' ? text.replace(/\r\n/g, '\n').replace(/\r/g, '\n') : text;
}

export function parseNumstat(stdout) {
  const lines = (stdout ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return null;
  let added = 0;
  let removed = 0;
  let found = false;
  for (const line of lines) {
    const parts = line.split('\t');
    if (parts.length < 2) continue;
    found = true;
    if (parts[0] === '-' || parts[1] === '-') return { added: 0, removed: 0, binary: true };
    added += Number.parseInt(parts[0], 10) || 0;
    removed += Number.parseInt(parts[1], 10) || 0;
  }
  return found ? { added, removed, binary: false } : null;
}

export async function gitDiffNumstat(repoRoot, rel, mode = 'worktree') {
  const args = mode === 'staged'
    ? ['diff', '--numstat', '--cached', '--', rel]
    : ['diff', '--numstat', 'HEAD', '--', rel];
  const { stdout } = await runGit(repoRoot, args, { allowFail: true });
  return parseNumstat(stdout);
}

/**
 * 生成 git 原生 unified diff（只含变更行与上下文），供 diff2html 渲染。
 * 这是「折叠未改动」的正确做法：git 默认 -U3 只输出 3 行上下文。
 */
export async function gitUnifiedPatch(repoRoot, opts = {}) {
  const mode = opts.mode ?? 'worktree';
  const rel = opts.rel || '';
  const baseArgs = mode === 'staged'
    ? ['diff', '--cached', '--no-color', '-U3']
    : ['diff', 'HEAD', '--no-color', '-U3'];
  const args = [...baseArgs];
  if (rel) args.push('--', rel);
  const { stdout } = await runGit(repoRoot, args, { allowFail: true });
  return normalizeEol(stdout ?? '');
}

/**
 * Left/right content for Monaco diff editor.
 * @param {string} repoRoot
 * @param {string} absPath
 * @param {{ mode?: GitDiffMode, commit?: string }} opts
 */
export async function gitFileDiffSides(repoRoot, absPath, opts = {}) {
  const mode = opts.mode ?? 'worktree';
  const rel = pathToRepoRelative(repoRoot, absPath);
  let original = '';
  let modified = '';
  let originalLabel = 'HEAD（已提交）';
  let modifiedLabel = '工作区';

  if (mode === 'commit' && opts.commit) {
    const commit = opts.commit;
    const { code: afterCode, stdout: after } = await runGit(repoRoot, ['show', `${commit}:${rel}`], {
      allowFail: true,
    });
    const { code: beforeCode, stdout: before } = await runGit(repoRoot, ['show', `${commit}^:${rel}`], {
      allowFail: true,
    });
    original = beforeCode === 0 ? before : '';
    modified = afterCode === 0 ? after : '';
    originalLabel = `${commit.slice(0, 7)}^`;
    modifiedLabel = commit.slice(0, 7);
    return { original: normalizeEol(original), modified: normalizeEol(modified), originalLabel, modifiedLabel, rel };
  }

  if (mode === 'staged') {
    modifiedLabel = '暂存区';
    const { code: idxCode, stdout: idx } = await runGit(repoRoot, ['show', `:0:${rel}`], { allowFail: true });
    modified = idxCode === 0 ? idx : '';
    const { code: headCode, stdout: head } = await runGit(repoRoot, ['show', `HEAD:${rel}`], { allowFail: true });
    original = headCode === 0 ? head : '';
    return { original: normalizeEol(original), modified: normalizeEol(modified), originalLabel, modifiedLabel, rel };
  }

  // worktree (default): compare HEAD vs disk
  modifiedLabel = '工作区';
  const { code: headCode, stdout: head } = await runGit(repoRoot, ['show', `HEAD:${rel}`], { allowFail: true });
  original = headCode === 0 ? head : '';
  try {
    modified = await readFileFs(absPath, 'utf8');
  } catch {
    modified = '';
  }
  if (headCode !== 0) {
    original = '';
    originalLabel = '(空 / 新文件)';
  }
  return { original: normalizeEol(original), modified: normalizeEol(modified), originalLabel, modifiedLabel, rel };
}

/**
 * All changed files in a repo with original/modified sides (for全量 Diff 页面).
 * @param {string} repoRoot
 * @param {{ mode?: 'worktree'|'staged' }} opts
 */
export async function gitAllDiffSides(repoRoot, opts = {}) {
  const mode = opts.mode ?? 'worktree';
  const snap = await gitStatusSnapshot(repoRoot);
  const selected = snap.changes.filter((ch) => {
    if (mode === 'staged') return ch.index !== ' ' && ch.index !== '?';
    // "全部改动" = 所有未提交内容（含暂存、未暂存、新增、删除），与 HEAD 比较。
    return true;
  });
  const files = [];
  for (const ch of selected) {
    try {
      const sides = await gitFileDiffSides(repoRoot, ch.abs, { mode });
      const stat = await gitDiffNumstat(repoRoot, sides.rel, mode);
      let added = stat?.added ?? 0;
      let removed = stat?.removed ?? 0;
      if (!stat) {
        if (ch.kind === 'untracked') added = countLines(sides.modified);
        else if (ch.kind === 'deleted') removed = countLines(sides.original);
      }
      let patch = '';
      if (ch.kind === 'untracked') {
        const lines = (sides.modified || '').split('\n').filter((_, i, a) => i < a.length - 1 || a[i] !== '');
        patch = `diff --git a/${sides.rel} b/${sides.rel}\nnew file mode 100644\n--- /dev/null\n+++ b/${sides.rel}\n@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => `+${l}`).join('\n')}\n`;
      } else if (ch.kind === 'deleted') {
        const lines = (sides.original || '').split('\n').filter((_, i, a) => i < a.length - 1 || a[i] !== '');
        patch = `diff --git a/${sides.rel} b/${sides.rel}\ndeleted file mode 100644\n--- a/${sides.rel}\n+++ /dev/null\n@@ -1,${lines.length} +0,0 @@\n${lines.map((l) => `-${l}`).join('\n')}\n`;
      } else {
        patch = await gitUnifiedPatch(repoRoot, { rel: sides.rel, mode });
      }
      const bytes = Buffer.byteLength(`${sides.original}\n${sides.modified}`, 'utf8');
      if (bytes > MAX_DIFF_FILE_BYTES) {
        files.push({
          abs: ch.abs,
          rel: sides.rel,
          original: '',
          modified: '',
          originalLabel: sides.originalLabel,
          modifiedLabel: sides.modifiedLabel,
          status: ch.index !== ' ' && ch.index !== '?' ? ch.index : ch.worktree,
          kind: ch.kind,
          added,
          removed,
          skipped: `文件过大（${(bytes / 1024 / 1024).toFixed(1)} MB），已跳过`,
        });
        continue;
      }
      files.push({
        abs: ch.abs,
        rel: sides.rel,
        original: sides.original,
        modified: sides.modified,
        patch,
        originalLabel: sides.originalLabel,
        modifiedLabel: sides.modifiedLabel,
        status: ch.index !== ' ' && ch.index !== '?' ? ch.index : ch.worktree,
        kind: ch.kind,
        added,
        removed,
      });
    } catch {
      /* skip unreadable / binary */
    }
  }
  const totalAdded = files.reduce((n, f) => n + (f.added ?? 0), 0);
  const totalRemoved = files.reduce((n, f) => n + (f.removed ?? 0), 0);
  const combinedPatch = files.map((f) => f.patch || '').filter(Boolean).join('\n');
  return { repoRoot, branch: snap.branch, mode, files, patch: combinedPatch, added: totalAdded, removed: totalRemoved };
}

/**
 * @param {string} repoRoot
 * @param {number} [limit]
 */
export async function gitLog(repoRoot, limit = 50) {
  const { stdout } = await runGit(repoRoot, [
    'log',
    `-${limit}`,
    '--date=iso-strict',
    '--pretty=format:%H%x1f%an%x1f%ad%x1f%s',
  ]);
  return stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('\x1f');
      const [hash, author, date, ...rest] = parts;
      return { hash, author, date, subject: rest.join('\x1f') || '' };
    });
}

/**
 * @param {string} repoRoot
 * @param {string} commit
 */
export async function gitShowCommit(repoRoot, commit) {
  const { stdout: meta } = await runGit(repoRoot, [
    'show',
    '-s',
    '--date=iso-strict',
    '--pretty=format:%H%x1f%an%x1f%ad%x1f%s',
    commit,
  ]);
  const parts = meta.trim().split('\x1f');
  const [hash, author, date, ...rest] = parts;
  const { stdout: nameStat } = await runGit(repoRoot, ['show', '--name-status', '--pretty=format:', commit]);
  const files = [];
  for (const line of nameStat.split('\n').filter(Boolean)) {
    const m = line.match(/^([AMDRTUX?]+)\s+(.+)$/);
    if (m) files.push({ status: m[1], path: m[2] });
  }
  const { stdout: patch } = await runGit(repoRoot, ['show', commit, '--no-color']);
  return {
    hash,
    author,
    date,
    subject: rest.join('\x1f'),
    files,
    patch,
  };
}

export async function gitListBranches(repoRoot) {
  const { stdout } = await runGit(repoRoot, ['branch', '--no-color']);
  const branches = [];
  let current = '';
  for (const line of stdout.split('\n').filter(Boolean)) {
    const cur = line.startsWith('*');
    const name = line.replace(/^\*\s+/, '').trim();
    if (cur) current = name;
    branches.push({ name, current: cur });
  }
  return { current, branches };
}

export async function gitCheckout(repoRoot, branch) {
  const name = branch.trim();
  if (!name) throw new Error('分支名不能为空。');
  await runGit(repoRoot, ['checkout', name]);
}
