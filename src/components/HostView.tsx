import { Check, Copy, Eye, EyeOff, Link2, Monitor, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ConnectionStatus } from '../hooks/useScreenShare';
import { StatusIndicator } from './StatusIndicator';

interface HostViewProps {
  roomCode: string;
  status: ConnectionStatus;
  viewerCount: number;
  localStream: MediaStream | null;
  onStopSharing: () => void;
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy for older Android browsers
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function HostView({
  roomCode,
  status,
  viewerCount,
  localStream,
  onStopSharing,
}: HostViewProps) {
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const shareLink = roomCode
    ? `${window.location.origin}/?room=${roomCode}`
    : window.location.origin;

  useEffect(() => {
    const video = videoRef.current;
    if (video && localStream && showPreview) {
      video.srcObject = localStream;
    } else if (video) {
      video.srcObject = null;
    }
  }, [localStream, showPreview]);

  useEffect(() => {
    if (!copiedType) return;
    const timer = window.setTimeout(() => setCopiedType(null), 2400);
    return () => window.clearTimeout(timer);
  }, [copiedType]);

  const handleCopyLink = async () => {
    const ok = await copyTextSafe(shareLink);
    if (ok) setCopiedType('link');
  };

  const handleCopyCode = async () => {
    if (!roomCode) return;
    const ok = await copyTextSafe(roomCode);
    if (ok) setCopiedType('code');
  };

  const formattedCode = roomCode
    ? `${roomCode.slice(0, 3)} ${roomCode.slice(3, 6)}`
    : '--- ---';

  return (
    <section
      aria-label="Mobile Screen Sharing Session"
      className="mx-auto w-full max-w-3xl space-y-6"
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">
              Screen Sharing Active
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Aapki screen live share ho rahi hai
            </p>
          </div>
          <StatusIndicator status={status} viewerCount={viewerCount} isHost />
        </div>

        {/* 6-Digit Room Code Display */}
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-center sm:p-7">
          <p className="text-sm font-medium text-slate-600">
            6-Digit Room Code · PC par yeh code daalein
          </p>

          <button
            type="button"
            onClick={handleCopyCode}
            disabled={!roomCode}
            className="mt-3 inline-flex min-h-[56px] items-center justify-center gap-3 rounded-xl px-5 py-2 font-mono text-4xl font-bold tracking-[0.2em] text-slate-900 tabular-nums transition-colors hover:bg-slate-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:text-5xl"
            title="Tap to copy 6-digit code"
          >
            <span>{formattedCode}</span>
            {copiedType === 'code' ? (
              <Check className="h-6 w-6 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <Copy className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
            )}
          </button>

          <p className="mt-2 text-xs text-slate-500">
            {copiedType === 'code'
              ? 'Code copied! (Code copy ho gaya)'
              : copiedType === 'link'
                ? 'Link copied! Send it to your PC (Link copy ho gaya)'
                : 'Tap code to copy · Code copy karne ke liye dabayein'}
          </p>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleCopyLink}
              disabled={!roomCode}
              className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-blue-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
            >
              {copiedType === 'link' ? (
                <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
              ) : (
                <Link2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {copiedType === 'link'
                  ? 'Copied! (Copy Ho Gaya)'
                  : 'Copy Code / Link (Code Copy Karein)'}
              </span>
            </button>
          </div>
        </div>

        {/* Instructions for PC */}
        <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-sm text-slate-600 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-slate-900">1. Open on PC browser</p>
              <p className="mt-0.5 text-slate-600">
                Apne PC par yahi website kholein ya copy kiya hua link bhejein.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Eye className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
            <div>
              <p className="font-semibold text-slate-900">2. Enter code &amp; minimize</p>
              <p className="mt-0.5 text-slate-600">
                Code daalne ke baad aap phone ki koi bhi app khol sakte hain.
              </p>
            </div>
          </div>
        </div>

        {/* Optional lightweight local preview toggle (off by default to save old Android battery/CPU) */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setShowPreview((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {showPreview ? (
              <>
                <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Hide Local Preview (Preview Band Karein)</span>
              </>
            ) : (
              <>
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Show Local Preview (Apni Screen Check Karein)</span>
              </>
            )}
          </button>

          {showPreview && (
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="mx-auto max-h-64 w-full object-contain"
              />
            </div>
          )}
        </div>
      </div>

      {/* Prominent Red Stop Sharing Button in comfortable mobile thumb zone */}
      <div className="pt-1">
        <button
          type="button"
          onClick={onStopSharing}
          className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-red-600 px-6 py-4 text-base font-bold text-white shadow-sm transition-colors hover:bg-red-700 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 sm:text-lg"
        >
          <Square className="h-5 w-5 fill-current shrink-0" aria-hidden="true" />
          <span>Stop Sharing (Screen Band Karein)</span>
        </button>
      </div>
    </section>
  );
}
