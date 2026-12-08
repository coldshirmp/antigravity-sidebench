import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = path.join(root, 'dist', 'server.mjs');
const client = new Client({ name: 'probe', version: '1' }, {});
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [server],
  cwd: root,
});

await client.connect(transport);
const all = (await client.callTool({ name: 'load_all', arguments: {} })).structuredContent;
const files = all.groups.flatMap((g) =>
  g.folders.flatMap((f) => f.items.filter((i) => i.type === 'file')),
);
const targets = files.filter((f) => /\.(js|mjs|cjs|vue)$/i.test(f.abs));
console.log(`targets ${targets.length}`);

const errors = new Map();
let ok = 0;
let idx = 0;
for (const f of targets) {
  idx += 1;
  if (idx % 200 === 0) process.stdout.write(`\r${idx}/${targets.length}`);
  const r = await client.callTool({ name: 'read_file', arguments: { abs: f.abs } });
  if (r.isError) {
    const msg = r.content?.[0]?.text || 'unknown';
    errors.set(msg, (errors.get(msg) || 0) + 1);
  } else ok += 1;
}
console.log(`\nok=${ok} fail=${targets.length - ok}`);
for (const [msg, count] of [...errors.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(count, msg);
}

// folder truncation markers
for (const g of all.groups) {
  for (const { folder, items } of g.folders) {
    if (items.length >= 5990) {
      console.log('NEAR_LIMIT', g.name, folder, items.length);
    }
  }
}

await client.close();
