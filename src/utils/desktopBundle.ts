import JSZip from 'jszip';
import { saveAs } from 'file-saver';

import electronMainRaw from '../../electron/main.cjs?raw';
import electronPreloadRaw from '../../electron/preload.cjs?raw';
import electronPkgRaw from '../../electron/package.json?raw';
import electronVersionRaw from '../../electron/version.json?raw';
import electronStartBatRaw from '../../electron/start-desktop.bat?raw';

export interface WebDistBundleFile {
  path: string;
  encoding: 'utf8' | 'base64';
  content: string;
}

export function resolveBridgeOriginForBundle(explicitOrigin?: string): string {
  const candidates = [
    explicitOrigin,
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_DEFAULT_WEB_APP_URL
      : '',
    typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
      ? window.location.origin
      : '',
  ];
  for (const raw of candidates) {
    const cleaned = String(raw || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(cleaned)) continue;
    try {
      const u = new URL(cleaned);
      const isAgentPort =
        (u.hostname === '127.0.0.1' || u.hostname === 'localhost') && u.port === '3001';
      if (!isAgentPort) {
        return `${u.protocol}//${u.host}`;
      }
    } catch {
      // Ignore malformed candidate URL
    }
  }
  return '';
}

export async function fetchCompiledWebDistFiles(preferredBase?: string): Promise<WebDistBundleFile[]> {
  const endpoints = ['/api/bundle/web-dist'];
  const base = resolveBridgeOriginForBundle(preferredBase);
  if (base) {
    endpoints.unshift(`${base}/api/bundle/web-dist`);
  }
  for (const url of [...new Set(endpoints)]) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) continue;
      const data = (await resp.json()) as {
        ok?: boolean;
        available?: boolean;
        files?: WebDistBundleFile[];
      };
      if (data?.ok && data.available && Array.isArray(data.files)) {
        return data.files;
      }
    } catch {
      // Try next endpoint
    }
  }
  return [];
}

export const DESKTOP_VERSION: string = (() => {
  try {
    const parsed = JSON.parse(electronVersionRaw) as { version?: string };
    if (typeof parsed.version === 'string' && parsed.version.trim()) {
      return parsed.version.trim();
    }
  } catch {
    // Fallback to package.json
  }
  try {
    const parsed = JSON.parse(electronPkgRaw) as { version?: string };
    return typeof parsed.version === 'string' && parsed.version.trim()
      ? parsed.version.trim()
      : '1.3.18';
  } catch {
    return '1.3.18';
  }
})();

export async function downloadAriaDesktopZip(preferredWebAppUrl?: string): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('electron');
  if (!root) {
    throw new Error('Failed to initialize electron desktop package folder.');
  }
  root.file('main.cjs', electronMainRaw);
  root.file('preload.cjs', electronPreloadRaw);
  root.file('package.json', electronPkgRaw);
  root.file('version.json', electronVersionRaw);
  root.file('start-desktop.bat', electronStartBatRaw.replace(/\r?\n/g, '\r\n'));

  const bridgeOrigin = resolveBridgeOriginForBundle(preferredWebAppUrl);
  if (bridgeOrigin) {
    root.file('bridge-config.json', `${JSON.stringify({ webAppUrl: bridgeOrigin }, null, 2)}\n`);
  }

  const distFiles = await fetchCompiledWebDistFiles(bridgeOrigin);
  if (distFiles.length > 0) {
    const webUiFolder = root.folder('web-ui');
    if (webUiFolder) {
      for (const f of distFiles) {
        if (f.encoding === 'base64') {
          webUiFolder.file(f.path, f.content, { base64: true });
        } else {
          webUiFolder.file(f.path, f.content);
        }
      }
    }
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  saveAs(blob, `aria-desktop-shell-v${DESKTOP_VERSION}.zip`);
}
