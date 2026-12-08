import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Read font family/size from Windows Terminal settings (same profile as pwsh in WT).
 */
export async function readPwshTerminalFont() {
  if (process.platform !== 'win32') {
    return { face: 'Cascadia Mono', size: 12 };
  }
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Packages', 'Microsoft.WindowsTerminal_8wekyb3d8bbwe', 'LocalState', 'settings.json'),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows Terminal', 'settings.json'),
  ];
  for (const filePath of candidates) {
    try {
      const raw = JSON.parse(await readFile(filePath, 'utf8'));
      const defaults = raw?.profiles?.defaults?.font ?? {};
      const list = raw?.profiles?.list ?? [];
      const defaultGuid = raw?.defaultProfile;
      const defaultProf = defaultGuid
        ? list.find((p) => p.guid === defaultGuid)
        : list.find((p) => p.source === 'Windows.Terminal.PowershellCore');
      const font = defaultProf?.font ?? defaults;
      const face = font?.face || defaults.face || 'Cascadia Mono';
      const size = Number(font?.size ?? defaults.size ?? 12) || 12;
      return { face, size: Math.min(28, Math.max(9, size)) };
    } catch {
      /* try next path */
    }
  }
  try {
    const key = 'HKCU:\\Console\\%SystemRoot%_System32_WindowsPowerShell_v1.0_powershell.exe';
    const { execSync } = await import('node:child_process');
    const out = execSync(
      `powershell -NoLogo -Command "(Get-ItemProperty '${key}' -ErrorAction SilentlyContinue).FaceName"`,
      { encoding: 'utf8' },
    ).trim();
    if (out) return { face: out, size: 12 };
  } catch {
    /* */
  }
  return { face: 'Cascadia Mono', size: 12 };
}
