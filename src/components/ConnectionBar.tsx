import type { FormEvent } from 'react';
import { Link2, PlugZap, Unplug, AlertCircle, X } from 'lucide-react';
import type { ConnectionStatus } from '../types/chat';

interface ConnectionBarProps {
  tunnelUrl: string;
  onTunnelUrlChange: (value: string) => void;
  status: ConnectionStatus;
  offlineMode?: boolean;
  errorMessage: string | null;
  onConnect: () => void;
  onDisconnect: () => void;
}

const STATUS_META: Record<
  ConnectionStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  disconnected: {
    label: 'Disconnected',
    dotClass: 'bg-red-500',
    badgeClass:
      'border-red-500/30 bg-red-500/10 text-red-300',
  },
  connecting: {
    label: 'Connecting...',
    dotClass: 'bg-amber-400',
    badgeClass:
      'border-amber-500/30 bg-amber-500/10 text-amber-300',
  },
  connected: {
    label: 'Connected',
    dotClass: 'bg-emerald-500',
    badgeClass:
      'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  },
};

export function ConnectionBar({
  tunnelUrl,
  onTunnelUrlChange,
  status,
  offlineMode = false,
  errorMessage,
  onConnect,
  onDisconnect,
}: ConnectionBarProps) {
  const statusInfo = STATUS_META[status];
  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isConnected || isConnecting) {
      onDisconnect();
    } else {
      onConnect();
    }
  };

  return (
    <section
      id="connection"
      aria-labelledby="connection-heading"
      className="rounded-xl border border-slate-800 bg-[#111827] p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="connection-heading"
            className="text-xl font-semibold tracking-tight text-slate-50"
          >
            Cloudflare Tunnel Connection
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Paste the Quick Tunnel URL from Aria Agent on your Windows PC to open a live Socket.io channel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isConnected && offlineMode && (
            <div
              role="status"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0"
            >
              <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
              <span>PC Offline Mode (Cached)</span>
            </div>
          )}

          <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${statusInfo.badgeClass}`}
          >
            <span
              className={`h-2 w-2 rounded-full ${statusInfo.dotClass}`}
              aria-hidden="true"
            />
            <span>{statusInfo.label}</span>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1 min-w-0">
          <Link2
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="url"
            inputMode="url"
            value={tunnelUrl}
            onChange={(e) => onTunnelUrlChange(e.target.value)}
            disabled={isConnected || isConnecting}
            placeholder="https://random-name.trycloudflare.com"
            aria-label="Cloudflare Tunnel URL"
            className="w-full rounded-lg border border-slate-700/80 bg-[#090E1A] py-2.5 pl-10 pr-9 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-65"
          />
          {tunnelUrl && !isConnected && !isConnecting && (
            <button
              type="button"
              onClick={() => onTunnelUrlChange('')}
              aria-label="Clear URL"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={!isConnected && !isConnecting && !tunnelUrl.trim()}
          className={`inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-50 ${
            isConnected || isConnecting
              ? 'border border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25'
              : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
          }`}
        >
          {isConnected || isConnecting ? (
            <>
              <Unplug className="h-4 w-4" aria-hidden="true" />
              <span>{isConnecting ? 'Cancel' : 'Disconnect'}</span>
            </>
          ) : (
            <>
              <PlugZap className="h-4 w-4" aria-hidden="true" />
              <span>Connect</span>
            </>
          )}
        </button>
      </form>

      {errorMessage && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}
    </section>
  );
}
