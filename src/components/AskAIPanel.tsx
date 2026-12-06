import {
  Camera,
  Check,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Mic,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AI_LANGUAGES, type AiChatMessage } from '../hooks/useLiveAI';

interface AskAIPanelProps {
  messages: AiChatMessage[];
  language: string;
  onLanguageChange: (lang: string) => void;
  isLoading: boolean;
  isRecording: boolean;
  liveTranscript: string;
  isSpeaking: boolean;
  isSpeakerMuted: boolean;
  aiError: string | null;
  hasLiveScreen: boolean;
  hasApiKey: boolean;
  hasEnvKey: boolean;
  savedApiKey: string;
  onSaveApiKey: (key: string) => void;
  onAskText: (prompt: string, includeScreen: boolean) => void;
  onSendScreenOnly: (prompt?: string) => void;
  onToggleMic: (includeScreen: boolean) => void;
  onToggleSpeakerMute: () => void;
  onStopSpeaking: () => void;
  onReplayAudio: (msg: AiChatMessage) => void;
  onClear: () => void;
}

export function AskAIPanel({
  messages,
  language,
  onLanguageChange,
  isLoading,
  isRecording,
  liveTranscript,
  isSpeaking,
  isSpeakerMuted,
  aiError,
  hasLiveScreen,
  hasApiKey,
  hasEnvKey,
  savedApiKey,
  onSaveApiKey,
  onAskText,
  onSendScreenOnly,
  onToggleMic,
  onToggleSpeakerMute,
  onStopSpeaking,
  onReplayAudio,
  onClear,
}: AskAIPanelProps) {
  const [inputText, setInputText] = useState('');
  const [attachScreenWithPrompt, setAttachScreenWithPrompt] = useState(true);
  const [showKeyBox, setShowKeyBox] = useState(!hasApiKey);
  const [keyDraft, setKeyDraft] = useState(savedApiKey);
  const [revealKey, setRevealKey] = useState(false);
  const [keySavedFlash, setKeySavedFlash] = useState(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setKeyDraft(savedApiKey);
  }, [savedApiKey]);

  useEffect(() => {
    if (!hasApiKey) {
      setShowKeyBox(true);
    }
  }, [hasApiKey]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isLoading]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isLoading) return;
    setInputText('');
    onAskText(trimmed, hasLiveScreen && attachScreenWithPrompt);
  };

  const handleSendScreenClick = () => {
    if (!hasLiveScreen || isLoading) return;
    const trimmed = inputText.trim();
    if (trimmed) {
      setInputText('');
      onSendScreenOnly(trimmed);
    } else {
      onSendScreenOnly();
    }
  };

  const handleSaveKeySubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveApiKey(keyDraft);
    if (keyDraft.trim()) {
      setKeySavedFlash(true);
      setShowKeyBox(false);
      window.setTimeout(() => setKeySavedFlash(false), 2000);
    }
  };

  return (
    <section
      id="ask-ai"
      aria-label="Ask AI Assistant"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      {/* Header Row: Title + Language Selector + Speaker Toggle + Key Button */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
            Ask AI (Bol Kar Ya Likh Kar Poochein)
          </h2>
          <p className="text-xs text-slate-500 sm:text-sm">
            Har zuban mein poochein · Free browser mic &amp; voice reply
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <Globe
              className="pointer-events-none absolute left-3 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
            <label htmlFor="ai-language-select" className="sr-only">
              Select AI Language
            </label>
            <select
              id="ai-language-select"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none sm:text-sm"
            >
              {AI_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleSpeakerMute}
            aria-pressed={isSpeakerMuted}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
              isSpeakerMuted
                ? 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
            }`}
          >
            {isSpeakerMuted ? (
              <>
                <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Muted</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Voice On</span>
              </>
            )}
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
            >
              <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
              <span>Stop Voice</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowKeyBox((prev) => !prev)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              hasApiKey
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            {keySavedFlash ? (
              <Check className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{hasApiKey ? 'API Key' : 'Set Free Gemini API Key'}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear AI chat"
              title="Clear chat"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 shrink-0"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Free Gemini API Key Setup Box (Saved in Browser localStorage) */}
      {showKeyBox && (
        <form
          onSubmit={handleSaveKeySubmit}
          className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="gemini-api-key-input"
              className="text-xs font-bold text-slate-800 sm:text-sm"
            >
              Set Free Gemini API Key (Google AI Studio Key)
            </label>
            {hasEnvKey && !savedApiKey && (
              <span className="text-xs font-medium text-emerald-700">
                Using Vercel env key (VITE_GEMINI_API_KEY)
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Apni free Google AI Studio key yahan paste karein (browser localStorage mein save hogi).
          </p>
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <input
                id="gemini-api-key-input"
                type={revealKey ? 'text' : 'password'}
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="AIzaSy..."
                autoComplete="off"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-11 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setRevealKey((r) => !r)}
                aria-label={revealKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                {revealKey ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap sm:flex-none sm:text-sm"
              >
                Save Key (Save Karein)
              </button>
              {savedApiKey && (
                <button
                  type="button"
                  onClick={() => {
                    setKeyDraft('');
                    onSaveApiKey('');
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </form>
      )}

      {/* Live Screen Vision Action Bar */}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={handleSendScreenClick}
          disabled={!hasLiveScreen || isLoading || isRecording}
          className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0"
        >
          <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Send Screen to AI (Screen AI Ko Bhejein)</span>
        </button>

        {hasLiveScreen ? (
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 select-none sm:text-sm">
            <input
              type="checkbox"
              checked={attachScreenWithPrompt}
              onChange={(e) => setAttachScreenWithPrompt(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Auto-include live screen with voice/text</span>
          </label>
        ) : (
          <p className="text-xs text-slate-500">
            Start or watch a live screen to use &ldquo;Send Screen to AI&rdquo;
          </p>
        )}
      </div>

      {aiError && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800 sm:text-sm"
        >
          {aiError}
        </div>
      )}

      {/* Messages Area */}
      <div className="mt-4 max-h-[300px] space-y-3 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:max-h-[360px] sm:p-4">
        {messages.length === 0 && !isLoading ? (
          <div className="py-5 text-center text-sm text-slate-500">
            <p className="font-medium text-slate-700">
              Tap the Mic to speak or type below in Urdu, Punjabi, Hindi, English, or Arabic.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Mic dabayein ya neeche likhein — AI usi zuban mein jawab dega aur bol kar sunayega.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[82%] ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-900'
                }`}
              >
                {msg.screenPreviewUrl && (
                  <img
                    src={msg.screenPreviewUrl}
                    alt="Captured live screen"
                    className="mb-2 max-h-36 w-auto rounded-lg border border-white/20 object-contain"
                  />
                )}
                <p className="whitespace-pre-line">{msg.text}</p>
                {msg.role === 'assistant' && (
                  <div className="mt-2 flex items-center justify-end border-t border-slate-100 pt-1.5">
                    <button
                      type="button"
                      onClick={() => onReplayAudio(msg)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Listen (Sunein)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600 shrink-0" aria-hidden="true" />
              <span>AI is thinking... (Soch raha hai...)</span>
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Bottom Input Bar: Large Mic + Text Input + Send */}
      <form onSubmit={handleSubmit} className="mt-4 flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => onToggleMic(hasLiveScreen && attachScreenWithPrompt)}
          disabled={isLoading}
          aria-label={isRecording ? 'Stop listening and send' : 'Tap to speak'}
          className={`inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
            isRecording
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
          }`}
        >
          {isRecording ? (
            <>
              <Square className="h-4 w-4 fill-current shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm">Stop Mic</span>
            </>
          ) : (
            <>
              <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="hidden text-sm sm:inline">Mic (Bolein)</span>
            </>
          )}
        </button>

        <label htmlFor="ai-text-input" className="sr-only">
          Type your question for AI
        </label>
        <input
          id="ai-text-input"
          type="text"
          value={isRecording ? liveTranscript : inputText}
          onChange={(e) => setInputText(e.target.value)}
          disabled={isLoading || isRecording}
          placeholder={
            isRecording
              ? 'Listening... Speak now (Sun raha hoon...)'
              : 'Type in any language... / Kisi bhi zuban mein likhein...'
          }
          className="h-[50px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none sm:px-4 sm:text-base"
        />

        <button
          type="submit"
          disabled={!inputText.trim() || isLoading || isRecording}
          aria-label="Send question"
          className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 sm:px-5"
        >
          <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Ask (Poochein)</span>
        </button>
      </form>
    </section>
  );
}
