import path from 'node:path';

/** @param {string} p */
export function normalizeTerminalFolderKey(p) {
  return String(p).trim().replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
}

/**
 * @param {{ folders: string[] }[]} projects
 * @returns {{ path: string, label: string, basename: string }[]}
 */
export function buildUniqueTerminalFolders(projects) {
  /** @type {Map<string, { path: string, basename: string }>} */
  const byPath = new Map();
  for (const project of projects) {
    for (const folder of project.folders ?? []) {
      if (!folder) continue;
      const key = normalizeTerminalFolderKey(folder);
      if (!byPath.has(key)) {
        byPath.set(key, {
          path: folder,
          basename: path.basename(folder.replace(/\/$/, '')) || folder,
        });
      }
    }
  }
  const items = [...byPath.values()];
  const basenameCount = new Map();
  for (const { basename } of items) {
    const k = basename.toLowerCase();
    basenameCount.set(k, (basenameCount.get(k) ?? 0) + 1);
  }
  const folders = items.map(({ path: folderPath, basename }) => {
    let label = basename;
    if ((basenameCount.get(basename.toLowerCase()) ?? 0) > 1) {
      const drive = /^[a-zA-Z]:/.test(folderPath)
        ? folderPath.slice(0, 2)
        : path.basename(path.dirname(folderPath)) || folderPath;
      label = `${basename} · ${drive}`;
    }
    return { path: folderPath, label, basename };
  });
  folders.sort((a, b) => a.label.localeCompare(b.label, 'zh'));
  return folders;
}

