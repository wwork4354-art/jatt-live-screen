import { Check, Eye, EyeOff, KeyRound } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';

interface ApiKeyTabProps {
  hasApiKey: boolean;
  hasEnvKey: boolean;
  savedApiKey: string;
  onSaveApiKey: (key: string) => void;
}

export function ApiKeyTab({
  hasApiKey,
  hasEnvKey,
  savedApiKey,
  onSaveApiKey,
}: ApiKeyTabProps) {
  const [keyDraft, setKeyDraft] = useState(savedApiKey);
  const [revealKey, setRevealKey] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    setKeyDraft(savedApiKey);
  }, [savedApiKey]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveApiKey(keyDraft);
    if (keyDraft.trim()) {
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 2000);
    }
  };

  return (
    <section
      aria-label="Gemini API Key Settings"
      className="mx-auto w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
            Set Free Gemini API Key
          </h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Apni free Google AI Studio API key yahan save karein
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="tab-gemini-api-key"
              className="text-sm font-semibold text-slate-800"
            >
              Google AI Studio API Key
            </label>
            <span
              className={`text-xs font-semibold ${
                hasApiKey ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {hasApiKey
                ? hasEnvKey && !savedApiKey
                  ? 'Active (Vercel Env Key)'
                  : 'Active (Saved in Browser)'
                : 'Not Set Yet'}
            </span>
          </div>

          <div className="relative mt-2">
            <input
              id="tab-gemini-api-key"
              type={revealKey ? 'text' : 'password'}
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="AIzaSy..."
              autoComplete="off"
              className="h-12 w-full rounded-xl border border-slate-300 bg-slate-50 pl-4 pr-12 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setRevealKey((r) => !r)}
              aria-label={revealKey ? 'Hide API key' : 'Show API key'}
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70"
            >
              {revealKey ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Saved locally in your browser&apos;s localStorage. Use a free key from Google AI Studio
            (aistudio.google.com).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            {savedFlash ? (
              <>
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Saved! (Save Ho Gayi)</span>
              </>
            ) : (
              <span>Save Key (Save Karein)</span>
            )}
          </button>

          {savedApiKey && (
            <button
              type="button"
              onClick={() => {
                setKeyDraft('');
                onSaveApiKey('');
              }}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Clear Key (Hata Dein)
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
