import { AlertCircle, CheckCircle2, Clock, Loader2, WifiOff } from 'lucide-react';
import type { ConnectionStatus } from '../hooks/useScreenShare';

interface StatusIndicatorProps {
  status: ConnectionStatus;
  viewerCount?: number;
  isHost?: boolean;
}

export function StatusIndicator({ status, viewerCount = 0, isHost = false }: StatusIndicatorProps) {
  switch (status) {
    case 'connected':
      return (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-2.5 text-sm font-semibold text-emerald-700"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75 animate-ping" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-600" />
          </span>
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Connected / Jud Gaya Hai
            {isHost && viewerCount > 0 ? ` (${viewerCount} PC)` : ''}
          </span>
        </div>
      );

    case 'waiting':
      return (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-2.5 text-sm font-semibold text-amber-700"
        >
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Waiting / Intezar Karein</span>
        </div>
      );

    case 'starting':
    case 'connecting':
      return (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-2.5 text-sm font-semibold text-blue-700"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          <span>Connecting / Jud Raha Hai</span>
        </div>
      );

    case 'disconnected':
      return (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-600"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Disconnected / Band Ho Gaya</span>
        </div>
      );

    case 'error':
      return (
        <div
          role="status"
          aria-live="assertive"
          className="inline-flex items-center gap-2.5 text-sm font-semibold text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Connection Issue / Rabta Nahi Hua</span>
        </div>
      );

    case 'idle':
    default:
      return (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-600"
        >
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Ready / Tayyar Hai</span>
        </div>
      );
  }
}
