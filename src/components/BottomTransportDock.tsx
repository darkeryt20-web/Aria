import {
  Activity,
  Mic,
  MicOff,
  Music2,
  Pause,
  Play,
  Radio,
  Repeat,
  Shuffle,
  SkipForward,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ConnectionStatus, PcPlaybackState } from '../types/chat';

interface BottomTransportDockProps {
  status: ConnectionStatus;
  pcState: PcPlaybackState;
  updateAvailable: boolean;
  repeatEnabled: boolean;
  isListening: boolean;
  sttSupported: boolean;
  onToggleRepeat: () => void;
  onShuffleQueue: () => void;
  onPlayPause: () => void;
  onSkip: () => void;
  onVolumeChange: (level: number) => void;
  onToggleMic: () => void;
  onOpenSettings: () => void;
  onOpenAgentControls: () => void;
  onOpenTunnelLogs: () => void;
  onFocusWorkspace: () => void;
}

export function BottomTransportDock({
  status,
  pcState,
  updateAvailable,
  repeatEnabled,
  isListening,
  sttSupported,
  onToggleRepeat,
  onShuffleQueue,
  onPlayPause,
  onSkip,
  onVolumeChange,
  onToggleMic,
  onOpenAgentControls,
  onOpenTunnelLogs,
}: BottomTransportDockProps) {
  const isConnected = status === 'connected';
  const isOffline = Boolean(pcState.offlineMode || pcState.isOnline === false);
  const isPlaying = pcState.state === 'Playing';
  const duration = pcState.duration || 0;
  const position = pcState.position || 0;
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (position / duration) * 100)) : 0;

  return (
    <footer
      aria-label="Global transport and workspace dock"
      className="aria-glass-bar relative z-20 mx-3 mb-2.5 hidden shrink-0 items-center justify-between gap-4 rounded-2xl px-4 py-2 lg:mx-4 lg:flex"
    >
      {/* Left: Progress Bar + Volume Glass Slider */}
      <div className="flex min-w-0 flex-1 items-center gap-4 max-w-[380px]">
        <div className="flex items-center gap-2 flex-1 min-w-[120px]">
          <Music2 className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
          <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-300 via-cyan-300 to-violet-400 transition-[width] duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-[142px]">
          <button
            type="button"
            disabled={!isConnected}
            onClick={() => onVolumeChange(pcState.volume === 0 ? 80 : 0)}
            aria-label={pcState.volume === 0 ? 'Unmute PC Music' : 'Mute PC Music'}
            className="text-slate-300 hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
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
            aria-label="Global music volume"
            className="aria-glass-slider flex-1 disabled:opacity-40"
          />
          <span className="w-8 text-right font-mono text-[10.5px] text-slate-300 tabular-nums">
            {pcState.volume}%
          </span>
        </div>
      </div>

      {/* Center: Shuffle, Repeat, Prominent Frosted Play/Pause, Mic, Skip */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onShuffleQueue}
          disabled={!isConnected || (pcState.queue?.length ?? 0) < 2}
          aria-label="Shuffle queue"
          title="Shuffle queue"
          className="flex h-8 w-8 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-35 cursor-pointer"
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleRepeat}
          aria-pressed={repeatEnabled}
          aria-label="Toggle repeat"
          title="Toggle repeat"
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
            repeatEnabled
              ? 'bg-violet-500/25 text-violet-200 border border-violet-400/40'
              : 'text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onPlayPause}
          disabled={!isConnected || !pcState.audioUrl}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-gradient-to-b from-white/25 to-sky-400/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_8px_22px_-6px_rgba(56,189,248,0.5)] hover:from-white/35 hover:to-sky-400/35 active:scale-95 transition-all disabled:opacity-35 cursor-pointer"
        >
          {isPlaying ? (
            <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4 translate-x-[1px] fill-current" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleMic}
          disabled={!sttSupported && !isListening}
          aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
          title="Voice command"
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-all cursor-pointer disabled:opacity-35 ${
            isListening
              ? 'bg-red-500/25 text-red-200 ring-1 ring-red-400/50 animate-pulse'
              : 'text-slate-300 hover:bg-white/10 hover:text-sky-200'
          }`}
        >
          {isListening ? (
            <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onSkip}
          disabled={!isConnected || ((pcState.queue?.length ?? 0) === 0 && !pcState.audioUrl)}
          aria-label="Skip track"
          title="Skip to next track"
          className="flex h-8 w-8 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white transition-colors disabled:opacity-35 cursor-pointer"
        >
          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Right: PC Agent Synced, Tunnel & Logs */}
      <div className="flex flex-1 items-center justify-end gap-2 max-w-[440px]">
        <button
          type="button"
          onClick={onOpenAgentControls}
          className="aria-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold text-slate-100 whitespace-nowrap cursor-pointer"
        >
          {isConnected ? (
            <Activity
              className={`h-3.5 w-3.5 ${isOffline ? 'text-amber-300' : 'text-emerald-400'}`}
              aria-hidden="true"
            />
          ) : (
            <Radio className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          )}
          <span>
            {!isConnected
              ? 'PC Agent: Offline'
              : updateAvailable
                ? 'PC Agent: Update'
                : isOffline
                  ? 'PC Agent: Cached'
                  : 'PC Agent: Synced'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenTunnelLogs}
          className="aria-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium text-slate-200 whitespace-nowrap cursor-pointer"
        >
          <Terminal className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
          <span>Tunnel &amp; Logs</span>
        </button>
      </div>
    </footer>
  );
}
