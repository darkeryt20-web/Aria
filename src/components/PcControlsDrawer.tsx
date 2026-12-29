import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AppWindow,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  Moon,
  Power,
  RotateCw,
  ShieldAlert,
  SlidersHorizontal,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CommandLogDetail,
  ConnectionStatus,
  PcPowerActionType,
  ScheduledPowerAction,
} from '../types/chat';

interface QuickAppChip {
  label: string;
  key: string;
}

const QUICK_APPS: QuickAppChip[] = [
  { label: 'Chrome', key: 'chrome' },
  { label: 'VS Code', key: 'vscode' },
  { label: 'Discord', key: 'discord' },
  { label: 'Spotify', key: 'spotify' },
  { label: 'Notepad', key: 'notepad' },
  { label: 'Calculator', key: 'calculator' },
  { label: 'Explorer', key: 'explorer' },
  { label: 'Task Manager', key: 'task manager' },
];

const TIMER_PRESETS = [
  { label: 'Now', minutes: 0 },
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
];

export interface PcControlsDrawerProps {
  open: boolean;
  onClose: () => void;
  status: ConnectionStatus;
  scheduledPower: ScheduledPowerAction | null;
  onOpenApp: (app: string) => Promise<{ ok: boolean; message: string }>;
  onCloseApp: (app: string, force: boolean) => Promise<{ ok: boolean; message: string }>;
  onRunCommand: (
    command: string,
    shell: 'powershell' | 'cmd',
    confirmed: boolean,
  ) => Promise<{
    ok: boolean;
    message: string;
    needsConfirmation?: boolean;
    riskReason?: string;
    commandLog?: CommandLogDetail;
  }>;
  onPowerAction: (
    action: PcPowerActionType,
    delaySeconds: number,
    confirmed: boolean,
  ) => Promise<{
    ok: boolean;
    message: string;
    needsConfirmation?: boolean;
  }>;
  onCancelPower: () => Promise<{ ok: boolean; message: string }>;
  onOpenSettings: () => void;
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function PcControlsDrawer({
  open,
  onClose,
  status,
  scheduledPower,
  onOpenApp,
  onCloseApp,
  onRunCommand,
  onPowerAction,
  onCancelPower,
  onOpenSettings,
}: PcControlsDrawerProps) {
  const [appInput, setAppInput] = useState('');
  const [forceClose, setForceClose] = useState(false);
  const [commandInput, setCommandInput] = useState('');
  const [shell, setShell] = useState<'powershell' | 'cmd'>('powershell');
  const [delayMinutes, setDelayMinutes] = useState(0);
  const [customMinutes, setCustomMinutes] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingCmdConfirm, setPendingCmdConfirm] = useState<{
    command: string;
    shell: 'powershell' | 'cmd';
    reason: string;
  } | null>(null);
  const [pendingPowerConfirm, setPendingPowerConfirm] = useState<{
    action: PcPowerActionType;
    delaySeconds: number;
    text: string;
  } | null>(null);
  const [lastLog, setLastLog] = useState<CommandLogDetail | null>(null);
  const [logExpanded, setLogExpanded] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!open || !scheduledPower) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [open, scheduledPower]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const isConnected = status === 'connected';
  const remainingSec = scheduledPower
    ? Math.max(
        0,
        Math.ceil((new Date(scheduledPower.executeAt).getTime() - Date.now()) / 1000),
      )
    : 0;
  void tick;

  const activeDelaySeconds = (() => {
    if (customMinutes.trim()) {
      const parsed = Number(customMinutes);
      if (Number.isFinite(parsed) && parsed > 0) return Math.round(parsed * 60);
    }
    return delayMinutes * 60;
  })();

  const handleOpenApp = async (target?: string) => {
    const name = (target ?? appInput).trim();
    if (!name || busy) return;
    setBusy(`open:${name}`);
    setFeedback(null);
    const res = await onOpenApp(name);
    setFeedback({ ok: res.ok, text: res.message });
    setBusy(null);
  };

  const handleCloseApp = async (target?: string) => {
    const name = (target ?? appInput).trim();
    if (!name || busy) return;
    setBusy(`close:${name}`);
    setFeedback(null);
    const res = await onCloseApp(name, forceClose);
    setFeedback({ ok: res.ok, text: res.message });
    setBusy(null);
  };

  const handleRunCommand = async (confirmed = false, overrideCmd?: string, overrideShell?: 'powershell' | 'cmd') => {
    const cmd = (overrideCmd ?? commandInput).trim();
    const sh = overrideShell ?? shell;
    if (!cmd || busy) return;
    setBusy('cmd');
    setFeedback(null);
    setPendingCmdConfirm(null);
    const res = await onRunCommand(cmd, sh, confirmed);
    if (res.needsConfirmation) {
      setPendingCmdConfirm({
        command: cmd,
        shell: sh,
        reason: res.riskReason || 'may make sensitive changes',
      });
      setFeedback({ ok: false, text: res.message });
    } else {
      setFeedback({ ok: res.ok, text: res.message });
      if (res.commandLog) {
        setLastLog(res.commandLog);
        setLogExpanded(Boolean(res.commandLog.stdout || res.commandLog.stderr));
      }
    }
    setBusy(null);
  };

  const handlePower = async (action: PcPowerActionType, confirmed = false, overrideDelay?: number) => {
    if (busy) return;
    const delay = overrideDelay ?? activeDelaySeconds;
    setBusy(`power:${action}`);
    setFeedback(null);
    setPendingPowerConfirm(null);
    const res = await onPowerAction(action, delay, confirmed);
    if (res.needsConfirmation) {
      setPendingPowerConfirm({
        action,
        delaySeconds: delay,
        text: res.message,
      });
    } else {
      setFeedback({ ok: res.ok, text: res.message });
    }
    setBusy(null);
  };

  const handleCancelTimer = async () => {
    if (busy) return;
    setBusy('cancel');
    const res = await onCancelPower();
    setFeedback({ ok: res.ok, text: res.message });
    setBusy(null);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center bg-[#030612]/55 p-3 backdrop-blur-md transition-opacity"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="PC Controls"
        className="aria-glass-card relative flex max-h-[88vh] w-full max-w-[540px] flex-col overflow-hidden rounded-3xl border border-white/20 text-slate-100 shadow-[0_32px_80px_-16px_rgba(2,6,23,0.92)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-200">
              <AppWindow className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white">PC Controls</h2>
              <p className="text-[11px] text-slate-400">
                {isConnected
                  ? 'Local Windows actions protected on 127.0.0.1'
                  : 'Connect your local PC agent to run Windows actions'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              title="Open Voice & App Settings"
              className="aria-glass-pill flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium text-slate-200 hover:text-white cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PC Controls"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="aria-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Active Power Countdown Banner */}
          {scheduledPower && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-400/35 bg-cyan-500/12 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs text-cyan-100">
                <Clock className="h-4 w-4 text-cyan-300 animate-pulse" aria-hidden="true" />
                <span>
                  Scheduled <strong className="capitalize">{scheduledPower.action}</strong> in{' '}
                  <span className="font-mono tabular-nums font-semibold">
                    {formatCountdown(remainingSec)}
                  </span>
                </span>
              </div>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void handleCancelTimer()}
                className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/20 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Friendly Status Feedback */}
          {feedback && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                feedback.ok
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                  : 'border-amber-300/30 bg-amber-500/10 text-amber-100'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
              ) : (
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
              )}
              <span className="leading-relaxed">{feedback.text}</span>
            </div>
          )}

          {/* App Launcher & Closer */}
          <section className="aria-glass-inner space-y-2.5 rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-100">Apps Launcher &amp; Closer</span>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={forceClose}
                  onChange={(e) => setForceClose(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-black/30 accent-amber-400 cursor-pointer"
                />
                <span>Force close</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={appInput}
                onChange={(e) => setAppInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleOpenApp();
                }}
                placeholder="App name or path (e.g. Chrome, VS Code, Notepad)..."
                className="min-w-0 flex-1 rounded-xl border border-white/12 bg-black/25 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
              />
              <button
                type="button"
                disabled={!appInput.trim() || Boolean(busy)}
                onClick={() => void handleOpenApp()}
                className="rounded-xl border border-cyan-400/35 bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-40 cursor-pointer"
              >
                Open
              </button>
              <button
                type="button"
                disabled={!appInput.trim() || Boolean(busy)}
                onClick={() => void handleCloseApp()}
                className="rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/15 disabled:opacity-40 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_APPS.map((chip) => (
                <div
                  key={chip.key}
                  className="inline-flex items-center overflow-hidden rounded-full border border-white/12 bg-white/[0.05] text-[11px]"
                >
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void handleOpenApp(chip.key)}
                    className="px-2.5 py-1 text-slate-200 hover:bg-cyan-500/20 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                    title={`Open ${chip.label}`}
                  >
                    {chip.label}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => void handleCloseApp(chip.key)}
                    className="border-l border-white/10 px-1.5 py-1 text-slate-400 hover:bg-white/15 hover:text-amber-200 transition-colors cursor-pointer disabled:opacity-40"
                    title={`Close ${chip.label}`}
                    aria-label={`Close ${chip.label}`}
                  >
                    <XCircle className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Quick Command Runner */}
          <section className="aria-glass-inner space-y-2.5 rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                <Terminal className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                <span>Quick Command Runner</span>
              </div>
              <div className="inline-flex rounded-full border border-white/12 bg-black/25 p-0.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setShell('powershell')}
                  className={`rounded-full px-2.5 py-0.5 font-medium cursor-pointer ${
                    shell === 'powershell' ? 'bg-violet-500/30 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  PowerShell
                </button>
                <button
                  type="button"
                  onClick={() => setShell('cmd')}
                  className={`rounded-full px-2.5 py-0.5 font-medium cursor-pointer ${
                    shell === 'cmd' ? 'bg-violet-500/30 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  CMD
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleRunCommand(false);
                }}
                placeholder={shell === 'powershell' ? 'Get-Date' : 'ipconfig'}
                className="min-w-0 flex-1 rounded-xl border border-white/12 bg-black/25 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-violet-400/50 focus:outline-none"
              />
              <button
                type="button"
                disabled={!commandInput.trim() || Boolean(busy)}
                onClick={() => void handleRunCommand(false)}
                className="rounded-xl border border-violet-400/35 bg-violet-500/20 px-3.5 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-500/30 disabled:opacity-40 cursor-pointer"
              >
                {busy === 'cmd' ? 'Running…' : 'Run'}
              </button>
            </div>

            {pendingCmdConfirm && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/35 bg-amber-500/12 px-3 py-2 text-[11px] text-amber-100">
                <span className="min-w-0 flex-1">
                  Safety check: {pendingCmdConfirm.reason.toLowerCase()}.
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void handleRunCommand(true, pendingCmdConfirm.command, pendingCmdConfirm.shell)
                    }
                    className="rounded-full border border-amber-300/45 bg-amber-400/25 px-2.5 py-1 font-semibold text-white hover:bg-amber-400/35 cursor-pointer"
                  >
                    Confirm &amp; Run
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingCmdConfirm(null)}
                    className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-slate-200 hover:bg-white/15 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {lastLog && (
              <div className="overflow-hidden rounded-xl border border-white/10 bg-black/30">
                <button
                  type="button"
                  onClick={() => setLogExpanded((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-[11px] text-slate-300 hover:bg-white/[0.04] cursor-pointer"
                >
                  <span className="truncate font-mono">
                    {lastLog.shell}: {lastLog.command} · exit {lastLog.exitCode}
                  </span>
                  {logExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>
                {logExpanded && (
                  <pre className="aria-scroll max-h-36 overflow-auto border-t border-white/10 p-2.5 font-mono text-[10.5px] leading-relaxed text-slate-200 whitespace-pre-wrap">
                    {lastLog.stdout || lastLog.stderr || '(No output)'}
                  </pre>
                )}
              </div>
            )}
          </section>

          {/* Power & Timed Actions */}
          <section className="aria-glass-inner space-y-3 rounded-2xl p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-100">Power &amp; Timed Actions</span>
              <div className="flex items-center gap-1">
                {TIMER_PRESETS.map((p) => {
                  const active = !customMinutes.trim() && delayMinutes === p.minutes;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setCustomMinutes('');
                        setDelayMinutes(p.minutes);
                      }}
                      className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-cyan-400/45 bg-cyan-500/25 text-cyan-100'
                          : 'border-white/10 bg-white/[0.04] text-slate-300 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  placeholder="min"
                  aria-label="Custom timer minutes"
                  className="w-12 rounded-full border border-white/12 bg-black/25 px-2 py-0.5 text-center font-mono text-[10.5px] text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void handlePower('lock', true)}
                className="aria-glass-pill flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-100 hover:text-white cursor-pointer disabled:opacity-40"
              >
                <Lock className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span>Lock</span>
              </button>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void handlePower('sleep', true)}
                className="aria-glass-pill flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-100 hover:text-white cursor-pointer disabled:opacity-40"
              >
                <Moon className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                <span>Sleep</span>
              </button>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void handlePower('restart', false)}
                className="aria-glass-pill flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-100 hover:text-amber-100 cursor-pointer disabled:opacity-40"
              >
                <RotateCw className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void handlePower('shutdown', false)}
                className="aria-glass-pill flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-100 hover:text-amber-100 cursor-pointer disabled:opacity-40"
              >
                <Power className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                <span>Shutdown</span>
              </button>
            </div>

            {pendingPowerConfirm && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/35 bg-amber-500/12 px-3 py-2 text-[11px] text-amber-100">
                <span>{pendingPowerConfirm.text}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void handlePower(
                        pendingPowerConfirm.action,
                        true,
                        pendingPowerConfirm.delaySeconds,
                      )
                    }
                    className="rounded-full border border-amber-300/45 bg-amber-400/25 px-2.5 py-1 font-semibold text-white hover:bg-amber-400/35 cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingPowerConfirm(null)}
                    className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-slate-200 hover:bg-white/15 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
