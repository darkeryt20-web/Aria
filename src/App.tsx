import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { AlertCircle, Download, RefreshCw, X } from 'lucide-react';
import { type PipelineStage } from './components/MusicPlayerBar';
import { type SyncNotice } from './components/AgentSetupPanel';
import { LeftBentoColumn, type VoiceCorrectionBanner } from './components/LeftBentoColumn';
import { AriaVisualizer } from './components/AriaVisualizer';
import { RightBentoColumn } from './components/RightBentoColumn';
import { WindowTitleBar } from './components/WindowTitleBar';
import { BottomTransportDock } from './components/BottomTransportDock';
import { SettingsPage } from './components/SettingsPage';
import { TunnelLogsView } from './components/TunnelLogsView';
import { SetupWizardModal } from './components/SetupWizardModal';
import { PcControlsDrawer } from './components/PcControlsDrawer';
import { MiniDbDrawer } from './components/MiniDbDrawer';
import { DiscordDmToast } from './components/DiscordDmToast';
import {
  AgentStatusToast,
  type AgentStatusToastData,
} from './components/AgentStatusToast';
import { compareSemver } from './utils/semver';
import {
  AGENT_BUILD_HASH,
  AGENT_VERSION,
  downloadPcAgentZip,
  getLatestAgentSyncFiles,
} from './utils/pcAgentBundle';
import { downloadAriaExtensionZip } from './utils/ariaExtensionBundle';
import { downloadAriaDesktopZip } from './utils/desktopBundle';
import {
  buildAppOpenWelcomeBanner,
  pickNonRepeatingBootGreeting,
} from './utils/bootGreeting';
import { probeBridgeReachability } from './utils/permissions';
import {
  parseAuthUploadFiles,
  validateAuthPayload,
  type ParsedAuthUploadPayload,
} from './utils/authVault';
import {
  MINI_DB_STORAGE_KEY,
  adjustAliasWeight,
  applyCorrectionFeedback,
  buildMemoryContextPacket,
  createEmptyMiniDb,
  deleteAlias,
  deleteMusicList,
  loadMiniDbAsync,
  loadMiniDbSync,
  mergeMiniDb,
  normalizePhrase,
  recordPlayedTrack,
  renameMusicList,
  resolveListByNameOrLatest,
  saveMiniDb,
  saveMusicList,
  togglePinMusicList,
  updateMusicListTracks,
  upsertManualAlias,
} from './utils/miniDb';
import {
  extractNumberedOrBulletedTracks,
  formatShortDuration,
  preRouteMusicIntent,
  preRoutePcIntent,
  resolveTracksWithAliases,
  type LastDispatchMeta,
} from './utils/intentRouter';
import { useAriaSpeech } from './hooks/useAriaSpeech';
import {
  matchFastVoiceCommand,
  useAriaVoiceInput,
} from './hooks/useAriaVoiceInput';
import {
  AiSpeechAudioEngine,
  MusicAudioEngine,
  type RemoteAudioTelemetryPayload,
} from './utils/audioAnalyzer';
import {
  correctVoiceTranscript,
  trainVoiceAlias,
} from './utils/voiceCorrector';
import {
  detectBuildProjectIntent,
  detectImageGenIntent,
  detectInspectProjectIntent,
  resolveModelRoute,
} from './utils/modelRouter';
import type {
  AgentStartupStatus,
  AppProfileSettings,
  AssistantMessage,
  AudioEngineState,
  AuthVaultStatus,
  AuthVaultUpdatedEvent,
  AvatarScale,
  ChatImageAttachment,
  ChatSession,
  CommandLogDetail,
  ConnectionStatus,
  DiscordBatchStatus,
  DiscordDiagnosticsResult,
  DiscordDmEvent,
  GeneratedImageCard,
  ModelRouteMeta,
  ProjectActionCard,
  SelfHealAttempt,
  DiscordListenerStatus,
  DiscordOnlineUserInspection,
  ErrorDiagnosticAttempt,
  ErrorDiagnosticInfo,
  GeminiModelId,
  GithubPushAuthStatus,
  GithubPushResult,
  GithubPushScope,
  GithubPushStage,
  GithubUpdateStatus,
  ImportPreviewData,
  ImportPreviewTrack,
  MiniDbData,
  MusicList,
  PcPlaybackState,
  PcPowerActionType,
  PendingConfirmationAction,
  PresenceMode,
  QuickPickOption,
  ScheduledPowerAction,
  SettingsSectionId,
  SkippedTrackEntry,
  StorageHealthInfo,
  ToolActionTrace,
  TrainDbRecord,
  TrainRecordKind,
  VisualizerMode,
  VoiceFixMetadata,
} from './types/chat';

const URL_STORAGE_KEY = 'tunnelbridge_last_url';
const MODEL_STORAGE_KEY = 'tunnelbridge_ai_model';
const CHATS_STORAGE_KEY = 'tunnelbridge_chats_v1';
const ACTIVE_CHAT_STORAGE_KEY = 'tunnelbridge_active_chat_v1';
const USER_NAME_STORAGE_KEY = 'aria_user_name_v1';
const PROFILE_SETTINGS_STORAGE_KEY = 'aria_profile_settings_v1';
const DISCORD_ALERTS_ENABLED_STORAGE_KEY = 'aria_discord_alerts_enabled_v1';
const DISCORD_ALERTS_MUTED_STORAGE_KEY = 'aria_discord_alerts_muted_v1';
const ANNOUNCE_SKIPPED_STORAGE_KEY = 'aria_announce_skipped_v1';
const AUTO_RESTART_AFTER_UPLOAD_KEY = 'aria_auto_restart_after_upload_v1';
const DISPATCH_DEBOUNCE_MS = 1200;
const DISCORD_DM_MAX_AGE_MS = 30000;
const DISCORD_DM_SPEECH_MAX_CHARS = 180;
const AUTO_RECONNECT_DELAYS_MS = [2000, 4000, 8000, 15000, 30000];
const MAX_AUTO_RECONNECT_ATTEMPTS = AUTO_RECONNECT_DELAYS_MS.length;
const TUNNEL_RECONNECT_DELAYS_MS = [2000, 5000, 10000];
const MAX_TUNNEL_RECONNECT_ATTEMPTS = TUNNEL_RECONNECT_DELAYS_MS.length;
const MAX_LOCAL_HEALTH_GATE_ATTEMPTS = 5;

const DEFAULT_PROFILE_SETTINGS: AppProfileSettings = {
  userName: 'Alex',
  voiceTone: 'warm_concise',
  discordAlertStyle: 'full_readout',
  profileNotes: '',
  setupCompleted: false,
  autoConnectWeb: true,
  autoConnectDesktop: true,
  pcBootGreetingEnabled: true,
  minimizeToTray: true,
  autoTrainEnabled: true,
  wakeChimeEnabled: true,
  wakeWordEnabled: true,
  localBridgeEnabled: false,
  visualizerMode: 'bars',
  presenceMode: 'cyber_girl',
  separateAudioReactivity: true,
  reactivitySensitivity: 1.0,
  voiceSyncSensitivity: 1.0,
  avatarScale: 'standard',
  reducedMotion: false,
  webAppUrl: '',
  lastBootGreetingLine: '',
  lastBootSessionGreeted: '',
  agentPort: 3001,
  autoModelRouting: true,
  manualModelOverride: 'auto',
  defaultProjectsDir: '',
  allowPaidModels: false,
  autoCheckGithubUpdates: true,
  updatedAt: '',
};

function loadInitialProfileSettings(): AppProfileSettings {
  try {
    const legacyName = localStorage.getItem(USER_NAME_STORAGE_KEY) || 'Alex';
    const raw = localStorage.getItem(PROFILE_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_PROFILE_SETTINGS,
        userName: legacyName,
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppProfileSettings>;
    const validVis: VisualizerMode =
      parsed.visualizerMode === 'bars' ||
      parsed.visualizerMode === 'circle' ||
      parsed.visualizerMode === 'ball' ||
      parsed.visualizerMode === 'waveform' ||
      parsed.visualizerMode === 'off'
        ? parsed.visualizerMode
        : DEFAULT_PROFILE_SETTINGS.visualizerMode;
    const validPres: PresenceMode =
      parsed.presenceMode === 'cyber_girl' ||
      parsed.presenceMode === 'face' ||
      parsed.presenceMode === 'ball' ||
      parsed.presenceMode === 'circle' ||
      parsed.presenceMode === 'bars' ||
      parsed.presenceMode === 'none'
        ? parsed.presenceMode
        : DEFAULT_PROFILE_SETTINGS.presenceMode;
    const validScale: AvatarScale =
      parsed.avatarScale === 'compact' ||
      parsed.avatarScale === 'standard' ||
      parsed.avatarScale === 'prominent'
        ? parsed.avatarScale
        : DEFAULT_PROFILE_SETTINGS.avatarScale;
    return {
      ...DEFAULT_PROFILE_SETTINGS,
      ...parsed,
      userName: String(parsed.userName ?? legacyName).trim() || 'Alex',
      visualizerMode: validVis,
      presenceMode: validPres,
      separateAudioReactivity:
        typeof parsed.separateAudioReactivity === 'boolean'
          ? parsed.separateAudioReactivity
          : DEFAULT_PROFILE_SETTINGS.separateAudioReactivity,
      reactivitySensitivity:
        typeof parsed.reactivitySensitivity === 'number' &&
        Number.isFinite(parsed.reactivitySensitivity)
          ? Math.min(2.0, Math.max(0.4, parsed.reactivitySensitivity))
          : DEFAULT_PROFILE_SETTINGS.reactivitySensitivity,
      voiceSyncSensitivity:
        typeof parsed.voiceSyncSensitivity === 'number' &&
        Number.isFinite(parsed.voiceSyncSensitivity)
          ? Math.min(2.0, Math.max(0.4, parsed.voiceSyncSensitivity))
          : DEFAULT_PROFILE_SETTINGS.voiceSyncSensitivity,
      avatarScale: validScale,
      reducedMotion: Boolean(parsed.reducedMotion),
      agentPort:
        typeof parsed.agentPort === 'number' && parsed.agentPort >= 1024
          ? parsed.agentPort
          : 3001,
      autoCheckGithubUpdates:
        typeof parsed.autoCheckGithubUpdates === 'boolean'
          ? parsed.autoCheckGithubUpdates
          : true,
    };
  } catch {
    return { ...DEFAULT_PROFILE_SETTINGS };
  }
}

function formatShortDmMessage(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/```[\s\S]*?```/g, ' code snippet ')
    .replace(/https?:\/\/\S+/gi, ' link ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'sent an attachment';

  // Take first 1–2 sentences max so TTS starts quickly and stays concise
  const sentenceMatches = cleaned.match(/[^.!?]+[.!?]*/g);
  const firstTwo =
    sentenceMatches && sentenceMatches.length > 0
      ? sentenceMatches.slice(0, 2).join(' ').trim()
      : cleaned;

  if (firstTwo.length <= DISCORD_DM_SPEECH_MAX_CHARS) {
    return firstTwo;
  }
  const clipped = firstTwo.slice(0, DISCORD_DM_SPEECH_MAX_CHARS);
  const lastSpace = clipped.lastIndexOf(' ');
  return `${(lastSpace > 80 ? clipped.slice(0, lastSpace) : clipped).trim()}...`;
}

const INITIAL_PC_STATE: PcPlaybackState = {
  activeRequestId: null,
  state: 'Idle',
  stage: 'idle',
  downloadProgress: 0,
  cached: false,
  cacheHit: false,
  autoCacheAll: true,
  downloadsPaused: false,
  isOnline: true,
  offlineMode: false,
  retryCount: 0,
  maxRetries: 3,
  videoId: null,
  title: null,
  query: null,
  thumbnail: null,
  duration: 0,
  position: 0,
  volume: 80,
  audioUrl: null,
  queue: [],
  skippedTracks: [],
  errorCode: null,
  lastError: null,
  connectedWebClients: 0,
  connectedPcPlayers: 0,
  logs: [],
};

interface GeminiToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

interface StreamTurnResult {
  text: string;
  toolCalls: GeminiToolCall[];
  priorSteps: unknown[];
  ttfbMs: number;
  modelRoute?: ModelRouteMeta;
}

function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createChatSession(label = 'New Chat'): ChatSession {
  const now = new Date().toISOString();
  return {
    id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: label,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function loadInitialChats(): { sessions: ChatSession[]; activeId: string } {
  try {
    const raw = localStorage.getItem(CHATS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatSession[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const savedActive = localStorage.getItem(ACTIVE_CHAT_STORAGE_KEY);
        const activeId =
          savedActive && parsed.some((c) => c.id === savedActive)
            ? savedActive
            : parsed[0].id;
        return { sessions: parsed.slice(0, 15), activeId };
      }
    }
  } catch {
    // Ignore storage errors
  }
  const initial = createChatSession('Session 1');
  return { sessions: [initial], activeId: initial.id };
}

function normalizeTunnelUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('Please enter a Cloudflare Tunnel URL.');
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error(
      'Enter a valid URL such as https://random-name.trycloudflare.com.',
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// tunnel URLs are supported.');
  }

  return parsed.origin;
}

function mapToolToCommand(
  name: string,
  args: Record<string, unknown>,
): { command: Record<string, unknown>; label: string } | null {
  switch (name) {
    case 'control_music': {
      const action = String(args.action ?? '').toLowerCase();
      const type =
        action === 'pause'
          ? 'PAUSE'
          : action === 'resume'
            ? 'RESUME'
            : action === 'skip'
              ? 'SKIP_NEXT'
              : action === 'clear_queue'
                ? 'CLEAR_QUEUE'
                : 'STOP';
      return {
        command: { type },
        label: `Sending ${action} command...`,
      };
    }
    case 'set_volume': {
      const level = Math.max(
        0,
        Math.min(100, Math.round(Number(args.level ?? 80))),
      );
      return {
        command: { type: 'VOLUME', value: level },
        label: `Setting volume to ${level}%...`,
      };
    }
    case 'get_pc_status': {
      return {
        command: { type: 'GET_STATUS' },
        label: 'Checking PC status...',
      };
    }
    case 'send_discord_message': {
      return {
        command: {
          type: 'SEND_DISCORD_MESSAGE',
          target: typeof args.target === 'string' ? args.target : undefined,
          targets: Array.isArray(args.targets) ? args.targets : undefined,
          message: typeof args.message === 'string' ? args.message : '',
          messages: Array.isArray(args.messages) ? args.messages : undefined,
          replyToLast: Boolean(args.replyToLast),
          replyToUser: typeof args.replyToUser === 'string' ? args.replyToUser : undefined,
          quoteReply: args.quoteReply !== false,
          sendToAll: Boolean(args.sendToAll),
          confirmBroadcast: Boolean(args.confirmBroadcast),
        },
        label: args.replyToLast
          ? 'Replying to last Discord message...'
          : args.replyToUser
            ? `Replying to ${String(args.replyToUser)}...`
            : 'Sending Discord message...',
      };
    }
    case 'fetch_discord_messages':
    case 'read_discord_messages':
    case 'fetch_discord_channel_messages': {
      return {
        command: {
          type: 'FETCH_DISCORD_MESSAGES',
          target: typeof args.target === 'string' ? args.target : undefined,
          serverName: typeof args.serverName === 'string' ? args.serverName : undefined,
          channelName: typeof args.channelName === 'string' ? args.channelName : undefined,
          limit: typeof args.limit === 'number' ? args.limit : 12,
        },
        label: args.target
          ? `Fetching Discord DMs with ${String(args.target)}...`
          : 'Reading recent Discord channel messages...',
      };
    }
    case 'check_discord_presence':
    case 'check_discord_friend_status': {
      return {
        command: {
          type: 'CHECK_DISCORD_PRESENCE',
          name: typeof args.name === 'string' ? args.name : undefined,
        },
        label: args.name
          ? `Checking ${String(args.name)}'s Discord presence...`
          : 'Checking live/cached Discord presence...',
      };
    }
    case 'get_discord_server_info': {
      return {
        command: {
          type: 'GET_DISCORD_SERVER_INFO',
          guildQuery:
            typeof args.guildQuery === 'string'
              ? args.guildQuery
              : typeof args.serverName === 'string'
                ? args.serverName
                : '',
        },
        label: args.guildQuery
          ? `Inspecting Discord server "${String(args.guildQuery)}"...`
          : 'Inspecting Discord server & VC state...',
      };
    }
    case 'save_discord_alias': {
      return {
        command: {
          type: 'SAVE_DISCORD_ALIAS',
          alias: typeof args.alias === 'string' ? args.alias : '',
          userId: typeof args.userId === 'string' ? args.userId : undefined,
          channelId: typeof args.channelId === 'string' ? args.channelId : undefined,
          guildId: typeof args.guildId === 'string' ? args.guildId : undefined,
          username: typeof args.username === 'string' ? args.username : undefined,
          note: typeof args.note === 'string' ? args.note : undefined,
        },
        label: `Saving Discord alias "${String(args.alias ?? '')}"...`,
      };
    }
    default:
      return null;
  }
}

function summarizeToolResult(
  name: string,
  args: Record<string, unknown>,
  result: Record<string, unknown>,
): string {
  const ok = Boolean(result.ok);
  if (!ok) {
    if (name === 'send_discord_message' && result.needsConfirmation) {
      return `Confirmation needed before messaging ${String(result.recipientCount ?? 'multiple')} contacts`;
    }
    return String(result.error ?? 'Not available right now');
  }
  switch (name) {
    case 'control_music': {
      const action = String(args.action ?? 'updated');
      if (action === 'skip' && result.title) {
        return `Skipped to "${String(result.title)}"`;
      }
      if (action === 'clear_queue') {
        return 'Cleared playback queue';
      }
      return `Playback ${String(result.state ?? action)}`;
    }
    case 'set_volume':
      return `Volume set to ${String(result.volume ?? args.level ?? 80)}%`;
    case 'get_pc_status':
      return `PC state: ${String(result.state ?? 'Idle')}${result.title ? ` (${String(result.title)})` : ''}`;
    case 'send_discord_message':
      if (typeof result.queuedCount === 'number' && result.queuedCount > 1) {
        return `Queued ${result.queuedCount} Discord messages (5.0–8.0s delay)`;
      }
      return `${result.replied ? 'Replied to' : 'Sent to'} ${String(result.recipient ?? args.target ?? 'Discord')}${result.messageId ? ` (verified #${String(result.messageId).slice(-6)})` : ''}`;
    case 'fetch_discord_messages':
    case 'read_discord_messages':
    case 'fetch_discord_channel_messages': {
      const count = Number(result.messageCount ?? 0);
      const targetLabel = String(
        result.target ?? args.target ?? args.channelName ?? 'channel',
      );
      if (count === 0) {
        return `No messages found (or DM history unavailable) for ${targetLabel}.`;
      }
      return `Fetched ${count} real message(s) for ${targetLabel}`;
    }
    case 'check_discord_presence':
    case 'check_discord_friend_status':
      return typeof result.summary === 'string'
        ? result.summary
        : 'Checked Discord presence';
    case 'get_discord_server_info': {
      const guild = result.guild as Record<string, unknown> | undefined;
      if (!guild) return 'Fetched Discord server info';
      return `${String(guild.name ?? 'Server')}: ${String(guild.activeVoiceCount ?? 0)} active VC(s), ${String(guild.channelCount ?? 0)} channel(s)`;
    }
    case 'save_discord_alias':
      return `Saved alias "${String(result.alias ?? args.alias ?? '')}"`;
    default:
      return `Executed ${name}`;
  }
}

const DEFAULT_WEB_APP_BRIDGE_URL = (() => {
  const raw =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env
          ?.VITE_DEFAULT_WEB_APP_URL
      : '';
  const cleaned = String(raw || '').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(cleaned) ? cleaned : '';
})();

function parseSseFramesChunked(
  rawSseText: string,
  onTextDelta: (delta: string, ttfbMs: number) => void,
  startedAt: number,
): StreamTurnResult {
  const ttfbMs = Math.max(1, Math.round(performance.now() - startedAt));
  let fullText = '';
  let toolCalls: GeminiToolCall[] = [];
  let priorSteps: unknown[] = [];

  for (const frame of rawSseText.split('\n\n')) {
    if (!frame.trim()) continue;
    let eventName = 'message';
    let dataStr = '';
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataStr += line.slice(5).trim();
      }
    }
    if (!dataStr) continue;
    const parsed = JSON.parse(dataStr) as Record<string, unknown>;
    if (eventName === 'delta' && typeof parsed.text === 'string') {
      fullText += parsed.text;
      onTextDelta(parsed.text, ttfbMs);
    } else if (eventName === 'tool_calls') {
      toolCalls = (parsed.toolCalls as GeminiToolCall[]) ?? [];
      priorSteps = (parsed.priorSteps as unknown[]) ?? [];
    } else if (eventName === 'error') {
      throw new Error(String(parsed.error || 'AI stream error'));
    }
  }

  return { text: fullText, toolCalls, priorSteps, ttfbMs };
}

function isAuthWalledDevOrigin(raw: string | null | undefined): boolean {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return false;
  try {
    const u = new URL(cleaned);
    return /^ais-dev-[a-z0-9.-]+\.run\.app$/i.test(u.hostname || '');
  } catch {
    return /^https?:\/\/ais-dev-/i.test(cleaned);
  }
}

function isCloudflareTunnelOrigin(raw: string | null | undefined): boolean {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return false;
  try {
    const u = new URL(cleaned);
    return /\.trycloudflare\.com$/i.test(u.hostname || '');
  } catch {
    return /trycloudflare\.com/i.test(cleaned);
  }
}

function isLoopbackAgentUrl(raw: string | null | undefined): boolean {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return false;
  try {
    const u = new URL(cleaned);
    const host = (u.hostname || '').toLowerCase();
    return host === '127.0.0.1' || host === 'localhost' || host === '::1';
  } catch {
    return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(cleaned);
  }
}

function isLocalPageOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.ariaDesktop?.isDesktop) return true;
  if (window.location.protocol === 'file:') return true;
  const host = (window.location.hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1';
}

type AgentHealthProbeResult = {
  ok: boolean;
  status: number;
  offline: boolean;
  data: Record<string, unknown> | null;
  error?: string;
};

const inFlightAgentHealthProbes = new Map<string, Promise<AgentHealthProbeResult>>();
const recentAgentHealthProbes = new Map<string, { at: number; result: AgentHealthProbeResult }>();

async function probeAgentHealthQuick(
  baseUrl: string,
  timeoutMs = 3500,
  forceRefresh = false,
): Promise<AgentHealthProbeResult> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  if (!forceRefresh) {
    const recent = recentAgentHealthProbes.get(cleanBase);
    if (recent && Date.now() - recent.at < 2500) {
      return recent.result;
    }
  } else {
    recentAgentHealthProbes.delete(cleanBase);
  }

  const existing = inFlightAgentHealthProbes.get(cleanBase);
  if (existing) {
    return existing;
  }

  const probePromise = (async (): Promise<AgentHealthProbeResult> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    let result: AgentHealthProbeResult;
    try {
      const resp = await fetch(`${cleanBase}/api/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      const data = resp.ok ? ((await resp.json().catch(() => null)) as Record<string, unknown> | null) : null;
      const isGatewayOffline =
        resp.status === 502 ||
        resp.status === 503 ||
        resp.status === 504 ||
        resp.status === 530;
      result = {
        ok: resp.ok,
        status: resp.status,
        offline: isGatewayOffline || resp.status === 404,
        data,
        error: resp.ok
          ? undefined
          : isGatewayOffline
            ? `Tunnel offline (HTTP ${resp.status})`
            : `HTTP ${resp.status}`,
      };
    } catch (err) {
      window.clearTimeout(timer);
      const rawMsg = err instanceof Error ? err.message : String(err);
      const isAbort = /abort/i.test(rawMsg);
      result = {
        ok: false,
        status: 0,
        offline: true,
        data: null,
        error: isAbort ? 'Tunnel offline (timed out)' : 'Tunnel offline (unreachable)',
      };
    }
    recentAgentHealthProbes.set(cleanBase, { at: Date.now(), result });
    return result;
  })();

  inFlightAgentHealthProbes.set(cleanBase, probePromise);
  try {
    return await probePromise;
  } finally {
    inFlightAgentHealthProbes.delete(cleanBase);
  }
}

class AiChatTransportError extends Error {
  diagnostic: ErrorDiagnosticInfo;
  constructor(message: string, diagnostic: ErrorDiagnosticInfo) {
    super(message);
    this.name = 'AiChatTransportError';
    this.diagnostic = diagnostic;
  }
}

async function consumeAiSseStream(
  payload: Record<string, unknown>,
  onTextDelta: (delta: string, ttfbMs: number) => void,
  streamTargets: string | string[] = '/api/ai/stream',
  diagContext?: {
    agentVersion?: string | null;
    webBridgeUrl?: string | null;
    candidateBases?: string[];
    connectionMode?: ErrorDiagnosticInfo['connectionMode'];
    socket?: Socket | null;
    isDesktopOrLocal?: boolean;
    healthCache?: Map<string, { at: number; ok: boolean; status: number; supportsChat: boolean; error?: string }>;
  },
): Promise<StreamTurnResult> {
  const startedAt = performance.now();
  const attempts: ErrorDiagnosticAttempt[] = [];
  const candidates = (
    Array.isArray(streamTargets) ? streamTargets : [streamTargets]
  ).filter((u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx);
  if (candidates.length === 0) {
    candidates.push('/api/ai/stream');
  }

  const webBridgeHeader =
    typeof diagContext?.webBridgeUrl === 'string' &&
    /^https?:\/\//i.test(diagContext.webBridgeUrl) &&
    !isAuthWalledDevOrigin(diagContext.webBridgeUrl)
      ? diagContext.webBridgeUrl.trim().replace(/\/+$/, '')
      : '';

  const readSseResponse = async (response: Response): Promise<StreamTurnResult> => {
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Streaming response body is unavailable.');
    }
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let toolCalls: GeminiToolCall[] = [];
    let priorSteps: unknown[] = [];
    let ttfbMs = 0;
    let modelRoute: ModelRouteMeta | undefined;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';
      for (const frame of frames) {
        if (!frame.trim()) continue;
        let eventName = 'message';
        let dataStr = '';
        for (const line of frame.split('\n')) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
        }
        if (!dataStr) continue;
        const parsed = JSON.parse(dataStr) as Record<string, unknown>;
        if (eventName === 'model_route') {
          modelRoute = parsed as unknown as ModelRouteMeta;
        } else if (eventName === 'delta' && typeof parsed.text === 'string') {
          if (!ttfbMs) ttfbMs = Math.max(1, Math.round(performance.now() - startedAt));
          fullText += parsed.text;
          onTextDelta(parsed.text, ttfbMs);
        } else if (eventName === 'tool_calls') {
          if (!ttfbMs) ttfbMs = Math.max(1, Math.round(performance.now() - startedAt));
          toolCalls = (parsed.toolCalls as GeminiToolCall[]) ?? [];
          priorSteps = (parsed.priorSteps as unknown[]) ?? [];
        } else if (eventName === 'error') {
          if (parsed.code === 'MISSING_LOCAL_GEMINI_KEY') {
            const msg = String(
              parsed.error || 'Add your Gemini API Key in Settings → Local AI to start chatting.',
            );
            throw new AiChatTransportError(msg, {
              summary: msg,
              connectionMode: diagContext?.connectionMode || 'desktop_local',
              agentVersion: diagContext?.agentVersion ? `v${diagContext.agentVersion}` : 'local',
              appOrigin: typeof window !== 'undefined' ? window.location.origin : 'unknown',
              primaryChannel: 'missing_local_key',
              primaryUrl: '/api/ai/stream',
              primaryStatus: 200,
              attempts,
              timestamp: new Date().toISOString(),
            });
          }
          throw new Error(String(parsed.error || 'AI stream error'));
        }
      }
    }
    if (!ttfbMs) ttfbMs = Math.max(1, Math.round(performance.now() - startedAt));
    return { text: fullText, toolCalls, priorSteps, ttfbMs, modelRoute };
  };

  // Path 1: Electron Desktop IPC (`window.ariaDesktop.chat`) — CORS-free local Gemini / health-checked agent
  if (diagContext?.isDesktopOrLocal && typeof window !== 'undefined' && window.ariaDesktop?.chat) {
    try {
      const ipcRes = await window.ariaDesktop.chat({
        payload,
        candidateBases: (diagContext.candidateBases || []).filter((b) => !isAuthWalledDevOrigin(b)),
      });
      if (ipcRes?.ok) {
        const ttfbMs = Math.max(1, Math.round(performance.now() - startedAt));
        if (typeof ipcRes.text === 'string' && (ipcRes.text || (ipcRes.toolCalls && ipcRes.toolCalls.length > 0))) {
          if (ipcRes.text) onTextDelta(ipcRes.text, ttfbMs);
          return {
            text: ipcRes.text,
            toolCalls: ipcRes.toolCalls || [],
            priorSteps: ipcRes.priorSteps || [],
            ttfbMs,
          };
        }
        if (ipcRes.bodyText) {
          return parseSseFramesChunked(ipcRes.bodyText, onTextDelta, startedAt);
        }
      }
      if (ipcRes && ipcRes.ok === false && ipcRes.code === 'MISSING_LOCAL_GEMINI_KEY') {
        const msg = ipcRes.error || 'Add your Gemini API Key in Settings → Local AI to start chatting.';
        throw new AiChatTransportError(msg, {
          summary: msg,
          connectionMode: diagContext?.connectionMode || 'desktop_local',
          agentVersion: diagContext?.agentVersion ? `v${diagContext.agentVersion}` : 'local',
          appOrigin: typeof window !== 'undefined' ? window.location.origin : 'unknown',
          primaryChannel: 'missing_local_key',
          primaryUrl: ipcRes.resolvedUrl || 'ipc:desktop:chat',
          primaryStatus: 200,
          attempts,
          timestamp: new Date().toISOString(),
        });
      }
      if (ipcRes) {
        if (Array.isArray(ipcRes.attempts) && ipcRes.attempts.length > 0) {
          attempts.push(...ipcRes.attempts);
        } else {
          attempts.push({
            channel: 'ipc:desktop:chat',
            url: ipcRes.resolvedUrl || 'ipc:desktop:chat',
            status: ipcRes.status || 503,
            error: ipcRes.error || 'Desktop IPC chat unavailable.',
          });
        }
      }
    } catch (err) {
      if (err instanceof AiChatTransportError) throw err;
      attempts.push({
        channel: 'ipc:desktop:chat',
        url: 'ipc:desktop:chat',
        status: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Path 2: HTTP candidates with health check guard for cross-origin/local agent URLs (never loop on dead 404)
  const deadOrigins = new Set<string>();
  for (const streamUrl of candidates) {
    if (diagContext?.isDesktopOrLocal && isAuthWalledDevOrigin(streamUrl)) {
      attempts.push({
        channel: 'http:skipped_auth_wall',
        url: streamUrl,
        status: 'skipped',
        error: 'Skipped auth-walled dev applet origin to avoid CORS redirect loop.',
      });
      continue;
    }

    let originBase = '';
    if (/^https?:\/\//i.test(streamUrl)) {
      try {
        const u = new URL(streamUrl);
        originBase = `${u.protocol}//${u.host}`;
      } catch {
        originBase = '';
      }
    }

    if (originBase && deadOrigins.has(originBase)) continue;

    // Verify /api/health once per origin (cached 15s) before posting to absolute URLs on Desktop/local
    if (originBase && diagContext?.isDesktopOrLocal) {
      const now = Date.now();
      const cached = diagContext.healthCache?.get(originBase);
      if (cached && now - cached.at < 15000) {
        if (!cached.ok || !cached.supportsChat) {
          deadOrigins.add(originBase);
          attempts.push({
            channel: 'agent:health_cached',
            url: `${originBase}/api/health`,
            status: cached.status,
            error: cached.error || 'Origin skipped (failed health check).',
          });
          continue;
        }
      } else {
        const health = await probeAgentHealthQuick(originBase, 3000);
        const supportsChat =
          health.ok &&
          !(health.data && health.data.supportsDirectChat === false && health.data.supportsAiProxy === false);
        diagContext.healthCache?.set(originBase, {
          at: now,
          ok: health.ok,
          status: health.status,
          supportsChat,
          error: !health.ok
            ? health.error
            : !supportsChat
              ? 'Agent does not advertise /api/chat or AI proxy support.'
              : undefined,
        });
        if (!health.ok || !supportsChat) {
          deadOrigins.add(originBase);
          attempts.push({
            channel: 'agent:health',
            url: `${originBase}/api/health`,
            status: health.status,
            error: health.error || 'Agent health check failed or missing chat endpoint.',
          });
          continue;
        }
      }
    }

    try {
      const response = await fetch(streamUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(webBridgeHeader ? { 'X-Aria-Web-Bridge': webBridgeHeader } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errJson = (await response.json().catch(() => ({}))) as {
          error?: string;
          resolvedUrl?: string;
        };
        if (response.status === 404 && originBase) {
          deadOrigins.add(originBase);
        }
        attempts.push({
          channel: streamUrl.startsWith('/') ? 'same_origin:http' : 'agent:http',
          url: errJson.resolvedUrl || streamUrl,
          status: response.status,
          error: errJson.error || `HTTP ${response.status}`,
        });
        continue;
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) {
        const json = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          text?: string;
          toolCalls?: GeminiToolCall[];
          priorSteps?: unknown[];
          error?: string;
        };
        if (json.ok === false && json.code === 'MISSING_LOCAL_GEMINI_KEY') {
          const msg = json.error || 'Add your Gemini API Key in Settings → Local AI to start chatting.';
          throw new AiChatTransportError(msg, {
            summary: msg,
            connectionMode: diagContext?.connectionMode || 'desktop_local',
            agentVersion: diagContext?.agentVersion ? `v${diagContext.agentVersion}` : 'local',
            appOrigin: typeof window !== 'undefined' ? window.location.origin : 'unknown',
            primaryChannel: 'missing_local_key',
            primaryUrl: streamUrl,
            primaryStatus: 200,
            attempts,
            timestamp: new Date().toISOString(),
          });
        }
        if (json.ok === false) {
          attempts.push({
            channel: streamUrl.startsWith('/') ? 'same_origin:http' : 'agent:http',
            url: streamUrl,
            status: response.status,
            error: json.error || 'Agent returned ok: false',
          });
          continue;
        }
        const ttfbMs = Math.max(1, Math.round(performance.now() - startedAt));
        const text = typeof json.text === 'string' ? json.text : '';
        if (text) onTextDelta(text, ttfbMs);
        return {
          text,
          toolCalls: Array.isArray(json.toolCalls) ? json.toolCalls : [],
          priorSteps: Array.isArray(json.priorSteps) ? json.priorSteps : [],
          ttfbMs,
        };
      }

      return await readSseResponse(response);
    } catch (err) {
      if (err instanceof AiChatTransportError) throw err;
      if (originBase) deadOrigins.add(originBase);
      attempts.push({
        channel: streamUrl.startsWith('/') ? 'same_origin:http' : 'agent:http',
        url: streamUrl,
        status: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Path 3: Socket.io `aria_chat` on connected pc-agent (works even over flaky HTTP proxy)
  const sock = diagContext?.socket;
  if (sock && sock.connected) {
    try {
      const sockRes = await new Promise<{
        ok?: boolean;
        code?: string;
        status?: number;
        text?: string;
        toolCalls?: GeminiToolCall[];
        priorSteps?: unknown[];
        error?: string;
        resolvedUrl?: string;
      }>((resolve) => {
        const timer = window.setTimeout(
          () => resolve({ ok: false, status: 504, error: 'Socket aria_chat ack timed out (20s).' }),
          20000,
        );
        sock.emit('aria_chat', payload, (ack: Record<string, unknown>) => {
          window.clearTimeout(timer);
          resolve((ack || {}) as never);
        });
      });
      if (sockRes?.ok) {
        const ttfbMs = Math.max(1, Math.round(performance.now() - startedAt));
        const text = typeof sockRes.text === 'string' ? sockRes.text : '';
        if (text) onTextDelta(text, ttfbMs);
        return {
          text,
          toolCalls: Array.isArray(sockRes.toolCalls) ? sockRes.toolCalls : [],
          priorSteps: Array.isArray(sockRes.priorSteps) ? sockRes.priorSteps : [],
          ttfbMs,
        };
      }
      if (sockRes?.code === 'MISSING_LOCAL_GEMINI_KEY') {
        const msg = sockRes.error || 'Add your Gemini API Key in Settings → Local AI to start chatting.';
        throw new AiChatTransportError(msg, {
          summary: msg,
          connectionMode: diagContext?.connectionMode || 'desktop_local',
          agentVersion: diagContext?.agentVersion ? `v${diagContext.agentVersion}` : 'local',
          appOrigin: typeof window !== 'undefined' ? window.location.origin : 'unknown',
          primaryChannel: 'missing_local_key',
          primaryUrl: 'socket://aria_chat',
          primaryStatus: 200,
          attempts,
          timestamp: new Date().toISOString(),
        });
      }
      attempts.push({
        channel: 'socket:aria_chat',
        url: sockRes?.resolvedUrl || 'socket://aria_chat',
        status: sockRes?.status || 503,
        error: sockRes?.error || 'Socket aria_chat failed.',
      });
    } catch (err) {
      if (err instanceof AiChatTransportError) throw err;
      attempts.push({
        channel: 'socket:aria_chat',
        url: 'socket://aria_chat',
        status: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Path 4: Legacy Electron `proxyAiRequest` fallback if `chat` wasn't defined on older preload
  if (
    diagContext?.isDesktopOrLocal &&
    typeof window !== 'undefined' &&
    window.ariaDesktop?.proxyAiRequest &&
    !window.ariaDesktop?.chat
  ) {
    try {
      const ipcRes = await window.ariaDesktop.proxyAiRequest({
        route: '/api/ai/stream',
        method: 'POST',
        body: payload,
        candidateBases: (diagContext.candidateBases || []).filter((b) => !isAuthWalledDevOrigin(b)),
      });
      if (ipcRes?.ok && ipcRes.bodyText) {
        return parseSseFramesChunked(ipcRes.bodyText, onTextDelta, startedAt);
      }
      if (ipcRes) {
        attempts.push({
          channel: 'ipc:proxyAiRequest',
          url: ipcRes.resolvedUrl || 'ipc:proxyAiRequest',
          status: ipcRes.status || 502,
          error: ipcRes.error || 'Desktop IPC AI proxy failed.',
        });
      }
    } catch (err) {
      attempts.push({
        channel: 'ipc:proxyAiRequest',
        url: 'ipc:proxyAiRequest',
        status: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const primaryAttempt = attempts.find((a) => a.status === 404) ||
    attempts[0] || {
      channel: 'none',
      url: candidates[0] || '/api/chat',
      status: 404,
      error: 'No AI endpoint reachable.',
    };
  const agentVerStr = diagContext?.agentVersion ? `v${diagContext.agentVersion}` : 'disconnected';
  const summary =
    primaryAttempt.status === 404
      ? `AI chat endpoint returned 404 on ${primaryAttempt.url}. Update Aria Agent to v${AGENT_VERSION} or configure a local GEMINI_API_KEY in pc-agent/runtime/ai.env.`
      : `AI chat failed (${primaryAttempt.status}) on ${primaryAttempt.url}: ${primaryAttempt.error}`;

  const diagnostic: ErrorDiagnosticInfo = {
    summary,
    connectionMode: diagContext?.connectionMode || 'disconnected',
    agentVersion: agentVerStr,
    appOrigin: typeof window !== 'undefined' ? window.location.origin : 'unknown',
    primaryChannel: primaryAttempt.channel,
    primaryUrl: primaryAttempt.url,
    primaryStatus: primaryAttempt.status,
    attempts,
    timestamp: new Date().toISOString(),
  };

  throw new AiChatTransportError(summary, diagnostic);
}

export default function App() {
  const isLocalPcAudioHost = useMemo(() => {
    if (typeof window === 'undefined') return false;
    if (window.ariaDesktop?.isDesktop) return true;
    if (window.location.protocol === 'file:') return true;
    return (
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
      window.location.port !== '3000'
    );
  }, []);

  const [tunnelUrl, setTunnelUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(URL_STORAGE_KEY);
      if (saved) return saved;
      if (
        typeof window !== 'undefined' &&
        (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
        window.location.port === '3001'
      ) {
        return window.location.origin;
      }
      return '';
    } catch {
      return '';
    }
  });
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>(() => {
    try {
      const saved = localStorage.getItem(MODEL_STORAGE_KEY);
      if (saved === 'gemini-helium' || saved === 'gemini-3.5-flash-lite') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'gemini-3.5-flash-lite';
  });

  const initialChats = useMemo(() => loadInitialChats(), []);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>(
    initialChats.sessions,
  );
  const [activeChatId, setActiveChatId] = useState<string>(initialChats.activeId);

  const [miniDb, setMiniDb] = useState<MiniDbData>(() => loadMiniDbSync());
  const miniDbRef = useRef<MiniDbData>(miniDb);
  miniDbRef.current = miniDb;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeView, setActiveView] = useState<'workspace' | 'settings' | 'tunnel'>('workspace');
  const [activeSettingsSection, setActiveSettingsSection] =
    useState<SettingsSectionId>('profile');
  const [isCompactWindow, setIsCompactWindow] = useState(false);
  const [profileSettings, setProfileSettings] = useState<AppProfileSettings>(() =>
    loadInitialProfileSettings(),
  );
  const profileSettingsRef = useRef<AppProfileSettings>(profileSettings);
  profileSettingsRef.current = profileSettings;
  const updateProfileSettingsRef = useRef<(patch: Partial<AppProfileSettings>) => void>(() => {});
  const [setupWizardOpen, setSetupWizardOpen] = useState<boolean>(
    () => !loadInitialProfileSettings().setupCompleted,
  );
  const [pcControlsOpen, setPcControlsOpen] = useState(false);
  const [scheduledPower, setScheduledPower] = useState<ScheduledPowerAction | null>(null);
  const [discordBatch, setDiscordBatch] = useState<DiscordBatchStatus | null>(null);
  const discordBatchDismissTimerRef = useRef<number | null>(null);
  const [storageHealth, setStorageHealth] = useState<StorageHealthInfo | null>(null);
  const [trainRecords, setTrainRecords] = useState<TrainDbRecord[]>([]);
  const [isLoadingTrainDb, setIsLoadingTrainDb] = useState(false);
  const [isDeletingDb, setIsDeletingDb] = useState(false);
  const [deleteDbNotice, setDeleteDbNotice] = useState<SyncNotice | null>(null);
  const [isDownloadingDesktopZip, setIsDownloadingDesktopZip] = useState(false);
  const [desktopZipComplete, setDesktopZipComplete] = useState(false);
  const [autoReconnectNote, setAutoReconnectNote] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<'visualizer' | 'chat' | 'queue'>(
    'visualizer',
  );
  const userName = profileSettings.userName;
  const [isPcSynced, setIsPcSynced] = useState(false);

  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pcState, setPcState] = useState<PcPlaybackState>(INITIAL_PC_STATE);
  const [, setPipelineStage] = useState<PipelineStage>('idle');
  const [isThinking, setIsThinking] = useState(false);
  const [activeToolLabel, setActiveToolLabel] = useState<string | null>(null);
  const [lastTtfbMs, setLastTtfbMs] = useState<number | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [localAiStatus, setLocalAiStatus] = useState<{
    configured: boolean;
    masked: string;
    source: string;
    model?: string;
  } | null>(null);
  const [isSavingLocalAiKey, setIsSavingLocalAiKey] = useState(false);
  const [isTestingLocalAiKey, setIsTestingLocalAiKey] = useState(false);
  const [localAiNotice, setLocalAiNotice] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadComplete, setDownloadComplete] = useState(false);
  const [isSyncingAgent, setIsSyncingAgent] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [syncNotice, setSyncNotice] = useState<SyncNotice | null>(null);
  const [githubUpdateStatus, setGithubUpdateStatus] = useState<GithubUpdateStatus | null>(null);
  const [isCheckingGithubUpdate, setIsCheckingGithubUpdate] = useState(false);
  const [isApplyingGithubUpdate, setIsApplyingGithubUpdate] = useState(false);
  const [githubPushAuthStatus, setGithubPushAuthStatus] =
    useState<GithubPushAuthStatus | null>(null);
  const [githubPushStage, setGithubPushStage] = useState<GithubPushStage>('idle');
  const [githubPushStageMessage, setGithubPushStageMessage] = useState('');
  const [githubPushResult, setGithubPushResult] = useState<GithubPushResult | null>(null);
  const [isPushingToGithub, setIsPushingToGithub] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const pcAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicAudioEngineRef = useRef<MusicAudioEngine | null>(null);
  if (!musicAudioEngineRef.current) {
    musicAudioEngineRef.current = new MusicAudioEngine();
  }
  const aiSpeechEngineRef = useRef<AiSpeechAudioEngine | null>(null);
  if (!aiSpeechEngineRef.current) {
    aiSpeechEngineRef.current = new AiSpeechAudioEngine();
  }
  const activeAudioReqIdRef = useRef<string | null>(null);
  const confirmedAudioReqIdRef = useRef<string | null>(null);
  const pendingSeekSecRef = useRef<number>(0);
  const audioLastSyncAtRef = useRef<number>(0);
  const connectedAgentOriginRef = useRef<string>('');
  const lastNotifiedUpdateVersionRef = useRef<string | null>(null);
  const webUiSyncAttemptedRef = useRef<boolean>(false);
  const deadTunnelsRef = useRef<Set<string>>(new Set());
  const tunnelFailureCountsRef = useRef<Map<string, number>>(new Map());
  const deadTunnelToastShownRef = useRef<Set<string>>(new Set());
  const connectAttemptNonceRef = useRef<number>(0);
  const lastReconnectToastAtRef = useRef<number>(0);
  const localBackendReadyRef = useRef<boolean>(!isLocalPcAudioHost);
  const [localBackendReady, setLocalBackendReady] = useState<boolean>(!isLocalPcAudioHost);
  const [agentStartupStatus, setAgentStartupStatus] = useState<AgentStartupStatus | null>(null);
  const [isRestartingLocalAgent, setIsRestartingLocalAgent] = useState(false);
  const [showAgentLogTail, setShowAgentLogTail] = useState(false);
  const [healthGateError, setHealthGateError] = useState<string | null>(null);
  const [healthGateRetryNonce, setHealthGateRetryNonce] = useState(0);
  const healthGateFailuresRef = useRef<number>(0);
  const healthGateInFlightRef = useRef<boolean>(false);
  const healthGateRetryTimerRef = useRef<number | null>(null);
  const healthGateBackoffRef = useRef<number>(500);
  const [tunnelOfflineUrl, setTunnelOfflineUrl] = useState<string | null>(null);
  const [tunnelUrlDraft, setTunnelUrlDraft] = useState<string>('');
  const hasHydratedFromBackendRef = useRef<boolean>(false);
  const agentHealthCacheRef = useRef<
    Map<string, { at: number; ok: boolean; status: number; supportsChat: boolean; error?: string }>
  >(new Map());
  const [isAudioAutoplayBlocked, setIsAudioAutoplayBlocked] = useState(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const hasConnectedOnceRef = useRef(false);
  const awaitingSyncReconnectRef = useRef(false);
  const manualDisconnectRef = useRef(false);
  const autoReconnectAttemptRef = useRef(0);
  const autoReconnectTimerRef = useRef<number | null>(null);
  const sessionSyncTimerRef = useRef<number | null>(null);
  const bootGreetedSessionRef = useRef<string | null>(null);
  const welcomeToastShownRef = useRef(false);
  const volumeTimerRef = useRef<number | null>(null);
  const pcSyncTimerRef = useRef<number | null>(null);

  // Concurrency, auto-training, repeat & idempotency guards
  const activeRequestIdRef = useRef<string | null>(null);
  const supersededRequestIdsRef = useRef<Set<string>>(new Set());
  const lastDispatchRef = useRef<{ key: string; at: number } | null>(null);
  const recordedPlayKeysRef = useRef<Set<string>>(new Set());
  const lastDispatchMetaRef = useRef<LastDispatchMeta | null>(null);
  const manualStopGuardRef = useRef<boolean>(false);
  const lastActiveTrackRef = useRef<{ query: string; videoId?: string | null } | null>(null);
  const prevStateRef = useRef<string>('Idle');
  const [musicLevel, setMusicLevel] = useState(0);
  const [composerDraft, setComposerDraft] = useState('');
  const [isCorrectingVoice, setIsCorrectingVoice] = useState(false);
  const [voiceBanner, setVoiceBanner] = useState<VoiceCorrectionBanner | null>(null);
  const pendingVoiceOriginRef = useRef<{
    rawText: string;
    correctedText: string;
    confidence: number;
  } | null>(null);
  const voiceUndoRef = useRef<(() => void) | null>(null);
  const voiceBannerTimerRef = useRef<number | null>(null);
  const onVoiceTranscriptRef = useRef<
    ((rawText: string, meta: { autoSend: boolean }) => void) | null
  >(null);

  const [discordAlertsEnabled, setDiscordAlertsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(DISCORD_ALERTS_ENABLED_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const discordAlertsEnabledRef = useRef<boolean>(discordAlertsEnabled);
  discordAlertsEnabledRef.current = discordAlertsEnabled;

  const [discordAlertsMuted, setDiscordAlertsMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISCORD_ALERTS_MUTED_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const discordAlertsMutedRef = useRef<boolean>(discordAlertsMuted);
  discordAlertsMutedRef.current = discordAlertsMuted;
  const [announceSkipped, setAnnounceSkipped] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ANNOUNCE_SKIPPED_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const announceSkippedRef = useRef<boolean>(announceSkipped);
  announceSkippedRef.current = announceSkipped;
  const skippedBatchRef = useRef<SkippedTrackEntry[]>([]);
  const skippedAnnounceTimerRef = useRef<number | null>(null);
  const [discordStatusOverride, setDiscordStatusOverride] =
    useState<DiscordListenerStatus | null>(null);
  const [latestDiscordDm, setLatestDiscordDm] = useState<DiscordDmEvent | null>(
    null,
  );
  const [discordHistory, setDiscordHistory] = useState<DiscordDmEvent[]>([]);
  const discordHistoryRef = useRef<DiscordDmEvent[]>([]);
  discordHistoryRef.current = discordHistory;
  const [isSavingDiscord, setIsSavingDiscord] = useState(false);
  const [isTestingDiscord, setIsTestingDiscord] = useState(false);
  const [discordDiagnostics, setDiscordDiagnostics] =
    useState<DiscordDiagnosticsResult | null>(null);
  const [isRunningDiscordDiagnostics, setIsRunningDiscordDiagnostics] =
    useState(false);
  const [discordInspection, setDiscordInspection] =
    useState<DiscordOnlineUserInspection | null>(null);
  const [isInspectingOnlineUser, setIsInspectingOnlineUser] = useState(false);
  const [pendingRestartReason, setPendingRestartReason] = useState<string | null>(null);
  const [agentToast, setAgentToast] = useState<AgentStatusToastData | null>(null);
  const [isInstallingDeps, setIsInstallingDeps] = useState(false);
  const showAgentToast = useCallback(
    (
      kind: 'info' | 'success' | 'error',
      message: string,
      action?: { actionLabel: string; onAction: () => void },
    ) => {
      setAgentToast({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind,
        message,
        actionLabel: action?.actionLabel,
        onAction: action?.onAction,
      });
    },
    [],
  );
  const [authVaultOverride, setAuthVaultOverride] = useState<AuthVaultStatus | null>(null);
  const stagedAuthPayloadRef = useRef<ParsedAuthUploadPayload | null>(null);
  const [hasStagedAuthUpload, setHasStagedAuthUpload] = useState(false);
  const [stagedAuthSummary, setStagedAuthSummary] = useState<string | null>(null);
  const [autoRestartAfterUpload, setAutoRestartAfterUpload] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_RESTART_AFTER_UPLOAD_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const autoRestartAfterUploadRef = useRef<boolean>(autoRestartAfterUpload);
  autoRestartAfterUploadRef.current = autoRestartAfterUpload;
  const [isUploadingAuth, setIsUploadingAuth] = useState(false);
  const [authUploadNotice, setAuthUploadNotice] = useState<SyncNotice | null>(null);
  const [isDownloadingExtension, setIsDownloadingExtension] = useState(false);
  const [extensionDownloadComplete, setExtensionDownloadComplete] = useState(false);
  const seenDiscordDmIdsRef = useRef<Set<string>>(new Set());
  const handleIncomingDiscordDmRef = useRef<(dm: DiscordDmEvent) => void>(() => {});

  const handleDuckVolume = useCallback((level: number) => {
    setPcState((prev) => ({ ...prev, volume: level }));
    const sock = socketRef.current;
    if (sock && sock.connected) {
      sock.emit('execute_command', { type: 'VOLUME', value: level });
    }
  }, []);

  const ariaSpeech = useAriaSpeech({
    isPcConnected: status === 'connected',
    isMusicPlaying: pcState.state === 'Playing',
    musicVolume: pcState.volume,
    onDuckVolume: handleDuckVolume,
    agentBaseUrl: isLocalPcAudioHost ? 'http://127.0.0.1:3001' : '',
    initialVoiceId: profileSettings.selectedVoiceId || '',
    initialVoiceMode: profileSettings.selectedVoiceMode || 'en_si_best',
    initialRate: typeof profileSettings.ttsRate === 'number' ? profileSettings.ttsRate : null,
    initialPitch: typeof profileSettings.ttsPitch === 'number' ? profileSettings.ttsPitch : null,
    onVoiceSettingsChange: (patch: Partial<AppProfileSettings>) => {
      updateProfileSettingsRef.current(patch);
    },
  });
  const ariaSpeechSpeakRef = useRef(ariaSpeech.speak);
  ariaSpeechSpeakRef.current = ariaSpeech.speak;
  const ariaSpeechMutedRef = useRef(ariaSpeech.isMuted);
  ariaSpeechMutedRef.current = ariaSpeech.isMuted;

  handleIncomingDiscordDmRef.current = (dm: DiscordDmEvent) => {
    if (!dm || typeof dm !== 'object') return;
    if (!discordAlertsEnabledRef.current) return;

    const receivedPerfAt = performance.now();
    const receivedWallAt = Date.now();
    const dmId = String(
      dm.id || `dm_${receivedWallAt}_${Math.random().toString(36).slice(2, 6)}`,
    );

    // Deduplicate strictly by message id
    if (seenDiscordDmIdsRef.current.has(dmId)) return;
    seenDiscordDmIdsRef.current.add(dmId);
    if (seenDiscordDmIdsRef.current.size > 150) {
      const first = seenDiscordDmIdsRef.current.values().next().value;
      if (first) seenDiscordDmIdsRef.current.delete(first);
    }

    // Drop stale backlog DMs older than 30s on reconnect so voice never stalls
    const parsedTs =
      typeof dm.timestamp === 'string' && dm.timestamp
        ? Date.parse(dm.timestamp)
        : NaN;
    if (Number.isFinite(parsedTs) && receivedWallAt - parsedTs > DISCORD_DM_MAX_AGE_MS) {
      console.info(
        `[DM Voice Delay] Skipped stale DM id=${dmId} ageMs=${Math.round(receivedWallAt - parsedTs)}`,
      );
      return;
    }

    const sender = String(dm.sender || 'Discord User').trim() || 'Discord User';
    const message = String(dm.message || '').trim() || 'sent an attachment';
    const normalized: DiscordDmEvent = {
      id: dmId,
      authorId: dm.authorId,
      sender,
      message,
      spokenPhrase: dm.spokenPhrase,
      mediaType: dm.mediaType ?? 'text',
      mediaLabel: dm.mediaLabel ?? null,
      channelId: dm.channelId ?? null,
      guildId: dm.guildId ?? null,
      guildName: dm.guildName ?? null,
      channelName: dm.channelName ?? null,
      isServerMention: Boolean(dm.isServerMention),
      isReplyToMe: Boolean(dm.isReplyToMe),
      messageUrl: dm.messageUrl ?? null,
      spamGrouped: Boolean(dm.spamGrouped),
      spamAlert: Boolean(dm.spamAlert),
      spamCount: typeof dm.spamCount === 'number' ? dm.spamCount : 1,
      suppressTts: Boolean(dm.suppressTts),
      timestamp: String(dm.timestamp || new Date(receivedWallAt).toISOString()),
      receivedAt:
        typeof dm.receivedAt === 'number' && Number.isFinite(dm.receivedAt)
          ? dm.receivedAt
          : receivedWallAt,
    };

    // Update compact Discord history list (updating spam count in place)
    setDiscordHistory((prev) => {
      if (
        normalized.spamGrouped &&
        !normalized.spamAlert &&
        normalized.authorId &&
        normalized.channelId
      ) {
        const idx = prev.findIndex(
          (item) =>
            item.authorId === normalized.authorId &&
            item.channelId === normalized.channelId &&
            item.spamGrouped,
        );
        if (idx !== -1) {
          const copy = prev.slice();
          copy[idx] = {
            ...copy[idx],
            id: normalized.id,
            message: normalized.message,
            spamCount: normalized.spamCount,
            messageUrl: normalized.messageUrl || copy[idx].messageUrl,
            timestamp: normalized.timestamp,
            receivedAt: normalized.receivedAt,
          };
          return copy;
        }
      }
      return [normalized, ...prev].slice(0, 50);
    });

    // Always display Discord Toast card immediately (even if muted)
    setLatestDiscordDm(normalized);

    const alertStyle = profileSettingsRef.current.discordAlertStyle;
    if (
      alertStyle !== 'silent_toast' &&
      !normalized.suppressTts &&
      !discordAlertsMutedRef.current &&
      !ariaSpeechMutedRef.current
    ) {
      const shortMessage = formatShortDmMessage(normalized.message);
      const spokenLine =
        alertStyle === 'sender_preview'
          ? `Discord message from ${normalized.sender}.`
          : normalized.spokenPhrase && normalized.spokenPhrase.trim()
            ? normalized.spokenPhrase.trim()
            : `Discord message from ${normalized.sender}: ${shortMessage}`;
      const dmCreatedAtMs = Number.isFinite(parsedTs) ? parsedTs : receivedWallAt;

      ariaSpeechSpeakRef.current?.(spokenLine, {
        interrupt: true,
        dedupeKey: `discord_${dmId}`,
        maxAgeMs: DISCORD_DM_MAX_AGE_MS,
        createdAtMs: dmCreatedAtMs,
        onSpeechStart: (meta: {
          engine: string;
          fallback: boolean;
          reason?: string;
          startedAtMs: number;
        }) => {
          const delayMs = Math.max(0, Math.round(meta.startedAtMs - receivedPerfAt));
          const totalFromPcMs =
            typeof normalized.receivedAt === 'number'
              ? Math.max(0, Math.round(Date.now() - normalized.receivedAt))
              : undefined;
          const summary = `DM Voice Delay: ${delayMs}ms${
            typeof totalFromPcMs === 'number' ? ` · pc→tts=${totalFromPcMs}ms` : ''
          } · engine=${meta.engine}${meta.fallback ? ' (fallback)' : ''}${
            meta.reason ? ` [${meta.reason}]` : ''
          } · sender="${normalized.sender}"`;
          console.info(`[DM Voice Delay] ${summary}`);

          setPcState((prev) => ({
            ...prev,
            logs: [
              ...prev.logs.slice(-99),
              {
                id: `dm_delay_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                timestamp: new Date().toISOString(),
                message: summary,
              },
            ],
          }));

          const sock = socketRef.current;
          if (sock && sock.connected) {
            sock.emit('execute_command', {
              type: 'LOG_DM_VOICE_DELAY',
              delayMs,
              totalFromPcMs,
              engine: meta.engine,
              fallback: meta.fallback,
              reason: meta.reason,
              sender: normalized.sender,
            });
          }
        },
      });
    }
  };

  const voiceInput = useAriaVoiceInput({
    isPcConnected: status === 'connected',
    isMusicPlaying: pcState.state === 'Playing',
    musicVolume: pcState.volume,
    isAiSpeaking: ariaSpeech.isSpeaking,
    isMuted: ariaSpeech.isMuted,
    wakeChimeEnabled: profileSettings.wakeChimeEnabled,
    initialSelectedMicId: profileSettings.selectedMicId || '',
    initialMicPermissionGranted: Boolean(profileSettings.micPermissionGranted),
    onMicSettingsChange: (patch: { selectedMicId?: string; micPermissionGranted?: boolean }) => {
      updateProfileSettingsRef.current(patch);
    },
    onDuckVolume: handleDuckVolume,
    onTranscriptComplete: (rawText, meta) => {
      onVoiceTranscriptRef.current?.(rawText, meta);
    },
  });

  // Real music-only telemetry level (0..1) from Web Audio AnalyserNode or PC tap
  useEffect(() => {
    const active =
      status === 'connected' && pcState.state === 'Playing' && pcState.volume > 0;
    if (!active) {
      setMusicLevel(0);
      return undefined;
    }

    const timer = window.setInterval(() => {
      const engine = musicAudioEngineRef.current;
      if (!engine) return;
      const sample = engine.sampleFrame({
        audioEl: isLocalPcAudioHost ? pcAudioRef.current : null,
        isMusicPlaying: true,
        isMuted: pcState.volume === 0,
        sensitivity: profileSettingsRef.current.reactivitySensitivity || 1.0,
        dtMs: 120,
      });
      setMusicLevel(sample.energy);
    }, 120);
    return () => window.clearInterval(timer);
  }, [status, pcState.state, pcState.volume, isLocalPcAudioHost]);

  const isAiVoiceActive = ariaSpeech.isSpeaking && !ariaSpeech.isMuted;
  const isMusicEnginePlaying =
    status === 'connected' && pcState.state === 'Playing';
  const audioMode: AudioEngineState['mode'] =
    isAiVoiceActive && isMusicEnginePlaying
      ? 'ai_and_music'
      : isAiVoiceActive
        ? 'ai_speaking'
        : isMusicEnginePlaying
          ? 'music_playing'
          : 'idle';

  const audioEngineState: AudioEngineState = useMemo(
    () => ({
      mode: audioMode,
      aiLevel: isAiVoiceActive ? ariaSpeech.aiLevel : 0,
      musicLevel:
        isMusicEnginePlaying && pcState.volume > 0 ? musicLevel : 0,
      isMuted: ariaSpeech.isMuted,
    }),
    [
      audioMode,
      isAiVoiceActive,
      ariaSpeech.aiLevel,
      ariaSpeech.isMuted,
      isMusicEnginePlaying,
      pcState.volume,
      musicLevel,
    ],
  );

  const activeChat = useMemo(
    () =>
      chatSessions.find((c) => c.id === activeChatId) ?? chatSessions[0],
    [chatSessions, activeChatId],
  );
  const messages = activeChat?.messages ?? [];

  const setActiveMessages = useCallback(
    (updater: (prev: AssistantMessage[]) => AssistantMessage[]) => {
      setChatSessions((prevSessions) =>
        prevSessions.map((session) => {
          if (session.id !== activeChatId) return session;
          const nextMsgs = updater(session.messages);
          const firstUser = nextMsgs.find((m) => m.role === 'user');
          const nextTitle = firstUser
            ? firstUser.text.slice(0, 28) + (firstUser.text.length > 28 ? '...' : '')
            : session.title;
          return {
            ...session,
            title: nextTitle,
            updatedAt: new Date().toISOString(),
            messages: nextMsgs,
          };
        }),
      );
    },
    [activeChatId],
  );

  // Persist chat sessions locally
  useEffect(() => {
    try {
      localStorage.setItem(
        CHATS_STORAGE_KEY,
        JSON.stringify(chatSessions.slice(0, 15)),
      );
      localStorage.setItem(ACTIVE_CHAT_STORAGE_KEY, activeChatId);
    } catch {
      // Ignore storage quota errors
    }
  }, [chatSessions, activeChatId]);

  // Hydrate Mini DB from IndexedDB + sync across tabs
  useEffect(() => {
    let cancelled = false;
    void loadMiniDbAsync().then((hydrated) => {
      if (!cancelled) {
        miniDbRef.current = hydrated;
        setMiniDb(hydrated);
      }
    });

    const onStorage = (e: StorageEvent) => {
      if (e.key === MINI_DB_STORAGE_KEY && e.newValue) {
        const external = loadMiniDbSync();
        const merged = mergeMiniDb(miniDbRef.current, external);
        miniDbRef.current = merged;
        setMiniDb(merged);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const schedulePcMiniDbPush = useCallback((data: MiniDbData) => {
    if (pcSyncTimerRef.current !== null) {
      window.clearTimeout(pcSyncTimerRef.current);
    }
    pcSyncTimerRef.current = window.setTimeout(() => {
      const sock = socketRef.current;
      if (!sock || !sock.connected) return;
      sock.emit('execute_command', { type: 'SYNC_MINI_DB', miniDb: data });
    }, 350);
  }, []);

  const updateMiniDb = useCallback(
    (updater: (prev: MiniDbData) => MiniDbData): MiniDbData => {
      const next = updater(miniDbRef.current);
      miniDbRef.current = next;
      setMiniDb(next);
      void saveMiniDb(next);
      schedulePcMiniDbPush(next);
      return next;
    },
    [schedulePcMiniDbPush],
  );

  const openSettingsAt = useCallback((section: SettingsSectionId = 'profile') => {
    setActiveSettingsSection(section);
    setActiveView('settings');
  }, []);

  const resolveWebBridgeBase = useCallback(() => {
    // Desktop standalone mode is strictly decoupled from remote Web UI URLs.
    if (isLocalPcAudioHost) return '';
    const candidates = [
      profileSettingsRef.current.webAppUrl,
      pcState.webAppUrl,
      DEFAULT_WEB_APP_BRIDGE_URL,
    ];
    for (const raw of candidates) {
      const cleaned = String(raw || '').trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(cleaned)) continue;
      if (isAuthWalledDevOrigin(cleaned)) continue;
      return cleaned;
    }
    return '';
  }, [isLocalPcAudioHost, pcState.webAppUrl]);

  const resolveAiCandidateBases = useCallback(() => {
    const seen = new Set<string>();
    const bases: string[] = [];
    const pushBase = (raw?: string | null) => {
      const cleaned = String(raw || '').trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(cleaned)) return;
      if (isAuthWalledDevOrigin(cleaned)) return;
      if (deadTunnelsRef.current.has(cleaned)) return;
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        bases.push(cleaned);
      }
    };

    // Standalone Desktop Mode: strictly local pc-agent origin(s), zero remote Web or tunnel fallbacks.
    if (isLocalPcAudioHost) {
      if (typeof window !== 'undefined' && /^https?:\/\/(127\.0\.0\.1|localhost):3001$/i.test(window.location.origin)) {
        pushBase(window.location.origin);
      }
      pushBase(`http://127.0.0.1:${profileSettingsRef.current.agentPort || 3001}`);
      return bases;
    }
    if (status === 'connected') {
      pushBase(connectedAgentOriginRef.current);
      try {
        if (tunnelUrl.trim()) {
          pushBase(normalizeTunnelUrl(tunnelUrl));
        }
      } catch {
        // Ignore non-normalized tunnelUrl here
      }
    }
    pushBase(resolveWebBridgeBase());
    return bases;
  }, [isLocalPcAudioHost, resolveWebBridgeBase, status, tunnelUrl]);

  const resolveAiEndpointCandidates = useCallback(
    (route: string) => {
      const urls: string[] = [];
      const isPort3001Origin =
        typeof window !== 'undefined' &&
        /^https?:\/\/(127\.0\.0\.1|localhost):3001$/i.test(window.location.origin);
      // Same-origin (API_BASE = '') on localhost:3001 or hosted Web UI
      if (!isLocalPcAudioHost || isPort3001Origin) {
        urls.push(route);
        if (isPort3001Origin && route === '/api/ai/stream') {
          urls.push('/api/chat');
        }
        return urls;
      }
      const bases = resolveAiCandidateBases();
      for (const b of bases) {
        urls.push(`${b}${route}`);
        if (route === '/api/ai/stream' && /127\.0\.0\.1:3001|localhost:3001/.test(b)) {
          urls.push(`${b}/api/chat`);
        }
      }
      if (urls.length === 0) {
        urls.push(route);
      }
      return urls.filter((u, idx, arr) => arr.indexOf(u) === idx);
    },
    [isLocalPcAudioHost, resolveAiCandidateBases],
  );

  const resolveServerApiUrl = useCallback(
    (route: string) => {
      // Standard hosted web browser always uses same-origin relative routes
      if (!isLocalPcAudioHost) return route;

      // Running directly on local pc-agent (http://localhost:3001 or http://127.0.0.1:3001):
      // ALWAYS stay same-origin so we NEVER trigger cross-origin CORS redirects to ais-dev-*.run.app!
      if (
        typeof window !== 'undefined' &&
        /^https?:\/\/(127\.0\.0\.1|localhost):3001$/i.test(window.location.origin)
      ) {
        return route;
      }

      // Electron file:// or ephemeral static port: route directly to local pc-agent on 127.0.0.1:<agentPort>
      const connected = connectedAgentOriginRef.current.replace(/\/+$/, '');
      if (
        status === 'connected' &&
        connected &&
        !deadTunnelsRef.current.has(connected) &&
        !isAuthWalledDevOrigin(connected)
      ) {
        return `${connected}${route}`;
      }
      return `http://127.0.0.1:${profileSettingsRef.current.agentPort || 3001}${route}`;
    },
    [isLocalPcAudioHost, status],
  );

  const updateProfileSettings = useCallback(
    (patch: Partial<AppProfileSettings>) => {
      const next: AppProfileSettings = {
        ...profileSettingsRef.current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      profileSettingsRef.current = next;
      setProfileSettings(next);
      try {
        localStorage.setItem(PROFILE_SETTINGS_STORAGE_KEY, JSON.stringify(next));
        localStorage.setItem(USER_NAME_STORAGE_KEY, next.userName);
      } catch {
        // Ignore storage errors
      }
      if (typeof patch.minimizeToTray === 'boolean') {
        void window.ariaDesktop?.setMinimizeToTray?.(patch.minimizeToTray);
      }
      if (!isLocalPcAudioHost || localBackendReadyRef.current) {
        void fetch(resolveServerApiUrl('/api/settings'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        }).catch(() => {});
      }
      const sock = socketRef.current;
      if (sock && sock.connected) {
        sock.emit('execute_command', { type: 'SYNC_SETTINGS', settings: next });
      }
    },
    [isLocalPcAudioHost, resolveServerApiUrl],
  );
  updateProfileSettingsRef.current = updateProfileSettings;

  const refreshStorageAndTrainDb = useCallback(async () => {
    setIsLoadingTrainDb(true);
    try {
      const sock = socketRef.current;
      if (sock && sock.connected) {
        const [storageRes, trainRes] = await Promise.all([
          new Promise<Record<string, unknown>>((resolve) => {
            sock.emit('execute_command', { type: 'GET_STORAGE_HEALTH' }, (ack: Record<string, unknown>) =>
              resolve(ack || {}),
            );
          }),
          new Promise<Record<string, unknown>>((resolve) => {
            sock.emit('execute_command', { type: 'GET_TRAIN_DB' }, (ack: Record<string, unknown>) =>
              resolve(ack || {}),
            );
          }),
        ]);
        if (storageRes.ok && storageRes.storage) {
          setStorageHealth(storageRes.storage as StorageHealthInfo);
        }
        if (trainRes.ok && Array.isArray(trainRes.records)) {
          setTrainRecords(trainRes.records as TrainDbRecord[]);
          return;
        }
      }

      if (isLocalPcAudioHost && !localBackendReadyRef.current) {
        return;
      }

      const [healthResp, trainResp] = await Promise.all([
        fetch(resolveServerApiUrl('/api/storage/status')).then((r) => r.json()).catch(() => null),
        fetch(resolveServerApiUrl('/api/train-db')).then((r) => r.json()).catch(() => null),
      ]);
      if (healthResp?.ok) {
        setStorageHealth(healthResp as StorageHealthInfo);
      }
      if (trainResp?.ok && Array.isArray(trainResp.records)) {
        setTrainRecords(trainResp.records as TrainDbRecord[]);
      }
    } finally {
      setIsLoadingTrainDb(false);
    }
  }, [isLocalPcAudioHost, resolveServerApiUrl]);

  const recordTrainSignal = useCallback(
    (opts: {
      kind: TrainRecordKind;
      inputKey: string;
      targetValue: string;
      metadata?: Record<string, unknown>;
      confidence?: number;
      verified?: boolean;
    }) => {
      if (!profileSettingsRef.current.autoTrainEnabled) return;
      const cleanIn = String(opts.inputKey || '').trim();
      const cleanVal = String(opts.targetValue || '').trim();
      if (!cleanIn || !cleanVal) return;

      if (!isLocalPcAudioHost || localBackendReadyRef.current) {
        void fetch(resolveServerApiUrl('/api/train-db/record'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...opts, inputKey: cleanIn, targetValue: cleanVal }),
        })
          .then((r) => r.json())
          .then((data: { ok?: boolean; record?: TrainDbRecord }) => {
            if (data?.ok && data.record) {
              setTrainRecords((prev) => {
                const filtered = prev.filter((item) => item.id !== data.record!.id);
                return [data.record!, ...filtered].slice(0, 200);
              });
            }
          })
          .catch(() => {});
      }

      const sock = socketRef.current;
      if (sock && sock.connected) {
        sock.emit('execute_command', {
          type: 'RECORD_TRAIN_SIGNAL',
          ...opts,
          inputKey: cleanIn,
          targetValue: cleanVal,
        });
      }
    },
    [isLocalPcAudioHost, resolveServerApiUrl],
  );

  const handleDeleteTrainRecord = useCallback(async (id: string) => {
    setTrainRecords((prev) => prev.filter((r) => r.id !== id));
    if (!isLocalPcAudioHost || localBackendReadyRef.current) {
      void fetch(resolveServerApiUrl(`/api/train-db/${encodeURIComponent(id)}`), { method: 'DELETE' }).catch(() => {});
    }
    const sock = socketRef.current;
    if (sock && sock.connected) {
      sock.emit('execute_command', { type: 'DELETE_TRAIN_RECORD', id });
    }
  }, [isLocalPcAudioHost, resolveServerApiUrl]);

  const handleResetTrainDb = useCallback(async () => {
    setTrainRecords([]);
    if (!isLocalPcAudioHost || localBackendReadyRef.current) {
      void fetch(resolveServerApiUrl('/api/train-db/reset'), { method: 'POST' }).catch(() => {});
    }
    const sock = socketRef.current;
    if (sock && sock.connected) {
      sock.emit('execute_command', { type: 'RESET_TRAIN_DB' });
    }
    showAgentToast('info', 'Cleared learned train_db records.');
  }, [isLocalPcAudioHost, resolveServerApiUrl, showAgentToast]);

  const handleDeleteDb = useCallback(
    async ({ backup = true }: { backup?: boolean } = {}) => {
      if (isDeletingDb) return;
      setIsDeletingDb(true);
      setDeleteDbNotice(null);

      try {
        const primaryUrl = resolveServerApiUrl('/api/db/reset');
        const requestInit: RequestInit = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirm: true, backup }),
        };

        const resp = await fetch(primaryUrl, requestInit);
        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          backupPath?: string | null;
          cleared?: string[];
          storage?: StorageHealthInfo | null;
          cacheStats?: PcPlaybackState['cacheStats'];
          discord?: DiscordListenerStatus;
        } | null;

        if (!resp.ok || !data?.ok) {
          throw new Error(data?.error || `Delete DB failed (HTTP ${resp.status}).`);
        }

        let agentData = data;
        // If Web UI is running on localhost:3000 while connected to local pc-agent (e.g., 127.0.0.1:3001),
        // also trigger pc-agent's local DB/alias/cache reset directly.
        if (
          !isLocalPcAudioHost &&
          typeof window !== 'undefined' &&
          /^(127\.0\.0\.1|localhost)$/i.test(window.location.hostname)
        ) {
          const connectedOrigin = connectedAgentOriginRef.current.replace(/\/+$/, '');
          const candidateOrigin = connectedOrigin || `http://127.0.0.1:${profileSettingsRef.current.agentPort || 3001}`;
          try {
            const parsedOrigin = new URL(candidateOrigin);
            if (
              (parsedOrigin.hostname === '127.0.0.1' || parsedOrigin.hostname === 'localhost') &&
              candidateOrigin !== window.location.origin
            ) {
              const agentResp = await fetch(`${candidateOrigin}/api/db/reset`, requestInit);
              const parsedAgent = (await agentResp.json().catch(() => null)) as typeof data;
              if (!agentResp.ok || !parsedAgent?.ok) {
                throw new Error(parsedAgent?.error || `Local pc-agent DB reset failed (HTTP ${agentResp.status}).`);
              }
              agentData = parsedAgent;
            }
          } catch (agentErr) {
            if (status === 'connected') {
              throw agentErr;
            }
          }
        }

        if (pcSyncTimerRef.current !== null) {
          window.clearTimeout(pcSyncTimerRef.current);
          pcSyncTimerRef.current = null;
        }

        const emptyMini = createEmptyMiniDb();
        miniDbRef.current = emptyMini;
        setMiniDb(emptyMini);

        // Preserve user/profile identity, app/theme settings, and mic preference; wipe all conversation & memory keys
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            const keysToClear = [
              CHATS_STORAGE_KEY,
              ACTIVE_CHAT_STORAGE_KEY,
              MINI_DB_STORAGE_KEY,
              'aria_mini_db_v1',
              'aria_voice_aliases_v1',
              'aria_train_db_v1',
              'aria_discord_history_v1',
            ];
            for (const k of keysToClear) {
              window.localStorage.removeItem(k);
            }
          }
          if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
            const dbs = await indexedDB.databases().catch(() => []);
            for (const info of dbs) {
              if (info?.name && /aria|mini.?db|tunnelbridge/i.test(info.name)) {
                await new Promise<void>((resolve) => {
                  const delReq = indexedDB.deleteDatabase(info.name!);
                  delReq.onsuccess = () => resolve();
                  delReq.onerror = () => resolve();
                  delReq.onblocked = () => resolve();
                });
              }
            }
          }
        } catch {
          // Best-effort browser storage cleanup
        }

        // Reset to a single brand-new empty chat session so old chats never reappear
        ariaSpeech.cancelSpeech();
        const freshSession = createChatSession('New Chat');
        setChatSessions([freshSession]);
        setActiveChatId(freshSession.id);
        setComposerDraft('');
        setVoiceBanner(null);
        setErrorMessage(null);
        setLastTtfbMs(null);
        lastDispatchMetaRef.current = null;
        lastActiveTrackRef.current = null;
        void saveMiniDb(emptyMini);

        setTrainRecords([]);
        setDiscordHistory([]);

        if (agentData?.storage) {
          setStorageHealth(agentData.storage);
        }
        if (agentData?.discord) {
          setDiscordStatusOverride(agentData.discord);
        }
        setPcState((prev) => ({
          ...prev,
          queue: [],
          backgroundDownloadQueue: [],
          skippedTracks: [],
          activeRequestId: null,
          audioUrl: null,
          title: null,
          query: null,
          state: 'Idle',
          stage: 'idle',
          position: 0,
          duration: 0,
          ...(agentData?.cacheStats ? { cacheStats: agentData.cacheStats } : {}),
          ...(agentData?.discord ? { discord: agentData.discord } : {}),
        }));

        await refreshStorageAndTrainDb();

        const sock = socketRef.current;
        if (sock && sock.connected) {
          await Promise.all([
            new Promise((resolve) => {
              sock.emit('execute_command', { type: 'GET_STATUS' }, () => resolve(null));
            }),
            new Promise((resolve) => {
              sock.emit('execute_command', { type: 'GET_DISCORD_STATUS' }, (ack: { discord?: DiscordListenerStatus } | null) => {
                if (ack?.discord) {
                  setDiscordStatusOverride(ack.discord);
                }
                resolve(null);
              });
            }),
          ]);
        }

        const successText = agentData?.backupPath
          ? 'All chats, memories, and cached playlists have been wiped fresh. Your profile name and settings are safe.'
          : 'Fresh reset complete — starting with a clean New Chat while keeping your profile name and settings.';
        setDeleteDbNotice({
          type: 'success',
          text: successText,
        });
        showAgentToast('success', 'Fresh reset complete');
      } catch {
        setDeleteDbNotice({
          type: 'error',
          text: "I couldn't finish resetting the local database right now. Make sure the local PC agent is running and try again.",
        });
        showAgentToast('error', "Couldn't finish database reset right now");
      } finally {
        setIsDeletingDb(false);
      }
    },
    [
      ariaSpeech,
      isDeletingDb,
      isLocalPcAudioHost,
      refreshStorageAndTrainDb,
      resolveServerApiUrl,
      showAgentToast,
      status,
    ],
  );

  const handleExportTrainDb = useCallback(async () => {
    const sock = socketRef.current;
    let payload: unknown = null;
    if (sock && sock.connected) {
      const res = await new Promise<Record<string, unknown>>((resolve) => {
        sock.emit('execute_command', { type: 'GET_TRAIN_DB' }, (ack: Record<string, unknown>) =>
          resolve(ack || {}),
        );
      });
      if (res.ok && Array.isArray(res.records)) {
        payload = {
          exportedAt: new Date().toISOString(),
          source: 'pc-agent',
          recordCount: res.records.length,
          records: res.records,
        };
      }
    }
    if (!payload) {
      payload = await fetch(resolveServerApiUrl('/api/train-db/export'))
        .then((r) => r.json())
        .catch(() => ({
          exportedAt: new Date().toISOString(),
          recordCount: trainRecords.length,
          records: trainRecords,
        }));
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aria-train-db-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showAgentToast('success', 'Exported Train DB JSON.');
  }, [resolveServerApiUrl, trainRecords, showAgentToast]);

  const triggerBootGreeting = useCallback(
    (source: 'auto' | 'test', bootSessionId?: string) => {
      const cur = profileSettingsRef.current;
      const phrase = pickNonRepeatingBootGreeting(cur.userName, cur.lastBootGreetingLine);
      if (bootSessionId) {
        bootGreetedSessionRef.current = bootSessionId;
      }
      updateProfileSettings({
        lastBootGreetingLine: phrase,
        ...(bootSessionId ? { lastBootSessionGreeted: bootSessionId } : {}),
      });
      showAgentToast('info', phrase);
      ariaSpeechSpeakRef.current?.(phrase, {
        interrupt: source === 'test',
        dedupeKey: bootSessionId ? `boot_greet_${bootSessionId}` : undefined,
      });
      const sock = socketRef.current;
      if (sock && sock.connected) {
        sock.emit('execute_command', {
          type: 'MARK_BOOT_GREETING_SPOKEN',
          line: phrase,
          bootSessionId: bootSessionId || null,
        });
      }
    },
    [showAgentToast, updateProfileSettings],
  );

  const refreshLocalAiStatus = useCallback(async () => {
    if (!isLocalPcAudioHost || !localBackendReadyRef.current) return;
    try {
      const resp = await fetch(resolveServerApiUrl('/api/local-ai/status'));
      if (!resp.ok) return;
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        configured?: boolean;
        masked?: string;
        source?: string;
        model?: string;
      } | null;
      if (data?.ok) {
        setLocalAiStatus({
          configured: Boolean(data.configured),
          masked: data.masked || '',
          source: data.source || 'none',
          model: data.model,
        });
        setAiConfigured(Boolean(data.configured));
      }
    } catch {
      // Ignore transient local agent error
    }
  }, [isLocalPcAudioHost, resolveServerApiUrl]);

  const hydrateAfterBackendReady = useCallback(() => {
    if (hasHydratedFromBackendRef.current) return;
    hasHydratedFromBackendRef.current = true;

    if (isLocalPcAudioHost) {
      void refreshLocalAiStatus();
    }

    void fetch(resolveServerApiUrl('/api/settings'))
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ok?: boolean; settings?: Partial<AppProfileSettings> } | null) => {
        if (d?.ok && d.settings) {
          setProfileSettings((prev) => {
            const merged: AppProfileSettings = {
              ...prev,
              ...d.settings,
              userName:
                prev.setupCompleted && prev.userName !== 'Alex'
                  ? prev.userName
                  : String(d.settings?.userName || prev.userName || 'Alex'),
              webAppUrl: isLocalPcAudioHost
                ? ''
                : prev.webAppUrl || d.settings?.webAppUrl || DEFAULT_WEB_APP_BRIDGE_URL || '',
              setupCompleted: Boolean(prev.setupCompleted || d.settings?.setupCompleted),
            };
            profileSettingsRef.current = merged;
            if (merged.setupCompleted) {
              setSetupWizardOpen(false);
            }
            return merged;
          });
        }
      })
      .catch(() => {});

    if (
      !isLocalPcAudioHost &&
      typeof window !== 'undefined' &&
      /^https?:\/\//i.test(window.location.origin) &&
      profileSettingsRef.current.webAppUrl !== window.location.origin
    ) {
      updateProfileSettings({ webAppUrl: window.location.origin });
    }

    void refreshStorageAndTrainDb();
  }, [
    isLocalPcAudioHost,
    refreshLocalAiStatus,
    refreshStorageAndTrainDb,
    updateProfileSettings,
  ]);

  // Subscribe to Electron pc-agent startup status so UI waits for spawn & surfaces crash logs immediately
  useEffect(() => {
    if (typeof window === 'undefined' || !window.ariaDesktop?.isDesktop) return undefined;
    let active = true;
    const applyStatus = (next: AgentStartupStatus | null | undefined) => {
      if (!active || !next) return;
      setAgentStartupStatus(next);
      if (next.state === 'error') {
        if (healthGateRetryTimerRef.current !== null) {
          window.clearTimeout(healthGateRetryTimerRef.current);
          healthGateRetryTimerRef.current = null;
        }
        localBackendReadyRef.current = false;
        setLocalBackendReady(false);
        setHealthGateError(next.error || 'pc-agent failed to start.');
      } else if (next.state === 'ready') {
        healthGateFailuresRef.current = 0;
        healthGateBackoffRef.current = 500;
        setHealthGateError(null);
      }
    };

    if (window.ariaDesktop.getAgentStartupStatus) {
      void window.ariaDesktop
        .getAgentStartupStatus()
        .then(applyStatus)
        .catch(() => {});
    }
    const unsub = window.ariaDesktop.onAgentStartupStatus
      ? window.ariaDesktop.onAgentStartupStatus(applyStatus)
      : undefined;
    return () => {
      active = false;
      unsub?.();
    };
  }, []);

  const handleRestartLocalAgent = useCallback(async () => {
    setIsRestartingLocalAgent(true);
    setHealthGateError(null);
    healthGateFailuresRef.current = 0;
    healthGateBackoffRef.current = 500;
    if (healthGateRetryTimerRef.current !== null) {
      window.clearTimeout(healthGateRetryTimerRef.current);
      healthGateRetryTimerRef.current = null;
    }
    try {
      if (window.ariaDesktop?.restartAgent) {
        const next = await window.ariaDesktop.restartAgent();
        setAgentStartupStatus(next);
        if (next.state === 'error') {
          setHealthGateError(next.error || 'pc-agent failed to restart.');
          showAgentToast('error', 'Local pc-agent failed to start');
          return;
        }
        showAgentToast('success', 'Local pc-agent restarted');
      }
      setHealthGateRetryNonce((n) => n + 1);
    } catch (err) {
      setHealthGateError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRestartingLocalAgent(false);
    }
  }, [showAgentToast]);

  // Health Gate: wait for Electron startup ready state, then check GET /api/health with capped
  // exponential backoff BEFORE polling /api/settings, /api/local-ai/status, /api/storage/status,
  // /api/train-db, or /api/sessions/sync. Never spam ERR_CONNECTION_REFUSED on a crashed agent.
  useEffect(() => {
    if (isLocalPcAudioHost && localBackendReady) return undefined;
    if (
      typeof window !== 'undefined' &&
      window.ariaDesktop?.isDesktop &&
      window.ariaDesktop.getAgentStartupStatus &&
      agentStartupStatus?.state !== 'ready'
    ) {
      return undefined;
    }
    let cancelled = false;

    const clearGateTimer = () => {
      if (healthGateRetryTimerRef.current !== null) {
        window.clearTimeout(healthGateRetryTimerRef.current);
        healthGateRetryTimerRef.current = null;
      }
    };

    const probeHealth = async () => {
      if (cancelled || healthGateInFlightRef.current) return;
      healthGateInFlightRef.current = true;
      if (!isLocalPcAudioHost && window.ariaDesktop?.getBridgeDefaults) {
        const defaults = await window.ariaDesktop.getBridgeDefaults().catch(() => null);
        if (!cancelled && defaults?.webAppUrl && !profileSettingsRef.current.webAppUrl) {
          profileSettingsRef.current = {
            ...profileSettingsRef.current,
            webAppUrl: defaults.webAppUrl,
          };
          setProfileSettings(profileSettingsRef.current);
        }
      }

      try {
        const resp = await fetch(resolveServerApiUrl('/api/health'));
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const d = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          aiConfigured?: boolean;
          localGeminiKeyConfigured?: boolean;
          localGeminiKeyMasked?: string;
          localGeminiKeySource?: string;
        } | null;
        if (cancelled) return;
        if (d && d.ok === false) throw new Error('Health returned ok: false');

        localBackendReadyRef.current = true;
        setLocalBackendReady(true);
        healthGateFailuresRef.current = 0;
        healthGateBackoffRef.current = 500;
        setHealthGateError(null);
        clearGateTimer();

        if (typeof d?.aiConfigured === 'boolean') {
          setAiConfigured(d.aiConfigured);
        }
        if (isLocalPcAudioHost && typeof d?.localGeminiKeyConfigured === 'boolean') {
          setLocalAiStatus({
            configured: d.localGeminiKeyConfigured,
            masked: d.localGeminiKeyMasked || '',
            source: d.localGeminiKeySource || 'none',
          });
        }
        hydrateAfterBackendReady();
      } catch (err) {
        if (cancelled) return;
        if (isLocalPcAudioHost) {
          localBackendReadyRef.current = false;
          setLocalBackendReady(false);
          const failures = healthGateFailuresRef.current + 1;
          healthGateFailuresRef.current = failures;
          const port = profileSettingsRef.current.agentPort || 3001;
          const errMsg = err instanceof Error ? err.message : String(err);
          if (failures >= MAX_LOCAL_HEALTH_GATE_ATTEMPTS) {
            clearGateTimer();
            setHealthGateError(
              `Local agent offline (${port}) — could not reach http://127.0.0.1:${port}/api/health (${errMsg}).`,
            );
            return;
          }
          const delay = healthGateBackoffRef.current;
          healthGateBackoffRef.current = Math.min(30000, Math.round(delay * 2));
          clearGateTimer();
          healthGateRetryTimerRef.current = window.setTimeout(() => {
            void probeHealth();
          }, delay);
        }
      } finally {
        healthGateInFlightRef.current = false;
      }
    };

    void probeHealth();
    return () => {
      cancelled = true;
      clearGateTimer();
    };
  }, [
    agentStartupStatus?.state,
    healthGateRetryNonce,
    hydrateAfterBackendReady,
    isLocalPcAudioHost,
    localBackendReady,
    resolveServerApiUrl,
  ]);

  // Welcome banner toast on app open + Desktop OS boot launch greeting
  useEffect(() => {
    if (!welcomeToastShownRef.current && profileSettingsRef.current.setupCompleted) {
      welcomeToastShownRef.current = true;
      showAgentToast(
        'success',
        buildAppOpenWelcomeBanner(profileSettingsRef.current.userName),
      );
    }
    if (
      window.ariaDesktop?.bootLaunch &&
      profileSettingsRef.current.pcBootGreetingEnabled
    ) {
      const desktopSessionId = `desktop_boot_${new Date().toISOString().slice(0, 10)}`;
      if (
        bootGreetedSessionRef.current !== desktopSessionId &&
        profileSettingsRef.current.lastBootSessionGreeted !== desktopSessionId
      ) {
        const timer = window.setTimeout(() => {
          triggerBootGreeting('auto', desktopSessionId);
        }, 650);
        return () => window.clearTimeout(timer);
      }
    }
    return undefined;
  }, [showAgentToast, triggerBootGreeting]);

  // Sync chat sessions into local SQLite store (debounced & health-gated)
  useEffect(() => {
    if (isLocalPcAudioHost && !localBackendReady) return undefined;
    if (sessionSyncTimerRef.current !== null) {
      window.clearTimeout(sessionSyncTimerRef.current);
    }
    sessionSyncTimerRef.current = window.setTimeout(() => {
      if (isLocalPcAudioHost && !localBackendReadyRef.current) return;
      const trimmedSessions = chatSessions.slice(0, 15);
      void fetch(resolveServerApiUrl('/api/sessions/sync'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessions: trimmedSessions }),
      }).catch(() => {
        if (isLocalPcAudioHost) {
          localBackendReadyRef.current = false;
          setLocalBackendReady(false);
        }
      });
      const sock = socketRef.current;
      if (sock && sock.connected) {
        sock.emit('execute_command', {
          type: 'SYNC_CHAT_SESSIONS',
          sessions: trimmedSessions,
        });
      }
    }, 1200);
    return () => {
      if (sessionSyncTimerRef.current !== null) {
        window.clearTimeout(sessionSyncTimerRef.current);
      }
    };
  }, [chatSessions, isLocalPcAudioHost, localBackendReady, resolveServerApiUrl]);

  const handleModelChange = useCallback((model: GeminiModelId) => {
    setSelectedModel(model);
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, model);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const cleanupSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.removeAllListeners();
      socketRef.current.disconnect();
      socketRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupSocket();
      if (volumeTimerRef.current !== null) {
        window.clearTimeout(volumeTimerRef.current);
      }
      if (pcSyncTimerRef.current !== null) {
        window.clearTimeout(pcSyncTimerRef.current);
      }
      if (skippedAnnounceTimerRef.current !== null) {
        window.clearTimeout(skippedAnnounceTimerRef.current);
      }
      if (autoReconnectTimerRef.current !== null) {
        window.clearTimeout(autoReconnectTimerRef.current);
      }
      if (sessionSyncTimerRef.current !== null) {
        window.clearTimeout(sessionSyncTimerRef.current);
      }
    };
  }, [cleanupSocket]);

  const executePcCommand = useCallback(
    (
      command: Record<string, unknown>,
      timeoutMs = 12000,
    ): Promise<Record<string, unknown>> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          resolve({
            ok: false,
            error:
              'PC Executor is disconnected. Connect to your Cloudflare Tunnel URL first.',
          });
          return;
        }

        let settled = false;
        const timer = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            const cmdLabel = typeof command?.type === 'string' ? command.type : 'COMMAND';
            console.warn(
              `[PC Executor] Timed out waiting for ${cmdLabel} (${timeoutMs}ms) — continuing safely without blocking UI.`,
            );
            resolve({
              ok: false,
              timedOut: true,
              error: 'PC Executor timed out waiting for a response.',
            });
          }
        }, timeoutMs);

        socket.emit(
          'execute_command',
          command,
          (ack: Record<string, unknown> | undefined) => {
            if (!settled) {
              settled = true;
              window.clearTimeout(timer);
              resolve(ack ?? { ok: true });
            }
          },
        );
      });
    },
    [],
  );

  const syncMiniDbWithPcOnConnect = useCallback(async () => {
    const res = await executePcCommand({ type: 'GET_MINI_DB' });
    if (res.ok && res.forwarded !== true) {
      setIsPcSynced(true);
      if (res.miniDb && typeof res.miniDb === 'object') {
        const merged = mergeMiniDb(
          miniDbRef.current,
          res.miniDb as MiniDbData,
        );
        miniDbRef.current = merged;
        setMiniDb(merged);
        void saveMiniDb(merged);
        void executePcCommand({ type: 'SYNC_MINI_DB', miniDb: merged });
      } else {
        void executePcCommand({
          type: 'SYNC_MINI_DB',
          miniDb: miniDbRef.current,
        });
      }
    } else {
      setIsPcSynced(false);
    }
  }, [executePcCommand]);

  const applyIncomingPcState = useCallback(
    (incoming: PcPlaybackState, isSnapshot = false) => {
      if (!incoming || typeof incoming !== 'object') return;

      if (
        !isSnapshot &&
        incoming.activeRequestId &&
        supersededRequestIdsRef.current.has(incoming.activeRequestId)
      ) {
        return;
      }

      if (incoming.activeRequestId) {
        activeRequestIdRef.current = incoming.activeRequestId;
      }

      if (isSnapshot && awaitingSyncReconnectRef.current) {
        awaitingSyncReconnectRef.current = false;
        setIsSyncingAgent(false);
        setPendingRestartReason(null);
        const reconnectedVer = incoming.agentVersion || AGENT_VERSION;
        setSyncNotice({
          type: 'success',
          text: `Aria Agent restarted (v${reconnectedVer}) and reconnected with the latest code.`,
        });
        showAgentToast('success', `Aria Agent restarted (v${reconnectedVer})`);
      }

      if (incoming.query || incoming.title) {
        lastActiveTrackRef.current = {
          query: incoming.videoId
            ? `https://www.youtube.com/watch?v=${incoming.videoId}`
            : incoming.query || incoming.title || '',
          videoId: incoming.videoId,
        };
      }
      if (incoming.state === 'Playing') {
        manualStopGuardRef.current = false;
      }
      if ('scheduledPower' in incoming) {
        setScheduledPower(incoming.scheduledPower ?? null);
      }
      if ('discordBatch' in incoming) {
        const nextBatch = incoming.discordBatch ?? null;
        if (nextBatch && nextBatch.active) {
          if (discordBatchDismissTimerRef.current) {
            window.clearTimeout(discordBatchDismissTimerRef.current);
            discordBatchDismissTimerRef.current = null;
          }
          setDiscordBatch(nextBatch);
        } else if (!nextBatch) {
          setDiscordBatch(null);
        }
      }
      prevStateRef.current = incoming.state;

      setPcState(incoming);
      if (incoming.webAppUrl && !profileSettingsRef.current.webAppUrl) {
        const syncedBridge = String(incoming.webAppUrl).trim().replace(/\/+$/, '');
        if (/^https?:\/\//i.test(syncedBridge)) {
          profileSettingsRef.current = {
            ...profileSettingsRef.current,
            webAppUrl: syncedBridge,
          };
          setProfileSettings(profileSettingsRef.current);
        }
      }

      if (incoming.state === 'Searching' || incoming.state === 'Downloading') {
        setPipelineStage('pc_download');
      } else if (incoming.state === 'Playing') {
        setPipelineStage('playing');
      } else {
        setPipelineStage('idle');
      }

      // Auto-trigger OS Boot Greeting once per unique PC boot session if enabled
      if (
        isSnapshot &&
        incoming.bootedOnOsStartup &&
        incoming.bootSessionId &&
        profileSettingsRef.current.pcBootGreetingEnabled &&
        bootGreetedSessionRef.current !== incoming.bootSessionId &&
        profileSettingsRef.current.lastBootSessionGreeted !== incoming.bootSessionId
      ) {
        triggerBootGreeting('auto', incoming.bootSessionId);
      }

      // Auto-train Mini DB + SQLite train_db once a track is ready/playing
      if (
        incoming.activeRequestId &&
        incoming.title &&
        (incoming.state === 'Playing' || incoming.stage === 'ready_to_play')
      ) {
        const recKey = `${incoming.activeRequestId}::${incoming.title}`;
        if (!recordedPlayKeysRef.current.has(recKey)) {
          recordedPlayKeysRef.current.add(recKey);
          const origPhrase =
            lastDispatchMetaRef.current?.phrase || incoming.query || incoming.title;
          lastDispatchMetaRef.current = {
            phrase: origPhrase,
            resolvedTitle: incoming.title,
            targetQuery: incoming.query || incoming.title,
            timestamp: Date.now(),
          };

          updateMiniDb((prev) =>
            recordPlayedTrack(prev, {
              query: origPhrase,
              resolvedTitle: incoming.title!,
              videoId: incoming.videoId ?? null,
              thumbnail: incoming.thumbnail ?? null,
              duration: incoming.duration || 0,
            }),
          );
          recordTrainSignal({
            kind: 'frequent_command',
            inputKey: origPhrase,
            targetValue: incoming.title,
            metadata: { videoId: incoming.videoId ?? null },
            confidence: 0.9,
            verified: true,
          });
        }
      }

      // Live backend confirmation inside matching chat message
      if (incoming.activeRequestId) {
        const reqId = incoming.activeRequestId;
        setChatSessions((prevSessions) =>
          prevSessions.map((session) => {
            const hasMsg = session.messages.some((m) => m.requestId === reqId);
            if (!hasMsg) return session;
            return {
              ...session,
              messages: session.messages.map((msg) => {
                if (msg.requestId !== reqId) return msg;

                let nextText = msg.text;
                let traceOk = true;
                let traceSummary = `Request ${reqId.slice(-6)}`;
                const queueTailNote =
                  incoming.queue && incoming.queue.length > 0
                    ? ` (${incoming.queue.length} queued next)`
                    : '';

                if (incoming.stage === 'retrying') {
                  nextText = `Retrying "${incoming.title || incoming.query || ''}" (${incoming.retryCount ?? 1}/${incoming.maxRetries ?? 3})...`;
                  traceSummary = `Retrying (${incoming.retryCount ?? 1}/${incoming.maxRetries ?? 3})`;
                } else if (incoming.stage === 'offline_waiting') {
                  nextText = `PC is offline — waiting for network to resume "${incoming.title || incoming.query || ''}".`;
                  traceSummary = 'Waiting for network';
                } else if (incoming.state === 'Searching') {
                  nextText = `Searching YouTube for "${incoming.query || incoming.title || ''}"...`;
                  traceSummary = `Searching: "${incoming.query || incoming.title || ''}"`;
                } else if (incoming.state === 'Downloading') {
                  if (incoming.stage === 'ready_to_play') {
                    nextText = incoming.cacheHit
                      ? `Instant cache hit — starting "${incoming.title || incoming.query || ''}"${queueTailNote}...`
                      : `Starting "${incoming.title || incoming.query || ''}"${queueTailNote}...`;
                    traceSummary = incoming.cacheHit
                      ? `Cached (Instant): "${incoming.title || ''}"`
                      : `Starting audio: "${incoming.title || ''}"`;
                  } else if (incoming.stage === 'cached') {
                    nextText = `Cached "${incoming.title || incoming.query || ''}" — starting playback...`;
                    traceSummary = `Cached: "${incoming.title || ''}"`;
                  } else {
                    nextText = `Downloading "${incoming.title || incoming.query || ''}" (${incoming.downloadProgress ?? 0}%)...`;
                    traceSummary = `Downloading (${incoming.downloadProgress ?? 0}%): "${incoming.title || ''}"`;
                  }
                } else if (incoming.state === 'Playing') {
                  nextText = `Playing "${incoming.title || incoming.query || 'track'}" on your PC speakers${queueTailNote}.`;
                  traceSummary = `Playing: "${incoming.title || ''}"`;
                } else if (incoming.state === 'Paused') {
                  nextText = `Paused "${incoming.title || 'track'}".`;
                  traceSummary = `Paused: "${incoming.title || ''}"`;
                } else if (incoming.state === 'Cancelled') {
                  nextText = `Cancelled download for "${incoming.title || incoming.query || 'track'}".`;
                  traceOk = true;
                  traceSummary = 'Cancelled';
                } else if (incoming.state === 'Error') {
                  if (incoming.errorCode === 'AUDIO_AUTOPLAY_BLOCKED') {
                    nextText =
                      'Audio needs a quick click on your PC — open Aria Agent from your tray and click Unlock Audio.';
                    traceOk = true;
                    traceSummary = 'Needs audio unlock click';
                  } else if (incoming.errorCode === 'NETWORK_OFFLINE') {
                    nextText =
                      'PC is offline right now — playing any cached tracks and holding the rest until internet returns.';
                    traceOk = true;
                    traceSummary = 'Waiting for network';
                  } else {
                    nextText = `Couldn't grab "${incoming.title || incoming.query || 'that track'}" — want to try another song?`;
                    traceOk = true;
                    traceSummary = 'Track unavailable';
                  }
                }

                const nextTraces = msg.toolTraces?.map((t) =>
                  t.requestId === reqId
                    ? { ...t, ok: traceOk, summary: traceSummary }
                    : t,
                );

                return {
                  ...msg,
                  text: nextText,
                  toolTraces: nextTraces,
                };
              }),
            };
          }),
        );
      }
    },
    [updateMiniDb],
  );

  const handleDisconnect = useCallback(() => {
    manualDisconnectRef.current = true;
    connectAttemptNonceRef.current += 1;
    autoReconnectAttemptRef.current = 0;
    setAutoReconnectNote(null);
    if (autoReconnectTimerRef.current !== null) {
      window.clearTimeout(autoReconnectTimerRef.current);
      autoReconnectTimerRef.current = null;
    }
    cleanupSocket();
    hasConnectedOnceRef.current = false;
    activeRequestIdRef.current = null;
    supersededRequestIdsRef.current.clear();
    setStatus('disconnected');
    setIsPcSynced(false);
    setLatencyMs(null);
    setDiscordStatusOverride(null);
    setAuthVaultOverride(null);
    setPcState(INITIAL_PC_STATE);
    setPipelineStage('idle');
  }, [cleanupSocket]);

  const measureSocketLatency = useCallback(async () => {
    const start = performance.now();
    const res = await executePcCommand({ type: 'GET_STATUS' }, 6000);
    if (res.ok) {
      setLatencyMs(Math.max(1, Math.round(performance.now() - start)));
    }
  }, [executePcCommand]);

  useEffect(() => {
    if (status !== 'connected') {
      setLatencyMs(null);
      return;
    }
    void measureSocketLatency();
    const id = window.setInterval(() => {
      void measureSocketLatency();
    }, 15000);
    return () => window.clearInterval(id);
  }, [status, measureSocketLatency]);

  const handleConnectRef = useRef<
    (overrideUrl?: string, isAutoRetry?: boolean, skipPreHealthCheck?: boolean) => void
  >(() => {});

  const markTunnelOffline = useCallback(
    (badUrl: string, reason?: string) => {
      deadTunnelsRef.current.add(badUrl);
      setTunnelOfflineUrl(badUrl);
      setTunnelUrlDraft((prev) => prev || badUrl);
      try {
        if ((localStorage.getItem(URL_STORAGE_KEY) || '').trim().replace(/\/+$/, '') === badUrl.replace(/\/+$/, '')) {
          localStorage.removeItem(URL_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors
      }
      const detail = reason ? `PC tunnel offline (${reason})` : 'PC tunnel offline';
      if (!deadTunnelToastShownRef.current.has(badUrl)) {
        deadTunnelToastShownRef.current.add(badUrl);
        showAgentToast(
          'error',
          `${detail}. Restart your PC agent or update the active tunnel URL.`,
          {
            actionLabel: 'Update Tunnel',
            onAction: () => openSettingsAt('connection'),
          },
        );
      }
      setAutoReconnectNote(detail);
      setErrorMessage(`${detail}. Paste an active tunnel URL and click Reconnect.`);
    },
    [openSettingsAt, showAgentToast],
  );

  const scheduleAutoReconnect = useCallback(
    (targetUrl: string) => {
      if (manualDisconnectRef.current) return;
      const isDesktop = Boolean(window.ariaDesktop?.isDesktop);
      const enabled = isDesktop
        ? profileSettingsRef.current.autoConnectDesktop
        : profileSettingsRef.current.autoConnectWeb;
      if (!enabled) return;

      const isTunnel = isCloudflareTunnelOrigin(targetUrl);
      const allowRemoteLocal = Boolean(profileSettingsRef.current.localBridgeEnabled);

      // Never auto-retry dead Cloudflare tunnels
      if (isTunnel && deadTunnelsRef.current.has(targetUrl)) {
        return;
      }
      // Never auto-probe localhost/127.0.0.1 from a remote Web origin unless explicitly enabled
      if (!isLocalPageOrigin() && !allowRemoteLocal && isLoopbackAgentUrl(targetUrl)) {
        setAutoReconnectNote(null);
        return;
      }
      // Pause Desktop auto-reconnect while Electron reports pc-agent crashed/starting
      if (isDesktop && agentStartupStatus?.state && agentStartupStatus.state !== 'ready') {
        return;
      }

      const maxAttempts = isTunnel ? MAX_TUNNEL_RECONNECT_ATTEMPTS : MAX_AUTO_RECONNECT_ATTEMPTS;
      const delays = isTunnel ? TUNNEL_RECONNECT_DELAYS_MS : AUTO_RECONNECT_DELAYS_MS;
      const attempt = autoReconnectAttemptRef.current;
      if (attempt >= maxAttempts) {
        if (isTunnel) {
          markTunnelOffline(targetUrl);
        } else {
          setAutoReconnectNote('PC agent offline — click Connect to retry.');
        }
        return;
      }

      const delayMs = delays[Math.min(attempt, delays.length - 1)];
      autoReconnectAttemptRef.current = attempt + 1;
      setAutoReconnectNote(
        isTunnel
          ? `PC tunnel unreachable — retrying in ${Math.round(delayMs / 1000)}s (${attempt + 1}/${maxAttempts})...`
          : `Reconnecting to PC agent in ${Math.round(delayMs / 1000)}s (${attempt + 1}/${maxAttempts})...`,
      );
      if (autoReconnectTimerRef.current !== null) {
        window.clearTimeout(autoReconnectTimerRef.current);
      }
      autoReconnectTimerRef.current = window.setTimeout(() => {
        autoReconnectTimerRef.current = null;
        if (manualDisconnectRef.current) return;
        // Verify /api/health BEFORE re-opening Socket.io so we don't spam dead WebSocket handshakes
        void probeAgentHealthQuick(targetUrl, 2500).then((health) => {
          if (manualDisconnectRef.current) return;
          if (health.ok) {
            handleConnectRef.current(targetUrl, true, true);
            return;
          }
          if (isTunnel) {
            const count = (tunnelFailureCountsRef.current.get(targetUrl) || 0) + 1;
            tunnelFailureCountsRef.current.set(targetUrl, count);
            if (
              health.offline ||
              health.status === 0 ||
              count >= MAX_TUNNEL_RECONNECT_ATTEMPTS ||
              health.status === 530 ||
              health.status === 502 ||
              health.status === 503 ||
              health.status === 504 ||
              health.status === 404
            ) {
              markTunnelOffline(
                targetUrl,
                health.error || (health.status ? `HTTP ${health.status}` : 'unreachable'),
              );
              return;
            }
          }
          scheduleAutoReconnect(targetUrl);
        });
      }, delayMs);
    },
    [agentStartupStatus?.state, markTunnelOffline],
  );

  const openSocketConnection = useCallback(
    (normalizedUrl: string) => {
      try {
        localStorage.setItem(URL_STORAGE_KEY, normalizedUrl);
      } catch {
        // Ignore storage quota errors
      }

      cleanupSocket();
      hasConnectedOnceRef.current = false;
      webUiSyncAttemptedRef.current = false;
      connectedAgentOriginRef.current = normalizedUrl;
      setStatus('connecting');

      // On remote Web client, disable Socket.io's internal retry loop so our single exponential
      // backoff scheduler controls retries without tight-looping dead wss://*.trycloudflare.com URLs.
      const socket = io(normalizedUrl, {
        query: {
          clientType: isLocalPcAudioHost ? 'pc' : 'web',
          audioEnabled: isLocalPcAudioHost ? '1' : '0',
        },
        transports: ['websocket', 'polling'],
        reconnection: isLocalPcAudioHost,
        reconnectionAttempts: isLocalPcAudioHost ? 3 : 0,
        reconnectionDelay: 2000,
        reconnectionDelayMax: 15000,
        timeout: 8000,
      });

      socketRef.current = socket;

      if (isLocalPcAudioHost) {
        const tryPlayLocalAudio = async (reqId: string | null) => {
          const audio = pcAudioRef.current;
          if (!audio) return;
          try {
            audio.muted = false;
            musicAudioEngineRef.current?.attachElement(audio);
            await audio.play();
            setIsAudioAutoplayBlocked(false);
          } catch (err) {
            const errName = err instanceof Error ? err.name : 'PLAY_ERROR';
            const errMsg = err instanceof Error ? err.message : String(err);
            if (errName === 'NotAllowedError') {
              setIsAudioAutoplayBlocked(true);
            }
            socket.emit('player_error', {
              requestId: reqId || activeAudioReqIdRef.current,
              name: errName === 'NotAllowedError' ? 'AUDIO_AUTOPLAY_BLOCKED' : errName,
              code: errName === 'NotAllowedError' ? 'AUDIO_AUTOPLAY_BLOCKED' : audio.error?.code ?? null,
              networkState: audio.networkState,
              readyState: audio.readyState,
              message:
                errName === 'NotAllowedError'
                  ? 'Browser blocked autoplay. Open Tunnel & Logs and click Unlock Audio.'
                  : errMsg,
              src: audio.currentSrc || audio.src || null,
            });
          }
        };

        socket.on(
          'player_command',
          async (cmd: {
            type?: string;
            requestId?: string;
            audioUrl?: string;
            volume?: number;
            resumePositionSec?: number;
            value?: number;
          }) => {
            const audio = pcAudioRef.current;
            if (!audio || !cmd?.type) return;

            if (cmd.type === 'LOAD_AND_PLAY' && cmd.audioUrl) {
              confirmedAudioReqIdRef.current = null;
              activeAudioReqIdRef.current = cmd.requestId || activeAudioReqIdRef.current;
              if (typeof cmd.volume === 'number') {
                audio.volume = Math.max(0, Math.min(1, cmd.volume / 100));
              }
              pendingSeekSecRef.current =
                typeof cmd.resumePositionSec === 'number' && cmd.resumePositionSec > 0
                  ? cmd.resumePositionSec
                  : 0;
              audio.pause();
              const resolvedAudioSrc = /^https?:\/\//i.test(cmd.audioUrl)
                ? cmd.audioUrl
                : new URL(cmd.audioUrl, normalizedUrl).toString();
              audio.src = resolvedAudioSrc;
              audio.muted = false;
              audio.load();
              await tryPlayLocalAudio(cmd.requestId || null);
            } else if (cmd.type === 'PAUSE') {
              audio.pause();
              socket.emit('player_state_sync', {
                requestId: cmd.requestId || activeAudioReqIdRef.current,
                state: 'Paused',
                position: audio.currentTime || 0,
                duration: Number.isFinite(audio.duration) ? audio.duration : 0,
              });
            } else if (cmd.type === 'RESUME') {
              if (typeof cmd.volume === 'number') {
                audio.volume = Math.max(0, Math.min(1, cmd.volume / 100));
              }
              await tryPlayLocalAudio(cmd.requestId || activeAudioReqIdRef.current);
            } else if (cmd.type === 'STOP') {
              confirmedAudioReqIdRef.current = null;
              audio.pause();
              audio.removeAttribute('src');
              audio.load();
            } else if (cmd.type === 'VOLUME' && typeof cmd.value === 'number') {
              audio.muted = false;
              audio.volume = Math.max(0, Math.min(1, cmd.value / 100));
            }
          },
        );
      }

      socket.on('connect', () => {
        hasConnectedOnceRef.current = true;
        autoReconnectAttemptRef.current = 0;
        if (healthGateRetryTimerRef.current !== null) {
          window.clearTimeout(healthGateRetryTimerRef.current);
          healthGateRetryTimerRef.current = null;
        }
        healthGateBackoffRef.current = 500;
        healthGateFailuresRef.current = 0;
        setHealthGateError(null);
        localBackendReadyRef.current = true;
        setLocalBackendReady(true);
        setAutoReconnectNote(null);
        setTunnelOfflineUrl(null);
        setStatus('connected');
        setErrorMessage(null);
        void syncMiniDbWithPcOnConnect();
        hydrateAfterBackendReady();
        void refreshStorageAndTrainDb();
        const effectiveWebAppUrl =
          !isLocalPcAudioHost &&
          typeof window !== 'undefined' &&
          /^https?:\/\//i.test(window.location.origin)
            ? window.location.origin
            : '';
        socket.emit('execute_command', {
          type: 'SYNC_SETTINGS',
          settings: {
            ...profileSettingsRef.current,
            ...(effectiveWebAppUrl ? { webAppUrl: effectiveWebAppUrl } : {}),
          },
        });
      });

      socket.on('player_sync', (snapshot: PcPlaybackState) => {
        applyIncomingPcState(snapshot, true);
        const needsWebUiSync =
          !snapshot?.hasLocalWebUi ||
          !snapshot?.localWebUiVersion ||
          compareSemver(AGENT_VERSION, snapshot.localWebUiVersion) > 0 ||
          (Boolean(snapshot?.agentBuildHash) && snapshot.agentBuildHash !== AGENT_BUILD_HASH);
        if (
          !isLocalPcAudioHost &&
          snapshot &&
          needsWebUiSync &&
          compareSemver(snapshot.agentVersion || '0.0.0', '1.3.6') >= 0 &&
          !webUiSyncAttemptedRef.current
        ) {
          webUiSyncAttemptedRef.current = true;
          void fetch(resolveServerApiUrl('/api/bundle/web-dist'))
            .then((r) => r.json())
            .then((d: { ok?: boolean; files?: unknown[] }) => {
              if (d?.ok && Array.isArray(d.files) && d.files.length > 0) {
                socket.emit('execute_command', {
                  type: 'SYNC_WEB_UI',
                  version: AGENT_VERSION,
                  files: d.files,
                });
              }
            })
            .catch(() => {});
        }
      });

      socket.on('pc_status', (incoming: PcPlaybackState) => {
        applyIncomingPcState(incoming, false);
      });

      socket.on('pc_power_timer', (evt: { scheduledPower?: ScheduledPowerAction | null }) => {
        setScheduledPower(evt?.scheduledPower ?? null);
      });

      socket.on(
        'pc_power_reminder',
        (evt: { action?: string; remainingSeconds?: number; message?: string }) => {
          const msg = String(
            evt?.message ||
              `Reminder: your PC is set to ${evt?.action || 'restart'} in ${formatShortDuration(evt?.remainingSeconds || 0)}.`,
          );
          setActiveMessages((prev) => [
            ...prev,
            {
              id: `pc-pwr-remind-${Date.now()}`,
              role: 'assistant',
              text: msg,
              timestamp: new Date().toISOString(),
              toolTraces: [
                {
                  id: `pc-remind-trace-${Date.now()}`,
                  name: 'pc_power_reminder',
                  args: { action: evt?.action || 'power', remainingSeconds: evt?.remainingSeconds || 0 },
                  ok: true,
                  summary: `Power reminder: ${evt?.action || 'timer'} in ${formatShortDuration(evt?.remainingSeconds || 0)}`,
                },
              ],
            },
          ]);
          ariaSpeech.speak(msg, { interrupt: true });
          void window.ariaDesktop?.showNotification?.({
            title: 'Aria PC Timer Reminder',
            body: msg,
          });
        },
      );

      socket.on('audio_ready', (evt: { requestId?: string }) => {
        if (evt?.requestId && supersededRequestIdsRef.current.has(evt.requestId)) {
          return;
        }
      });

      socket.on('import_error', (evt: { url?: string; message?: string }) => {
        if (evt?.message) {
          setErrorMessage(evt.message);
        }
      });

      socket.on('discord_status', (st: DiscordListenerStatus) => {
        if (st && typeof st === 'object') {
          setDiscordStatusOverride(st);
        }
      });

      socket.on('discord_batch_status', (batch: DiscordBatchStatus | null) => {
        if (discordBatchDismissTimerRef.current) {
          window.clearTimeout(discordBatchDismissTimerRef.current);
          discordBatchDismissTimerRef.current = null;
        }
        if (!batch) {
          setDiscordBatch(null);
          return;
        }
        setDiscordBatch(batch);
        if (!batch.active) {
          discordBatchDismissTimerRef.current = window.setTimeout(() => {
            setDiscordBatch((curr) =>
              curr && curr.batchId === batch.batchId && !curr.active ? null : curr,
            );
          }, 5000);
        }
      });

      socket.on('auth_vault_updated', (evt: AuthVaultUpdatedEvent) => {
        if (evt?.authVault && typeof evt.authVault === 'object') {
          setAuthVaultOverride(evt.authVault);
        }
        if (evt?.discord && typeof evt.discord === 'object') {
          setDiscordStatusOverride(evt.discord);
        }
        const savedFlags = evt?.saved;
        if (savedFlags && (savedFlags.ytCookies || savedFlags.discordCookies || savedFlags.discordToken)) {
          const updatedItems: string[] = [];
          if (savedFlags.ytCookies) updatedItems.push('YouTube Cookies');
          if (savedFlags.discordCookies) updatedItems.push('Discord Cookies');
          if (savedFlags.discordToken) updatedItems.push('Discord Token');
          setAuthUploadNotice({
            type: 'success',
            text: `Auth Vault updated live: ${updatedItems.join(', ')}. Raw values stay hidden on your PC.`,
          });
        }
      });

      socket.on(
        'download_skipped',
        (evt: {
          skippedTrack?: SkippedTrackEntry;
          skippedTracks?: SkippedTrackEntry[];
        }) => {
          if (Array.isArray(evt?.skippedTracks)) {
            setPcState((prev) => ({
              ...prev,
              skippedTracks: evt.skippedTracks,
            }));
          }
        },
      );

      socket.on('discord_history', (items: DiscordDmEvent[]) => {
        if (Array.isArray(items)) {
          setDiscordHistory(items.slice(0, 50));
        }
      });

      socket.on('discord_dm', (dm: DiscordDmEvent) => {
        handleIncomingDiscordDmRef.current(dm);
      });

      socket.on('audio_telemetry', (payload: RemoteAudioTelemetryPayload) => {
        musicAudioEngineRef.current?.pushRemoteTelemetry(payload);
      });

      socket.on('disconnect', (reason) => {
        if (isLocalPcAudioHost) {
          localBackendReadyRef.current = false;
          setLocalBackendReady(false);
        }
        if (reason === 'io client disconnect') {
          setStatus('disconnected');
          setIsPcSynced(false);
          return;
        }
        if (!isLocalPcAudioHost) {
          setStatus('disconnected');
          setIsPcSynced(false);
          scheduleAutoReconnect(normalizedUrl);
          return;
        }
        if (hasConnectedOnceRef.current) {
          setStatus('connecting');
        } else {
          setStatus('disconnected');
        }
      });

      socket.on('connect_error', (err) => {
        if (!hasConnectedOnceRef.current) {
          cleanupSocket();
          setStatus('disconnected');
          const port = profileSettingsRef.current.agentPort || 3001;
          const localFallback = `http://127.0.0.1:${port}`;
          const allowRemoteLocal = Boolean(profileSettingsRef.current.localBridgeEnabled);

          if (isCloudflareTunnelOrigin(normalizedUrl) && normalizedUrl !== localFallback) {
            if (isLocalPageOrigin()) {
              markTunnelOffline(normalizedUrl);
              setTunnelUrl(localFallback);
              setErrorMessage(null);
              handleConnectRef.current(localFallback, true, true);
              return;
            }
            markTunnelOffline(normalizedUrl, err?.message || 'unreachable');
            return;
          }
          if (!isLocalPageOrigin() && !allowRemoteLocal && isLoopbackAgentUrl(normalizedUrl)) {
            setAutoReconnectNote(null);
            setErrorMessage('Local 127.0.0.1 agent is disabled on remote Web sessions. Enable Local Bridge mode in Settings or use your PC Agent tunnel URL.');
            return;
          }
          const now = Date.now();
          if (now - lastReconnectToastAtRef.current > 20000) {
            lastReconnectToastAtRef.current = now;
            showAgentToast('info', 'Local agent reconnecting...');
          }
          setErrorMessage(
            `Could not connect to ${normalizedUrl} (${err.message}). Verify pc-agent is running on port ${port}.`,
          );
          scheduleAutoReconnect(normalizedUrl);
        }
      });

      socket.io.on('reconnect_failed', () => {
        cleanupSocket();
        hasConnectedOnceRef.current = false;
        setStatus('disconnected');
        setIsPcSynced(false);
        const port = profileSettingsRef.current.agentPort || 3001;
        const localFallback = `http://127.0.0.1:${port}`;
        const allowRemoteLocal = Boolean(profileSettingsRef.current.localBridgeEnabled);
        if (isCloudflareTunnelOrigin(normalizedUrl) && normalizedUrl !== localFallback) {
          markTunnelOffline(normalizedUrl);
          if (isLocalPageOrigin()) {
            setTunnelUrl(localFallback);
            handleConnectRef.current(localFallback, true, true);
          }
          return;
        }
        if (!isLocalPageOrigin() && !allowRemoteLocal && isLoopbackAgentUrl(normalizedUrl)) {
          setAutoReconnectNote(null);
          return;
        }
        setErrorMessage(`Lost connection to ${normalizedUrl}.`);
        scheduleAutoReconnect(normalizedUrl);
      });
    },
    [
      isLocalPcAudioHost,
      cleanupSocket,
      applyIncomingPcState,
      syncMiniDbWithPcOnConnect,
      hydrateAfterBackendReady,
      refreshStorageAndTrainDb,
      scheduleAutoReconnect,
      markTunnelOffline,
      resolveServerApiUrl,
      resolveWebBridgeBase,
      showAgentToast,
    ],
  );

  const handleConnect = useCallback(
    (overrideUrl?: string, isAutoRetry = false, skipPreHealthCheck = false) => {
      if (!isAutoRetry) {
        manualDisconnectRef.current = false;
        autoReconnectAttemptRef.current = 0;
        setAutoReconnectNote(null);
        setTunnelOfflineUrl(null);
        if (autoReconnectTimerRef.current !== null) {
          window.clearTimeout(autoReconnectTimerRef.current);
          autoReconnectTimerRef.current = null;
        }
      }
      setErrorMessage(null);

      const candidateUrl = typeof overrideUrl === 'string' ? overrideUrl : tunnelUrl;
      let normalizedUrl: string;
      try {
        normalizedUrl = normalizeTunnelUrl(candidateUrl);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Invalid Tunnel URL.',
        );
        return;
      }

      const allowRemoteLocal = Boolean(profileSettingsRef.current.localBridgeEnabled);
      const isCloudflareTunnel = isCloudflareTunnelOrigin(normalizedUrl);

      // Guard auto-retries against dead tunnels and remote-origin localhost Socket.io probes
      if (isAutoRetry) {
        if (isCloudflareTunnel && deadTunnelsRef.current.has(normalizedUrl)) {
          return;
        }
        if (!isLocalPageOrigin() && !allowRemoteLocal && isLoopbackAgentUrl(normalizedUrl)) {
          return;
        }
      }

      // Manual connect clears prior dead-tunnel state so a user can retry a refreshed URL
      if (!isAutoRetry && isCloudflareTunnel) {
        deadTunnelsRef.current.delete(normalizedUrl);
        tunnelFailureCountsRef.current.delete(normalizedUrl);
        deadTunnelToastShownRef.current.delete(normalizedUrl);
      }

      const attemptNonce = ++connectAttemptNonceRef.current;

      // Gate Cloudflare quick tunnels behind ONE /api/health probe BEFORE opening wss:// Socket.io
      if (!skipPreHealthCheck && !isLocalPcAudioHost && isCloudflareTunnel) {
        cleanupSocket();
        setTunnelUrl(normalizedUrl);
        setStatus('connecting');
        void probeAgentHealthQuick(normalizedUrl, 3000, !isAutoRetry).then((health) => {
          if (manualDisconnectRef.current || connectAttemptNonceRef.current !== attemptNonce) {
            return;
          }
          if (!health.ok) {
            setStatus('disconnected');
            markTunnelOffline(
              normalizedUrl,
              health.error || (health.status ? `HTTP ${health.status}` : 'unreachable'),
            );
            return;
          }
          openSocketConnection(normalizedUrl);
        });
        return;
      }

      setTunnelUrl(normalizedUrl);
      openSocketConnection(normalizedUrl);
    },
    [tunnelUrl, isLocalPcAudioHost, cleanupSocket, markTunnelOffline, openSocketConnection],
  );
  handleConnectRef.current = handleConnect;

  // Startup Auto-Connect:
  // - Local/Desktop mode: waits until localBackendReady (/api/health ok) before opening Socket.io.
  // - Remote Web UI: only connects to a health-verified saved tunnel URL; NEVER probes :3001 unless localBridgeEnabled is explicitly turned on.
  const autoConnectRanRef = useRef(false);
  useEffect(() => {
    if (autoConnectRanRef.current) return;
    const isDesktop = Boolean(window.ariaDesktop?.isDesktop);
    const shouldAutoConnect = isDesktop
      ? profileSettingsRef.current.autoConnectDesktop
      : profileSettingsRef.current.autoConnectWeb;
    if (!shouldAutoConnect || manualDisconnectRef.current) {
      autoConnectRanRef.current = true;
      return;
    }

    const port = profileSettingsRef.current.agentPort || 3001;
    const localUrl = `http://127.0.0.1:${port}`;
    const savedUrl = tunnelUrl.trim();
    const allowRemoteLocal = Boolean(profileSettingsRef.current.localBridgeEnabled);

    if (isLocalPcAudioHost) {
      // Wait for local pc-agent /api/health to succeed BEFORE opening Socket.io
      if (!localBackendReady) return;
      autoConnectRanRef.current = true;
      if (savedUrl && isCloudflareTunnelOrigin(savedUrl)) {
        deadTunnelsRef.current.add(savedUrl);
        try {
          localStorage.removeItem(URL_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
      }
      const preferred =
        typeof window !== 'undefined' && /^https?:\/\/(127\.0\.0\.1|localhost):3001$/i.test(window.location.origin)
          ? window.location.origin
          : localUrl;
      setTunnelUrl(preferred);
      if (!manualDisconnectRef.current) {
        handleConnectRef.current(preferred);
      }
      return;
    }

    autoConnectRanRef.current = true;
    if (savedUrl) {
      // Never auto-probe ws://127.0.0.1:3001 from a remote HTTPS/non-local origin unless explicitly enabled
      if (!isLocalPageOrigin() && !allowRemoteLocal && isLoopbackAgentUrl(savedUrl)) {
        return;
      }
      if (isCloudflareTunnelOrigin(savedUrl)) {
        void (async () => {
          const check = await probeAgentHealthQuick(savedUrl, 3000);
          if (check.ok && !manualDisconnectRef.current) {
            handleConnectRef.current(savedUrl, false, true);
            return;
          }
          markTunnelOffline(
            savedUrl,
            check.error || (check.status ? `HTTP ${check.status}` : 'unreachable'),
          );
          if (isLocalPageOrigin() || allowRemoteLocal) {
            const probe = await probeBridgeReachability('', port, false, allowRemoteLocal);
            if (probe.state === 'granted' && probe.reachableUrl && !manualDisconnectRef.current) {
              setTunnelUrl(probe.reachableUrl);
              handleConnectRef.current(probe.reachableUrl, false, true);
            }
          }
        })();
        return;
      }
      handleConnectRef.current(savedUrl);
      return;
    }

    // Only auto-probe local pc-agent on port 3001 when local origin OR explicitly opted in
    if (isLocalPageOrigin() || allowRemoteLocal) {
      void probeBridgeReachability('', port, false, allowRemoteLocal).then((probe) => {
        if (probe.state === 'granted' && probe.reachableUrl && !manualDisconnectRef.current) {
          setTunnelUrl(probe.reachableUrl);
          handleConnectRef.current(probe.reachableUrl);
        }
      });
    }
  }, [isLocalPcAudioHost, localBackendReady, markTunnelOffline, tunnelUrl]);

  const dispatchTracks = useCallback(
    (
      rawQueries: string[],
      mode: 'replace' | 'queue_next' | 'queue_end',
      opts?: { originalPhrase?: string },
    ): {
      ok: boolean;
      deduped?: boolean;
      queued: boolean;
      requestId: string;
      queries: string[];
      error?: string;
    } => {
      const queries = rawQueries.map((q) => q.trim()).filter(Boolean);
      const firstReqId = generateRequestId();
      const socket = socketRef.current;

      if (queries.length === 0) {
        return {
          ok: false,
          queued: false,
          requestId: firstReqId,
          queries: [],
          error: 'No song queries provided.',
        };
      }

      if (!socket || !socket.connected) {
        return {
          ok: false,
          queued: mode !== 'replace',
          requestId: firstReqId,
          queries,
          error:
            'PC Executor is disconnected. Connect to your Cloudflare Tunnel URL first.',
        };
      }

      const dispatchKey = `${mode}:${queries.map((q) => q.toLowerCase()).join('|')}`;
      const now = Date.now();
      if (
        lastDispatchRef.current &&
        lastDispatchRef.current.key === dispatchKey &&
        now - lastDispatchRef.current.at < DISPATCH_DEBOUNCE_MS
      ) {
        return {
          ok: true,
          deduped: true,
          queued: mode !== 'replace',
          requestId: activeRequestIdRef.current || firstReqId,
          queries,
        };
      }
      lastDispatchRef.current = { key: dispatchKey, at: now };

      lastDispatchMetaRef.current = {
        phrase: opts?.originalPhrase || queries[0],
        resolvedTitle: null,
        targetQuery: queries[0],
        timestamp: now,
      };

      if (mode === 'replace') {
        if (activeRequestIdRef.current) {
          supersededRequestIdsRef.current.add(activeRequestIdRef.current);
        }
        activeRequestIdRef.current = firstReqId;
        setPipelineStage('tunnel');

        // Always dispatch PLAY_YT for first track + individual QUEUE_YT for remainder
        // so both updated and legacy PC Agents handle multi-song cleanly.
        socket.emit('execute_command', {
          type: 'PLAY_YT',
          query: queries[0],
          mode: 'replace',
          requestId: firstReqId,
        });

        queries.slice(1).forEach((q, idx) => {
          socket.emit('execute_command', {
            type: 'QUEUE_YT',
            query: q,
            mode: 'queue_next',
            position: 'end',
            requestId: `${firstReqId}_q${idx + 1}`,
          });
        });

        return {
          ok: true,
          queued: false,
          requestId: firstReqId,
          queries,
        };
      }

      const position = mode === 'queue_next' ? 'next' : 'end';
      const ordered = mode === 'queue_next' ? [...queries].reverse() : queries;
      ordered.forEach((q, idx) => {
        socket.emit('execute_command', {
          type: 'QUEUE_YT',
          query: q,
          mode: 'queue_next',
          position,
          requestId: `${firstReqId}_${idx + 1}`,
        });
      });

      return {
        ok: true,
        queued: true,
        requestId: firstReqId,
        queries,
      };
    },
    [],
  );

  const handlePlayPause = useCallback(async () => {
    const type = pcState.state === 'Playing' ? 'PAUSE' : 'RESUME';
    await executePcCommand({ type });
  }, [pcState.state, executePcCommand]);

  const handleStop = useCallback(async () => {
    manualStopGuardRef.current = true;
    ariaSpeech.cancelSpeech();
    if (voiceInput.wakeWordEnabled) {
      if (voiceInput.wakeState === 'active') {
        voiceInput.cancelActiveToStandby();
      }
    } else if (voiceInput.isListening) {
      voiceInput.stopListening({ submitIfBuffered: false });
    }
    if (activeRequestIdRef.current) {
      supersededRequestIdsRef.current.add(activeRequestIdRef.current);
    }
    activeRequestIdRef.current = null;
    await executePcCommand({ type: 'STOP' });
  }, [executePcCommand, ariaSpeech, voiceInput]);

  const handleSkip = useCallback(async () => {
    if (activeRequestIdRef.current) {
      supersededRequestIdsRef.current.add(activeRequestIdRef.current);
    }
    await executePcCommand({ type: 'SKIP_NEXT' });
  }, [executePcCommand]);

  const handleCancelDownload = useCallback(async () => {
    const reqId = pcState.activeRequestId || activeRequestIdRef.current;
    if (reqId) {
      supersededRequestIdsRef.current.add(reqId);
    }
    await executePcCommand({ type: 'CANCEL_DOWNLOAD', requestId: reqId });
  }, [pcState.activeRequestId, executePcCommand]);

  const handleClearQueue = useCallback(async () => {
    await executePcCommand({ type: 'CLEAR_QUEUE' });
  }, [executePcCommand]);

  const handleRemoveQueueItem = useCallback(
    async (requestId: string) => {
      await executePcCommand({ type: 'REMOVE_QUEUE_ITEM', requestId });
    },
    [executePcCommand],
  );

  const handleRetryActive = useCallback(async () => {
    await executePcCommand({ type: 'RETRY_ACTIVE' });
  }, [executePcCommand]);

  const handleRetryQueueItem = useCallback(
    async (requestId: string) => {
      await executePcCommand({ type: 'RETRY_QUEUE_ITEM', requestId });
    },
    [executePcCommand],
  );

  const handleToggleAutoCacheAll = useCallback(
    async (enabled: boolean) => {
      setPcState((prev) => ({ ...prev, autoCacheAll: enabled }));
      await executePcCommand({ type: 'SET_AUTO_CACHE_ALL', enabled });
    },
    [executePcCommand],
  );

  const handleToggleDownloadsPaused = useCallback(
    async (paused: boolean) => {
      setPcState((prev) => ({ ...prev, downloadsPaused: paused }));
      await executePcCommand({ type: 'SET_DOWNLOADS_PAUSED', paused });
    },
    [executePcCommand],
  );

  const handleRetrySkippedTrack = useCallback(
    async (id: string) => {
      await executePcCommand({ type: 'RETRY_SKIPPED_TRACK', id });
    },
    [executePcCommand],
  );

  const handleDismissSkippedTrack = useCallback(
    async (id: string) => {
      await executePcCommand({ type: 'DISMISS_SKIPPED_TRACK', id });
    },
    [executePcCommand],
  );

  const handleDismissAllSkipped = useCallback(async () => {
    await executePcCommand({ type: 'DISMISS_ALL_SKIPPED' });
  }, [executePcCommand]);

  const handleToggleAnnounceSkipped = useCallback(() => {
    setAnnounceSkipped((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ANNOUNCE_SKIPPED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleShuffleQueue = useCallback(async () => {
    if (pcState.queue.length < 2) return;
    const items = pcState.queue.map((q) => q.query).filter(Boolean);
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    await executePcCommand({ type: 'CLEAR_QUEUE' });
    dispatchTracks(items, 'queue_end');
  }, [pcState.queue, executePcCommand, dispatchTracks]);

  const handleClearCache = useCallback(async () => {
    setIsClearingCache(true);
    try {
      await executePcCommand({ type: 'CLEAR_CACHE' });
    } finally {
      setIsClearingCache(false);
    }
  }, [executePcCommand]);

  const handleToggleDiscordAlertsEnabled = useCallback(() => {
    setDiscordAlertsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(DISCORD_ALERTS_ENABLED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleToggleDiscordAlertsMute = useCallback(() => {
    setDiscordAlertsMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(DISCORD_ALERTS_MUTED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleTestDiscordAlert = useCallback(async () => {
    setIsTestingDiscord(true);
    try {
      // Ensure Discord DM toast alerts are enabled when explicitly testing
      if (!discordAlertsEnabledRef.current) {
        discordAlertsEnabledRef.current = true;
        setDiscordAlertsEnabled(true);
        try {
          localStorage.setItem(DISCORD_ALERTS_ENABLED_STORAGE_KEY, 'true');
        } catch {
          // Ignore storage errors
        }
      }

      const testSender = userName?.trim() ? `${userName.trim()} (Test)` : 'Alex (Test)';
      const testMessage = 'Hey! Just testing the Discord DM voice alert pipeline.';
      const sock = socketRef.current;

      if (sock && sock.connected) {
        const res = await executePcCommand({
          type: 'TEST_DISCORD_ALERT',
          sender: testSender,
          message: testMessage,
        });
        if (res.ok && res.dispatchedViaSocket) {
          return;
        }
      }

      // Fallback when PC Agent is disconnected or legacy version does not support TEST_DISCORD_ALERT
      handleIncomingDiscordDmRef.current({
        id: `test_dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sender: testSender,
        message: testMessage,
        timestamp: new Date().toISOString(),
      });
    } finally {
      setIsTestingDiscord(false);
    }
  }, [executePcCommand, userName]);

  const handleSaveDiscordSettings = useCallback(
    async (opts: { token?: string; enabled?: boolean; clearToken?: boolean }) => {
      setIsSavingDiscord(true);
      try {
        const res = await executePcCommand({
          type: 'SET_DISCORD_SETTINGS',
          ...opts,
        });
        if (res.discord && typeof res.discord === 'object') {
          setDiscordStatusOverride(res.discord as DiscordListenerStatus);
        }
      } finally {
        setIsSavingDiscord(false);
      }
    },
    [executePcCommand],
  );

  const handleToggleDiscordConnect = useCallback(
    async (forceReconnect = false) => {
      if (status !== 'connected') {
        openSettingsAt('discord');
        return;
      }
      const effective = discordStatusOverride ?? pcState.discord;
      if (!effective?.hasToken) {
        openSettingsAt('discord');
        return;
      }
      const isFailed =
        effective.state === 'auth_failed' ||
        effective.state === 'error' ||
        Boolean(effective.errorCode);

      setIsSavingDiscord(true);
      try {
        const res = await executePcCommand(
          forceReconnect || isFailed
            ? { type: 'TOGGLE_DISCORD_LISTENER', reconnect: true }
            : {
                type: 'TOGGLE_DISCORD_LISTENER',
                enabled: !(effective.connected || effective.connecting),
              },
          60000,
        );
        if (res.discord && typeof res.discord === 'object') {
          setDiscordStatusOverride(res.discord as DiscordListenerStatus);
        }
      } finally {
        setIsSavingDiscord(false);
      }
    },
    [status, discordStatusOverride, pcState.discord, executePcCommand],
  );

  const handleRunDiscordDiagnostics = useCallback(async () => {
    setIsRunningDiscordDiagnostics(true);
    try {
      const res = await executePcCommand({ type: 'RUN_DISCORD_DIAGNOSTICS' }, 30000);
      if (res && res.ok) {
        setDiscordDiagnostics(res as unknown as DiscordDiagnosticsResult);
      } else {
        setErrorMessage(
          String(res?.error || 'Discord diagnostics failed — check PC agent connection.'),
        );
      }
    } finally {
      setIsRunningDiscordDiagnostics(false);
    }
  }, [executePcCommand]);

  const handleInspectOnlineUser = useCallback(
    async (nextIndex = 0) => {
      setIsInspectingOnlineUser(true);
      try {
        const res = await executePcCommand(
          { type: 'INSPECT_ONLINE_DISCORD_USER', index: nextIndex },
          30000,
        );
        if (res && res.ok) {
          setDiscordInspection(res as unknown as DiscordOnlineUserInspection);
        } else {
          setErrorMessage(
            String(res?.error || 'Could not inspect online Discord user.'),
          );
        }
      } finally {
        setIsInspectingOnlineUser(false);
      }
    },
    [executePcCommand],
  );

  const handleInstallMissingDeps = useCallback(
    async (packages: string[]) => {
      setIsInstallingDeps(true);
      try {
        const res = await executePcCommand(
          { type: 'INSTALL_MISSING_DEPS', packages },
          90000,
        );
        if (res.discord && typeof res.discord === 'object') {
          setDiscordStatusOverride(res.discord as DiscordListenerStatus);
        }
        if (!res.ok && res.error) {
          setErrorMessage(String(res.error));
        }
      } finally {
        setIsInstallingDeps(false);
      }
    },
    [executePcCommand],
  );

  const handleVolumeChange = useCallback(
    (level: number) => {
      ariaSpeech.notifyManualVolumeChange();
      voiceInput.notifyManualVolumeChange();
      setPcState((prev) => ({ ...prev, volume: level }));
      if (volumeTimerRef.current !== null) {
        window.clearTimeout(volumeTimerRef.current);
      }
      volumeTimerRef.current = window.setTimeout(() => {
        void executePcCommand({ type: 'VOLUME', value: level });
      }, 100);
    },
    [executePcCommand, ariaSpeech, voiceInput],
  );

  const handleDrawerPlayTracks = useCallback(
    (
      queries: string[],
      mode: 'replace' | 'queue_next' | 'queue_end',
      sourceList?: { id: string; name: string },
    ) => {
      const { resolved } = resolveTracksWithAliases(queries, miniDbRef.current);
      const res = dispatchTracks(resolved, mode);
      const summary =
        mode === 'replace'
          ? resolved.length > 1
            ? `Playing "${resolved[0]}" + queued ${resolved.length - 1} more${sourceList ? ` from "${sourceList.name}"` : ''}`
            : `Playing "${resolved[0]}"`
          : `Queued ${resolved.length} track(s)${sourceList ? ` from "${sourceList.name}"` : ''}`;

      setActiveMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: res.ok
            ? summary
            : res.error || 'Connect to your Aria Agent first.',
          timestamp: new Date().toISOString(),
          requestId: mode === 'replace' && res.ok ? res.requestId : undefined,
          toolTraces: [
            {
              id: `drawer-${Date.now()}`,
              requestId: mode === 'replace' ? res.requestId : undefined,
              name: 'play_tracks',
              args: { queries: resolved, mode },
              ok: res.ok,
              summary: res.ok ? summary : res.error || 'Disconnected',
            },
          ],
        },
      ]);
      if (res.ok) {
        setDrawerOpen(false);
      }
    },
    [dispatchTracks, setActiveMessages],
  );

  const handleSendPrompt = useCallback(
    async (
      promptText: string,
      opts?: { voiceFix?: VoiceFixMetadata; attachments?: ChatImageAttachment[] },
    ) => {
      const attachments = opts?.attachments && opts.attachments.length > 0 ? opts.attachments : undefined;
      const initialRoute = resolveModelRoute({
        prompt: promptText,
        hasImages: Boolean(attachments && attachments.length > 0),
        override:
          profileSettingsRef.current.autoModelRouting === false
            ? String(profileSettingsRef.current.manualModelOverride || selectedModel)
            : 'auto',
        allowPaidModels: false,
      });

      const userMsg: AssistantMessage = {
        id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        text: promptText,
        timestamp: new Date().toISOString(),
        voiceFix: opts?.voiceFix,
        attachments,
      };

      const streamMsgId = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const recentHistory = messages
        .filter((m) => m.role !== 'error' && m.text.trim().length > 0)
        .slice(-8)
        .map((m) => ({
          role: m.role as 'user' | 'assistant',
          text: m.text,
        }));

      setActiveMessages((prev) => [...prev, userMsg]);
      ariaSpeech.cancelSpeech();

      const upsertAssistantBubble = (
        text: string,
        ttfbMs?: number,
        toolTraces?: ToolActionTrace[],
        requestId?: string,
        quickPicks?: QuickPickOption[],
        importPreview?: ImportPreviewData,
        speakBubble = false,
        extra?: {
          modelRoute?: ModelRouteMeta;
          generatedImage?: GeneratedImageCard;
          projectCard?: ProjectActionCard;
          commandLog?: CommandLogDetail;
        },
      ) => {
        setActiveMessages((prev) => {
          const exists = prev.some((m) => m.id === streamMsgId);
          if (!exists) {
            return [
              ...prev,
              {
                id: streamMsgId,
                role: 'assistant',
                text,
                timestamp: new Date().toISOString(),
                ttfbMs,
                requestId,
                toolTraces,
                quickPicks,
                importPreview,
                modelRoute: extra?.modelRoute ?? {
                  tier: initialRoute.tier,
                  badgeLabel: initialRoute.badgeLabel,
                  preferredModel: initialRoute.preferredModel,
                  resolvedModel: initialRoute.resolvedModel,
                  taskType: initialRoute.taskType,
                  reason: initialRoute.reason,
                  isAuto: initialRoute.isAuto,
                  escalated: initialRoute.escalated,
                  usingFreeFallback: initialRoute.usingFreeFallback,
                },
                generatedImage: extra?.generatedImage,
                projectCard: extra?.projectCard,
                commandLog: extra?.commandLog,
              },
            ];
          }
          return prev.map((m) =>
            m.id === streamMsgId
              ? {
                  ...m,
                  text,
                  ttfbMs: ttfbMs ?? m.ttfbMs,
                  requestId: requestId ?? m.requestId,
                  toolTraces: toolTraces ?? m.toolTraces,
                  quickPicks: quickPicks ?? m.quickPicks,
                  importPreview: importPreview ?? m.importPreview,
                  modelRoute: extra?.modelRoute ?? m.modelRoute,
                  generatedImage: extra?.generatedImage ?? m.generatedImage,
                  projectCard: extra?.projectCard ?? m.projectCard,
                  commandLog: extra?.commandLog ?? m.commandLog,
                }
              : m,
          );
        });
        if (speakBubble && text) {
          ariaSpeech.speak(text, { interrupt: true, dedupeKey: streamMsgId });
        }
      };

      // 0A. Image Generation intent (only when no vision image attached)
      if (!attachments) {
        const imgIntent = detectImageGenIntent(promptText);
        if (imgIntent.isImageGen) {
          setIsThinking(true);
          setActiveToolLabel('Checking image generation model...');
          try {
            const resp = await fetch('/api/images/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                prompt: imgIntent.imagePrompt,
                aspectRatio: imgIntent.aspectRatio,
              }),
            });
            const data = (await resp.json().catch(() => ({}))) as GeneratedImageCard & {
              error?: string;
            };
            upsertAssistantBubble(
              data.ok
                ? `Generated image for "${imgIntent.imagePrompt}".`
                : 'Image generation is paused because it requires a paid Gemini API key.',
              undefined,
              [
                {
                  id: `img-${Date.now()}`,
                  name: 'generate_image',
                  args: { prompt: imgIntent.imagePrompt, aspectRatio: imgIntent.aspectRatio },
                  ok: Boolean(data.ok),
                  summary: data.ok ? 'Image generated' : 'Paid API key required for image generation',
                },
              ],
              undefined,
              undefined,
              undefined,
              false,
              {
                generatedImage: {
                  prompt: imgIntent.imagePrompt,
                  aspectRatio: imgIntent.aspectRatio,
                  ok: Boolean(data.ok),
                  code: data.code,
                  message: data.message || data.error,
                  dataUrl: data.dataUrl,
                  imageUrl: data.imageUrl,
                  fileName: data.fileName,
                  localPath: data.localPath,
                },
              },
            );
          } catch (err) {
            upsertAssistantBubble(
              `Could not reach the image generation route: ${err instanceof Error ? err.message : 'Unknown error'}`,
            );
          } finally {
            setIsThinking(false);
            setActiveToolLabel(null);
          }
          return;
        }

        // 0B. Local Project Inspector / Error Fixer / Upgrader intent
        const inspectIntent = detectInspectProjectIntent(promptText);
        if (inspectIntent.isInspect && inspectIntent.targetPath) {
          const inspectRoute = resolveModelRoute({
            prompt: promptText,
            isProjectInspect: true,
            allowPaidModels: false,
          });
          setIsThinking(true);
          setActiveToolLabel(`Scanning ${inspectIntent.targetPath} (${inspectRoute.badgeLabel})...`);
          try {
            const checkRes = await callPcControlApi<{
              ok?: boolean;
              message?: string;
              projectName?: string;
              projectPath?: string;
              tree?: string[];
              files?: Array<{ path: string; content: string }>;
              errors?: string[];
            }>('/api/workspace/check', { projectPath: inspectIntent.targetPath });

            if (!checkRes || !checkRes.ok) {
              upsertAssistantBubble(
                checkRes?.message ||
                  `I couldn't inspect "${inspectIntent.targetPath}". Make sure your local PC agent is running and the folder path exists.`,
              );
              return;
            }

            setActiveToolLabel(`Analyzing & ${inspectIntent.mode === 'upgrade' ? 'upgrading' : 'fixing'} (${inspectRoute.badgeLabel})...`);
            const aiResp = await fetch('/api/ai/inspect-fix-project', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                mode: inspectIntent.mode,
                projectName: checkRes.projectName,
                tree: checkRes.tree,
                errors: checkRes.errors,
                files: checkRes.files,
                userPrompt: promptText,
              }),
            });
            const aiData = (await aiResp.json().catch(() => ({}))) as {
              ok?: boolean;
              summary?: string;
              errorsFixed?: string[];
              upgradesApplied?: string[];
              changes?: Array<{ path: string; content: string }>;
              modelRoute?: ModelRouteMeta;
              error?: string;
            };
            if (!aiData.ok) {
              upsertAssistantBubble(aiData.error || 'Project analysis failed.');
              return;
            }

            let filesChanged: string[] = [];
            let backupPath: string | null = null;
            if (
              inspectIntent.mode !== 'inspect' &&
              Array.isArray(aiData.changes) &&
              aiData.changes.length > 0
            ) {
              const applyRes = await callPcControlApi<{
                ok?: boolean;
                filesChanged?: string[];
                backupPath?: string | null;
              }>('/api/workspace/apply-fixes', {
                projectPath: checkRes.projectPath,
                changes: aiData.changes,
                createBackup: true,
              });
              filesChanged = applyRes?.filesChanged || [];
              backupPath = applyRes?.backupPath || null;
            }

            upsertAssistantBubble(
              aiData.summary || `Finished ${inspectIntent.mode} on ${checkRes.projectName}.`,
              undefined,
              [
                {
                  id: `proj-${Date.now()}`,
                  name: `project_${inspectIntent.mode}`,
                  args: { path: checkRes.projectPath },
                  ok: true,
                  summary: `${filesChanged.length} file(s) updated`,
                },
              ],
              undefined,
              undefined,
              undefined,
              false,
              {
                modelRoute: aiData.modelRoute,
                projectCard: {
                  kind: inspectIntent.mode,
                  projectName: checkRes.projectName || 'Project',
                  projectPath: checkRes.projectPath || inspectIntent.targetPath,
                  filesChanged,
                  errorsFound: checkRes.errors,
                  errorsFixed: aiData.errorsFixed,
                  upgradesApplied: aiData.upgradesApplied,
                  backupPath,
                  summary: aiData.summary,
                  modelBadge: aiData.modelRoute?.badgeLabel,
                },
              },
            );
          } finally {
            setIsThinking(false);
            setActiveToolLabel(null);
          }
          return;
        }

        // 0C. Code & Website Builder intent
        const buildIntent = detectBuildProjectIntent(promptText);
        if (buildIntent.isBuild) {
          const buildRoute = resolveModelRoute({
            prompt: promptText,
            isCodeBuild: true,
            override:
              profileSettingsRef.current.autoModelRouting === false
                ? String(profileSettingsRef.current.manualModelOverride || 'auto')
                : 'auto',
            allowPaidModels: false,
          });
          setIsThinking(true);
          setActiveToolLabel(`Building project files (${buildRoute.badgeLabel})...`);
          try {
            const aiResp = await fetch('/api/ai/build-project', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                prompt: promptText,
                requestedPath: buildIntent.targetPath,
                override:
                  profileSettingsRef.current.autoModelRouting === false
                    ? profileSettingsRef.current.manualModelOverride
                    : 'auto',
              }),
            });
            const aiData = (await aiResp.json().catch(() => ({}))) as {
              ok?: boolean;
              projectName?: string;
              summary?: string;
              installDeps?: boolean;
              files?: Array<{ path: string; content: string }>;
              modelRoute?: ModelRouteMeta;
              error?: string;
            };
            if (!aiData.ok || !Array.isArray(aiData.files) || aiData.files.length === 0) {
              upsertAssistantBubble(
                aiData.error || "I couldn't generate project files right now.",
              );
              return;
            }

            const writeRes = await callPcControlApi<{
              ok?: boolean;
              projectName?: string;
              projectPath?: string;
              filesCreated?: string[];
              previewFile?: string | null;
              message?: string;
            }>('/api/workspace/build', {
              requestedPath: buildIntent.targetPath || '',
              projectName: aiData.projectName || 'aria-project',
              defaultProjectsDir: profileSettingsRef.current.defaultProjectsDir || '',
              files: aiData.files,
            });

            if (!writeRes || !writeRes.ok) {
              upsertAssistantBubble(
                `${aiData.summary || 'Generated project files,'} though writing them to disk needs your local PC agent running (${writeRes?.message || 'agent offline'}).`,
                undefined,
                undefined,
                undefined,
                undefined,
                undefined,
                false,
                { modelRoute: aiData.modelRoute },
              );
              return;
            }

            let installedDeps = false;
            if (aiData.installDeps && writeRes.projectPath) {
              setActiveToolLabel('Installing dependencies...');
              const installRes = await callPcControlApi<{ ok?: boolean }>(
                '/api/workspace/install-deps',
                { projectPath: writeRes.projectPath },
              );
              installedDeps = Boolean(installRes?.ok);
            }

            upsertAssistantBubble(
              `Built "${writeRes.projectName}" at ${writeRes.projectPath}. ${aiData.summary || ''}`.trim(),
              undefined,
              [
                {
                  id: `build-${Date.now()}`,
                  name: 'build_project',
                  args: { path: writeRes.projectPath },
                  ok: true,
                  summary: `Created ${(writeRes.filesCreated || []).length} files`,
                },
              ],
              undefined,
              undefined,
              undefined,
              false,
              {
                modelRoute: aiData.modelRoute,
                projectCard: {
                  kind: 'build',
                  projectName: writeRes.projectName || aiData.projectName || 'Project',
                  projectPath: writeRes.projectPath || '',
                  filesCreated: writeRes.filesCreated || [],
                  installedDeps,
                  previewFile: writeRes.previewFile || null,
                  summary: aiData.summary,
                  modelBadge: aiData.modelRoute?.badgeLabel,
                },
              },
            );
          } finally {
            setIsThinking(false);
            setActiveToolLabel(null);
          }
          return;
        }
      }

      const executeLinkImport = async (
        url: string,
        mode: 'replace' | 'queue_end' | 'save_only',
        listName?: string,
        ttfbMs?: number,
        traceId?: string,
      ) => {
        setIsThinking(true);
        setActiveToolLabel('Extracting public track metadata on Aria Agent...');
        try {
          const res = await executePcCommand(
            {
              type: 'IMPORT_PLAYLIST_URL',
              url,
              mode,
              listName,
            },
            18000,
          );

          if (res.forwarded === true) {
            upsertAssistantBubble(
              `Your running Aria Agent needs to be updated to v${AGENT_VERSION} to import Apple Music links. Click "Update & Restart Aria Agent" on the left panel.`,
              ttfbMs,
              [
                {
                  id: traceId || `imp-${Date.now()}`,
                  name: 'import_music_link',
                  args: { url, mode },
                  ok: false,
                  summary: `Aria Agent update required (v${AGENT_VERSION})`,
                },
              ],
            );
            return;
          }

          if (!res.ok) {
            const errMsg = String(
              res.importError ||
                res.error ||
                'Playlist is private or could not be parsed. Paste the track names as text instead.',
            );
            upsertAssistantBubble(
              errMsg,
              ttfbMs,
              [
                {
                  id: traceId || `imp-${Date.now()}`,
                  name: 'import_music_link',
                  args: { url, mode },
                  ok: false,
                  summary: `Import failed: ${errMsg}`,
                },
              ],
            );
            return;
          }

          const importedTracks = Array.isArray(res.tracks)
            ? (res.tracks as ImportPreviewTrack[])
            : [];
          const trackQueries = importedTracks.map((t) => t.query).filter(Boolean);
          const importedSource =
            res.source === 'spotify' ? ('spotify' as const) : ('apple_music' as const);
          const importedName = String(res.name || 'Imported Playlist');
          const cachedCount = Number(res.cachedCount) || 0;
          const totalCount = Number(res.totalCount) || importedTracks.length;

          let savedList!: MusicList;
          updateMiniDb((prev) => {
            const out = saveMusicList(prev, {
              id: typeof res.listId === 'string' ? res.listId : undefined,
              name: importedName,
              tracks: trackQueries,
              source: importedSource,
              sourceUrl: String(res.sourceUrl || url),
              sourceChatId: activeChatId,
              setAsLatest: true,
            });
            savedList = out.list;
            return out.db;
          });

          const reqId =
            typeof res.requestId === 'string' ? res.requestId : undefined;
          if (mode === 'replace' && reqId) {
            if (activeRequestIdRef.current) {
              supersededRequestIdsRef.current.add(activeRequestIdRef.current);
            }
            activeRequestIdRef.current = reqId;
            setPipelineStage('tunnel');
          }

          const preview: ImportPreviewData = {
            listId: savedList.id,
            name: savedList.name,
            source: importedSource,
            sourceUrl: String(res.sourceUrl || url),
            mode,
            totalCount,
            cachedCount,
            tracks: importedTracks,
          };

          const replyText =
            mode === 'replace' && trackQueries.length > 0
              ? `Imported "${savedList.name}" (${totalCount} tracks, ${cachedCount} cached). Starting "${trackQueries[0]}"${trackQueries.length > 1 ? ` and pre-downloading #2 in background.` : '.'}`
              : mode === 'queue_end'
                ? `Imported "${savedList.name}" (${totalCount} tracks, ${cachedCount} cached) and appended all tracks to queue.`
                : `Imported "${savedList.name}" (${totalCount} tracks, ${cachedCount} cached) into Mini DB.`;

          upsertAssistantBubble(
            replyText,
            ttfbMs,
            [
              {
                id: traceId || `imp-${Date.now()}`,
                requestId: reqId,
                name: 'import_music_link',
                args: { url, mode, listName: savedList.name },
                ok: true,
                summary: `Imported "${savedList.name}" (${totalCount} tracks · ${cachedCount} cached)`,
              },
            ],
            reqId,
            undefined,
            preview,
            true,
          );
        } finally {
          setIsThinking(false);
          setActiveToolLabel(null);
        }
      };

      // 0. Deterministic PC Control Intent Pre-Router (apps, commands, timed power)
      const pcIntent = preRoutePcIntent(promptText);
      if (pcIntent) {
        setIsThinking(true);
        try {
          if (pcIntent.kind === 'cancel_power') {
            setActiveToolLabel('Cancelling scheduled power timer...');
            const res = await handlePcCancelPower();
            upsertAssistantBubble(res.message, undefined, [
              {
                id: `pc-cancel-${Date.now()}`,
                name: 'pc_power_cancel',
                args: {},
                ok: res.ok,
                summary: res.ok ? 'Power timer cleared' : 'Timer check complete',
              },
            ], undefined, undefined, undefined, true);
            return;
          }

          if (pcIntent.kind === 'open_app') {
            setActiveToolLabel(`Opening ${pcIntent.app}...`);
            const res = await handlePcOpenApp(pcIntent.app);
            upsertAssistantBubble(res.message, undefined, [
              {
                id: `pc-open-${Date.now()}`,
                name: 'pc_open_app',
                args: { app: pcIntent.app },
                ok: res.ok,
                summary: res.ok ? `Opened ${pcIntent.app}` : `Checked ${pcIntent.app}`,
              },
            ], undefined, undefined, undefined, true);
            return;
          }

          if (pcIntent.kind === 'close_app') {
            setActiveToolLabel(`Closing ${pcIntent.app}...`);
            const res = await handlePcCloseApp(pcIntent.app, pcIntent.force);
            upsertAssistantBubble(res.message, undefined, [
              {
                id: `pc-close-${Date.now()}`,
                name: 'pc_close_app',
                args: { app: pcIntent.app, force: pcIntent.force },
                ok: res.ok,
                summary: res.ok ? `Closed ${pcIntent.app}` : `Status for ${pcIntent.app}`,
              },
            ], undefined, undefined, undefined, true);
            return;
          }

          if (pcIntent.kind === 'run_command') {
            setActiveToolLabel(`Running ${pcIntent.shell} command...`);
            const res = await handlePcRunCommand(pcIntent.command, pcIntent.shell, false);
            if (res.needsConfirmation) {
              const pending: PendingConfirmationAction = {
                id: `confirm-cmd-${Date.now()}`,
                kind: 'command',
                label: 'Confirm command before running',
                reason: res.riskReason || 'This command may make sensitive changes to your PC.',
                command: pcIntent.command,
                shell: pcIntent.shell,
                status: 'pending',
              };
              setActiveMessages((prev) => [
                ...prev,
                {
                  id: streamMsgId,
                  role: 'assistant',
                  text: res.message,
                  timestamp: new Date().toISOString(),
                  pendingConfirmation: pending,
                },
              ]);
              return;
            }
            setActiveMessages((prev) => [
              ...prev,
              {
                id: streamMsgId,
                role: 'assistant',
                text: res.message,
                timestamp: new Date().toISOString(),
                toolTraces: [
                  {
                    id: `pc-cmd-${Date.now()}`,
                    name: 'pc_run_command',
                    args: { shell: pcIntent.shell, command: pcIntent.command },
                    ok: res.ok,
                    summary: res.ok ? `Ran ${pcIntent.shell} command` : 'Command finished with notice',
                  },
                ],
                commandLog: res.commandLog,
              },
            ]);
            ariaSpeech.speak(res.message, { interrupt: true, dedupeKey: streamMsgId });
            return;
          }

          if (pcIntent.kind === 'power_status') {
            setActiveToolLabel('Checking active power timer...');
            const res = await handlePcPowerStatus();
            upsertAssistantBubble(res.message, undefined, [
              {
                id: `pc-pwr-status-${Date.now()}`,
                name: 'pc_power_status',
                args: {},
                ok: res.ok,
                summary:
                  res.active && res.scheduledPower
                    ? `Active timer: ${res.scheduledPower.action} in ${formatShortDuration(res.scheduledPower.remainingSeconds)}`
                    : 'No active power timer',
              },
            ], undefined, undefined, undefined, true);
            return;
          }

          if (pcIntent.kind === 'power_reminder') {
            setActiveToolLabel('Setting power timer reminder...');
            const res = await handlePcPowerReminder(pcIntent.remindBeforeSeconds);
            upsertAssistantBubble(res.message, undefined, [
              {
                id: `pc-pwr-rem-${Date.now()}`,
                name: 'pc_power_reminder',
                args: { remindBeforeSeconds: pcIntent.remindBeforeSeconds },
                ok: res.ok,
                summary: res.ok
                  ? `Reminder set: ${formatShortDuration(pcIntent.remindBeforeSeconds)} before`
                  : 'No active timer for reminder',
              },
            ], undefined, undefined, undefined, true);
            return;
          }

          if (pcIntent.kind === 'power') {
            let targetAction: PcPowerActionType | null = null;
            if (pcIntent.action === 'active') {
              targetAction = scheduledPower?.action ?? null;
              if (!targetAction) {
                const statusRes = await handlePcPowerStatus();
                targetAction = statusRes.scheduledPower?.action ?? null;
              }
              if (!targetAction) {
                upsertAssistantBubble(
                  "There's no active restart, shutdown, sleep, or lock timer to update right now. Try saying \"restart PC in 5 min\".",
                  undefined,
                  [
                    {
                      id: `pc-pwr-upd-miss-${Date.now()}`,
                      name: 'pc_power_status',
                      args: {},
                      ok: false,
                      summary: 'No active timer to update',
                    },
                  ],
                  undefined,
                  undefined,
                  undefined,
                  true,
                );
                return;
              }
            } else {
              targetAction = pcIntent.action;
            }

            const needsGate = targetAction === 'shutdown' || targetAction === 'restart';
            setActiveToolLabel(`Preparing ${targetAction}...`);
            const res = await handlePcPowerAction(
              targetAction,
              pcIntent.delaySeconds,
              !needsGate,
              pcIntent.remindBeforeSeconds,
            );
            if (res.needsConfirmation) {
              const durationLabel = formatShortDuration(pcIntent.delaySeconds);
              const pending: PendingConfirmationAction = {
                id: `confirm-pwr-${Date.now()}`,
                kind: 'power',
                label: `Confirm PC ${targetAction}`,
                reason:
                  pcIntent.delaySeconds > 0
                    ? `This will ${pcIntent.isUpdate ? 'update' : 'schedule'} a real PC ${targetAction} in ${durationLabel}${
                        pcIntent.remindBeforeSeconds
                          ? ` (reminder ${formatShortDuration(pcIntent.remindBeforeSeconds)} before)`
                          : ''
                      }.`
                    : `This will ${targetAction} your PC immediately.`,
                powerAction: targetAction,
                delaySeconds: pcIntent.delaySeconds,
                remindBeforeSeconds: pcIntent.remindBeforeSeconds,
                status: 'pending',
              };
              setActiveMessages((prev) => [
                ...prev,
                {
                  id: streamMsgId,
                  role: 'assistant',
                  text: res.message,
                  timestamp: new Date().toISOString(),
                  toolTraces: [
                    {
                      id: `pc-pwr-check-${Date.now()}`,
                      name: 'pc_power_confirm',
                      args: {
                        action: targetAction,
                        delaySeconds: pcIntent.delaySeconds,
                        remindBeforeSeconds: pcIntent.remindBeforeSeconds,
                      },
                      ok: true,
                      summary:
                        pcIntent.delaySeconds > 0
                          ? `Ready to ${targetAction}: ${durationLabel}`
                          : `Ready to ${targetAction} PC`,
                    },
                  ],
                  pendingConfirmation: pending,
                },
              ]);
              return;
            }
            const badgeSummary = res.ok
              ? pcIntent.delaySeconds > 0
                ? `${res.updated ? 'Updated' : 'Scheduled'} ${targetAction}: ${formatShortDuration(pcIntent.delaySeconds)}`
                : targetAction === 'lock'
                  ? 'Locked PC screen'
                  : targetAction === 'sleep'
                    ? 'PC going to sleep'
                    : `${targetAction.charAt(0).toUpperCase() + targetAction.slice(1)}ing PC now`
              : `Power action failed`;
            upsertAssistantBubble(res.message, undefined, [
              {
                id: `pc-pwr-${Date.now()}`,
                name: 'pc_power',
                args: {
                  action: targetAction,
                  delaySeconds: pcIntent.delaySeconds,
                  remindBeforeSeconds: pcIntent.remindBeforeSeconds,
                },
                ok: res.ok,
                summary: badgeSummary,
              },
            ], undefined, undefined, undefined, true);
            return;
          }
        } finally {
          setIsThinking(false);
          setActiveToolLabel(null);
        }
      }

      // 1. Deterministic Intent Pre-Router (replay last, multi-song split, cross-chat list, feedback)
      const preRouted = preRouteMusicIntent(
        promptText,
        miniDbRef.current,
        lastDispatchMetaRef.current,
      );

      if (preRouted) {
        if (preRouted.kind === 'negative_feedback') {
          updateMiniDb((prev) =>
            applyCorrectionFeedback(prev, {
              wrongPhrase: preRouted.wrongPhrase,
              wrongTitle: preRouted.wrongTitle,
              chosenQuery: preRouted.replacementQuery,
            }),
          );

          if (preRouted.replacementQuery) {
            const res = dispatchTracks([preRouted.replacementQuery], 'replace', {
              originalPhrase: preRouted.wrongPhrase,
            });
            upsertAssistantBubble(
              res.ok
                ? `Got it — demoted "${preRouted.wrongTitle || preRouted.wrongPhrase}" and playing "${preRouted.replacementQuery}".`
                : res.error || 'Disconnected.',
              undefined,
              [
                {
                  id: `fb-${Date.now()}`,
                  requestId: res.requestId,
                  name: 'correction_learning',
                  args: {
                    wrong: preRouted.wrongTitle,
                    chosen: preRouted.replacementQuery,
                  },
                  ok: res.ok,
                  summary: `Learned: "${preRouted.wrongPhrase}" → "${preRouted.replacementQuery}"`,
                },
              ],
              res.ok ? res.requestId : undefined,
              undefined,
              undefined,
              true,
            );
            return;
          }

          const altPicks: QuickPickOption[] = miniDbRef.current.history
            .filter((h) => h.resolvedTitle !== preRouted.wrongTitle)
            .slice(0, 4)
            .map((h) => ({
              id: `alt_${h.id}`,
              label: `Play "${h.resolvedTitle}"`,
              kind: 'play_single',
              queries: [
                h.videoId
                  ? `https://www.youtube.com/watch?v=${h.videoId}`
                  : h.resolvedTitle,
              ],
              mode: 'replace',
              correctionPhrase: preRouted.wrongPhrase,
            }));

          upsertAssistantBubble(
            `Understood — lowered confidence for "${preRouted.wrongTitle || preRouted.wrongPhrase}". Tell me the exact song name or pick one below:`,
            undefined,
            [
              {
                id: `fb-${Date.now()}`,
                name: 'correction_learning',
                args: { demoted: preRouted.wrongTitle },
                ok: true,
                summary: `Demoted match for "${preRouted.wrongPhrase}"`,
              },
            ],
            undefined,
            altPicks.length > 0 ? altPicks : undefined,
            undefined,
            true,
          );
          return;
        }

        if (preRouted.kind === 'import_link') {
          await executeLinkImport(
            preRouted.url,
            preRouted.mode,
            preRouted.listName,
          );
          return;
        }

        if (preRouted.kind === 'control') {
          if (
            (preRouted.action === 'stop' || preRouted.action === 'skip') &&
            activeRequestIdRef.current
          ) {
            supersededRequestIdsRef.current.add(activeRequestIdRef.current);
            if (preRouted.action === 'stop') {
              activeRequestIdRef.current = null;
            }
          }
          const cmdType =
            preRouted.action === 'pause'
              ? 'PAUSE'
              : preRouted.action === 'resume'
                ? 'RESUME'
                : preRouted.action === 'skip'
                  ? 'SKIP_NEXT'
                  : preRouted.action === 'clear_queue'
                    ? 'CLEAR_QUEUE'
                    : 'STOP';
          const res = await executePcCommand({ type: cmdType });
          const ok = Boolean(res.ok);
          upsertAssistantBubble(
            ok
              ? preRouted.action === 'stop'
                ? 'Stopped playback.'
                : preRouted.action === 'skip' && res.title
                  ? `Skipped to "${String(res.title)}".`
                  : `Executed ${preRouted.action}.`
              : String(res.error || 'Command failed.'),
            undefined,
            [
              {
                id: `ctrl-${Date.now()}`,
                name: 'control_music',
                args: { action: preRouted.action },
                ok,
                summary: summarizeToolResult(
                  'control_music',
                  { action: preRouted.action },
                  res,
                ),
              },
            ],
            undefined,
            undefined,
            undefined,
            preRouted.action !== 'stop',
          );
          return;
        }

        if (preRouted.kind === 'replay_last') {
          if (preRouted.isGenericPlay && pcState.state === 'Paused' && pcState.audioUrl) {
            const resumeRes = await executePcCommand({ type: 'RESUME' });
            upsertAssistantBubble(
              resumeRes.ok
                ? `Resuming "${pcState.title || 'your music'}"...`
                : 'Connect your PC Agent when you are ready to resume playback.',
              undefined,
              [
                {
                  id: `resume-${Date.now()}`,
                  name: 'control_music',
                  args: { action: 'resume' },
                  ok: Boolean(resumeRes.ok),
                  summary: resumeRes.ok
                    ? `Resumed "${pcState.title || 'music'}"`
                    : 'Waiting for PC connection',
                },
              ],
              undefined,
              undefined,
              undefined,
              true,
            );
            return;
          }

          const db = miniDbRef.current;
          const fallbackHistory = db.lastPlayedTrack ?? db.history[0] ?? null;
          const fallbackList =
            !fallbackHistory && db.lists.length > 0
              ? (resolveListByNameOrLatest(db) ?? db.lists[0])
              : null;
          const fallbackQueue =
            !fallbackHistory && !fallbackList && pcState.queue.length > 0
              ? pcState.queue[0]
              : null;

          if (!fallbackHistory && (!fallbackList || fallbackList.tracks.length === 0) && !fallbackQueue) {
            const vibeStarterPicks: QuickPickOption[] = [
              {
                id: `qp_vibe_lofi_${Date.now()}`,
                label: 'Chill Lofi Beats',
                kind: 'prompt',
                promptText: 'Pick a chill lofi track for me and play it',
              },
              {
                id: `qp_vibe_pop_${Date.now()}`,
                label: 'Upbeat Pop Hits',
                kind: 'prompt',
                promptText: 'Pick a popular upbeat pop song and play it',
              },
              {
                id: `qp_vibe_night_${Date.now()}`,
                label: 'Late Night Acoustic',
                kind: 'prompt',
                promptText: 'Pick a relaxing late night acoustic song and play it',
              },
              {
                id: `qp_vibe_sinhala_${Date.now()}`,
                label: 'Sinhala Chill',
                kind: 'prompt',
                promptText: 'Pick a chill Sinhala song and play it',
              },
            ];
            upsertAssistantBubble(
              'No previous song in Mini DB yet — want me to pick a song you might like, or tell me what vibe you want?',
              undefined,
              [
                {
                  id: `replay-${Date.now()}`,
                  name: 'replay_last_track',
                  args: { mode: preRouted.mode },
                  ok: true,
                  summary: 'No saved track yet — offered starter vibes',
                },
              ],
              undefined,
              vibeStarterPicks,
              undefined,
              true,
            );
            return;
          }

          if (fallbackQueue && !fallbackHistory && !fallbackList) {
            const res = await executePcCommand({ type: 'SKIP_NEXT' });
            const qTitle = fallbackQueue.title || fallbackQueue.query;
            upsertAssistantBubble(
              res.ok
                ? `Starting "${qTitle}" from your queue...`
                : 'Ready to play once your PC Agent reconnects.',
              undefined,
              [
                {
                  id: `replay-${Date.now()}`,
                  name: 'replay_last_track',
                  args: { mode: preRouted.mode, title: qTitle },
                  ok: true,
                  summary: `Queued track: "${qTitle}"`,
                },
              ],
              undefined,
              undefined,
              undefined,
              true,
            );
            return;
          }

          if (fallbackList && fallbackList.tracks.length > 0 && !fallbackHistory) {
            const { resolved } = resolveTracksWithAliases(fallbackList.tracks, db);
            const res = dispatchTracks(resolved, preRouted.mode, {
              originalPhrase: fallbackList.name,
            });
            upsertAssistantBubble(
              res.ok
                ? `Playing "${resolved[0]}" from your "${fallbackList.name}" list...`
                : 'Your saved list is ready — connect your PC Agent to start playback.',
              undefined,
              [
                {
                  id: `replay-${Date.now()}`,
                  requestId: res.requestId,
                  name: 'replay_last_track',
                  args: { mode: preRouted.mode, title: resolved[0] },
                  ok: res.ok,
                  summary: res.ok
                    ? `Playing from "${fallbackList.name}": "${resolved[0]}"`
                    : 'Waiting for PC connection',
                },
              ],
              res.queued ? undefined : res.requestId,
              undefined,
              undefined,
              true,
            );
            return;
          }

          const last = fallbackHistory!;
          const replayQuery = last.videoId
            ? `https://www.youtube.com/watch?v=${last.videoId}`
            : last.resolvedTitle || last.query;
          const res = dispatchTracks([replayQuery], preRouted.mode, {
            originalPhrase: last.query || last.resolvedTitle,
          });
          upsertAssistantBubble(
            !res.ok
              ? `I found "${last.resolvedTitle}" in your history — connect your PC Agent when you want to play it.`
              : preRouted.mode === 'queue_next'
                ? `Queued "${last.resolvedTitle}" next.`
                : `Playing "${last.resolvedTitle}"...`,
            undefined,
            [
              {
                id: `replay-${Date.now()}`,
                requestId: res.requestId,
                name: 'replay_last_track',
                args: { mode: preRouted.mode, title: last.resolvedTitle },
                ok: res.ok,
                summary: res.ok
                  ? `Playing: "${last.resolvedTitle}"`
                  : 'Waiting for PC connection',
              },
            ],
            res.queued ? undefined : res.requestId,
            undefined,
            undefined,
            true,
          );
          return;
        }

        if (preRouted.kind === 'save_and_play_list') {
          let list!: MusicList;
          updateMiniDb((prev) => {
            const res = saveMusicList(prev, {
              name: preRouted.name,
              tracks: preRouted.tracks,
              sourceChatId: activeChatId,
              setAsLatest: true,
            });
            list = res.list;
            return res.db;
          });
          if (preRouted.autoPlay) {
            const { resolved } = resolveTracksWithAliases(
              list.tracks,
              miniDbRef.current,
            );
            const res = dispatchTracks(resolved, 'replace');
            upsertAssistantBubble(
              res.ok
                ? `Saved "${list.name}" (${list.tracks.length} tracks). Playing "${resolved[0]}" and queuing ${resolved.length - 1} more.`
                : `Saved "${list.name}" to Mini DB, but PC is disconnected: ${res.error}`,
              undefined,
              [
                {
                  id: `list-${Date.now()}`,
                  requestId: res.requestId,
                  name: 'manage_music_list',
                  args: { action: 'play', name: list.name, tracks: resolved },
                  ok: res.ok,
                  summary: res.ok
                    ? `Playing list "${list.name}" (${resolved.length} tracks)`
                    : `Saved list "${list.name}"`,
                },
              ],
              res.ok ? res.requestId : undefined,
              undefined,
              undefined,
              true,
            );
          } else {
            upsertAssistantBubble(
              `Saved "${list.name}" (${list.tracks.length} tracks) to Mini DB.`,
              undefined,
              [
                {
                  id: `list-${Date.now()}`,
                  name: 'manage_music_list',
                  args: { action: 'save', name: list.name },
                  ok: true,
                  summary: `Saved "${list.name}" (${list.tracks.length} tracks)`,
                },
              ],
              undefined,
              [
                {
                  id: `qp_play_${list.id}`,
                  label: `Play "${list.name}"`,
                  kind: 'play_list',
                  listId: list.id,
                  listName: list.name,
                  queries: list.tracks,
                  mode: 'replace',
                },
              ],
              undefined,
              true,
            );
          }
          return;
        }

        if (preRouted.kind === 'play_tracks') {
          const res = dispatchTracks(preRouted.queries, preRouted.mode, {
            originalPhrase: promptText,
          });
          if (res.deduped) {
            upsertAssistantBubble(`Already handling "${preRouted.queries[0]}".`);
            return;
          }

          const restCount = Math.max(0, preRouted.queries.length - 1);
          const listLabel = preRouted.sourceListName
            ? ` from "${preRouted.sourceListName}"`
            : '';
          const aliasNote = preRouted.resolvedFromAlias
            ? ` (alias ${preRouted.resolvedFromAlias})`
            : '';

          const initialText = !res.ok
            ? `Connect your PC Agent when you are ready to play "${preRouted.queries[0]}".`
            : preRouted.mode === 'replace'
              ? restCount > 0
                ? `Playing "${preRouted.queries[0]}"${listLabel} and queued ${restCount} more (${preRouted.queries.slice(1).join(', ')}).`
                : `Searching YouTube for "${preRouted.queries[0]}"${aliasNote}...`
              : `Queued ${preRouted.queries.length} track(s)${listLabel}: ${preRouted.queries.join(', ')}.`;

          if (!res.ok) setPipelineStage('idle');

          upsertAssistantBubble(
            initialText,
            undefined,
            [
              {
                id: `pre-${Date.now()}`,
                requestId: res.requestId,
                name: 'play_tracks',
                args: { queries: preRouted.queries, mode: preRouted.mode },
                ok: res.ok,
                summary: !res.ok
                  ? res.error || 'Waiting for PC connection'
                  : preRouted.mode === 'replace'
                    ? restCount > 0
                      ? `Playing "${preRouted.queries[0]}" + queued ${restCount}`
                      : `Searching: "${preRouted.queries[0]}"`
                    : `Queued (${preRouted.mode}): ${preRouted.queries.join(', ')}`,
              },
            ],
            res.queued ? undefined : res.requestId,
            preRouted.quickPicks,
            undefined,
            true,
          );
          return;
        }
      }

      // 2. Gemini AI Stream with compact Cross-Chat Memory Context Packet & Auto Model Router
      setIsThinking(true);
      setPipelineStage('ai');
      setActiveToolLabel(`Routing via ${initialRoute.badgeLabel}...`);

      const memoryContext = buildMemoryContextPacket(
        miniDbRef.current,
        promptText,
        pcState,
      );

      const effDiscord = discordStatusOverride ?? pcState.discord;
      const lastDc = discordHistoryRef.current[0] ?? null;
      const pcContext = {
        connected: status === 'connected',
        state: pcState.state,
        title: pcState.title,
        volume: pcState.volume,
        queueLength: pcState.queue?.length ?? 0,
        userName: profileSettingsRef.current.userName,
        voiceTone: profileSettingsRef.current.voiceTone,
        discordAlertStyle: profileSettingsRef.current.discordAlertStyle,
        profileNotes: profileSettingsRef.current.profileNotes,
        trainDbRecords: trainRecords.slice(0, 25),
        discordContext: {
          connected: Boolean(effDiscord?.connected),
          username: effDiscord?.username ?? null,
          lastSender: lastDc?.sender ?? null,
          lastPreview: lastDc?.message ?? null,
          lastIsServerMention: Boolean(lastDc?.guildId || lastDc?.isServerMention),
        },
        memoryContext,
      };

      let streamBubbleCreated = false;
      const useAutoRouting = profileSettingsRef.current.autoModelRouting !== false;
      const effectiveModelParam = useAutoRouting
        ? 'auto'
        : String(profileSettingsRef.current.manualModelOverride || selectedModel);

      try {
        let turnResult = await consumeAiSseStream(
          {
            model: effectiveModelParam,
            autoModelRouting: useAutoRouting,
            message: promptText,
            history: recentHistory,
            pcContext,
            images: attachments?.map((att) => ({
              name: att.name,
              mimeType: att.mimeType,
              dataBase64: att.dataBase64,
            })),
          },
          (delta, ttfb) => {
            setLastTtfbMs(ttfb);
            if (!streamBubbleCreated) {
              streamBubbleCreated = true;
              upsertAssistantBubble(delta, ttfb);
            } else {
              setActiveMessages((prev) =>
                prev.map((m) =>
                  m.id === streamMsgId ? { ...m, text: m.text + delta } : m,
                ),
              );
            }
          },
          resolveAiEndpointCandidates('/api/ai/stream'),
          {
            agentVersion: pcState.agentVersion || null,
            webBridgeUrl: resolveWebBridgeBase(),
            candidateBases: resolveAiCandidateBases(),
            connectionMode:
              status !== 'connected'
                ? 'disconnected'
                : isCloudflareTunnelOrigin(connectedAgentOriginRef.current || tunnelUrl)
                  ? 'tunnel'
                  : isLocalPcAudioHost
                    ? 'desktop_local'
                    : 'web_local',
            socket: socketRef.current,
            isDesktopOrLocal: isLocalPcAudioHost,
            healthCache: agentHealthCacheRef.current,
          },
        );

        setLastTtfbMs(turnResult.ttfbMs);
        if (turnResult.modelRoute) {
          const routedMeta = turnResult.modelRoute;
          setActiveMessages((prev) =>
            prev.map((m) =>
              m.id === streamMsgId ? { ...m, modelRoute: routedMeta } : m,
            ),
          );
        }

        if (turnResult.toolCalls.length > 0) {
          // A. Handle immediate play_tracks / legacy play/queue calls
          const playTracksCall = turnResult.toolCalls.find(
            (c) =>
              c.name === 'play_tracks' ||
              c.name === 'play_youtube_music' ||
              c.name === 'queue_youtube_music',
          );

          if (playTracksCall) {
            const rawQueries = Array.isArray(playTracksCall.arguments?.queries)
              ? (playTracksCall.arguments.queries as unknown[])
                  .map((q) => String(q || '').trim())
                  .filter(Boolean)
              : [
                  String(
                    playTracksCall.arguments?.query ??
                      playTracksCall.arguments?.song_name ??
                      '',
                  ).trim(),
                ].filter(Boolean);

            const { resolved } = resolveTracksWithAliases(
              rawQueries,
              miniDbRef.current,
            );

            const rawMode = String(playTracksCall.arguments?.mode ?? '');
            const mode: 'replace' | 'queue_next' | 'queue_end' =
              playTracksCall.name === 'queue_youtube_music'
                ? 'queue_end'
                : rawMode === 'queue_next' || rawMode === 'queue_end'
                  ? rawMode
                  : 'replace';

            const res = dispatchTracks(resolved, mode, {
              originalPhrase: promptText,
            });
            if (res.deduped) {
              upsertAssistantBubble(
                `Already handling "${resolved[0]}".`,
                turnResult.ttfbMs,
              );
              return;
            }

            const restCount = Math.max(0, resolved.length - 1);
            const trace: ToolActionTrace = {
              id: playTracksCall.id,
              requestId: res.requestId,
              name: playTracksCall.name,
              args: playTracksCall.arguments ?? {},
              ok: res.ok,
              summary: !res.ok
                ? res.error || 'Waiting for PC connection'
                : mode === 'replace'
                  ? restCount > 0
                    ? `Playing "${resolved[0]}" + queued ${restCount}`
                    : `Searching: "${resolved[0]}"`
                  : `Queued ${resolved.length} track(s)`,
            };

            const initialText = !res.ok
              ? `Connect your PC Agent when you are ready to play "${resolved[0]}".`
              : mode === 'replace'
                ? restCount > 0
                  ? `Playing "${resolved[0]}" and queued ${restCount} more (${resolved.slice(1).join(', ')}).`
                  : `Searching YouTube for "${resolved[0]}"...`
                : `Added ${resolved.length} track(s) to queue: ${resolved.join(', ')}.`;

            if (!res.ok) setPipelineStage('idle');

            upsertAssistantBubble(
              initialText,
              turnResult.ttfbMs,
              [trace],
              res.queued ? undefined : res.requestId,
              undefined,
              undefined,
              true,
            );
            return;
          }

          // B. Handle replay_last_track
          const replayCall = turnResult.toolCalls.find(
            (c) => c.name === 'replay_last_track',
          );
          if (replayCall) {
            const mode =
              replayCall.arguments?.mode === 'queue_next'
                ? 'queue_next'
                : 'replace';
            const db = miniDbRef.current;
            const last = db.lastPlayedTrack ?? db.history[0] ?? null;
            const fallbackList =
              !last && db.lists.length > 0
                ? (resolveListByNameOrLatest(db) ?? db.lists[0])
                : null;

            if (!last && (!fallbackList || fallbackList.tracks.length === 0)) {
              const vibeStarterPicks: QuickPickOption[] = [
                {
                  id: `qp_vibe_lofi_${Date.now()}`,
                  label: 'Chill Lofi Beats',
                  kind: 'prompt',
                  promptText: 'Pick a chill lofi track for me and play it',
                },
                {
                  id: `qp_vibe_pop_${Date.now()}`,
                  label: 'Upbeat Pop Hits',
                  kind: 'prompt',
                  promptText: 'Pick a popular upbeat pop song and play it',
                },
                {
                  id: `qp_vibe_night_${Date.now()}`,
                  label: 'Late Night Acoustic',
                  kind: 'prompt',
                  promptText: 'Pick a relaxing late night acoustic song and play it',
                },
              ];
              upsertAssistantBubble(
                'No previous song in Mini DB yet — want me to pick a song you might like, or tell me what vibe you want?',
                turnResult.ttfbMs,
                [
                  {
                    id: replayCall.id,
                    name: 'replay_last_track',
                    args: replayCall.arguments ?? {},
                    ok: true,
                    summary: 'No saved track yet — offered starter vibes',
                  },
                ],
                undefined,
                vibeStarterPicks,
                undefined,
                true,
              );
              return;
            }

            if (fallbackList && fallbackList.tracks.length > 0 && !last) {
              const { resolved } = resolveTracksWithAliases(fallbackList.tracks, db);
              const res = dispatchTracks(resolved, mode, {
                originalPhrase: fallbackList.name,
              });
              upsertAssistantBubble(
                res.ok
                  ? `Playing "${resolved[0]}" from "${fallbackList.name}"...`
                  : `Found "${fallbackList.name}" in Mini DB — connect your PC Agent when ready to play.`,
                turnResult.ttfbMs,
                [
                  {
                    id: replayCall.id,
                    requestId: res.requestId,
                    name: 'replay_last_track',
                    args: { mode, title: resolved[0] },
                    ok: res.ok,
                    summary: res.ok
                      ? `Playing "${resolved[0]}"`
                      : 'Waiting for PC connection',
                  },
                ],
                res.queued ? undefined : res.requestId,
                undefined,
                undefined,
                true,
              );
              return;
            }

            const replayQuery = last!.videoId
              ? `https://www.youtube.com/watch?v=${last!.videoId}`
              : last!.resolvedTitle || last!.query;
            const res = dispatchTracks([replayQuery], mode, {
              originalPhrase: last!.query || last!.resolvedTitle,
            });
            upsertAssistantBubble(
              !res.ok
                ? `Found "${last!.resolvedTitle}" in your history — connect your PC Agent when ready to play.`
                : mode === 'queue_next'
                  ? `Queued "${last!.resolvedTitle}" next.`
                  : `Playing "${last!.resolvedTitle}"...`,
              turnResult.ttfbMs,
              [
                {
                  id: replayCall.id,
                  requestId: res.requestId,
                  name: 'replay_last_track',
                  args: { mode, title: last!.resolvedTitle },
                  ok: res.ok,
                  summary: res.ok
                    ? `Playing: "${last!.resolvedTitle}"`
                    : 'Waiting for PC connection',
                },
              ],
              res.queued ? undefined : res.requestId,
              undefined,
              undefined,
              true,
            );
            return;
          }

          // B.5 Handle import_music_link
          const importCall = turnResult.toolCalls.find(
            (c) => c.name === 'import_music_link',
          );
          if (importCall) {
            const urlArg = String(importCall.arguments?.url ?? '').trim();
            const rawMode = String(importCall.arguments?.mode ?? 'save_only');
            const mode: 'replace' | 'queue_end' | 'save_only' =
              rawMode === 'replace' || rawMode === 'queue_end'
                ? rawMode
                : 'save_only';
            const listNameArg =
              typeof importCall.arguments?.listName === 'string'
                ? importCall.arguments.listName
                : undefined;
            await executeLinkImport(
              urlArg,
              mode,
              listNameArg,
              turnResult.ttfbMs,
              importCall.id,
            );
            return;
          }

          // C. Handle manage_music_list / control_music / set_volume / get_pc_status
          setPipelineStage('tunnel');
          const traces: ToolActionTrace[] = [];
          const toolResults: Array<{
            call_id: string;
            name: string;
            result: string;
          }> = [];
          let quickPicksForReply: QuickPickOption[] | undefined;

          for (const call of turnResult.toolCalls) {
            let execResult: Record<string, unknown>;

            if (call.name === 'manage_music_list') {
              const action = String(call.arguments?.action ?? 'list');
              const name =
                typeof call.arguments?.name === 'string'
                  ? call.arguments.name
                  : undefined;
              const tracksArg = Array.isArray(call.arguments?.tracks)
                ? (call.arguments.tracks as unknown[])
                    .map((t) => String(t || '').trim())
                    .filter(Boolean)
                : [];
              const indexNum =
                typeof call.arguments?.index === 'number'
                  ? Math.round(call.arguments.index)
                  : undefined;

              if (action === 'save') {
                if (tracksArg.length === 0) {
                  execResult = { ok: false, error: 'No tracks provided to save.' };
                } else {
                  let list!: MusicList;
                  updateMiniDb((prev) => {
                    const res = saveMusicList(prev, {
                      name: name || 'Suggested List',
                      tracks: tracksArg,
                      sourceChatId: activeChatId,
                      setAsLatest: true,
                    });
                    list = res.list;
                    return res.db;
                  });
                  quickPicksForReply = [
                    {
                      id: `qp_play_${list.id}`,
                      label: `Play "${list.name}"`,
                      kind: 'play_list',
                      listId: list.id,
                      listName: list.name,
                      queries: list.tracks,
                      mode: 'replace',
                    },
                    {
                      id: `qp_q_${list.id}`,
                      label: `Queue "${list.name}"`,
                      kind: 'play_list',
                      listId: list.id,
                      listName: list.name,
                      queries: list.tracks,
                      mode: 'queue_end',
                    },
                  ];
                  execResult = {
                    ok: true,
                    saved: true,
                    listId: list.id,
                    name: list.name,
                    trackCount: list.tracks.length,
                  };
                }
              } else if (action === 'play') {
                const list = resolveListByNameOrLatest(miniDbRef.current, name);
                if (!list || list.tracks.length === 0) {
                  execResult = {
                    ok: false,
                    error:
                      "I didn't find a saved list with that name yet — paste a song name or playlist link and I'll play it right away.",
                  };
                } else {
                  const selectedTracks =
                    indexNum && indexNum >= 1
                      ? [list.tracks[indexNum - 1]].filter(Boolean)
                      : list.tracks;
                  if (selectedTracks.length === 0) {
                    execResult = {
                      ok: false,
                      error: `Track #${indexNum} does not exist in "${list.name}".`,
                    };
                  } else {
                    const { resolved } = resolveTracksWithAliases(
                      selectedTracks,
                      miniDbRef.current,
                    );
                    const res = dispatchTracks(resolved, 'replace');
                    upsertAssistantBubble(
                      res.ok
                        ? resolved.length > 1
                          ? `Playing "${resolved[0]}" from "${list.name}" and queuing ${resolved.length - 1} more.`
                          : `Playing "${resolved[0]}" from "${list.name}"...`
                        : res.error || 'PC disconnected.',
                      turnResult.ttfbMs,
                      [
                        {
                          id: call.id,
                          requestId: res.requestId,
                          name: 'manage_music_list',
                          args: call.arguments ?? {},
                          ok: res.ok,
                          summary: res.ok
                            ? `Playing "${list.name}" (${resolved.length} track${resolved.length > 1 ? 's' : ''})`
                            : res.error || 'Waiting for PC connection',
                        },
                      ],
                      res.ok ? res.requestId : undefined,
                      undefined,
                      undefined,
                      true,
                    );
                    return;
                  }
                }
              } else if (action === 'delete') {
                const list = resolveListByNameOrLatest(miniDbRef.current, name);
                if (!list) {
                  execResult = { ok: false, error: 'That list is not saved in Mini DB yet.' };
                } else {
                  updateMiniDb((prev) => deleteMusicList(prev, list.id));
                  execResult = { ok: true, deleted: list.name };
                }
              } else {
                execResult = {
                  ok: true,
                  lists: miniDbRef.current.lists.map((l) => ({
                    id: l.id,
                    name: l.name,
                    tracks: l.tracks,
                    isLatest: l.id === miniDbRef.current.latestListId,
                  })),
                };
              }

              traces.push({
                id: call.id,
                name: call.name,
                args: call.arguments ?? {},
                ok: Boolean(execResult.ok),
                summary: execResult.ok
                  ? action === 'save'
                    ? `Saved list "${String(execResult.name)}" (${String(execResult.trackCount)} tracks)`
                    : action === 'delete'
                      ? `Deleted list "${String(execResult.deleted)}"`
                      : `Loaded ${miniDbRef.current.lists.length} saved list(s)`
                  : String(execResult.error),
              });
            } else {
              const mapped = mapToolToCommand(call.name, call.arguments ?? {});
              if (!mapped) {
                execResult = {
                  ok: false,
                  error: `Unsupported tool "${call.name}".`,
                };
              } else {
                setActiveToolLabel(mapped.label);
                if (
                  call.name === 'control_music' &&
                  (call.arguments?.action === 'stop' ||
                    call.arguments?.action === 'skip') &&
                  activeRequestIdRef.current
                ) {
                  supersededRequestIdsRef.current.add(activeRequestIdRef.current);
                  if (call.arguments?.action === 'stop') {
                    activeRequestIdRef.current = null;
                  }
                }
                execResult = await executePcCommand(mapped.command);
                if (call.name === 'save_discord_alias' && execResult.ok) {
                  recordTrainSignal({
                    kind: 'discord_alias',
                    inputKey: String(execResult.alias || call.arguments?.alias || ''),
                    targetValue: String(
                      execResult.username ||
                        execResult.userId ||
                        call.arguments?.userId ||
                        call.arguments?.username ||
                        '',
                    ),
                    metadata: {
                      userId: execResult.userId ?? call.arguments?.userId ?? null,
                      channelId: execResult.channelId ?? call.arguments?.channelId ?? null,
                    },
                    confidence: 1,
                    verified: true,
                  });
                }
              }

              traces.push({
                id: call.id,
                name: call.name,
                args: call.arguments ?? {},
                ok: Boolean(execResult.ok),
                summary: summarizeToolResult(
                  call.name,
                  call.arguments ?? {},
                  execResult,
                ),
              });
            }

            let groundedPayload = execResult;
            if (
              (call.name === 'fetch_discord_messages' ||
                call.name === 'fetch_discord_channel_messages') &&
              (!execResult.ok || Number(execResult.messageCount ?? 0) === 0)
            ) {
              const targetLabel = String(
                execResult.target ??
                  call.arguments?.target ??
                  call.arguments?.channelName ??
                  call.arguments?.serverName ??
                  'target',
              );
              const errDetail = !execResult.ok
                ? `Discord returned ${String(execResult.status ?? execResult.errorCode ?? execResult.error ?? 'an error')}`
                : 'no messages returned';
              const strictText = `I don't have any messages for ${targetLabel} (or ${errDetail}).`;
              groundedPayload = {
                ...execResult,
                strictReply: strictText,
                groundingRule:
                  'ZERO_FABRICATION: Reply ONLY with strictReply. Do NOT invent any messages or example conversations.',
              };
            } else if (
              call.name === 'send_discord_message' &&
              !execResult.ok &&
              !execResult.needsConfirmation
            ) {
              groundedPayload = {
                ...execResult,
                groundingRule:
                  'SEND_FAILED: Report that the Discord message FAILED with the exact errorCode/error. NEVER say Sent or delivered.',
              };
            } else if (
              call.name === 'check_discord_presence' ||
              call.name === 'check_discord_friend_status'
            ) {
              groundedPayload = {
                ...execResult,
                groundingRule:
                  'STRICT_PRESENCE: If dmMatched=true and status="offline" (empty activities), report plainly that <name> is offline in DMs. If found=false or checkDmHint=true, tell the user to check or open <name>\'s DM chat in Discord. Never assume online or any game if activities is empty.',
              };
            }

            toolResults.push({
              call_id: call.id,
              name: call.name,
              result: JSON.stringify(groundedPayload),
            });
          }

          // Fast deterministic short-circuit when single Discord send failed, fetch returned empty/failed,
          // or presence target was unknown/missing so the LLM cannot hallucinate
          if (turnResult.toolCalls.length === 1) {
            const onlyCall = turnResult.toolCalls[0];
            const onlyResult = JSON.parse(toolResults[0].result) as Record<string, unknown>;
            if (
              onlyCall.name === 'send_discord_message' &&
              !onlyResult.ok &&
              !onlyResult.needsConfirmation
            ) {
              const codeTag = onlyResult.errorCode
                ? ` (${String(onlyResult.errorCode)})`
                : '';
              const failMsg = `Failed to send Discord message${codeTag}: ${String(onlyResult.error ?? 'Unknown error')}`;
              upsertAssistantBubble(
                failMsg,
                turnResult.ttfbMs,
                traces,
                undefined,
                undefined,
                undefined,
                true,
              );
              setPipelineStage('idle');
              return;
            }
            if (
              (onlyCall.name === 'fetch_discord_messages' ||
                onlyCall.name === 'fetch_discord_channel_messages') &&
              (!onlyResult.ok || Number(onlyResult.messageCount ?? 0) === 0)
            ) {
              const targetLabel = String(
                onlyResult.target ??
                  onlyCall.arguments?.target ??
                  onlyCall.arguments?.channelName ??
                  onlyCall.arguments?.serverName ??
                  'target',
              );
              const errDetail = !onlyResult.ok
                ? `Discord returned ${String(onlyResult.errorCode ?? onlyResult.status ?? onlyResult.error ?? 'an error')}`
                : 'empty history';
              const emptyMsg = `I don't have any messages for ${targetLabel} (or ${errDetail}).`;
              upsertAssistantBubble(
                emptyMsg,
                turnResult.ttfbMs,
                traces,
                undefined,
                undefined,
                undefined,
                true,
              );
              setPipelineStage('idle');
              return;
            }
            if (
              (onlyCall.name === 'check_discord_presence' ||
                onlyCall.name === 'check_discord_friend_status') &&
              (onlyResult.mode === 'single' || typeof onlyResult.found === 'boolean')
            ) {
              const friendObj = onlyResult.friend as Record<string, unknown> | undefined;
              const pSource = String(friendObj?.presenceSource ?? onlyResult.source ?? 'none');
              const pStatus = String(onlyResult.status ?? friendObj?.status ?? 'unknown');
              const dmMatched = Boolean(onlyResult.dmMatched ?? friendObj?.dmMatched);
              const acts = Array.isArray(onlyResult.activities)
                ? onlyResult.activities
                : Array.isArray(friendObj?.activities)
                  ? friendObj.activities
                  : [];
              const nameLabel = String(
                friendObj?.name ?? onlyCall.arguments?.name ?? 'that user',
              );

              // DM-first offline/no-activity match -> report truthful offline DM state immediately (never hallucinate games/online)
              if (onlyResult.ok && onlyResult.found === true && dmMatched && pStatus === 'offline' && acts.length === 0) {
                const offlineMsg =
                  typeof onlyResult.summary === 'string' && onlyResult.summary.trim()
                    ? onlyResult.summary.trim()
                    : `${nameLabel} is offline (matched in DMs; no active status or game).`;
                upsertAssistantBubble(
                  offlineMsg,
                  turnResult.ttfbMs,
                  traces,
                  undefined,
                  undefined,
                  undefined,
                  true,
                );
                setPipelineStage('idle');
                return;
              }

              if (
                !onlyResult.ok ||
                onlyResult.found === false ||
                (!dmMatched && (pSource === 'none' || pStatus === 'unknown'))
              ) {
                const checkDmMsg =
                  typeof onlyResult.summary === 'string' && onlyResult.summary.trim()
                    ? onlyResult.summary.trim()
                    : `${nameLabel} wasn't found in your Discord DMs. Check or open ${nameLabel}'s DM chat in Discord, or share their username/userId so I can save an alias.`;
                upsertAssistantBubble(
                  checkDmMsg,
                  turnResult.ttfbMs,
                  traces,
                  undefined,
                  undefined,
                  undefined,
                  true,
                );
                setPipelineStage('idle');
                return;
              }
            }
            if (onlyCall.name === 'get_discord_server_info' && !onlyResult.ok) {
              const errMsg = String(
                onlyResult.error ?? 'Could not find that Discord server in cache.',
              );
              const avail = Array.isArray(onlyResult.availableGuilds)
                ? (onlyResult.availableGuilds as Array<{ name?: string; id?: string }>)
                    .slice(0, 8)
                    .map((g) => `${g.name || 'Server'} (${g.id || ''})`)
                    .join(', ')
                : '';
              const reply = avail
                ? `I don't know — ${errMsg} Cached servers: ${avail}.`
                : `I don't know — ${errMsg}`;
              upsertAssistantBubble(
                reply,
                turnResult.ttfbMs,
                traces,
                undefined,
                undefined,
                undefined,
                true,
              );
              setPipelineStage('idle');
              return;
            }
          }

          setPipelineStage('ai');
          setActiveToolLabel('Streaming final reply...');

          let followUpText = '';
          turnResult = await consumeAiSseStream(
            {
              model: selectedModel,
              message: promptText,
              history: recentHistory,
              priorSteps: turnResult.priorSteps,
              toolResults,
              pcContext,
            },
            (delta, ttfb) => {
              followUpText += delta;
              upsertAssistantBubble(
                followUpText,
                ttfb,
                traces,
                undefined,
                quickPicksForReply,
              );
            },
            resolveAiEndpointCandidates('/api/ai/stream'),
            {
              agentVersion: pcState.agentVersion || null,
              webBridgeUrl: resolveWebBridgeBase(),
              candidateBases: resolveAiCandidateBases(),
              connectionMode:
                status !== 'connected'
                  ? 'disconnected'
                  : isCloudflareTunnelOrigin(connectedAgentOriginRef.current || tunnelUrl)
                    ? 'tunnel'
                    : isLocalPcAudioHost
                      ? 'desktop_local'
                      : 'web_local',
              socket: socketRef.current,
              isDesktopOrLocal: isLocalPcAudioHost,
              healthCache: agentHealthCacheRef.current,
            },
          );

          const extractStatusTarget = (q: string) => {
            const raw = q.trim().replace(/[?!.]+$/g, '');
            if (
              !/\b(status|online|offline|idle|dnd|presence|playing|listening|activity|discord)\b/i.test(
                raw,
              )
            ) {
              return '';
            }
            const cleaned = raw
              .replace(
                /^(?:please\s+|hey\s+|aria\s+|can\s+you\s+|now\s+|check\s+|get\s+|show\s+|tell\s+me\s+|what(?:'s|\s+is)\s+|is\s+)+/i,
                '',
              )
              .replace(
                /\b(?:right\s+now|currently|now|today|on\s+discord|discord|status|presence|online|offline|playing|listening|doing|activity)\b/gi,
                '',
              )
              .replace(/'s\b/gi, '')
              .replace(/\s+/g, ' ')
              .trim();
            return cleaned && cleaned.length <= 36 ? cleaned : '';
          };
          const statusTargetAfterTool = extractStatusTarget(promptText);
          const finalText =
            followUpText ||
            turnResult.text ||
            (statusTargetAfterTool
              ? `Couldn't find ${statusTargetAfterTool} in your Discord DMs right now. Check or open ${statusTargetAfterTool}'s DM chat in Discord.`
              : 'Done.');
          upsertAssistantBubble(
            finalText,
            turnResult.ttfbMs,
            traces,
            undefined,
            quickPicksForReply,
            undefined,
            true,
          );
          setPipelineStage('idle');
          return;
        }

        // Plain text reply (no tool call) — auto-capture suggested song lists into Mini DB!
        const discordTargetClean = promptText
          .trim()
          .replace(/[?!.]+$/g, '')
          .replace(
            /^(?:please\s+|hey\s+|aria\s+|can\s+you\s+|now\s+|check\s+|get\s+|show\s+|tell\s+me\s+|what(?:'s|\s+is)\s+|is\s+)+/i,
            '',
          )
          .replace(
            /\b(?:right\s+now|currently|now|today|on\s+discord|discord|status|presence|online|offline|playing|listening|doing|activity)\b/gi,
            '',
          )
          .replace(/'s\b/gi, '')
          .replace(/\s+/g, ' ')
          .trim();
        const isDiscordStatusPrompt =
          /\b(status|online|offline|idle|dnd|presence|playing|listening|activity|discord)\b/i.test(
            promptText,
          );
        const finalReply =
          turnResult.text ||
          (isDiscordStatusPrompt
            ? discordTargetClean && discordTargetClean.length <= 36
              ? `Couldn't find ${discordTargetClean} in your Discord DMs right now. Check or open ${discordTargetClean}'s DM chat in Discord.`
              : "Couldn't fetch live Discord status right now — check your open Discord DM chats."
            : "I'm here — tell me a song or vibe you'd like to hear!");
        const extractedTracks = extractNumberedOrBulletedTracks(finalReply);
        let autoQuickPicks: QuickPickOption[] | undefined;

        if (extractedTracks.length >= 2) {
          const suggestedName =
            promptText.length <= 36
              ? promptText.replace(/^(?:give me|suggest|make me|list)\s+/i, '').trim()
              : 'Suggested Mix';
          let list!: MusicList;
          updateMiniDb((prev) => {
            const res = saveMusicList(prev, {
              name: suggestedName || 'Suggested Mix',
              tracks: extractedTracks,
              sourceChatId: activeChatId,
              setAsLatest: true,
            });
            list = res.list;
            return res.db;
          });
          autoQuickPicks = [
            {
              id: `qp_play_${list.id}`,
              label: `Play "${list.name}" (${list.tracks.length})`,
              kind: 'play_list',
              listId: list.id,
              listName: list.name,
              queries: list.tracks,
              mode: 'replace',
            },
            {
              id: `qp_q_${list.id}`,
              label: `Queue All`,
              kind: 'play_list',
              listId: list.id,
              listName: list.name,
              queries: list.tracks,
              mode: 'queue_end',
            },
          ];
        }

        if (!streamBubbleCreated || autoQuickPicks) {
          upsertAssistantBubble(
            finalReply,
            turnResult.ttfbMs,
            undefined,
            undefined,
            autoQuickPicks,
          );
        }
        ariaSpeech.speak(finalReply, { interrupt: true, dedupeKey: streamMsgId });
        setPipelineStage('idle');
      } catch (err) {
        setPipelineStage('idle');
        const errText =
          err instanceof Error ? err.message : 'Failed to communicate with AI.';
        const errorDiagnostic =
          err instanceof AiChatTransportError ? err.diagnostic : undefined;
        setActiveMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'error',
            text: errText,
            timestamp: new Date().toISOString(),
            ...(errorDiagnostic ? { errorDiagnostic } : {}),
          },
        ]);
      } finally {
        setIsThinking(false);
        setActiveToolLabel(null);
      }
    },
    [
      messages,
      selectedModel,
      status,
      pcState,
      activeChatId,
      setActiveMessages,
      updateMiniDb,
      dispatchTracks,
      executePcCommand,
      ariaSpeech,
      trainRecords,
      recordTrainSignal,
      resolveAiEndpointCandidates,
      resolveAiCandidateBases,
      resolveWebBridgeBase,
    ],
  );

  const clearVoiceBannerTimer = useCallback(() => {
    if (voiceBannerTimerRef.current !== null) {
      window.clearTimeout(voiceBannerTimerRef.current);
      voiceBannerTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearVoiceBannerTimer();
    };
  }, [clearVoiceBannerTimer]);

  const handleDismissVoiceBanner = useCallback(() => {
    clearVoiceBannerTimer();
    voiceUndoRef.current = null;
    pendingVoiceOriginRef.current = null;
    setVoiceBanner(null);
  }, [clearVoiceBannerTimer]);

  const handleUndoVoiceBanner = useCallback(() => {
    clearVoiceBannerTimer();
    const undo = voiceUndoRef.current;
    voiceUndoRef.current = null;
    pendingVoiceOriginRef.current = null;
    setVoiceBanner(null);
    if (undo) {
      undo();
    }
  }, [clearVoiceBannerTimer]);

  onVoiceTranscriptRef.current = async (rawText, { autoSend }) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    // 1. Zero-latency fast-path for playback & voice commands (BEFORE any AI corrector)
    const fastCmd = matchFastVoiceCommand(trimmed, {
      commandGuard: voiceInput.commandGuard,
      aliases: miniDbRef.current.aliases,
    });
    if (fastCmd) {
      clearVoiceBannerTimer();
      pendingVoiceOriginRef.current = null;
      let undoFn: (() => void) | null = null;

      switch (fastCmd.action) {
        case 'stop': {
          const wasPlaying = pcState.state === 'Playing';
          void handleStop();
          undoFn = wasPlaying
            ? () => {
                manualStopGuardRef.current = false;
                void executePcCommand({ type: 'RESUME' });
              }
            : null;
          break;
        }
        case 'pause': {
          const wasPlaying = pcState.state === 'Playing';
          ariaSpeech.cancelSpeech();
          void executePcCommand({ type: 'PAUSE' });
          undoFn = wasPlaying
            ? () => {
                void executePcCommand({ type: 'RESUME' });
              }
            : null;
          break;
        }
        case 'resume': {
          ariaSpeech.cancelSpeech();
          manualStopGuardRef.current = false;
          void executePcCommand({ type: 'RESUME' });
          undoFn = () => {
            void executePcCommand({ type: 'PAUSE' });
          };
          break;
        }
        case 'skip': {
          ariaSpeech.cancelSpeech();
          void handleSkip();
          undoFn = null;
          break;
        }
        case 'volume_up': {
          const prevVol = pcState.volume;
          const nextVol = Math.min(100, prevVol + 15);
          handleVolumeChange(nextVol);
          undoFn = () => handleVolumeChange(prevVol);
          break;
        }
        case 'volume_down': {
          const prevVol = pcState.volume;
          const nextVol = Math.max(0, prevVol - 15);
          handleVolumeChange(nextVol);
          undoFn = () => handleVolumeChange(prevVol);
          break;
        }
        case 'mute_music': {
          const prevVol = pcState.volume;
          handleVolumeChange(0);
          undoFn = () => handleVolumeChange(prevVol > 0 ? prevVol : 70);
          break;
        }
        case 'mute_ai': {
          ariaSpeech.mute();
          undoFn = () => ariaSpeech.unmute();
          break;
        }
        case 'unmute_ai': {
          ariaSpeech.unmute();
          undoFn = () => ariaSpeech.mute();
          break;
        }
      }

      voiceUndoRef.current = undoFn;
      setVoiceBanner({
        rawText: trimmed,
        correctedText: fastCmd.label,
        confidence: fastCmd.isFuzzy ? 0.85 : 1,
        changed: fastCmd.isFuzzy || fastCmd.normalized !== fastCmd.label.toLowerCase(),
        source: fastCmd.source,
        needsConfirmation: false,
        actionLabel: fastCmd.label,
        canUndo: Boolean(undoFn),
      });

      voiceBannerTimerRef.current = window.setTimeout(() => {
        voiceUndoRef.current = null;
        setVoiceBanner((prev) => (prev?.actionLabel ? null : prev));
        voiceBannerTimerRef.current = null;
      }, 3000);
      return;
    }

    ariaSpeech.cancelSpeech();
    setIsCorrectingVoice(true);
    try {
      const fixed = await correctVoiceTranscript(
        trimmed,
        miniDbRef.current,
        pcState,
        {
          apiUrls: resolveAiEndpointCandidates('/api/ai/correct-transcript'),
          webBridgeUrl: resolveWebBridgeBase(),
        },
      );

      if (autoSend && fixed.confidence >= 0.75) {
        pendingVoiceOriginRef.current = null;
        if (fixed.changed) {
          updateMiniDb((prev) =>
            trainVoiceAlias(prev, trimmed, fixed.correctedText),
          );
          recordTrainSignal({
            kind: 'stt_correction',
            inputKey: trimmed,
            targetValue: fixed.correctedText,
            confidence: fixed.confidence,
            verified: true,
          });
          setVoiceBanner({
            rawText: trimmed,
            correctedText: fixed.correctedText,
            confidence: fixed.confidence,
            changed: true,
            reason: fixed.reason,
            source: fixed.source,
            needsConfirmation: false,
          });
        } else {
          setVoiceBanner(null);
        }

        await handleSendPrompt(fixed.correctedText, {
          voiceFix: fixed.changed
            ? {
                rawText: trimmed,
                correctedText: fixed.correctedText,
                confidence: fixed.confidence,
              }
            : undefined,
        });
      } else {
        pendingVoiceOriginRef.current = {
          rawText: trimmed,
          correctedText: fixed.correctedText,
          confidence: fixed.confidence,
        };
        setComposerDraft(fixed.correctedText);
        setVoiceBanner({
          rawText: trimmed,
          correctedText: fixed.correctedText,
          confidence: fixed.confidence,
          changed: fixed.changed,
          reason: fixed.reason,
          source: fixed.source,
          needsConfirmation: true,
        });
        window.setTimeout(() => {
          chatInputRef.current?.focus();
        }, 30);
      }
    } finally {
      setIsCorrectingVoice(false);
    }
  };

  const handleComposerSubmit = useCallback(
    (submittedText: string, submitOpts?: { attachments?: ChatImageAttachment[] }) => {
      const trimmed = submittedText.trim();
      const attachments = submitOpts?.attachments;
      if (!trimmed && (!attachments || attachments.length === 0)) return;

      clearVoiceBannerTimer();
      voiceUndoRef.current = null;
      const origin = pendingVoiceOriginRef.current;
      pendingVoiceOriginRef.current = null;

      if (origin && trimmed) {
        const changed =
          normalizePhrase(origin.rawText) !== normalizePhrase(trimmed);
        if (changed) {
          updateMiniDb((prev) => trainVoiceAlias(prev, origin.rawText, trimmed));
          recordTrainSignal({
            kind: 'stt_correction',
            inputKey: origin.rawText,
            targetValue: trimmed,
            confidence: 0.95,
            verified: true,
          });
        }
        setVoiceBanner(
          changed
            ? {
                rawText: origin.rawText,
                correctedText: trimmed,
                confidence: 1,
                changed: true,
                needsConfirmation: false,
              }
            : null,
        );
        void handleSendPrompt(trimmed, {
          voiceFix: changed
            ? {
                rawText: origin.rawText,
                correctedText: trimmed,
                confidence: origin.confidence,
              }
            : undefined,
          attachments,
        });
        return;
      }

      setVoiceBanner(null);
      void handleSendPrompt(trimmed || 'Analyze the attached image.', { attachments });
    },
    [clearVoiceBannerTimer, handleSendPrompt, updateMiniDb],
  );

  const handleConfirmVoiceBanner = useCallback(() => {
    const textToSend =
      composerDraft.trim() || voiceBanner?.correctedText?.trim() || '';
    if (!textToSend) return;
    setComposerDraft('');
    handleComposerSubmit(textToSend);
  }, [composerDraft, voiceBanner, handleComposerSubmit]);

  const handleToggleMic = useCallback(() => {
    if (
      !voiceInput.isListening ||
      (voiceInput.wakeWordEnabled && voiceInput.wakeState === 'standby')
    ) {
      ariaSpeech.cancelSpeech();
    }
    voiceInput.toggleListening();
  }, [ariaSpeech, voiceInput]);

  const handleStartPushToTalk = useCallback(() => {
    if (!voiceInput.isListening) {
      ariaSpeech.cancelSpeech();
      voiceInput.startListening();
    }
  }, [ariaSpeech, voiceInput]);

  const handleStopPushToTalk = useCallback(() => {
    voiceInput.stopListening({ submitIfBuffered: true });
  }, [voiceInput]);

  const handleQuickPick = useCallback(
    (pick: QuickPickOption) => {
      if (pick.kind === 'prompt' && pick.promptText) {
        void handleSendPrompt(pick.promptText);
        return;
      }
      if (pick.queries && pick.queries.length > 0) {
        const mode = pick.mode ?? 'replace';
        if (pick.correctionPhrase && pick.kind === 'play_single') {
          updateMiniDb((prev) =>
            applyCorrectionFeedback(prev, {
              wrongPhrase: pick.correctionPhrase!,
              wrongTitle: pcState.title,
              chosenQuery: pick.queries![0],
            }),
          );
        }
        const res = dispatchTracks(pick.queries, mode, {
          originalPhrase: pick.correctionPhrase || pick.queries[0],
        });
        setActiveMessages((prev) => [
          ...prev,
          {
            id: `qp-res-${Date.now()}`,
            role: 'assistant',
            text: res.ok
              ? mode === 'replace'
                ? `Playing "${pick.queries![0]}"${pick.queries!.length > 1 ? ` + ${pick.queries!.length - 1} queued` : ''}.`
                : `Queued ${pick.queries!.length} track(s).`
              : res.error || 'Connect to your Aria Agent first.',
            timestamp: new Date().toISOString(),
            requestId: mode === 'replace' && res.ok ? res.requestId : undefined,
          },
        ]);
      }
    },
    [dispatchTracks, handleSendPrompt, pcState.title, setActiveMessages, updateMiniDb],
  );

  const handlePlayImportedList = useCallback(
    (preview: ImportPreviewData, mode: 'replace' | 'queue_end') => {
      const queries = preview.tracks.map((t) => t.query).filter(Boolean);
      if (queries.length === 0) return;
      handleDrawerPlayTracks(queries, mode, {
        id: preview.listId,
        name: preview.name,
      });
    },
    [handleDrawerPlayTracks],
  );

  const handleNewChat = useCallback(() => {
    ariaSpeech.cancelSpeech();
    setChatSessions((prev) => {
      const nextNum = prev.length + 1;
      const next = createChatSession(`Session ${nextNum}`);
      setActiveChatId(next.id);
      return [next, ...prev].slice(0, 15);
    });
    setLastTtfbMs(null);
  }, [ariaSpeech]);

  const handleDeleteChat = useCallback(
    (chatId: string) => {
      ariaSpeech.cancelSpeech();
      setChatSessions((prev) => {
        const remaining = prev.filter((c) => c.id !== chatId);
        if (remaining.length === 0) {
          const fresh = createChatSession('Session 1');
          setActiveChatId(fresh.id);
          return [fresh];
        }
        if (activeChatId === chatId) {
          setActiveChatId(remaining[0].id);
        }
        return remaining;
      });
      setLastTtfbMs(null);
    },
    [activeChatId, ariaSpeech],
  );

  const handleSelectChat = useCallback(
    (chatId: string) => {
      ariaSpeech.cancelSpeech();
      setActiveChatId(chatId);
      setLastTtfbMs(null);
    },
    [ariaSpeech],
  );

  const handleClearChat = useCallback(() => {
    ariaSpeech.cancelSpeech();
    setActiveMessages(() => []);
    setLastTtfbMs(null);
  }, [setActiveMessages, ariaSpeech]);

  const callPcControlApi = useCallback(
    async <T extends Record<string, unknown>>(
      pathName: string,
      payload?: Record<string, unknown>,
    ): Promise<T | null> => {
      const url = resolveServerApiUrl(pathName);
      if (!url) return null;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload ?? {}),
        });
        return (await res.json()) as T;
      } catch {
        return null;
      }
    },
    [resolveServerApiUrl],
  );

  const handlePcOpenApp = useCallback(
    async (app: string): Promise<{ ok: boolean; message: string }> => {
      const data = await callPcControlApi<{ ok?: boolean; message?: string }>(
        '/api/pc/open-app',
        { app },
      );
      if (!data) {
        return {
          ok: false,
          message: "Your local PC agent isn't connected right now, so I couldn't open that app yet.",
        };
      }
      return {
        ok: Boolean(data.ok),
        message: String(data.message || (data.ok ? `Opening ${app} for you now.` : `Couldn't open ${app}.`)),
      };
    },
    [callPcControlApi],
  );

  const handlePcCloseApp = useCallback(
    async (app: string, force: boolean): Promise<{ ok: boolean; message: string }> => {
      const data = await callPcControlApi<{ ok?: boolean; message?: string }>(
        '/api/pc/close-app',
        { app, force },
      );
      if (!data) {
        return {
          ok: false,
          message: "Your local PC agent isn't connected right now, so I couldn't close that app.",
        };
      }
      return {
        ok: Boolean(data.ok),
        message: String(data.message || (data.ok ? `Closed ${app}.` : `Couldn't close ${app}.`)),
      };
    },
    [callPcControlApi],
  );

  const handleOpenWorkspacePath = useCallback(
    async (targetPath: string, mode: 'folder' | 'vscode' | 'preview') => {
      const effectiveMode = mode === 'vscode' ? 'vscode' : 'folder';
      await callPcControlApi('/api/workspace/open', {
        path: targetPath,
        mode: effectiveMode,
      });
    },
    [callPcControlApi],
  );

  const handlePcRunCommand = useCallback(
    async (
      command: string,
      shell: 'powershell' | 'cmd',
      confirmed: boolean,
    ): Promise<{
      ok: boolean;
      message: string;
      needsConfirmation?: boolean;
      riskReason?: string;
      commandLog?: CommandLogDetail;
    }> => {
      type RunCmdRes = {
        ok?: boolean;
        message?: string;
        needsConfirmation?: boolean;
        riskReason?: string;
        command?: string;
        shell?: 'powershell' | 'cmd';
        exitCode?: number;
        durationMs?: number;
        stdout?: string;
        stderr?: string;
      };

      const first = await callPcControlApi<RunCmdRes>('/api/pc/run-command', {
        command,
        shell,
        confirmed,
      });
      if (!first) {
        return {
          ok: false,
          message: "Your local PC agent isn't connected right now, so I couldn't run that command.",
        };
      }
      if (first.ok || first.needsConfirmation) {
        return {
          ok: Boolean(first.ok),
          message: String(first.message || 'Done.'),
          needsConfirmation: Boolean(first.needsConfirmation),
          riskReason: first.riskReason,
          commandLog:
            typeof first.exitCode === 'number'
              ? {
                  command: String(first.command || command),
                  shell: first.shell === 'cmd' ? 'cmd' : 'powershell',
                  exitCode: first.exitCode,
                  durationMs: first.durationMs,
                  stdout: first.stdout,
                  stderr: first.stderr,
                }
              : undefined,
        };
      }

      // Self-healing retry loop (up to 2 automatic safe retries)
      const originalError = String(first.stderr || first.stdout || first.message || `Exit ${first.exitCode ?? 1}`).slice(0, 260);
      const attempts: SelfHealAttempt[] = [
        {
          attempt: 1,
          command,
          exitCode: typeof first.exitCode === 'number' ? first.exitCode : 1,
          errorSummary: originalError,
          ok: false,
        },
      ];
      let current = first;
      let lastFixSummary = 'No automatic fix applied.';
      let lastModelBadge = '';

      for (let retry = 1; retry <= 2; retry += 1) {
        try {
          const healResp = await fetch('/api/ai/heal-command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              command: current.command || command,
              shell,
              exitCode: current.exitCode ?? 1,
              stdout: current.stdout || '',
              stderr: current.stderr || current.message || '',
              attempt: retry,
            }),
          });
          const heal = (await healResp.json().catch(() => ({}))) as {
            ok?: boolean;
            canRetry?: boolean;
            risky?: boolean;
            riskReason?: string;
            rootCause?: string;
            fixSummary?: string;
            fixedCommand?: string;
            modelRoute?: ModelRouteMeta;
          };
          if (!heal.ok || !heal.canRetry || !heal.fixedCommand?.trim()) break;
          lastModelBadge = heal.modelRoute?.badgeLabel || '';
          lastFixSummary = heal.fixSummary || heal.rootCause || 'Adjusted command';
          if (heal.risky) {
            return {
              ok: false,
              needsConfirmation: true,
              riskReason: heal.riskReason || lastFixSummary,
              message: `I found a potential fix (${lastFixSummary}), but it needs your confirmation before running.`,
              commandLog: {
                command: heal.fixedCommand,
                shell,
                exitCode: typeof current.exitCode === 'number' ? current.exitCode : 1,
                stdout: current.stdout,
                stderr: current.stderr,
                selfHeal: {
                  originalError,
                  fixApplied: `${lastFixSummary} (awaiting confirmation)`,
                  finalResult: 'Paused for safety confirmation',
                  ok: false,
                  modelBadge: lastModelBadge,
                  attempts,
                },
              },
            };
          }

          const retryRes = await callPcControlApi<RunCmdRes>('/api/pc/run-command', {
            command: heal.fixedCommand.trim(),
            shell,
            confirmed: false,
          });
          if (!retryRes || retryRes.needsConfirmation) break;
          attempts.push({
            attempt: retry + 1,
            command: heal.fixedCommand.trim(),
            exitCode: typeof retryRes.exitCode === 'number' ? retryRes.exitCode : 1,
            fixApplied: lastFixSummary,
            modelBadge: lastModelBadge,
            errorSummary: retryRes.ok ? undefined : String(retryRes.stderr || retryRes.message || '').slice(0, 200),
            ok: Boolean(retryRes.ok),
          });
          current = retryRes;
          if (retryRes.ok) break;
        } catch {
          break;
        }
      }

      const finalOk = Boolean(current.ok);
      return {
        ok: finalOk,
        message: finalOk
          ? `Fixed and ran cleanly: ${lastFixSummary}`
          : String(current.message || 'Command did not succeed after self-heal attempts.'),
        commandLog:
          typeof current.exitCode === 'number'
            ? {
                command: String(current.command || command),
                shell: current.shell === 'cmd' ? 'cmd' : 'powershell',
                exitCode: current.exitCode,
                durationMs: current.durationMs,
                stdout: current.stdout,
                stderr: current.stderr,
                selfHeal: {
                  originalError,
                  fixApplied: lastFixSummary,
                  finalResult: finalOk ? 'Succeeded after self-heal' : `Failed (exit ${current.exitCode})`,
                  ok: finalOk,
                  modelBadge: lastModelBadge,
                  attempts,
                },
              }
            : undefined,
      };
    },
    [callPcControlApi],
  );

  const handlePcPowerStatus = useCallback(async (): Promise<{
    ok: boolean;
    active: boolean;
    message: string;
    scheduledPower: ScheduledPowerAction | null;
  }> => {
    const url = resolveServerApiUrl('/api/pc/power/status');
    if (!url) {
      return {
        ok: false,
        active: false,
        scheduledPower: null,
        message: "Your local PC agent isn't connected right now, so I couldn't check the timer.",
      };
    }
    try {
      const res = await fetch(url, { method: 'GET' });
      const data = (await res.json()) as {
        ok?: boolean;
        active?: boolean;
        message?: string;
        scheduledPower?: ScheduledPowerAction | null;
      };
      if ('scheduledPower' in data) {
        setScheduledPower(data.scheduledPower ?? null);
      }
      return {
        ok: Boolean(data.ok),
        active: Boolean(data.active),
        scheduledPower: data.scheduledPower ?? null,
        message: String(data.message || 'Checked active power timer.'),
      };
    } catch {
      return {
        ok: false,
        active: false,
        scheduledPower: null,
        message: "Your local PC agent isn't reachable right now, so I couldn't check the timer.",
      };
    }
  }, [resolveServerApiUrl]);

  const handlePcPowerReminder = useCallback(
    async (remindBeforeSeconds: number): Promise<{ ok: boolean; message: string }> => {
      const data = await callPcControlApi<{
        ok?: boolean;
        message?: string;
        scheduledPower?: ScheduledPowerAction | null;
      }>('/api/pc/power/reminder', { remindBeforeSeconds });
      if (!data) {
        return {
          ok: false,
          message: "Your local PC agent isn't connected right now, so I couldn't set that reminder.",
        };
      }
      if ('scheduledPower' in data) {
        setScheduledPower(data.scheduledPower ?? null);
      }
      return {
        ok: Boolean(data.ok),
        message: String(data.message || 'Reminder updated.'),
      };
    },
    [callPcControlApi],
  );

  const handlePcPowerAction = useCallback(
    async (
      action: PcPowerActionType,
      delaySeconds: number,
      confirmed: boolean,
      remindBeforeSeconds?: number,
    ): Promise<{
      ok: boolean;
      updated?: boolean;
      message: string;
      needsConfirmation?: boolean;
    }> => {
      const data = await callPcControlApi<{
        ok?: boolean;
        updated?: boolean;
        message?: string;
        needsConfirmation?: boolean;
        scheduledPower?: ScheduledPowerAction | null;
      }>('/api/pc/power', { action, delaySeconds, confirmed, remindBeforeSeconds });
      if (!data) {
        return {
          ok: false,
          message: "Your local PC agent isn't connected right now, so I couldn't send that power action.",
        };
      }
      if ('scheduledPower' in data) {
        setScheduledPower(data.scheduledPower ?? null);
      }
      return {
        ok: Boolean(data.ok),
        updated: Boolean(data.updated),
        message: String(data.message || 'Done.'),
        needsConfirmation: Boolean(data.needsConfirmation),
      };
    },
    [callPcControlApi],
  );

  const handlePcCancelPower = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const data = await callPcControlApi<{
      ok?: boolean;
      message?: string;
      scheduledPower?: ScheduledPowerAction | null;
    }>('/api/pc/power/cancel', {});
    if (!data) {
      return {
        ok: false,
        message: "Your local PC agent isn't connected right now.",
      };
    }
    setScheduledPower(data.scheduledPower ?? null);
    return {
      ok: Boolean(data.ok),
      message: String(data.message || 'Cancelled scheduled timer.'),
    };
  }, [callPcControlApi]);

  const handleCancelDiscordBatch = useCallback(async () => {
    let batchResult: { ok?: boolean; batch?: DiscordBatchStatus | null } | null =
      null;
    if (status === 'connected') {
      const ack = await executePcCommand({ type: 'CANCEL_DISCORD_BATCH' }, 6000);
      if (ack && typeof ack === 'object') {
        batchResult = ack as { ok?: boolean; batch?: DiscordBatchStatus | null };
      }
    }
    if (!batchResult || !batchResult.ok) {
      const apiRes = await callPcControlApi<{
        ok?: boolean;
        batch?: DiscordBatchStatus | null;
      }>('/api/discord/batch/cancel', {});
      if (apiRes) batchResult = apiRes;
    }
    if (batchResult?.batch) {
      const finishedBatch = batchResult.batch;
      setDiscordBatch(finishedBatch);
      if (discordBatchDismissTimerRef.current) {
        window.clearTimeout(discordBatchDismissTimerRef.current);
      }
      discordBatchDismissTimerRef.current = window.setTimeout(() => {
        setDiscordBatch((curr) =>
          curr && curr.batchId === finishedBatch.batchId && !curr.active ? null : curr,
        );
      }, 4500);
    } else {
      setDiscordBatch(null);
    }
    showAgentToast('info', 'Stopped Discord message batch');
  }, [callPcControlApi, executePcCommand, showAgentToast, status]);

  const handleConfirmPendingAction = useCallback(
    async (msgId: string, pending: PendingConfirmationAction) => {
      setActiveMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.pendingConfirmation
            ? {
                ...m,
                pendingConfirmation: { ...m.pendingConfirmation, status: 'confirmed' },
              }
            : m,
        ),
      );
      if (pending.kind === 'command' && pending.command) {
        const res = await handlePcRunCommand(
          pending.command,
          pending.shell || 'powershell',
          true,
        );
        setActiveMessages((prev) => [
          ...prev,
          {
            id: `pc-confirm-res-${Date.now()}`,
            role: 'assistant',
            text: res.message,
            timestamp: new Date().toISOString(),
            toolTraces: [
              {
                id: `pc-cmd-confirm-${Date.now()}`,
                name: 'pc_run_command',
                args: { shell: pending.shell || 'powershell', command: pending.command },
                ok: res.ok,
                summary: res.ok ? `Ran ${pending.shell || 'powershell'} command` : 'Command finished with notice',
              },
            ],
            commandLog: res.commandLog,
          },
        ]);
        ariaSpeech.speak(res.message, { interrupt: true });
      } else if (pending.kind === 'power' && pending.powerAction) {
        const delay = pending.delaySeconds || 0;
        const res = await handlePcPowerAction(
          pending.powerAction,
          delay,
          true,
          pending.remindBeforeSeconds,
        );
        const badgeSummary = res.ok
          ? delay > 0
            ? `${res.updated ? 'Updated' : 'Scheduled'} ${pending.powerAction}: ${formatShortDuration(delay)}`
            : pending.powerAction === 'restart'
              ? 'Restarting PC now'
              : pending.powerAction === 'shutdown'
                ? 'Shutting down PC now'
                : `PC ${pending.powerAction}`
          : `Power action failed`;
        setActiveMessages((prev) => [
          ...prev,
          {
            id: `pc-confirm-res-${Date.now()}`,
            role: 'assistant',
            text: res.message,
            timestamp: new Date().toISOString(),
            toolTraces: [
              {
                id: `pc-pwr-confirm-trace-${Date.now()}`,
                name: 'pc_power',
                args: {
                  action: pending.powerAction,
                  delaySeconds: delay,
                  remindBeforeSeconds: pending.remindBeforeSeconds,
                },
                ok: res.ok,
                summary: badgeSummary,
              },
            ],
          },
        ]);
        ariaSpeech.speak(res.message, { interrupt: true });
      }
    },
    [setActiveMessages, handlePcRunCommand, handlePcPowerAction, ariaSpeech],
  );

  const handleCancelPendingAction = useCallback(
    (msgId: string) => {
      setActiveMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.pendingConfirmation
            ? {
                ...m,
                pendingConfirmation: { ...m.pendingConfirmation, status: 'cancelled' },
              }
            : m,
        ),
      );
    },
    [setActiveMessages],
  );

  const latestAssistantText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant' && messages[i].text.trim()) {
        return messages[i].text;
      }
    }
    return null;
  }, [messages]);

  const handleToggleAiMute = useCallback(() => {
    ariaSpeech.toggleMute();
  }, [ariaSpeech]);

  const handleSpeakMessage = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      if (ariaSpeech.isMuted) {
        ariaSpeech.unmute();
      }
      ariaSpeech.speak(text, { interrupt: true });
    },
    [ariaSpeech],
  );

  const handleSpeakLatest = useCallback(() => {
    if (!latestAssistantText) return;
    handleSpeakMessage(latestAssistantText);
  }, [latestAssistantText, handleSpeakMessage]);

  const handleDownloadAgent = useCallback(async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadPcAgentZip(resolveWebBridgeBase() || profileSettingsRef.current.webAppUrl);
      setDownloadComplete(true);
      window.setTimeout(() => setDownloadComplete(false), 3000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to generate pc-agent.zip.',
      );
    } finally {
      setIsDownloading(false);
    }
  }, [isDownloading, resolveWebBridgeBase]);

  const handleDownloadExtension = useCallback(async () => {
    if (isDownloadingExtension) return;
    setIsDownloadingExtension(true);
    try {
      await downloadAriaExtensionZip();
      setExtensionDownloadComplete(true);
      window.setTimeout(() => setExtensionDownloadComplete(false), 3000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to generate aria-cookie-extension.zip.',
      );
    } finally {
      setIsDownloadingExtension(false);
    }
  }, [isDownloadingExtension]);

  const handleDownloadDesktopZip = useCallback(async () => {
    if (isDownloadingDesktopZip) return;
    setIsDownloadingDesktopZip(true);
    try {
      await downloadAriaDesktopZip(resolveWebBridgeBase() || profileSettingsRef.current.webAppUrl);
      setDesktopZipComplete(true);
      window.setTimeout(() => setDesktopZipComplete(false), 3000);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to generate aria-desktop-shell.zip.',
      );
    } finally {
      setIsDownloadingDesktopZip(false);
    }
  }, [isDownloadingDesktopZip, resolveWebBridgeBase]);

  const handleTtsVoiceChange = useCallback(
    (uri: string) => {
      ariaSpeech.setVoiceURI(uri);
      const matched = ariaSpeech.voices.find((v) => v.voiceURI === uri);
      recordTrainSignal({
        kind: 'tts_preference',
        inputKey: 'tts_voice',
        targetValue: matched ? `${matched.name} (${matched.lang})` : uri || 'system_default',
        confidence: 1,
        verified: true,
      });
    },
    [ariaSpeech, recordTrainSignal],
  );

  const handleTtsRateChange = useCallback(
    (rate: number) => {
      ariaSpeech.setRate(rate);
      recordTrainSignal({
        kind: 'tts_preference',
        inputKey: 'tts_rate',
        targetValue: `${rate.toFixed(2)}x`,
        confidence: 1,
        verified: true,
      });
    },
    [ariaSpeech, recordTrainSignal],
  );

  const handleCompleteSetupWizard = useCallback(
    async (opts: {
      settingsPatch: Partial<AppProfileSettings>;
      sttLang: 'auto' | 'en-US' | 'si-LK';
      ttsDuckingEnabled: boolean;
      tunnelUrl: string;
      autostartEnabled?: boolean;
    }) => {
      voiceInput.setLang(opts.sttLang);
      ariaSpeech.setDuckingEnabled(opts.ttsDuckingEnabled);
      voiceInput.setDuckOnListen(opts.ttsDuckingEnabled);
      updateProfileSettings(opts.settingsPatch);

      if (typeof opts.autostartEnabled === 'boolean' && window.ariaDesktop?.setAutoStartEnabled) {
        await window.ariaDesktop.setAutoStartEnabled(opts.autostartEnabled);
      }

      const trimmedUrl = opts.tunnelUrl.trim();
      if (trimmedUrl) {
        setTunnelUrl(trimmedUrl);
        try {
          localStorage.setItem(URL_STORAGE_KEY, trimmedUrl);
        } catch {
          // Ignore storage error
        }
        const isDesktop = Boolean(window.ariaDesktop?.isDesktop);
        const shouldAuto = isDesktop
          ? Boolean(opts.settingsPatch.autoConnectDesktop)
          : Boolean(opts.settingsPatch.autoConnectWeb);
        if (shouldAuto && status === 'disconnected') {
          handleConnectRef.current(trimmedUrl);
        }
      }

      showAgentToast(
        'success',
        buildAppOpenWelcomeBanner(opts.settingsPatch.userName || profileSettingsRef.current.userName),
      );
      void refreshStorageAndTrainDb();
    },
    [voiceInput, ariaSpeech, updateProfileSettings, status, showAgentToast, refreshStorageAndTrainDb],
  );

  const handleToggleAutoRestartAfterUpload = useCallback((enabled: boolean) => {
    setAutoRestartAfterUpload(enabled);
    try {
      localStorage.setItem(AUTO_RESTART_AFTER_UPLOAD_KEY, String(enabled));
    } catch {
      // Ignore storage error
    }
  }, []);

  const buildSafeStagedSummary = useCallback(
    (summary: {
      ytCookies?: {
        status: string;
        validCount?: number;
        cookieCount: number;
        hasAuthMarkers?: boolean;
      };
      discordCookies?: {
        status: string;
        validCount?: number;
        cookieCount: number;
      };
      hasDiscordToken: boolean;
      maskedToken?: string | null;
      decodedUserId?: string | null;
    }) => {
      const parts: string[] = [];
      if (summary.ytCookies) {
        const authTag = summary.ytCookies.hasAuthMarkers ? ', auth markers' : '';
        parts.push(
          `YT Cookies: ${summary.ytCookies.status} (${summary.ytCookies.validCount ?? summary.ytCookies.cookieCount}${authTag})`,
        );
      }
      if (summary.discordCookies) {
        parts.push(
          `Discord Cookies: ${summary.discordCookies.status} (${summary.discordCookies.validCount ?? summary.discordCookies.cookieCount})`,
        );
      }
      if (summary.hasDiscordToken) {
        const tokenLabel = summary.maskedToken || 'Ready';
        const idTag = summary.decodedUserId ? ` · ID ${summary.decodedUserId}` : '';
        parts.push(`Discord Token: ${tokenLabel}${idTag}`);
      }
      return parts.join(' · ');
    },
    [],
  );

  const sendAuthPayloadToPc = useCallback(
    async (payload: ParsedAuthUploadPayload, restartAgent: boolean) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        stagedAuthPayloadRef.current = {
          ...(stagedAuthPayloadRef.current ?? {}),
          ...payload,
        };
        setHasStagedAuthUpload(true);
        setAuthUploadNotice({
          type: 'info',
          text: 'Validated & staged in memory. Connect to your PC Agent, then click Apply Staged & Restart.',
        });
        return false;
      }

      setIsUploadingAuth(true);
      setAuthUploadNotice({
        type: 'info',
        text: restartAgent
          ? 'Saving to PC Agent Auth Vault & restarting...'
          : 'Saving to PC Agent Auth Vault...',
      });

      try {
        const res = await executePcCommand(
          {
            type: 'UPLOAD_AUTH_FILES',
            ...payload,
            restartAgent,
          },
          20000,
        );

        if (res.authVault && typeof res.authVault === 'object') {
          setAuthVaultOverride(res.authVault as AuthVaultStatus);
        }
        if (res.discord && typeof res.discord === 'object') {
          setDiscordStatusOverride(res.discord as DiscordListenerStatus);
        }

        if (res.ok === true) {
          stagedAuthPayloadRef.current = null;
          setHasStagedAuthUpload(false);
          setStagedAuthSummary(null);
          const warnList = Array.isArray(res.warnings) ? (res.warnings as string[]) : [];
          if (restartAgent) {
            awaitingSyncReconnectRef.current = true;
            setPendingRestartReason('Auth files uploaded — restart required to apply changes.');
            showAgentToast('info', 'Restarting Aria Agent...');
            setAuthUploadNotice({
              type: 'success',
              text: `Saved to PC Agent vault (hidden). Restarting PC Agent on port 3001...${warnList.length ? ` (${warnList.join(' ')})` : ''}`,
            });
            window.setTimeout(() => {
              if (awaitingSyncReconnectRef.current) {
                awaitingSyncReconnectRef.current = false;
                setAuthUploadNotice({
                  type: 'info',
                  text: 'Restart sent. Reconnect if your PC tray takes longer than expected.',
                });
                showAgentToast('error', 'Restart failed — run start.bat manually');
              }
            }, 15000);
          } else {
            setAuthUploadNotice({
              type: 'success',
              text: `Saved to PC Agent Auth Vault. Raw cookies & tokens stay hidden on your PC.${warnList.length ? ` (${warnList.join(' ')})` : ''}`,
            });
          }
          return true;
        }

        const errText =
          typeof res.error === 'string' && res.error
            ? res.error
            : Array.isArray(res.errors) && res.errors.length > 0
              ? String(res.errors.join(' '))
              : 'PC Agent did not accept the upload. Update PC Agent to v1.3.4+.';
        setAuthUploadNotice({ type: 'error', text: errText });
        return false;
      } finally {
        setIsUploadingAuth(false);
      }
    },
    [executePcCommand],
  );

  const handleUploadAuthFiles = useCallback(
    async (files: FileList | File[]) => {
      const parsed = await parseAuthUploadFiles(files);
      const hasAny =
        Boolean(parsed.payload.ytCookiesNetscape) ||
        Boolean(parsed.payload.discordCookiesNetscape) ||
        Boolean(parsed.payload.discordToken);

      if (!hasAny) {
        const msg =
          parsed.errors.length > 0
            ? parsed.errors.join(' ')
            : parsed.warnings.length > 0
              ? parsed.warnings.join(' ')
              : 'No valid YouTube/Discord Netscape cookies or Discord token found.';
        setAuthUploadNotice({ type: 'error', text: msg });
        return;
      }

      const summaryLine = buildSafeStagedSummary(parsed.summary);
      setStagedAuthSummary(summaryLine);
      stagedAuthPayloadRef.current = {
        ...(stagedAuthPayloadRef.current ?? {}),
        ...parsed.payload,
      };
      setHasStagedAuthUpload(true);

      if (status === 'connected') {
        await sendAuthPayloadToPc(
          stagedAuthPayloadRef.current,
          autoRestartAfterUploadRef.current,
        );
      } else {
        setAuthUploadNotice({
          type: 'info',
          text: `Staged in memory (${summaryLine}). Connect to PC Agent to apply.`,
        });
      }
    },
    [buildSafeStagedSummary, status, sendAuthPayloadToPc],
  );

  const handleApplyAndRestartAgent = useCallback(async () => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      setAuthUploadNotice({
        type: 'error',
        text: 'Connect to your PC Agent first.',
      });
      return;
    }

    if (stagedAuthPayloadRef.current) {
      await sendAuthPayloadToPc(stagedAuthPayloadRef.current, true);
      return;
    }

    setIsUploadingAuth(true);
    setAuthUploadNotice({
      type: 'info',
      text: 'Restarting PC Agent to reload Auth Vault & listeners...',
    });
    try {
      const res = await executePcCommand({ type: 'RESTART_AGENT' }, 10000);
      if (res.ok === true) {
        awaitingSyncReconnectRef.current = true;
        setPendingRestartReason('Auth Vault updated — waiting for restart to apply changes.');
        showAgentToast('info', 'Restarting Aria Agent...');
        setAuthUploadNotice({
          type: 'success',
          text: 'PC Agent restart triggered. Keeping your Cloudflare Tunnel active...',
        });
        window.setTimeout(() => {
          if (awaitingSyncReconnectRef.current) {
            awaitingSyncReconnectRef.current = false;
            showAgentToast('error', 'Restart failed — run start.bat manually');
          }
        }, 15000);
      } else {
        setAuthUploadNotice({
          type: 'error',
          text:
            typeof res.error === 'string'
              ? res.error
              : 'Failed to restart PC Agent.',
        });
        showAgentToast('error', 'Restart failed — run start.bat manually');
      }
    } finally {
      setIsUploadingAuth(false);
    }
  }, [executePcCommand, sendAuthPayloadToPc, showAgentToast]);

  const handleClearAuthVault = useCallback(
    async (
      target: 'all' | 'yt' | 'discord_cookies' | 'discord_token' = 'all',
    ) => {
      setIsUploadingAuth(true);
      try {
        const res = await executePcCommand(
          { type: 'CLEAR_AUTH_VAULT', target },
          10000,
        );
        if (res.authVault && typeof res.authVault === 'object') {
          setAuthVaultOverride(res.authVault as AuthVaultStatus);
        }
        if (res.discord && typeof res.discord === 'object') {
          setDiscordStatusOverride(res.discord as DiscordListenerStatus);
        }
        if (target === 'all') {
          stagedAuthPayloadRef.current = null;
          setHasStagedAuthUpload(false);
          setStagedAuthSummary(null);
        }
        const label =
          target === 'yt'
            ? 'YouTube cookies'
            : target === 'discord_cookies'
              ? 'Discord cookies'
              : target === 'discord_token'
                ? 'Discord token'
                : 'saved cookies and token';
        setAuthUploadNotice({
          type: 'info',
          text: `Cleared ${label} from PC Agent Auth Vault.`,
        });
      } finally {
        setIsUploadingAuth(false);
      }
    },
    [executePcCommand],
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) {
        return;
      }
      const data = event.data as {
        source?: string;
        type?: string;
        payload?: {
          ytCookiesNetscape?: string;
          discordCookiesNetscape?: string;
          discordToken?: string;
          restartAgent?: boolean;
        };
      } | null;
      if (
        !data ||
        data.source !== 'aria-cookie-extension' ||
        data.type !== 'ARIA_AUTH_UPLOAD' ||
        !data.payload ||
        typeof data.payload !== 'object'
      ) {
        return;
      }

      const validated = validateAuthPayload(data.payload);
      openSettingsAt('discord');

      const hasAny =
        Boolean(validated.payload.ytCookiesNetscape) ||
        Boolean(validated.payload.discordCookiesNetscape) ||
        Boolean(validated.payload.discordToken);

      if (!hasAny) {
        setAuthUploadNotice({
          type: 'error',
          text:
            validated.errors.join(' ') ||
            validated.warnings.join(' ') ||
            'Extension payload contained no valid cookies or token.',
        });
        return;
      }

      const summaryLine = buildSafeStagedSummary(validated.summary);
      setStagedAuthSummary(summaryLine);
      stagedAuthPayloadRef.current = {
        ...(stagedAuthPayloadRef.current ?? {}),
        ...validated.payload,
      };
      setHasStagedAuthUpload(true);

      const shouldRestart =
        data.payload.restartAgent === true || autoRestartAfterUploadRef.current;

      if (socketRef.current?.connected) {
        void sendAuthPayloadToPc(stagedAuthPayloadRef.current, shouldRestart);
      } else {
        setAuthUploadNotice({
          type: 'info',
          text: `Received from Chrome Extension (${summaryLine}). Connect to PC Agent and click Apply Staged & Restart.`,
        });
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [buildSafeStagedSummary, sendAuthPayloadToPc]);

  const handleSyncAgent = useCallback(async () => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      setSyncNotice({
        type: 'error',
        text: 'Connect to your Aria Agent first before syncing.',
      });
      return;
    }

    setIsSyncingAgent(true);
    setSyncNotice({
      type: 'info',
      text: `Sending updated Aria Agent files (v${AGENT_VERSION}) to your PC...`,
    });

    const includeVersionJson =
      compareSemver(pcState.agentVersion || '0.0.0', '1.3.6') >= 0;
    const res = await executePcCommand({
      type: 'UPDATE_AGENT_FILES',
      files: getLatestAgentSyncFiles(true, includeVersionJson),
    });

    if (
      res.updated !== true &&
      typeof res.error === 'string' &&
      res.error.includes('Disallowed file key')
    ) {
      setIsSyncingAgent(false);
      setSyncNotice({
        type: 'error',
        text: `Your running Aria Agent needs a one-time re-download of pc-agent.zip (v${AGENT_VERSION}) to include the new cache & recovery module.`,
      });
      return;
    }

    if (res.updated === true) {
      awaitingSyncReconnectRef.current = true;
      setPendingRestartReason('Agent updated — restart required to apply changes.');
      showAgentToast('info', 'Restarting Aria Agent...');
      setSyncNotice({
        type: 'info',
        text: 'Backup saved under ./backups/. Waiting for Aria Agent to restart on port 3001...',
      });
      window.setTimeout(() => {
        if (awaitingSyncReconnectRef.current) {
          awaitingSyncReconnectRef.current = false;
          setIsSyncingAgent(false);
          setSyncNotice({
            type: 'error',
            text: 'Restart took longer than expected. Check the PC tray or click Connect again.',
          });
          showAgentToast('error', 'Restart failed — run start.bat manually');
        }
      }, 15000);
      return;
    }

    setIsSyncingAgent(false);
    showAgentToast('error', 'Restart failed — run start.bat manually');
    if (
      res.forwarded === true ||
      res.error === 'Invalid command payload.' ||
      pcState.supportsSelfUpdate !== true
    ) {
      setSyncNotice({
        type: 'error',
        text: 'Your currently running pc-agent/server.js does not support UPDATE_AGENT_FILES. Please re-download pc-agent.zip once and run start.bat.',
      });
      return;
    }

    setSyncNotice({
      type: 'error',
      text: String(res.error || 'Failed to sync Aria Agent files.'),
    });
  }, [executePcCommand, pcState.agentVersion, pcState.supportsSelfUpdate, showAgentToast]);

  const effectiveGithubUpdateStatus = useMemo<GithubUpdateStatus | null>(() => {
    if (githubUpdateStatus) return githubUpdateStatus;
    return pcState.updateStatus ?? null;
  }, [githubUpdateStatus, pcState.updateStatus]);

  useEffect(() => {
    if (!isLocalPcAudioHost && status !== 'connected') return;
    if (activeView !== 'settings') return;
    let cancelled = false;
    void (async () => {
      try {
        const resp = await fetch(resolveServerApiUrl('/api/updates/status'));
        if (!resp.ok) return;
        const data = (await resp.json()) as { ok?: boolean } & Partial<GithubUpdateStatus>;
        if (!cancelled && data && data.ok !== false && data.status) {
          setGithubUpdateStatus(data as GithubUpdateStatus);
        }
      } catch {
        // Ignore when offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeView, isLocalPcAudioHost, status, resolveServerApiUrl]);

  const handleCheckGithubUpdates = useCallback(async () => {
    setIsCheckingGithubUpdate(true);
    try {
      const resp = await fetch(resolveServerApiUrl('/api/updates/check'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = (await resp.json()) as { ok?: boolean; message?: string } & Partial<GithubUpdateStatus>;
      if (data && data.status) {
        setGithubUpdateStatus(data as GithubUpdateStatus);
      }
      showAgentToast(
        data?.updateAvailable ? 'info' : data?.hasConflict ? 'info' : data?.ok ? 'success' : 'error',
        data?.message || 'Checked GitHub for updates.',
      );
    } catch {
      setGithubUpdateStatus((prev) => ({
        ...(prev || { source: 'github' }),
        status: 'error',
        source: 'github',
        message: 'Could not reach local Aria Agent to check GitHub updates.',
      }));
      showAgentToast('error', 'Could not reach local Aria Agent');
    } finally {
      setIsCheckingGithubUpdate(false);
    }
  }, [resolveServerApiUrl, showAgentToast]);

  const handleApplyGithubUpdate = useCallback(async () => {
    setIsApplyingGithubUpdate(true);
    try {
      const resp = await fetch(resolveServerApiUrl('/api/updates/apply'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        updated?: boolean;
        conflict?: boolean;
        conflictFiles?: string[];
        message?: string;
      };
      if (data?.conflict) {
        setGithubUpdateStatus((prev) => ({
          ...(prev || { source: 'github' }),
          status: 'conflict',
          source: 'github',
          hasConflict: true,
          conflictFiles: data.conflictFiles || prev?.conflictFiles || [],
          message: data.message || 'Local changes detected — update paused safely.',
        }));
        showAgentToast('info', 'Update paused — local changes preserved');
      } else if (data?.updated) {
        setPendingRestartReason('GitHub update applied — restarting Aria Agent...');
        showAgentToast('success', data.message || 'Updated from GitHub! Restarting...');
      } else if (data?.ok) {
        showAgentToast('success', data.message || 'Already up to date.');
      } else {
        showAgentToast('error', data?.message || 'Could not apply GitHub update.');
      }
      // Refresh latest status snapshot
      try {
        const sResp = await fetch(resolveServerApiUrl('/api/updates/status'));
        if (sResp.ok) {
          const sData = (await sResp.json()) as { ok?: boolean } & Partial<GithubUpdateStatus>;
          if (sData && sData.ok !== false && sData.status) {
            setGithubUpdateStatus(sData as GithubUpdateStatus);
          }
        }
      } catch {
        // Ignore while restarting
      }
    } catch {
      showAgentToast('error', 'Could not apply GitHub update right now');
    } finally {
      setIsApplyingGithubUpdate(false);
    }
  }, [resolveServerApiUrl, showAgentToast]);

  const handleToggleAutoCheckGithubUpdates = useCallback(
    async (enabled: boolean) => {
      updateProfileSettings({ autoCheckGithubUpdates: enabled });
      try {
        const resp = await fetch(resolveServerApiUrl('/api/updates/settings'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ autoCheckGithubUpdates: enabled }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { ok?: boolean } & Partial<GithubUpdateStatus>;
          if (data && data.ok !== false && data.status) {
            setGithubUpdateStatus(data as GithubUpdateStatus);
          }
        }
      } catch {
        // Local setting already saved
      }
    },
    [resolveServerApiUrl, updateProfileSettings],
  );

  const handleResetGithubPushState = useCallback(() => {
    setGithubPushStage('idle');
    setGithubPushStageMessage('');
    setGithubPushResult(null);
  }, []);

  const handleCheckGithubPushAuth = useCallback(async () => {
    if (isLocalPcAudioHost || Boolean(window.ariaDesktop?.isDesktop)) return;
    try {
      const resp = await fetch(resolveServerApiUrl('/api/sync/github-status'));
      if (!resp.ok) return;
      const data = (await resp.json()) as GithubPushAuthStatus;
      if (data && data.ok) {
        setGithubPushAuthStatus(data);
      }
    } catch {
      // Non-fatal readiness check
    }
  }, [isLocalPcAudioHost, resolveServerApiUrl]);

  const handlePushToGithub = useCallback(
    async (opts: {
      branch: string;
      commitMessage: string;
      scope: GithubPushScope;
    }): Promise<GithubPushResult | null> => {
      if (isLocalPcAudioHost || Boolean(window.ariaDesktop?.isDesktop)) {
        return {
          ok: false,
          repo: 'darkeryt20-web/Aria',
          branch: opts.branch,
          scope: opts.scope,
          filesChanged: 0,
          filesStaged: 0,
          message: 'GitHub upload is available only in the Web UI.',
        };
      }
      setIsPushingToGithub(true);
      setGithubPushStage('preparing');
      setGithubPushStageMessage('Preparing files...');
      setGithubPushResult(null);

      try {
        const resp = await fetch(resolveServerApiUrl('/api/sync/github-push'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          body: JSON.stringify({
            branch: opts.branch,
            commitMessage: opts.commitMessage,
            scope: opts.scope,
            stream: true,
          }),
        });

        const contentType = resp.headers.get('content-type') || '';
        if (contentType.includes('text/event-stream') && resp.body) {
          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let finalResult: GithubPushResult | null = null;

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const frames = buffer.split(/\r?\n\r?\n/);
            buffer = frames.pop() ?? '';
            for (const frame of frames) {
              const lines = frame.split(/\r?\n/);
              let evtName = 'message';
              const dataLines: string[] = [];
              for (const line of lines) {
                if (line.startsWith('event:')) {
                  evtName = line.slice(6).trim();
                } else if (line.startsWith('data:')) {
                  dataLines.push(line.slice(5).trim());
                }
              }
              if (dataLines.length === 0) continue;
              const rawJson = dataLines.join('\n');
              try {
                const parsed = JSON.parse(rawJson) as Record<string, unknown>;
                if (evtName === 'progress') {
                  const st = String(parsed.stage || 'preparing') as GithubPushStage;
                  setGithubPushStage(st);
                  if (typeof parsed.message === 'string') {
                    setGithubPushStageMessage(parsed.message);
                  }
                } else if (evtName === 'result') {
                  finalResult = parsed as unknown as GithubPushResult;
                }
              } catch {
                // Ignore malformed SSE frame
              }
            }
          }

          if (finalResult) {
            setGithubPushResult(finalResult);
            setGithubPushStage(finalResult.ok ? 'done' : 'error');
            setGithubPushStageMessage(finalResult.message);
            showAgentToast(
              finalResult.ok ? 'success' : 'error',
              finalResult.shortSha
                ? `Pushed to GitHub (${finalResult.shortSha})`
                : finalResult.message,
            );
            return finalResult;
          }
        }

        const jsonRes = (await resp.json().catch(() => null)) as GithubPushResult | null;
        if (jsonRes) {
          setGithubPushResult(jsonRes);
          setGithubPushStage(jsonRes.ok ? 'done' : 'error');
          setGithubPushStageMessage(jsonRes.message || '');
          showAgentToast(jsonRes.ok ? 'success' : 'error', jsonRes.message || 'GitHub upload finished');
          return jsonRes;
        }

        const fallbackErr: GithubPushResult = {
          ok: false,
          repo: 'darkeryt20-web/Aria',
          branch: opts.branch,
          scope: opts.scope,
          filesChanged: 0,
          filesStaged: 0,
          message: `GitHub upload returned HTTP ${resp.status}.`,
        };
        setGithubPushResult(fallbackErr);
        setGithubPushStage('error');
        showAgentToast('error', fallbackErr.message);
        return fallbackErr;
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Could not reach server to push release to GitHub.';
        const failRes: GithubPushResult = {
          ok: false,
          repo: 'darkeryt20-web/Aria',
          branch: opts.branch,
          scope: opts.scope,
          filesChanged: 0,
          filesStaged: 0,
          message: msg,
        };
        setGithubPushResult(failRes);
        setGithubPushStage('error');
        setGithubPushStageMessage(msg);
        showAgentToast('error', 'GitHub upload failed');
        return failRes;
      } finally {
        setIsPushingToGithub(false);
      }
    },
    [isLocalPcAudioHost, resolveServerApiUrl, showAgentToast],
  );

  const handleToggleWakeWord = useCallback(
    (enabled: boolean) => {
      voiceInput.setWakeWordEnabled(enabled);
      updateProfileSettings({ wakeWordEnabled: enabled });
    },
    [voiceInput, updateProfileSettings],
  );

  const handleEnableMicAndWakeWord = useCallback(async () => {
    const ok = await voiceInput.enableMicAndWakeWord();
    updateProfileSettings({ wakeWordEnabled: true });
    if (ok) {
      showAgentToast('success', 'Mic enabled — listening for "Aria..."');
    } else {
      showAgentToast('error', 'Microphone permission blocked — check browser settings.');
    }
    return ok;
  }, [voiceInput, updateProfileSettings, showAgentToast]);

  const handleUnlockAudio = useCallback(async () => {
    const audio = pcAudioRef.current;
    setIsAudioAutoplayBlocked(false);
    if (audio && audio.src) {
      try {
        audio.muted = false;
        await audio.play();
        return;
      } catch {
        setIsAudioAutoplayBlocked(true);
      }
    }
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        if (ctx.state === 'suspended') await ctx.resume();
        await ctx.close().catch(() => {});
      }
    } catch {
      // Ignore AudioContext unlock errors
    }
  }, []);

  const handleQuickAddTrack = useCallback(
    (queryOrUrl: string, mode: 'replace' | 'queue_end') => {
      const trimmed = queryOrUrl.trim();
      if (!trimmed) return;
      if (/music\.apple\.com\//i.test(trimmed)) {
        void handleSendPrompt(
          mode === 'replace' ? `Play ${trimmed}` : `Queue ${trimmed}`,
        );
        return;
      }
      const { resolved } = resolveTracksWithAliases([trimmed], miniDbRef.current);
      dispatchTracks(resolved, mode, { originalPhrase: trimmed });
    },
    [dispatchTracks, handleSendPrompt],
  );

  const handleOrbClick = useCallback(() => {
    if (status === 'connected' && pcState.audioUrl) {
      void handlePlayPause();
      return;
    }
    setMobilePane('chat');
    window.setTimeout(() => {
      chatInputRef.current?.focus();
    }, 40);
  }, [status, pcState.audioUrl, handlePlayPause]);

  const runningAgentVer = pcState.agentVersion || '';
  const isSemverNewer =
    status === 'connected' &&
    Boolean(runningAgentVer) &&
    compareSemver(AGENT_VERSION, runningAgentVer) > 0;
  const isLegacyMissingVersion =
    status === 'connected' && !runningAgentVer;

  const buildHashMismatch =
    status === 'connected' &&
    Boolean(pcState.agentBuildHash) &&
    pcState.agentBuildHash !== AGENT_BUILD_HASH;

  const updateAvailable =
    status === 'connected' &&
    (isSemverNewer ||
      isLegacyMissingVersion ||
      buildHashMismatch ||
      Boolean(pcState.pendingUpdateAvailable));

  const needsRestart =
    status === 'connected' &&
    (updateAvailable ||
      Boolean(pcState.pendingUpdateAvailable) ||
      Boolean(pendingRestartReason));

  const effectiveRestartReason =
    pendingRestartReason ??
    (pcState.pendingUpdateAvailable
      ? 'Pending update staged on PC — restart required to apply changes.'
      : updateAvailable
        ? buildHashMismatch && pcState.agentVersion === AGENT_VERSION
          ? `New bundle code detected (v${AGENT_VERSION} · ${AGENT_BUILD_HASH}) — restart required to apply changes.`
          : `Update available: Aria Agent v${AGENT_VERSION} (current: v${runningAgentVer || 'legacy'}).`
        : null);

  useEffect(() => {
    if (status !== 'connected') {
      lastNotifiedUpdateVersionRef.current = null;
      return;
    }
    if (updateAvailable) {
      const key = `${runningAgentVer || 'legacy'}:${pcState.agentBuildHash || 'none'}->${AGENT_VERSION}:${AGENT_BUILD_HASH}`;
      if (lastNotifiedUpdateVersionRef.current !== key) {
        lastNotifiedUpdateVersionRef.current = key;
        showAgentToast(
          'info',
          `Update available: Aria Agent v${AGENT_VERSION} (running v${runningAgentVer || 'legacy'})`,
        );
      }
    }
  }, [status, runningAgentVer, pcState.agentBuildHash, updateAvailable, showAgentToast]);

  const toggleRepeatSafe = useCallback(() => {
    setRepeatEnabled((prev) => !prev);
  }, []);

  // Trigger repeat only when transitioning Playing -> Idle without STOP
  const lastSawPlayingRef = useRef(false);
  useEffect(() => {
    if (pcState.state === 'Playing') {
      lastSawPlayingRef.current = true;
      return;
    }
    if (
      lastSawPlayingRef.current &&
      pcState.state === 'Idle' &&
      !pcState.audioUrl &&
      pcState.queue.length === 0
    ) {
      lastSawPlayingRef.current = false;
      if (
        repeatEnabled &&
        status === 'connected' &&
        !manualStopGuardRef.current &&
        lastActiveTrackRef.current?.query
      ) {
        dispatchTracks([lastActiveTrackRef.current.query], 'replace');
      }
    } else if (pcState.state !== 'Paused') {
      lastSawPlayingRef.current = false;
    }
  }, [
    pcState.state,
    pcState.audioUrl,
    pcState.queue.length,
    repeatEnabled,
    status,
    dispatchTracks,
  ]);

  return (
    <div
      id="top"
      className="relative min-h-screen lg:h-screen lg:overflow-hidden text-slate-100 flex flex-col"
    >
      <div className="aria-aurora-layer" aria-hidden="true" />
      <WindowTitleBar
        activeView={activeView}
        onChangeView={setActiveView}
        status={status}
        latencyMs={latencyMs}
        userName={userName}
        savedListsCount={miniDb.lists.length}
        updateAvailable={updateAvailable}
        onOpenMiniDb={() => setDrawerOpen(true)}
        onOpenSetupWizard={() => setSetupWizardOpen(true)}
        isCompactWindow={isCompactWindow}
        onToggleCompactWindow={() => setIsCompactWindow((p) => !p)}
      />

      {isLocalPcAudioHost &&
        !localBackendReady &&
        (agentStartupStatus?.state === 'error' || Boolean(healthGateError)) && (
          <div className="border-b border-red-500/35 bg-red-950/55 px-4 py-2.5 text-xs text-red-100">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
                <span className="truncate font-semibold">
                  {`Local agent offline (${profileSettings.agentPort || 3001})`}
                  {agentStartupStatus?.error || healthGateError
                    ? ` · ${agentStartupStatus?.error || healthGateError}`
                    : ''}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {agentStartupStatus?.logTail && (
                  <button
                    type="button"
                    onClick={() => setShowAgentLogTail((v) => !v)}
                    className="rounded-lg border border-red-400/35 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-100 hover:bg-red-500/20 cursor-pointer"
                  >
                    {showAgentLogTail ? 'Hide Log' : 'View Log'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={isRestartingLocalAgent}
                  onClick={() => void handleRestartLocalAgent()}
                  className="rounded-lg bg-red-500/85 px-3 py-1 text-[11px] font-semibold text-white hover:bg-red-400 disabled:opacity-50 cursor-pointer"
                >
                  {isRestartingLocalAgent ? 'Restarting...' : 'Restart Agent'}
                </button>
              </div>
            </div>
            {showAgentLogTail && agentStartupStatus?.logTail && (
              <pre className="mx-auto mt-2 max-h-40 max-w-[1440px] overflow-auto rounded-lg border border-red-500/25 bg-[#090D1E] p-2.5 font-mono text-[10px] leading-relaxed text-red-200 whitespace-pre-wrap">
                {agentStartupStatus.logTail}
              </pre>
            )}
          </div>
        )}

      {!isLocalPcAudioHost && tunnelOfflineUrl && status !== 'connected' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const target = tunnelUrlDraft.trim();
            if (!target) return;
            handleConnect(target);
          }}
          className="border-b border-amber-500/35 bg-amber-950/45 px-4 py-2 text-xs text-amber-100"
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 shrink-0">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="font-semibold">PC tunnel offline</span>
              {autoReconnectNote && autoReconnectNote !== 'PC tunnel offline' && (
                <span className="text-[11px] text-amber-200/80 font-mono">{autoReconnectNote}</span>
              )}
            </div>
            <div className="flex flex-1 min-w-[240px] max-w-xl items-center gap-2">
              <input
                type="url"
                value={tunnelUrlDraft}
                onChange={(e) => setTunnelUrlDraft(e.target.value)}
                placeholder="https://active-tunnel.trycloudflare.com"
                className="flex-1 min-w-0 rounded-lg border border-amber-400/35 bg-[#090D1E] px-2.5 py-1 font-mono text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-amber-300 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!tunnelUrlDraft.trim()}
                className="rounded-lg bg-amber-400 px-3 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                Reconnect
              </button>
              <button
                type="button"
                aria-label="Dismiss PC tunnel offline banner"
                onClick={() => setTunnelOfflineUrl(null)}
                className="rounded-lg p-1 text-amber-200/75 hover:bg-amber-500/20 hover:text-amber-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>
      )}

      {status === 'connected' && needsRestart && (
        <div className="border-b border-cyan-500/35 bg-cyan-950/45 px-4 py-2 text-xs text-cyan-50">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 text-cyan-300 ${isSyncingAgent ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="truncate font-medium">
                {syncNotice?.type === 'error'
                  ? syncNotice.text
                  : effectiveRestartReason ||
                    `Aria Agent update ready: v${AGENT_VERSION} (running v${runningAgentVer || 'legacy'}).`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {compareSemver(runningAgentVer || '0.0.0', '1.3.14') >= 0 &&
                pcState.supportsSelfUpdate === true &&
                syncNotice?.type !== 'error' && (
                  <button
                    type="button"
                    disabled={isSyncingAgent}
                    onClick={() => void handleSyncAgent()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1 text-[11px] font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${isSyncingAgent ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    {isSyncingAgent ? 'Updating Agent...' : `Update & Restart (v${AGENT_VERSION})`}
                  </button>
                )}
              <button
                type="button"
                disabled={isDownloading}
                onClick={() => void handleDownloadAgent()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  compareSemver(runningAgentVer || '0.0.0', '1.3.14') < 0 ||
                  pcState.supportsSelfUpdate !== true ||
                  syncNotice?.type === 'error'
                    ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                    : 'border border-cyan-400/35 bg-cyan-500/10 text-cyan-100 hover:bg-cyan-500/20'
                }`}
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                {isDownloading ? 'Packing...' : `Download pc-agent v${AGENT_VERSION}.zip`}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeView === 'tunnel' ? (
        <TunnelLogsView
          status={status}
          tunnelUrl={tunnelUrl}
          agentBaseUrl={
            status === 'connected'
              ? connectedAgentOriginRef.current || tunnelUrl || (typeof window !== 'undefined' ? window.location.origin : '')
              : ''
          }
          pcState={pcState}
          connectedAgentVersion={pcState.agentVersion}
          bundledAgentVersion={AGENT_VERSION}
          updateAvailable={updateAvailable}
          needsRestart={needsRestart}
          restartReason={effectiveRestartReason}
          isSyncingAgent={isSyncingAgent}
          onSyncAgent={handleSyncAgent}
          isClearingCache={isClearingCache}
          onClearCache={handleClearCache}
          isAudioAutoplayBlocked={isAudioAutoplayBlocked}
          isLocalAudioHost={isLocalPcAudioHost}
          localAgentOffline={isLocalPcAudioHost && !localBackendReady}
          agentPort={profileSettings.agentPort || 3001}
          isRestartingLocalAgent={isRestartingLocalAgent}
          onRestartLocalAgent={handleRestartLocalAgent}
          discordStatus={discordStatusOverride ?? pcState.discord}
          onUnlockAudio={handleUnlockAudio}
          onBackToWorkspace={() => setActiveView('workspace')}
          onOpenSettings={() => openSettingsAt('connection')}
        />
      ) : activeView === 'settings' ? (
        <SettingsPage
          section={activeSettingsSection}
          onSelectSection={setActiveSettingsSection}
          onBackToWorkspace={() => setActiveView('workspace')}
          onOpenSetupWizard={() => setSetupWizardOpen(true)}
          settings={profileSettings}
          onUpdateSettings={updateProfileSettings}
          tunnelUrl={tunnelUrl}
          tunnelOffline={Boolean(tunnelOfflineUrl && status !== 'connected')}
          onTunnelUrlChange={setTunnelUrl}
          status={status}
          latencyMs={latencyMs}
          errorMessage={errorMessage}
          autoReconnectNote={autoReconnectNote}
          onConnect={(url) => handleConnect(url)}
          onDisconnect={handleDisconnect}
          selectedModel={selectedModel}
          onModelChange={handleModelChange}
          aiConfigured={aiConfigured}
          isDesktopLocalMode={isLocalPcAudioHost}
          localAiStatus={localAiStatus}
          isSavingLocalAiKey={isSavingLocalAiKey}
          isTestingLocalAiKey={isTestingLocalAiKey}
          localAiNotice={localAiNotice}
          onSaveAndTestLocalAiKey={async (rawKey) => {
            const cleaned = rawKey.trim();
            setLocalAiNotice(null);
            if (cleaned) {
              setIsSavingLocalAiKey(true);
              try {
                const saveResp = await fetch(resolveServerApiUrl('/api/local-ai/key'), {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ apiKey: cleaned }),
                });
                const saveData = (await saveResp.json().catch(() => ({}))) as {
                  ok?: boolean;
                  configured?: boolean;
                  masked?: string;
                  source?: string;
                  error?: string;
                };
                if (!saveResp.ok || !saveData.ok) {
                  const errMsg = saveData.error || `Failed to save key (HTTP ${saveResp.status}).`;
                  setLocalAiNotice({ kind: 'error', text: errMsg });
                  showAgentToast('error', errMsg);
                  return;
                }
                setLocalAiStatus({
                  configured: Boolean(saveData.configured),
                  masked: saveData.masked || '',
                  source: saveData.source || 'settings',
                });
                setAiConfigured(Boolean(saveData.configured));
              } catch (err) {
                const errMsg = err instanceof Error ? err.message : 'Network error saving key.';
                setLocalAiNotice({ kind: 'error', text: errMsg });
                showAgentToast('error', errMsg);
                return;
              } finally {
                setIsSavingLocalAiKey(false);
              }
            }
            setIsTestingLocalAiKey(true);
            try {
              const testResp = await fetch(resolveServerApiUrl('/api/local-ai/test'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model: selectedModel }),
              });
              const testData = (await testResp.json().catch(() => ({}))) as {
                ok?: boolean;
                latencyMs?: number;
                model?: string;
                error?: string;
              };
              if (!testData.ok) {
                const errMsg = testData.error || 'Key saved, but test failed.';
                setLocalAiNotice({ kind: 'error', text: errMsg });
                showAgentToast('error', errMsg);
              } else {
                const okMsg = `Local AI ready (${testData.model || selectedModel}, ${testData.latencyMs || 0}ms)`;
                setLocalAiNotice({ kind: 'success', text: okMsg });
                showAgentToast('success', okMsg);
                void refreshLocalAiStatus();
              }
            } catch (err) {
              const errMsg = err instanceof Error ? err.message : 'Network error testing key.';
              setLocalAiNotice({ kind: 'error', text: errMsg });
              showAgentToast('error', errMsg);
            } finally {
              setIsTestingLocalAiKey(false);
            }
          }}
          onClearLocalAiKey={async () => {
            setIsSavingLocalAiKey(true);
            setLocalAiNotice(null);
            try {
              const resp = await fetch(resolveServerApiUrl('/api/local-ai/key'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ clear: true }),
              });
              const data = (await resp.json().catch(() => ({}))) as {
                ok?: boolean;
                configured?: boolean;
                masked?: string;
                source?: string;
              };
              if (data.ok) {
                setLocalAiStatus({
                  configured: Boolean(data.configured),
                  masked: data.masked || '',
                  source: data.source || 'none',
                });
                setAiConfigured(Boolean(data.configured));
                setLocalAiNotice({ kind: 'info', text: 'Local Gemini API key removed from runtime/settings.json.' });
                showAgentToast('info', 'Local Gemini API key cleared');
              }
            } finally {
              setIsSavingLocalAiKey(false);
            }
          }}
          onTestBootGreeting={() => triggerBootGreeting('test')}
          onDownloadAgentZip={handleDownloadAgent}
          isDownloadingAgentZip={isDownloading}
          agentZipComplete={downloadComplete}
          onDownloadDesktopZip={handleDownloadDesktopZip}
          isDownloadingDesktopZip={isDownloadingDesktopZip}
          desktopZipComplete={desktopZipComplete}
          onDownloadExtension={handleDownloadExtension}
          isDownloadingExtension={isDownloadingExtension}
          extensionDownloadComplete={extensionDownloadComplete}
          connectedAgentVersion={pcState.agentVersion}
          bundledAgentVersion={AGENT_VERSION}
          updateAvailable={updateAvailable}
          needsRestart={needsRestart}
          restartReason={effectiveRestartReason}
          onSyncAgent={handleSyncAgent}
          isSyncingAgent={isSyncingAgent}
          syncNotice={syncNotice}
          githubUpdateStatus={effectiveGithubUpdateStatus}
          isCheckingGithubUpdate={isCheckingGithubUpdate}
          isApplyingGithubUpdate={isApplyingGithubUpdate}
          onCheckGithubUpdates={handleCheckGithubUpdates}
          onApplyGithubUpdate={handleApplyGithubUpdate}
          onToggleAutoCheckGithubUpdates={handleToggleAutoCheckGithubUpdates}
          githubPushAuthStatus={githubPushAuthStatus}
          githubPushStage={githubPushStage}
          githubPushStageMessage={githubPushStageMessage}
          githubPushResult={githubPushResult}
          isPushingToGithub={isPushingToGithub}
          onCheckGithubPushAuth={
            !isLocalPcAudioHost && !Boolean(window.ariaDesktop?.isDesktop)
              ? handleCheckGithubPushAuth
              : undefined
          }
          onPushToGithub={
            !isLocalPcAudioHost && !Boolean(window.ariaDesktop?.isDesktop)
              ? handlePushToGithub
              : undefined
          }
          onResetGithubPushState={handleResetGithubPushState}
          pcLogs={pcState.logs}
          cacheStats={pcState.cacheStats}
          pcHealth={pcState.health}
          offlineMode={Boolean(pcState.offlineMode)}
          skippedTracks={pcState.skippedTracks}
          onRetrySkippedTrack={(id) => void handleRetrySkippedTrack(id)}
          onDismissSkippedTrack={(id) => void handleDismissSkippedTrack(id)}
          onClearCache={handleClearCache}
          isClearingCache={isClearingCache}
          ttsSupported={ariaSpeech.isSupported}
          ttsMuted={ariaSpeech.isMuted}
          ttsVoices={ariaSpeech.voices}
          ttsVoiceURI={ariaSpeech.selectedVoiceURI}
          ttsRate={ariaSpeech.rate}
          ttsPitch={ariaSpeech.pitch}
          ttsDuckingEnabled={ariaSpeech.duckingEnabled}
          voiceCatalog={ariaSpeech.voiceCatalog}
          voiceCategoryCounts={ariaSpeech.voiceCategoryCounts}
          activeVoiceId={ariaSpeech.activeVoiceId}
          activeVoiceLabel={ariaSpeech.activeVoiceEntry?.name || null}
          bestEnglishVoiceLabel={ariaSpeech.bestEnglishVoice?.name || null}
          bestSinhalaVoiceLabel={ariaSpeech.bestSinhalaVoice?.name || null}
          isLoadingVoices={ariaSpeech.isLoadingVoices}
          voiceFallbackNotice={ariaSpeech.voiceFallbackNotice}
          onRefreshVoiceCatalog={ariaSpeech.refreshVoiceCatalog}
          onSelectVoiceEntry={(entry) => ariaSpeech.selectAndActivateVoice(entry)}
          onSelectAndTestVoice={(entry) =>
            ariaSpeech.testVoiceEntry(entry, userName || 'there')
          }
          sttSupported={voiceInput.isSupported}
          sttLang={voiceInput.lang}
          sttAutoSend={voiceInput.autoSendOnSilence}
          sttDuckOnListen={voiceInput.duckOnListen}
          sttPushToTalk={voiceInput.pushToTalk}
          sttCommandGuard={voiceInput.commandGuard}
          sttWakeWord={voiceInput.wakeWordEnabled}
          wakeState={voiceInput.wakeState}
          micPermission={voiceInput.micPermission}
          micDevices={voiceInput.micDevices}
          selectedMicId={voiceInput.selectedMicId}
          micFallbackNotice={voiceInput.micFallbackNotice}
          onSelectMicId={voiceInput.setSelectedMicId}
          onRefreshMicDevices={voiceInput.refreshMicDevices}
          wakeDebugLine={voiceInput.wakeDebugLine}
          onToggleTtsMute={handleToggleAiMute}
          onTtsVoiceChange={handleTtsVoiceChange}
          onTtsRateChange={handleTtsRateChange}
          onTtsPitchChange={ariaSpeech.setPitch}
          onTtsDuckingChange={ariaSpeech.setDuckingEnabled}
          onSttLangChange={voiceInput.setLang}
          onSttAutoSendChange={voiceInput.setAutoSendOnSilence}
          onSttDuckOnListenChange={voiceInput.setDuckOnListen}
          onSttPushToTalkChange={voiceInput.setPushToTalk}
          onSttCommandGuardChange={voiceInput.setCommandGuard}
          onSttWakeWordChange={handleToggleWakeWord}
          onEnableMicAndWakeWord={handleEnableMicAndWakeWord}
          onTestTtsVoice={() =>
            ariaSpeech.testVoiceEntry(ariaSpeech.activeVoiceEntry, userName || 'there')
          }
          storageHealth={storageHealth}
          trainRecords={trainRecords}
          isLoadingTrainDb={isLoadingTrainDb}
          isDeletingDb={isDeletingDb}
          deleteDbNotice={deleteDbNotice}
          onRefreshStorageAndTrainDb={refreshStorageAndTrainDb}
          onDeleteTrainRecord={handleDeleteTrainRecord}
          onResetTrainDb={handleResetTrainDb}
          onExportTrainDb={handleExportTrainDb}
          onDeleteDb={handleDeleteDb}
          discordStatus={discordStatusOverride ?? pcState.discord}
          discordHistory={discordHistory}
          discordAlertsEnabled={discordAlertsEnabled}
          discordAlertsMuted={discordAlertsMuted || ariaSpeech.isMuted}
          isSavingDiscord={isSavingDiscord}
          isTestingDiscord={isTestingDiscord}
          isInstallingDeps={isInstallingDeps}
          onSaveDiscordSettings={handleSaveDiscordSettings}
          onToggleDiscordAlertsEnabled={handleToggleDiscordAlertsEnabled}
          onToggleDiscordAlertsMute={handleToggleDiscordAlertsMute}
          onTestDiscordAlert={handleTestDiscordAlert}
          onInstallMissingDeps={handleInstallMissingDeps}
          discordDiagnostics={discordDiagnostics}
          isRunningDiscordDiagnostics={isRunningDiscordDiagnostics}
          onRunDiscordDiagnostics={handleRunDiscordDiagnostics}
          discordInspection={discordInspection}
          isInspectingOnlineUser={isInspectingOnlineUser}
          onInspectOnlineUser={handleInspectOnlineUser}
          authVault={authVaultOverride ?? pcState.authVault}
          hasStagedAuthUpload={hasStagedAuthUpload}
          stagedAuthSummary={stagedAuthSummary}
          autoRestartAfterUpload={autoRestartAfterUpload}
          onToggleAutoRestartAfterUpload={handleToggleAutoRestartAfterUpload}
          isUploadingAuth={isUploadingAuth}
          authUploadNotice={authUploadNotice}
          onUploadAuthFiles={handleUploadAuthFiles}
          onApplyAndRestartAgent={handleApplyAndRestartAgent}
          onClearAuthVault={handleClearAuthVault}
          pcAutoStartEnabled={Boolean(pcState.autoStartEnabled)}
        />
      ) : (
        <>
          {/* Mobile / Tablet Pane Switcher */}
          <div className="lg:hidden sticky top-0 z-30 border-b border-white/10 bg-[#080B19]/90 px-4 py-2.5 backdrop-blur-xl">
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#0C1124] p-1">
              <button
                type="button"
                onClick={() => setMobilePane('chat')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mobilePane === 'chat'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                    : 'text-slate-400'
                }`}
              >
                Aria Chat
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('visualizer')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mobilePane === 'visualizer'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                    : 'text-slate-400'
                }`}
              >
                Sound Ball
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('queue')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mobilePane === 'queue'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                    : 'text-slate-400'
                }`}
              >
                Queue ({pcState.queue.length})
              </button>
            </div>
          </div>

          {/* Actionable Update / Connection Banner (shown only when needed) */}
          {(errorMessage || (syncNotice && syncNotice.type === 'error')) && (
            <div className="mx-auto mt-3 w-full max-w-[1440px] px-4 lg:px-5">
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2 text-xs text-amber-100 backdrop-blur-md"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span className="truncate">
                    {syncNotice?.type === 'error' ? syncNotice.text : errorMessage}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openSettingsAt('connection')}
                    className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-300 cursor-pointer"
                  >
                    Open Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setSyncNotice(null);
                    }}
                    aria-label="Dismiss alert"
                    className="text-amber-200/80 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3-Column Frameless Glass Bento Shell (28% / 42% / 30% on Desktop) */}
          <main
            className={`relative z-10 mx-auto grid w-full max-w-[1600px] flex-1 min-h-0 grid-cols-1 gap-3 p-3 lg:gap-3.5 lg:px-4 lg:py-2.5 ${
              isCompactWindow
                ? 'lg:grid-cols-[minmax(320px,1fr)_minmax(340px,1.2fr)]'
                : 'lg:grid-cols-[minmax(285px,28fr)_minmax(350px,42fr)_minmax(295px,30fr)]'
            }`}
          >
            <div
              className={`min-h-0 flex-col ${
                mobilePane === 'chat' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <LeftBentoColumn
                status={status}
                pcState={pcState}
                messages={messages}
                chatSessions={chatSessions}
                activeChatId={activeChatId}
                onSelectChat={handleSelectChat}
                onNewChat={handleNewChat}
                onDeleteChat={handleDeleteChat}
                onClearChat={handleClearChat}
                isThinking={isThinking}
                activeToolLabel={activeToolLabel}
                draft={composerDraft}
                onDraftChange={(text) => {
                  setComposerDraft(text);
                  if (!text.trim() && !voiceBanner?.needsConfirmation) {
                    pendingVoiceOriginRef.current = null;
                  }
                }}
                onSendPrompt={handleComposerSubmit}
                onOpenWorkspacePath={(targetPath, mode) =>
                  void handleOpenWorkspacePath(targetPath, mode)
                }
                onQuickPick={handleQuickPick}
                onPlayImportedList={handlePlayImportedList}
                onOpenMiniDb={() => setDrawerOpen(true)}
                onOpenAgentControls={() => openSettingsAt('voice')}
                onOpenPcControls={() => setPcControlsOpen(true)}
                scheduledPower={scheduledPower}
                onCancelScheduledPower={() => void handlePcCancelPower()}
                discordBatch={discordBatch}
                onCancelDiscordBatch={() => void handleCancelDiscordBatch()}
                onConfirmPendingAction={(msgId, action) =>
                  void handleConfirmPendingAction(msgId, action)
                }
                onCancelPendingAction={(msgId) => handleCancelPendingAction(msgId)}
                miniDb={miniDb}
                updateAvailable={updateAvailable}
                isAiMuted={ariaSpeech.isMuted}
                isAiSpeaking={isAiVoiceActive}
                ttsVoices={ariaSpeech.voices}
                ttsVoiceURI={ariaSpeech.selectedVoiceURI}
                ttsRate={ariaSpeech.rate}
                ttsPitch={ariaSpeech.pitch}
                ttsDuckingEnabled={ariaSpeech.duckingEnabled}
                hasSinhalaVoice={ariaSpeech.hasSinhalaVoice}
                sinhalaVoiceName={ariaSpeech.sinhalaVoiceName}
                onToggleAiMute={handleToggleAiMute}
                onSpeakMessage={handleSpeakMessage}
                onTestVoice={() =>
                  ariaSpeech.testVoiceEntry(ariaSpeech.activeVoiceEntry, userName || 'there')
                }
                onTtsVoiceChange={handleTtsVoiceChange}
                onTtsRateChange={handleTtsRateChange}
                onTtsPitchChange={ariaSpeech.setPitch}
                onTtsDuckingChange={ariaSpeech.setDuckingEnabled}
                sttSupported={voiceInput.isSupported}
                isListening={voiceInput.isListening}
                interimTranscript={voiceInput.interimTranscript}
                isCorrectingVoice={isCorrectingVoice}
                sttError={voiceInput.error}
                sttLang={voiceInput.lang}
                sttAutoSend={voiceInput.autoSendOnSilence}
                sttDuckOnListen={voiceInput.duckOnListen}
                sttPushToTalk={voiceInput.pushToTalk}
                sttCommandGuard={voiceInput.commandGuard}
                sttWakeWord={voiceInput.wakeWordEnabled}
                wakeState={voiceInput.wakeState}
                micPermission={voiceInput.micPermission}
                wakeDebugLine={voiceInput.wakeDebugLine}
                voiceBanner={voiceBanner}
                onToggleMic={handleToggleMic}
                onStartPushToTalk={handleStartPushToTalk}
                onStopPushToTalk={handleStopPushToTalk}
                onSttLangChange={voiceInput.setLang}
                onSttAutoSendChange={voiceInput.setAutoSendOnSilence}
                onSttDuckOnListenChange={voiceInput.setDuckOnListen}
                onSttPushToTalkChange={voiceInput.setPushToTalk}
                onSttCommandGuardChange={voiceInput.setCommandGuard}
                onSttWakeWordChange={handleToggleWakeWord}
                onEnableMicAndWakeWord={handleEnableMicAndWakeWord}
                onCancelWakeActive={voiceInput.cancelActiveToStandby}
                onClearSttError={voiceInput.clearError}
                onConfirmVoiceBanner={handleConfirmVoiceBanner}
                onUndoVoiceBanner={handleUndoVoiceBanner}
                onDismissVoiceBanner={handleDismissVoiceBanner}
                localAiKeyMissing={isLocalPcAudioHost && aiConfigured === false}
                onOpenLocalAiSettings={() => openSettingsAt('connection')}
                inputRef={chatInputRef}
              />
            </div>

            {!isCompactWindow && (
              <div
                className={`min-h-0 flex-col justify-center ${
                  mobilePane === 'visualizer' ? 'flex' : 'hidden lg:flex'
                }`}
              >
                <AriaVisualizer
                  userName={userName}
                  pcState={pcState}
                  connectionStatus={status}
                  isThinking={isThinking}
                  latencyMs={latencyMs}
                  repeatEnabled={repeatEnabled}
                  audioEngineState={audioEngineState}
                  musicAudioEngine={musicAudioEngineRef.current}
                  aiSpeechEngine={aiSpeechEngineRef.current}
                  pcAudioRef={isLocalPcAudioHost ? pcAudioRef : null}
                  speechTelemetryRef={ariaSpeech.speechTelemetryRef}
                  visualizerMode={profileSettings.visualizerMode}
                  presenceMode={profileSettings.presenceMode}
                  separateAudioReactivity={profileSettings.separateAudioReactivity}
                  reactivitySensitivity={profileSettings.reactivitySensitivity}
                  voiceSyncSensitivity={profileSettings.voiceSyncSensitivity}
                  avatarScale={profileSettings.avatarScale}
                  reducedMotion={profileSettings.reducedMotion}
                  onChangeVisualizerMode={(mode) =>
                    updateProfileSettings({ visualizerMode: mode })
                  }
                  onChangePresenceMode={(mode) =>
                    updateProfileSettings({ presenceMode: mode })
                  }
                  isDuckingMusic={ariaSpeech.isDuckingMusic}
                  hasSpeakableReply={Boolean(latestAssistantText)}
                  onOrbClick={handleOrbClick}
                  onOpenSetup={() => openSettingsAt('connection')}
                  onOpenMiniDb={() => setDrawerOpen(true)}
                  onToggleRepeat={toggleRepeatSafe}
                  onToggleAiMute={handleToggleAiMute}
                  onSpeakLatest={handleSpeakLatest}
                />
              </div>
            )}

            <div
              className={`min-h-0 flex-col ${
                mobilePane === 'queue' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <RightBentoColumn
                status={status}
                tunnelUrl={tunnelUrl}
                tunnelOffline={Boolean(tunnelOfflineUrl && status !== 'connected')}
                localAgentOffline={isLocalPcAudioHost && !localBackendReady}
                agentPort={profileSettings.agentPort || 3001}
                isRestartingLocalAgent={isRestartingLocalAgent}
                onRestartLocalAgent={handleRestartLocalAgent}
                pcState={pcState}
                latencyMs={latencyMs}
                updateAvailable={updateAvailable}
                repeatEnabled={repeatEnabled}
                isDuckingMusic={ariaSpeech.isDuckingMusic}
                announceSkipped={announceSkipped}
                onToggleAnnounceSkipped={handleToggleAnnounceSkipped}
                onToggleRepeat={toggleRepeatSafe}
                onShuffleQueue={() => void handleShuffleQueue()}
                onPlayPause={() => void handlePlayPause()}
                onStop={() => void handleStop()}
                onSkip={() => void handleSkip()}
                onCancelDownload={() => void handleCancelDownload()}
                onVolumeChange={handleVolumeChange}
                onClearQueue={() => void handleClearQueue()}
                onRemoveQueueItem={(reqId) => void handleRemoveQueueItem(reqId)}
                onRetryActive={() => void handleRetryActive()}
                onRetryQueueItem={(reqId) => void handleRetryQueueItem(reqId)}
                onToggleAutoCacheAll={(enabled) => void handleToggleAutoCacheAll(enabled)}
                onToggleDownloadsPaused={(paused) => void handleToggleDownloadsPaused(paused)}
                onRetrySkippedTrack={(id) => void handleRetrySkippedTrack(id)}
                onDismissSkippedTrack={(id) => void handleDismissSkippedTrack(id)}
                onDismissAllSkipped={() => void handleDismissAllSkipped()}
                onQuickAddTrack={handleQuickAddTrack}
                onOpenAgentControls={() => openSettingsAt('connection')}
                discordStatus={discordStatusOverride ?? pcState.discord}
                authVault={authVaultOverride ?? pcState.authVault}
                isTogglingDiscord={isSavingDiscord}
                onToggleDiscordConnect={() => void handleToggleDiscordConnect()}
              />
            </div>
          </main>

          <BottomTransportDock
            status={status}
            pcState={pcState}
            updateAvailable={updateAvailable}
            repeatEnabled={repeatEnabled}
            isListening={voiceInput.isListening}
            sttSupported={voiceInput.isSupported}
            onToggleRepeat={toggleRepeatSafe}
            onShuffleQueue={() => void handleShuffleQueue()}
            onPlayPause={() => void handlePlayPause()}
            onSkip={() => void handleSkip()}
            onVolumeChange={handleVolumeChange}
            onToggleMic={handleToggleMic}
            onOpenSettings={() => setActiveView('settings')}
            onOpenAgentControls={() => openSettingsAt('connection')}
            onOpenTunnelLogs={() => setActiveView('tunnel')}
            onFocusWorkspace={() => setActiveView('workspace')}
          />
        </>
      )}

      <SetupWizardModal
        open={setupWizardOpen}
        onClose={() => {
          setSetupWizardOpen(false);
          if (!profileSettingsRef.current.setupCompleted) {
            updateProfileSettings({ setupCompleted: true });
          }
        }}
        settings={profileSettings}
        sttLang={voiceInput.lang}
        ttsDuckingEnabled={ariaSpeech.duckingEnabled}
        tunnelUrl={tunnelUrl}
        isSocketConnected={status === 'connected'}
        tunnelOffline={Boolean(tunnelOfflineUrl && status !== 'connected')}
        pcAutoStartEnabled={Boolean(pcState.autoStartEnabled)}
        onCompleteSetup={handleCompleteSetupWizard}
      />

      <PcControlsDrawer
        open={pcControlsOpen}
        onClose={() => setPcControlsOpen(false)}
        status={status}
        scheduledPower={scheduledPower}
        onOpenApp={handlePcOpenApp}
        onCloseApp={handlePcCloseApp}
        onRunCommand={handlePcRunCommand}
        onPowerAction={handlePcPowerAction}
        onCancelPower={handlePcCancelPower}
        onOpenSettings={() => openSettingsAt('voice')}
      />

      <DiscordDmToast
        dm={latestDiscordDm}
        muted={discordAlertsMuted || ariaSpeech.isMuted}
        onToggleMute={handleToggleDiscordAlertsMute}
        onDismiss={() => setLatestDiscordDm(null)}
      />

      <AgentStatusToast
        toast={agentToast}
        onDismiss={() => setAgentToast(null)}
      />

      <MiniDbDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        miniDb={miniDb}
        isConnected={status === 'connected'}
        isPcSynced={isPcSynced}
        onPlayTracks={handleDrawerPlayTracks}
        onSaveNewList={(name, tracks) =>
          updateMiniDb((prev) =>
            saveMusicList(prev, {
              name,
              tracks,
              sourceChatId: activeChatId,
              setAsLatest: true,
            }).db,
          )
        }
        onRenameList={(listId, name) =>
          updateMiniDb((prev) => renameMusicList(prev, listId, name))
        }
        onTogglePinList={(listId) =>
          updateMiniDb((prev) => togglePinMusicList(prev, listId))
        }
        onUpdateListTracks={(listId, tracks) =>
          updateMiniDb((prev) => updateMusicListTracks(prev, listId, tracks))
        }
        onDeleteList={(listId) =>
          updateMiniDb((prev) => deleteMusicList(prev, listId))
        }
        onAddAlias={(phrase, target) =>
          updateMiniDb((prev) => upsertManualAlias(prev, phrase, target))
        }
        onAdjustAliasWeight={(aliasId, delta) =>
          updateMiniDb((prev) => adjustAliasWeight(prev, aliasId, delta))
        }
        onDeleteAlias={(aliasId) =>
          updateMiniDb((prev) => deleteAlias(prev, aliasId))
        }
      />

      {isLocalPcAudioHost && (
        <audio
          ref={pcAudioRef}
          crossOrigin="anonymous"
          preload="auto"
          className="hidden"
          onLoadedMetadata={() => {
            const audio = pcAudioRef.current;
            if (!audio) return;
            if (
              pendingSeekSecRef.current > 0 &&
              Number.isFinite(audio.duration) &&
              audio.duration > 1
            ) {
              try {
                audio.currentTime = Math.min(
                  pendingSeekSecRef.current,
                  Math.max(0, audio.duration - 1),
                );
              } catch {
                // Ignore seek errors
              }
              pendingSeekSecRef.current = 0;
            }
          }}
          onPlaying={() => {
            const audio = pcAudioRef.current;
            const sock = socketRef.current;
            const reqId = activeAudioReqIdRef.current;
            if (!audio || !sock || !reqId || audio.paused || audio.currentTime <= 0) return;
            musicAudioEngineRef.current?.attachElement(audio);
            confirmedAudioReqIdRef.current = reqId;
            audioLastSyncAtRef.current = Date.now();
            sock.emit('player_state_sync', {
              requestId: reqId,
              state: 'Playing',
              position: audio.currentTime || 0,
              duration: Number.isFinite(audio.duration) ? audio.duration : 0,
            });
          }}
          onTimeUpdate={() => {
            const audio = pcAudioRef.current;
            const sock = socketRef.current;
            const reqId = activeAudioReqIdRef.current;
            if (!audio || !sock || !reqId || audio.paused || audio.currentTime <= 0) return;
            const firstConfirm = confirmedAudioReqIdRef.current !== reqId;
            const now = Date.now();
            if (!firstConfirm && now - audioLastSyncAtRef.current < 800) return;
            confirmedAudioReqIdRef.current = reqId;
            audioLastSyncAtRef.current = now;
            sock.emit('player_state_sync', {
              requestId: reqId,
              state: 'Playing',
              position: audio.currentTime || 0,
              duration: Number.isFinite(audio.duration) ? audio.duration : 0,
            });
          }}
          onEnded={() => {
            const sock = socketRef.current;
            const reqId = activeAudioReqIdRef.current;
            if (!sock || !reqId) return;
            confirmedAudioReqIdRef.current = null;
            sock.emit('player_state_sync', {
              requestId: reqId,
              ended: true,
            });
          }}
          onError={() => {
            const audio = pcAudioRef.current;
            const sock = socketRef.current;
            const reqId = activeAudioReqIdRef.current;
            if (!audio || !sock || !reqId || !audio.getAttribute('src')) return;
            sock.emit('player_error', {
              requestId: reqId,
              name: 'MEDIA_ERROR',
              code: audio.error?.code ?? null,
              networkState: audio.networkState,
              readyState: audio.readyState,
              message: audio.error?.message || 'PC audio element failed while decoding.',
              src: audio.currentSrc || audio.src || null,
            });
          }}
        />
      )}
    </div>
  );
}
