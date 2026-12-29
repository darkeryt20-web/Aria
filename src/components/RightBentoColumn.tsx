import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Music2,
  Plus,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Square,
  Shuffle,
  Repeat,
  Volume2,
  VolumeX,
  X,
  Loader2,
  RotateCcw,
  AlertTriangle,
  WifiOff,
  Radio,
  Trash2,
  Link2,
  HardDriveDownload,
  ChevronDown,
  ChevronUp,
  Bell,
  BellOff,
} from 'lucide-react';
import type {
  AuthVaultStatus,
  ConnectionStatus,
  DiscordListenerStatus,
  PcPlaybackState,
  QueueItem,
  SkippedTrackEntry,
} from '../types/chat';

interface RightBentoColumnProps {
  status: ConnectionStatus;
  tunnelUrl: string;
  tunnelOffline?: boolean;
  localAgentOffline?: boolean;
  agentPort?: number;
  isRestartingLocalAgent?: boolean;
  onRestartLocalAgent?: () => void;
  pcState: PcPlaybackState;
  latencyMs: number | null;
  updateAvailable: boolean;
  repeatEnabled: boolean;
  isDuckingMusic?: boolean;
  announceSkipped: boolean;
  onToggleAnnounceSkipped: () => void;
  onToggleRepeat: () => void;
  onShuffleQueue: () => void;
  onPlayPause: () => void;
  onStop: () => void;
  onSkip: () => void;
  onCancelDownload: () => void;
  onVolumeChange: (level: number) => void;
  onClearQueue: () => void;
  onRemoveQueueItem: (requestId: string) => void;
  onRetryActive: () => void;
  onRetryQueueItem: (requestId: string) => void;
  onToggleAutoCacheAll: (enabled: boolean) => void;
  onToggleDownloadsPaused: (paused: boolean) => void;
  onRetrySkippedTrack: (id: string) => void;
  onDismissSkippedTrack: (id: string) => void;
  onDismissAllSkipped: () => void;
  onQuickAddTrack: (
    queryOrUrl: string,
    mode: 'replace' | 'queue_end',
  ) => void;
  onOpenAgentControls: () => void;
  discordStatus?: DiscordListenerStatus;
  authVault?: AuthVaultStatus;
  isTogglingDiscord?: boolean;
  onToggleDiscordConnect?: () => void;
}

const WAVEFORM_BARS = [
  24, 38, 54, 42, 68, 86, 46, 74, 92, 62, 48, 82, 95, 58, 72, 44, 66, 88, 52,
  78, 94, 64, 46, 70, 84, 50, 62, 76, 40, 56, 72, 48, 60, 42, 34, 28,
];

function formatDuration(seconds: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getHostnameLabel(url: string): string {
  if (!url) return 'Cloudflare Tunnel';
  try {
    return new URL(url).hostname;
  } catch {
    return 'Cloudflare Tunnel';
  }
}

function formatSkippedTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function RightBentoColumn({
  status,
  tunnelUrl,
  tunnelOffline = false,
  localAgentOffline = false,
  agentPort = 3001,
  isRestartingLocalAgent = false,
  onRestartLocalAgent,
  pcState,
  latencyMs,
  updateAvailable,
  repeatEnabled,
  isDuckingMusic = false,
  announceSkipped,
  onToggleAnnounceSkipped,
  onToggleRepeat,
  onShuffleQueue,
  onPlayPause,
  onStop,
  onSkip,
  onCancelDownload,
  onVolumeChange,
  onClearQueue,
  onRemoveQueueItem,
  onRetryActive,
  onRetryQueueItem,
  onToggleAutoCacheAll,
  onToggleDownloadsPaused,
  onRetrySkippedTrack,
  onDismissSkippedTrack,
  onDismissAllSkipped,
  onQuickAddTrack,
  onOpenAgentControls,
  discordStatus,
  authVault,
  isTogglingDiscord = false,
  onToggleDiscordConnect,
}: RightBentoColumnProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [skippedOpen, setSkippedOpen] = useState(false);
  const [addInput, setAddInput] = useState('');
  const [prevVol, setPrevVol] = useState(80);

  useEffect(() => {
    setImgFailed(false);
  }, [pcState.thumbnail, pcState.activeRequestId]);

  const isConnected = status === 'connected';
  const isOffline = Boolean(pcState.offlineMode || pcState.isOnline === false);
  const isSearching = pcState.state === 'Searching';
  const isDownloading = pcState.state === 'Downloading';
  const isRetrying = pcState.stage === 'retrying';
  const isOfflineWaiting = pcState.stage === 'offline_waiting';
  const isBusy = isSearching || isDownloading;
  const isPlaying = pcState.state === 'Playing';
  const isActionableNotice =
    pcState.errorCode === 'AUDIO_AUTOPLAY_BLOCKED' ||
    pcState.errorCode === 'NETWORK_OFFLINE';
  const hasTrack = Boolean(
    pcState.audioUrl || pcState.title || pcState.query || (isBusy && pcState.activeRequestId),
  );

  const queue = pcState.queue ?? [];
  const nextUpItem: QueueItem | null = queue.length > 0 ? queue[0] : null;
  const upcomingItems: QueueItem[] = queue.length > 1 ? queue.slice(1) : [];

  const duration = pcState.duration || 0;
  const position = pcState.position || 0;
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (position / duration) * 100)) : 0;

  const cacheHits =
    pcState.health?.cacheHitCount ?? pcState.cacheStats?.cacheHitCount ?? 0;
  const cacheMb =
    pcState.health?.cacheMbUsed ?? pcState.cacheStats?.totalMb ?? 0;

  const nowPlayingLabel = isRetrying
    ? `Retrying (${pcState.retryCount ?? 1}/${pcState.maxRetries ?? 3})`
    : isOfflineWaiting
      ? 'Waiting for Network'
      : isDownloading && pcState.stage === 'ready_to_play'
        ? 'Ready'
        : isDownloading && pcState.stage === 'cached'
          ? 'Cached'
          : isDownloading
            ? `Downloading (${pcState.downloadProgress ?? 0}%)`
            : isPlaying
              ? 'Now Playing'
              : pcState.state === 'Error' && !isActionableNotice
                ? 'Idle'
                : pcState.state;

  const handleQuickAddSubmit = (
    e: FormEvent,
    mode: 'replace' | 'queue_end' = 'queue_end',
  ) => {
    e.preventDefault();
    const trimmed = addInput.trim();
    if (!trimmed) return;
    onQuickAddTrack(trimmed, mode);
    setAddInput('');
    setAddOpen(false);
  };

  const skippedTracks: SkippedTrackEntry[] = pcState.skippedTracks ?? [];
  const autoCacheAll = pcState.autoCacheAll !== false;
  const downloadsPaused = Boolean(pcState.downloadsPaused);
  const cacheProgress = pcState.cacheProgress ?? {
    total: queue.length,
    cached: queue.filter((q) => q.status === 'ready_in_cache' || q.cached).length,
    downloading: queue.filter((q) => q.status === 'downloading' || q.status === 'retrying').length,
    queued: queue.filter((q) => !q.status || q.status === 'queued').length,
    waitingForNetwork: queue.filter((q) => q.status === 'waiting_for_network').length,
    failed: queue.filter((q) => q.status === 'failed' || q.status === 'error').length,
    skippedFailed: skippedTracks.length,
    isDraining: false,
    downloadsPaused,
    autoCacheAll,
  };
  const showCacheControls =
    isConnected && (cacheProgress.total > 0 || skippedTracks.length > 0 || !autoCacheAll || downloadsPaused);

  const renderQueueStatusBadge = (item: QueueItem) => {
    const st = item.status ?? 'queued';
    if (st === 'ready_in_cache') {
      return (
        <span className="text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
          Cached
        </span>
      );
    }
    if (st === 'downloading') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 tabular-nums whitespace-nowrap">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          <span>Downloading ({item.progress ?? 0}%)</span>
        </span>
      );
    }
    if (st === 'retrying') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 tabular-nums whitespace-nowrap">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          <span>
            Retrying ({item.retryCount ?? 1}/{item.maxRetries ?? 2})
          </span>
        </span>
      );
    }
    if (st === 'waiting_for_network') {
      return (
        <span
          title={item.error ?? 'Waiting for network'}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300 whitespace-nowrap"
        >
          <WifiOff className="h-3 w-3" aria-hidden="true" />
          <span>Waiting for Network</span>
        </span>
      );
    }
    if (st === 'failed' || st === 'error' || st === 'skipped_failed') {
      return (
        <button
          type="button"
          onClick={() => onRetryQueueItem(item.requestId)}
          disabled={!isConnected}
          title={item.error ?? 'Retry item'}
          className="inline-flex items-center gap-1 rounded border border-red-400/40 bg-red-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-red-200 hover:bg-red-500/25 cursor-pointer disabled:opacity-45"
        >
          <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
          <span>Retry</span>
        </button>
      );
    }
    return (
      <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
        Queued
      </span>
    );
  };

  return (
    <div className="flex h-full flex-col gap-3.5 min-h-0">
      {/* Top Agent Status Card */}
      <div className="aria-glass-card rounded-2xl px-4 py-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onOpenAgentControls}
            className="group flex flex-1 items-center gap-3 min-w-0 text-left cursor-pointer"
          >
            <div
              className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
                isConnected
                  ? isOffline
                    ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                    : 'border-violet-400/45 bg-violet-500/15 text-violet-300 shadow-[0_0_20px_-4px_rgba(139,92,246,0.55)]'
                  : 'border-white/10 bg-[#0B1022] text-slate-400'
              }`}
            >
              <span
                className={`h-3.5 w-3.5 rounded-full ${
                  isConnected
                    ? isOffline
                      ? 'bg-amber-400'
                      : 'bg-gradient-to-tr from-sky-400 to-violet-400'
                    : status === 'connecting'
                      ? 'bg-amber-400'
                      : 'bg-slate-500'
                }`}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-100">
                  Agent Status
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    isConnected
                      ? isOffline
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                      : status === 'connecting'
                        ? 'text-amber-300'
                        : 'text-red-300'
                  }`}
                >
                  {isConnected
                    ? isOffline
                      ? 'Offline Mode'
                      : 'Active & Tunnelled'
                    : status === 'connecting'
                      ? 'Connecting...'
                      : localAgentOffline
                        ? `Local agent offline (${agentPort})`
                        : tunnelOffline
                          ? 'PC tunnel offline'
                          : 'Disconnected'}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Local Node · {getHostnameLabel(tunnelUrl)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                {latencyMs !== null ? `Latency: ${latencyMs}ms · ` : ''}
                Cache: {cacheMb} MB ({cacheHits} hits)
              </p>
            </div>
          </button>

          {localAgentOffline && onRestartLocalAgent ? (
            <button
              type="button"
              disabled={isRestartingLocalAgent}
              onClick={onRestartLocalAgent}
              className="rounded-lg bg-red-500/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-400 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRestartingLocalAgent ? 'Restarting...' : 'Restart Agent'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAgentControls}
              className="rounded-lg border border-white/10 bg-[#090D1E] px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-sky-400/50 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isConnected ? 'Setup' : 'Connect'}
            </button>
          )}
        </div>

        {/* Discord Connect Status & 1-Click Toggle */}
        {(() => {
          const dState = discordStatus?.state;
          const dConnected = isConnected && (dState === 'connected' || Boolean(discordStatus?.connected));
          const dConnecting = isConnected && !dConnected && (dState === 'connecting' || Boolean(discordStatus?.connecting));
          const dFailed =
            isConnected &&
            !dConnected &&
            !dConnecting &&
            (dState === 'auth_failed' || dState === 'error' || Boolean(discordStatus?.errorCode));

          const ytCount = authVault?.ytCookies.validCount ?? authVault?.ytCookies.cookieCount ?? 0;
          const ytStatus = authVault?.ytCookies.status ?? 'missing';
          const dcCookieCount =
            authVault?.discordCookies.validCount ?? authVault?.discordCookies.cookieCount ?? 0;
          const dcTokenPresent = Boolean(
            authVault?.discordToken.tokenPresent ?? authVault?.discordToken.status === 'saved',
          );
          const dcMasked = authVault?.discordToken.maskedToken ?? null;
          const hasAnyVaultData =
            ytStatus !== 'missing' ||
            authVault?.discordCookies.status !== 'missing' ||
            dcTokenPresent;

          return (
            <>
              <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      dConnected
                        ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                        : dConnecting
                          ? 'bg-amber-400 animate-pulse'
                          : dFailed
                            ? 'bg-red-400'
                            : 'bg-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">
                    Discord Connect
                  </span>
                  <span
                    title={discordStatus?.lastError || undefined}
                    className={`truncate text-[11px] font-medium ${
                      dConnected
                        ? 'text-emerald-300'
                        : dConnecting
                          ? 'text-amber-300'
                          : dFailed
                            ? 'text-red-300'
                            : 'text-slate-400'
                    }`}
                  >
                    {!isConnected
                      ? 'PC Offline'
                      : dConnected
                        ? discordStatus?.username
                          ? `Active · ${discordStatus.username}`
                          : 'Active'
                        : dConnecting
                          ? 'Connecting...'
                          : dState === 'auth_failed'
                            ? 'Auth Failed'
                            : dFailed
                              ? discordStatus?.statusText || 'Failed'
                              : discordStatus?.hasToken
                                ? 'Disconnected'
                                : 'Setup Token'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isTogglingDiscord || (!isConnected && !onToggleDiscordConnect)}
                  onClick={() => onToggleDiscordConnect?.()}
                  className={`rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 ${
                    !isConnected
                      ? 'border-white/10 bg-[#090D1E] text-slate-400 hover:text-slate-200'
                      : dFailed
                        ? 'border-red-400/50 bg-red-500/20 text-red-200 hover:bg-red-500/30'
                        : dConnected
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:border-red-400/45 hover:bg-red-500/15 hover:text-red-200'
                          : dConnecting
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                            : 'border-indigo-400/45 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                  }`}
                >
                  {!isConnected
                    ? 'Setup'
                    : isTogglingDiscord
                      ? 'Syncing...'
                      : dFailed
                        ? 'Retry'
                        : dConnected
                          ? 'Disconnect'
                          : dConnecting
                            ? 'Cancel'
                            : discordStatus?.hasToken
                              ? 'Connect'
                              : 'Configure'}
                </button>
              </div>

              {hasAnyVaultData && (
                <button
                  type="button"
                  onClick={onOpenAgentControls}
                  className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#090D1E]/75 px-2.5 py-1.5 text-left text-[10.5px] transition-colors hover:border-cyan-400/35 hover:bg-cyan-500/10 cursor-pointer"
                >
                  <span className="truncate text-slate-300">
                    <span
                      className={
                        ytStatus === 'saved'
                          ? 'text-emerald-300 font-medium'
                          : ytStatus === 'expired'
                            ? 'text-amber-300 font-medium'
                            : 'text-slate-400'
                      }
                    >
                      YT: {ytStatus === 'saved' ? `Saved (${ytCount})` : ytStatus === 'expired' ? 'Expired' : 'Missing'}
                    </span>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span
                      className={
                        dcTokenPresent
                          ? 'text-indigo-200 font-medium'
                          : dcCookieCount > 0
                            ? 'text-emerald-300 font-medium'
                            : 'text-slate-400'
                      }
                    >
                      DC:{' '}
                      {dcTokenPresent
                        ? dcMasked || 'Token Saved'
                        : dcCookieCount > 0
                          ? `${dcCookieCount} cookies`
                          : 'Missing'}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold text-cyan-300">
                    Details
                  </span>
                </button>
              )}
            </>
          );
        })()}
      </div>

      {/* Music Queue List Card */}
      <section
        id="now-playing"
        aria-label="Music Queue List and Now Playing"
        className="aria-glass-card flex flex-1 flex-col rounded-2xl overflow-hidden min-h-[460px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Music2 className="h-4 w-4 text-violet-300 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold tracking-tight text-slate-100 truncate">
              Music Queue List
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {queue.length > 0 && (
              <button
                type="button"
                onClick={onClearQueue}
                disabled={!isConnected}
                title="Clear upcoming queue"
                className="rounded-lg border border-white/10 bg-[#0A0E1F]/80 p-1.5 text-slate-400 hover:text-red-300 disabled:opacity-45 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0C1226]/90 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/50 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span>Add Track</span>
            </button>
          </div>
        </div>

        {/* Compact Full-Queue Cache Progress & Controls Bar */}
        {showCacheControls && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#090D1D]/75 px-3.5 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {cacheProgress.total > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium tabular-nums ${
                    downloadsPaused
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      : isOffline && cacheProgress.cached < cacheProgress.total
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                        : cacheProgress.cached >= cacheProgress.total
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                  }`}
                >
                  {!downloadsPaused &&
                  !isOffline &&
                  cacheProgress.cached < cacheProgress.total &&
                  (cacheProgress.downloading > 0 || cacheProgress.isDraining) ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <HardDriveDownload className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>
                    {downloadsPaused
                      ? `Paused ${cacheProgress.cached}/${cacheProgress.total}`
                      : isOffline && cacheProgress.cached < cacheProgress.total
                        ? `Offline ${cacheProgress.cached}/${cacheProgress.total}`
                        : cacheProgress.cached >= cacheProgress.total
                          ? `Cached ${cacheProgress.cached}/${cacheProgress.total}`
                          : `Caching ${cacheProgress.cached}/${cacheProgress.total}`}
                  </span>
                </span>
              )}

              {skippedTracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSkippedOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                >
                  <AlertTriangle className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  <span>Skipped ({skippedTracks.length})</span>
                  {skippedOpen ? (
                    <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleAutoCacheAll(!autoCacheAll)}
                aria-pressed={autoCacheAll}
                className={`rounded-md border px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                  autoCacheAll
                    ? 'border-violet-400/45 bg-violet-500/15 text-violet-200'
                    : 'border-white/10 bg-[#0D1326] text-slate-400 hover:text-slate-200'
                }`}
              >
                Auto-Cache All: {autoCacheAll ? 'ON' : 'OFF'}
              </button>

              {(cacheProgress.total > 0 || downloadsPaused) && (
                <button
                  type="button"
                  onClick={() => onToggleDownloadsPaused(!downloadsPaused)}
                  className={`rounded-md border px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                    downloadsPaused
                      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                      : 'border-white/10 bg-[#0D1326] text-slate-300 hover:border-amber-400/45 hover:text-amber-200'
                  }`}
                >
                  {downloadsPaused ? 'Resume Downloads' : 'Pause Downloads'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Expandable Skipped Tracks Report Drawer */}
        {skippedOpen && skippedTracks.length > 0 && (
          <div className="border-b border-white/10 bg-[#0C1022]/90 px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-amber-200">
                Skipped Downloads ({skippedTracks.length})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleAnnounceSkipped}
                  aria-pressed={announceSkipped}
                  title="Announce skipped background downloads via Aria Voice"
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium cursor-pointer ${
                    announceSkipped
                      ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                      : 'border-white/10 bg-[#070B16] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {announceSkipped ? (
                    <Bell className="h-2.5 w-2.5" aria-hidden="true" />
                  ) : (
                    <BellOff className="h-2.5 w-2.5" aria-hidden="true" />
                  )}
                  <span>Report Skipped: {announceSkipped ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDismissAllSkipped();
                    setSkippedOpen(false);
                  }}
                  className="rounded border border-white/10 bg-[#070B16] px-1.5 py-0.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  Dismiss All
                </button>
              </div>
            </div>

            <div className="aria-scroll max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
              {skippedTracks.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#070B17]/80 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-200">
                      {entry.title || entry.query}
                    </p>
                    <p className="truncate text-[10.5px] text-amber-200/85">
                      {entry.reason}
                      {entry.skippedAt ? ` · ${formatSkippedTime(entry.skippedAt)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRetrySkippedTrack(entry.id)}
                      disabled={!isConnected}
                      className="inline-flex items-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-45 cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismissSkippedTrack(entry.id)}
                      aria-label={`Dismiss ${entry.title || entry.query}`}
                      className="rounded p-0.5 text-slate-500 hover:text-red-300 cursor-pointer"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Add Track / Import Link Popover */}
        {addOpen && (
          <form
            onSubmit={(e) => handleQuickAddSubmit(e, 'queue_end')}
            className="border-b border-white/10 bg-[#080C1C]/90 px-4 py-3 space-y-2"
          >
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Link2 className="h-3 w-3 text-sky-400" aria-hidden="true" />
                <span>Song name or Apple Music / YouTube URL</span>
              </span>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close Add Track"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <input
              type="text"
              value={addInput}
              onChange={(e) => setAddInput(e.target.value)}
              placeholder='e.g. "Another Love" or Apple Music link'
              className="w-full rounded-xl border border-white/15 bg-black/25 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-400 focus:border-cyan-300/60 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!isConnected || !addInput.trim()}
                onClick={() => {
                  const v = addInput.trim();
                  if (!v) return;
                  onQuickAddTrack(v, 'replace');
                  setAddInput('');
                  setAddOpen(false);
                }}
                className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45 cursor-pointer"
              >
                Play Now
              </button>
              <button
                type="submit"
                disabled={!isConnected || !addInput.trim()}
                className="rounded-lg border border-white/15 bg-[#10162B] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/50 disabled:opacity-45 cursor-pointer"
              >
                Add to Queue
              </button>
            </div>
          </form>
        )}

        {/* Scrollable Now Playing + Queue */}
        <div className="aria-scroll flex-1 overflow-y-auto p-3.5 space-y-3">
          {/* Now Playing Hero Box */}
          <div className="aria-glass-inner rounded-2xl border-white/18 bg-gradient-to-br from-indigo-500/18 via-slate-900/45 to-cyan-500/12 p-3.5 space-y-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-gradient-to-br from-indigo-500/25 to-sky-500/20">
                {pcState.thumbnail && !imgFailed ? (
                  <img
                    src={pcState.thumbnail}
                    alt={pcState.title ? `${pcState.title} artwork` : 'Track art'}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Music2 className="h-5 w-5 text-sky-300" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span
                    className={`font-semibold ${
                      isPlaying
                        ? 'text-sky-300'
                        : isBusy || isActionableNotice
                          ? 'text-amber-300'
                          : 'text-slate-400'
                    }`}
                  >
                    {nowPlayingLabel}
                  </span>
                  {(pcState.cacheHit || pcState.cached) && (
                    <>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="font-medium text-emerald-300">
                        {pcState.cacheHit ? 'Cache Instant' : 'Cached'}
                      </span>
                    </>
                  )}
                  {isOffline && (
                    <>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="font-medium text-amber-300">Offline</span>
                    </>
                  )}
                  {isPlaying && pcState.volume === 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="font-medium text-amber-300">PC Muted</span>
                    </>
                  )}
                  {isDuckingMusic && (
                    <>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="font-medium text-sky-300">Voice Ducking</span>
                    </>
                  )}
                </div>

                <p className="mt-0.5 truncate text-sm font-semibold text-slate-50">
                  {pcState.title || pcState.query || (isBusy ? 'Loading track...' : 'No track playing')}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {pcState.query && pcState.query !== pcState.title
                    ? pcState.query
                    : hasTrack
                      ? isBusy && !pcState.audioUrl
                        ? 'Preparing audio stream...'
                        : 'YouTube Audio Stream'
                      : 'Ask Aria or click + Add Track'}
                </p>
              </div>

              {/* Play/Pause (or Cancel) & Skip */}
              <div className="flex items-center gap-1.5 shrink-0">
                {isBusy ? (
                  <button
                    type="button"
                    onClick={onCancelDownload}
                    disabled={!isConnected}
                    aria-label="Cancel download"
                    title="Cancel download"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 disabled:opacity-45 cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onPlayPause}
                    disabled={!isConnected || !pcState.audioUrl}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-sky-500 hover:text-slate-950 transition-colors disabled:opacity-35 cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onSkip}
                  disabled={!isConnected || (queue.length === 0 && !hasTrack && !isBusy)}
                  aria-label="Skip to next track"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-white/15 hover:text-white transition-colors disabled:opacity-35 cursor-pointer"
                >
                  <SkipForward className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Waveform Progress Visual */}
            <div className="space-y-1.5">
              <div
                className="flex h-7 items-center gap-[3px]"
                aria-hidden="true"
              >
                {WAVEFORM_BARS.map((heightPct, idx) => {
                  const barPct = ((idx + 1) / WAVEFORM_BARS.length) * 100;
                  const active = progressPct >= barPct - 2;
                  return (
                    <span
                      key={idx}
                      style={{ height: `${heightPct}%` }}
                      className={`flex-1 rounded-full transition-colors ${
                        active
                          ? 'bg-gradient-to-t from-sky-400 to-violet-400'
                          : 'bg-slate-600/45'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-violet-400 transition-[width] duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                <span>{formatDuration(position)}</span>
                <span>
                  {formatDuration(position)} / {formatDuration(duration)}
                </span>
              </div>
            </div>

            {/* Actionable Offline / Autoplay Unlock Notice Only */}
            {isActionableNotice && pcState.lastError && (
              <div
                role="status"
                className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-100 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="leading-snug">{pcState.lastError}</p>
                    {pcState.errorCode === 'AUDIO_AUTOPLAY_BLOCKED' && (
                      <p className="mt-1 text-amber-200/90">
                        Open Aria Agent from the Windows tray &amp; click &ldquo;Unlock Audio&rdquo;.
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onRetryActive}
                    disabled={!isConnected}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/20 px-2 py-1 font-semibold text-amber-100 hover:bg-amber-500/30 cursor-pointer disabled:opacity-45"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                  {queue.length > 0 && (
                    <button
                      type="button"
                      onClick={onSkip}
                      disabled={!isConnected}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#080C1C] px-2 py-1 font-semibold text-slate-200 hover:border-white/25 cursor-pointer disabled:opacity-45"
                    >
                      <SkipForward className="h-3 w-3" aria-hidden="true" />
                      <span>Skip</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Queue Stack: Next Up + Upcoming */}
          {queue.length === 0 ? (
            <div className="aria-glass-inner rounded-2xl p-5 text-center text-xs text-slate-400">
              Queue is empty. Add tracks above or ask Aria to queue songs.
            </div>
          ) : (
            <div className="space-y-2">
              {nextUpItem && (
                <div className="flex items-center justify-between gap-2.5 rounded-xl border border-sky-400/30 bg-[#121936]/80 px-3 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#080C1A]">
                      {nextUpItem.thumbnail ? (
                        <img
                          src={nextUpItem.thumbnail}
                          alt={nextUpItem.title || nextUpItem.query}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Music2 className="h-4 w-4 text-sky-300" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[10.5px] font-semibold text-sky-300">
                        Next Up
                      </span>
                      <p className="truncate text-xs font-semibold text-slate-100">
                        {nextUpItem.title || nextUpItem.query}
                      </p>
                      <p className="truncate text-[10.5px] text-slate-400">
                        {nextUpItem.duration
                          ? formatDuration(nextUpItem.duration)
                          : nextUpItem.query}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {renderQueueStatusBadge(nextUpItem)}
                    <button
                      type="button"
                      onClick={() => onRemoveQueueItem(nextUpItem.requestId)}
                      aria-label={`Remove ${nextUpItem.title || nextUpItem.query}`}
                      className="rounded p-1 text-slate-500 hover:text-red-300 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {upcomingItems.map((item) => {
                const displayTitle = item.title || item.query;
                return (
                  <div
                    key={item.requestId}
                    className="aria-glass-inner flex items-center justify-between gap-2.5 rounded-xl px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#080C1A]">
                        {item.thumbnail ? (
                          <img
                            src={item.thumbnail}
                            alt={displayTitle}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Music2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-medium text-slate-500">
                          Upcoming
                        </span>
                        <p className="truncate text-xs font-medium text-slate-200">
                          {displayTitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {renderQueueStatusBadge(item)}
                      <button
                        type="button"
                        onClick={() => onQuickAddTrack(item.query, 'replace')}
                        disabled={!isConnected}
                        title={`Play ${displayTitle} now`}
                        className="rounded p-1 text-slate-400 hover:text-sky-300 cursor-pointer disabled:opacity-40"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveQueueItem(item.requestId)}
                        aria-label={`Remove ${displayTitle}`}
                        className="rounded p-1 text-slate-500 hover:text-red-300 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Compact Footer Controls on Mobile/Tablet (Desktop uses BottomTransportDock) */}
        <div className="border-t border-white/10 bg-black/20 backdrop-blur-md px-3.5 py-2 space-y-2 lg:space-y-0">
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onStop}
                disabled={!isConnected || (!pcState.audioUrl && !isBusy)}
                title="Stop playback (strict stop, never auto-plays queue)"
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0F152B] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-red-400/50 hover:text-red-200 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                <span>Stop</span>
              </button>

              <button
                type="button"
                onClick={onShuffleQueue}
                disabled={!isConnected || queue.length < 2}
                title="Shuffle upcoming queue order"
                aria-label="Shuffle queue"
                className="rounded-lg border border-white/10 bg-[#0F152B] p-1.5 text-slate-300 hover:border-sky-400/50 hover:text-white transition-colors disabled:opacity-35 cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onToggleRepeat}
                aria-pressed={repeatEnabled}
                title="Repeat current track when queue finishes"
                aria-label="Toggle repeat"
                className={`rounded-lg border p-1.5 transition-colors cursor-pointer ${
                  repeatEnabled
                    ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                    : 'border-white/10 bg-[#0F152B] text-slate-300 hover:border-violet-400/40 hover:text-white'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (pcState.volume === 0) {
                    onVolumeChange(prevVol || 80);
                  } else {
                    setPrevVol(pcState.volume || 80);
                    onVolumeChange(0);
                  }
                }}
                disabled={!isConnected}
                title={pcState.volume === 0 ? 'Unmute PC Music' : 'Mute PC Music'}
                aria-label={pcState.volume === 0 ? 'Unmute PC Music' : 'Mute PC Music'}
                className="text-slate-400 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                {pcState.volume === 0 ? (
                  <VolumeX className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={pcState.volume}
                disabled={!isConnected}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="PC Music Volume"
                className="w-16 accent-sky-400 cursor-pointer disabled:opacity-40"
              />
              <span className="w-10 text-right font-mono text-[11px] text-slate-300 tabular-nums">
                {pcState.volume === 0 ? 'Muted' : `${pcState.volume}%`}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
            <span className="tabular-nums">
              Queue: {queue.length} {queue.length === 1 ? 'track' : 'tracks'}
              {pcState.state === 'Paused'
                ? ' · PC Paused'
                : pcState.volume === 0 && isConnected
                  ? ' · PC Muted'
                  : ''}
            </span>
            <button
              type="button"
              onClick={onOpenAgentControls}
              className="inline-flex items-center gap-1.5 font-medium text-slate-300 hover:text-sky-300 transition-colors cursor-pointer"
            >
              <Radio
                className={`h-3 w-3 ${
                  isConnected
                    ? isOffline
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                    : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
              <span>
                {!isConnected
                  ? 'PC Agent: Offline'
                  : updateAvailable
                    ? 'PC Agent: Update Ready'
                    : isOffline
                      ? 'PC Agent: Cached Only'
                      : 'PC Agent: Synced'}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
