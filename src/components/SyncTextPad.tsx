import { Check, Copy, Mic, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface SyncTextPadProps {
  roomCode: string;
  syncedText: string;
  onChangeText: (text: string, immediate?: boolean) => void;
  onQuickCreateSyncRoom: () => void;
  onQuickJoinSyncRoom: (code: string) => void;
}

interface SpeechRecognitionAlt {
  transcript: string;
}
interface SpeechRecognitionRes {
  isFinal: boolean;
  [idx: number]: SpeechRecognitionAlt;
}
interface SpeechRecognitionEvt {
  results: ArrayLike<SpeechRecognitionRes>;
}
interface SpeechRecInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEvt) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecCtor = new () => SpeechRecInstance;

async function copySafe(text: string): Promise<boolean> {
  if (!text) return false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Legacy fallback for older Android browsers
    }
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    el.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function SyncTextPad({
  roomCode,
  syncedText,
  onChangeText,
  onQuickCreateSyncRoom,
  onQuickJoinSyncRoom,
}: SyncTextPadProps) {
  const [copied, setCopied] = useState(false);
  const [isDictating, setIsDictating] = useState(false);
  const [quickCode, setQuickCode] = useState('');
  const recRef = useRef<SpeechRecInstance | null>(null);
  const baseTextRef = useRef('');

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(t);
  }, [copied]);

  useEffect(() => {
    return () => {
      if (recRef.current) {
        try {
          recRef.current.abort();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copySafe(syncedText);
    if (ok) setCopied(true);
  };

  const handleClear = () => {
    onChangeText('', true);
  };

  const toggleVoiceType = () => {
    if (isDictating && recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // Ignore
      }
      setIsDictating(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Ctor) return;

    try {
      const rec = new Ctor();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      rec.continuous = false;
      baseTextRef.current = syncedText ? `${syncedText.trimEnd()} ` : '';

      rec.onresult = (event) => {
        let spoken = '';
        for (let i = 0; i < event.results.length; i++) {
          spoken += event.results[i][0]?.transcript ?? '';
        }
        onChangeText(`${baseTextRef.current}${spoken.trim()}`);
      };

      rec.onerror = () => {
        setIsDictating(false);
        recRef.current = null;
      };
      rec.onend = () => {
        setIsDictating(false);
        recRef.current = null;
      };

      recRef.current = rec;
      rec.start();
      setIsDictating(true);
    } catch {
      setIsDictating(false);
    }
  };

  return (
    <section
      aria-label="Live Sync Typing Pad"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
            Live Sync Typing / Text Pad
          </h2>
          <p className="text-xs text-slate-500">
            {roomCode
              ? `Room ${roomCode} active · Mobile par likhein to PC par foran aayega (aur PC se Mobile par)`
              : 'Connect a 6-digit Room Code to sync text & links live across Mobile & PC'}
          </p>
        </div>

        {roomCode && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleVoiceType}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap ${
                isDictating
                  ? 'bg-red-600 text-white'
                  : 'border border-blue-200 bg-blue-50 text-blue-700'
              }`}
            >
              {isDictating ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                  <span>Stop Voice</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Voice Type</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!syncedText}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Copy Text</span>
                </>
              )}
            </button>

            {syncedText && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear synced text"
                className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {!roomCode ? (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={onQuickCreateSyncRoom}
            className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap sm:text-sm"
          >
            New Typing Room (Naya Code Banayein)
          </button>

          <div className="flex flex-1 items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={quickCode}
              onChange={(e) => setQuickCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6-digit code"
              aria-label="Enter 6-digit room code for text sync"
              className="h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-center font-mono text-base font-bold tracking-[0.2em] text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={quickCode.length !== 6}
              onClick={() => onQuickJoinSyncRoom(quickCode)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap sm:text-sm"
            >
              Join Sync
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <label htmlFor="live-sync-textarea" className="sr-only">
            Live Sync Typing Textarea
          </label>
          <textarea
            id="live-sync-textarea"
            rows={4}
            value={syncedText}
            onChange={(e) => onChangeText(e.target.value)}
            placeholder="Type, paste a link, or tap Voice Type here — it appears live on your connected device..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none sm:text-base"
          />
        </div>
      )}
    </section>
  );
}
