import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  X,
  Link2,
  PlugZap,
  Unplug,
  Download,
  RefreshCw,
  Check,
  AlertCircle,
  Copy,
  FileCode2,
  Terminal,
  Trash2,
  Cpu,
  User,
  Volume2,
  VolumeX,
  Mic,
  MessageSquare,
  Bell,
  BellOff,
  Wrench,
  AlertTriangle,
  RotateCcw,
  Upload,
  ShieldCheck,
  Puzzle,
  ExternalLink,
} from 'lucide-react';
import { AGENT_FILES } from '../utils/pcAgentBundle';
import { sortBrowserVoices } from '../hooks/useAriaSpeech';
import { STT_LANGUAGES } from '../hooks/useAriaVoiceInput';
import { DiscordDiagnosticsPanel } from './DiscordDiagnosticsPanel';
import type {
  AuthVaultStatus,
  CacheStats,
  ConnectionStatus,
  DiscordDiagnosticsResult,
  DiscordDmEvent,
  DiscordListenerStatus,
  DiscordOnlineUserInspection,
  GeminiModelId,
  PcHealthMetrics,
  PcLogEntry,
  SkippedTrackEntry,
} from '../types/chat';
import type { SyncNotice } from './AgentSetupPanel';

interface AgentControlsModalProps {
  open: boolean;
  onClose: () => void;
  userName: string;
  onUserNameChange: (name: string) => void;
  tunnelUrl: string;
  onTunnelUrlChange: (url: string) => void;
  status: ConnectionStatus;
  errorMessage: string | null;
  onConnect: () => void;
  onDisconnect: () => void;
  selectedModel: GeminiModelId;
  onModelChange: (model: GeminiModelId) => void;
  aiConfigured: boolean | null;
  onDownload: () => Promise<void>;
  isDownloading: boolean;
  downloadComplete: boolean;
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
  ttsSupported: boolean;
  ttsMuted: boolean;
  ttsVoices: SpeechSynthesisVoice[];
  ttsVoiceURI: string;
  ttsRate: number;
  ttsPitch: number;
  ttsDuckingEnabled: boolean;
  sttSupported: boolean;
  sttLang: 'auto' | 'en-US' | 'si-LK';
  sttAutoSend: boolean;
  sttDuckOnListen: boolean;
  sttPushToTalk: boolean;
  sttCommandGuard: boolean;
  sttWakeWord?: boolean;
  wakeState?: 'off' | 'standby' | 'active' | 'cooldown';
  onToggleTtsMute: () => void;
  onTtsVoiceChange: (uri: string) => void;
  onTtsRateChange: (rate: number) => void;
  onTtsPitchChange: (pitch: number) => void;
  onTtsDuckingChange: (enabled: boolean) => void;
  onSttLangChange: (lang: 'auto' | 'en-US' | 'si-LK') => void;
  onSttAutoSendChange: (enabled: boolean) => void;
  onSttDuckOnListenChange: (enabled: boolean) => void;
  onSttPushToTalkChange: (enabled: boolean) => void;
  onSttCommandGuardChange: (enabled: boolean) => void;
  onSttWakeWordChange?: (enabled: boolean) => void;
  onTestTtsVoice: () => void;
  discordStatus?: DiscordListenerStatus;
  discordHistory?: DiscordDmEvent[];
  discordAlertsEnabled: boolean;
  discordAlertsMuted: boolean;
  isSavingDiscord: boolean;
  isTestingDiscord: boolean;
  isInstallingDeps: boolean;
  onSaveDiscordSettings: (opts: {
    token?: string;
    enabled?: boolean;
    clearToken?: boolean;
  }) => Promise<void>;
  onToggleDiscordAlertsEnabled: () => void;
  onToggleDiscordAlertsMute: () => void;
  onTestDiscordAlert: () => Promise<void>;
  onInstallMissingDeps: (packages: string[]) => Promise<void>;
  discordDiagnostics?: DiscordDiagnosticsResult | null;
  isRunningDiscordDiagnostics?: boolean;
  onRunDiscordDiagnostics?: () => Promise<void>;
  discordInspection?: DiscordOnlineUserInspection | null;
  isInspectingOnlineUser?: boolean;
  onInspectOnlineUser?: (nextIndex?: number) => Promise<void>;
  skippedTracks?: SkippedTrackEntry[];
  onRetrySkippedTrack?: (id: string) => void;
  onDismissSkippedTrack?: (id: string) => void;
  authVault?: AuthVaultStatus;
  hasStagedAuthUpload: boolean;
  stagedAuthSummary?: string | null;
  autoRestartAfterUpload: boolean;
  onToggleAutoRestartAfterUpload: (enabled: boolean) => void;
  isUploadingAuth: boolean;
  authUploadNotice: SyncNotice | null;
  onUploadAuthFiles: (files: FileList | File[]) => Promise<void>;
  onApplyAndRestartAgent: () => Promise<void>;
  onClearAuthVault: (
    target?: 'all' | 'yt' | 'discord_cookies' | 'discord_token',
  ) => Promise<void>;
  onDownloadExtension: () => Promise<void>;
  isDownloadingExtension: boolean;
  extensionDownloadComplete: boolean;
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

export function AgentControlsModal({
  open,
  onClose,
  userName,
  onUserNameChange,
  tunnelUrl,
  onTunnelUrlChange,
  status,
  errorMessage,
  onConnect,
  onDisconnect,
  selectedModel,
  onModelChange,
  aiConfigured,
  onDownload,
  isDownloading,
  downloadComplete,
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
  ttsSupported,
  ttsMuted,
  ttsVoices,
  ttsVoiceURI,
  ttsRate,
  ttsPitch,
  ttsDuckingEnabled,
  sttSupported,
  sttLang,
  sttAutoSend,
  sttDuckOnListen,
  sttPushToTalk,
  sttCommandGuard,
  sttWakeWord = false,
  wakeState = 'off',
  onToggleTtsMute,
  onTtsVoiceChange,
  onTtsRateChange,
  onTtsPitchChange,
  onTtsDuckingChange,
  onSttLangChange,
  onSttAutoSendChange,
  onSttDuckOnListenChange,
  onSttPushToTalkChange,
  onSttCommandGuardChange,
  onSttWakeWordChange,
  onTestTtsVoice,
  discordStatus,
  discordHistory = [],
  discordAlertsEnabled,
  discordAlertsMuted,
  isSavingDiscord,
  isTestingDiscord,
  isInstallingDeps,
  onSaveDiscordSettings,
  onToggleDiscordAlertsEnabled,
  onToggleDiscordAlertsMute,
  onTestDiscordAlert,
  onInstallMissingDeps,
  discordDiagnostics = null,
  isRunningDiscordDiagnostics = false,
  onRunDiscordDiagnostics = async () => {},
  discordInspection = null,
  isInspectingOnlineUser = false,
  onInspectOnlineUser = async () => {},
  skippedTracks = [],
  onRetrySkippedTrack,
  onDismissSkippedTrack,
  authVault,
  hasStagedAuthUpload,
  stagedAuthSummary,
  autoRestartAfterUpload,
  onToggleAutoRestartAfterUpload,
  isUploadingAuth,
  authUploadNotice,
  onUploadAuthFiles,
  onApplyAndRestartAgent,
  onClearAuthVault,
  onDownloadExtension,
  isDownloadingExtension,
  extensionDownloadComplete,
}: AgentControlsModalProps) {
  const [activeTab, setActiveTab] = useState<'connect' | 'logs' | 'files'>('connect');
  const [selectedFilePath, setSelectedFilePath] = useState<string>(
    AGENT_FILES[0].path,
  );
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);
  const [discordTokenDraft, setDiscordTokenDraft] = useState('');
  const [isDragOverAuth, setIsDragOverAuth] = useState(false);

  if (!open) return null;

  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';
  const selectedFile =
    AGENT_FILES.find((f) => f.path === selectedFilePath) ?? AGENT_FILES[0];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isConnected || isConnecting) {
      onDisconnect();
    } else {
      onConnect();
    }
  };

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agent-controls-heading"
    >
      <div className="aria-glass-card flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div>
            <h2
              id="agent-controls-heading"
              className="text-base font-semibold tracking-tight text-slate-50"
            >
              Aria Agent Controls &amp; Setup
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Manage Cloudflare Quick Tunnel, Gemini model speed, PC Agent sync (v{bundledAgentVersion}), and executor logs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Agent Controls"
            className="rounded-lg border border-white/10 bg-[#0B1022]/80 p-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="border-b border-white/10 px-5 py-3">
          <div
            role="tablist"
            aria-label="Agent controls sections"
            className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#090D1D]/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'connect'}
              onClick={() => setActiveTab('connect')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'connect'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Tunnel &amp; Sync
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'logs'}
              onClick={() => setActiveTab('logs')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'logs'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Health &amp; Logs ({pcLogs.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'files'}
              onClick={() => setActiveTab('files')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'files'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Files ({AGENT_FILES.length})
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="aria-scroll flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'connect' && (
            <>
              {/* Tunnel Form */}
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="aria-tunnel-input"
                    className="text-xs font-semibold text-slate-200"
                  >
                    Cloudflare Quick Tunnel URL
                  </label>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      isConnected
                        ? offlineMode
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                        : isConnecting
                          ? 'text-amber-300'
                          : 'text-slate-400'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isConnected
                          ? offlineMode
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                          : isConnecting
                            ? 'bg-amber-400'
                            : 'bg-red-400'
                      }`}
                    />
                    <span>
                      {isConnected
                        ? offlineMode
                          ? 'Connected (PC Offline)'
                          : 'Connected'
                        : isConnecting
                          ? 'Connecting...'
                          : 'Disconnected'}
                    </span>
                  </span>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1 min-w-0">
                    <Link2
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                      aria-hidden="true"
                    />
                    <input
                      id="aria-tunnel-input"
                      type="url"
                      inputMode="url"
                      value={tunnelUrl}
                      onChange={(e) => onTunnelUrlChange(e.target.value)}
                      disabled={isConnected || isConnecting}
                      placeholder="https://random-name.trycloudflare.com"
                      className="w-full rounded-xl border border-white/10 bg-[#080C1A] py-2.5 pl-9 pr-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!isConnected && !isConnecting && !tunnelUrl.trim()}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                      isConnected || isConnecting
                        ? 'border border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                        : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                    }`}
                  >
                    {isConnected || isConnecting ? (
                      <>
                        <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isConnecting ? 'Cancel' : 'Disconnect'}</span>
                      </>
                    ) : (
                      <>
                        <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Connect</span>
                      </>
                    )}
                  </button>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}
              </form>

              {/* Model & Display Name */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                <div className="aria-glass-inner rounded-xl p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                      <Cpu className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                      <span>Gemini Model</span>
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {aiConfigured === false ? 'Key missing' : 'Server Proxy'}
                    </span>
                  </div>
                  <select
                    aria-label="Gemini model"
                    value={selectedModel}
                    onChange={(e) => onModelChange(e.target.value as GeminiModelId)}
                    className="w-full rounded-lg border border-white/10 bg-[#080C1A] px-2.5 py-2 text-xs font-medium text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer"
                  >
                    <option value="gemini-3.5-flash-lite">
                      gemini-3.5-flash-lite (Fastest)
                    </option>
                    <option value="gemini-helium">
                      gemini-helium (Flash)
                    </option>
                  </select>
                </div>

                <div className="aria-glass-inner rounded-xl p-3 space-y-1.5">
                  <label
                    htmlFor="aria-user-name"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300"
                  >
                    <User className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                    <span>Greeting Name</span>
                  </label>
                  <input
                    id="aria-user-name"
                    type="text"
                    maxLength={24}
                    value={userName}
                    onChange={(e) => onUserNameChange(e.target.value)}
                    placeholder="Alex"
                    className="w-full rounded-lg border border-white/10 bg-[#080C1A] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Aria Voice (TTS & STT) Settings */}
              <div className="aria-glass-inner rounded-xl p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    {ttsMuted ? (
                      <VolumeX className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
                    )}
                    <span className="font-semibold text-slate-200">
                      Aria Voice Output &amp; Mic Settings
                    </span>
                    {sttWakeWord && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                          wakeState === 'active'
                            ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                            : wakeState === 'cooldown'
                              ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                              : 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            wakeState === 'active'
                              ? 'bg-emerald-400 animate-ping'
                              : wakeState === 'cooldown'
                                ? 'bg-amber-400'
                                : 'bg-sky-400'
                          }`}
                          aria-hidden="true"
                        />
                        Wake: {wakeState === 'active' ? 'Active' : wakeState === 'cooldown' ? 'Cooldown' : 'Standby'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onTestTtsVoice}
                      disabled={!ttsSupported}
                      className="rounded-lg border border-white/10 bg-[#080C1A] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-400/50 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                    >
                      Test Voice
                    </button>
                    <button
                      type="button"
                      onClick={onToggleTtsMute}
                      aria-pressed={ttsMuted}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        ttsMuted
                          ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                          : 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                      }`}
                    >
                      {ttsMuted ? 'AI Voice: Muted' : 'AI Voice: On'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="aria-tts-voice"
                      className="text-[11px] font-medium text-slate-400"
                    >
                      Browser / System Voice ({ttsVoices.length})
                    </label>
                    <select
                      id="aria-tts-voice"
                      value={ttsVoiceURI}
                      onChange={(e) => onTtsVoiceChange(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#080C1A] px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer"
                    >
                      {ttsVoices.length === 0 ? (
                        <option value="">System Default</option>
                      ) : (
                        sortBrowserVoices(ttsVoices).map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} [{v.lang}]
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="aria-stt-lang-modal"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400"
                    >
                      <Mic className="h-3 w-3 text-sky-300" aria-hidden="true" />
                      <span>Voice Input Language</span>
                    </label>
                    <select
                      id="aria-stt-lang-modal"
                      value={sttLang}
                      disabled={!sttSupported}
                      onChange={(e) =>
                        onSttLangChange(
                          e.target.value === 'en-US' || e.target.value === 'si-LK'
                            ? e.target.value
                            : 'auto',
                        )
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#080C1A] px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-50 cursor-pointer"
                    >
                      {STT_LANGUAGES.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <label htmlFor="aria-tts-rate">Speech Rate</label>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {ttsRate.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      id="aria-tts-rate"
                      type="range"
                      min={0.75}
                      max={1.5}
                      step={0.05}
                      value={ttsRate}
                      onChange={(e) => onTtsRateChange(Number(e.target.value))}
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <label htmlFor="aria-tts-pitch">Pitch</label>
                      <span className="font-mono text-slate-200 tabular-nums">
                        {ttsPitch.toFixed(2)}
                      </span>
                    </div>
                    <input
                      id="aria-tts-pitch"
                      type="range"
                      min={0.75}
                      max={1.4}
                      step={0.05}
                      value={ttsPitch}
                      onChange={(e) => onTtsPitchChange(Number(e.target.value))}
                      className="w-full accent-violet-400 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-0.5">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sttPushToTalk}
                      onChange={(e) => onSttPushToTalkChange(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                    />
                    <span>Push-to-Talk (hold Mic button)</span>
                  </label>

                  {onSttWakeWordChange && (
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={sttWakeWord}
                        disabled={!sttSupported}
                        onChange={(e) => onSttWakeWordChange(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-white/20 bg-[#080C1A] accent-sky-400 disabled:opacity-50 cursor-pointer"
                      />
                      <span>Wake Word (&ldquo;Aria...&rdquo; hands-free)</span>
                    </label>
                  )}

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sttCommandGuard}
                      onChange={(e) => onSttCommandGuardChange(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                    />
                    <span>Command Guard (&ldquo;let&rsquo;s&rdquo; → Stop?)</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={ttsDuckingEnabled}
                      onChange={(e) => onTtsDuckingChange(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                    />
                    <span>Duck PC music while Aria speaks</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sttDuckOnListen}
                      onChange={(e) => onSttDuckOnListenChange(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                    />
                    <span>Duck PC music while mic listens</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={sttWakeWord ? true : sttAutoSend}
                      disabled={sttPushToTalk || sttWakeWord}
                      onChange={(e) => onSttAutoSendChange(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-white/20 bg-[#080C1A] accent-sky-400 disabled:opacity-50 cursor-pointer"
                    />
                    <span className={sttPushToTalk || sttWakeWord ? 'opacity-60' : ''}>
                      {sttWakeWord
                        ? 'Auto-send active after "Aria..." command pause (Esc cancels to Standby)'
                        : 'Auto-send voice command after pause (high confidence auto-runs; uncertain phrasing asks confirmation)'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Discord DM Listener (Alt Account) */}
              <div className="aria-glass-inner rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <MessageSquare className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                    <span className="font-semibold text-slate-200">
                      Discord Connect · DM Listener
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        discordStatus?.connected || discordStatus?.state === 'connected'
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                          : discordStatus?.errorCode || discordStatus?.state === 'auth_failed' || discordStatus?.state === 'error'
                            ? 'border-red-400/40 bg-red-500/15 text-red-300'
                            : discordStatus?.connecting || discordStatus?.state === 'connecting'
                              ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                              : 'border-white/10 bg-[#080C1A] text-slate-400'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          discordStatus?.connected || discordStatus?.state === 'connected'
                            ? 'bg-emerald-400'
                            : discordStatus?.errorCode || discordStatus?.state === 'auth_failed' || discordStatus?.state === 'error'
                              ? 'bg-red-400'
                              : discordStatus?.connecting || discordStatus?.state === 'connecting'
                                ? 'bg-amber-400 animate-pulse'
                                : 'bg-slate-500'
                        }`}
                      />
                      <span>
                        {!isConnected
                          ? 'PC Offline'
                          : discordStatus?.connected || discordStatus?.state === 'connected'
                            ? `Active${discordStatus.username ? ` · ${discordStatus.username}` : ''}`
                            : discordStatus?.state === 'auth_failed'
                              ? 'Auth Failed'
                              : discordStatus?.statusText || 'Disconnected'}
                      </span>
                    </span>
                    {isConnected && (discordStatus?.connected || discordStatus?.state === 'connected') && (
                      <span
                        title={
                          discordStatus.lastPresenceUpdateAt
                            ? `Last presence update: ${new Date(discordStatus.lastPresenceUpdateAt).toLocaleTimeString()}`
                            : 'No live presence events received yet'
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          (discordStatus.livePresenceCount ?? 0) > 0
                            ? 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200'
                            : (discordStatus.cachedPresenceCount ?? 0) > 0
                              ? 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                              : 'border-white/10 bg-[#080C1A] text-slate-400'
                        }`}
                      >
                        {(discordStatus.livePresenceCount ?? 0) > 0
                          ? `Live · ${discordStatus.livePresenceCount}`
                          : (discordStatus.cachedPresenceCount ?? 0) > 0
                            ? `Cached · ${discordStatus.cachedPresenceCount}`
                            : 'Presence: None'}
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-[11px] leading-relaxed text-slate-400">
                  Listens for direct messages on your Discord alt account via your local PC Agent and announces them aloud with Aria Voice. Your token is saved only in <code className="font-mono text-slate-300">pc-agent/runtime/settings.json</code> and is never exposed after saving.
                </p>

                {isConnected &&
                  (discordStatus?.errorCode === 'MISSING_DEPENDENCY_WS' ||
                    (discordStatus?.missingDeps?.length ?? 0) > 0) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                        <span className="truncate">
                          Missing PC dependency: <code className="font-mono">ws</code> ({discordStatus?.errorCode || 'MISSING_DEPENDENCY_WS'})
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isInstallingDeps}
                        onClick={() =>
                          void onInstallMissingDeps(
                            discordStatus?.missingDeps?.length
                              ? discordStatus.missingDeps
                              : ['ws'],
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <Wrench className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {isInstallingDeps ? 'Installing ws...' : 'Install Missing Deps'}
                        </span>
                      </button>
                    </div>
                  )}

                {discordStatus?.lastError &&
                  discordStatus.errorCode !== 'MISSING_DEPENDENCY_WS' && (
                    <div className="flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
                      <span>{discordStatus.lastError}</span>
                    </div>
                  )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="aria-discord-token"
                    type="password"
                    autoComplete="off"
                    value={discordTokenDraft}
                    onChange={(e) => setDiscordTokenDraft(e.target.value)}
                    disabled={!isConnected || isSavingDiscord}
                    placeholder={
                      discordStatus?.hasToken
                        ? 'Token saved securely on PC (paste new token to replace)'
                        : 'Alt Account Token (stored locally on PC)'
                    }
                    className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#080C1A] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={
                      !isConnected ||
                      isSavingDiscord ||
                      (!discordStatus?.enabled &&
                        !discordStatus?.hasToken &&
                        !discordTokenDraft.trim())
                    }
                    onClick={async () => {
                      const nextToken = discordTokenDraft.trim();
                      const isFailedState =
                        !nextToken &&
                        (discordStatus?.state === 'auth_failed' ||
                          discordStatus?.state === 'error' ||
                          Boolean(discordStatus?.errorCode));
                      const nextEnabled = nextToken
                        ? true
                        : isFailedState
                          ? true
                          : !discordStatus?.enabled;
                      await onSaveDiscordSettings({
                        token: nextToken || undefined,
                        enabled: nextEnabled,
                      });
                      setDiscordTokenDraft('');
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                      !discordTokenDraft.trim() &&
                      (discordStatus?.state === 'auth_failed' ||
                        discordStatus?.state === 'error' ||
                        Boolean(discordStatus?.errorCode))
                        ? 'border border-red-400/50 bg-red-500/20 text-red-100 hover:bg-red-500/30'
                        : discordStatus?.enabled && !discordTokenDraft.trim()
                          ? 'border border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                          : 'bg-indigo-500 text-white hover:bg-indigo-400'
                    }`}
                  >
                    {isSavingDiscord
                      ? 'Saving...'
                      : discordTokenDraft.trim()
                        ? 'Save & Connect'
                        : discordStatus?.state === 'auth_failed' ||
                            discordStatus?.state === 'error' ||
                            Boolean(discordStatus?.errorCode)
                          ? 'Retry / Reconnect'
                          : discordStatus?.enabled
                            ? 'Disconnect'
                            : 'Connect'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onToggleDiscordAlertsEnabled}
                      aria-pressed={discordAlertsEnabled}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        discordAlertsEnabled
                          ? 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200'
                          : 'border-white/10 bg-[#080C1A] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span>{discordAlertsEnabled ? 'DM Popups: On' : 'DM Popups: Off'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleDiscordAlertsMute}
                      aria-pressed={discordAlertsMuted}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        discordAlertsMuted
                          ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                          : 'border-white/10 bg-[#080C1A] text-slate-300 hover:border-indigo-400/40'
                      }`}
                    >
                      {discordAlertsMuted ? (
                        <>
                          <BellOff className="h-3 w-3" aria-hidden="true" />
                          <span>Voice Alerts: Muted</span>
                        </>
                      ) : (
                        <>
                          <Bell className="h-3 w-3 text-indigo-300" aria-hidden="true" />
                          <span>Voice Alerts: On</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isTestingDiscord}
                      onClick={() => void onTestDiscordAlert()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-45 cursor-pointer"
                    >
                      <Volume2 className="h-3 w-3" aria-hidden="true" />
                      <span>{isTestingDiscord ? 'Sending Alert...' : 'Test Discord Alert'}</span>
                    </button>
                  </div>

                  {discordStatus?.hasToken && (
                    <button
                      type="button"
                      disabled={!isConnected || isSavingDiscord}
                      onClick={async () => {
                        setDiscordTokenDraft('');
                        await onSaveDiscordSettings({ clearToken: true });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#080C1A] px-2.5 py-1 text-[11px] text-slate-400 hover:border-red-500/40 hover:text-red-200 disabled:opacity-45 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Clear Token</span>
                    </button>
                  )}
                </div>

                <DiscordDiagnosticsPanel
                  isConnected={isConnected}
                  diagnostics={discordDiagnostics}
                  isRunningDiagnostics={isRunningDiscordDiagnostics}
                  onRunDiagnostics={onRunDiscordDiagnostics}
                  inspection={discordInspection}
                  isInspectingUser={isInspectingOnlineUser}
                  onInspectOnlineUser={onInspectOnlineUser}
                />

                {discordHistory.length > 0 && (
                  <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-300">
                      <span>Recent Discord Alerts ({discordHistory.length})</span>
                      <span className="text-slate-500 font-normal">DMs &amp; mentions</span>
                    </div>
                    <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {discordHistory.slice(0, 15).map((item) => {
                        const safeUrl =
                          typeof item.messageUrl === 'string' &&
                          /^https:\/\/discord\.com\/channels\/(@me|\d{15,22})\/\d{15,22}\/\d{15,22}$/.test(
                            item.messageUrl.trim(),
                          )
                            ? item.messageUrl.trim()
                            : null;
                        const isMention = Boolean(item.guildId || item.isServerMention);
                        const spamCount = item.spamCount ?? 1;
                        return (
                          <div
                            key={`${item.id}-${item.spamCount ?? 1}`}
                            className="flex items-start justify-between gap-2 rounded-lg border border-white/10 bg-[#080C1A]/85 px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-200 truncate">
                                  {item.sender}
                                </span>
                                <span
                                  className={`rounded px-1 py-0.5 text-[9px] font-medium ${
                                    isMention
                                      ? 'bg-cyan-500/15 text-cyan-200'
                                      : 'bg-indigo-500/15 text-indigo-200'
                                  }`}
                                >
                                  {isMention
                                    ? item.guildName || 'Mention'
                                    : 'DM'}
                                </span>
                                {item.mediaLabel && (
                                  <span className="rounded bg-white/5 px-1 py-0.5 text-[9px] text-slate-300">
                                    {item.mediaLabel}
                                  </span>
                                )}
                                {spamCount >= 3 && (
                                  <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-semibold text-amber-200 tabular-nums">
                                    ×{spamCount}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-slate-400">
                                {item.message}
                              </p>
                            </div>
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open Discord message from ${item.sender}`}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-indigo-400/30 bg-indigo-500/15 px-1.5 py-1 text-[10px] font-medium text-indigo-200 hover:bg-indigo-500/25 hover:text-white"
                              >
                                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>Open</span>
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Auth Vault Details & Upload Files */}
              <div className="aria-glass-inner rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span className="font-semibold text-slate-200">
                      Auth Vault Details
                    </span>
                  </div>
                  {(authVault?.ytCookies?.status !== 'missing' ||
                    authVault?.discordCookies?.status !== 'missing' ||
                    authVault?.discordToken?.status === 'saved' ||
                    discordStatus?.hasToken) && (
                    <button
                      type="button"
                      disabled={!isConnected || isUploadingAuth}
                      onClick={() => void onClearAuthVault('all')}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#080C1A] px-2 py-1 text-[11px] text-slate-400 hover:border-red-500/40 hover:text-red-200 disabled:opacity-45 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Clear / Rotate All</span>
                    </button>
                  )}
                </div>

                {/* Live Sanitized YouTube & Discord Detail Cards (never shows raw cookies or full tokens) */}
                {(() => {
                  const yt = authVault?.ytCookies;
                  const dcCookies = authVault?.discordCookies;
                  const dcToken = authVault?.discordToken;
                  const ytStatus = yt?.status ?? 'missing';
                  const tokenPresent = Boolean(
                    dcToken?.tokenPresent ||
                      dcToken?.status === 'saved' ||
                      discordStatus?.hasToken,
                  );
                  const liveGatewayState =
                    discordStatus?.connected || discordStatus?.state === 'connected'
                      ? 'READY'
                      : discordStatus?.state === 'auth_failed' ||
                          discordStatus?.errorCode === 'AUTH_FAILED'
                        ? 'AUTH_FAILED'
                        : discordStatus?.connecting || discordStatus?.state === 'connecting'
                          ? 'CONNECTING'
                          : dcToken?.gatewayState ?? 'DISCONNECTED';

                  const formatStamp = (iso?: string | null) => {
                    if (!iso) return '—';
                    try {
                      return new Date(iso).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                    } catch {
                      return '—';
                    }
                  };

                  return (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-[11px]">
                      {/* YouTube Auth Details */}
                      <div className="rounded-xl border border-white/10 bg-[#080C1A] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-100">YouTube Auth</span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              ytStatus === 'saved'
                                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                                : ytStatus === 'expired'
                                  ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                                  : 'border-white/10 bg-white/5 text-slate-400'
                            }`}
                          >
                            {ytStatus === 'saved'
                              ? 'Saved'
                              : ytStatus === 'expired'
                                ? 'Expired'
                                : 'Missing'}
                          </span>
                        </div>
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-slate-400">
                          <dt>Cookies</dt>
                          <dd className="text-right font-mono text-slate-200 tabular-nums">
                            {yt?.cookieCount ?? 0}
                            {yt?.cookieCount
                              ? ` (${yt.validCount ?? yt.cookieCount} valid)`
                              : ''}
                          </dd>
                          <dt>Domains</dt>
                          <dd className="truncate text-right font-mono text-slate-200">
                            {yt?.domains && yt.domains.length > 0
                              ? yt.domains.join(', ')
                              : '—'}
                          </dd>
                          <dt>Auth Markers</dt>
                          <dd
                            className={`text-right font-medium ${
                              yt?.hasAuthMarkers ? 'text-emerald-300' : 'text-slate-400'
                            }`}
                          >
                            {yt?.hasAuthMarkers ? 'Detected' : 'None'}
                          </dd>
                          <dt>Updated</dt>
                          <dd className="text-right font-mono text-slate-300">
                            {formatStamp(yt?.updatedAt)}
                          </dd>
                        </dl>
                        {ytStatus !== 'missing' && (
                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              disabled={!isConnected || isUploadingAuth}
                              onClick={() => void onClearAuthVault('yt')}
                              className="text-[10.5px] font-medium text-slate-400 hover:text-red-300 disabled:opacity-45 cursor-pointer"
                            >
                              Clear YT Cookies
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Discord Auth Details */}
                      <div className="rounded-xl border border-white/10 bg-[#080C1A] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-100">Discord Auth</span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              tokenPresent || dcCookies?.status === 'saved'
                                ? 'border-indigo-400/45 bg-indigo-500/15 text-indigo-200'
                                : 'border-white/10 bg-white/5 text-slate-400'
                            }`}
                          >
                            {tokenPresent || dcCookies?.status === 'saved'
                              ? 'Saved'
                              : 'Missing'}
                          </span>
                        </div>
                        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-slate-400">
                          <dt>Cookies</dt>
                          <dd className="text-right font-mono text-slate-200 tabular-nums">
                            {dcCookies?.cookieCount ?? 0}
                          </dd>
                          <dt>Token</dt>
                          <dd
                            className={`text-right font-medium ${
                              tokenPresent ? 'text-emerald-300' : 'text-slate-400'
                            }`}
                          >
                            {tokenPresent ? 'Present' : 'Missing'}
                          </dd>
                          <dt>Masked</dt>
                          <dd className="text-right font-mono text-indigo-200">
                            {dcToken?.maskedToken || '—'}
                          </dd>
                          <dt>User ID</dt>
                          <dd className="truncate text-right font-mono text-slate-200">
                            {dcToken?.decodedUserId || '—'}
                          </dd>
                          <dt>Gateway</dt>
                          <dd
                            className={`text-right font-mono font-semibold ${
                              liveGatewayState === 'READY'
                                ? 'text-emerald-300'
                                : liveGatewayState === 'AUTH_FAILED'
                                  ? 'text-red-300'
                                  : liveGatewayState === 'CONNECTING'
                                    ? 'text-amber-300'
                                    : 'text-slate-400'
                            }`}
                          >
                            {liveGatewayState}
                          </dd>
                          <dt>Updated</dt>
                          <dd className="text-right font-mono text-slate-300">
                            {formatStamp(dcToken?.updatedAt || dcCookies?.updatedAt)}
                          </dd>
                        </dl>
                        {(dcCookies?.status !== 'missing' || tokenPresent) && (
                          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
                            {dcCookies?.status !== 'missing' && (
                              <button
                                type="button"
                                disabled={!isConnected || isUploadingAuth}
                                onClick={() => void onClearAuthVault('discord_cookies')}
                                className="text-[10.5px] font-medium text-slate-400 hover:text-red-300 disabled:opacity-45 cursor-pointer"
                              >
                                Clear Cookies
                              </button>
                            )}
                            {tokenPresent && (
                              <button
                                type="button"
                                disabled={!isConnected || isUploadingAuth}
                                onClick={() => void onClearAuthVault('discord_token')}
                                className="text-[10.5px] font-medium text-slate-400 hover:text-red-300 disabled:opacity-45 cursor-pointer"
                              >
                                Clear Token
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Drag-and-Drop Multi-File Upload */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOverAuth(true);
                  }}
                  onDragLeave={() => setIsDragOverAuth(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOverAuth(false);
                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                      void onUploadAuthFiles(e.dataTransfer.files);
                    }
                  }}
                  className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3 text-center transition-colors ${
                    isDragOverAuth
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-white/15 bg-[#080C1A]/80'
                  }`}
                >
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Drop Netscape <code className="font-mono text-slate-300">.txt</code> /{' '}
                    <code className="font-mono text-slate-300">.cookies</code> or extension{' '}
                    <code className="font-mono text-slate-300">.json</code> files here. Chrome Extension uploads directly to local <code className="font-mono text-slate-300">pc-agent</code> (port 3001) to bypass auth-bridge redirects.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <label
                      className={`inline-flex items-center gap-1.5 rounded-lg border border-sky-400/45 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer ${
                        isUploadingAuth ? 'opacity-50 pointer-events-none' : ''
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isUploadingAuth ? 'Uploading...' : 'Upload Files'}</span>
                      <input
                        type="file"
                        accept=".txt,.cookies,.json"
                        multiple
                        className="sr-only"
                        disabled={isUploadingAuth}
                        onChange={(e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            void onUploadAuthFiles(e.target.files);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={!isConnected || isUploadingAuth || isSyncingAgent}
                      onClick={() => void onApplyAndRestartAgent()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-45 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isUploadingAuth ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {hasStagedAuthUpload
                          ? 'Apply Staged & Restart PC Agent'
                          : 'Apply & Restart PC Agent'}
                      </span>
                    </button>
                  </div>
                  <label className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoRestartAfterUpload}
                      onChange={(e) => onToggleAutoRestartAfterUpload(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-white/20 bg-[#080C1A] accent-sky-400 cursor-pointer"
                    />
                    <span>Auto-restart PC Agent after upload</span>
                  </label>
                </div>

                {hasStagedAuthUpload && stagedAuthSummary && (
                  <p className="rounded-lg border border-sky-400/35 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
                    Staged in memory (waiting for PC Agent): {stagedAuthSummary}
                  </p>
                )}

                {authUploadNotice && (
                  <div
                    role={authUploadNotice.type === 'error' ? 'alert' : 'status'}
                    className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                      authUploadNotice.type === 'error'
                        ? 'border-red-500/35 bg-red-500/10 text-red-200'
                        : authUploadNotice.type === 'success'
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                          : 'border-sky-500/35 bg-sky-500/10 text-sky-200'
                    }`}
                  >
                    {authUploadNotice.type === 'error' ? (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
                    ) : authUploadNotice.type === 'success' ? (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-sky-400" aria-hidden="true" />
                    )}
                    <span>{authUploadNotice.text}</span>
                  </div>
                )}
              </div>

              {/* Download & Self-Update */}
              <div className="aria-glass-inner rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-200">
                      PC Backend Bundle{' '}
                      <span className="font-mono text-sky-300">v{bundledAgentVersion}</span>
                    </span>
                    {isConnected && updateAvailable && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">
                        <span>Update Available</span>
                      </span>
                    )}
                    {isConnected && needsRestart && !updateAvailable && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        <span>Restart required</span>
                      </span>
                    )}
                  </div>
                  {isConnected ? (
                    updateAvailable ? (
                      <span className="font-mono text-[11px] text-amber-300">
                        PC {connectedAgentVersion ? `v${connectedAgentVersion}` : 'legacy'} → v{bundledAgentVersion}
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-emerald-300">
                        PC v{connectedAgentVersion} · Up to date
                      </span>
                    )
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Windows System Tray + Auto-Tunnel
                    </span>
                  )}
                </div>

                {isConnected && (needsRestart || updateAvailable) && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/12 px-3 py-2.5 text-xs text-amber-100"
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                      <p className="leading-snug">
                        {restartReason ||
                          (updateAvailable
                            ? `Update available: Aria Agent v${bundledAgentVersion} (current: v${connectedAgentVersion || 'legacy'})`
                            : 'Agent updated — restart required to apply changes.')}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isSyncingAgent}
                      onClick={() => void onSyncAgent()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-300 transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer shrink-0"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${isSyncingAgent ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {isSyncingAgent
                          ? 'Updating...'
                          : updateAvailable
                            ? 'Update & Restart'
                            : 'Restart Now'}
                      </span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void onDownload()}
                    disabled={isDownloading}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-3.5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {downloadComplete ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Downloaded pc-agent.zip</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isDownloading
                            ? 'Packaging...'
                            : `Download PC Backend (.zip)`}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void onDownloadExtension()}
                    disabled={isDownloadingExtension}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-400/45 bg-indigo-500/15 px-3.5 py-2.5 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/25 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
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
                            ? 'Packaging...'
                            : 'Download Extension (.zip)'}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setConfirmSyncOpen((prev) => !prev)}
                  disabled={!isConnected || isSyncingAgent}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors disabled:opacity-45 whitespace-nowrap cursor-pointer ${
                    updateAvailable || needsRestart
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      : 'border-white/15 bg-[#080C1A] text-slate-200 hover:border-sky-400/50 hover:text-white'
                  }`}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isSyncingAgent ? 'animate-spin text-sky-400' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isSyncingAgent
                      ? 'Syncing & Restarting...'
                      : 'Update & Restart Aria Agent'}
                  </span>
                </button>

                {confirmSyncOpen && isConnected && !isSyncingAgent && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100">
                    <p className="leading-relaxed">
                      Backs up existing files under <code className="font-mono text-amber-200">./backups/</code>, pushes v{bundledAgentVersion}, and restarts port 3001 while keeping your tunnel active.
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmSyncOpen(false);
                          void onSyncAgent();
                        }}
                        className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 cursor-pointer"
                      >
                        Confirm Sync &amp; Restart
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmSyncOpen(false)}
                        className="rounded-lg border border-white/10 bg-[#080C1A] px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {syncNotice && (
                  <div
                    role={syncNotice.type === 'error' ? 'alert' : 'status'}
                    className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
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

                <ol className="space-y-1.5 border-t border-white/10 pt-3 text-xs text-slate-400">
                  <li>
                    <span className="font-mono text-sky-300 mr-1.5">1.</span>
                    Download &amp; extract <code className="font-mono text-slate-300">pc-agent.zip</code> on your Windows PC.
                  </li>
                  <li>
                    <span className="font-mono text-sky-300 mr-1.5">2.</span>
                    Run <code className="font-mono text-slate-300">start.bat</code> once to launch the System Tray agent &amp; Cloudflare Tunnel.
                  </li>
                  <li>
                    <span className="font-mono text-sky-300 mr-1.5">3.</span>
                    Copy the Quick Tunnel URL from the tray or setup window and click Connect above.
                  </li>
                </ol>
              </div>
            </>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-3">
              {/* PC Health Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="aria-glass-inner rounded-xl p-3">
                  <span className="text-[11px] text-slate-400">PC Network</span>
                  <p
                    className={`mt-1 text-xs font-semibold ${
                      offlineMode || pcHealth?.offlineMode
                        ? 'text-amber-300'
                        : isConnected
                          ? 'text-emerald-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {!isConnected
                      ? 'Disconnected'
                      : offlineMode || pcHealth?.offlineMode
                        ? 'Offline (Cached)'
                        : 'Online'}
                  </p>
                </div>
                <div className="aria-glass-inner rounded-xl p-3">
                  <span className="text-[11px] text-slate-400">Cache Hits</span>
                  <p className="mt-1 font-mono text-xs font-semibold text-slate-100 tabular-nums">
                    {pcHealth?.cacheHitCount ?? cacheStats?.cacheHitCount ?? 0}
                  </p>
                </div>
                <div className="aria-glass-inner rounded-xl p-3">
                  <span className="text-[11px] text-slate-400">Cache Used</span>
                  <p className="mt-1 font-mono text-xs font-semibold text-slate-100 tabular-nums">
                    {pcHealth?.cacheMbUsed ?? cacheStats?.totalMb ?? 0} MB
                  </p>
                </div>
                <div className="aria-glass-inner rounded-xl p-3">
                  <span className="text-[11px] text-slate-400">Pending Retries</span>
                  <p className="mt-1 font-mono text-xs font-semibold text-slate-100 tabular-nums">
                    {pcHealth?.pendingRetries ?? 0}
                  </p>
                </div>
              </div>

              <div className="aria-glass-inner flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5">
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080C1A] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-red-500/40 hover:text-red-200 transition-colors disabled:opacity-45 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isClearingCache
                      ? 'Clearing...'
                      : 'Clear Cache (Keep Queue/Pinned)'}
                  </span>
                </button>
              </div>

              {skippedTracks.length > 0 && (
                <div className="aria-glass-inner rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      <span>Skipped Background Downloads ({skippedTracks.length})</span>
                    </span>
                  </div>
                  <div className="aria-scroll max-h-36 overflow-y-auto space-y-1.5">
                    {skippedTracks.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#080C1A] px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-200">
                            {entry.title || entry.query}
                          </p>
                          <p className="truncate text-[11px] text-amber-200/85">
                            {entry.reason} · {formatLogTime(entry.skippedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onRetrySkippedTrack && (
                            <button
                              type="button"
                              onClick={() => onRetrySkippedTrack(entry.id)}
                              disabled={!isConnected}
                              className="inline-flex items-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-45 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>Retry</span>
                            </button>
                          )}
                          {onDismissSkippedTrack && (
                            <button
                              type="button"
                              onClick={() => onDismissSkippedTrack(entry.id)}
                              aria-label={`Dismiss ${entry.title || entry.query}`}
                              className="rounded p-0.5 text-slate-500 hover:text-red-300 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="aria-glass-inner rounded-xl p-3">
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
                  <div className="aria-scroll max-h-64 overflow-y-auto space-y-1.5 font-mono text-xs">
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
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {AGENT_FILES.map((file) => {
                  const isActive = file.path === selectedFile.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedFilePath(file.path)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                          : 'border-white/10 bg-[#080C1A] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <FileCode2 className="h-3 w-3" aria-hidden="true" />
                      <span>{file.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="aria-glass-inner overflow-hidden rounded-xl">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
                  <span className="font-mono text-xs text-slate-400 truncate">
                    {selectedFile.path}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyFile()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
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
                <pre className="aria-scroll max-h-64 overflow-auto p-3 font-mono text-xs leading-relaxed text-slate-300">
                  <code>{selectedFile.content}</code>
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
