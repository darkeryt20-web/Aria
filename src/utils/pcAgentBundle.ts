import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import type { AgentFileEntry } from '../types/chat';

import serverJsRaw from '../../pc-agent/server.js?raw';
import cacheRecoveryManagerJsRaw from '../../pc-agent/cache-recovery-manager.js?raw';
import discordSelfListenerJsRaw from '../../pc-agent/modules/discordSelfListener.js?raw';
import localDbJsRaw from '../../pc-agent/modules/localDb.js?raw';
import pcControlJsRaw from '../../pc-agent/modules/pcControl.js?raw';
import githubUpdaterJsRaw from '../../pc-agent/modules/githubUpdater.js?raw';
import packageJsonRaw from '../../pc-agent/package.json?raw';
import versionJsonRaw from '../../pc-agent/version.json?raw';
import publicIndexHtmlRaw from '../../pc-agent/public/index.html?raw';
import startBatRaw from '../../pc-agent/start.bat?raw';
import trayPs1Raw from '../../pc-agent/tray.ps1?raw';
import playerPs1Raw from '../../pc-agent/player.ps1?raw';
import startupHelperJsRaw from '../../pc-agent/startup-helper.js?raw';
import installStartupBatRaw from '../../pc-agent/install-startup.bat?raw';
import uninstallStartupBatRaw from '../../pc-agent/uninstall-startup.bat?raw';
import {
  fetchCompiledWebDistFiles,
  resolveBridgeOriginForBundle,
} from './desktopBundle';

export const AGENT_VERSION: string = (() => {
  try {
    const parsedV = JSON.parse(versionJsonRaw) as { version?: string };
    if (typeof parsedV.version === 'string' && parsedV.version.trim()) {
      return parsedV.version.trim();
    }
  } catch {
    // Fallback to package.json
  }
  try {
    const parsed = JSON.parse(packageJsonRaw) as { version?: string };
    return typeof parsed.version === 'string' && parsed.version.trim()
      ? parsed.version.trim()
      : '1.3.18';
  } catch {
    return '1.3.18';
  }
})();

function fnv1aHex(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export const AGENT_BUILD_HASH: string = fnv1aHex(
  `${serverJsRaw.replace(/\r\n/g, '\n')}\n::MODULE::\n${discordSelfListenerJsRaw.replace(/\r\n/g, '\n')}\n::PC::\n${pcControlJsRaw.replace(/\r\n/g, '\n')}`,
);

export const AGENT_FILES: AgentFileEntry[] = [
  {
    path: 'pc-agent/start.bat',
    label: 'start.bat',
    language: 'batch',
    content: startBatRaw,
  },
  {
    path: 'pc-agent/install-startup.bat',
    label: 'install-startup.bat',
    language: 'batch',
    content: installStartupBatRaw,
  },
  {
    path: 'pc-agent/uninstall-startup.bat',
    label: 'uninstall-startup.bat',
    language: 'batch',
    content: uninstallStartupBatRaw,
  },
  {
    path: 'pc-agent/server.js',
    label: 'server.js',
    language: 'javascript',
    content: serverJsRaw,
  },
  {
    path: 'pc-agent/cache-recovery-manager.js',
    label: 'cache-recovery-manager.js',
    language: 'javascript',
    content: cacheRecoveryManagerJsRaw,
  },
  {
    path: 'pc-agent/modules/discordSelfListener.js',
    label: 'modules/discordSelfListener.js',
    language: 'javascript',
    content: discordSelfListenerJsRaw,
  },
  {
    path: 'pc-agent/modules/localDb.js',
    label: 'modules/localDb.js',
    language: 'javascript',
    content: localDbJsRaw,
  },
  {
    path: 'pc-agent/modules/pcControl.js',
    label: 'modules/pcControl.js',
    language: 'javascript',
    content: pcControlJsRaw,
  },
  {
    path: 'pc-agent/modules/githubUpdater.js',
    label: 'modules/githubUpdater.js',
    language: 'javascript',
    content: githubUpdaterJsRaw,
  },
  {
    path: 'pc-agent/startup-helper.js',
    label: 'startup-helper.js',
    language: 'javascript',
    content: startupHelperJsRaw,
  },
  {
    path: 'pc-agent/tray.ps1',
    label: 'tray.ps1',
    language: 'powershell',
    content: trayPs1Raw,
  },
  {
    path: 'pc-agent/player.ps1',
    label: 'player.ps1',
    language: 'powershell',
    content: playerPs1Raw,
  },
  {
    path: 'pc-agent/package.json',
    label: 'package.json',
    language: 'json',
    content: packageJsonRaw,
  },
  {
    path: 'pc-agent/version.json',
    label: 'version.json',
    language: 'json',
    content: versionJsonRaw,
  },
  {
    path: 'pc-agent/public/index.html',
    label: 'public/index.html',
    language: 'html',
    content: publicIndexHtmlRaw,
  },
];

function toWindowsCrlf(text: string): string {
  return text.replace(/\r?\n/g, '\r\n');
}

export function getLatestAgentSyncFiles(
  includeStartupScripts = true,
  includeVersionJson = false,
): Record<string, string> {
  const base: Record<string, string> = {
    'server.js': serverJsRaw,
    'cache-recovery-manager.js': cacheRecoveryManagerJsRaw,
    'modules/discordSelfListener.js': discordSelfListenerJsRaw,
    'modules/localDb.js': localDbJsRaw,
    'modules/pcControl.js': pcControlJsRaw,
    'modules/githubUpdater.js': githubUpdaterJsRaw,
    'public/index.html': publicIndexHtmlRaw,
    'tray.ps1': toWindowsCrlf(trayPs1Raw),
    'player.ps1': toWindowsCrlf(playerPs1Raw),
    'package.json': packageJsonRaw,
  };
  if (includeVersionJson) {
    base['version.json'] = versionJsonRaw;
  }
  if (includeStartupScripts) {
    base['startup-helper.js'] = startupHelperJsRaw;
    base['install-startup.bat'] = toWindowsCrlf(installStartupBatRaw);
    base['uninstall-startup.bat'] = toWindowsCrlf(uninstallStartupBatRaw);
  }
  return base;
}

export async function downloadPcAgentZip(preferredWebAppUrl?: string): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('pc-agent');

  if (!root) {
    throw new Error('Failed to initialize pc-agent archive folder.');
  }

  root.file('server.js', serverJsRaw);
  root.file('cache-recovery-manager.js', cacheRecoveryManagerJsRaw);
  root.file('startup-helper.js', startupHelperJsRaw);
  root.file('package.json', packageJsonRaw);
  root.file('version.json', versionJsonRaw);
  root.file('start.bat', toWindowsCrlf(startBatRaw));
  root.file('install-startup.bat', toWindowsCrlf(installStartupBatRaw));
  root.file('uninstall-startup.bat', toWindowsCrlf(uninstallStartupBatRaw));
  root.file('tray.ps1', toWindowsCrlf(trayPs1Raw));
  root.file('player.ps1', toWindowsCrlf(playerPs1Raw));

  const bridgeOrigin = resolveBridgeOriginForBundle(preferredWebAppUrl);
  if (bridgeOrigin) {
    root.file('bridge-config.json', `${JSON.stringify({ webAppUrl: bridgeOrigin }, null, 2)}\n`);
  }

  const modulesFolder = root.folder('modules');
  if (!modulesFolder) {
    throw new Error('Failed to initialize pc-agent/modules folder.');
  }
  modulesFolder.file('discordSelfListener.js', discordSelfListenerJsRaw);
  modulesFolder.file('localDb.js', localDbJsRaw);
  modulesFolder.file('pcControl.js', pcControlJsRaw);
  modulesFolder.file('githubUpdater.js', githubUpdaterJsRaw);

  const publicFolder = root.folder('public');
  if (!publicFolder) {
    throw new Error('Failed to initialize pc-agent/public folder.');
  }
  publicFolder.file('index.html', publicIndexHtmlRaw);

  const distFiles = await fetchCompiledWebDistFiles(bridgeOrigin);
  if (distFiles.length > 0) {
    const appFolder = publicFolder.folder('app');
    if (appFolder) {
      for (const f of distFiles) {
        if (f.encoding === 'base64') {
          appFolder.file(f.path, f.content, { base64: true });
        } else {
          appFolder.file(f.path, f.content);
        }
      }
    }
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  saveAs(blob, `pc-agent-v${AGENT_VERSION}.zip`);
}
