import { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  SkipForward,
  X,
  Volume2,
  VolumeX,
  Music2,
  Loader2,
  AlertTriangle,
  ArrowRight,
  ListMusic,
  Trash2,
  RotateCcw,
  WifiOff,
} from 'lucide-react';
import type { PcPlaybackState } from '../types/chat';

export type PipelineStage =
  | 'idle'
  | 'ai'
  | 'tunnel'
  | 'pc_download'
  | 'playing';

interface MusicPlayerBarProps {
  pcState: PcPlaybackState;
  isConnected: boolean;
  pipelineStage: PipelineStage;
  onPlayPause: () => void;
  onStop: () => void;
  onSkip: () => void;
  onCancelDownload: () => void;
  onVolumeChange: (level: number) => void;
  onClearQueue: () => void;
  onRemoveQueueItem: (requestId: string) => void;
  onRetryActive: () => void;
  onRetryQueueItem: (requestId: string) => void;
}

function formatDuration(seconds: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const PIPELINE_STEPS: Array<{ key: PipelineStage; label: string }> = [
  { key: 'ai', label: 'AI' },
  { key: 'tunnel', label: 'Tunnel' },
  { key: 'pc_download', label: 'PC Download' },
  { key: 'playing', label: 'Playing' },
];

function getStageRank(stage: PipelineStage): number {
  switch (stage) {
    case 'ai':
      return 1;
    case 'tunnel':
      return 2;
    case 'pc_download':
      return 3;
    case 'playing':
      return 4;
    default:
      return 0;
  }
}

export function MusicPlayerBar({
  pcState,
  isConnected,
  pipelineStage,
  onPlayPause,
  onStop,
  onSkip,
  onCancelDownload,
  onVolumeChange,
  onClearQueue,
  onRemoveQueueItem,
  onRetryActive,
  onRetryQueueItem,
}: MusicPlayerBarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [pcState.thumbnail, pcState.activeRequestId]);

  const hasTrack = Boolean(
    pcState.audioUrl || pcState.title || pcState.query || ((pcState.state === 'Searching' || pcState.state === 'Downloading') && pcState.activeRequestId),
  );
  const isSearching = pcState.state === 'Searching';
  const isDownloading = pcState.state === 'Downloading';
  const isRetrying = pcState.stage === 'retrying';
  const isOfflineWaiting = pcState.stage === 'offline_waiting';
  const isOfflineMode = Boolean(pcState.offlineMode || pcState.isOnline === false);
  const isBusy = isSearching || isDownloading;
  const isPlaying = pcState.state === 'Playing';
  const isPaused = pcState.state === 'Paused';
  const isCancelled = pcState.state === 'Cancelled';
  const isActionableNotice =
    pcState.errorCode === 'AUDIO_AUTOPLAY_BLOCKED' ||
    pcState.errorCode === 'NETWORK_OFFLINE';
  const queueCount = pcState.queue?.length ?? 0;

  const duration = pcState.duration || 0;
  const position = pcState.position || 0;
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (position / duration) * 100)) : 0;

  const statusColorClass = isPlaying
    ? 'text-emerald-400'
    : isBusy || isActionableNotice
      ? 'text-amber-300'
      : isPaused
        ? 'text-sky-300'
        : isCancelled
          ? 'text-amber-400'
          : 'text-slate-400';

  const activeRank = getStageRank(pipelineStage);

  if (!isConnected && !hasTrack && queueCount === 0 && pipelineStage === 'idle') {
    return null;
  }

  const stateLabel = isRetrying
    ? `Retrying (${pcState.retryCount ?? 1}/${pcState.maxRetries ?? 3})...`
    : isOfflineWaiting
      ? 'Waiting for Network'
      : isDownloading && pcState.stage === 'ready_to_play'
        ? 'Ready'
        : isDownloading && pcState.stage === 'cached'
          ? 'Cached'
          : isDownloading
            ? `Downloading (${pcState.downloadProgress ?? 0}%)`
            : pcState.state === 'Error' && !isActionableNotice
              ? 'Idle'
              : pcState.state;

  return (
    <section
      id="now-playing"
      aria-labelledby="now-playing-heading"
      className="rounded-xl border border-slate-800 bg-[#111827] px-6 py-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <span
          id="now-playing-heading"
          className="text-xs font-semibold text-slate-300"
        >
          Execution Pipeline
        </span>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {PIPELINE_STEPS.map((step, index) => {
            const stepRank = index + 1;
            const isCurrent = step.key === pipelineStage;
            const isPassed = activeRank > stepRank;

            return (
              <div key={step.key} className="flex items-center gap-2">
                <span
                  className={`font-medium whitespace-nowrap ${
                    isCurrent
                      ? 'text-sky-400'
                      : isPassed
                        ? 'text-emerald-400'
                        : 'text-slate-500'
                  }`}
                >
                  {step.label}
                </span>
                {index < PIPELINE_STEPS.length - 1 && (
                  <ArrowRight
                    className="h-3 w-3 text-slate-600"
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-[#090E1A]">
            {pcState.thumbnail && !imgFailed ? (
              <img
                src={pcState.thumbnail}
                alt={pcState.title ? `${pcState.title} thumbnail` : 'Track artwork'}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <Music2 className="h-6 w-6 text-slate-500" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`inline-flex items-center gap-1.5 font-semibold ${statusColorClass}`}>
                {isBusy && (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                )}
                <span>{stateLabel}</span>
              </span>
              {isOfflineMode && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300 whitespace-nowrap">
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                  <span>Offline Mode</span>
                </span>
              )}
              {(pcState.cacheHit || pcState.cached) && (
                <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-300 whitespace-nowrap">
                  {pcState.cacheHit ? 'Cached (Instant)' : 'Cached'}
                </span>
              )}
              {pcState.activeRequestId && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="font-mono text-slate-500">
                    {pcState.activeRequestId.slice(-8)}
                  </span>
                </>
              )}
            </div>

            <p className="mt-0.5 truncate text-sm font-semibold text-slate-50">
              {pcState.title || pcState.query || (isBusy ? 'Loading track...' : 'No track playing — ask Aria to play a song')}
            </p>

            <div className="mt-2 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#090E1A] border border-slate-800">
                <div
                  className="h-full bg-sky-500 transition-[width] duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                {formatDuration(position)} / {formatDuration(duration)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isBusy ? (
            <button
              type="button"
              onClick={onCancelDownload}
              disabled={!isConnected}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel Download</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onPlayPause}
              disabled={!isConnected || !pcState.audioUrl}
              aria-label={isPlaying ? 'Pause playback' : 'Resume playback'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Play</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onSkip}
            disabled={!isConnected || (queueCount === 0 && !hasTrack && !isBusy)}
            aria-label="Skip to next track"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#090E1A] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-600 hover:text-white transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Skip</span>
          </button>

          <button
            type="button"
            onClick={onStop}
            disabled={!isConnected || (!pcState.audioUrl && !isBusy)}
            aria-label="Stop playback"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#090E1A] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-600 hover:text-white transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Stop</span>
          </button>

          <button
            type="button"
            onClick={() => setQueueOpen((prev) => !prev)}
            aria-expanded={queueOpen}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              queueOpen || queueCount > 0
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
                : 'border-slate-700/80 bg-[#090E1A] text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            <ListMusic className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">Queue ({queueCount})</span>
          </button>

          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-1.5">
            {pcState.volume === 0 ? (
              <VolumeX className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-slate-300 shrink-0" aria-hidden="true" />
            )}
            <input
              type="range"
              min={0}
              max={100}
              value={pcState.volume}
              disabled={!isConnected}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="PC Volume"
              className="w-20 accent-sky-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            />
            <span className="w-9 text-right font-mono text-xs text-slate-300 tabular-nums">
              {pcState.volume}%
            </span>
          </div>
        </div>
      </div>

      {queueOpen && (
        <div className="mt-4 border-t border-slate-800 pt-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-300">
              Up Next ({queueCount})
            </span>
            {queueCount > 0 && (
              <button
                type="button"
                onClick={onClearQueue}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-red-300 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>Clear Queue</span>
              </button>
            )}
          </div>

          {queueCount === 0 ? (
            <p className="text-xs text-slate-500 py-1">
              Queue is empty. Say &ldquo;add [song] to queue&rdquo; to line up tracks.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-48 overflow-y-auto">
              {pcState.queue.map((item, idx) => {
                const displayTitle = item.title || item.query;
                const itemStatus = item.status ?? 'queued';

                return (
                  <li
                    key={item.requestId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#090E1A] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="font-mono text-slate-500 tabular-nums shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="truncate text-slate-200 font-medium">
                        {displayTitle}
                      </span>
                      {typeof item.duration === 'number' && item.duration > 0 && (
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                          {formatDuration(item.duration)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {itemStatus === 'ready_in_cache' ? (
                        <>
                          <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-300 whitespace-nowrap">
                            Ready
                          </span>
                          {item.cacheHit && (
                            <span className="rounded-md border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-medium text-sky-300 whitespace-nowrap">
                              Cached
                            </span>
                          )}
                        </>
                      ) : itemStatus === 'downloading' ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300 tabular-nums whitespace-nowrap">
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          <span>Pre-downloading ({item.progress ?? 0}%)</span>
                        </span>
                      ) : itemStatus === 'retrying' ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-200 tabular-nums whitespace-nowrap">
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          <span>
                            Retrying ({item.retryCount ?? 1}/{item.maxRetries ?? 3})
                          </span>
                        </span>
                      ) : itemStatus === 'waiting_for_network' ? (
                        <span
                          title={item.error ?? 'Waiting for network to resume download'}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300 whitespace-nowrap"
                        >
                          <WifiOff className="h-3 w-3" aria-hidden="true" />
                          <span>Waiting for Network</span>
                        </span>
                      ) : itemStatus === 'failed' || itemStatus === 'error' ? (
                        <div className="flex items-center gap-1.5">
                          <span
                            title={item.error ?? undefined}
                            className="rounded-md border border-red-500/35 bg-red-500/10 px-1.5 py-0.5 text-[11px] font-medium text-red-300 whitespace-nowrap"
                          >
                            {item.errorCode === 'VIDEO_UNAVAILABLE'
                              ? 'Unavailable'
                              : item.errorCode === 'AGE_RESTRICTED'
                                ? 'Age Restricted'
                                : 'Failed'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRetryQueueItem(item.requestId)}
                            disabled={!isConnected}
                            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#111827] px-1.5 py-0.5 text-[11px] font-medium text-slate-200 hover:border-sky-500/50 hover:text-sky-200 cursor-pointer disabled:opacity-45"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>Retry</span>
                          </button>
                        </div>
                      ) : (
                        <span className="rounded-md border border-slate-700 bg-slate-800/70 px-1.5 py-0.5 text-[11px] font-medium text-slate-300 whitespace-nowrap">
                          Queued
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => onRemoveQueueItem(item.requestId)}
                        aria-label={`Remove ${displayTitle} from queue`}
                        className="rounded p-1 text-slate-500 hover:text-red-300 cursor-pointer shrink-0"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {isActionableNotice && pcState.lastError && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-100"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <div className="min-w-0">
              <p className="leading-relaxed">{pcState.lastError}</p>
              {pcState.errorCode === 'AUDIO_AUTOPLAY_BLOCKED' && (
                <p className="mt-0.5 text-[11px] text-amber-200/90">
                  Tip: Open Aria Agent from the Windows System Tray and click &ldquo;Click to Unlock Audio&rdquo; once.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRetryActive}
              disabled={!isConnected}
              className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30 transition-colors cursor-pointer disabled:opacity-45"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
            {queueCount > 0 && (
              <button
                type="button"
                onClick={onSkip}
                disabled={!isConnected}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#090E1A] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-slate-500 transition-colors cursor-pointer disabled:opacity-45"
              >
                <SkipForward className="h-3 w-3" aria-hidden="true" />
                <span>Skip Next</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
