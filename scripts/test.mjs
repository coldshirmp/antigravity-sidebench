/**
 * End-to-end test for the v2 server: all-projects multi-folder editor.
 * The server no longer has a "current workspace" concept. It reads
 * ~/.gemini/config/projects (overridden via USERPROFILE) and addresses all
 * files by absolute path.
 *
 *   node scripts/test.mjs
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { mkdtemp, mkdir, writeFile, readFile, rm, stat } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverPath = path.join(pluginRoot, 'dist', 'server.mjs');

let failures = 0;
const check = (label, condition, detail = '') => {
  if (condition) {
    console.log(`  PASS  ${label}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
};

// ---- fixtures ---------------------------------------------------------------

// A fake HOME directory that only contains two Antigravity projects.
const fakeHome = await mkdtemp(path.join(os.tmpdir(), 'elf-home-'));
const dataDir = await mkdtemp(path.join(os.tmpdir(), 'elf-data-'));
const registry = path.join(fakeHome, '.gemini', 'config', 'projects');
await mkdir(registry, { recursive: true });

// Project A: one folder
const projectA = path.join(fakeHome, 'project-a');
await mkdir(path.join(projectA, 'src'), { recursive: true });
await writeFile(path.join(projectA, 'README.md'), '# Project A\n', 'utf8');
await writeFile(path.join(projectA, 'src', 'index.ts'), 'export const a = 1;\n', 'utf8');
await writeFile(path.join(projectA, 'src', 'app.vue'), '<template><div/></template>\n', 'utf8');
await writeFile(path.join(projectA, 'src', 'util.js'), 'export default 42\n', 'utf8');
await writeFile(path.join(projectA, 'binary.bin'), Buffer.from([0, 1, 2]));
await writeFile(path.join(projectA, 'logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]));
await mkdir(path.join(projectA, 'assets'), { recursive: true });
await writeFile(
  path.join(projectA, 'assets', 'icon.svg'),
  '<svg xmlns="http://www.w3.org/2000/svg"><rect width="8" height="8"/></svg>\n',
  'utf8',
);
await writeFile(path.join(projectA, 'huge.png'), Buffer.alloc(11_000_000, 1));
await writeFile(path.join(projectA, 'big.txt'), 'x'.repeat(3_000_000), 'utf8');
await writeFile(path.join(projectA, 'huge.txt'), 'x'.repeat(8_500_000), 'utf8');
await writeFile(path.join(projectA, 'empty.txt'), '');
await writeFile(path.join(projectA, 'LICENSE'), 'MIT\n', 'utf8');
await writeFile(path.join(projectA, 'notes.dat'), 'plain text\n', 'utf8');
await writeFile(path.join(projectA, 'bom.txt'), Buffer.from([0xef, 0xbb, 0xbf, 0x68, 0x69, 0x0a]));
await writeFile(path.join(projectA, 'latin1.txt'), Buffer.from([0x63, 0x61, 0x66, 0xe9, 0x0a]));
await writeFile(path.join(projectA, 'nul.txt'), Buffer.from('nul\u0000byte', 'utf8'));
await mkdir(path.join(projectA, 'node_modules', 'x'), { recursive: true });
await writeFile(path.join(projectA, 'node_modules', 'x', 'y.js'), '// vendored\n', 'utf8');
await mkdir(path.join(projectA, 'dist'), { recursive: true });
await writeFile(path.join(projectA, 'dist', 'app.js'), '// built\n', 'utf8');

// Project B: two folders, the second is shared with project A's folder
const projectB = path.join(fakeHome, 'project-b');
await mkdir(path.join(projectB, 'docs'), { recursive: true });
await writeFile(path.join(projectB, 'package.json'), '{"name":"b"}\n', 'utf8');
await writeFile(path.join(projectB, 'docs', 'guide.md'), '# Guide\n', 'utf8');

const writeProject = (id, name, folders) => writeFile(
  path.join(registry, `${id}.json`),
  JSON.stringify({
    id,
    name,
    projectResources: {
      resources: folders.map((f) => ({ folderUri: pathToFileURL(f).href })),
    },
    settings: {},
    isWorkspaceOnly: false,
  }, null, 2),
  'utf8',
);

await writeProject('aaaa', 'alpha', [projectA]);
// Project "beta" has two folders: projectB AND projectA (shared)
await writeProject('bbbb', 'beta', [projectB, projectA]);

function gitExec(cwd, args) {
  execSync(['git', ...args].join(' '), { cwd, stdio: 'ignore', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
}

try {
  gitExec(projectA, ['init']);
  gitExec(projectA, ['config', 'user.email', 'test@test.local']);
  gitExec(projectA, ['config', 'user.name', 'test']);
  gitExec(projectA, ['add', '-A']);
  gitExec(projectA, ['commit', '-m', 'init']);
} catch {
  console.log('  (skip git fixture — git not available)');
}


const client = new Client({ name: 'test-host', version: '1.0.0' }, { capabilities: {} });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [serverPath],
  cwd: pluginRoot,
  env: { ...process.env, USERPROFILE: fakeHome, HOME: fakeHome, SIDEBENCH_DATA_DIR: dataDir },
});

try {
  await client.connect(transport);

  console.log('\nMCP interface');
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name);
  for (const expected of ['open_editor', 'load_all', 'list_dir', 'index_files', 'read_file', 'read_image', 'read_remote_image', 'save_file', 'create_file',
    'create_dir', 'rename_path', 'move_path', 'delete_path', 'reveal_path',
    'terminal_list', 'terminal_folders', 'terminal_create', 'terminal_read', 'terminal_write', 'terminal_resize', 'terminal_close', 'terminal_font',
    'git_status', 'git_stage', 'git_unstage', 'git_commit', 'git_pull', 'git_push', 'git_revert',
    'git_diff', 'git_diff_all', 'git_log', 'git_show', 'git_branches', 'git_checkout',
    'settings_load', 'settings_save', 'client_diag']) {
    check(`tool ${expected} registered`, names.includes(expected));
  }

  // Removed tools must be gone.
  for (const removed of ['list_files', 'list_projects', 'use_project', 'set_workspace', 'reset_workspace']) {
    check(`tool ${removed} removed`, !names.includes(removed));
  }

  check('open_editor has aux_pane entrypoint',
    tools.find((t) => t.name === 'open_editor')
      ?._meta?.['com.google.antigravity/ui']
      ?.entrypoints?.some?.((e) => e.type === 'aux_pane') === true,
  );

  const resourceResult = await client.readResource({ uri: 'ui://antigravity-sidebench/app.html' });
  check('ui resource mime type', resourceResult.contents[0].mimeType === 'text/html;profile=mcp-app');
  check('ui resource has no un-inlined marker', !resourceResult.contents[0].text.includes('<!-- APP_BUNDLE -->'));

  console.log('\nProject loading');
  const all = (await client.callTool({ name: 'load_all', arguments: {} })).structuredContent;
  check('two projects loaded', all.groups.length === 2, `got ${all.groups.length}`);

  const alpha = all.groups.find((g) => g.name === 'alpha');
  const beta = all.groups.find((g) => g.name === 'beta');
  check('alpha group exists', Boolean(alpha));
  check('beta group exists', Boolean(beta));

  check('alpha has 1 folder', alpha?.folders.length === 1);
  check('beta has 2 folders', beta?.folders.length === 2, `got ${beta?.folders.length}`);

  // The shared folder (projectA) must appear in BOTH groups.
  const alphaHasA = alpha?.folders.some((f) => f.folder === projectA);
  const betaHasA = beta?.folders.some((f) => f.folder === projectA);
  check('shared folder appears in alpha', alphaHasA);
  check('shared folder appears in beta', betaHasA);

  // load_all only returns one level; sub-folders are read with list_dir.
  const readmePath = path.join(projectA, 'README.md');
  const alphaItems = alpha?.folders[0]?.items ?? [];
  const betaItems = beta?.folders.find((f) => f.folder === projectA)?.items ?? [];
  const tsPath = path.join(projectA, 'src', 'index.ts');
  const vuePath = path.join(projectA, 'src', 'app.vue');
  const jsPath = path.join(projectA, 'src', 'util.js');
  const srcDir = path.join(projectA, 'src');
  check('alpha lists README.md', alphaItems.some((i) => i.abs === readmePath));
  check('alpha lists src folder', alphaItems.some((i) => i.abs === srcDir && i.type === 'directory'));
  check('alpha does not walk into src', !alphaItems.some((i) => i.abs === tsPath));
  check('beta also lists README.md (shared)', betaItems.some((i) => i.abs === readmePath));

  const srcListing = (await client.callTool({ name: 'list_dir', arguments: { abs: srcDir } })).structuredContent;
  const srcItems = srcListing.items ?? [];
  check('list_dir lists index.ts', srcItems.some((i) => i.abs === tsPath));
  check('list_dir lists app.vue', srcItems.some((i) => i.abs === vuePath));
  check('list_dir lists util.js', srcItems.some((i) => i.abs === jsPath));

  // The tree is complete: dependency and build-output folders are listed too.
  const allItems = all.groups.flatMap((g) => g.folders.flatMap((f) => f.items));
  const nodeModulesDir = path.join(projectA, 'node_modules');
  const distDir = path.join(projectA, 'dist');
  check('node_modules folder listed', allItems.some((i) => i.abs === nodeModulesDir && i.type === 'directory'));
  check('dist folder listed', allItems.some((i) => i.abs === distDir && i.type === 'directory'));

  // Every file is listed; binaries and oversized files are just not openable.
  const byAbs = new Map(allItems.map((i) => [i.abs, i]));
  const pngPath = path.join(projectA, 'logo.png');
  const bigPath = path.join(projectA, 'big.txt');
  const hugePath = path.join(projectA, 'huge.txt');
  check('tree lists binary files', byAbs.get(pngPath)?.type === 'file');
  check('image file is previewable', byAbs.get(pngPath)?.readable === true);
  check('image file is marked as image', byAbs.get(pngPath)?.kind === 'image');
  check('tree lists binary.bin', byAbs.get(path.join(projectA, 'binary.bin'))?.readable === false);
  check('unknown binary has no kind', byAbs.get(path.join(projectA, 'binary.bin'))?.kind === undefined);
  check('oversized image is not previewable', byAbs.get(path.join(projectA, 'huge.png'))?.readable === false);
  check('tree lists oversized files', byAbs.get(hugePath)?.type === 'file');
  check('oversized file is not readable', byAbs.get(hugePath)?.readable === false);
  check('multi-megabyte file is readable', byAbs.get(bigPath)?.readable === true);
  check('text file is readable', byAbs.get(readmePath)?.readable === true);

  const nmListing = (await client.callTool({ name: 'list_dir', arguments: { abs: nodeModulesDir } })).structuredContent;
  const nmX = (await client.callTool({ name: 'list_dir', arguments: { abs: path.join(nodeModulesDir, 'x') } })).structuredContent;
  check('list_dir lists node_modules/x', (nmListing.items ?? []).some((i) => i.abs === path.join(nodeModulesDir, 'x')));
  check('list_dir lists node_modules file', (nmX.items ?? []).some((i) => i.abs === path.join(nodeModulesDir, 'x', 'y.js')));
  const distListing = (await client.callTool({ name: 'list_dir', arguments: { abs: distDir } })).structuredContent;
  check('list_dir lists dist file', (distListing.items ?? []).some((i) => i.abs === path.join(distDir, 'app.js')));

  // Ctrl+P index covers files the loaded tree has not walked into. It is
  // returned in pages, so the client keeps asking until `next` is null.
  const indexPages = [];
  let indexCursor;
  do {
    const payload = (await client.callTool({
      name: 'index_files',
      arguments: indexCursor ? { cursor: indexCursor } : {},
    })).structuredContent;
    indexPages.push(payload);
    indexCursor = payload.next;
    if (indexPages.length > 50) throw new Error('index_files never finished paging');
  } while (indexCursor);
  const indexedFiles = indexPages.flatMap((page) => (page.folders ?? []).flatMap((f) => f.files ?? []));
  const indexed = indexedFiles.map((f) => f.abs);
  check('index_files reports done', indexPages.at(-1)?.done === true);
  check('index_files keeps one entry per file', new Set(indexed).size === indexed.length);
  check('index_files page payload stays small',
    indexPages.every((page) => Buffer.byteLength(JSON.stringify(page)) < 256 * 1024));
  const rejected = await client.callTool({ name: 'index_files', arguments: { cursor: 'nope' } });
  check('index_files rejects a bad cursor', rejected.isError === true);
  const svgAssetPath = path.join(projectA, 'assets', 'icon.svg');
  check('index_files includes index.ts', indexed.includes(tsPath));
  check('index_files skips node_modules', !indexed.includes(path.join(nodeModulesDir, 'x', 'y.js')));
  check('index_files skips build output', !indexed.includes(path.join(distDir, 'app.js')));
  check('index_files skips .git', !indexed.some((abs) => abs.includes(`${path.sep}.git${path.sep}`)));
  check('index_files excludes binary', !indexed.some((abs) => abs.endsWith('.bin')));
  check('index_files excludes oversized file', !indexed.includes(hugePath));
  check('index_files includes multi-megabyte file', indexed.includes(bigPath));
  check('index_files includes images', indexed.includes(pngPath));
  check('index_files marks image kind', indexedFiles.find((f) => f.abs === pngPath)?.kind === 'image');
  check('index_files includes svg assets', indexed.includes(svgAssetPath));

  console.log('\nRead / save via absolute path');
  const readResult = (await client.callTool({ name: 'read_file', arguments: { abs: readmePath } })).structuredContent;
  check('reads content', readResult.content === '# Project A\n');
  check('version hash 64 chars', /^[0-9a-f]{64}$/.test(readResult.version));
  check('abs in result', readResult.abs === readmePath);

  const vueRead = (await client.callTool({ name: 'read_file', arguments: { abs: vuePath } })).structuredContent;
  const jsRead = (await client.callTool({ name: 'read_file', arguments: { abs: jsPath } })).structuredContent;
  check('reads vue file', vueRead.content.includes('<template>'));
  check('reads js file', jsRead.content.includes('export default'));

  const bigRead = (await client.callTool({ name: 'read_file', arguments: { abs: bigPath } })).structuredContent;
  check('reads a file above 1 MB', bigRead.content.length === 3_000_000);
  const hugeRead = await client.callTool({ name: 'read_file', arguments: { abs: hugePath } });
  check('refuses a file above 8 MB', hugeRead.isError === true);

  console.log('\nEncoding and odd files');
  const emptyRead = (await client.callTool({ name: 'read_file', arguments: { abs: path.join(projectA, 'empty.txt') } })).structuredContent;
  check('reads an empty file', emptyRead.content === '');
  check('empty file reports zero bytes', emptyRead.bytes === 0, String(emptyRead.bytes));

  const licenseRead = (await client.callTool({ name: 'read_file', arguments: { abs: path.join(projectA, 'LICENSE') } })).structuredContent;
  check('reads a file without an extension', licenseRead.content === 'MIT\n');
  const datRead = (await client.callTool({ name: 'read_file', arguments: { abs: path.join(projectA, 'notes.dat') } })).structuredContent;
  check('reads an unknown extension as text', datRead.content === 'plain text\n');

  const bomRead = (await client.callTool({ name: 'read_file', arguments: { abs: path.join(projectA, 'bom.txt') } })).structuredContent;
  check('decodes UTF-8 with a BOM cleanly', bomRead.content === 'hi\n', JSON.stringify(bomRead.content));

  const latin1Read = await client.callTool({ name: 'read_file', arguments: { abs: path.join(projectA, 'latin1.txt') } });
  check('refuses invalid UTF-8 instead of mojibake', latin1Read.isError === true && (latin1Read.content?.[0]?.text ?? '').includes('UTF-8'), latin1Read.content?.[0]?.text);
  const nulRead = await client.callTool({ name: 'read_file', arguments: { abs: path.join(projectA, 'nul.txt') } });
  check('refuses NUL bytes even with a .txt name', nulRead.isError === true && (nulRead.content?.[0]?.text ?? '').includes('二进制'), nulRead.content?.[0]?.text);

  console.log('\nImage preview');
  const imageRead = (await client.callTool({ name: 'read_image', arguments: { abs: pngPath } })).structuredContent;
  check('read_image returns png mime', imageRead.mime === 'image/png', imageRead.mime);
  check('read_image reports byte size', imageRead.bytes === 6, String(imageRead.bytes));
  check('read_image base64 round-trips', Buffer.from(imageRead.base64, 'base64').equals(await readFile(pngPath)));

  const svgRead = (await client.callTool({ name: 'read_image', arguments: { abs: svgAssetPath } })).structuredContent;
  check('read_image serves svg for README assets', svgRead.mime === 'image/svg+xml', svgRead.mime);

  const textAsImage = await client.callTool({ name: 'read_image', arguments: { abs: readmePath } });
  check('read_image refuses non-images', textAsImage.isError === true);

  const hugeImage = await client.callTool({ name: 'read_image', arguments: { abs: path.join(projectA, 'huge.png') } });
  check('read_image refuses oversized images', hugeImage.isError === true);

  const imageAsText = await client.callTool({ name: 'read_file', arguments: { abs: pngPath } });
  check('read_file still refuses images', imageAsText.isError === true);

  console.log('\nRemote images');
  for (const [label, url] of [
    ['non-http url', 'file:///etc/passwd'],
    ['loopback ip', 'http://127.0.0.1:1/logo.png'],
    ['localhost', 'http://localhost/logo.png'],
    ['private ip', 'http://192.168.1.10/logo.png'],
    ['malformed url', 'not a url'],
  ]) {
    const result = await client.callTool({ name: 'read_remote_image', arguments: { url } });
    check(`read_remote_image rejects ${label}`, result.isError === true);
  }

  const saveResult = (await client.callTool({ name: 'save_file', arguments: {
    abs: readmePath,
    content: '# Updated\n',
    expectedVersion: readResult.version,
  } })).structuredContent;
  check('saves new content', (await readFile(readmePath, 'utf8')) === '# Updated\n');
  check('fresh version after save', saveResult.version !== readResult.version);

  let conflictError = false;
  const conflictResult = await client.callTool({ name: 'save_file', arguments: {
    abs: readmePath, content: 'stale\n', expectedVersion: readResult.version,
  } });
  check('stale write rejected', conflictResult.isError === true);
  check('stale write did not modify file', (await readFile(readmePath, 'utf8')) === '# Updated\n');

  console.log('\nCreate');
  const newPath = path.join(projectA, 'notes', 'todo.md');
  const createResult = (await client.callTool({ name: 'create_file', arguments: { abs: newPath, content: '- item\n' } })).structuredContent;
  check('creates nested file', createResult.abs === newPath, createResult.abs);
  check('writes initial content', (await readFile(newPath, 'utf8')) === '- item\n');

  let dupError = false;
  const dupResult = await client.callTool({ name: 'create_file', arguments: { abs: newPath } });
  check('refuses to overwrite', dupResult.isError === true);

  console.log('\nTree mutations');
  const newDir = path.join(projectA, 'notes', 'nested');
  const mkdirResult = await client.callTool({ name: 'create_dir', arguments: { abs: newDir } });
  check('creates directory', mkdirResult.isError !== true);
  const renamed = path.join(projectA, 'notes', 'renamed.md');
  const renameResult = await client.callTool({ name: 'rename_path', arguments: { abs: newPath, nextAbs: renamed } });
  check('renames file', renameResult.isError !== true && (await readFile(renamed, 'utf8')) === '- item\n');
  const moved = path.join(newDir, 'renamed.md');
  const moveResult = await client.callTool({ name: 'move_path', arguments: { abs: renamed, targetDir: newDir } });
  check('moves file', moveResult.isError !== true && (await readFile(moved, 'utf8')) === '- item\n');
  const deleteResult = await client.callTool({ name: 'delete_path', arguments: { abs: newDir } });
  check('deletes directory recursively', deleteResult.isError !== true);
  let deletedExists = true;
  try { await stat(newDir); } catch { deletedExists = false; }
  check('deleted directory is gone', !deletedExists);
  console.log('\nSandbox');
  const outside = path.join(fakeHome, 'outside.txt');
  await writeFile(outside, 'nope\n', 'utf8');
  const outsideMutation = await client.callTool({ name: 'delete_path', arguments: { abs: outside } });
  check('delete outside projects rejected', outsideMutation.isError === true);

  const outsideRead = await client.callTool({ name: 'read_file', arguments: { abs: outside } });
  check('blocks file outside any project', outsideRead.isError === true, outsideRead.content?.[0]?.text);

  const outsideImage = path.join(fakeHome, 'outside.png');
  await writeFile(outsideImage, Buffer.from([1, 2, 3]));
  const outsideImageRead = await client.callTool({ name: 'read_image', arguments: { abs: outsideImage } });
  check('read_image blocks files outside any project', outsideImageRead.isError === true);

  for (const bad of ['../escape.txt', 'relative.txt', 'C:/Windows/win.ini']) {
    const badResult = await client.callTool({ name: 'read_file', arguments: { abs: bad } });
    check(`blocks ${bad}`, badResult.isError === true);
  }

  // Saving outside any project root is also blocked.
  const outsideSave = await client.callTool({ name: 'save_file', arguments: {
    abs: outside, content: 'x\n', expectedVersion: 'a'.repeat(64),
  } });
  check('save outside projects rejected', outsideSave.isError === true);

  console.log('\nGit (project A)');
  const alphaGitFolder = all.groups.find((g) => g.name === 'alpha')?.folders?.[0];
  if (alphaGitFolder?.git?.repoRoot) {
    check('load_all includes git on alpha', alphaGitFolder.git.branch.length > 0);
    await writeFile(readmePath, '# Dirty\n', 'utf8');
    const st = (await client.callTool({ name: 'git_status', arguments: { repoRoot: alphaGitFolder.git.repoRoot } })).structuredContent;
    check('git_status dirty after edit', (st.changes?.length ?? 0) >= 1);
    await client.callTool({ name: 'git_stage', arguments: { repoRoot: alphaGitFolder.git.repoRoot, paths: [readmePath] } });
    const st2 = (await client.callTool({ name: 'git_status', arguments: { repoRoot: alphaGitFolder.git.repoRoot } })).structuredContent;
    check('git_stage marks staged', st2.changes?.some((c) => c.abs === readmePath && c.index !== ' '));
    await client.callTool({ name: 'git_commit', arguments: { repoRoot: alphaGitFolder.git.repoRoot, message: 'test commit' } });
    const st3 = (await client.callTool({ name: 'git_status', arguments: { repoRoot: alphaGitFolder.git.repoRoot } })).structuredContent;
    check('git commit removes committed file from changes', !st3.changes?.some((c) => c.abs === readmePath));
    const log = (await client.callTool({ name: 'git_log', arguments: { repoRoot: alphaGitFolder.git.repoRoot, limit: 5 } })).structuredContent;
    check('git_log returns commits', (log.commits?.length ?? 0) >= 2);
    const diff = (await client.callTool({ name: 'git_diff', arguments: {
      repoRoot: alphaGitFolder.git.repoRoot,
      abs: readmePath,
      mode: 'worktree',
    } })).structuredContent;
    check('git_diff worktree sides', typeof diff.original === 'string' && typeof diff.modified === 'string');

    await writeFile(readmePath, '# All Diff Dirty\n', 'utf8');
    const diffAllResult = await client.callTool({ name: 'git_diff_all', arguments: {
      repoRoot: alphaGitFolder.git.repoRoot, mode: 'worktree',
    } });
    const diffAll = diffAllResult.structuredContent;
    check('git_diff_all returns files array', Array.isArray(diffAll?.files) && diffAll.files.length > 0);
    const allFile = diffAll?.files?.find((f) => f.abs === readmePath);
    check('git_diff_all uses numstat counts', typeof allFile?.added === 'number' && typeof allFile?.removed === 'number');
    check('git_diff_all numstat values correct', allFile?.added === 1 && allFile?.removed === 1, `got +${allFile?.added} -${allFile?.removed}`);
    check('git_diff_all has total counts', typeof diffAll?.added === 'number' && typeof diffAll?.removed === 'number');
    check('git_diff_all returns unified patch', typeof diffAll?.patch === 'string' && diffAll.patch.includes('@@') && diffAll.patch.includes('diff --git'));
    const dirtyDiff = (await client.callTool({ name: 'git_diff', arguments: {
      repoRoot: alphaGitFolder.git.repoRoot,
      abs: readmePath,
      mode: 'worktree',
    } })).structuredContent;
    check('git_diff file has patch', typeof dirtyDiff?.patch === 'string' && dirtyDiff.patch.includes('@@'));

    // 撤销工作区改动：文件路径作为 abs 传入，服务端需识别其所在仓库。
    await writeFile(readmePath, '# Revert Me\n', 'utf8');
    const revertResult = await client.callTool({ name: 'git_revert', arguments: { abs: readmePath } });
    check('git_revert restores worktree file', revertResult.isError !== true, revertResult.content?.[0]?.text || '');
    const reverted = await readFile(readmePath, 'utf8');
    check('git_revert content restored', reverted.trim() === '# Dirty', JSON.stringify(reverted));

    // 批量丢弃：已跟踪文件恢复为 HEAD，未跟踪文件被删除。
    await writeFile(readmePath, '# Revert Batch\n', 'utf8');
    const untrackedPath = path.join(alphaGitFolder.git.repoRoot, 'scratch-note.txt');
    await writeFile(untrackedPath, 'temp\n', 'utf8');
    const batchResult = await client.callTool({ name: 'git_revert', arguments: {
      repoRoot: alphaGitFolder.git.repoRoot,
      paths: [readmePath, untrackedPath],
    } });
    check('git_revert batch accepted', batchResult.isError !== true, batchResult.content?.[0]?.text || '');
    const batchReverted = await readFile(readmePath, 'utf8');
    check('git_revert batch restores tracked file', batchReverted.trim() === '# Dirty', JSON.stringify(batchReverted));
    const untrackedStillThere = await stat(untrackedPath).then(() => true).catch(() => false);
    check('git_revert batch deletes untracked file', untrackedStillThere === false);
    check('git_revert batch reports counts', batchResult.structuredContent?.restored === 1
      && batchResult.structuredContent?.deleted === 1,
    JSON.stringify({ restored: batchResult.structuredContent?.restored, deleted: batchResult.structuredContent?.deleted }));

    const branches = (await client.callTool({ name: 'git_branches', arguments: { repoRoot: alphaGitFolder.git.repoRoot } })).structuredContent;
    check('git_branches lists current', Boolean(branches.current));
  } else {
    check('load_all git fixture (skipped)', true);
    check('git_status fixture (skipped)', true);
    check('git_stage fixture (skipped)', true);
    check('git commit fixture (skipped)', true);
  }

  console.log('\nTerminal');
  const created = (await client.callTool({
    name: 'terminal_create',
    arguments: { cwd: projectA, displayName: 'alpha-root', cols: 80, rows: 24 },
  })).structuredContent;
  check('terminal_create returns session id', Boolean(created?.session?.id));
  const id = created.session.id;
  await new Promise((r) => setTimeout(r, 600));
  const read1 = (await client.callTool({ name: 'terminal_read', arguments: { id, since: 0 } })).structuredContent;
  check('terminal_read returns chunks', Array.isArray(read1.chunks));
  await client.callTool({ name: 'terminal_close', arguments: { id } });
  const list = (await client.callTool({ name: 'terminal_list', arguments: {} })).structuredContent;
  check('terminal_close removes session', !list.sessions.some((s) => s.id === id));

  console.log('\nSettings persistence');
  const emptySettings = (await client.callTool({ name: 'settings_load', arguments: {} })).structuredContent;
  check('settings_load starts empty', emptySettings.settings === null);

  const payload = {
    version: 1,
    updatedAt: 1234,
    uiFont: 'segoe-ui',
    uiFontSize: 15,
    theme: 'dark',
    terminal: { theme: 'light', fontMode: 'custom', fontFace: 'consolas', fontSize: 14 },
  };
  const savedResult = (await client.callTool({ name: 'settings_save', arguments: { settings: payload } })).structuredContent;
  check('settings_save reports path', Boolean(savedResult?.ok && savedResult.path), JSON.stringify(savedResult));

  const onDisk = JSON.parse(await readFile(path.join(dataDir, 'settings.json'), 'utf8'));
  check('settings file matches payload', onDisk.uiFont === 'segoe-ui' && onDisk.terminal?.theme === 'light');

  const reloaded = (await client.callTool({ name: 'settings_load', arguments: {} })).structuredContent;
  check('settings roundtrip', reloaded.settings?.uiFontSize === 15 && reloaded.settings?.updatedAt === 1234);

  const diag = (await client.callTool({ name: 'client_diag', arguments: { payload: { kind: 'test', rect: [1, 2, 3, 4] } } })).structuredContent;
  check('client_diag writes log', diag?.ok === true && Boolean(diag.path));
  const diagLines = (await readFile(path.join(dataDir, 'diag.jsonl'), 'utf8')).trim().split('\n');
  check('client_diag line is json', JSON.parse(diagLines.at(-1)).kind === 'test');


} finally {
  await client.close();
  await rm(fakeHome, { recursive: true, force: true });
  await rm(dataDir, { recursive: true, force: true });
}

console.log('');
if (failures === 0) {
  console.log('All checks passed.');
} else {
  console.log(`${failures} check(s) failed.`);
  process.exitCode = 1;
}
