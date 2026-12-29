import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldCheck,
  SlidersHorizontal,
  MessageSquarePlus,
  Database,
  Send,
  Mic,
  MicOff,
  Paperclip,
  Loader2,
  CheckCircle2,
  Info,
  Play,
  ListPlus,
  Music2,
  Trash2,
  AudioWaveform,
  Link2,
  Volume2,
  VolumeX,
  ChevronDown,
  Sparkles,
  X,
  Copy,
  Clock,
  Terminal,
  ShieldAlert,
  ChevronUp,
  ImagePlus,
  FolderOpen,
  Code2,
  ExternalLink,
  Download,
  Wrench,
} from 'lucide-react';
import { sortBrowserVoices } from '../hooks/useAriaSpeech';
import { STT_LANGUAGES } from '../hooks/useAriaVoiceInput';
import type {
  AssistantMessage,
  ChatImageAttachment,
  ChatSession,
  ConnectionStatus,
  DiscordBatchStatus,
  ImportPreviewData,
  MiniDbData,
  PcPlaybackState,
  PendingConfirmationAction,
  QuickPickOption,
  ScheduledPowerAction,
} from '../types/chat';

export interface VoiceCorrectionBanner {
  rawText: string;
  correctedText: string;
  confidence: number;
  changed: boolean;
  reason?: string;
  source?: string;
  needsConfirmation: boolean;
  actionLabel?: string;
  canUndo?: boolean;
}

interface LeftBentoColumnProps {
  status: ConnectionStatus;
  pcState: PcPlaybackState;
  messages: AssistantMessage[];
  chatSessions: ChatSession[];
  activeChatId: string;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onDeleteChat?: (chatId: string) => void;
  onClearChat: () => void;
  isThinking: boolean;
  activeToolLabel: string | null;
  draft: string;
  onDraftChange: (text: string) => void;
  onSendPrompt: (text: string, opts?: { attachments?: ChatImageAttachment[] }) => void;
  onOpenWorkspacePath?: (targetPath: string, mode: 'folder' | 'vscode' | 'preview') => void;
  onQuickPick: (pick: QuickPickOption) => void;
  onPlayImportedList: (
    preview: ImportPreviewData,
    mode: 'replace' | 'queue_end',
  ) => void;
  onOpenMiniDb: () => void;
  onOpenAgentControls: () => void;
  onOpenPcControls?: () => void;
  scheduledPower?: ScheduledPowerAction | null;
  onCancelScheduledPower?: () => void;
  discordBatch?: DiscordBatchStatus | null;
  onCancelDiscordBatch?: () => void;
  onConfirmPendingAction?: (msgId: string, action: PendingConfirmationAction) => void;
  onCancelPendingAction?: (msgId: string, action: PendingConfirmationAction) => void;
  miniDb: MiniDbData;
  updateAvailable: boolean;
  isAiMuted: boolean;
  isAiSpeaking: boolean;
  ttsVoices: SpeechSynthesisVoice[];
  ttsVoiceURI: string;
  ttsRate: number;
  ttsPitch: number;
  ttsDuckingEnabled: boolean;
  hasSinhalaVoice: boolean;
  sinhalaVoiceName: string | null;
  onToggleAiMute: () => void;
  onSpeakMessage: (text: string) => void;
  onTestVoice: () => void;
  onTtsVoiceChange: (uri: string) => void;
  onTtsRateChange: (rate: number) => void;
  onTtsPitchChange: (pitch: number) => void;
  onTtsDuckingChange: (enabled: boolean) => void;
  sttSupported: boolean;
  isListening: boolean;
  interimTranscript: string;
  isCorrectingVoice: boolean;
  sttError: string | null;
  sttLang: 'auto' | 'en-US' | 'si-LK';
  sttAutoSend: boolean;
  sttDuckOnListen: boolean;
  sttPushToTalk: boolean;
  sttCommandGuard: boolean;
  sttWakeWord: boolean;
  wakeState: 'off' | 'standby' | 'active' | 'cooldown';
  micPermission?: 'granted' | 'prompt' | 'denied' | 'unsupported';
  wakeDebugLine?: string | null;
  voiceBanner: VoiceCorrectionBanner | null;
  onToggleMic: () => void;
  onStartPushToTalk: () => void;
  onStopPushToTalk: () => void;
  onSttLangChange: (lang: 'auto' | 'en-US' | 'si-LK') => void;
  onSttAutoSendChange: (enabled: boolean) => void;
  onSttDuckOnListenChange: (enabled: boolean) => void;
  onSttPushToTalkChange: (enabled: boolean) => void;
  onSttCommandGuardChange: (enabled: boolean) => void;
  onSttWakeWordChange: (enabled: boolean) => void;
  onEnableMicAndWakeWord?: () => Promise<boolean> | boolean;
  onCancelWakeActive?: () => void;
  onClearSttError: () => void;
  onConfirmVoiceBanner: () => void;
  onUndoVoiceBanner: () => void;
  onDismissVoiceBanner: () => void;
  localAiKeyMissing?: boolean;
  onOpenLocalAiSettings?: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
}

const QUICK_STARTERS = [
  'Play Dai Dai and Snowman',
  'Play last play music',
  'Give me 5 chill songs',
];

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

interface VoiceMenuPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

export function LeftBentoColumn({
  status,
  pcState,
  messages,
  chatSessions,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onClearChat,
  isThinking,
  activeToolLabel,
  draft,
  onDraftChange,
  onSendPrompt,
  onOpenWorkspacePath,
  onQuickPick,
  onPlayImportedList,
  onOpenMiniDb,
  onOpenAgentControls,
  onOpenPcControls,
  scheduledPower = null,
  onCancelScheduledPower,
  discordBatch = null,
  onCancelDiscordBatch,
  onConfirmPendingAction,
  onCancelPendingAction,
  miniDb,
  updateAvailable,
  isAiMuted,
  isAiSpeaking,
  ttsVoices,
  ttsVoiceURI,
  ttsRate,
  ttsPitch,
  ttsDuckingEnabled,
  hasSinhalaVoice,
  sinhalaVoiceName,
  onToggleAiMute,
  onSpeakMessage,
  onTestVoice,
  onTtsVoiceChange,
  onTtsRateChange,
  onTtsPitchChange,
  onTtsDuckingChange,
  sttSupported,
  isListening,
  interimTranscript,
  isCorrectingVoice,
  sttError,
  sttLang,
  sttAutoSend,
  sttDuckOnListen,
  sttPushToTalk,
  sttCommandGuard,
  sttWakeWord,
  wakeState,
  micPermission = 'prompt',
  wakeDebugLine = null,
  voiceBanner,
  onToggleMic,
  onStartPushToTalk,
  onStopPushToTalk,
  onSttLangChange,
  onSttAutoSendChange,
  onSttDuckOnListenChange,
  onSttPushToTalkChange,
  onSttCommandGuardChange,
  onSttWakeWordChange,
  onEnableMicAndWakeWord,
  onCancelWakeActive,
  onClearSttError,
  onConfirmVoiceBanner,
  onUndoVoiceBanner,
  onDismissVoiceBanner,
  localAiKeyMissing = false,
  onOpenLocalAiSettings,
  inputRef,
}: LeftBentoColumnProps) {
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachUrl, setAttachUrl] = useState('');
  const [imageAttachments, setImageAttachments] = useState<ChatImageAttachment[]>([]);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [voicePopoverOpen, setVoicePopoverOpen] = useState(false);
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  const [powerTick, setPowerTick] = useState(0);
  const [batchTick, setBatchTick] = useState(0);
  const [voiceMenuPos, setVoiceMenuPos] = useState<VoiceMenuPosition>({
    top: 72,
    left: 16,
    width: 332,
    maxHeight: 520,
    placement: 'bottom',
  });
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const voiceAnchorRef = useRef<HTMLDivElement | null>(null);
  const voiceMenuRef = useRef<HTMLDivElement | null>(null);
  const pttHoldingRef = useRef(false);

  useEffect(() => {
    if (!scheduledPower) return;
    const id = window.setInterval(() => setPowerTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [scheduledPower]);
  void powerTick;

  useEffect(() => {
    if (!discordBatch?.active || !discordBatch.nextSendAt) return;
    const id = window.setInterval(() => setBatchTick((t) => t + 1), 200);
    return () => window.clearInterval(id);
  }, [discordBatch?.active, discordBatch?.nextSendAt]);
  void batchTick;

  const discordBatchNextSec =
    discordBatch?.active && discordBatch.nextSendAt
      ? Math.max(0, (discordBatch.nextSendAt - Date.now()) / 1000)
      : null;

  const powerRemainingSec = scheduledPower
    ? Math.max(
        0,
        Math.ceil((new Date(scheduledPower.executeAt).getTime() - Date.now()) / 1000),
      )
    : 0;
  const formatPowerCountdown = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  const isConnected = status === 'connected';
  const isOffline = Boolean(pcState.offlineMode || pcState.isOnline === false);
  const isActiveListening = sttWakeWord ? wakeState === 'active' : isListening;
  const recentChats = chatSessions.slice(0, 4);

  const sortedBrowserVoices = useMemo(
    () => sortBrowserVoices(ttsVoices),
    [ttsVoices],
  );

  // Determine the latest assistant message to highlight with subtle glow
  let latestAssistantId: string | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant') {
      latestAssistantId = messages[i].id;
      break;
    }
  }

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking, activeToolLabel]);

  const updateVoiceMenuPosition = useCallback(() => {
    const anchor = voiceAnchorRef.current;
    if (!anchor || typeof window === 'undefined') return;

    const rect = anchor.getBoundingClientRect();
    const margin = 8;
    const width = Math.min(336, Math.max(260, window.innerWidth - margin * 2));
    const left = Math.max(
      margin,
      Math.min(rect.right - width, window.innerWidth - width - margin),
    );

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const measuredHeight = voiceMenuRef.current?.offsetHeight || 460;
    const shouldFlip = spaceBelow < Math.min(measuredHeight, 360) && spaceAbove > spaceBelow;

    if (shouldFlip) {
      setVoiceMenuPos({
        placement: 'top',
        bottom: Math.max(margin, window.innerHeight - rect.top + 8),
        left,
        width,
        maxHeight: Math.max(220, Math.min(540, spaceAbove)),
      });
    } else {
      setVoiceMenuPos({
        placement: 'bottom',
        top: Math.max(margin, rect.bottom + 8),
        left,
        width,
        maxHeight: Math.max(240, Math.min(560, spaceBelow)),
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!voicePopoverOpen) return undefined;
    updateVoiceMenuPosition();
    const raf = window.requestAnimationFrame(updateVoiceMenuPosition);
    window.addEventListener('resize', updateVoiceMenuPosition);
    window.addEventListener('scroll', updateVoiceMenuPosition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateVoiceMenuPosition);
      window.removeEventListener('scroll', updateVoiceMenuPosition, true);
    };
  }, [voicePopoverOpen, updateVoiceMenuPosition]);

  useEffect(() => {
    if (!voicePopoverOpen) return undefined;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      const insideAnchor = voiceAnchorRef.current?.contains(target);
      const insideMenu = voiceMenuRef.current?.contains(target);
      if (!insideAnchor && !insideMenu) {
        setVoicePopoverOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVoicePopoverOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [voicePopoverOpen]);

  const addImageFiles = useCallback(async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter((f) =>
      /^image\/(png|jpeg|jpg|webp|gif)$/i.test(f.type),
    );
    if (incoming.length === 0) return;
    const loaded: ChatImageAttachment[] = [];
    for (const file of incoming.slice(0, 4)) {
      if (file.size > 6 * 1024 * 1024) continue;
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      if (!dataUrl) continue;
      const b64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
      loaded.push({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name || 'image.png',
        mimeType: file.type || 'image/png',
        dataBase64: b64,
        previewUrl: dataUrl,
      });
    }
    if (loaded.length > 0) {
      setImageAttachments((prev) => [...prev, ...loaded].slice(0, 4));
    }
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isThinking || isCorrectingVoice) return;
    const trimmed = draft.trim();
    if (!trimmed && imageAttachments.length === 0) return;
    const attachmentsToSend = imageAttachments.length > 0 ? [...imageAttachments] : undefined;
    onSendPrompt(trimmed || 'Analyze the attached image.', {
      attachments: attachmentsToSend,
    });
    onDraftChange('');
    setImageAttachments([]);
  };

  const handleAttachSubmit = (mode: 'replace' | 'queue_end' | 'save_only') => {
    const val = attachUrl.trim();
    if (!val) return;
    const prefix =
      mode === 'replace'
        ? 'Play '
        : mode === 'queue_end'
          ? 'Queue '
          : 'Import and save ';
    onSendPrompt(`${prefix}${val}`);
    setAttachUrl('');
    setAttachOpen(false);
  };

  return (
    <div className="flex h-full flex-col gap-3.5 min-h-0">

      {/* Portaled Voice Settings Menu (renders in document.body to escape Bento clipping & stacking contexts) */}
      {voicePopoverOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={voiceMenuRef}
            role="dialog"
            aria-label="Aria Voice and Microphone Settings"
            style={{
              position: 'fixed',
              zIndex: 9999,
              left: `${voiceMenuPos.left}px`,
              width: `${voiceMenuPos.width}px`,
              maxHeight: `${voiceMenuPos.maxHeight}px`,
              ...(voiceMenuPos.placement === 'top'
                ? { bottom: `${voiceMenuPos.bottom}px` }
                : { top: `${voiceMenuPos.top}px` }),
            }}
            className="aria-scroll overflow-y-auto rounded-2xl border border-sky-400/35 bg-[#090E20]/98 p-3.5 text-slate-100 shadow-[0_24px_60px_-12px_rgba(2,6,23,0.92)] backdrop-blur-xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                <Sparkles className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>Voice Mode &amp; Audio</span>
                {sttWakeWord && (
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                      wakeState === 'active'
                        ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                        : wakeState === 'cooldown'
                          ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                          : 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    {wakeState === 'active'
                      ? 'Active'
                      : wakeState === 'cooldown'
                        ? 'Cooldown'
                        : 'Standby'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setVoicePopoverOpen(false)}
                aria-label="Close voice settings"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Browser / System Voices */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="popover-browser-voice"
                  className="text-[11px] font-medium text-slate-400"
                >
                  Browser / System Voices ({sortedBrowserVoices.length})
                </label>
                <button
                  type="button"
                  onClick={onTestVoice}
                  className="text-[10.5px] font-semibold text-sky-300 hover:text-sky-200 whitespace-nowrap cursor-pointer"
                >
                  Preview
                </button>
              </div>
              <select
                id="popover-browser-voice"
                value={ttsVoiceURI}
                onChange={(e) => onTtsVoiceChange(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#070B18] px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer"
              >
                {sortedBrowserVoices.length === 0 ? (
                  <option value="">System Default (loading voices...)</option>
                ) : (
                  sortedBrowserVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} [{v.lang || 'default'}]
                    </option>
                  ))
                )}
              </select>
              {hasSinhalaVoice && sinhalaVoiceName && (
                <p className="text-[10.5px] text-violet-200/85">
                  Auto-uses Sinhala voice ({sinhalaVoiceName}) for Sinhala replies.
                </p>
              )}
            </div>

            {/* Speed & Pitch Sliders */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 pt-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <label htmlFor="popover-tts-speed">Speed</label>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {ttsRate.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="popover-tts-speed"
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
                  <label htmlFor="popover-tts-pitch">Pitch</label>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {ttsPitch.toFixed(2)}
                  </span>
                </div>
                <input
                  id="popover-tts-pitch"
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

            {/* Mic Input Language */}
            <div className="space-y-1">
              <label
                htmlFor="popover-stt-lang"
                className="block text-[11px] font-medium text-slate-400"
              >
                Mic Input Language
              </label>
              <select
                id="popover-stt-lang"
                value={sttLang}
                disabled={!sttSupported}
                onChange={(e) =>
                  onSttLangChange(
                    e.target.value === 'en-US' || e.target.value === 'si-LK'
                      ? e.target.value
                      : 'auto',
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-[#070B18] px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-50 cursor-pointer"
              >
                {STT_LANGUAGES.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Behavior Toggles */}
            <div className="space-y-1.5 border-t border-white/10 pt-2">
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sttPushToTalk}
                  onChange={(e) => onSttPushToTalkChange(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-[#070B18] accent-sky-400 cursor-pointer"
                />
                <span>Push-to-Talk (hold Mic)</span>
              </label>
              <label className="flex items-center justify-between gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={sttWakeWord}
                    disabled={!sttSupported}
                    onChange={(e) => onSttWakeWordChange(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-white/20 bg-[#070B18] accent-sky-400 disabled:opacity-50 cursor-pointer"
                  />
                  <span>Wake Word (&ldquo;Aria...&rdquo;)</span>
                </span>
                <span className="text-[10px] text-slate-400">
                  Pause after &ldquo;Aria&rdquo;
                </span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sttCommandGuard}
                  onChange={(e) => onSttCommandGuardChange(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-[#070B18] accent-sky-400 cursor-pointer"
                />
                <span>Command Guard (&ldquo;let&rsquo;s&rdquo; → Stop?)</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sttWakeWord ? true : sttAutoSend}
                  disabled={sttPushToTalk || sttWakeWord}
                  onChange={(e) => onSttAutoSendChange(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-[#070B18] accent-sky-400 disabled:opacity-50 cursor-pointer"
                />
                <span className={sttPushToTalk || sttWakeWord ? 'opacity-60' : ''}>
                  {sttWakeWord
                    ? 'Auto-send after command pause'
                    : 'Auto-send on silence'}
                </span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={ttsDuckingEnabled}
                  onChange={(e) => onTtsDuckingChange(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-[#070B18] accent-sky-400 cursor-pointer"
                />
                <span>Duck music while Aria speaks</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sttDuckOnListen}
                  onChange={(e) => onSttDuckOnListenChange(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-[#070B18] accent-sky-400 cursor-pointer"
                />
                <span>Duck music while listening</span>
              </label>
            </div>

            {/* Test Voice & Mute/Unmute Footer */}
            <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5">
              <button
                type="button"
                onClick={onTestVoice}
                className="rounded-xl border border-white/15 bg-[#070B18] py-1.5 text-xs font-semibold text-slate-200 hover:border-sky-400/50 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                Test Voice
              </button>
              <button
                type="button"
                onClick={onToggleAiMute}
                className={`rounded-xl border py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isAiMuted
                    ? 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    : 'border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                }`}
              >
                {isAiMuted ? 'Unmute Voice' : 'Mute Voice'}
              </button>
            </div>
          </div>,
          document.body,
        )}

      {/* Last 4 Chats & Conversation Card */}
      <section
        id="ai-assistant"
        aria-label="Last 4 Chats and Aria Conversation"
        className="aria-glass-card flex flex-1 flex-col rounded-2xl overflow-hidden min-h-[460px]"
      >
        {/* Header + Quick Controls */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">
              Last 4 Chats
            </span>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              ({chatSessions.length})
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onNewChat}
              disabled={isThinking}
              title="Start a new empty chat session"
              className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-100 hover:border-sky-300/60 hover:bg-sky-500/25 transition-all disabled:opacity-45 cursor-pointer"
            >
              <MessageSquarePlus className="h-3 w-3 text-sky-300" aria-hidden="true" />
              <span>New Chat</span>
            </button>
            <button
              type="button"
              onClick={onOpenPcControls ?? onOpenAgentControls}
              title="Open PC Controls (Apps, Commands, Power)"
              className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-400/45 hover:text-white transition-all cursor-pointer"
            >
              <SlidersHorizontal className="h-3 w-3 text-cyan-300" aria-hidden="true" />
              <span>Controls</span>
            </button>
            <button
              type="button"
              onClick={onOpenMiniDb}
              title="Open Mini DB Lists & Aliases"
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B1022]/80 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-violet-400/45 hover:text-white cursor-pointer"
            >
              <Database className="h-3 w-3 text-emerald-400" aria-hidden="true" />
              <span>Lists</span>
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onClearChat}
                disabled={isThinking}
                title="Clear messages in active chat"
                className="rounded-lg border border-white/10 bg-[#0B1022]/80 p-1.5 text-slate-400 hover:text-amber-200 disabled:opacity-45 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Last 4 Chat Thread Selector */}
        {recentChats.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 border-b border-white/10 bg-[#080B19]/45 px-3 py-2">
            {recentChats.map((session) => {
              const isActive = session.id === activeChatId;
              return (
                <div
                  key={session.id}
                  className={`group flex items-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] transition-all duration-200 ${
                    isActive
                      ? 'border-sky-400/45 bg-sky-500/18 text-sky-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'
                      : 'border-white/8 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isThinking}
                    onClick={() => onSelectChat(session.id)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-1.5 text-left cursor-pointer disabled:opacity-50"
                  >
                    <span className="truncate font-medium">{session.title}</span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                      {session.messages.length}
                    </span>
                  </button>
                  {onDeleteChat && (chatSessions.length > 1 || session.messages.length > 0) && (
                    <button
                      type="button"
                      disabled={isThinking}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteChat(session.id);
                      }}
                      title={`Delete ${session.title}`}
                      aria-label={`Delete ${session.title}`}
                      className="rounded-md p-0.5 text-slate-500 opacity-65 transition-all hover:bg-white/15 hover:text-slate-100 group-hover:opacity-100 cursor-pointer disabled:opacity-30"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Active Power Countdown Pill */}
        {scheduledPower && (
          <div className="flex items-center justify-between gap-2 border-b border-cyan-400/25 bg-cyan-500/12 px-3.5 py-1.5 text-[11px] text-cyan-100">
            <button
              type="button"
              onClick={onOpenPcControls}
              className="flex min-w-0 items-center gap-1.5 truncate cursor-pointer hover:text-white"
            >
              <Clock className="h-3.5 w-3.5 shrink-0 text-cyan-300 animate-pulse" aria-hidden="true" />
              <span className="truncate">
                PC <strong className="capitalize">{scheduledPower.action}</strong> in{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {formatPowerCountdown(powerRemainingSec)}
                </span>
              </span>
            </button>
            {onCancelScheduledPower && (
              <button
                type="button"
                onClick={onCancelScheduledPower}
                className="shrink-0 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        )}

        {/* Live Discord Multi-Message Safety Queue Progress */}
        {discordBatch && (
          <div
            className={`flex items-center justify-between gap-2 border-b px-3.5 py-1.5 text-[11px] backdrop-blur-md transition-colors ${
              discordBatch.state === 'rate_limited' || discordBatch.state === 'error'
                ? 'border-amber-400/25 bg-amber-500/12 text-amber-100'
                : discordBatch.state === 'completed'
                  ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-100'
                  : 'border-indigo-400/25 bg-indigo-500/12 text-indigo-100'
            }`}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              {discordBatch.active ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-300" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
              )}
              <span className="truncate">
                {discordBatch.active && discordBatch.state === 'waiting' && discordBatchNextSec !== null ? (
                  <>
                    Sending{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {discordBatch.currentIndex}/{discordBatch.total}
                    </span>
                    {discordBatch.currentRecipient ? ` (${discordBatch.currentRecipient})` : ''} — next in{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {discordBatchNextSec.toFixed(1)}s
                    </span>
                    ...
                  </>
                ) : discordBatch.active ? (
                  <>
                    Sending{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {discordBatch.currentIndex}/{discordBatch.total}
                    </span>
                    {discordBatch.currentRecipient ? ` to ${discordBatch.currentRecipient}` : ''}...
                  </>
                ) : (
                  discordBatch.note || discordBatch.error || 'Discord batch updated.'
                )}
              </span>
            </div>
            {discordBatch.active && onCancelDiscordBatch && (
              <button
                type="button"
                onClick={onCancelDiscordBatch}
                className="shrink-0 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                Stop Batch
              </button>
            )}
          </div>
        )}

        {/* Messages Feed */}
        <div className="aria-scroll flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3">
          {localAiKeyMissing && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
              <span className="leading-snug">
                Add your Gemini API Key in <strong>Settings → Local AI</strong> to start chatting.
              </span>
              {onOpenLocalAiSettings && (
                <button
                  type="button"
                  onClick={onOpenLocalAiSettings}
                  className="shrink-0 rounded-lg border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25 cursor-pointer"
                >
                  Open Local AI
                </button>
              )}
            </div>
          )}
          {messages.length === 0 ? (
            <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-center px-2">
              <p className="text-xs font-semibold text-slate-200">
                Aria is ready
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400 max-w-[230px]">
                Play songs, queue tracks, replay history, or paste Spotify &amp; Apple Music links.
              </p>
              <div className="mt-3.5 flex flex-col gap-1.5 w-full">
                {QUICK_STARTERS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    disabled={isThinking}
                    onClick={() => onSendPrompt(sample)}
                    className="rounded-xl border border-white/10 bg-[#0B1022]/75 px-3 py-2 text-left text-xs text-slate-300 hover:border-sky-400/45 hover:text-white transition-colors cursor-pointer"
                  >
                    &ldquo;{sample}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.role === 'error') {
                if (msg.errorDiagnostic?.primaryChannel === 'missing_local_key') {
                  return (
                    <div
                      key={msg.id}
                      role="status"
                      className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2"
                    >
                      <p className="leading-relaxed">
                        Add your Gemini API Key in <strong>Settings → Local AI</strong> to start chatting.
                      </p>
                      {onOpenLocalAiSettings && (
                        <button
                          type="button"
                          onClick={onOpenLocalAiSettings}
                          className="shrink-0 rounded-lg border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25 cursor-pointer"
                        >
                          Open Local AI Settings
                        </button>
                      )}
                    </div>
                  );
                }
                return (
                  <div
                    key={msg.id}
                    role="status"
                    className="aria-glass-inner rounded-2xl border-amber-300/25 bg-amber-500/[0.08] px-3 py-2.5 text-xs text-slate-100 space-y-2"
                  >
                    <p className="leading-relaxed text-amber-100/95">{msg.text}</p>
                    {msg.errorDiagnostic && (
                      <div className="rounded-xl border border-white/12 bg-black/25 p-2 space-y-1 text-[10.5px] font-mono text-slate-300">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-amber-200 font-semibold truncate">
                            {msg.errorDiagnostic.primaryChannel} · {msg.errorDiagnostic.primaryStatus}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const payload = JSON.stringify(msg.errorDiagnostic, null, 2);
                              void navigator.clipboard?.writeText(payload).catch(() => {});
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-slate-100 hover:bg-white/20 cursor-pointer"
                            title="Copy diagnostic details"
                          >
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>Copy Details</span>
                          </button>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Agent: <span className="text-sky-300">{msg.errorDiagnostic.agentVersion}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              const isUser = msg.role === 'user';
              const isHighlighted = !isUser && msg.id === latestAssistantId;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-1 ${
                    isUser ? 'items-end' : 'items-start'
                  }`}
                >
                  <div className="flex items-center gap-1.5 px-1 text-[10.5px] text-slate-400">
                    <span className={isUser ? 'text-indigo-300 font-semibold' : 'text-sky-300 font-semibold'}>
                      {isUser ? 'You' : 'Aria'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {formatShortTime(msg.timestamp)}
                    </span>
                    {typeof msg.ttfbMs === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-400">
                          {msg.ttfbMs}ms
                        </span>
                      </>
                    )}
                    {!isUser && msg.modelRoute && (
                      <span
                        title={msg.modelRoute.reason || msg.modelRoute.preferredModel}
                        className={`ml-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-medium whitespace-nowrap ${
                          msg.modelRoute.escalated
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                            : msg.modelRoute.tier === 'carbon'
                              ? 'border-violet-400/40 bg-violet-500/15 text-violet-200'
                              : msg.modelRoute.tier === 'neon'
                                ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                                : 'border-sky-400/30 bg-sky-500/10 text-sky-200'
                        }`}
                      >
                        <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>{msg.modelRoute.badgeLabel}</span>
                      </span>
                    )}
                  </div>

                  {isUser && msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-wrap justify-end gap-1.5 max-w-[92%]">
                      {msg.attachments.map((att) => (
                        <img
                          key={att.id}
                          src={att.previewUrl}
                          alt={att.name}
                          referrerPolicy="no-referrer"
                          className="h-20 w-20 rounded-xl border border-white/15 object-cover"
                        />
                      ))}
                    </div>
                  )}

                  {msg.toolTraces && msg.toolTraces.length > 0 && (
                    <div className="flex flex-col gap-1 max-w-[95%]">
                      {msg.toolTraces.map((trace) => (
                        <div
                          key={trace.id}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[10.5px] ${
                            trace.ok
                              ? 'border-white/10 bg-[#080B19]/85 text-slate-300'
                              : 'border-amber-400/30 bg-amber-500/10 text-amber-100'
                          }`}
                        >
                          {trace.ok ? (
                            <CheckCircle2
                              className="h-3 w-3 shrink-0 text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <Info
                              className="h-3 w-3 shrink-0 text-amber-300"
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{trace.summary}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.text && (
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                        isUser
                          ? 'rounded-br-sm border border-indigo-400/35 bg-indigo-500/25 text-slate-50'
                          : isHighlighted
                            ? 'rounded-bl-sm border border-sky-400/50 bg-[#141D3B]/90 text-slate-100 shadow-[0_0_24px_-8px_rgba(56,189,248,0.45)]'
                            : 'rounded-bl-sm border border-white/10 bg-[#11172E]/85 text-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 flex-1">{msg.text}</span>
                        {!isUser && (
                          <button
                            type="button"
                            onClick={() => onSpeakMessage(msg.text)}
                            title={isAiMuted ? 'Unmute and speak reply' : 'Speak reply'}
                            aria-label="Speak Aria reply"
                            className={`mt-0.5 rounded p-0.5 transition-colors shrink-0 cursor-pointer ${
                              isHighlighted && isAiSpeaking
                                ? 'text-sky-300'
                                : 'text-slate-400 hover:text-sky-300'
                            }`}
                          >
                            {isHighlighted && isAiSpeaking ? (
                              <AudioWaveform className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>
                      {isUser && msg.voiceFix && (
                        <p className="mt-1 text-[10px] text-indigo-200/80">
                          Heard: &ldquo;{msg.voiceFix.rawText}&rdquo; → &ldquo;{msg.voiceFix.correctedText}&rdquo;
                        </p>
                      )}
                    </div>
                  )}

                  {!isUser && msg.commandLog && (
                    <div className="w-full max-w-[95%] overflow-hidden rounded-xl border border-white/12 bg-black/30 backdrop-blur-md">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedLogs((prev) => ({
                            ...prev,
                            [msg.id]: !prev[msg.id],
                          }))
                        }
                        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-[10.5px] text-slate-300 hover:bg-white/[0.04] cursor-pointer"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 truncate font-mono">
                          <Terminal className="h-3 w-3 shrink-0 text-violet-300" aria-hidden="true" />
                          <span className="truncate">
                            {msg.commandLog.shell}: {msg.commandLog.command}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-slate-400">
                          <span>exit {msg.commandLog.exitCode}</span>
                          {expandedLogs[msg.id] ? (
                            <ChevronUp className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3 w-3" aria-hidden="true" />
                          )}
                        </span>
                      </button>
                      {expandedLogs[msg.id] && (
                        <div className="border-t border-white/10 p-2.5 space-y-2 text-[10.5px]">
                          {msg.commandLog.selfHeal && (
                            <div className="space-y-1.5 rounded-lg border border-sky-400/20 bg-sky-500/[0.06] p-2">
                              <div className="flex items-center justify-between gap-2 text-sky-200 font-semibold">
                                <span className="inline-flex items-center gap-1">
                                  <Wrench className="h-3 w-3" aria-hidden="true" />
                                  <span>Self-Healing Trace</span>
                                </span>
                                {msg.commandLog.selfHeal.modelBadge && (
                                  <span className="text-[9.5px] font-normal text-sky-300/90">
                                    {msg.commandLog.selfHeal.modelBadge}
                                  </span>
                                )}
                              </div>
                              <p className="text-rose-200/90">
                                <span className="font-semibold">Original Error:</span> {msg.commandLog.selfHeal.originalError}
                              </p>
                              <p className="text-amber-200/90">
                                <span className="font-semibold">Fix Applied:</span> {msg.commandLog.selfHeal.fixApplied}
                              </p>
                              <p className={msg.commandLog.selfHeal.ok ? 'text-emerald-200' : 'text-slate-300'}>
                                <span className="font-semibold">Final Result:</span> {msg.commandLog.selfHeal.finalResult}
                              </p>
                            </div>
                          )}
                          <pre className="aria-scroll max-h-36 overflow-auto font-mono text-[10.5px] leading-relaxed text-slate-200 whitespace-pre-wrap">
                            {msg.commandLog.stdout || msg.commandLog.stderr || '(No output)'}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}

                  {!isUser && msg.projectCard && (
                    <div className="w-full max-w-[95%] rounded-2xl border border-cyan-400/30 bg-[#0B1228]/90 p-3 space-y-2 backdrop-blur-md">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
                            <Code2 className="h-3 w-3" aria-hidden="true" />
                            <span>{msg.projectCard.kind === 'build' ? 'Project Created' : msg.projectCard.kind === 'upgrade' ? 'Project Upgraded' : msg.projectCard.kind === 'fix' ? 'Project Repaired' : 'Project Inspected'}</span>
                          </span>
                          <p className="truncate text-xs font-semibold text-slate-100">
                            {msg.projectCard.projectName}
                          </p>
                          <p className="truncate font-mono text-[10px] text-slate-400">
                            {msg.projectCard.projectPath}
                          </p>
                        </div>
                        {msg.projectCard.backupPath && (
                          <span className="shrink-0 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[9.5px] text-emerald-200">
                            Backup Saved
                          </span>
                        )}
                      </div>
                      {msg.projectCard.summary && (
                        <p className="text-[11px] text-slate-300 leading-relaxed">{msg.projectCard.summary}</p>
                      )}
                      {msg.projectCard.filesCreated && msg.projectCard.filesCreated.length > 0 && (
                        <p className="text-[10.5px] text-slate-400 font-mono truncate">
                          Files: {msg.projectCard.filesCreated.slice(0, 6).join(', ')}
                          {msg.projectCard.filesCreated.length > 6 ? ` (+${msg.projectCard.filesCreated.length - 6})` : ''}
                        </p>
                      )}
                      {msg.projectCard.filesChanged && msg.projectCard.filesChanged.length > 0 && (
                        <p className="text-[10.5px] text-sky-300/90 font-mono truncate">
                          Changed: {msg.projectCard.filesChanged.join(', ')}
                        </p>
                      )}
                      {msg.projectCard.errorsFixed && msg.projectCard.errorsFixed.length > 0 && (
                        <p className="text-[10.5px] text-emerald-300/90">
                          Errors Fixed: {msg.projectCard.errorsFixed.slice(0, 3).join(' · ')}
                        </p>
                      )}
                      {msg.projectCard.upgradesApplied && msg.projectCard.upgradesApplied.length > 0 && (
                        <p className="text-[10.5px] text-violet-200/90">
                          Upgrades: {msg.projectCard.upgradesApplied.slice(0, 3).join(' · ')}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onOpenWorkspacePath?.(msg.projectCard!.projectPath, 'folder')}
                          className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10.5px] font-medium text-slate-100 hover:bg-white/20 cursor-pointer"
                        >
                          <FolderOpen className="h-3 w-3 text-cyan-300" aria-hidden="true" />
                          <span>Open Folder</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenWorkspacePath?.(msg.projectCard!.projectPath, 'vscode')}
                          className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-medium text-sky-100 hover:bg-sky-500/25 cursor-pointer"
                        >
                          <Code2 className="h-3 w-3" aria-hidden="true" />
                          <span>Open in VS Code</span>
                        </button>
                        {msg.projectCard.previewFile && (
                          <button
                            type="button"
                            onClick={() => onOpenWorkspacePath?.(msg.projectCard!.previewFile!, 'preview')}
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-medium text-emerald-100 hover:bg-emerald-500/25 cursor-pointer"
                          >
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            <span>Preview</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {!isUser && msg.generatedImage && (
                    <div className="w-full max-w-[95%] rounded-2xl border border-white/15 bg-[#0A1024]/90 p-3 space-y-2 backdrop-blur-md">
                      {msg.generatedImage.ok && (msg.generatedImage.dataUrl || msg.generatedImage.imageUrl) ? (
                        <>
                          <img
                            src={msg.generatedImage.dataUrl || msg.generatedImage.imageUrl}
                            alt={msg.generatedImage.prompt}
                            referrerPolicy="no-referrer"
                            className="w-full rounded-xl border border-white/10 object-cover max-h-64"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="truncate text-[10.5px] text-slate-300">
                              {msg.generatedImage.prompt}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <a
                                href={msg.generatedImage.dataUrl || msg.generatedImage.imageUrl}
                                download={msg.generatedImage.fileName || 'aria-image.png'}
                                className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-medium text-sky-100 hover:bg-sky-500/25"
                              >
                                <Download className="h-3 w-3" aria-hidden="true" />
                                <span>Download</span>
                              </a>
                              {msg.generatedImage.localPath && (
                                <button
                                  type="button"
                                  onClick={() => onOpenWorkspacePath?.(msg.generatedImage!.localPath!, 'folder')}
                                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10.5px] font-medium text-slate-100 hover:bg-white/20 cursor-pointer"
                                >
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                  <span>Open</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="flex items-start gap-2 text-[11px] text-amber-100">
                          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                          <div className="space-y-0.5">
                            <p className="font-semibold text-amber-50">Image Generation Requires Paid Key</p>
                            <p className="text-amber-100/85 leading-relaxed">
                              {msg.generatedImage.message ||
                                'Enable a billing-enabled Gemini API key in Settings > Secrets to generate raster images. Image understanding (Vision) works now.'}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {!isUser && msg.pendingConfirmation && (
                    <div className="w-full max-w-[95%] rounded-2xl border border-amber-300/35 bg-amber-500/[0.1] px-3 py-2.5 text-[11px] text-amber-100 space-y-2 backdrop-blur-md">
                      <div className="flex items-start gap-2">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-semibold text-amber-50">{msg.pendingConfirmation.label}</p>
                          {msg.pendingConfirmation.reason && (
                            <p className="text-[10.5px] text-amber-100/80">
                              {msg.pendingConfirmation.reason}
                            </p>
                          )}
                          {msg.pendingConfirmation.command && (
                            <p className="mt-1 truncate rounded-md bg-black/30 px-2 py-0.5 font-mono text-[10px] text-slate-200">
                              {msg.pendingConfirmation.command}
                            </p>
                          )}
                        </div>
                      </div>
                      {msg.pendingConfirmation.status === 'pending' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onConfirmPendingAction?.(msg.id, msg.pendingConfirmation!)
                            }
                            className="rounded-full border border-amber-300/45 bg-amber-400/25 px-3 py-1 text-[10.5px] font-semibold text-white hover:bg-amber-400/35 cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onCancelPendingAction?.(msg.id, msg.pendingConfirmation!)
                            }
                            className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10.5px] font-medium text-slate-200 hover:bg-white/15 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <p className="text-[10.5px] font-medium text-slate-300">
                          {msg.pendingConfirmation.status === 'confirmed'
                            ? 'Confirmed.'
                            : 'Cancelled.'}
                        </p>
                      )}
                    </div>
                  )}

                  {!isUser && msg.importPreview && (
                    <div className="w-full rounded-xl border border-white/10 bg-[#090D1D]/90 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className={`inline-flex items-center gap-1 text-[10.5px] font-semibold ${
                              msg.importPreview.source === 'spotify'
                                ? 'text-emerald-300'
                                : 'text-rose-300'
                            }`}
                          >
                            <Music2 className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {msg.importPreview.source === 'spotify' ? 'Spotify' : 'Apple Music'}
                            </span>
                          </span>
                          <p className="truncate text-xs font-semibold text-slate-100">
                            {msg.importPreview.name}
                          </p>
                        </div>
                        <span className="font-mono text-[10.5px] text-slate-400 tabular-nums shrink-0">
                          {msg.importPreview.cachedCount}/{msg.importPreview.totalCount} cached
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!isConnected}
                          onClick={() =>
                            onPlayImportedList(msg.importPreview!, 'replace')
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45 cursor-pointer"
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>Play All</span>
                        </button>
                        <button
                          type="button"
                          disabled={!isConnected}
                          onClick={() =>
                            onPlayImportedList(msg.importPreview!, 'queue_end')
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#10162B] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-white/25 disabled:opacity-45 cursor-pointer"
                        >
                          <ListPlus className="h-3 w-3" aria-hidden="true" />
                          <span>Queue All</span>
                        </button>
                        <button
                          type="button"
                          onClick={onOpenMiniDb}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#10162B] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-sky-400/45 cursor-pointer"
                        >
                          <span>Mini DB</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {!isUser && msg.quickPicks && msg.quickPicks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 max-w-[95%] pt-0.5">
                      {msg.quickPicks.map((pick) => (
                        <button
                          key={pick.id}
                          type="button"
                          onClick={() => onQuickPick(pick)}
                          className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25 hover:text-white transition-colors cursor-pointer"
                        >
                          {pick.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {isThinking && (
            <div className="flex items-center gap-2 text-xs text-sky-300 px-1">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>{activeToolLabel || 'Aria is thinking...'}</span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Mini DB Lounge Strip (inside bottom of chat card) */}
        <button
          type="button"
          onClick={onOpenMiniDb}
          className="mx-3 mb-3 flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#0A0E1F]/80 px-3 py-2 text-left hover:border-violet-400/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-200 truncate">
                Mini DB · {miniDb.lists.length} Lists · {miniDb.aliases.length} Aliases
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {pcState.title
                  ? `Now playing: ${pcState.title}`
                  : miniDb.lastPlayedTrack
                    ? `Last played: ${miniDb.lastPlayedTrack.resolvedTitle}`
                    : 'Open saved lists, aliases & history'}
              </p>
            </div>
          </div>
          <span className="text-[10.5px] font-medium text-sky-300 whitespace-nowrap shrink-0">
            Open
          </span>
        </button>

        {/* Optional Attach Apple Music / Track Link Drawer */}
        {attachOpen && (
          <div className="border-t border-white/10 bg-black/20 backdrop-blur-xl px-3 py-2.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-200">
              <Link2 className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              <span>Paste Apple Music or YouTube URL</span>
            </div>
            <input
              type="text"
              value={attachUrl}
              onChange={(e) => setAttachUrl(e.target.value)}
              placeholder="https://music.apple.com/..."
              className="w-full rounded-xl border border-white/15 bg-black/25 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-400 focus:border-cyan-300/60 focus:outline-none"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!attachUrl.trim()}
                onClick={() => handleAttachSubmit('replace')}
                className="rounded-lg bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45 cursor-pointer"
              >
                Import &amp; Play
              </button>
              <button
                type="button"
                disabled={!attachUrl.trim()}
                onClick={() => handleAttachSubmit('queue_end')}
                className="rounded-lg border border-white/10 bg-[#10162B] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-white/25 disabled:opacity-45 cursor-pointer"
              >
                Queue
              </button>
              <button
                type="button"
                disabled={!attachUrl.trim()}
                onClick={() => handleAttachSubmit('save_only')}
                className="rounded-lg border border-white/10 bg-[#10162B] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-white/25 disabled:opacity-45 cursor-pointer"
              >
                Save Only
              </button>
            </div>
          </div>
        )}

        {/* Bottom Chat Composer */}
        <form
          onSubmit={handleSubmit}
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              e.preventDefault();
              setIsDraggingImage(true);
            }
          }}
          onDragLeave={() => setIsDraggingImage(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingImage(false);
            if (e.dataTransfer.files?.length) {
              void addImageFiles(e.dataTransfer.files);
            }
          }}
          className={`border-t px-3 py-2.5 space-y-2 transition-colors ${
            isDraggingImage
              ? 'border-cyan-400/70 bg-cyan-500/10'
              : 'border-white/10 bg-[#080B19]/75'
          }`}
        >
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void addImageFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          {imageAttachments.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/25 p-2">
              {imageAttachments.map((att) => (
                <div key={att.id} className="relative group">
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-lg border border-white/15 object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${att.name}`}
                    onClick={() =>
                      setImageAttachments((prev) => prev.filter((item) => item.id !== att.id))
                    }
                    className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-slate-900 border border-white/25 text-slate-200 hover:bg-rose-500 hover:text-white cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
              <span className="text-[10.5px] text-slate-400">
                {imageAttachments.length} image{imageAttachments.length === 1 ? '' : 's'} attached for Vision analysis
              </span>
            </div>
          )}
          {/* Voice transcript correction / fast-command undo chip */}
          {voiceBanner && (
            <div
              role="status"
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${
                voiceBanner.needsConfirmation || voiceBanner.canUndo
                  ? 'border-amber-400/40 bg-amber-500/10 text-amber-100'
                  : 'border-sky-400/35 bg-sky-500/10 text-sky-100'
              }`}
            >
              <div className="min-w-0 flex-1">
                <span className="truncate block">
                  {voiceBanner.actionLabel ? (
                    <>
                      Heard: &ldquo;{voiceBanner.rawText}&rdquo; → {voiceBanner.actionLabel}?
                    </>
                  ) : voiceBanner.changed ? (
                    <>
                      Heard: &ldquo;{voiceBanner.rawText}&rdquo; → &ldquo;{voiceBanner.correctedText}&rdquo;
                    </>
                  ) : (
                    <>Heard: &ldquo;{voiceBanner.rawText}&rdquo;</>
                  )}
                </span>
                {voiceBanner.needsConfirmation && (
                  <span className="block text-[10px] text-amber-200/80">
                    Low confidence ({Math.round(voiceBanner.confidence * 100)}%) — edit or confirm before playing
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {voiceBanner.canUndo && (
                  <button
                    type="button"
                    onClick={onUndoVoiceBanner}
                    className="rounded-lg bg-amber-400 px-2 py-0.5 text-[10.5px] font-semibold text-slate-950 hover:bg-amber-300 whitespace-nowrap cursor-pointer"
                  >
                    Undo
                  </button>
                )}
                {voiceBanner.needsConfirmation && (
                  <button
                    type="button"
                    onClick={onConfirmVoiceBanner}
                    className="rounded-lg bg-amber-400 px-2 py-0.5 text-[10.5px] font-semibold text-slate-950 hover:bg-amber-300 whitespace-nowrap cursor-pointer"
                  >
                    Confirm &amp; Send
                  </button>
                )}
                <button
                  type="button"
                  onClick={onDismissVoiceBanner}
                  aria-label="Dismiss heard transcript notice"
                  className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Live interim STT transcript preview & Wake Word status */}
          {(isActiveListening || isCorrectingVoice) ? (
            <div
              className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${
                sttWakeWord && wakeState === 'active'
                  ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-100'
                  : 'border-sky-400/30 bg-sky-500/10 text-sky-200'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                {isCorrectingVoice ? (
                  <>
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin text-sky-300" aria-hidden="true" />
                    <span>Refining voice command with Mini DB...</span>
                  </>
                ) : (
                  <>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full animate-ping ${
                        sttWakeWord && wakeState === 'active' ? 'bg-emerald-400' : 'bg-red-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium">
                      {sttWakeWord && wakeState === 'active' ? (
                        <>
                          <span className="font-semibold text-emerald-300">Aria Listening...</span>
                          {interimTranscript ? (
                            <span className="ml-1.5 text-slate-100">{interimTranscript}</span>
                          ) : (
                            <span className="ml-1.5 text-emerald-200/80">speak your command</span>
                          )}
                        </>
                      ) : interimTranscript ? (
                        interimTranscript
                      ) : (
                        `Listening (${sttLang === 'auto' ? 'Auto / Singlish' : sttLang})...`
                      )}
                    </span>
                  </>
                )}
              </div>
              {sttWakeWord && wakeState === 'active' && !isCorrectingVoice && onCancelWakeActive && (
                <button
                  type="button"
                  onClick={onCancelWakeActive}
                  className="shrink-0 rounded-lg border border-emerald-400/35 bg-[#080D1F]/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/20 whitespace-nowrap cursor-pointer"
                  title="Return to Wake Word standby (Esc)"
                >
                  Esc · Standby
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-[#0A1024]/75 px-2.5 py-1.5 text-[10.5px] text-slate-300 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={!sttSupported}
                    onClick={() => {
                      if (!sttWakeWord && micPermission !== 'granted' && onEnableMicAndWakeWord) {
                        void onEnableMicAndWakeWord();
                        return;
                      }
                      onSttWakeWordChange(!sttWakeWord);
                    }}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                      !sttSupported
                        ? 'border-white/10 bg-white/5 text-slate-500'
                        : sttWakeWord
                          ? micPermission === 'denied'
                            ? 'border-red-400/45 bg-red-500/15 text-red-200'
                            : wakeState === 'cooldown'
                              ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                              : 'border-sky-400/45 bg-sky-500/20 text-sky-200'
                          : 'border-white/15 bg-white/5 text-slate-400 hover:text-slate-200'
                    }`}
                    title={sttWakeWord ? 'Click to turn Wake Word OFF' : 'Click to turn Wake Word ON'}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        !sttSupported || !sttWakeWord
                          ? 'bg-slate-500'
                          : micPermission === 'denied'
                            ? 'bg-red-400'
                            : wakeState === 'cooldown'
                              ? 'bg-amber-400'
                              : isListening
                                ? 'bg-emerald-400'
                                : 'bg-sky-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>Wake Word: {sttWakeWord ? 'ON' : 'OFF'}</span>
                  </button>

                  <span className="truncate text-slate-400">
                    {!sttSupported
                      ? 'Voice input unsupported'
                      : !sttWakeWord
                        ? 'Off — click to enable'
                        : micPermission === 'denied'
                          ? 'Mic Blocked'
                          : wakeState === 'cooldown'
                            ? 'Echo guard while Aria speaks'
                            : isListening
                              ? 'Listening for "Aria..."'
                              : 'Mic access needed for hands-free standby'}
                  </span>
                </div>

                {sttSupported &&
                  sttWakeWord &&
                  (micPermission === 'denied' || (!isListening && micPermission === 'prompt')) &&
                  onEnableMicAndWakeWord && (
                    <button
                      type="button"
                      onClick={() => void onEnableMicAndWakeWord()}
                      className="shrink-0 rounded-md border border-sky-400/45 bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-100 hover:bg-sky-500/30 whitespace-nowrap cursor-pointer"
                    >
                      Enable Mic &amp; Wake Word
                    </button>
                  )}
              </div>
              {sttWakeWord && wakeDebugLine && (
                <p className="truncate font-mono text-[10px] text-slate-400/90">
                  {wakeDebugLine}
                </p>
              )}
            </div>
          )}

          {sttError && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
              <span className="truncate">{sttError}</span>
              <button
                type="button"
                onClick={onClearSttError}
                aria-label="Dismiss microphone error"
                className="text-amber-200/80 hover:text-white cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0C1124]/90 pl-3.5 pr-1.5 py-1.5 focus-within:border-sky-400/60">
            <input
              ref={inputRef}
              type="text"
              value={isActiveListening && interimTranscript ? interimTranscript : draft}
              onChange={(e) => onDraftChange(e.target.value)}
              onPaste={(e) => {
                const files = Array.from(e.clipboardData?.files || []).filter((f) =>
                  f.type.startsWith('image/'),
                );
                if (files.length > 0) {
                  e.preventDefault();
                  void addImageFiles(files);
                }
              }}
              disabled={isThinking || isCorrectingVoice}
              placeholder={
                isActiveListening
                  ? 'Aria Listening... speak song or command'
                  : sttWakeWord
                    ? 'Type message or say "Aria..." then pause'
                    : 'Type your message here...'
              }
              aria-label="Message Aria"
              className="flex-1 min-w-0 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => {
                if (sttPushToTalk) return;
                onToggleMic();
              }}
              onPointerDown={() => {
                if (!sttPushToTalk || !sttSupported) return;
                pttHoldingRef.current = true;
                onStartPushToTalk();
              }}
              onPointerUp={() => {
                if (!sttPushToTalk || !pttHoldingRef.current) return;
                pttHoldingRef.current = false;
                onStopPushToTalk();
              }}
              onPointerLeave={() => {
                if (!sttPushToTalk || !pttHoldingRef.current) return;
                pttHoldingRef.current = false;
                onStopPushToTalk();
              }}
              onPointerCancel={() => {
                if (!sttPushToTalk || !pttHoldingRef.current) return;
                pttHoldingRef.current = false;
                onStopPushToTalk();
              }}
              disabled={!sttSupported && !isActiveListening}
              aria-label={
                sttPushToTalk
                  ? isActiveListening
                    ? 'Release to send voice command'
                    : 'Hold to talk'
                  : sttWakeWord
                    ? isActiveListening
                      ? 'Send active wake command'
                      : 'Wake Word standby (click to speak now)'
                    : isActiveListening
                      ? 'Stop voice input'
                      : 'Start voice input'
              }
              title={
                !sttSupported
                  ? 'Voice input unsupported in this browser'
                  : sttPushToTalk
                    ? isActiveListening
                      ? 'Release to send'
                      : 'Hold Mic to talk (Push-to-Talk)'
                    : sttWakeWord
                      ? isActiveListening
                        ? 'Aria Listening... click to send or Esc for Standby'
                        : 'Wake Word Standby ("Aria...") — click to activate now'
                      : isActiveListening
                        ? 'Listening... click to stop & send'
                        : 'Voice prompt'
              }
              className={`relative rounded-full p-1.5 transition-colors cursor-pointer select-none touch-none disabled:opacity-40 ${
                isActiveListening
                  ? 'bg-red-500/25 text-red-200 ring-2 ring-red-400/45 animate-pulse'
                  : sttWakeWord
                    ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/35 hover:bg-sky-500/25'
                    : 'text-slate-400 hover:text-white'
              }`}
            >
              {isActiveListening ? (
                <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              aria-label="Attach image for vision analysis"
              title="Attach, drop, or paste image (Vision)"
              className={`rounded-full p-1.5 transition-colors cursor-pointer ${
                imageAttachments.length > 0
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setAttachOpen((prev) => !prev)}
              aria-label="Attach playlist link"
              title="Attach Spotify or Apple Music URL"
              className={`rounded-full p-1.5 transition-colors cursor-pointer ${
                attachOpen
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="submit"
              disabled={isThinking || isCorrectingVoice || (!draft.trim() && imageAttachments.length === 0)}
              aria-label="Send message"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-sky-400 to-indigo-400 text-slate-950 hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
