export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export type PlaybackStatus =
  | 'Idle'
  | 'Searching'
  | 'Downloading'
  | 'Playing'
  | 'Paused'
  | 'Cancelled'
  | 'Error';

export type PcStage =
  | 'idle'
  | 'searching'
  | 'downloading'
  | 'retrying'
  | 'offline_waiting'
  | 'cached'
  | 'ready_to_play'
  | 'playing'
  | 'paused'
  | 'cancelled'
  | 'error';

export type GeminiModelId =
  | 'auto'
  | 'gemini-3.5-flash-lite'
  | 'gemini-helium'
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export type QueueItemStatus =
  | 'queued'
  | 'downloading'
  | 'retrying'
  | 'waiting_for_network'
  | 'ready_in_cache'
  | 'skipped_failed'
  | 'failed'
  | 'error';

export interface QueueItem {
  requestId: string;
  query: string;
  addedAt: string;
  status?: QueueItemStatus;
  progress?: number;
  cached?: boolean;
  cacheHit?: boolean;
  videoId?: string | null;
  title?: string | null;
  thumbnail?: string | null;
  duration?: number;
  retryCount?: number;
  maxRetries?: number;
  errorCode?: string | null;
  error?: string | null;
}

export interface CacheStats {
  fileCount: number;
  totalBytes: number;
  totalMb: number;
  cacheHitCount?: number;
  maxMb?: number;
}

export interface PcHealthMetrics {
  isOnline: boolean;
  offlineMode: boolean;
  cacheHitCount: number;
  cacheMbUsed: number;
  pendingRetries: number;
  lastOfflineAt?: string | null;
  lastRecoveryAt?: string | null;
}

export interface PcLogEntry {
  id: string;
  timestamp: string;
  message: string;
}

export interface DiscordListenerStatus {
  enabled: boolean;
  hasToken: boolean;
  state?: 'connecting' | 'connected' | 'disconnected' | 'auth_failed' | 'error';
  connected: boolean;
  connecting: boolean;
  statusText: string;
  username: string | null;
  errorCode?: string | null;
  missingDeps?: string[];
  lastError: string | null;
  cachedFriends?: number;
  cachedGuilds?: number;
  pendingSends?: number;
  livePresenceCount?: number;
  cachedPresenceCount?: number;
  lastPresenceUpdateAt?: string | null;
}

export interface DiscordDmEvent {
  id: string;
  authorId?: string;
  sender: string;
  message: string;
  spokenPhrase?: string;
  mediaType?: 'text' | 'image' | 'video' | 'sticker' | 'file' | 'call';
  mediaLabel?: string | null;
  channelId?: string | null;
  guildId?: string | null;
  guildName?: string | null;
  channelName?: string | null;
  isServerMention?: boolean;
  isReplyToMe?: boolean;
  messageUrl?: string | null;
  spamGrouped?: boolean;
  spamAlert?: boolean;
  spamCount?: number;
  suppressTts?: boolean;
  timestamp: string;
  receivedAt?: number;
}

export type DiscordDiagState = 'OK' | 'EMPTY' | 'FAIL';

export interface DiscordDiagnosticsResult {
  ok: boolean;
  checkedAt: string;
  summary: string;
  gateway: {
    state: DiscordDiagState;
    connected: boolean;
    connecting: boolean;
    hasToken: boolean;
    username: string | null;
    currentUserId: string | null;
    wsReadyState: number | null;
    errorCode: string | null;
    lastError: string | null;
  };
  presence: {
    state: DiscordDiagState;
    totalCachedUsers: number;
    statusCounts: {
      online: number;
      idle: number;
      dnd: number;
      offline: number;
      unknown: number;
    };
    withActivities: number;
    liveCount: number;
    cachedCount: number;
    lastPresenceAt: string | null;
  };
  dmChannels: {
    state: DiscordDiagState;
    httpStatus: number | null;
    count: number;
    errorCode: string | null;
    lastError: string | null;
  };
  relationships: {
    state: DiscordDiagState;
    httpStatus: number | null;
    count: number;
    errorCode: string | null;
    lastError: string | null;
  };
  messageRead: {
    state: DiscordDiagState;
    channelId: string | null;
    targetLabel: string | null;
    httpStatus: number | null;
    count: number;
    errorCode: string | null;
    lastError: string | null;
  };
}

export interface DiscordOnlineUserInspection {
  ok: boolean;
  found: boolean;
  index: number;
  onlineCount: number;
  checkedAt: string;
  message?: string;
  user: {
    id: string;
    displayName: string;
    username: string | null;
    avatarUrl: string | null;
    status: 'online' | 'idle' | 'dnd' | 'offline' | 'unknown';
    presenceSource: 'live' | 'cached' | 'none';
    lastUpdatedAt: string | null;
    isFriend: boolean;
    activities: Array<{
      type: number;
      kind: string;
      name: string;
      details: string | null;
      state: string | null;
    }>;
    activitySummary: string;
  } | null;
  lastMessages: Array<{
    id: string;
    sender: string;
    message: string;
    mediaType?: string;
    mediaLabel?: string | null;
    timestamp: string | null;
    messageUrl?: string | null;
  }>;
  messagesResult: {
    ok: boolean;
    httpStatus: number | null;
    errorCode: string | null;
    error: string | null;
    channelId: string | null;
    messageCount: number;
  };
  rawPayload?: Record<string, unknown>;
}

export interface SkippedTrackEntry {
  id: string;
  requestId: string;
  query: string;
  title: string;
  reason: string;
  errorCode?: string | null;
  skippedAt: string;
  attempts?: number;
  status: 'skipped_failed';
}

export interface CacheDownloadProgress {
  total: number;
  cached: number;
  downloading: number;
  queued: number;
  waitingForNetwork: number;
  failed: number;
  skippedFailed?: number;
  isDraining: boolean;
  downloadsPaused: boolean;
  autoCacheAll: boolean;
}

export interface AuthVaultCookieStatus {
  status: 'saved' | 'expired' | 'missing';
  cookieCount: number;
  validCount?: number;
  expiredCount?: number;
  domains?: string[];
  hasAuthMarkers?: boolean;
  expiresAt?: string | null;
  updatedAt?: string | null;
}

export interface AuthVaultTokenStatus {
  status: 'saved' | 'missing';
  tokenPresent?: boolean;
  maskedToken?: string | null;
  decodedUserId?: string | null;
  gatewayState?: 'READY' | 'CONNECTING' | 'AUTH_FAILED' | 'DISCONNECTED';
  updatedAt?: string | null;
}

export interface AuthVaultStatus {
  ytCookies: AuthVaultCookieStatus;
  discordCookies: AuthVaultCookieStatus;
  discordToken: AuthVaultTokenStatus;
}

export interface AuthVaultUpdatedEvent {
  authVault: AuthVaultStatus;
  discord?: DiscordListenerStatus;
  saved?: {
    ytCookies?: boolean;
    discordCookies?: boolean;
    discordToken?: boolean;
  };
  cleared?: string;
  warnings?: string[];
  errors?: string[];
  updatedAt?: string;
}

export interface GithubUpdateStatus {
  status:
    | 'idle'
    | 'checking'
    | 'up_to_date'
    | 'update_available'
    | 'updating'
    | 'conflict'
    | 'error'
    | 'web_synced';
  source: 'github' | 'web' | 'none';
  repoHttpsUrl?: string;
  repoSshUrl?: string;
  remoteMode?: 'https' | 'ssh' | 'api';
  branch?: string;
  isGitRepo?: boolean;
  canAutoApply?: boolean;
  currentVersion?: string;
  currentCommit?: string | null;
  latestCommit?: string | null;
  latestCommitMessage?: string | null;
  latestCommitDate?: string | null;
  latestReleaseTag?: string | null;
  commitsBehind?: number;
  updateAvailable?: boolean;
  hasConflict?: boolean;
  conflictFiles?: string[];
  pendingRestart?: boolean;
  autoCheckEnabled?: boolean;
  lastCheckedAt?: string | null;
  lastUpdatedAt?: string | null;
  lastWebSyncAt?: string | null;
  message?: string;
  lastError?: string | null;
  npmInstalled?: boolean;
}

export type GithubPushScope =
  | 'web_bundles'
  | 'pc_backend'
  | 'desktop_app'
  | 'extension'
  | 'all';

export type GithubPushStage =
  | 'idle'
  | 'preparing'
  | 'committing'
  | 'pushing'
  | 'done'
  | 'error';

export interface GithubPushAuthStatus {
  ok: boolean;
  gitAvailable?: boolean;
  repo: string;
  httpsUrl: string;
  sshUrl: string;
  tokenConfigured: boolean;
  authMode: 'https_token' | 'credential_or_ssh';
  hint: string;
}

export interface GithubPushResult {
  ok: boolean;
  upToDate?: boolean;
  initializedRepo?: boolean;
  repo: string;
  branch: string;
  scope: GithubPushScope;
  commitSha?: string;
  shortSha?: string;
  filesChanged: number;
  filesStaged: number;
  remoteMode?: string;
  message: string;
  error?: string;
}

export interface PcPlaybackState {
  activeRequestId: string | null;
  agentVersion?: string;
  agentBuildHash?: string;
  supportsSelfUpdate?: boolean;
  tunnelEnabled?: boolean;
  tunnelUrl?: string | null;
  pendingUpdateAvailable?: boolean;
  updateStatus?: GithubUpdateStatus | null;
  autoStartEnabled?: boolean;
  bootSessionId?: string | null;
  bootedOnOsStartup?: boolean;
  storageEngine?: 'sqlite' | 'json_store';
  hasLocalWebUi?: boolean;
  localWebUiVersion?: string | null;
  webAppUrl?: string | null;
  autoCacheAll?: boolean;
  downloadsPaused?: boolean;
  prefetchTimeoutMs?: number;
  focusNotifyAt?: number;
  isOnline?: boolean;
  offlineMode?: boolean;
  retryCount?: number;
  maxRetries?: number;
  state: PlaybackStatus;
  stage: PcStage;
  downloadProgress: number;
  cached: boolean;
  cacheHit?: boolean;
  cacheStats?: CacheStats;
  cacheProgress?: CacheDownloadProgress;
  skippedTracks?: SkippedTrackEntry[];
  discord?: DiscordListenerStatus;
  authVault?: AuthVaultStatus;
  health?: PcHealthMetrics;
  videoId?: string | null;
  title: string | null;
  query: string | null;
  thumbnail: string | null;
  duration: number;
  position: number;
  volume: number;
  audioUrl: string | null;
  queue: QueueItem[];
  errorCode: string | null;
  lastError: string | null;
  connectedWebClients: number;
  connectedPcPlayers: number;
  logs: PcLogEntry[];
  cloudflaredLogs?: string[];
  scheduledPower?: ScheduledPowerAction | null;
  discordBatch?: DiscordBatchStatus | null;
}

export type DiscordBatchState =
  | 'idle'
  | 'waiting'
  | 'sending'
  | 'completed'
  | 'cancelled'
  | 'rate_limited'
  | 'error';

export interface DiscordBatchStatus {
  active: boolean;
  batchId: string;
  state: DiscordBatchState;
  total: number;
  sentCount: number;
  failedCount: number;
  currentIndex: number;
  currentRecipient: string | null;
  nextSendAt: number | null;
  nextDelayMs: number | null;
  note?: string | null;
  error?: string | null;
  updatedAt: string;
}

export type PcPowerActionType = 'lock' | 'sleep' | 'restart' | 'shutdown';

export interface ScheduledPowerAction {
  action: PcPowerActionType;
  type?: PcPowerActionType;
  executeAt: string;
  delaySeconds: number;
  remainingSeconds: number;
  remindBeforeSeconds?: number | null;
  reminderAt?: string | null;
  osScheduled?: boolean;
  createdAt?: string;
}

export interface SelfHealAttempt {
  attempt: number;
  command: string;
  exitCode: number;
  errorSummary?: string;
  fixApplied?: string;
  modelBadge?: string;
  ok: boolean;
}

export interface CommandLogDetail {
  command: string;
  shell: 'powershell' | 'cmd';
  exitCode: number;
  durationMs?: number;
  stdout?: string;
  stderr?: string;
  selfHeal?: {
    originalError: string;
    fixApplied: string;
    finalResult: string;
    ok: boolean;
    modelBadge?: string;
    attempts: SelfHealAttempt[];
  };
}

export interface ModelRouteMeta {
  tier: string;
  badgeLabel: string;
  preferredModel: string;
  resolvedModel: string;
  taskType?: string;
  reason?: string;
  isAuto?: boolean;
  escalated?: boolean;
  usingFreeFallback?: boolean;
}

export interface ChatImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataBase64: string;
  previewUrl: string;
}

export interface GeneratedImageCard {
  prompt: string;
  aspectRatio?: string;
  mimeType?: string;
  dataUrl?: string;
  imageUrl?: string;
  fileName?: string;
  localPath?: string;
  ok: boolean;
  code?: string;
  message?: string;
}

export interface ProjectActionCard {
  kind: 'build' | 'inspect' | 'fix' | 'upgrade';
  projectName: string;
  projectPath: string;
  filesCreated?: string[];
  filesChanged?: string[];
  errorsFound?: string[];
  errorsFixed?: string[];
  upgradesApplied?: string[];
  installedDeps?: boolean;
  backupPath?: string | null;
  previewFile?: string | null;
  summary?: string;
  modelBadge?: string;
}

export interface PendingConfirmationAction {
  id: string;
  kind: 'command' | 'power';
  label: string;
  reason?: string;
  command?: string;
  shell?: 'powershell' | 'cmd';
  powerAction?: PcPowerActionType;
  delaySeconds?: number;
  remindBeforeSeconds?: number;
  status: 'pending' | 'confirmed' | 'cancelled';
}

export interface HistoryEntry {
  id: string;
  query: string;
  resolvedTitle: string;
  videoId: string | null;
  thumbnail?: string | null;
  duration?: number;
  playedAt: string;
  playCount: number;
}

export interface AliasEntry {
  id: string;
  phrase: string;
  normalizedPhrase: string;
  targetTitle: string;
  targetQuery: string;
  videoId?: string | null;
  weight: number;
  hits: number;
  lastUsedAt: string;
  source: 'auto' | 'correction' | 'manual';
}

export type MusicListSource =
  | 'manual'
  | 'ai'
  | 'pasted'
  | 'apple_music'
  | 'spotify';

export interface MusicList {
  id: string;
  name: string;
  tracks: string[];
  createdAt: string;
  updatedAt: string;
  sourceChatId: string;
  pinned?: boolean;
  source?: MusicListSource;
  sourceUrl?: string;
}

export interface ImportPreviewTrack {
  query: string;
  title: string;
  artist: string;
  cached?: boolean;
}

export interface ImportPreviewData {
  listId: string;
  name: string;
  source: 'apple_music' | 'spotify';
  sourceUrl: string;
  mode: 'replace' | 'queue_end' | 'save_only';
  totalCount: number;
  cachedCount: number;
  tracks: ImportPreviewTrack[];
}

export interface MiniDbData {
  version: number;
  updatedAt: string;
  lastPlayedTrack: HistoryEntry | null;
  history: HistoryEntry[];
  aliases: AliasEntry[];
  lists: MusicList[];
  latestListId: string | null;
}

export interface MemoryContextPacket {
  lastPlayedTrack: {
    query: string;
    resolvedTitle: string;
    videoId: string | null;
    playedAt: string;
  } | null;
  currentQueue: Array<{ title: string; query: string }>;
  playbackState: {
    state: PlaybackStatus;
    title: string | null;
    query: string | null;
  };
  recentLists: Array<{
    id: string;
    name: string;
    tracks: string[];
    trackCount: number;
    sourceChatId: string;
    isLatest: boolean;
    pinned?: boolean;
    source?: MusicListSource;
    sourceUrl?: string;
  }>;
  matchedAliases: Array<{
    phrase: string;
    targetTitle: string;
    targetQuery: string;
    videoId?: string | null;
    weight: number;
  }>;
}

export interface QuickPickOption {
  id: string;
  label: string;
  kind: 'play_single' | 'play_list' | 'save_list' | 'replay_last' | 'prompt';
  queries?: string[];
  mode?: 'replace' | 'queue_next' | 'queue_end';
  listId?: string;
  listName?: string;
  promptText?: string;
  correctionPhrase?: string;
}

export interface ToolActionTrace {
  id: string;
  requestId?: string;
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary: string;
}

export interface VoiceFixMetadata {
  rawText: string;
  correctedText: string;
  confidence: number;
}

export interface ErrorDiagnosticAttempt {
  channel: string;
  url: string;
  status: number | string;
  error: string;
}

export interface ErrorDiagnosticInfo {
  summary: string;
  connectionMode: 'desktop_local' | 'web_local' | 'tunnel' | 'disconnected';
  agentVersion: string;
  appOrigin: string;
  primaryChannel: string;
  primaryUrl: string;
  primaryStatus: number | string;
  attempts: ErrorDiagnosticAttempt[];
  timestamp: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  timestamp: string;
  ttfbMs?: number;
  requestId?: string;
  toolTraces?: ToolActionTrace[];
  quickPicks?: QuickPickOption[];
  importPreview?: ImportPreviewData;
  voiceFix?: VoiceFixMetadata;
  errorDiagnostic?: ErrorDiagnosticInfo;
  commandLog?: CommandLogDetail;
  pendingConfirmation?: PendingConfirmationAction;
  modelRoute?: ModelRouteMeta;
  attachments?: ChatImageAttachment[];
  generatedImage?: GeneratedImageCard;
  projectCard?: ProjectActionCard;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AssistantMessage[];
}

export type AudioEngineMode =
  | 'idle'
  | 'ai_speaking'
  | 'music_playing'
  | 'ai_and_music';

export type VisualizerMode = 'bars' | 'circle' | 'ball' | 'waveform' | 'off';
export type PresenceMode = 'cyber_girl' | 'face' | 'ball' | 'circle' | 'bars' | 'none';
export type AvatarScale = 'compact' | 'standard' | 'prominent';
export type LipSyncViseme = 'rest' | 'aa' | 'ee' | 'oh' | 'uw' | 'mbp';

export interface SpeechTelemetry {
  isSpeaking: boolean;
  level: number;
  viseme: LipSyncViseme | string;
  mouthOpen: number;
  mouthWidth: number;
  jawDrop: number;
  lipCurve: number;
  emphasis: number;
}

export interface AudioEngineState {
  mode: AudioEngineMode;
  aiLevel: number;
  musicLevel: number;
  isMuted: boolean;
}


export interface AgentFileEntry {
  path: string;
  label: string;
  language: string;
  content: string;
}

export type VoiceTonePreference = 'warm_concise' | 'direct_fast' | 'expressive';
export type DiscordAlertStyle = 'full_readout' | 'sender_preview' | 'silent_toast';
export type SettingsSectionId =
  | 'profile'
  | 'appearance'
  | 'connection'
  | 'voice'
  | 'permissions'
  | 'storage'
  | 'discord';

export interface AppProfileSettings {
  userName: string;
  voiceTone: VoiceTonePreference;
  discordAlertStyle: DiscordAlertStyle;
  profileNotes: string;
  setupCompleted: boolean;
  autoConnectWeb: boolean;
  autoConnectDesktop: boolean;
  webConnectionEnabled?: boolean;
  pcBootGreetingEnabled: boolean;
  minimizeToTray: boolean;
  autoTrainEnabled: boolean;
  wakeChimeEnabled: boolean;
  wakeWordEnabled?: boolean;
  localBridgeEnabled?: boolean;
  selectedMicId?: string;
  micPermissionGranted?: boolean;
  selectedVoiceId?: string;
  selectedVoiceSource?: 'browser' | 'os' | 'ai' | 'auto';
  selectedVoiceMode?: 'single' | 'anime' | 'sinhala' | 'en_si_best' | 'powered_ai';
  voiceCategoryFilter?: 'all' | 'powered_ai' | 'anime' | 'sinhala' | 'en_si_best';
  englishVoiceId?: string;
  sinhalaVoiceId?: string;
  ttsRate?: number;
  ttsPitch?: number;
  visualizerMode: VisualizerMode;
  presenceMode: PresenceMode;
  separateAudioReactivity: boolean;
  reactivitySensitivity: number;
  voiceSyncSensitivity: number;
  avatarScale: AvatarScale;
  reducedMotion: boolean;
  webAppUrl?: string;
  lastBootGreetingLine: string;
  lastBootSessionGreeted: string;
  agentPort: number;
  autoModelRouting?: boolean;
  manualModelOverride?: GeminiModelId;
  defaultProjectsDir?: string;
  allowPaidModels?: boolean;
  autoCheckGithubUpdates?: boolean;
  updatedAt: string;
}

export type TrainRecordKind =
  | 'discord_alias'
  | 'stt_correction'
  | 'tts_preference'
  | 'frequent_command';

export interface TrainDbRecord {
  id: string;
  kind: TrainRecordKind;
  inputKey: string;
  targetValue: string;
  metadata?: Record<string, unknown>;
  confidence: number;
  hits: number;
  verified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StorageHealthInfo {
  ok: boolean;
  dbEngine: 'sqlite' | 'json_store' | 'browser_local';
  initError?: string | null;
  runtimeExcludedFromBundles: boolean;
  paths: {
    settingsExists: boolean;
    secretsDirExists: boolean;
    aliasesExists: boolean;
    dbExists: boolean;
    settingsPath: string;
    secretsPath: string;
    aliasesPath: string;
    dbPath: string;
  };
  counts: {
    sessions: number;
    messages: number;
    discordAliases: number;
    trainRecords: number;
  };
}

export type PermissionState = 'granted' | 'blocked' | 'pending' | 'unsupported';

export interface PermissionsSnapshot {
  microphone: PermissionState;
  notifications: PermissionState;
  localBridge: PermissionState;
  autostart: PermissionState;
  checkedAt: string;
  bridgeUrl?: string;
}

export interface AgentStartupStatus {
  state: 'starting' | 'ready' | 'error';
  port: number;
  host: string;
  url: string;
  error: string | null;
  exitCode: number | null;
  signal: string | null;
  logTail: string;
  logPath?: string;
  startupErrorPath?: string;
  updatedAt: string;
}

export interface DesktopBridgeApi {
  isDesktop: boolean;
  platform: string;
  bootLaunch: boolean;
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizeChange: (cb: (maximized: boolean) => void) => () => void;
  setMinimizeToTray: (enabled: boolean) => Promise<boolean>;
  getAutoStartStatus: () => Promise<{
    autoStartEnabled: boolean;
    platformSupported: boolean;
  }>;
  setAutoStartEnabled: (enabled: boolean) => Promise<{
    autoStartEnabled: boolean;
    platformSupported: boolean;
  }>;
  showNotification: (opts: { title: string; body: string }) => Promise<boolean>;
  getRuntimePaths: () => Promise<{
    appPath: string;
    runtimeDir: string;
    agentPort: number;
  }>;
  getBridgeDefaults?: () => Promise<{
    webAppUrl: string | null;
    agentBaseUrl: string;
    webBaseUrl: string;
  }>;
  getAgentStartupStatus?: () => Promise<AgentStartupStatus>;
  restartAgent?: () => Promise<AgentStartupStatus>;
  onAgentStartupStatus?: (cb: (status: AgentStartupStatus) => void) => () => void;
  proxyAiRequest?: (opts: {
    route: string;
    method?: string;
    body?: Record<string, unknown>;
    candidateBases?: string[];
  }) => Promise<{
    ok: boolean;
    status: number;
    resolvedUrl: string | null;
    contentType: string;
    bodyText: string;
    error?: string;
    attempts?: Array<{ resolvedUrl: string; status: number; error?: string }>;
  }>;
  chat?: (opts: {
    payload: Record<string, unknown>;
    candidateBases?: string[];
  }) => Promise<{
    ok: boolean;
    code?: string;
    status: number;
    source?: string;
    resolvedUrl: string | null;
    contentType?: string;
    bodyText?: string;
    text?: string;
    toolCalls?: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
    priorSteps?: unknown[];
    error?: string;
    attempts?: ErrorDiagnosticAttempt[];
  }>;
}

declare global {
  interface Window {
    ariaDesktop?: DesktopBridgeApi;
  }
}

