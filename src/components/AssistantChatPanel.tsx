import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Send,
  Trash2,
  Bot,
  Loader2,
  CheckCircle2,
  Info,
  Zap,
  MessageSquarePlus,
  Database,
  Play,
  ListPlus,
  Music2,
  Copy,
} from 'lucide-react';
import type {
  AssistantMessage,
  ChatSession,
  ConnectionStatus,
  GeminiModelId,
  ImportPreviewData,
  QuickPickOption,
} from '../types/chat';

interface AssistantChatPanelProps {
  status: ConnectionStatus;
  messages: AssistantMessage[];
  chatSessions: ChatSession[];
  activeChatId: string;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  isThinking: boolean;
  activeToolLabel: string | null;
  selectedModel: GeminiModelId;
  onModelChange: (model: GeminiModelId) => void;
  lastTtfbMs: number | null;
  onSendPrompt: (text: string) => void;
  onClearChat: () => void;
  onQuickPick: (pick: QuickPickOption) => void;
  onPlayImportedList: (
    preview: ImportPreviewData,
    mode: 'replace' | 'queue_end',
  ) => void;
  onOpenMiniDb: () => void;
}

const SAMPLE_PROMPTS = [
  'Play Dai Dai and Snowman',
  'Play last play music',
  'Give me 5 chill songs',
  'Play that list',
];

function formatTimestamp(isoString: string): string {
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

export function AssistantChatPanel({
  status,
  messages,
  chatSessions,
  activeChatId,
  onSelectChat,
  onNewChat,
  isThinking,
  activeToolLabel,
  selectedModel,
  onModelChange,
  lastTtfbMs,
  onSendPrompt,
  onClearChat,
  onQuickPick,
  onPlayImportedList,
  onOpenMiniDb,
}: AssistantChatPanelProps) {
  const [draft, setDraft] = useState('');
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isConnected = status === 'connected';

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking, activeToolLabel]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isThinking) return;
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendPrompt(trimmed);
    setDraft('');
  };

  return (
    <section
      id="ai-assistant"
      aria-labelledby="ai-assistant-heading"
      className="flex min-h-[560px] flex-col rounded-xl border border-slate-800 bg-[#111827]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-4">
        <div className="min-w-0">
          <h2
            id="ai-assistant-heading"
            className="text-base font-semibold tracking-tight text-slate-50"
          >
            Aria • Personal AI
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {isConnected
              ? 'Streaming SSE + non-blocking PC music dispatch.'
              : 'Connect to Aria Agent above to control music on your PC.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {lastTtfbMs !== null && (
            <div
              title="Time to First Byte from Gemini SSE stream"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-xs font-medium text-emerald-300 tabular-nums whitespace-nowrap"
            >
              <Zap className="h-3 w-3" aria-hidden="true" />
              <span>{lastTtfbMs}ms</span>
            </div>
          )}

          {chatSessions.length > 1 && (
            <select
              aria-label="Switch chat session"
              value={activeChatId}
              disabled={isThinking}
              onChange={(e) => onSelectChat(e.target.value)}
              className="max-w-[140px] rounded-lg border border-slate-700/80 bg-[#090E1A] px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:border-sky-500 focus:outline-none cursor-pointer"
            >
              {chatSessions.map((session, i) => (
                <option key={session.id} value={session.id}>
                  Chat #{chatSessions.length - i}: {session.title}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onNewChat}
            disabled={isThinking}
            title="Start a new chat thread (lists & memory persist across chats)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#090E1A] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/50 hover:text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquarePlus className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={onOpenMiniDb}
            title="Open saved music lists and learned aliases"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#090E1A] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-500/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>Lists</span>
          </button>

          <select
            aria-label="Gemini model"
            value={selectedModel}
            disabled={isThinking}
            onChange={(e) => onModelChange(e.target.value as GeminiModelId)}
            className="rounded-lg border border-slate-700/80 bg-[#090E1A] px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:opacity-50 cursor-pointer"
          >
            <option value="gemini-3.5-flash-lite">
              gemini-3.5-flash-lite (Fastest)
            </option>
            <option value="gemini-helium">
              gemini-helium (Flash)
            </option>
          </select>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              disabled={isThinking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#090E1A] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-[#090E1A] text-sky-400">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-4 text-sm font-semibold text-slate-100">
              Aria — Private PC AI Controller
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
              Streaming replies with zero-thinking latency. Song requests, playlists, and Apple Music links dispatch straight to your PC.
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2 max-w-lg">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={isThinking}
                  onClick={() => onSendPrompt(sample)}
                  className="rounded-lg border border-slate-700/80 bg-[#090E1A] px-3 py-1.5 text-xs text-slate-300 hover:border-sky-500/50 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.role === 'error') {
              return (
                <div
                  key={msg.id}
                  role="alert"
                  className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200 space-y-2"
                >
                  <p>{msg.text}</p>
                  {msg.errorDiagnostic && (
                    <div className="rounded-md border border-red-400/25 bg-[#090E1A]/85 p-2.5 space-y-1.5 text-[11px] font-mono text-slate-300">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-red-300 font-semibold truncate">
                          {msg.errorDiagnostic.primaryChannel} · HTTP {msg.errorDiagnostic.primaryStatus}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const payload = JSON.stringify(msg.errorDiagnostic, null, 2);
                            void navigator.clipboard?.writeText(payload).catch(() => {});
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-sans font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
                        >
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy Diagnostic</span>
                        </button>
                      </div>
                      <div className="text-[10.5px] text-slate-400 break-all">
                        URL: <span className="text-slate-200">{msg.errorDiagnostic.primaryUrl}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        Agent: <span className="text-sky-300">{msg.errorDiagnostic.agentVersion}</span> · Mode:{' '}
                        <span className="text-amber-300">{msg.errorDiagnostic.connectionMode}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-1.5 ${
                  isUser ? 'items-end' : 'items-start'
                }`}
              >
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span
                    className={`font-semibold ${
                      isUser ? 'text-sky-300' : 'text-emerald-300'
                    }`}
                  >
                    {isUser ? 'You' : 'Aria'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {formatTimestamp(msg.timestamp)}
                  </span>
                  {typeof msg.ttfbMs === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {msg.ttfbMs}ms
                      </span>
                    </>
                  )}
                </div>

                {msg.toolTraces && msg.toolTraces.length > 0 && (
                  <div className="flex flex-col gap-1 max-w-[88%]">
                    {msg.toolTraces.map((trace) => (
                      <div
                        key={trace.id}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-xs ${
                          trace.ok
                            ? 'border-slate-800 bg-[#090E1A] text-slate-300'
                            : 'border-amber-400/30 bg-amber-500/10 text-amber-100'
                        }`}
                      >
                        {trace.ok ? (
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Info
                            className="h-3.5 w-3.5 shrink-0 text-amber-300"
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
                    className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      isUser
                        ? 'rounded-br-sm bg-sky-500 text-slate-950 font-medium'
                        : 'rounded-bl-sm border border-slate-700/80 bg-[#1E293B] text-slate-100'
                    }`}
                  >
                    {msg.text}
                  </div>
                )}

                {!isUser && msg.importPreview && (
                  <div className="w-full max-w-[88%] rounded-xl border border-slate-700/90 bg-[#0B1120] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-rose-300"
                          >
                            <Music2 className="h-3 w-3" aria-hidden="true" />
                            <span>Apple Music</span>
                          </span>
                          <span className="truncate text-sm font-semibold text-slate-100">
                            {msg.importPreview.name}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="tabular-nums">
                            {msg.importPreview.totalCount}{' '}
                            {msg.importPreview.totalCount === 1 ? 'track' : 'tracks'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`rounded-md border px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                              msg.importPreview.cachedCount > 0
                                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                : 'border-slate-700 bg-[#090E1A] text-slate-400'
                            }`}
                          >
                            {msg.importPreview.cachedCount} Cached
                          </span>
                        </div>
                      </div>
                    </div>

                    {msg.importPreview.tracks.length > 0 && (
                      <ul className="space-y-1">
                        {msg.importPreview.tracks.slice(0, 4).map((t, idx) => (
                          <li
                            key={`${msg.importPreview!.listId}-prev-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#090E1A] px-2.5 py-1 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                #{idx + 1}
                              </span>
                              <span className="truncate text-slate-200">
                                {t.query}
                              </span>
                            </div>
                            {t.cached && (
                              <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 shrink-0">
                                Cached
                              </span>
                            )}
                          </li>
                        ))}
                        {msg.importPreview.tracks.length > 4 && (
                          <li className="px-1 pt-0.5 text-[11px] text-slate-500">
                            +{msg.importPreview.tracks.length - 4} more track(s) saved in Mini DB
                          </li>
                        )}
                      </ul>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={!isConnected}
                        onClick={() =>
                          onPlayImportedList(msg.importPreview!, 'replace')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {msg.importPreview.mode === 'save_only'
                            ? 'Play Now'
                            : 'Play All'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={!isConnected}
                        onClick={() =>
                          onPlayImportedList(msg.importPreview!, 'queue_end')
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090E1A] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-600 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Queue All</span>
                      </button>
                      <button
                        type="button"
                        onClick={onOpenMiniDb}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090E1A] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-sky-500/50 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Database className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        <span>View in Mini DB</span>
                      </button>
                    </div>
                  </div>
                )}

                {!isUser && msg.quickPicks && msg.quickPicks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-w-[88%] pt-0.5">
                    {msg.quickPicks.map((pick) => (
                      <button
                        key={pick.id}
                        type="button"
                        onClick={() => onQuickPick(pick)}
                        className="rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/20 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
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
          <div className="flex items-center gap-2.5 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-sky-400" aria-hidden="true" />
            <span>{activeToolLabel || 'Streaming response...'}</span>
          </div>
        )}

        <div ref={logEndRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-800 bg-[#0B1120] px-6 py-4 rounded-b-xl"
      >
        <div className="flex items-center gap-3">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={isThinking}
            placeholder='Try "Play Dai Dai and Snowman", paste an Apple Music link, or "Stop"...'
            aria-label="Prompt for Personal AI Assistant"
            className="flex-1 min-w-0 rounded-lg border border-slate-700/80 bg-[#090E1A] px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isThinking || !draft.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Send</span>
          </button>
        </div>
      </form>
    </section>
  );
}
