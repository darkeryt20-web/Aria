import { useEffect, useRef, useState } from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, X } from 'lucide-react';

export interface AgentStatusToastData {
  id: string;
  kind: 'info' | 'success' | 'error';
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface AgentStatusToastProps {
  toast: AgentStatusToastData | null;
  onDismiss: () => void;
}

const AUTO_DISMISS_MS = 5000;
const FADE_DURATION_MS = 260;

export function AgentStatusToast({ toast, onDismiss }: AgentStatusToastProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(100);

  const remainingMsRef = useRef<number>(AUTO_DISMISS_MS);
  const lastTickAtRef = useRef<number>(0);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const toastKey = toast ? `${toast.id}:${toast.kind}:${toast.message}` : '';

  useEffect(() => {
    if (!toastKey) return;
    remainingMsRef.current = AUTO_DISMISS_MS;
    lastTickAtRef.current = Date.now();
    setFadingOut(false);
    setProgress(100);
  }, [toastKey]);

  useEffect(() => {
    if (!toastKey || paused) return;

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
  }, [toastKey, paused]);

  if (!toast) return null;

  const isError = toast.kind === 'error';
  const isSuccess = toast.kind === 'success';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`fixed top-4 right-4 z-[70] w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl border bg-[#0C1226]/95 text-slate-100 shadow-2xl backdrop-blur-xl transition-all duration-200 ${
        isError
          ? 'border-red-400/45 shadow-red-950/50'
          : isSuccess
            ? 'border-emerald-400/45 shadow-emerald-950/50'
            : 'border-sky-400/45 shadow-sky-950/50'
      } ${fadingOut ? 'opacity-0 -translate-y-2' : 'opacity-100 translate-y-0'}`}
    >
      <div className="flex items-start gap-2.5 p-3.5">
        <div
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border ${
            isError
              ? 'border-red-400/40 bg-red-500/20 text-red-300'
              : isSuccess
                ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                : 'border-sky-400/40 bg-sky-500/20 text-sky-300'
          }`}
        >
          {isError ? (
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          ) : isSuccess ? (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold leading-snug text-slate-100 break-words">
            {toast.message}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <p className="text-[10px] text-slate-400">
              {paused ? 'Timer paused' : 'Auto-dismiss 5s'}
            </p>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss();
                }}
                className="rounded-md border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss agent status notification"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white cursor-pointer shrink-0"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Exact 5000ms countdown bar (pauses on hover) */}
      <div className="h-[2px] w-full bg-white/5">
        <div
          className={`h-full transition-[width] duration-75 linear ${
            isError
              ? 'bg-red-400'
              : isSuccess
                ? 'bg-emerald-400'
                : 'bg-sky-400'
          }`}
          style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
        />
      </div>
    </div>
  );
}
