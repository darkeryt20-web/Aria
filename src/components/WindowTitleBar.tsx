import { ArrowLeft, Settings } from 'lucide-react';
import type { ConnectionStatus } from '../types/chat';

interface WindowTitleBarProps {
  activeView: 'workspace' | 'settings' | 'tunnel';
  onChangeView: (view: 'workspace' | 'settings' | 'tunnel') => void;
  status: ConnectionStatus;
  latencyMs: number | null;
  userName: string;
  savedListsCount?: number;
  updateAvailable?: boolean;
  onOpenMiniDb?: () => void;
  onOpenSetupWizard?: () => void;
  isCompactWindow?: boolean;
  onToggleCompactWindow?: () => void;
}

export function WindowTitleBar({
  activeView,
  onChangeView,
  status,
  latencyMs,
  userName,
  updateAvailable = false,
}: WindowTitleBarProps) {
  const isDesktop = Boolean(window.ariaDesktop?.isDesktop);

  const statusText =
    status === 'connected'
      ? latencyMs !== null
        ? `Connected · ${latencyMs}ms`
        : 'Connected'
      : status === 'connecting'
        ? 'Connecting...'
        : 'Offline';

  return (
    <header
      style={{ WebkitAppRegion: isDesktop ? 'drag' : undefined } as React.CSSProperties}
      className="aria-glass-bar relative z-30 mx-3 mt-2.5 flex h-12 shrink-0 items-center justify-between gap-4 rounded-2xl px-4 select-none lg:mx-4"
    >
      {/* Left: Brand & Connection Subtitle (No Mac traffic-light dots, no duplicate OS controls) */}
      <div
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        className="flex min-w-0 items-center gap-3 shrink-0"
      >
        <button
          type="button"
          onClick={() => onChangeView('workspace')}
          className="group flex flex-col items-start text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg px-1"
        >
          <span className="text-[13.5px] font-bold tracking-tight text-slate-50 group-hover:text-sky-200 transition-colors whitespace-nowrap leading-tight">
            Aria <span className="text-slate-400 font-normal">·</span> Personal AI
          </span>
          <span className="flex items-center gap-1.5 text-[10.5px] text-slate-300/80 whitespace-nowrap leading-tight mt-0.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status === 'connected'
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                  : status === 'connecting'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-slate-400'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">{statusText}</span>
            {userName ? (
              <>
                <span aria-hidden="true" className="text-slate-500">
                  -
                </span>
                <span className="font-sans text-slate-200/90 truncate max-w-[160px]">
                  {userName}
                </span>
              </>
            ) : null}
          </span>
        </button>
      </div>

      {/* Right: Single Clean Settings / Back Entry Point */}
      <div
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        className="flex items-center gap-2 shrink-0"
      >
        {activeView === 'workspace' ? (
          <button
            type="button"
            onClick={() => onChangeView('settings')}
            className="aria-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            <span>Settings</span>
            {updateAvailable && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-amber-400"
                title="Update available"
                aria-hidden="true"
              />
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onChangeView('workspace')}
            className="aria-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        )}
      </div>
    </header>
  );
}
