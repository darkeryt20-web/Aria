import { useState } from 'react';
import {
  Download,
  Check,
  Copy,
  FileCode2,
  FolderArchive,
  Terminal,
  RefreshCw,
  AlertCircle,
  Trash2,
  Puzzle,
} from 'lucide-react';
import { AGENT_FILES } from '../utils/pcAgentBundle';
import type { CacheStats, PcHealthMetrics, PcLogEntry } from '../types/chat';

export interface SyncNotice {
  type: 'info' | 'success' | 'error';
  text: string;
}

interface AgentSetupPanelProps {
  onDownload: () => Promise<void>;
  isDownloading: boolean;
  downloadComplete: boolean;
  isConnected: boolean;
  connectedAgentVersion?: string;
  bundledAgentVersion: string;
  updateAvailable: boolean;
  needsRestart?: boolean;
  restartReason?: string | null;
  pcLogs: PcLogEntry[];
  cacheStats?: CacheStats;
  pcHealth?: PcHealthMetrics;
  offlineMode?: boolean;
  onClearCache: () => Promise<void>;
  isClearingCache: boolean;
  onSyncAgent: () => Promise<void>;
  isSyncingAgent: boolean;
  syncNotice: SyncNotice | null;
  onDownloadExtension?: () => Promise<void>;
  isDownloadingExtension?: boolean;
  extensionDownloadComplete?: boolean;
}

function formatLogTime(isoString: string): string {
  try {
    return new Date(isoString).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function AgentSetupPanel({
  onDownload,
  isDownloading,
  downloadComplete,
  isConnected,
  connectedAgentVersion,
  bundledAgentVersion,
  updateAvailable,
  needsRestart = false,
  restartReason = null,
  pcLogs,
  cacheStats,
  pcHealth,
  offlineMode = false,
  onClearCache,
  isClearingCache,
  onSyncAgent,
  isSyncingAgent,
  syncNotice,
  onDownloadExtension,
  isDownloadingExtension = false,
  extensionDownloadComplete = false,
}: AgentSetupPanelProps) {
  const [activeTab, setActiveTab] = useState<'guide' | 'logs' | 'files'>('guide');
  const [selectedFilePath, setSelectedFilePath] = useState<string>(
    AGENT_FILES[0].path,
  );
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);

  const selectedFile =
    AGENT_FILES.find((f) => f.path === selectedFilePath) ?? AGENT_FILES[0];

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopiedPath(selectedFile.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <aside
      id="agent-setup"
      aria-labelledby="agent-setup-heading"
      className="flex flex-col rounded-xl border border-slate-800 bg-[#111827] p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id="agent-setup-heading"
            className="text-base font-semibold tracking-tight text-slate-50"
          >
            Aria PC Agent
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Download once. Starts silently with Windows in your System Tray while all AI logic updates directly on the web.
          </p>
        </div>
        <FolderArchive
          className="h-5 w-5 shrink-0 text-slate-400"
          aria-hidden="true"
        />
      </div>

      <button
        type="button"
        onClick={onDownload}
        disabled={isDownloading}
        className="mt-5 inline-flex w-full items-center justify-center gap-2.5 rounded-lg bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        {downloadComplete ? (
          <>
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Downloaded pc-agent.zip</span>
          </>
        ) : (
          <>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {isDownloading
                ? 'Generating Archive...'
                : 'Download PC Backend (.zip)'}
            </span>
          </>
        )}
      </button>

      {onDownloadExtension && (
        <button
          type="button"
          onClick={() => void onDownloadExtension()}
          disabled={isDownloadingExtension}
          className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-indigo-400/45 bg-indigo-500/15 px-4 py-2.5 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/25 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
        >
          {extensionDownloadComplete ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              <span>Downloaded Extension</span>
            </>
          ) : (
            <>
              <Puzzle className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
              <span>
                {isDownloadingExtension
                  ? 'Packaging Extension...'
                  : 'Download Extension (.zip)'}
              </span>
            </>
          )}
        </button>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-slate-400">
            Bundle <span className="font-mono text-slate-200">v{bundledAgentVersion}</span>
          </span>
          {isConnected && updateAvailable && (
            <span className="rounded-md border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 whitespace-nowrap">
              Update Available
            </span>
          )}
          {isConnected && needsRestart && !updateAvailable && (
            <span className="rounded-md border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 whitespace-nowrap">
              Restart required
            </span>
          )}
        </div>
        {isConnected ? (
          updateAvailable ? (
            <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-300 whitespace-nowrap">
              PC {connectedAgentVersion ? `v${connectedAgentVersion}` : 'legacy'} → v{bundledAgentVersion}
            </span>
          ) : (
            <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300 whitespace-nowrap">
              PC v{connectedAgentVersion} · Up to date
            </span>
          )
        ) : (
          <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
            Tray + Auto-Tunnel
          </span>
        )}
      </div>

      {isConnected && (needsRestart || updateAvailable) && (
        <p className="mt-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 leading-snug">
          {restartReason ||
            (updateAvailable
              ? `Update available: Aria Agent v${bundledAgentVersion} (current: v${connectedAgentVersion || 'legacy'})`
              : 'Agent updated — restart required to apply changes.')}
        </p>
      )}

      <button
        type="button"
        onClick={() => setConfirmSyncOpen((prev) => !prev)}
        disabled={!isConnected || isSyncingAgent}
        className={`mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
          updateAvailable || needsRestart
            ? 'border-amber-500/50 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 hover:text-amber-100'
            : 'border-slate-700/80 bg-[#090E1A] text-slate-200 hover:border-sky-500/50 hover:text-white'
        }`}
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${isSyncingAgent ? 'animate-spin text-sky-400' : ''}`}
          aria-hidden="true"
        />
        <span>
          {isSyncingAgent
            ? 'Syncing & Restarting Aria Agent...'
            : updateAvailable
              ? `Update & Restart Aria Agent (v${bundledAgentVersion})`
              : 'Sync & Restart Aria Agent'}
        </span>
      </button>

      {confirmSyncOpen && isConnected && !isSyncingAgent && (
        <div className="mt-3 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100">
          <p className="leading-relaxed">
            This will back up existing files under <code className="font-mono text-amber-200">./backups/</code>, update Aria Agent files while preserving your Windows startup setting, and restart port 3001 with your Cloudflare Tunnel active.
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirmSyncOpen(false);
                void onSyncAgent();
              }}
              className="rounded-md bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              Confirm Sync &amp; Restart
            </button>
            <button
              type="button"
              onClick={() => setConfirmSyncOpen(false)}
              className="rounded-md border border-slate-700 bg-[#090E1A] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {syncNotice && (
        <div
          role={syncNotice.type === 'error' ? 'alert' : 'status'}
          className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-relaxed ${
            syncNotice.type === 'error'
              ? 'border-red-500/35 bg-red-500/10 text-red-200'
              : syncNotice.type === 'success'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-sky-500/35 bg-sky-500/10 text-sky-200'
          }`}
        >
          {syncNotice.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
          ) : syncNotice.type === 'success' ? (
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
          ) : (
            <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-sky-400" aria-hidden="true" />
          )}
          <span>{syncNotice.text}</span>
        </div>
      )}

      {isConnected && (
        <div
          aria-label="PC Executor Health"
          className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-[#090E1A] p-3 text-xs"
        >
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-500">PC Network</span>
            <span
              className={`font-semibold ${
                offlineMode || pcHealth?.offlineMode
                  ? 'text-amber-300'
                  : 'text-emerald-400'
              }`}
            >
              {offlineMode || pcHealth?.offlineMode ? 'Offline (Cached)' : 'Online'}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-500">Cache Hits</span>
            <span className="font-mono font-semibold text-slate-200 tabular-nums">
              {pcHealth?.cacheHitCount ?? cacheStats?.cacheHitCount ?? 0}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-500">Cache Used</span>
            <span className="font-mono font-semibold text-slate-200 tabular-nums">
              {pcHealth?.cacheMbUsed ?? cacheStats?.totalMb ?? 0} MB
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] text-slate-500">Pending Retries</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                (pcHealth?.pendingRetries ?? 0) > 0
                  ? 'text-amber-300'
                  : 'text-slate-300'
              }`}
            >
              {pcHealth?.pendingRetries ?? 0}
            </span>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <span>Node.js 18+</span>
        <span aria-hidden="true">·</span>
        <span>yt-dlp + cloudflared</span>
        <span aria-hidden="true">·</span>
        <span>Port 3001</span>
      </div>

      <div id="how-it-works" className="mt-6 border-t border-slate-800 pt-5">
        <div
          role="tablist"
          aria-label="PC Executor details"
          className="grid grid-cols-3 gap-1 rounded-lg bg-[#090E1A] p-1 border border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'guide'}
            onClick={() => setActiveTab('guide')}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'guide'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            3-Step Setup
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'logs'}
            onClick={() => setActiveTab('logs')}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            PC Logs ({pcLogs.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'files'}
            onClick={() => setActiveTab('files')}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'files'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Files ({AGENT_FILES.length})
          </button>
        </div>

        {activeTab === 'guide' && (
          <ol className="mt-5 space-y-4 text-sm">
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-[#090E1A] font-mono text-xs font-semibold text-sky-400 tabular-nums">
                1
              </span>
              <div className="min-w-0">
                <p className="font-medium text-slate-100">
                  Download &amp; Extract <code className="font-mono text-slate-300">pc-agent.zip</code>
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                  Unzip into any folder on your Windows PC. You only need to do this once.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-[#090E1A] font-mono text-xs font-semibold text-sky-400 tabular-nums">
                2
              </span>
              <div className="min-w-0">
                <p className="font-medium text-slate-100">
                  Double-click <code className="font-mono text-sky-300">start.bat</code>
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                  Installs dependencies, registers silent Windows boot auto-start, launches Aria Agent in the System Tray with <code className="font-mono text-slate-300">cloudflared.exe</code>, and opens the setup window.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-[#090E1A] font-mono text-xs font-semibold text-sky-400 tabular-nums">
                3
              </span>
              <div className="min-w-0">
                <p className="font-medium text-slate-100">
                  Copy Tunnel URL &amp; talk to Aria
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                  Use <code className="font-mono text-slate-300">Copy Tunnel URL</code> from the setup window or tray icon anytime, connect above, and control music or import playlists.
                </p>
              </div>
            </li>
          </ol>
        )}

        {activeTab === 'logs' && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2.5">
              <div className="text-xs">
                <span className="text-slate-400">Audio Cache: </span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {cacheStats?.fileCount ?? 0}{' '}
                  {(cacheStats?.fileCount ?? 0) === 1 ? 'file' : 'files'} ·{' '}
                  {cacheStats?.totalMb ?? 0} MB
                </span>
              </div>
              <button
                type="button"
                onClick={() => void onClearCache()}
                disabled={!isConnected || isClearingCache}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#111827] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-red-500/40 hover:text-red-200 transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isClearingCache
                    ? 'Clearing...'
                    : 'Clear Cache (Keep Queue/Current)'}
                </span>
              </button>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#090E1A] p-3">
              {pcLogs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Terminal className="h-5 w-5 text-slate-500" aria-hidden="true" />
                  <p className="mt-2 text-xs text-slate-400">
                    {isConnected
                      ? 'No PC executor events recorded yet.'
                      : 'Connect to your PC Agent to stream live executor logs.'}
                  </p>
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto space-y-1.5 font-mono text-xs">
                  {pcLogs.map((entry) => (
                    <div key={entry.id} className="leading-relaxed text-slate-300 break-words">
                      <span className="text-slate-500 tabular-nums mr-2">
                        [{formatLogTime(entry.timestamp)}]
                      </span>
                      <span>{entry.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'files' && (
          <div className="mt-4">
            <div className="flex flex-wrap gap-1.5">
              {AGENT_FILES.map((file) => {
                const isActive = file.path === selectedFile.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedFilePath(file.path)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'border-sky-500/50 bg-sky-500/10 text-sky-300'
                        : 'border-slate-800 bg-[#090E1A] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FileCode2 className="h-3 w-3" aria-hidden="true" />
                    <span>{file.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 overflow-hidden rounded-lg border border-slate-800 bg-[#090E1A]">
              <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
                <span className="font-mono text-xs text-slate-400 truncate">
                  {selectedFile.path}
                </span>
                <button
                  type="button"
                  onClick={handleCopyFile}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedPath === selectedFile.path ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-64 overflow-auto p-3 font-mono text-xs leading-relaxed text-slate-300">
                <code>{selectedFile.content}</code>
              </pre>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
