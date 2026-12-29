import { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  AtSign,
  BellOff,
  Bell,
  X,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import type { DiscordDmEvent } from '../types/chat';

interface DiscordDmToastProps {
  dm: DiscordDmEvent | null;
  muted: boolean;
  onToggleMute: () => void;
  onDismiss: () => void;
}

const AUTO_DISMISS_MS = 5000;
const FADE_DURATION_MS = 280;
const SAFE_DISCORD_URL_RE =
  /^https:\/\/discord\.com\/channels\/(@me|\d{15,22})\/\d{15,22}\/\d{15,22}$/;

function getSafeMessageUrl(url?: string | null): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  return SAFE_DISCORD_URL_RE.test(trimmed) ? trimmed : null;
}

function formatDmTime(ts: string): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function DiscordDmToast({
  dm,
  muted,
  onToggleMute,
  onDismiss,
}: DiscordDmToastProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(100);

  const remainingMsRef = useRef<number>(AUTO_DISMISS_MS);
  const lastTickAtRef = useRef<number>(0);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  // Reset exact 5000ms timer whenever a new message or updated spam count arrives
  const dmKey = dm ? `${dm.id}:${dm.spamCount ?? 1}:${dm.receivedAt ?? ''}` : '';

  useEffect(() => {
    if (!dmKey) return;
    remainingMsRef.current = AUTO_DISMISS_MS;
    lastTickAtRef.current = Date.now();
    setFadingOut(false);
    setProgress(100);
  }, [dmKey]);

  useEffect(() => {
    if (!dmKey || paused) return;

    lastTickAtRef.current = Date.now();
    const tick = window.setInterval(() => {
      const now = Date.now();
      const elapsed = now - lastTickAtRef.current;
      lastTickAtRef.current = now;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);

      const rem = remainingMsRef.current;
      setProgress((rem / AUTO_DISMISS_MS) * 100);

      if (rem <= FADE_DURATION_MS && rem > 0) {
        setFadingOut(true);
      }
      if (rem <= 0) {
        window.clearInterval(tick);
        onDismissRef.current();
      }
    }, 50);

    return () => {
      window.clearInterval(tick);
    };
  }, [dmKey, paused]);

  if (!dm) return null;

  const safeUrl = getSafeMessageUrl(dm.messageUrl);
  const isMention = Boolean(dm.guildId || dm.isServerMention);
  const spamCount = dm.spamCount ?? 1;
  const isSpamming = Boolean(dm.spamGrouped) || spamCount >= 3;
  const locationLabel = isMention
    ? dm.guildName && dm.channelName
      ? `${dm.guildName} · #${dm.channelName}`
      : dm.guildName || (dm.channelName ? `#${dm.channelName}` : 'Server Mention')
    : 'Discord DM';

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`fixed bottom-4 right-4 z-[60] w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl border bg-[#0C1226]/95 text-slate-100 shadow-2xl backdrop-blur-xl transition-all duration-200 ${
        isSpamming
          ? 'border-amber-400/50 shadow-amber-950/40'
          : isMention
            ? 'border-cyan-400/40 shadow-cyan-950/40'
            : 'border-indigo-400/35 shadow-indigo-950/50'
      } ${fadingOut ? 'opacity-0 translate-y-2' : 'opacity-100 translate-y-0'}`}
    >
      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border ${
                isSpamming
                  ? 'border-amber-400/40 bg-amber-500/20 text-amber-300'
                  : isMention
                    ? 'border-cyan-400/35 bg-cyan-500/20 text-cyan-300'
                    : 'border-indigo-400/30 bg-indigo-500/20 text-indigo-300'
              }`}
            >
              {isSpamming ? (
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              ) : isMention ? (
                <AtSign className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`truncate text-xs font-semibold ${
                    isSpamming
                      ? 'text-amber-200'
                      : isMention
                        ? 'text-cyan-200'
                        : 'text-indigo-200'
                  }`}
                >
                  {dm.sender}
                </span>
                <span className="text-[10px] text-slate-400 truncate max-w-[140px]">
                  {locationLabel}
                </span>
                {dm.timestamp && (
                  <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                    {formatDmTime(dm.timestamp)}
                  </span>
                )}
              </div>

              {(dm.mediaLabel || isSpamming || dm.isReplyToMe) && (
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  {dm.mediaLabel && (
                    <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-200">
                      {dm.mediaLabel}
                    </span>
                  )}
                  {dm.isReplyToMe && !dm.spamGrouped && (
                    <span className="rounded-md border border-cyan-400/30 bg-cyan-500/15 px-1.5 py-0.5 text-[9.5px] font-medium text-cyan-200">
                      Reply
                    </span>
                  )}
                  {isSpamming && (
                    <span className="rounded-md border border-amber-400/40 bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-200 tabular-nums">
                      Spamming ×{spamCount}
                    </span>
                  )}
                </div>
              )}

              <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-slate-200 break-words">
                {dm.message}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss Discord notification"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
          <div className="flex items-center gap-2">
            {safeUrl ? (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-2 py-1 text-[11px] font-medium text-indigo-200 transition-colors hover:bg-indigo-500/25 hover:text-white"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span>Open Message</span>
              </a>
            ) : (
              <span className="text-[10px] text-slate-400">
                {muted
                  ? 'Voice muted'
                  : paused
                    ? 'Timer paused'
                    : 'Auto-dismiss 5s'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              muted
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-white/10 bg-[#080C1A] text-slate-300 hover:border-indigo-400/40 hover:text-white'
            }`}
          >
            {muted ? (
              <>
                <Bell className="h-3 w-3" aria-hidden="true" />
                <span>Unmute</span>
              </>
            ) : (
              <>
                <BellOff className="h-3 w-3" aria-hidden="true" />
                <span>Mute</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Exact 5000ms countdown bar (pauses on hover) */}
      <div className="h-[2px] w-full bg-white/5">
        <div
          className={`h-full transition-[width] duration-75 linear ${
            isSpamming ? 'bg-amber-400' : isMention ? 'bg-cyan-400' : 'bg-indigo-400'
          }`}
          style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
        />
      </div>
    </div>
  );
}
