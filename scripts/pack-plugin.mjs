/**
 * Packs the built plugin into a zip that can be unzipped straight into the
 * Antigravity plugins directory.
 *
 *   node scripts/pack-plugin.mjs
 *   -> out/antigravity-sidebench-<version>-plugin.zip
 *
 * The versioned name is what the sites link to; scripts/changelog.mjs rewrites
 * that URL on every release, so a download button matches the release it sits in.
 *
 * The archive carries the built `dist/`, the plugin manifest and a trimmed
 * `package.json` whose only dependency is the native terminal binding, so the
 * user runs `npm install --omit=dev` (a few MB) instead of cloning the repo and
 * pulling the whole build toolchain.
 *
 * Zip is written by hand (deflate + crc32) so packing works on Windows, macOS
 * and CI without extra dependencies or platform tools.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const archiveRoot = 'antigravity-sidebench';
const outDir = path.join(root, 'out');
const zipPath = path.join(outDir, `antigravity-sidebench-${version}-plugin.zip`);

if (!fs.existsSync(path.join(root, 'dist', 'app.html'))) {
  throw new Error('dist/app.html is missing — run `npm run build` first.');
}

// Everything the plugin needs is built from source now: anything else in dist/
// is a leftover from an older pipeline and must not travel with the download.
const strays = fs.readdirSync(path.join(root, 'dist'))
  .filter((name) => name !== 'app.html' && name !== 'server.mjs');
if (strays.length) {
  console.warn(`warning: dist/ holds unexpected files (${strays.join(', ')}) — run \`npm run build\``);
}

/* ------------------------------------------------------------------- staging */
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'sidebench-pack-'));

function copy(rel, to = rel) {
  const from = path.join(root, rel);
  if (!fs.existsSync(from)) return false;
  const dest = path.join(stage, to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(from, dest, { recursive: true });
  return true;
}

for (const file of ['plugin.json', 'mcp_config.json', 'README.md', 'README.en.md', 'LICENSE']) {
  if (!copy(file)) console.warn(`skipped missing ${file}`);
}
copy('assets/logo.svg');
copy('dist');

// Runtime manifest: no scripts, no devDependencies, no build entry points.
const runtimePkg = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  license: pkg.license,
  author: pkg.author,
  type: pkg.type,
  engines: pkg.engines,
  repository: pkg.repository,
  homepage: pkg.homepage,
  dependencies: pkg.dependencies,
};
fs.writeFileSync(path.join(stage, 'package.json'), `${JSON.stringify(runtimePkg, null, 2)}\n`, 'utf8');

if (!runtimePkg.dependencies || Object.keys(runtimePkg.dependencies).length !== 1) {
  console.warn('warning: the plugin package should need exactly one runtime dependency (node-pty)');
}

/* ----------------------------------------------------------------------- zip */
const files = [];
(function walk(dir, prefix) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(abs, rel);
    else files.push({ abs, rel: `${archiveRoot}/${rel}` });
  }
})(stage, '');
files.sort((a, b) => (a.rel < b.rel ? -1 : 1));

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c;
  }
  return table;
})();

function crc32(buffer) {
  let c = -1;
  for (let i = 0; i < buffer.length; i += 1) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function dosStamp(date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

const chunks = [];
const central = [];
let offset = 0;
let rawBytes = 0;

for (const { abs, rel } of files) {
  const data = fs.readFileSync(abs);
  const deflated = zlib.deflateRawSync(data, { level: 9 });
  const store = deflated.length >= data.length;
  const body = store ? data : deflated;
  const name = Buffer.from(rel, 'utf8');
  const crc = crc32(data);
  const { time, day } = dosStamp(fs.statSync(abs).mtime);
  rawBytes += data.length;

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // version needed
  local.writeUInt16LE(0x0800, 6); // utf-8 names
  local.writeUInt16LE(store ? 0 : 8, 8); // method
  local.writeUInt16LE(time, 10);
  local.writeUInt16LE(day, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28); // extra length

  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(20, 4); // version made by
  entry.writeUInt16LE(20, 6); // version needed
  entry.writeUInt16LE(0x0800, 8);
  entry.writeUInt16LE(store ? 0 : 8, 10);
  entry.writeUInt16LE(time, 12);
  entry.writeUInt16LE(day, 14);
  entry.writeUInt32LE(crc, 16);
  entry.writeUInt32LE(body.length, 20);
  entry.writeUInt32LE(data.length, 24);
  entry.writeUInt16LE(name.length, 28);
  entry.writeUInt32LE(offset, 42); // local header offset

  chunks.push(local, name, body);
  central.push(entry, name);
  offset += local.length + name.length + body.length;
}

const centralSize = central.reduce((sum, buf) => sum + buf.length, 0);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralSize, 12);
end.writeUInt32LE(offset, 16);

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(zipPath, Buffer.concat([...chunks, ...central, end]));

fs.rmSync(stage, { recursive: true, force: true });

const zipBytes = fs.statSync(zipPath).size;
console.log(`packed ${files.length} files (${(rawBytes / 1048576).toFixed(1)} MB) into ${path.relative(root, zipPath)} (${(zipBytes / 1048576).toFixed(1)} MB)`);
console.log(`release URL: https://github.com/coldshirmp/antigravity-sidebench/releases/download/v${version}/antigravity-sidebench-${version}-plugin.zip`);
