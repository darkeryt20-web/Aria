import { Download, Database } from 'lucide-react';

interface TopBarProps {
  onDownload: () => void;
  isDownloading: boolean;
  onOpenMiniDb: () => void;
  savedListsCount: number;
}

export function TopBar({
  onDownload,
  isDownloading,
  onOpenMiniDb,
  savedListsCount,
}: TopBarProps) {
  return (
    <header className="border-b border-slate-800/90 bg-[#0B1120]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/35 bg-[#090E1A] shadow-sm">
            <svg viewBox="0 0 64 64" className="h-5 w-5" fill="none" aria-hidden="true">
              <path
                d="M32 10L14 52H22.5L26.5 42H37.5L41.5 52H50L32 10ZM29 35L32 27.5L35 35H29Z"
                fill="url(#topAriaGrad)"
              />
              <circle cx="50" cy="14" r="5" fill="#10B981" />
              <defs>
                <linearGradient id="topAriaGrad" x1="14" y1="10" x2="50" y2="52" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#38BDF8" />
                  <stop offset="1" stopColor="#10B981" />
                </linearGradient>
              </defs>
            </svg>
          </span>
          <span className="flex items-baseline gap-2">
            <span className="text-lg font-bold tracking-tight text-slate-50 group-hover:text-sky-300 transition-colors">
              Aria
            </span>
            <span className="hidden sm:inline text-xs font-medium text-slate-400">
              Personal AI
            </span>
          </span>
        </a>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
        >
          <a
            href="#connection"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Connection
          </a>
          <a
            href="#now-playing"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Now Playing
          </a>
          <a
            href="#ai-assistant"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Aria AI
          </a>
          <a
            href="#agent-setup"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Aria Agent
          </a>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenMiniDb}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#111827] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-500/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Database className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span>Lists &amp; Memory ({savedListsCount})</span>
          </button>

          <button
            type="button"
            onClick={onDownload}
            disabled={isDownloading}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isDownloading ? 'Packaging...' : 'Download PC Backend'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
