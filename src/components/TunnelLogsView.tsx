import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  HardDrive,
  Laptop,
  Power,
  QrCode,
  Radio,
  RefreshCw,
  Terminal,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { ConnectionStatus, DiscordListenerStatus, PcPlaybackState } from '../types/chat';

interface TunnelLogsViewProps {
  status: ConnectionStatus;
  tunnelUrl: string;
  agentBaseUrl: string;
  pcState: PcPlaybackState;
  connectedAgentVersion?: string;
  bundledAgentVersion: string;
  updateAvailable: boolean;
  needsRestart: boolean;
  restartReason: string | null;
  isSyncingAgent: boolean;
  onSyncAgent: () => Promise<void>;
  isClearingCache: boolean;
  onClearCache: () => Promise<void>;
  isAudioAutoplayBlocked: boolean;
  isLocalAudioHost: boolean;
  localAgentOffline?: boolean;
  agentPort?: number;
  isRestartingLocalAgent?: boolean;
  onRestartLocalAgent?: () => Promise<void> | void;
  discordStatus?: DiscordListenerStatus;
  onUnlockAudio: () => Promise<void>;
  onBackToWorkspace: () => void;
  onOpenSettings: () => void;
}

function formatLogTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '--:--:--';
  }
}

export function TunnelLogsView({
  status,
  tunnelUrl,
  agentBaseUrl,
  pcState,
  connectedAgentVersion,
  bundledAgentVersion,
  updateAvailable,
  needsRestart,
  restartReason,
  isSyncingAgent,
  onSyncAgent,
  isClearingCache,
  onClearCache,
  isAudioAutoplayBlocked,
  isLocalAudioHost,
  localAgentOffline = false,
  agentPort = 3001,
  isRestartingLocalAgent = false,
  onRestartLocalAgent,
  discordStatus,
  onUnlockAudio,
  onBackToWorkspace,
  onOpenSettings,
}: TunnelLogsViewProps) {
  const [copied, setCopied] = useState(false);
  const [togglingStartup, setTogglingStartup] = useState(false);
  const [startupNotice, setStartupNotice] = useState<string | null>(null);
  const [localAutoStart, setLocalAutoStart] = useState<boolean | null>(null);

  const isConnected = status === 'connected';
  const effectiveTunnelUrl = pcState.tunnelUrl || tunnelUrl || '';
  const effectiveAutoStart =
    localAutoStart !== null ? localAutoStart : Boolean(pcState.autoStartEnabled);
  const baseForAgentHttp = isConnected
    ? (agentBaseUrl || effectiveTunnelUrl || '').replace(/\/+$/, '')
    : '';
  const qrSrc =
    isConnected && baseForAgentHttp && effectiveTunnelUrl
      ? `${baseForAgentHttp}/api/qr?t=${encodeURIComponent(effectiveTunnelUrl)}`
      : '';
  const legacyTunnelUrl = baseForAgentHttp ? `${baseForAgentHttp}/tunnel?pinned=1` : '/tunnel?pinned=1';

  const handleCopyTunnel = async () => {
    if (!effectiveTunnelUrl) return;
    try {
      await navigator.clipboard.writeText(effectiveTunnelUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggleStartup = async (next: boolean) => {
    if (!baseForAgentHttp) return;
    setTogglingStartup(true);
    setStartupNotice(null);
    try {
      const resp = await fetch(`${baseForAgentHttp}/api/startup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        autoStartEnabled?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Could not update Windows startup setting.');
      }
      setLocalAutoStart(Boolean(data.autoStartEnabled));
      setStartupNotice(
        data.autoStartEnabled
          ? 'Windows startup enabled (runs silently in tray).'
          : 'Windows startup disabled.',
      );
    } catch (err) {
      setStartupNotice(err instanceof Error ? err.message : 'Failed to update startup.');
    } finally {
      setTogglingStartup(false);
    }
  };

  const logs = Array.isArray(pcState.logs) ? pcState.logs : [];
  const cfLogs = Array.isArray(pcState.cloudflaredLogs) ? pcState.cloudflaredLogs : [];
  const cacheStats = pcState.cacheStats;

  return (
    <div className="aria-scroll flex-1 overflow-y-auto px-4 py-5 lg:px-6">
      <div className="mx-auto max-w-[1160px] space-y-5">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1328] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-400/50 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Workspace</span>
            </button>
            <div>
              <h1 className="flex items-center gap-2 text-base font-bold text-slate-100">
                <Terminal className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <span>Tunnel &amp; Logs</span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Cloudflare Quick Tunnel, PC audio host status, Windows startup, and live executor output
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isConnected ? (
              updateAvailable || needsRestart ? (
                <button
                  type="button"
                  disabled={isSyncingAgent}
                  onClick={() => void onSyncAgent()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isSyncingAgent ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isSyncingAgent
                      ? 'Updating & Restarting...'
                      : `Update & Restart (v${bundledAgentVersion})`}
                  </span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs text-emerald-200">
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Agent v{connectedAgentVersion || bundledAgentVersion} · Up to date</span>
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1328] px-3 py-1.5 font-mono text-xs text-slate-400">
                Agent Offline
              </span>
            )}

            <a
              href={legacyTunnelUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1328] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-sky-400/45 hover:text-white transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Legacy Setup</span>
            </a>

            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              <span>All Settings</span>
            </button>
          </div>
        </div>

        {/* Version Update Banner */}
        {isConnected && (updateAvailable || needsRestart) && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/45 bg-amber-500/12 px-4 py-3 text-xs text-amber-100"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div>
                <span className="mr-2 rounded border border-amber-400/50 bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-200">
                  Update Available
                </span>
                <span>
                  {restartReason ||
                    `Running Aria Agent v${connectedAgentVersion || 'legacy'} — latest bundle is v${bundledAgentVersion}.`}
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={isSyncingAgent}
              onClick={() => void onSyncAgent()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncingAgent ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isSyncingAgent ? 'Restarting...' : 'Update & Restart'}</span>
            </button>
          </div>
        )}

        {/* Local Browser Audio Autoplay Unlock Banner */}
        {isLocalAudioHost && isAudioAutoplayBlocked && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/45 bg-sky-500/15 px-4 py-3 text-xs text-sky-100">
            <div className="flex items-center gap-2.5">
              <Volume2 className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <span>
                Autoplay was paused by browser policy. Click once to unlock PC speaker playback in this window.
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onUnlockAudio()}
              className="rounded-lg bg-sky-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-300 cursor-pointer"
            >
              Click to Unlock Audio
            </button>
          </div>
        )}

        {/* Tunnel + Quick Controls Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Cloudflare Quick Tunnel & QR */}
          <section className="aria-glass-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Cloudflare Quick Tunnel URL
              </span>
              <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[11px] text-sky-200 tabular-nums">
                {pcState.connectedWebClients || 0} Web Connected
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-white p-1.5">
                {qrSrc && effectiveTunnelUrl ? (
                  <img
                    src={qrSrc}
                    alt="Tunnel QR Code"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-500 text-[10px]">
                    <QrCode className="h-6 w-6" aria-hidden="true" />
                    <span>No QR</span>
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-2.5 w-full">
                <div className="break-all rounded-xl border border-white/10 bg-[#080C1B] px-3 py-2 font-mono text-xs text-sky-200">
                  {effectiveTunnelUrl || (isConnected ? 'Starting cloudflared tunnel...' : 'Connect to Aria Agent to view tunnel URL')}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!effectiveTunnelUrl}
                    onClick={() => void handleCopyTunnel()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Tunnel URL</span>
                      </>
                    )}
                  </button>
                  <span className="font-mono text-[11px] text-slate-400">
                    {isLocalAudioHost ? 'Audio Host: Active in this window' : 'Remote Controller'}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Windows Autostart & Cache */}
          <section className="aria-glass-card rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#090E1F]/80 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <Power className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  <span>Start Aria with Windows</span>
                </p>
                <p className="text-[11px] text-slate-400">
                  Runs silently in your System Tray when Windows boots
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  disabled={!isConnected || togglingStartup}
                  checked={effectiveAutoStart}
                  onChange={(e) => void handleToggleStartup(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer disabled:opacity-50"
                />
                <span>{effectiveAutoStart ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>
            {startupNotice && (
              <p className="text-[11px] text-sky-200 px-1">{startupNotice}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#090E1F]/80 px-3.5 py-2.5">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <HardDrive className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Local Audio Cache</span>
                </p>
                <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {cacheStats
                    ? `${cacheStats.fileCount} files · ${cacheStats.totalMb} MB · ${cacheStats.cacheHitCount} hits`
                    : '0 files · 0 MB'}
                </p>
              </div>
              <button
                type="button"
                disabled={!isConnected || isClearingCache}
                onClick={() => void onClearCache()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0C1226] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-red-400/45 hover:text-red-200 disabled:opacity-45 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isClearingCache ? 'Clearing...' : 'Clear Cache'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span className="inline-flex items-center gap-1.5">
                <Laptop className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>
                  Running: <strong className="font-mono text-slate-200">v{connectedAgentVersion || '—'}</strong> · Bundle:{' '}
                  <strong className="font-mono text-sky-300">v{bundledAgentVersion}</strong>
                </span>
              </span>
              {pcState.health && (
                <span className="font-mono tabular-nums">
                  Hits {pcState.health.cacheHitCount ?? 0} · Retries {pcState.health.pendingRetries ?? 0}
                </span>
              )}
            </div>
          </section>
        </div>

        {/* Live Discord Cache & Sync Diagnostics + Local Agent Status */}
        <section className="aria-glass-card rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Discord Cache &amp; Sync Diagnostics
            </h2>
            <div className="flex items-center gap-2">
              {localAgentOffline && (
                <>
                  <span className="rounded-lg border border-red-400/40 bg-red-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-red-200">
                    Local agent offline ({agentPort})
                  </span>
                  {onRestartLocalAgent && (
                    <button
                      type="button"
                      disabled={isRestartingLocalAgent}
                      onClick={() => void onRestartLocalAgent()}
                      className="rounded-lg bg-red-500/85 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-400 disabled:opacity-50 cursor-pointer"
                    >
                      {isRestartingLocalAgent ? 'Restarting...' : 'Restart Agent'}
                    </button>
                  )}
                </>
              )}
              <span
                className={`rounded-lg border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  discordStatus?.connected
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : discordStatus?.connecting
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      : 'border-white/15 bg-white/5 text-slate-300'
                }`}
              >
                {discordStatus?.connected
                  ? 'Gateway Ready'
                  : discordStatus?.connecting
                    ? 'Connecting...'
                    : discordStatus?.state || 'Disconnected'}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-mono text-xs">
            <div className="rounded-xl border border-white/10 bg-[#080C1B] px-3 py-2">
              <div className="text-[10px] text-slate-500">Cached Friends</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-100 tabular-nums">
                {discordStatus?.cachedFriends ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080C1B] px-3 py-2">
              <div className="text-[10px] text-slate-500">Cached Guilds</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-100 tabular-nums">
                {discordStatus?.cachedGuilds ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080C1B] px-3 py-2">
              <div className="text-[10px] text-slate-500">Live / Cached Presence</div>
              <div className="mt-0.5 text-sm font-semibold text-sky-200 tabular-nums">
                {discordStatus?.livePresenceCount ?? 0} / {discordStatus?.cachedPresenceCount ?? 0}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080C1B] px-3 py-2">
              <div className="text-[10px] text-slate-500">Last Presence Sync</div>
              <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-200 tabular-nums">
                {discordStatus?.lastPresenceUpdateAt
                  ? formatLogTime(discordStatus.lastPresenceUpdateAt)
                  : 'Never'}
              </div>
            </div>
          </div>
          {(discordStatus?.lastError || discordStatus?.errorCode) && (
            <p className="rounded-lg border border-red-400/25 bg-red-950/35 px-3 py-1.5 font-mono text-[11px] text-red-200">
              {discordStatus.errorCode ? `[${discordStatus.errorCode}] ` : ''}
              {discordStatus.lastError || 'Discord sync error'}
            </p>
          )}
        </section>

        {/* Live Logs Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="aria-glass-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Aria Executor Activity
              </h2>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {logs.length} entries
              </span>
            </div>
            <div className="aria-scroll h-72 overflow-y-auto rounded-xl border border-white/10 bg-[#060914] p-3 font-mono text-[11px] leading-relaxed text-slate-300 space-y-1">
              {logs.length === 0 ? (
                <p className="text-slate-500">No executor activity recorded yet.</p>
              ) : (
                logs.slice(-60).map((entry, idx) => (
                  <div key={`${entry.timestamp}_${idx}`} className="break-words">
                    <span className="mr-2 text-slate-500">
                      [{formatLogTime(entry.timestamp)}]
                    </span>
                    <span>{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="aria-glass-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Cloudflared Tunnel Output
              </h2>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {cfLogs.length} lines
              </span>
            </div>
            <div className="aria-scroll h-72 overflow-y-auto rounded-xl border border-white/10 bg-[#060914] p-3 font-mono text-[11px] leading-relaxed text-slate-300 space-y-1">
              {cfLogs.length === 0 ? (
                <p className="text-slate-500">Waiting for cloudflared tunnel output...</p>
              ) : (
                cfLogs.slice(-60).map((line, idx) => (
                  <div key={`${idx}_${line.slice(0, 12)}`} className="break-all">
                    {line}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
