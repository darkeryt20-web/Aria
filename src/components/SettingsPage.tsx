import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  GitBranch,
  HardDrive,
  KeyRound,
  Laptop,
  Link2,
  MessageSquare,
  Mic,
  Music,
  PlugZap,
  Power,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldCheck,
  Smile,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { AGENT_FILES } from '../utils/pcAgentBundle';
import { STT_LANGUAGES } from '../hooks/useAriaVoiceInput';
import {
  VOICE_CATEGORIES,
  getSourceBadgeLabel,
  type UnifiedVoiceEntry,
  type VoiceCategoryId,
  type VoiceSourceTag,
} from '../utils/voiceCatalog';
import { DiscordDiagnosticsPanel } from './DiscordDiagnosticsPanel';
import {
  collectPermissionsSnapshot,
  requestMicrophonePermission,
  requestNotificationPermission,
} from '../utils/permissions';
import type {
  AppProfileSettings,
  AuthVaultStatus,
  AvatarScale,
  CacheStats,
  ConnectionStatus,
  DiscordAlertStyle,
  DiscordDiagnosticsResult,
  DiscordDmEvent,
  DiscordListenerStatus,
  DiscordOnlineUserInspection,
  GeminiModelId,
  GithubPushAuthStatus,
  GithubPushResult,
  GithubPushScope,
  GithubPushStage,
  GithubUpdateStatus,
  PcHealthMetrics,
  PcLogEntry,
  PermissionState,
  PermissionsSnapshot,
  PresenceMode,
  SettingsSectionId,
  SkippedTrackEntry,
  StorageHealthInfo,
  TrainDbRecord,
  TrainRecordKind,
  VisualizerMode,
  VoiceTonePreference,
} from '../types/chat';
import type { SyncNotice } from './AgentSetupPanel';

interface SettingsPageProps {
  section: SettingsSectionId;
  onSelectSection: (section: SettingsSectionId) => void;
  onBackToWorkspace: () => void;
  onOpenSetupWizard: () => void;
  settings: AppProfileSettings;
  onUpdateSettings: (patch: Partial<AppProfileSettings>) => void;
  tunnelUrl: string;
  tunnelOffline?: boolean;
  onTunnelUrlChange: (url: string) => void;
  status: ConnectionStatus;
  latencyMs: number | null;
  errorMessage: string | null;
  autoReconnectNote: string | null;
  onConnect: (overrideUrl?: string) => void;
  onDisconnect: () => void;
  selectedModel: GeminiModelId;
  onModelChange: (model: GeminiModelId) => void;
  aiConfigured: boolean | null;
  isDesktopLocalMode?: boolean;
  localAiStatus?: {
    configured: boolean;
    masked: string;
    source: string;
    model?: string;
  } | null;
  isSavingLocalAiKey?: boolean;
  isTestingLocalAiKey?: boolean;
  localAiNotice?: { kind: 'success' | 'error' | 'info'; text: string } | null;
  onSaveAndTestLocalAiKey?: (apiKey: string) => Promise<void>;
  onClearLocalAiKey?: () => Promise<void>;
  onTestBootGreeting: () => void;
  // Agent bundle & desktop shell downloads
  onDownloadAgentZip: () => Promise<void>;
  isDownloadingAgentZip: boolean;
  agentZipComplete: boolean;
  onDownloadDesktopZip: () => Promise<void>;
  isDownloadingDesktopZip: boolean;
  desktopZipComplete: boolean;
  onDownloadExtension: () => Promise<void>;
  isDownloadingExtension: boolean;
  extensionDownloadComplete: boolean;
  connectedAgentVersion?: string;
  bundledAgentVersion: string;
  updateAvailable: boolean;
  needsRestart: boolean;
  restartReason: string | null;
  onSyncAgent: () => Promise<void>;
  isSyncingAgent: boolean;
  syncNotice: SyncNotice | null;
  // GitHub Self-Update (dual architecture alongside Web Sync)
  githubUpdateStatus?: GithubUpdateStatus | null;
  isCheckingGithubUpdate?: boolean;
  isApplyingGithubUpdate?: boolean;
  onCheckGithubUpdates?: () => Promise<void>;
  onApplyGithubUpdate?: () => Promise<void>;
  onToggleAutoCheckGithubUpdates?: (enabled: boolean) => Promise<void>;
  // Manual Upload to GitHub (Bundles & Remote Agent Sync)
  githubPushAuthStatus?: GithubPushAuthStatus | null;
  githubPushStage?: GithubPushStage;
  githubPushStageMessage?: string;
  githubPushResult?: GithubPushResult | null;
  isPushingToGithub?: boolean;
  onCheckGithubPushAuth?: () => Promise<void>;
  onPushToGithub?: (opts: {
    branch: string;
    commitMessage: string;
    scope: GithubPushScope;
  }) => Promise<GithubPushResult | null>;
  onResetGithubPushState?: () => void;
  // Logs & Cache
  pcLogs: PcLogEntry[];
  cacheStats?: CacheStats;
  pcHealth?: PcHealthMetrics;
  offlineMode?: boolean;
  skippedTracks?: SkippedTrackEntry[];
  onRetrySkippedTrack?: (id: string) => void;
  onDismissSkippedTrack?: (id: string) => void;
  onClearCache: () => Promise<void>;
  isClearingCache: boolean;
  // Voice & Wake Word
  ttsSupported: boolean;
  ttsMuted: boolean;
  ttsVoices: SpeechSynthesisVoice[];
  ttsVoiceURI: string;
  ttsRate: number;
  ttsPitch: number;
  ttsDuckingEnabled: boolean;
  voiceCatalog?: UnifiedVoiceEntry[];
  voiceCategoryCounts?: Record<VoiceCategoryId, number>;
  activeVoiceId?: string;
  activeVoiceLabel?: string | null;
  bestEnglishVoiceLabel?: string | null;
  bestSinhalaVoiceLabel?: string | null;
  isLoadingVoices?: boolean;
  voiceFallbackNotice?: string | null;
  onRefreshVoiceCatalog?: () => Promise<void> | void;
  onSelectAndTestVoice?: (entry: UnifiedVoiceEntry) => void;
  onSelectVoiceEntry?: (entry: UnifiedVoiceEntry) => void;
  sttSupported: boolean;
  sttLang: 'auto' | 'en-US' | 'si-LK';
  sttAutoSend: boolean;
  sttDuckOnListen: boolean;
  sttPushToTalk: boolean;
  sttCommandGuard: boolean;
  sttWakeWord: boolean;
  wakeState: 'off' | 'standby' | 'active' | 'cooldown';
  micPermission?: 'granted' | 'prompt' | 'denied' | 'unsupported';
  micDevices?: Array<{ deviceId: string; label: string; groupId?: string }>;
  selectedMicId?: string;
  micFallbackNotice?: string | null;
  onSelectMicId?: (deviceId: string) => void;
  onRefreshMicDevices?: () => Promise<unknown> | void;
  wakeDebugLine?: string | null;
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
  onSttWakeWordChange: (enabled: boolean) => void;
  onEnableMicAndWakeWord?: () => Promise<boolean> | boolean;
  onTestTtsVoice: () => void;
  // Storage & Train DB
  storageHealth: StorageHealthInfo | null;
  trainRecords: TrainDbRecord[];
  isLoadingTrainDb: boolean;
  isDeletingDb?: boolean;
  deleteDbNotice?: SyncNotice | null;
  onRefreshStorageAndTrainDb: () => Promise<void>;
  onDeleteTrainRecord: (id: string) => Promise<void>;
  onResetTrainDb: () => Promise<void>;
  onExportTrainDb: () => Promise<void>;
  onDeleteDb?: (opts: { backup: boolean }) => Promise<void>;
  // Discord & Auth Vault
  discordStatus?: DiscordListenerStatus;
  discordHistory: DiscordDmEvent[];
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
  discordDiagnostics: DiscordDiagnosticsResult | null;
  isRunningDiscordDiagnostics: boolean;
  onRunDiscordDiagnostics: () => Promise<void>;
  discordInspection: DiscordOnlineUserInspection | null;
  isInspectingOnlineUser: boolean;
  onInspectOnlineUser: (nextIndex?: number) => Promise<void>;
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
  pcAutoStartEnabled?: boolean;
}

const SECTION_NAV: Array<{
  id: SettingsSectionId;
  label: string;
  description: string;
  icon: typeof User;
}> = [
  {
    id: 'profile',
    label: 'Profile & Setup',
    description: 'Name & preferences',
    icon: User,
  },
  {
    id: 'appearance',
    label: 'Visualizer & Avatar',
    description: 'Music FX, AI Face & motion',
    icon: Activity,
  },
  {
    id: 'connection',
    label: 'Desktop & Sync',
    description: 'Local AI, startup & updates',
    icon: PlugZap,
  },
  {
    id: 'voice',
    label: 'Voice & Wake Word',
    description: 'Browser TTS & "Aria..."',
    icon: Volume2,
  },
  {
    id: 'permissions',
    label: 'Permissions',
    description: 'Mic, alerts & autostart',
    icon: ShieldCheck,
  },
  {
    id: 'storage',
    label: 'Storage & Train DB',
    description: 'SQLite, runtime & exports',
    icon: Database,
  },
  {
    id: 'discord',
    label: 'Discord & Auth Vault',
    description: 'Listener, DMs & cookies',
    icon: MessageSquare,
  },
];

function PermissionStatusBadge({ state }: { state: PermissionState }) {
  if (state === 'granted') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Granted
      </span>
    );
  }
  if (state === 'blocked') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-400/35 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-300 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        Blocked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 whitespace-nowrap">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      {state === 'unsupported' ? 'Web / Unsupported' : 'Pending'}
    </span>
  );
}

function formatLogTime(isoString?: string | null): string {
  if (!isoString) return '—';
  try {
    return new Date(isoString).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function SettingsPage(props: SettingsPageProps) {
  const {
    section,
    onSelectSection,
    onBackToWorkspace,
    onOpenSetupWizard,
    settings,
    onUpdateSettings,
    tunnelUrl,
    tunnelOffline = false,
    onTunnelUrlChange,
    status,
    latencyMs,
    errorMessage,
    autoReconnectNote,
    onConnect,
    onDisconnect,
    selectedModel,
    onModelChange,
    aiConfigured,
    onTestBootGreeting,
    onDownloadAgentZip,
    isDownloadingAgentZip,
    agentZipComplete,
    onDownloadDesktopZip,
    isDownloadingDesktopZip,
    desktopZipComplete,
    onDownloadExtension,
    isDownloadingExtension,
    extensionDownloadComplete,
    connectedAgentVersion,
    bundledAgentVersion,
    updateAvailable,
    needsRestart,
    restartReason,
    onSyncAgent,
    isSyncingAgent,
    syncNotice,
    githubUpdateStatus = null,
    isCheckingGithubUpdate = false,
    isApplyingGithubUpdate = false,
    onCheckGithubUpdates,
    onApplyGithubUpdate,
    onToggleAutoCheckGithubUpdates,
    githubPushAuthStatus = null,
    githubPushStage = 'idle',
    githubPushStageMessage = '',
    githubPushResult = null,
    isPushingToGithub = false,
    onCheckGithubPushAuth,
    onPushToGithub,
    onResetGithubPushState,
    pcLogs,
    cacheStats,
    pcHealth,
    offlineMode = false,
    skippedTracks = [],
    onRetrySkippedTrack,
    onDismissSkippedTrack,
    onClearCache,
    isClearingCache,
    ttsSupported,
    ttsMuted,
    ttsVoices,
    ttsVoiceURI: _ttsVoiceURI,
    ttsRate,
    ttsPitch,
    ttsDuckingEnabled,
    voiceCatalog = [],
    voiceCategoryCounts,
    activeVoiceId = 'preset:en_si_best',
    activeVoiceLabel = null,
    bestEnglishVoiceLabel = null,
    bestSinhalaVoiceLabel = null,
    isLoadingVoices = false,
    voiceFallbackNotice = null,
    onRefreshVoiceCatalog,
    onSelectAndTestVoice,
    onSelectVoiceEntry,
    sttSupported,
    sttLang,
    sttAutoSend,
    sttDuckOnListen,
    sttPushToTalk,
    sttCommandGuard,
    sttWakeWord,
    wakeState,
    micPermission = 'prompt',
    micDevices = [],
    selectedMicId = '',
    micFallbackNotice = null,
    onSelectMicId,
    onRefreshMicDevices,
    wakeDebugLine = null,
    onToggleTtsMute,
    onTtsVoiceChange: _onTtsVoiceChange,
    onTtsRateChange,
    onTtsPitchChange,
    onTtsDuckingChange,
    onSttLangChange,
    onSttAutoSendChange,
    onSttDuckOnListenChange,
    onSttPushToTalkChange,
    onSttCommandGuardChange,
    onSttWakeWordChange,
    onEnableMicAndWakeWord,
    onTestTtsVoice,
    storageHealth,
    trainRecords,
    isLoadingTrainDb,
    isDeletingDb = false,
    deleteDbNotice = null,
    onRefreshStorageAndTrainDb,
    onDeleteTrainRecord,
    onResetTrainDb,
    onExportTrainDb,
    onDeleteDb,
    discordStatus,
    discordHistory,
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
    discordDiagnostics,
    isRunningDiscordDiagnostics,
    onRunDiscordDiagnostics,
    discordInspection,
    isInspectingOnlineUser,
    onInspectOnlineUser,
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
    pcAutoStartEnabled = false,
    isDesktopLocalMode = false,
    localAiStatus = null,
    isSavingLocalAiKey = false,
    isTestingLocalAiKey = false,
    localAiNotice = null,
    onSaveAndTestLocalAiKey,
    onClearLocalAiKey,
  } = props;

  const isDesktop = Boolean(window.ariaDesktop?.isDesktop);
  const isConnected = status === 'connected';

  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);
  const [githubUploadOpen, setGithubUploadOpen] = useState(false);
  const [githubBranchDraft, setGithubBranchDraft] = useState('main');
  const [githubCommitMsgDraft, setGithubCommitMsgDraft] = useState(
    `chore(release): sync Web bundle v${bundledAgentVersion}`,
  );
  const [githubScopeDraft, setGithubScopeDraft] = useState<GithubPushScope>('web_bundles');
  const [showLogsSubtab, setShowLogsSubtab] = useState<'logs' | 'files'>('logs');
  const [selectedFilePath, setSelectedFilePath] = useState<string>(AGENT_FILES[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [discordTokenDraft, setDiscordTokenDraft] = useState('');
  const [localGeminiKeyDraft, setLocalGeminiKeyDraft] = useState('');
  const [showLocalGeminiKey, setShowLocalGeminiKey] = useState(false);
  const [isDragOverAuth, setIsDragOverAuth] = useState(false);
  const [confirmResetTrain, setConfirmResetTrain] = useState(false);
  const [confirmDeleteDbOpen, setConfirmDeleteDbOpen] = useState(false);
  const [backupBeforeDeleteDb, setBackupBeforeDeleteDb] = useState(true);
  const [trainSearch, setTrainSearch] = useState('');
  const [trainKindFilter, setTrainKindFilter] = useState<'all' | TrainRecordKind>('all');

  const [perms, setPerms] = useState<PermissionsSnapshot>({
    microphone: 'pending',
    notifications: 'pending',
    localBridge: 'pending',
    autostart: 'pending',
    checkedAt: '',
  });
  const [checkingPerms, setCheckingPerms] = useState(false);
  const [desktopAutostart, setDesktopAutostart] = useState(pcAutoStartEnabled);

  const refreshPermissions = useCallback(async () => {
    setCheckingPerms(true);
    try {
      const snap = await collectPermissionsSnapshot({
        tunnelUrl,
        agentPort: settings.agentPort || 3001,
        isSocketConnected: isConnected,
        pcAutoStartEnabled: desktopAutostart,
        allowRemoteLocalProbe: Boolean(settings.localBridgeEnabled),
        tunnelOffline,
      });
      setPerms(snap);
      if (window.ariaDesktop?.getAutoStartStatus) {
        const auto = await window.ariaDesktop.getAutoStartStatus().catch(() => null);
        if (auto) setDesktopAutostart(auto.autoStartEnabled);
      }
    } finally {
      setCheckingPerms(false);
    }
  }, [tunnelUrl, tunnelOffline, settings.agentPort, settings.localBridgeEnabled, isConnected, desktopAutostart]);

  useEffect(() => {
    if (section === 'permissions') {
      void refreshPermissions();
    }
  }, [section, refreshPermissions]);

  useEffect(() => {
    if (section === 'storage') {
      void onRefreshStorageAndTrainDb();
    }
  }, [section, onRefreshStorageAndTrainDb]);

  const filteredTrainRecords = useMemo(() => {
    const q = trainSearch.trim().toLowerCase();
    return trainRecords.filter((rec) => {
      if (trainKindFilter !== 'all' && rec.kind !== trainKindFilter) return false;
      if (!q) return true;
      return (
        rec.inputKey.toLowerCase().includes(q) ||
        rec.targetValue.toLowerCase().includes(q) ||
        rec.kind.toLowerCase().includes(q)
      );
    });
  }, [trainRecords, trainSearch, trainKindFilter]);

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

  const handleToggleAutostart = async () => {
    const next = !desktopAutostart;
    if (window.ariaDesktop?.setAutoStartEnabled) {
      const res = await window.ariaDesktop.setAutoStartEnabled(next);
      setDesktopAutostart(res.autoStartEnabled);
      setPerms((prev) => ({
        ...prev,
        autostart: res.autoStartEnabled ? 'granted' : 'pending',
      }));
    } else {
      setDesktopAutostart(next);
      setPerms((prev) => ({
        ...prev,
        autostart: next ? 'granted' : 'pending',
      }));
    }
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row bg-[#060914] text-slate-100">
      {/* Left Navigation Rail */}
      <aside
        aria-label="Settings sections"
        className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#080C1B]/80 p-3 lg:p-4 flex lg:flex-col gap-1.5 overflow-x-auto"
      >
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="hidden lg:inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#0C1226] px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-400/40 hover:text-white transition-colors mb-2 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          <span>Back to Workspace</span>
        </button>

        <div className="flex lg:flex-col gap-1 min-w-max lg:min-w-0">
          {SECTION_NAV.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors whitespace-nowrap lg:whitespace-normal cursor-pointer ${
                  active
                    ? 'bg-sky-500/15 text-sky-100 border border-sky-400/35'
                    : 'border border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-sky-300' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight">{item.label}</p>
                  <p className="hidden lg:block text-[11px] text-slate-400 truncate mt-0.5">
                    {item.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="hidden lg:block mt-auto pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={onOpenSetupWizard}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/20 transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Re-run Setup Wizard</span>
          </button>
        </div>
      </aside>

      {/* Scrollable Content Pane */}
      <div className="aria-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-4xl space-y-6">
          {/* SECTION 1: PROFILE & SETUP */}
          {section === 'profile' && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                    Profile &amp; Setup
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Stored locally in <code className="font-mono text-slate-300">./runtime/settings.json</code> and synced to SQLite.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenSetupWizard}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Setup Wizard</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-1.5">
                  <label htmlFor="settings-user-name" className="text-xs font-semibold text-slate-200">
                    Your Preferred Name
                  </label>
                  <input
                    id="settings-user-name"
                    type="text"
                    maxLength={32}
                    value={settings.userName}
                    onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                    placeholder="Alex"
                    className="w-full rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-400">
                    Used in app greetings, PC boot greetings, and personalized replies.
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="settings-gemini-model" className="text-xs font-semibold text-slate-200">
                      Auto Model Router
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.autoModelRouting !== false}
                        onChange={(e) =>
                          onUpdateSettings({ autoModelRouting: e.target.checked })
                        }
                        className="h-3.5 w-3.5 rounded accent-sky-400 cursor-pointer"
                      />
                      <span>Auto</span>
                    </label>
                  </div>
                  <select
                    id="settings-gemini-model"
                    disabled={settings.autoModelRouting !== false}
                    value={settings.autoModelRouting !== false ? 'auto' : (settings.manualModelOverride || selectedModel)}
                    onChange={(e) => {
                      const val = e.target.value as GeminiModelId;
                      onUpdateSettings({ manualModelOverride: val });
                      if (val !== 'auto') onModelChange(val);
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-60 cursor-pointer"
                  >
                    <option value="auto">Auto (Task-based: Carbon / Neon / Helium / Hydrogen)</option>
                    <option value="gemini-helium">Gemini Helium (Fast chat &amp; PC commands)</option>
                    <option value="gemini-4-hydrogen">Gemini Hydrogen (Lightweight routing/subtasks)</option>
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fastest)</option>
                    <option value="gemini-4-neon">Gemini Neon (Code/Vision — via Helium on free tier)</option>
                    <option value="gemini-4-carbon">Gemini Carbon (Refactors/Fixes — via Helium on free tier)</option>
                  </select>
                  <p className="text-[11px] text-slate-400">
                    {settings.autoModelRouting !== false
                      ? 'Automatically selects the best tier per task and escalates on errors. Paid tiers (Carbon/Neon) currently run via Gemini Helium.'
                      : 'Manual override active.'}{' '}
                    ({aiConfigured === false ? 'API key missing on server' : 'Server-side proxy active'}).
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-1.5">
                  <label htmlFor="settings-voice-tone" className="text-xs font-semibold text-slate-200">
                    Assistant Voice Tone
                  </label>
                  <select
                    id="settings-voice-tone"
                    value={settings.voiceTone}
                    onChange={(e) =>
                      onUpdateSettings({ voiceTone: e.target.value as VoiceTonePreference })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer"
                  >
                    <option value="warm_concise">Warm &amp; Concise</option>
                    <option value="direct_fast">Direct &amp; Fast</option>
                    <option value="expressive">Expressive &amp; Friendly</option>
                  </select>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-1.5">
                  <label htmlFor="settings-discord-style" className="text-xs font-semibold text-slate-200">
                    Discord Alert Readout Style
                  </label>
                  <select
                    id="settings-discord-style"
                    value={settings.discordAlertStyle}
                    onChange={(e) =>
                      onUpdateSettings({ discordAlertStyle: e.target.value as DiscordAlertStyle })
                    }
                    className="w-full rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer"
                  >
                    <option value="full_readout">Spoken sender + short preview</option>
                    <option value="sender_preview">Sender name only + 5s toast</option>
                    <option value="silent_toast">Silent 5s toast only</option>
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-1.5">
                <label htmlFor="settings-projects-dir" className="text-xs font-semibold text-slate-200">
                  Default Projects Workspace Folder
                </label>
                <input
                  id="settings-projects-dir"
                  type="text"
                  value={settings.defaultProjectsDir || ''}
                  onChange={(e) => onUpdateSettings({ defaultProjectsDir: e.target.value })}
                  placeholder="~/Documents/AriaProjects"
                  className="w-full rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400">
                  Used by Aria&apos;s Code &amp; Website Builder when you don&apos;t specify an exact folder path (e.g., <code className="font-mono text-slate-300">D:\Projects\my-site</code>).
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-2">
                <label htmlFor="settings-profile-notes" className="text-xs font-semibold text-slate-200">
                  Personal Preferences &amp; Context Notes
                </label>
                <textarea
                  id="settings-profile-notes"
                  rows={3}
                  maxLength={600}
                  value={settings.profileNotes}
                  onChange={(e) => onUpdateSettings({ profileNotes: e.target.value })}
                  placeholder="Optional notes injected into Aria's system context (e.g., favorite genres, quiet hours)."
                  className="w-full rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
            </section>
          )}

          {/* SECTION 1B: VISUALIZER & AVATAR */}
          {section === 'appearance' && (
            <section className="space-y-5">
              <div className="border-b border-white/10 pb-4">
                <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                  Visualizer &amp; AI Avatar
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure Aria&apos;s holographic AI face, dual-channel audio separation, and real-time music visualizers.
                </p>
              </div>

              {/* Presence / Avatar Mode & Size Scale */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Smile className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <div>
                    <h2 className="text-xs font-semibold text-slate-100">
                      AI Avatar Style
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Choose Aria&apos;s centerpiece on the main stage. She stays calm and idle while music plays and animates with lip-sync when speaking.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {(
                    [
                      {
                        id: 'cyber_girl',
                        title: 'Cyber Girl Face (Hologram)',
                        desc: 'Detailed holographic female AI with flowing neural filaments, HUD iris rings, and multi-layer lip-sync.',
                      },
                      {
                        id: 'face',
                        title: 'Simple Vector Face',
                        desc: 'Clean minimalist geometric AI face with smooth blinks and speech viseme mouth.',
                      },
                      {
                        id: 'ball',
                        title: 'Energy Orb (Core Ball)',
                        desc: '3D-shaded holographic sphere pulsing cleanly with Aria’s voice resonance.',
                      },
                      {
                        id: 'circle',
                        title: 'Minimal Neon Ring',
                        desc: 'Radial cybernetic ring with vocal spectrum spikes around the core.',
                      },
                      {
                        id: 'none',
                        title: 'None (Visualizer Focus)',
                        desc: 'Hides the avatar so the selected Music Visualizer fills the main stage.',
                      },
                    ] as Array<{ id: PresenceMode; title: string; desc: string }>
                  ).map((opt) => {
                    const active = settings.presenceMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ presenceMode: opt.id })}
                        aria-pressed={active}
                        className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-sky-400/55 bg-sky-500/15 text-slate-50'
                            : 'border-white/10 bg-[#070B17] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <p className="text-xs font-semibold">{opt.title}</p>
                        <p className="mt-1 text-[11px] text-slate-400 leading-snug">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Avatar Size Scale */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Avatar Size Scale
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Adjust centerpiece prominence on the main stage.
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label="Avatar size scale"
                    className="inline-flex items-center rounded-lg border border-white/10 bg-[#070B17] p-0.5"
                  >
                    {(
                      [
                        { id: 'compact', label: 'Compact' },
                        { id: 'standard', label: 'Standard' },
                        { id: 'prominent', label: 'Prominent' },
                      ] as Array<{ id: AvatarScale; label: string }>
                    ).map((scaleOpt) => {
                      const active = (settings.avatarScale || 'standard') === scaleOpt.id;
                      return (
                        <button
                          key={scaleOpt.id}
                          type="button"
                          onClick={() => onUpdateSettings({ avatarScale: scaleOpt.id })}
                          aria-pressed={active}
                          className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                              : 'border border-transparent text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {scaleOpt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Music Visualizer Style */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-violet-400" aria-hidden="true" />
                  <div>
                    <h2 className="text-xs font-semibold text-slate-100">
                      Audio-Reactive Music Visualizer
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Driven strictly by the Music Audio Engine (Web Audio FFT bands &amp; active playback).
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {(
                    [
                      {
                        id: 'bars',
                        title: 'Bars (Spectrum EQ)',
                        desc: 'Multi-band frequency analyzer with falling peak-hold indicators.',
                      },
                      {
                        id: 'circle',
                        title: 'Circle (Radial Ring)',
                        desc: 'Expanding bass pulse ring surrounded by 360-degree frequency spikes.',
                      },
                      {
                        id: 'ball',
                        title: 'Ball (3D-Shaded Orb)',
                        desc: 'Morphing shaded sphere with sub-bass breathing and treble ripples.',
                      },
                      {
                        id: 'waveform',
                        title: 'Waveform (Oscilloscope)',
                        desc: 'Live time-domain audio ribbon with subtle harmonic echo trace.',
                      },
                      {
                        id: 'off',
                        title: 'Minimal (Subtle Glow)',
                        desc: 'Low-CPU subtle ambient energy line when music is active.',
                      },
                    ] as Array<{ id: VisualizerMode; title: string; desc: string }>
                  ).map((opt) => {
                    const active = settings.visualizerMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateSettings({ visualizerMode: opt.id })}
                        aria-pressed={active}
                        className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-violet-400/55 bg-violet-500/15 text-slate-50'
                            : 'border-white/10 bg-[#070B17] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <p className="text-xs font-semibold">{opt.title}</p>
                        <p className="mt-1 text-[11px] text-slate-400 leading-snug">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dual-Engine Separation, Sensitivity & Reduced Motion */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022] divide-y divide-white/10">
                <label className="flex items-center justify-between gap-4 px-4 py-3.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Separate Audio Reactivity: Music Visualizer only on Music, Face only on Voice
                    </p>
                    <p className="text-[11px] text-slate-400">
                      When on, music drives only the visualizer while the Cyber Girl avatar stays calm until Aria speaks.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.separateAudioReactivity !== false}
                    onChange={(e) =>
                      onUpdateSettings({ separateAudioReactivity: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </label>

                <div className="px-4 py-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="settings-reactivity-sensitivity"
                      className="font-semibold text-slate-100"
                    >
                      Audio Reactivity Sensitivity (Music)
                    </label>
                    <span className="font-mono text-violet-300 tabular-nums">
                      {(settings.reactivitySensitivity ?? 1.0).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    id="settings-reactivity-sensitivity"
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.05}
                    value={settings.reactivitySensitivity ?? 1.0}
                    onChange={(e) =>
                      onUpdateSettings({
                        reactivitySensitivity: Number(e.target.value),
                      })
                    }
                    className="w-full accent-violet-400 cursor-pointer"
                  />
                  <p className="text-[11px] text-slate-400">
                    Boosts subtle frequencies or tames heavy bass across all music visualizer modes.
                  </p>
                </div>

                <div className="px-4 py-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="settings-voice-sync-sensitivity"
                      className="font-semibold text-slate-100"
                    >
                      Voice Sync Sensitivity (AI Lip-Sync &amp; Vocal Ring)
                    </label>
                    <span className="font-mono text-sky-300 tabular-nums">
                      {(settings.voiceSyncSensitivity ?? 1.0).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    id="settings-voice-sync-sensitivity"
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.05}
                    value={settings.voiceSyncSensitivity ?? 1.0}
                    onChange={(e) =>
                      onUpdateSettings({
                        voiceSyncSensitivity: Number(e.target.value),
                      })
                    }
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <p className="text-[11px] text-slate-400">
                    Controls jaw aperture, lip-sync expressiveness, and vocal ring pulse when Aria speaks.
                  </p>
                </div>

                <label className="flex items-center justify-between gap-4 px-4 py-3.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Reduced Motion &amp; Low-CPU Canvas Mode
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Disables ambient swaying, blinking, and continuous idle animations.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.reducedMotion)}
                    onChange={(e) =>
                      onUpdateSettings({ reducedMotion: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </label>
              </div>
            </section>
          )}

          {/* SECTION 2: DESKTOP & SYNC */}
          {section === 'connection' && (
            <section className="space-y-5">
              <div className="border-b border-white/10 pb-4">
                <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                  Desktop &amp; Sync
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isDesktopLocalMode || isDesktop
                    ? 'Configure Local AI, desktop startup behavior, and PC backend updates. Web links and Web Connection controls live in your system tray menu.'
                    : 'Connect to your PC Agent via Cloudflare Tunnel or local address, and manage desktop startup & updates.'}
                </p>
              </div>

              {/* Standalone Desktop Local AI Key Card */}
              {isDesktopLocalMode && (
                <div
                  id="settings-local-ai-card"
                  className="rounded-xl border border-sky-400/25 bg-[#0B1022] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-sky-400" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-semibold text-slate-100">
                          Local AI (Standalone Desktop Agent)
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Runs Gemini &amp; Discord tools directly on <code className="font-mono text-slate-300">pc-agent</code> with zero Web UI dependency.
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-mono ${
                        localAiStatus?.configured || aiConfigured
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                          : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          localAiStatus?.configured || aiConfigured ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                      />
                      {localAiStatus?.configured
                        ? `Configured ${localAiStatus.masked || ''} (${localAiStatus.source})`
                        : aiConfigured
                          ? 'Configured'
                          : 'Not configured'}
                    </span>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!onSaveAndTestLocalAiKey) return;
                      void onSaveAndTestLocalAiKey(localGeminiKeyDraft).then(() => {
                        setLocalGeminiKeyDraft('');
                      });
                    }}
                    className="space-y-2.5"
                  >
                    <label htmlFor="settings-local-gemini-key" className="block text-[11px] font-medium text-slate-300">
                      Gemini API Key (Local Agent)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1 min-w-0">
                        <input
                          id="settings-local-gemini-key"
                          type={showLocalGeminiKey ? 'text' : 'password'}
                          autoComplete="off"
                          spellCheck={false}
                          value={localGeminiKeyDraft}
                          onChange={(e) => setLocalGeminiKeyDraft(e.target.value)}
                          placeholder={
                            localAiStatus?.configured
                              ? `Saved (${localAiStatus.masked || '••••'}) — paste to replace`
                              : 'Paste your Gemini API key (AIza...)'
                          }
                          className="w-full rounded-lg border border-white/15 bg-[#070B17] py-2 pl-3 pr-9 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLocalGeminiKey((v) => !v)}
                          aria-label={showLocalGeminiKey ? 'Hide API key' : 'Show API key'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          {showLocalGeminiKey ? (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={
                          isSavingLocalAiKey ||
                          isTestingLocalAiKey ||
                          (!localGeminiKeyDraft.trim() && !localAiStatus?.configured)
                        }
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {(isSavingLocalAiKey || isTestingLocalAiKey) && (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        )}
                        <span>
                          {isSavingLocalAiKey
                            ? 'Saving...'
                            : isTestingLocalAiKey
                              ? 'Testing...'
                              : localGeminiKeyDraft.trim()
                                ? 'Save & Test'
                                : 'Test Key'}
                        </span>
                      </button>
                      {localAiStatus?.configured && localAiStatus.source === 'settings' && onClearLocalAiKey && (
                        <button
                          type="button"
                          disabled={isSavingLocalAiKey || isTestingLocalAiKey}
                          onClick={() => void onClearLocalAiKey()}
                          className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-500/20 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </form>

                  {localAiNotice && (
                    <p
                      className={`text-[11px] font-medium ${
                        localAiNotice.kind === 'success'
                          ? 'text-emerald-300'
                          : localAiNotice.kind === 'error'
                            ? 'text-red-300'
                            : 'text-sky-300'
                      }`}
                    >
                      {localAiNotice.text}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Stored strictly inside <code className="font-mono text-slate-400">./runtime/settings.json</code> and excluded from all downloads and zip bundles.
                  </p>
                </div>
              )}

              {/* Web UI Remote Connection Card (strictly hidden in Desktop App — tray manages links there) */}
              {!isDesktopLocalMode && !isDesktop && (
                <div
                  id="settings-web-connection-card"
                  className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Server className="h-4 w-4 text-sky-400" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-semibold text-slate-100">
                          Web Connection / PC Agent URL
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Enter your Cloudflare Tunnel URL or local PC Agent address to connect remotely from the Web UI.
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-mono ${
                        isConnected
                          ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                          : status === 'connecting'
                            ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                            : 'border-white/15 bg-white/5 text-slate-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isConnected
                            ? 'bg-emerald-400'
                            : status === 'connecting'
                              ? 'bg-sky-400 animate-pulse'
                              : 'bg-slate-500'
                        }`}
                      />
                      {isConnected
                        ? latencyMs != null
                          ? `Connected · ${latencyMs}ms`
                          : 'Connected'
                        : status === 'connecting'
                          ? 'Connecting...'
                          : 'Disconnected'}
                    </span>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (isConnected) {
                        onDisconnect();
                      } else {
                        onConnect(tunnelUrl);
                      }
                    }}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      id="settings-web-agent-url"
                      type="url"
                      value={tunnelUrl}
                      onChange={(e) => onTunnelUrlChange(e.target.value)}
                      placeholder="https://your-tunnel.trycloudflare.com or http://127.0.0.1:3001"
                      className="flex-1 min-w-0 rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                    {isConnected ? (
                      <button
                        type="button"
                        onClick={onDisconnect}
                        className="rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap cursor-pointer"
                      >
                        Disconnect
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={!tunnelUrl.trim() || status === 'connecting'}
                        className="rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        {status === 'connecting' ? 'Connecting...' : 'Connect'}
                      </button>
                    )}
                  </form>

                  {(errorMessage || autoReconnectNote) && (
                    <p className="text-[11px] text-slate-400">
                      {errorMessage || autoReconnectNote}
                    </p>
                  )}
                </div>
              )}

              {/* Startup & Tray Behavior (Web Connection lives in System Tray) */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022] divide-y divide-white/10">
                <label className="flex items-center justify-between gap-4 px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Auto-Connect Local Desktop Agent
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Connect directly to port {settings.agentPort || 3001} on launch. Remote Web link controls are in the system tray menu.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoConnectDesktop}
                    onChange={(e) =>
                      onUpdateSettings({ autoConnectDesktop: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">PC Boot Greeting</p>
                    <p className="text-[11px] text-slate-400">
                      Speak a rotating, non-repeating time-aware greeting on PC boot using Browser TTS.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={onTestBootGreeting}
                      className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap cursor-pointer"
                    >
                      Test Boot Greeting
                    </button>
                    <input
                      type="checkbox"
                      aria-label="Enable PC Boot Greeting"
                      checked={settings.pcBootGreetingEnabled}
                      onChange={(e) =>
                        onUpdateSettings({ pcBootGreetingEnabled: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-4 px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Minimize to System Tray on Close {isDesktop ? '(Active Desktop Shell)' : '(Desktop Mode)'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Clicking the close button hides Aria to the OS tray while keeping voice &amp; Discord alerts active.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.minimizeToTray}
                    onChange={(e) => {
                      const next = e.target.checked;
                      onUpdateSettings({ minimizeToTray: next });
                      void window.ariaDesktop?.setMinimizeToTray?.(next);
                    }}
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </label>

                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">Local PC Agent Port</p>
                    <p className="text-[11px] text-slate-400">Default local bridge HTTP &amp; Socket.io port.</p>
                  </div>
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    value={settings.agentPort || 3001}
                    onChange={(e) =>
                      onUpdateSettings({
                        agentPort: Math.min(65535, Math.max(1024, Number(e.target.value) || 3001)),
                      })
                    }
                    className="w-24 rounded-lg border border-white/15 bg-[#070B17] px-3 py-1.5 font-mono text-xs text-slate-100 tabular-nums focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Updates (GitHub Primary + Web Sync Preserved) */}
              {(() => {
                const u = githubUpdateStatus;
                const displayVersion = u?.currentVersion || connectedAgentVersion || bundledAgentVersion;
                const shortCommit = u?.currentCommit ? ` · ${u.currentCommit}` : '';
                const autoCheckOn = settings.autoCheckGithubUpdates !== false;
                const hasGithubUpdate = Boolean(u?.updateAvailable);
                const hasConflict = Boolean(u?.hasConflict || u?.status === 'conflict');
                const isBusy = isCheckingGithubUpdate || isApplyingGithubUpdate || u?.status === 'checking' || u?.status === 'updating';

                let badgeLabel = 'GitHub: Ready';
                let badgeTone = 'border-sky-400/35 bg-sky-500/12 text-sky-200';
                if (u?.status === 'checking' || isCheckingGithubUpdate) {
                  badgeLabel = 'Checking GitHub...';
                  badgeTone = 'border-sky-400/40 bg-sky-500/15 text-sky-100';
                } else if (u?.status === 'updating' || isApplyingGithubUpdate) {
                  badgeLabel = 'Updating...';
                  badgeTone = 'border-amber-400/45 bg-amber-500/15 text-amber-100';
                } else if (hasConflict) {
                  badgeLabel = 'Conflict · Safe';
                  badgeTone = 'border-amber-400/50 bg-amber-500/18 text-amber-200';
                } else if (hasGithubUpdate || updateAvailable) {
                  badgeLabel = hasGithubUpdate ? 'Update available' : 'Web Update available';
                  badgeTone = 'border-amber-400/50 bg-amber-500/20 text-amber-100';
                } else if (u?.status === 'web_synced') {
                  badgeLabel = 'Web Synced';
                  badgeTone = 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200';
                } else if (u?.status === 'up_to_date') {
                  badgeLabel = 'GitHub: Up to date';
                  badgeTone = 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200';
                } else if (u?.status === 'error') {
                  badgeLabel = 'GitHub: Offline';
                  badgeTone = 'border-white/15 bg-white/8 text-slate-300';
                }

                const showApplyButton = Boolean(
                  (hasGithubUpdate && u?.canAutoApply && onApplyGithubUpdate) ||
                  (updateAvailable && isConnected),
                );

                return (
                  <div className="rounded-xl border border-white/10 bg-[#0B1022]/90 backdrop-blur-md p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-100">Updates</span>
                        <span className="font-mono text-[11px] text-slate-300">
                          v{displayVersion}
                          {shortCommit}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold ${badgeTone}`}
                        >
                          {badgeLabel}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {onCheckGithubUpdates && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onCheckGithubUpdates()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-3 py-1.5 text-[11.5px] font-semibold text-slate-100 hover:bg-white/12 disabled:opacity-55 whitespace-nowrap cursor-pointer"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${isCheckingGithubUpdate ? 'animate-spin' : ''}`}
                              aria-hidden="true"
                            />
                            <span>{isCheckingGithubUpdate ? 'Checking...' : 'Check Update'}</span>
                          </button>
                        )}
                        {showApplyButton && (
                          <button
                            type="button"
                            disabled={isBusy || isSyncingAgent}
                            onClick={() => {
                              if (hasGithubUpdate && u?.canAutoApply && onApplyGithubUpdate) {
                                void onApplyGithubUpdate();
                              } else {
                                void onSyncAgent();
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[11.5px] font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-55 whitespace-nowrap cursor-pointer"
                          >
                            <span>
                              {isApplyingGithubUpdate || isSyncingAgent
                                ? 'Updating...'
                                : 'Update & Restart'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] leading-relaxed text-slate-400">
                      {u?.message ||
                        'Checks GitHub (darkeryt20-web/Aria) automatically even when disconnected from the Web UI. Your data, chats, cache, and settings are always preserved.'}
                    </p>

                    {hasConflict && Array.isArray(u?.conflictFiles) && u.conflictFiles.length > 0 && (
                      <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
                        <p className="font-semibold">
                          Local changes detected — update paused safely without wiping files:
                        </p>
                        <p className="mt-1 font-mono text-[10.5px] text-amber-200/90 break-all">
                          {u.conflictFiles.slice(0, 6).join(', ')}
                          {u.conflictFiles.length > 6 ? ` (+${u.conflictFiles.length - 6} more)` : ''}
                        </p>
                      </div>
                    )}

                    <label className="flex items-center justify-between gap-3 rounded-lg border border-white/8 bg-[#070B17]/70 px-3 py-2 cursor-pointer">
                      <span className="text-[11.5px] text-slate-200">
                        Auto-check GitHub updates on startup
                      </span>
                      <input
                        type="checkbox"
                        checked={autoCheckOn}
                        onChange={(e) => {
                          const next = e.target.checked;
                          if (onToggleAutoCheckGithubUpdates) {
                            void onToggleAutoCheckGithubUpdates(next);
                          } else {
                            onUpdateSettings({ autoCheckGithubUpdates: next });
                          }
                        }}
                        className="h-4 w-4 accent-sky-400 cursor-pointer"
                      />
                    </label>
                  </div>
                );
              })()}

              {/* Bundles, Desktop App Shell & Self-Update */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      Bundles &amp; Remote Agent Sync
                    </span>
                    <span className="font-mono text-xs text-sky-300">v{bundledAgentVersion}</span>
                    {isConnected && updateAvailable && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">
                        Update Available
                      </span>
                    )}
                    {isConnected && needsRestart && !updateAvailable && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        Restart required
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {isConnected
                      ? updateAvailable
                        ? `Current: v${connectedAgentVersion || 'legacy'} → Latest: v${bundledAgentVersion}`
                        : `PC v${connectedAgentVersion} · Up to date`
                      : 'Downloads exclude ./runtime/ secrets'}
                  </span>
                </div>

                {isConnected && (needsRestart || updateAvailable) && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/40 bg-amber-500/12 px-3 py-2.5 text-xs text-amber-100"
                  >
                    <p className="flex-1">
                      {restartReason ||
                        (updateAvailable
                          ? `Update available: Aria Agent v${bundledAgentVersion} (current: v${connectedAgentVersion || 'legacy'})`
                          : 'Agent updated — restart required to apply changes.')}
                    </p>
                    <button
                      type="button"
                      disabled={isSyncingAgent}
                      onClick={() => void onSyncAgent()}
                      className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 whitespace-nowrap cursor-pointer"
                    >
                      {isSyncingAgent
                        ? 'Updating...'
                        : updateAvailable
                          ? 'Update & Restart'
                          : 'Restart Now'}
                    </button>
                  </div>
                )}

                {(() => {
                  const canShowGithubUpload = !isDesktop && !isDesktopLocalMode && Boolean(onPushToGithub);
                  return (
                    <div
                      className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${
                        canShowGithubUpload ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
                      }`}
                    >
                  <button
                    type="button"
                    onClick={() => void onDownloadAgentZip()}
                    disabled={isDownloadingAgentZip}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-3 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {agentZipComplete ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>pc-agent.zip Ready</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isDownloadingAgentZip ? 'Packaging...' : 'PC Backend (.zip)'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void onDownloadDesktopZip()}
                    disabled={isDownloadingDesktopZip}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {desktopZipComplete ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Desktop Shell Ready</span>
                      </>
                    ) : (
                      <>
                        <Laptop className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                        <span>
                          {isDownloadingDesktopZip ? 'Packaging...' : 'Desktop App (.zip)'}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void onDownloadExtension()}
                    disabled={isDownloadingExtension}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-3 py-2.5 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/25 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {extensionDownloadComplete ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Extension Ready</span>
                      </>
                    ) : (
                      <>
                        <Puzzle className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                        <span>{isDownloadingExtension ? 'Packaging...' : 'Extension (.zip)'}</span>
                      </>
                    )}
                  </button>

                  {!isDesktop && !isDesktopLocalMode && onPushToGithub && (
                    <button
                      type="button"
                      onClick={() => {
                        onResetGithubPushState?.();
                        setGithubCommitMsgDraft(
                          `chore(release): sync Web bundle v${bundledAgentVersion}`,
                        );
                        setGithubUploadOpen(true);
                        void onCheckGithubPushAuth?.();
                      }}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-2.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25 whitespace-nowrap cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                      <span>Upload to GitHub</span>
                    </button>
                  )}
                </div>
                  );
                })()}

                {githubUploadOpen && !isDesktop && !isDesktopLocalMode && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Upload Release to GitHub"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
                  >
                    <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#090F22]/95 shadow-2xl backdrop-blur-xl p-5 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
                            <GitBranch className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <div>
                            <h3 className="text-sm font-semibold text-slate-100">
                              Upload Release to GitHub
                            </h3>
                            <p className="font-mono text-[11px] text-slate-400">
                              darkeryt20-web/Aria · initializes branch if empty
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isPushingToGithub}
                          onClick={() => setGithubUploadOpen(false)}
                          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 disabled:opacity-45 cursor-pointer"
                          aria-label="Close GitHub Upload dialog"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-300">
                            Target Branch
                          </span>
                          <input
                            type="text"
                            value={githubBranchDraft}
                            disabled={isPushingToGithub}
                            onChange={(e) => setGithubBranchDraft(e.target.value)}
                            placeholder="main"
                            className="w-full rounded-lg border border-white/15 bg-[#060A16] px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                          />
                        </label>

                        <label className="block space-y-1">
                          <span className="text-[11px] font-medium text-slate-300">
                            Release Scope
                          </span>
                          <select
                            value={githubScopeDraft}
                            disabled={isPushingToGithub}
                            onChange={(e) =>
                              setGithubScopeDraft(e.target.value as GithubPushScope)
                            }
                            className="w-full rounded-lg border border-white/15 bg-[#060A16] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                          >
                            <option value="web_bundles">Web + Bundles</option>
                            <option value="pc_backend">PC Backend</option>
                            <option value="desktop_app">Desktop App</option>
                            <option value="extension">Extension</option>
                            <option value="all">All (Full Repo)</option>
                          </select>
                        </label>
                      </div>

                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-slate-300">
                          Commit Message
                        </span>
                        <input
                          type="text"
                          value={githubCommitMsgDraft}
                          disabled={isPushingToGithub}
                          onChange={(e) => setGithubCommitMsgDraft(e.target.value)}
                          placeholder={`chore(release): sync Web bundle v${bundledAgentVersion}`}
                          className="w-full rounded-lg border border-white/15 bg-[#060A16] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                        />
                      </label>

                      <div className="rounded-xl border border-white/10 bg-[#060A16]/85 px-3 py-2.5 text-[11px] text-slate-300 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-200">Auth &amp; Safety</span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                              githubPushAuthStatus?.tokenConfigured
                                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                : 'border-sky-400/35 bg-sky-500/12 text-sky-200'
                            }`}
                          >
                            {githubPushAuthStatus?.tokenConfigured
                              ? 'Server PAT Ready'
                              : 'Local Git / SSH / PAT'}
                          </span>
                        </div>
                        <p className="text-slate-400 leading-relaxed">
                          {githubPushAuthStatus?.hint ||
                            'Uses server GITHUB_TOKEN env var (HTTPS) or local Git credentials / SSH fallback. Secrets, .env, caches, and local DBs are strictly excluded.'}
                        </p>
                      </div>

                      {(isPushingToGithub || githubPushStage !== 'idle' || githubPushResult) && (
                        <div className="rounded-xl border border-white/12 bg-[#070C1B] p-3 space-y-2.5">
                          <div className="grid grid-cols-4 gap-1.5 text-[10.5px] font-medium">
                            {(['preparing', 'committing', 'pushing', 'done'] as const).map(
                              (stepKey, idx) => {
                                const order = ['preparing', 'committing', 'pushing', 'done'];
                                const activeIdx =
                                  githubPushStage === 'error'
                                    ? -1
                                    : order.indexOf(githubPushStage);
                                const isDone =
                                  githubPushStage === 'done' ||
                                  (activeIdx > idx && activeIdx !== -1);
                                const isActive =
                                  githubPushStage === stepKey &&
                                  githubPushStage !== 'done';
                                const labels = [
                                  'Preparing files',
                                  'Committing',
                                  'Pushing',
                                  'Done',
                                ];
                                return (
                                  <div
                                    key={stepKey}
                                    className={`rounded-md border px-2 py-1 text-center truncate ${
                                      isDone
                                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                        : isActive
                                          ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                                          : 'border-white/10 bg-white/4 text-slate-400'
                                    }`}
                                  >
                                    {labels[idx]}
                                  </div>
                                );
                              },
                            )}
                          </div>

                          <p
                            className={`text-xs leading-relaxed ${
                              githubPushStage === 'error' || githubPushResult?.ok === false
                                ? 'text-amber-200'
                                : githubPushStage === 'done'
                                  ? 'text-emerald-200'
                                  : 'text-slate-200'
                            }`}
                          >
                            {githubPushResult?.message ||
                              githubPushStageMessage ||
                              'Working...'}
                          </p>

                          {githubPushResult?.shortSha && (
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-cyan-200">
                              <span>
                                Commit: {githubPushResult.shortSha}
                              </span>
                              <span>· Branch: {githubPushResult.branch}</span>
                              <span>
                                · Changed: {githubPushResult.filesChanged} file
                                {githubPushResult.filesChanged === 1 ? '' : 's'}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isPushingToGithub}
                          onClick={() => setGithubUploadOpen(false)}
                          className="rounded-lg border border-white/12 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 disabled:opacity-45 cursor-pointer"
                        >
                          {githubPushStage === 'done' ? 'Close' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={isPushingToGithub || !onPushToGithub}
                          onClick={() => {
                            if (!onPushToGithub) return;
                            void onPushToGithub({
                              branch: githubBranchDraft.trim() || 'main',
                              commitMessage:
                                githubCommitMsgDraft.trim() ||
                                `chore(release): sync Web bundle v${bundledAgentVersion}`,
                              scope: githubScopeDraft,
                            });
                          }}
                          className="inline-flex items-center gap-2 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-55 cursor-pointer"
                        >
                          <Upload
                            className={`h-3.5 w-3.5 ${isPushingToGithub ? 'animate-pulse' : ''}`}
                            aria-hidden="true"
                          />
                          <span>
                            {isPushingToGithub
                              ? 'Uploading to GitHub...'
                              : githubPushStage === 'done'
                                ? 'Push Again'
                                : 'Confirm & Push to GitHub'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmSyncOpen((p) => !p)}
                    disabled={!isConnected || isSyncingAgent}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#070B17] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400/45 disabled:opacity-45 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isSyncingAgent ? 'animate-spin text-sky-400' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isSyncingAgent ? 'Syncing & Restarting...' : 'Update & Restart Aria Agent'}</span>
                  </button>
                </div>

                {confirmSyncOpen && isConnected && !isSyncingAgent && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3">
                    <span>
                      Backs up existing PC files into <code className="font-mono">./backups/</code>, pushes v{bundledAgentVersion}, and restarts port {settings.agentPort || 3001}.
                    </span>
                    <div className="flex items-center gap-2">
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
                        className="rounded-lg border border-white/10 bg-[#080C1A] px-3 py-1.5 text-xs text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {syncNotice && (
                  <div
                    role={syncNotice.type === 'error' ? 'alert' : 'status'}
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      syncNotice.type === 'error'
                        ? 'border-red-500/35 bg-red-500/10 text-red-200'
                        : syncNotice.type === 'success'
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                          : 'border-sky-500/35 bg-sky-500/10 text-sky-200'
                    }`}
                  >
                    {syncNotice.text}
                  </div>
                )}
              </div>

              {/* PC Logs, Cache & Files */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowLogsSubtab('logs')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        showLogsSubtab === 'logs'
                          ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      PC Logs ({pcLogs.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLogsSubtab('files')}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        showLogsSubtab === 'files'
                          ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Agent Files ({AGENT_FILES.length})
                    </button>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-300">
                    <span>
                      Cache: {cacheStats?.fileCount ?? 0} files · {pcHealth?.cacheMbUsed ?? cacheStats?.totalMb ?? 0} MB
                    </span>
                    <button
                      type="button"
                      onClick={() => void onClearCache()}
                      disabled={!isConnected || isClearingCache}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#070B17] px-2.5 py-1 text-xs font-sans text-slate-300 hover:border-red-400/40 hover:text-red-200 disabled:opacity-45 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>{isClearingCache ? 'Clearing...' : 'Clear Cache'}</span>
                    </button>
                  </div>
                </div>

                {showLogsSubtab === 'logs' && (
                  <>
                    {skippedTracks.length > 0 && (
                      <div className="space-y-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5">
                        <p className="text-[11px] font-semibold text-amber-200">
                          Skipped Background Downloads ({skippedTracks.length})
                        </p>
                        {skippedTracks.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 text-xs text-slate-200"
                          >
                            <span className="truncate">
                              {entry.title || entry.query} — {entry.reason}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {onRetrySkippedTrack && (
                                <button
                                  type="button"
                                  onClick={() => onRetrySkippedTrack(entry.id)}
                                  disabled={!isConnected}
                                  className="inline-flex items-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-200 cursor-pointer"
                                >
                                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                  Retry
                                </button>
                              )}
                              {onDismissSkippedTrack && (
                                <button
                                  type="button"
                                  onClick={() => onDismissSkippedTrack(entry.id)}
                                  className="text-slate-400 hover:text-red-300 cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="aria-scroll max-h-56 overflow-y-auto rounded-lg border border-white/10 bg-[#060914] p-3 font-mono text-xs">
                      {pcLogs.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-6 text-slate-500">
                          <Terminal className="h-4 w-4 mb-1.5" aria-hidden="true" />
                          <span>
                            {isConnected
                              ? 'No PC executor events yet.'
                              : 'Connect to PC Agent to inspect live logs.'}
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {pcLogs.map((entry) => (
                            <div key={entry.id} className="text-slate-300 break-words">
                              <span className="text-slate-500 mr-2 tabular-nums">
                                [{formatLogTime(entry.timestamp)}]
                              </span>
                              <span>{entry.message}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {showLogsSubtab === 'files' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {AGENT_FILES.map((file) => (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => setSelectedFilePath(file.path)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-xs cursor-pointer ${
                            file.path === selectedFile.path
                              ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                              : 'border-white/10 bg-[#070B17] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <FileCode2 className="h-3 w-3" aria-hidden="true" />
                          <span>{file.label}</span>
                        </button>
                      ))}
                    </div>
                    <div className="overflow-hidden rounded-lg border border-white/10 bg-[#060914]">
                      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-xs">
                        <span className="font-mono text-slate-400">{selectedFile.path}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyFile()}
                          className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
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
                      <pre className="aria-scroll max-h-56 overflow-auto p-3 font-mono text-xs text-slate-300">
                        <code>{selectedFile.content}</code>
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* SECTION 3: VOICE & AUDIO */}
          {section === 'voice' && (() => {
            const activeCategory: VoiceCategoryId =
              settings.voiceCategoryFilter === 'powered_ai' ||
              settings.voiceCategoryFilter === 'anime' ||
              settings.voiceCategoryFilter === 'sinhala' ||
              settings.voiceCategoryFilter === 'en_si_best'
                ? settings.voiceCategoryFilter
                : 'all';
            const filteredCatalog =
              activeCategory === 'all'
                ? voiceCatalog
                : voiceCatalog.filter((entry) => entry.categories.includes(activeCategory));

            const sourceBadgeClass = (src: VoiceSourceTag) => {
              switch (src) {
                case 'ai':
                  return 'border-violet-400/45 bg-violet-500/15 text-violet-200';
                case 'edge':
                  return 'border-sky-400/45 bg-sky-500/15 text-sky-200';
                case 'google':
                  return 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200';
                case 'chrome':
                  return 'border-amber-400/45 bg-amber-500/15 text-amber-200';
                default:
                  return 'border-white/20 bg-white/8 text-slate-200';
              }
            };

            return (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                    Voice &amp; Audio
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Persistent microphone selection, unified voice catalog ({voiceCatalog.length || ttsVoices.length} options), and hands-free &ldquo;Aria...&rdquo; activation.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onTestTtsVoice}
                    disabled={!ttsSupported}
                    className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-sky-400/50 disabled:opacity-45 cursor-pointer"
                  >
                    Test Active Voice
                  </button>
                  <button
                    type="button"
                    onClick={onToggleTtsMute}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      ttsMuted
                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                        : 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    {ttsMuted ? <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{ttsMuted ? 'AI Voice: Muted' : 'AI Voice: Active'}</span>
                  </button>
                </div>
              </div>

              {/* 1. Microphone Selector (Saved & Persistent) */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022]/85 p-4 space-y-3 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Mic className="h-4 w-4 text-sky-400" aria-hidden="true" />
                    <div>
                      <h2 className="text-xs font-semibold text-slate-100">Microphone Input</h2>
                      <p className="text-[11px] text-slate-400">
                        Pick your headset, USB, or virtual mic. Saved locally so Electron won&apos;t re-prompt on restart.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${
                        micPermission === 'granted'
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                          : micPermission === 'denied'
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                            : 'border-white/15 bg-white/5 text-slate-300'
                      }`}
                    >
                      {micPermission === 'granted' ? 'Saved & Ready' : micPermission === 'denied' ? 'Blocked' : 'Ready'}
                    </span>
                    {onRefreshMicDevices && (
                      <button
                        type="button"
                        onClick={() => void onRefreshMicDevices()}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-400/45 cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>Refresh Devices</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="settings-mic-device" className="text-xs font-medium text-slate-300">
                      Active Microphone
                    </label>
                    <select
                      id="settings-mic-device"
                      value={selectedMicId}
                      onChange={(e) => onSelectMicId?.(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 text-xs text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer"
                    >
                      <option value="">System Default Microphone</option>
                      {micDevices.map((dev) => (
                        <option key={dev.deviceId} value={dev.deviceId}>
                          {dev.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="settings-stt-lang" className="text-xs font-medium text-slate-300">
                      Voice Input Language
                    </label>
                    <select
                      id="settings-stt-lang"
                      value={sttLang}
                      disabled={!sttSupported}
                      onChange={(e) =>
                        onSttLangChange(
                          e.target.value === 'en-US' || e.target.value === 'si-LK'
                            ? e.target.value
                            : 'auto',
                        )
                      }
                      className="w-full rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 text-xs text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-50 cursor-pointer"
                    >
                      {STT_LANGUAGES.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {micFallbackNotice && (
                  <p className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-100">
                    {micFallbackNotice}
                  </p>
                )}
              </div>

              {/* 2. Multi-Source Voice Catalog & Category Tabs */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022]/85 p-4 space-y-4 backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-semibold text-slate-100">
                      Voice Output Catalog
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Active: <span className="font-semibold text-sky-200">{activeVoiceLabel || 'English + Sinhala Best Speak'}</span>. Clicking <strong className="text-slate-200">Test</strong> immediately activates &amp; saves that voice and plays a sample.
                    </p>
                  </div>
                  {onRefreshVoiceCatalog && (
                    <button
                      type="button"
                      onClick={() => void onRefreshVoiceCatalog()}
                      disabled={isLoadingVoices}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-400/45 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${isLoadingVoices ? 'animate-spin' : ''}`} aria-hidden="true" />
                      <span>Refresh Voices</span>
                    </button>
                  )}
                </div>

                {/* Category Filter Tabs */}
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Voice categories">
                  {VOICE_CATEGORIES.map((cat) => {
                    const selected = activeCategory === cat.id;
                    const count =
                      voiceCategoryCounts?.[cat.id] ??
                      (cat.id === 'all'
                        ? voiceCatalog.length
                        : voiceCatalog.filter((e) => e.categories.includes(cat.id)).length);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => onUpdateSettings({ voiceCategoryFilter: cat.id })}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-sky-400/55 bg-sky-500/20 text-sky-100'
                            : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-slate-100'
                        }`}
                      >
                        <span>{cat.shortLabel}</span>
                        <span className="font-mono text-[10px] opacity-75">{count}</span>
                      </button>
                    );
                  })}
                </div>

                {(activeCategory === 'en_si_best' || activeVoiceId === 'preset:en_si_best') && (
                  <div className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-100 space-y-0.5">
                    <p className="font-semibold text-sky-200">
                      English + Sinhala Best Speak Routing
                    </p>
                    <p className="text-sky-100/85">
                      English: <span className="font-mono">{bestEnglishVoiceLabel || 'Auto-selected'}</span> · Sinhala:{' '}
                      <span className="font-mono">{bestSinhalaVoiceLabel || 'System si-LK routing'}</span>
                    </p>
                  </div>
                )}

                {voiceFallbackNotice && (
                  <p className="rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-[11px] text-slate-200">
                    {voiceFallbackNotice}
                  </p>
                )}

                {/* Voice List */}
                <div className="aria-scroll max-h-72 overflow-y-auto space-y-1.5 pr-1">
                  {filteredCatalog.length === 0 ? (
                    <div className="rounded-lg border border-white/10 bg-[#070B17]/80 px-4 py-6 text-center text-xs text-slate-400">
                      No voices found in this category yet. Click <strong>Refresh Voices</strong> to scan OS and browser voices.
                    </div>
                  ) : (
                    filteredCatalog.map((entry) => {
                      const isActive = activeVoiceId === entry.id;
                      const badgeList = entry.sources && entry.sources.length > 0 ? entry.sources : [entry.source];
                      return (
                        <div
                          key={entry.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                            isActive
                              ? 'border-sky-400/55 bg-sky-500/12'
                              : 'border-white/10 bg-[#070B17]/75 hover:border-white/20'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectVoiceEntry?.(entry)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-slate-100">
                                {entry.name}
                              </span>
                              {badgeList.slice(0, 3).map((src) => (
                                <span
                                  key={`${entry.id}-${src}`}
                                  className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] uppercase ${sourceBadgeClass(src)}`}
                                >
                                  {getSourceBadgeLabel(src)}
                                </span>
                              ))}
                              <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-300">
                                {entry.lang}
                              </span>
                              {isActive && (
                                <span className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-emerald-200">
                                  <Check className="h-2.5 w-2.5" aria-hidden="true" />
                                  Active
                                </span>
                              )}
                            </div>
                            {entry.description && (
                              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                                {entry.description}
                              </p>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectAndTestVoice?.(entry)}
                            className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                              isActive
                                ? 'border-sky-400/55 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                                : 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-sky-400/45 hover:text-sky-100'
                            }`}
                          >
                            <Volume2 className="h-3 w-3" aria-hidden="true" />
                            <span>Test</span>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Rate & Pitch Sliders */}
                <div className="grid grid-cols-1 gap-4 pt-2 border-t border-white/10 sm:grid-cols-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <label htmlFor="settings-tts-rate">Speech Rate</label>
                      <span className="font-mono tabular-nums">{ttsRate.toFixed(2)}x</span>
                    </div>
                    <input
                      id="settings-tts-rate"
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
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <label htmlFor="settings-tts-pitch">Pitch</label>
                      <span className="font-mono tabular-nums">{ttsPitch.toFixed(2)}</span>
                    </div>
                    <input
                      id="settings-tts-pitch"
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
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B1022] divide-y divide-white/10">
                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-semibold text-slate-100">
                        Wake Word (&ldquo;Aria...&rdquo; hands-free)
                      </p>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                          !sttWakeWord
                            ? 'border-white/15 bg-white/5 text-slate-400'
                            : micPermission === 'denied'
                              ? 'border-red-400/45 bg-red-500/15 text-red-200'
                              : 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                        }`}
                      >
                        {!sttWakeWord
                          ? 'OFF'
                          : micPermission === 'denied'
                            ? 'MIC BLOCKED'
                            : wakeState}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Activates only after saying &ldquo;Aria&rdquo; followed by a pause; ignores mid-sentence mentions and guards against speaker echo.
                    </p>
                    {sttWakeWord && wakeDebugLine && (
                      <p className="font-mono text-[10.5px] text-sky-200/80">
                        {wakeDebugLine}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {sttSupported && onEnableMicAndWakeWord && (!sttWakeWord || micPermission !== 'granted') && (
                      <button
                        type="button"
                        onClick={() => void onEnableMicAndWakeWord()}
                        className="rounded-lg border border-sky-400/45 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-100 hover:bg-sky-500/25 cursor-pointer"
                      >
                        Enable Mic &amp; Wake Word
                      </button>
                    )}
                    <input
                      type="checkbox"
                      aria-label="Enable Wake Word"
                      checked={sttWakeWord}
                      disabled={!sttSupported}
                      onChange={(e) => onSttWakeWordChange(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-4 px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">Wake Activation Chime</p>
                    <p className="text-[11px] text-slate-400">
                      Play two-note Web Audio chime when &ldquo;Aria...&rdquo; enters active listening.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.wakeChimeEnabled}
                    onChange={(e) =>
                      onUpdateSettings({ wakeChimeEnabled: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Push-to-Talk (Hold Mic Button)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Captures only while holding the mic button or keyboard shortcut.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={sttPushToTalk}
                    onChange={(e) => onSttPushToTalkChange(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">STT Command Guard</p>
                    <p className="text-[11px] text-slate-400">
                      Prevents short background noise or &ldquo;let&apos;s&rdquo; from misfiring fast playback commands.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={sttCommandGuard}
                    onChange={(e) => onSttCommandGuardChange(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">Auto-Send on Silence</p>
                    <p className="text-[11px] text-slate-400">
                      Submit spoken command automatically after pause instead of staging in composer.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={sttAutoSend}
                    onChange={(e) => onSttAutoSendChange(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Duck PC Music While Aria Speaks or Listens
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Softens PC speaker volume automatically during voice synthesis and mic capture.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={ttsDuckingEnabled && sttDuckOnListen}
                    onChange={(e) => {
                      const next = e.target.checked;
                      onTtsDuckingChange(next);
                      onSttDuckOnListenChange(next);
                    }}
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </label>
              </div>
            </section>
          )})()}

          {/* SECTION 4: PERMISSIONS */}
          {section === 'permissions' && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                    Permissions Check
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Live verification of microphone access, notification alerts, local bridge reachability, and OS autostart.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshPermissions()}
                  disabled={checkingPerms}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B1022] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400/50 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${checkingPerms ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Re-check All</span>
                </button>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B1022] divide-y divide-white/10">
                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <Mic className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100">Microphone Permission</p>
                      <p className="text-[11px] text-slate-400">
                        Required for hands-free &ldquo;Aria...&rdquo; wake word and voice commands.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <PermissionStatusBadge state={perms.microphone} />
                    <button
                      type="button"
                      onClick={() =>
                        void requestMicrophonePermission().then((state) =>
                          setPerms((p) => ({ ...p, microphone: state })),
                        )
                      }
                      className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                    >
                      Request Mic
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <Bell className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100">
                        Browser / Desktop Notifications
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Used for Discord mentions, DM notifications, and agent restart banners.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <PermissionStatusBadge state={perms.notifications} />
                    <button
                      type="button"
                      onClick={() =>
                        void requestNotificationPermission().then((state) =>
                          setPerms((p) => ({ ...p, notifications: state })),
                        )
                      }
                      className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                    >
                      Request Alerts
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <Server className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100">
                        Local Bridge / PC Agent Reachability
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {perms.bridgeUrl
                          ? `Reachable at ${perms.bridgeUrl}`
                          : `Probes 127.0.0.1:${settings.agentPort || 3001} and configured tunnel URL.`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <PermissionStatusBadge state={perms.localBridge} />
                    <button
                      type="button"
                      onClick={() => void refreshPermissions()}
                      className="rounded-lg border border-white/15 bg-[#070B17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-400/40 cursor-pointer"
                    >
                      Probe Bridge
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <Power className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100">
                        OS Autostart / Startup Permission
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Launches Desktop App cleanly at OS login with <code className="font-mono">--boot</code> flag for PC Boot Greeting.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <PermissionStatusBadge state={perms.autostart} />
                    <button
                      type="button"
                      onClick={() => void handleToggleAutostart()}
                      className="rounded-lg border border-white/15 bg-[#070B17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-400/40 cursor-pointer"
                    >
                      {desktopAutostart ? 'Disable Autostart' : 'Enable Autostart'}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* SECTION 5: STORAGE & TRAIN DB */}
          {section === 'storage' && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                    Local Storage &amp; Auto-Train DB (<code className="font-mono text-sky-300">train_db</code>)
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Dual-layer persistence inside gitignored <code className="font-mono text-slate-300">./runtime/</code> + SQLite DB.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onRefreshStorageAndTrainDb()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0B1022] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-400/45 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isLoadingTrainDb ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh Status</span>
                  </button>
                  {onDeleteDb && (
                    <button
                      type="button"
                      disabled={isDeletingDb}
                      onClick={() => setConfirmDeleteDbOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/45 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isDeletingDb ? 'Deleting DB...' : 'Delete DB'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Dual-layer storage telemetry */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-white/10 bg-[#0B1022] p-3">
                  <p className="text-[11px] text-slate-400">DB Engine</p>
                  <p className="mt-1 font-mono text-xs font-semibold text-emerald-300">
                    {storageHealth?.dbEngine || pcStateStorageFallbackLabel(storageHealth)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B1022] p-3">
                  <p className="text-[11px] text-slate-400">Chat Sessions / Msgs</p>
                  <p className="mt-1 font-mono text-xs font-semibold text-slate-100 tabular-nums">
                    {storageHealth?.counts.sessions ?? 0} / {storageHealth?.counts.messages ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B1022] p-3">
                  <p className="text-[11px] text-slate-400">Discord Aliases</p>
                  <p className="mt-1 font-mono text-xs font-semibold text-slate-100 tabular-nums">
                    {storageHealth?.counts.discordAliases ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B1022] p-3">
                  <p className="text-[11px] text-slate-400">Train DB Records</p>
                  <p className="mt-1 font-mono text-xs font-semibold text-sky-300 tabular-nums">
                    {storageHealth?.counts.trainRecords ?? trainRecords.length}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-200">
                    <HardDrive className="h-4 w-4 text-sky-400" aria-hidden="true" />
                    Runtime File Verification
                  </span>
                  <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-300">
                    Excluded from Git &amp; Zip Exports
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="rounded-lg border border-white/10 bg-[#070B17] px-3 py-2 flex items-center justify-between gap-2">
                    <span className="truncate text-slate-300">./runtime/settings.json</span>
                    <span className={storageHealth?.paths.settingsExists ? 'text-emerald-300' : 'text-slate-500'}>
                      {storageHealth?.paths.settingsExists ? 'Saved' : 'Pending'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#070B17] px-3 py-2 flex items-center justify-between gap-2">
                    <span className="truncate text-slate-300">./runtime/secrets/</span>
                    <span className={storageHealth?.paths.secretsDirExists ? 'text-emerald-300' : 'text-slate-500'}>
                      {storageHealth?.paths.secretsDirExists ? 'Protected' : 'Pending'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#070B17] px-3 py-2 flex items-center justify-between gap-2">
                    <span className="truncate text-slate-300">./runtime/discord-aliases.json</span>
                    <span className={storageHealth?.paths.aliasesExists ? 'text-emerald-300' : 'text-slate-500'}>
                      {storageHealth?.paths.aliasesExists ? 'Saved' : 'Pending'}
                    </span>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#070B17] px-3 py-2 flex items-center justify-between gap-2">
                    <span className="truncate text-slate-300">./runtime/aria.db</span>
                    <span className={storageHealth?.paths.dbExists ? 'text-emerald-300' : 'text-slate-500'}>
                      {storageHealth?.paths.dbExists ? 'Active' : 'Fallback'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Auto-Train DB Controls + Zero Hallucination Notice */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      Auto-Train DB (<code className="font-mono text-sky-300">train_db</code>)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Learns verified Discord aliases, STT voice corrections, TTS voice preferences, and frequent music commands.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="Enable Auto-Train DB"
                    checked={settings.autoTrainEnabled}
                    onChange={(e) => onUpdateSettings({ autoTrainEnabled: e.target.checked })}
                    className="h-4 w-4 rounded border-white/20 bg-[#070B17] accent-sky-400 cursor-pointer"
                  />
                </div>

                <div className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-100 leading-relaxed">
                  <strong>Strict Grounding Guarantee:</strong> <code className="font-mono">train_db</code> only guides style, aliases, and command disambiguation. It is explicitly blocked from inventing or fabricating Discord messages, online statuses, or delivery confirmations.
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                    <div className="relative flex-1 min-w-[160px]">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                      <input
                        type="search"
                        value={trainSearch}
                        onChange={(e) => setTrainSearch(e.target.value)}
                        placeholder="Search learned records..."
                        className="w-full rounded-lg border border-white/15 bg-[#070B17] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                    <select
                      aria-label="Filter train_db kind"
                      value={trainKindFilter}
                      onChange={(e) =>
                        setTrainKindFilter(e.target.value as 'all' | TrainRecordKind)
                      }
                      className="rounded-lg border border-white/15 bg-[#070B17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-sky-400 focus:outline-none cursor-pointer"
                    >
                      <option value="all">All Signals</option>
                      <option value="discord_alias">Discord Aliases</option>
                      <option value="stt_correction">STT Corrections</option>
                      <option value="tts_preference">TTS Preferences</option>
                      <option value="frequent_command">Frequent Commands</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onExportTrainDb()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Export Train DB</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetTrain((p) => !p)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/25 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset Train DB</span>
                    </button>
                  </div>
                </div>

                {confirmResetTrain && (
                  <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-100 flex flex-wrap items-center justify-between gap-2">
                    <span>Clear all learned records from SQLite <code className="font-mono">train_db</code>?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmResetTrain(false);
                          void onResetTrainDb();
                        }}
                        className="rounded-lg bg-red-500 px-3 py-1 text-xs font-semibold text-white hover:bg-red-400 cursor-pointer"
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetTrain(false)}
                        className="rounded-lg border border-white/10 bg-[#070B17] px-3 py-1 text-xs text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <div className="aria-scroll max-h-64 overflow-y-auto rounded-lg border border-white/10 bg-[#070B17] divide-y divide-white/10">
                  {filteredTrainRecords.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      No learned <code className="font-mono">train_db</code> records match yet.
                    </p>
                  ) : (
                    filteredTrainRecords.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                              {rec.kind}
                            </span>
                            <span className="font-medium text-slate-100 truncate">
                              {rec.inputKey}
                            </span>
                            <span className="text-slate-500">→</span>
                            <span className="text-emerald-300 truncate">{rec.targetValue}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                          <span>{rec.hits}x</span>
                          <button
                            type="button"
                            aria-label={`Delete ${rec.inputKey}`}
                            onClick={() => void onDeleteTrainRecord(rec.id)}
                            className="text-slate-500 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Danger Zone: Full Local DB Reset */}
              {onDeleteDb && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-200">
                        <AlertTriangle className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                        <span>Delete Local Database &amp; Cache</span>
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Clears <code className="font-mono text-slate-300">aria.db</code>, chat records, learned <code className="font-mono text-slate-300">train_db</code> entries, Discord aliases, mini-db lists, and cached audio files, then re-initializes empty tables without restarting port 3001. Your Auth Vault secrets and Gemini key remain safe.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isDeletingDb}
                      onClick={() => setConfirmDeleteDbOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-600/90 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isDeletingDb ? 'Deleting DB...' : 'Delete DB'}</span>
                    </button>
                  </div>

                  {deleteDbNotice && (
                    <div
                      role="status"
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                        deleteDbNotice.type === 'error'
                          ? 'border-red-500/40 bg-red-500/15 text-red-200'
                          : deleteDbNotice.type === 'success'
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                            : 'border-sky-500/40 bg-sky-500/10 text-sky-200'
                      }`}
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="break-words">{deleteDbNotice.text}</span>
                    </div>
                  )}
                </div>
              )}

              {confirmDeleteDbOpen && onDeleteDb && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="delete-db-dialog-title"
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
                >
                  <div className="w-full max-w-md rounded-2xl border border-red-500/35 bg-[#0B1022] p-5 shadow-2xl space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-500/35 bg-red-500/15 text-red-300">
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div>
                          <h2 id="delete-db-dialog-title" className="text-sm font-semibold text-slate-100">
                            Delete Local Database?
                          </h2>
                          <p className="text-[11px] text-slate-400">
                            Re-initializes empty SQLite tables, aliases &amp; media cache.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isDeletingDb}
                        onClick={() => setConfirmDeleteDbOpen(false)}
                        aria-label="Close confirmation dialog"
                        className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-slate-200 disabled:opacity-45 cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      This clears stored SQLite/JSON records, Discord aliases, learned training history, Mini DB playlists, and cached audio files on the local runtime while keeping your login secrets intact.
                    </p>

                    <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#070B17] p-3 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={backupBeforeDeleteDb}
                        disabled={isDeletingDb}
                        onChange={(e) => setBackupBeforeDeleteDb(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#0B1022] accent-sky-400 cursor-pointer"
                      />
                      <span>
                        <span className="font-medium text-slate-100 block">
                          Back up current database to <code className="font-mono text-sky-300">./runtime/backups/</code> first
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Recommended so you can recover previous SQLite, alias, or mini-db files if needed.
                        </span>
                      </span>
                    </label>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isDeletingDb}
                        onClick={() => setConfirmDeleteDbOpen(false)}
                        className="rounded-lg border border-white/15 bg-[#070B17] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/5 disabled:opacity-45 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isDeletingDb}
                        onClick={async () => {
                          await onDeleteDb({ backup: backupBeforeDeleteDb });
                          setConfirmDeleteDbOpen(false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isDeletingDb ? 'Deleting...' : 'Confirm Delete DB'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* SECTION 6: DISCORD & AUTH VAULT */}
          {section === 'discord' && (
            <section className="space-y-5">
              <div className="border-b border-white/10 pb-4">
                <h1 className="text-lg font-semibold tracking-tight text-slate-50">
                  Discord Listener &amp; Auth Vault
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Alt-account gateway listener, DM/server mention alerts, diagnostics, and encrypted/local cookie vault.
                </p>
              </div>

              {/* Discord Listener Status & Controls */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <MessageSquare className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                    <span className="font-semibold text-slate-100">Discord Gateway Listener</span>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
                        discordStatus?.connected
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                          : discordStatus?.connecting
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                            : discordStatus?.errorCode === 'AUTH_FAILED' || discordStatus?.state === 'auth_failed'
                              ? 'border-red-400/40 bg-red-500/15 text-red-200'
                              : 'border-white/10 bg-white/5 text-slate-300'
                      }`}
                    >
                      {discordStatus?.connected
                        ? `Connected (${discordStatus.username || 'Alt'})`
                        : discordStatus?.connecting
                          ? 'Connecting'
                          : discordStatus?.state || 'Disconnected'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onTestDiscordAlert()}
                      disabled={isTestingDiscord}
                      className="rounded-lg border border-white/15 bg-[#070B17] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-400/50 disabled:opacity-45 cursor-pointer"
                    >
                      {isTestingDiscord ? 'Testing...' : 'Test Alert'}
                    </button>
                    <button
                      type="button"
                      disabled={!isConnected || isSavingDiscord || !discordStatus?.hasToken}
                      onClick={() =>
                        void onSaveDiscordSettings({
                          enabled: !discordStatus?.connected,
                        })
                      }
                      className="rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-45 cursor-pointer"
                    >
                      {discordStatus?.connected ? 'Disconnect Discord' : 'Connect Discord'}
                    </button>
                  </div>
                </div>

                {discordStatus?.lastError && (
                  <p className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                    {discordStatus.lastError}
                  </p>
                )}

                {discordStatus?.missingDeps && discordStatus.missingDeps.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                    <span>Missing PC packages: {discordStatus.missingDeps.join(', ')}</span>
                    <button
                      type="button"
                      disabled={!isConnected || isInstallingDeps}
                      onClick={() =>
                        void onInstallMissingDeps(discordStatus.missingDeps || [])
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-300 cursor-pointer"
                    >
                      <Wrench className="h-3 w-3" aria-hidden="true" />
                      <span>{isInstallingDeps ? 'Installing...' : 'Install Missing Deps'}</span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#070B17] px-3 py-2 text-xs text-slate-200 cursor-pointer">
                    <span>Enable Discord DM &amp; Mention Alerts</span>
                    <input
                      type="checkbox"
                      checked={discordAlertsEnabled}
                      onChange={onToggleDiscordAlertsEnabled}
                      className="h-4 w-4 accent-indigo-400 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#070B17] px-3 py-2 text-xs text-slate-200 cursor-pointer">
                    <span>Mute Spoken Discord Readout</span>
                    <input
                      type="checkbox"
                      checked={discordAlertsMuted}
                      onChange={onToggleDiscordAlertsMute}
                      className="h-4 w-4 accent-indigo-400 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Token Save / Clear */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    autoComplete="off"
                    value={discordTokenDraft}
                    onChange={(e) => setDiscordTokenDraft(e.target.value)}
                    placeholder={
                      discordStatus?.hasToken
                        ? 'Saved token hidden — paste new token to replace'
                        : 'Paste Discord alt-account token...'
                    }
                    className="flex-1 rounded-lg border border-white/15 bg-[#070B17] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!isConnected || isSavingDiscord || !discordTokenDraft.trim()}
                    onClick={() => {
                      const t = discordTokenDraft.trim();
                      setDiscordTokenDraft('');
                      void onSaveDiscordSettings({ token: t, enabled: true });
                    }}
                    className="rounded-lg bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-45 cursor-pointer"
                  >
                    Save Token
                  </button>
                  {discordStatus?.hasToken && (
                    <button
                      type="button"
                      disabled={!isConnected || isSavingDiscord}
                      onClick={() => void onSaveDiscordSettings({ clearToken: true })}
                      className="rounded-lg border border-red-400/35 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-45 cursor-pointer"
                    >
                      Clear Token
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
              </div>

              {/* Auth Vault Card */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span className="font-semibold text-slate-100">
                      Auth Vault Details (Stored inside <code className="font-mono text-slate-300">./runtime/secrets/</code>)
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
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#070B17] px-2.5 py-1 text-[11px] text-slate-300 hover:border-red-400/40 hover:text-red-200 disabled:opacity-45 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Clear All</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-white/10 bg-[#070B17] p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100">YouTube Cookies</span>
                      <span className="font-mono text-[11px] uppercase text-sky-300">
                        {authVault?.ytCookies?.status || 'missing'}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Cookies: {authVault?.ytCookies?.cookieCount ?? 0} · Auth markers:{' '}
                      {authVault?.ytCookies?.hasAuthMarkers ? 'Yes' : 'No'}
                    </p>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-[#070B17] p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-100">Discord Auth</span>
                      <span className="font-mono text-[11px] uppercase text-indigo-300">
                        {authVault?.discordToken?.maskedToken ||
                          (discordStatus?.hasToken ? 'Ready' : 'missing')}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Cookies: {authVault?.discordCookies?.cookieCount ?? 0} · User ID:{' '}
                      {authVault?.discordToken?.decodedUserId ||
                        discordDiagnostics?.gateway?.currentUserId ||
                        discordStatus?.username ||
                        '—'}
                    </p>
                  </div>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOverAuth(true);
                  }}
                  onDragLeave={() => setIsDragOverAuth(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOverAuth(false);
                    if (e.dataTransfer.files?.length) {
                      void onUploadAuthFiles(e.dataTransfer.files);
                    }
                  }}
                  className={`flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-3 text-center ${
                    isDragOverAuth
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-white/15 bg-[#070B17]'
                  }`}
                >
                  <p className="text-[11px] text-slate-400">
                    Drop Netscape <code className="font-mono">.txt/.cookies</code> or extension <code className="font-mono">.json</code> files here.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isUploadingAuth ? 'Uploading...' : 'Upload Auth Files'}</span>
                      <input
                        type="file"
                        accept=".txt,.cookies,.json"
                        multiple
                        className="sr-only"
                        disabled={isUploadingAuth}
                        onChange={(e) => {
                          if (e.target.files?.length) {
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-45 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {hasStagedAuthUpload ? 'Apply Staged & Restart' : 'Restart PC Agent'}
                      </span>
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoRestartAfterUpload}
                      onChange={(e) => onToggleAutoRestartAfterUpload(e.target.checked)}
                      className="h-3.5 w-3.5 accent-sky-400 cursor-pointer"
                    />
                    <span>Auto-restart PC Agent after upload</span>
                  </label>
                </div>

                {stagedAuthSummary && hasStagedAuthUpload && (
                  <p className="text-[11px] text-sky-300">Staged: {stagedAuthSummary}</p>
                )}
                {authUploadNotice && (
                  <div
                    role="status"
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                      authUploadNotice.type === 'error'
                        ? 'border-red-500/35 bg-red-500/10 text-red-200'
                        : authUploadNotice.type === 'success'
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                          : 'border-sky-500/35 bg-sky-500/10 text-sky-200'
                    }`}
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{authUploadNotice.text}</span>
                  </div>
                )}
              </div>

              {/* Recent Discord History */}
              {discordHistory.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#0B1022] p-4 space-y-2">
                  <h2 className="text-xs font-semibold text-slate-200">
                    Recent Discord Alerts ({discordHistory.length})
                  </h2>
                  <div className="aria-scroll max-h-48 overflow-y-auto space-y-1.5">
                    {discordHistory.slice(0, 15).map((dm) => (
                      <div
                        key={dm.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-white/10 bg-[#070B17] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-100">
                            {dm.sender}
                            {dm.guildName ? (
                              <span className="ml-1.5 font-normal text-indigo-300">
                                in {dm.guildName}
                              </span>
                            ) : null}
                          </p>
                          <p className="text-slate-300 break-words">{dm.message}</p>
                        </div>
                        <span className="font-mono text-[10.5px] text-slate-500 shrink-0 tabular-nums">
                          {formatLogTime(dm.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function pcStateStorageFallbackLabel(storageHealth: StorageHealthInfo | null): string {
  if (!storageHealth) return 'browser_local';
  return storageHealth.dbEngine;
}
