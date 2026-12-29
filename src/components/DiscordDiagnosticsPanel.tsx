import { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import type {
  DiscordDiagState,
  DiscordDiagnosticsResult,
  DiscordOnlineUserInspection,
} from '../types/chat';

interface DiscordDiagnosticsPanelProps {
  isConnected: boolean;
  diagnostics: DiscordDiagnosticsResult | null;
  isRunningDiagnostics: boolean;
  onRunDiagnostics: () => Promise<void>;
  inspection: DiscordOnlineUserInspection | null;
  isInspectingUser: boolean;
  onInspectOnlineUser: (nextIndex?: number) => Promise<void>;
}

const SAFE_DISCORD_URL_RE =
  /^https:\/\/discord\.com\/channels\/(@me|\d{15,22})\/\d{15,22}\/\d{15,22}$/;
const SAFE_AVATAR_URL_RE =
  /^https:\/\/cdn\.discordapp\.com\/avatars\/\d{15,22}\/[a-zA-Z0-9_]{4,64}\.(png|gif)\?size=64$/;

function stateBadgeClasses(state: DiscordDiagState): string {
  if (state === 'OK') {
    return 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300';
  }
  if (state === 'EMPTY') {
    return 'border-amber-400/40 bg-amber-500/15 text-amber-200';
  }
  return 'border-red-400/45 bg-red-500/15 text-red-200';
}

function statusPillClasses(status: string): string {
  if (status === 'online') {
    return 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300';
  }
  if (status === 'idle') {
    return 'border-amber-400/40 bg-amber-500/15 text-amber-200';
  }
  if (status === 'dnd') {
    return 'border-red-400/40 bg-red-500/15 text-red-200';
  }
  return 'border-white/10 bg-white/5 text-slate-300';
}

export function DiscordDiagnosticsPanel({
  isConnected,
  diagnostics,
  isRunningDiagnostics,
  onRunDiagnostics,
  inspection,
  isInspectingUser,
  onInspectOnlineUser,
}: DiscordDiagnosticsPanelProps) {
  const [showRawPayload, setShowRawPayload] = useState(false);

  const inspectedUser = inspection?.user ?? null;
  const safeAvatarUrl =
    inspectedUser?.avatarUrl && SAFE_AVATAR_URL_RE.test(inspectedUser.avatarUrl)
      ? inspectedUser.avatarUrl
      : null;

  return (
    <div className="border-t border-white/10 pt-2.5 space-y-2.5">
      {/* Action Row */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={!isConnected || isRunningDiagnostics}
          onClick={() => void onRunDiagnostics()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 disabled:opacity-45 cursor-pointer"
        >
          <Activity
            className={`h-3 w-3 ${isRunningDiagnostics ? 'animate-pulse' : ''}`}
            aria-hidden="true"
          />
          <span>
            {isRunningDiagnostics
              ? 'Running Diagnostics...'
              : 'Run Discord Diagnostics'}
          </span>
        </button>

        <button
          type="button"
          disabled={!isConnected || isInspectingUser}
          onClick={() => void onInspectOnlineUser(0)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:opacity-45 cursor-pointer"
        >
          <Eye className="h-3 w-3" aria-hidden="true" />
          <span>
            {isInspectingUser ? 'Inspecting...' : 'Inspect Online User'}
          </span>
        </button>
      </div>

      {/* Diagnostics Results Grid */}
      {diagnostics && (
        <div className="rounded-xl border border-white/10 bg-[#080C1A] p-2.5 space-y-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-200">
              Discord Diagnostic Layers
            </span>
            <span className="text-[10px] text-slate-500 tabular-nums">
              {new Date(diagnostics.checkedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {/* 1. Gateway Auth & Ready */}
            <div className="rounded-lg border border-white/10 bg-[#0C1226]/70 px-2.5 py-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300 font-medium">Gateway Ready</span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${stateBadgeClasses(diagnostics.gateway.state)}`}
                >
                  {diagnostics.gateway.state}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400 truncate">
                {diagnostics.gateway.connected
                  ? `Connected${diagnostics.gateway.username ? ` · ${diagnostics.gateway.username}` : ''}`
                  : diagnostics.gateway.lastError ||
                    diagnostics.gateway.errorCode ||
                    'Not connected'}
              </p>
            </div>

            {/* 2. Presence & Activity Cache */}
            <div className="rounded-lg border border-white/10 bg-[#0C1226]/70 px-2.5 py-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300 font-medium">
                  Presence / Activity
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${stateBadgeClasses(diagnostics.presence.state)}`}
                >
                  {diagnostics.presence.state}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400">
                on:{diagnostics.presence.statusCounts.online} · idle:
                {diagnostics.presence.statusCounts.idle} · dnd:
                {diagnostics.presence.statusCounts.dnd} · act:
                {diagnostics.presence.withActivities} ({diagnostics.presence.liveCount} live /{' '}
                {diagnostics.presence.cachedCount} cached)
              </p>
            </div>

            {/* 3. DM Channels */}
            <div className="rounded-lg border border-white/10 bg-[#0C1226]/70 px-2.5 py-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300 font-medium">DM Channels</span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${stateBadgeClasses(diagnostics.dmChannels.state)}`}
                >
                  {diagnostics.dmChannels.state}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400 truncate">
                {diagnostics.dmChannels.state === 'FAIL'
                  ? diagnostics.dmChannels.lastError ||
                    diagnostics.dmChannels.errorCode
                  : `${diagnostics.dmChannels.count} channel(s) · HTTP ${diagnostics.dmChannels.httpStatus ?? '—'}`}
              </p>
            </div>

            {/* 4. Relationships */}
            <div className="rounded-lg border border-white/10 bg-[#0C1226]/70 px-2.5 py-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300 font-medium">Relationships</span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${stateBadgeClasses(diagnostics.relationships.state)}`}
                >
                  {diagnostics.relationships.state}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400 truncate">
                {diagnostics.relationships.state === 'FAIL'
                  ? diagnostics.relationships.lastError ||
                    diagnostics.relationships.errorCode
                  : `${diagnostics.relationships.count} contact(s) · HTTP ${diagnostics.relationships.httpStatus ?? '—'}`}
              </p>
            </div>

            {/* 5. Message Read */}
            <div className="rounded-lg border border-white/10 bg-[#0C1226]/70 px-2.5 py-1.5 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300 font-medium">
                  Message Read Test
                  {diagnostics.messageRead.targetLabel
                    ? ` · ${diagnostics.messageRead.targetLabel}`
                    : ''}
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${stateBadgeClasses(diagnostics.messageRead.state)}`}
                >
                  {diagnostics.messageRead.state}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400 truncate">
                {diagnostics.messageRead.state === 'FAIL'
                  ? diagnostics.messageRead.lastError ||
                    diagnostics.messageRead.errorCode
                  : diagnostics.messageRead.channelId
                    ? `channel ${diagnostics.messageRead.channelId} · ${diagnostics.messageRead.count} message(s) · HTTP ${diagnostics.messageRead.httpStatus ?? '—'}`
                    : diagnostics.messageRead.lastError || 'No DM channel tested'}
              </p>
            </div>
          </div>

          {diagnostics.presence.lastPresenceAt && (
            <div className="text-[10px] text-slate-500">
              Last presence update:{' '}
              {new Date(diagnostics.presence.lastPresenceAt).toLocaleString()}
            </div>
          )}
        </div>
      )}

      {/* Inspect Online User Card */}
      {inspection && (
        <div className="rounded-xl border border-emerald-400/25 bg-[#080C1A] p-3 space-y-2.5 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-200">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Online User Inspector
                {inspection.onlineCount > 0
                  ? ` (${inspection.index + 1}/${inspection.onlineCount})`
                  : ''}
              </span>
            </div>

            {inspection.onlineCount > 1 && (
              <button
                type="button"
                disabled={!isConnected || isInspectingUser}
                onClick={() =>
                  void onInspectOnlineUser(
                    (inspection.index + 1) % inspection.onlineCount,
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-slate-200 hover:border-emerald-400/40 hover:text-white disabled:opacity-45 cursor-pointer"
              >
                <RefreshCw
                  className={`h-2.5 w-2.5 ${isInspectingUser ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Next Online User</span>
              </button>
            )}
          </div>

          {!inspection.found || !inspectedUser ? (
            <p className="text-slate-400">
              {inspection.message ||
                'No online, idle, or dnd users are currently cached in presence.'}
            </p>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                {safeAvatarUrl ? (
                  <img
                    src={safeAvatarUrl}
                    alt={`${inspectedUser.displayName} avatar`}
                    className="h-9 w-9 rounded-full border border-white/15 object-cover shrink-0"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-indigo-400/30 bg-indigo-500/20 text-xs font-bold text-indigo-200">
                    {(inspectedUser.displayName || 'U').slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-100 truncate">
                      {inspectedUser.displayName}
                    </span>
                    {inspectedUser.username && (
                      <span className="text-[10px] text-slate-400 truncate">
                        @{inspectedUser.username}
                      </span>
                    )}
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[9.5px] font-semibold ${statusPillClasses(inspectedUser.status)}`}
                    >
                      {inspectedUser.status}
                    </span>
                    <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9.5px] text-slate-300">
                      {inspectedUser.presenceSource}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-slate-300 truncate">
                    Activity:{' '}
                    <span className="text-slate-200 font-medium">
                      {inspectedUser.activitySummary || 'None / Not broadcasting'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#0C1226]/70 p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-300">
                  <span>Last 2 DM Messages</span>
                  {inspection.messagesResult.httpStatus && (
                    <span className="text-slate-500 font-normal">
                      HTTP {inspection.messagesResult.httpStatus}
                    </span>
                  )}
                </div>

                {!inspection.messagesResult.ok ? (
                  <p className="text-[10.5px] text-red-300">
                    {inspection.messagesResult.error ||
                      'DM history unavailable.'}
                  </p>
                ) : inspection.lastMessages.length === 0 ? (
                  <p className="text-[10.5px] text-slate-400">
                    No DM messages found
                  </p>
                ) : (
                  <div className="space-y-1">
                    {inspection.lastMessages.map((m) => {
                      const safeUrl =
                        typeof m.messageUrl === 'string' &&
                        SAFE_DISCORD_URL_RE.test(m.messageUrl.trim())
                          ? m.messageUrl.trim()
                          : null;
                      return (
                        <div
                          key={m.id}
                          className="flex items-start justify-between gap-2 rounded border border-white/5 bg-[#080C1A]/80 px-2 py-1"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold text-slate-200">
                              {m.sender}:{' '}
                            </span>
                            <span className="text-slate-300 break-words">
                              {m.message}
                            </span>
                          </div>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Open Discord message"
                              className="shrink-0 text-indigo-300 hover:text-indigo-200"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Raw Payload Toggle (collapsed by default) */}
          <div className="border-t border-white/10 pt-1.5">
            <button
              type="button"
              onClick={() => setShowRawPayload((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              {showRawPayload ? (
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
              )}
              <span>Raw Payload</span>
            </button>
            {showRawPayload && (
              <pre className="mt-1.5 max-h-48 overflow-auto rounded-lg border border-white/10 bg-[#050814] p-2 font-mono text-[10px] leading-relaxed text-slate-300">
                {JSON.stringify(inspection.rawPayload ?? inspection, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
