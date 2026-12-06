import {
  Camera,
  Globe,
  KeyRound,
  Loader2,
  Mic,
  MonitorSmartphone,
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
  onOpenApiKeyTab: () => void;
  onStartAiScreen: () => void;
  onStopScreen: () => void;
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
  onOpenApiKeyTab,
  onStartAiScreen,
  onStopScreen,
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
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' });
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

  return (
    <section
      aria-label="Ask AI and Live Screen Assistant"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
    >
      {/* Header Row: Title + Language Selector + Speaker Toggle */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
            Ask AI (Bol Kar Ya Likh Kar Poochein)
          </h1>
          <p className="text-xs text-slate-500">
            Mobile &amp; PC Settings Technician · Urdu, Punjabi, Hindi &amp; English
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
              className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none sm:text-sm"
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
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap shrink-0 sm:text-sm ${
              isSpeakerMuted
                ? 'border-slate-200 bg-slate-100 text-slate-600'
                : 'border-blue-200 bg-blue-50 text-blue-700'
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
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white whitespace-nowrap shrink-0"
            >
              <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
              <span>Stop</span>
            </button>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear AI chat"
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 shrink-0"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* API Key Alert Bar if missing */}
      {!hasApiKey && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5">
          <span className="text-xs font-medium text-amber-900">
            Free Gemini API Key required to start AI. (AI chalane ke liye free key lagayein.)
          </span>
          <button
            type="button"
            onClick={onOpenApiKeyTab}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-900 px-3 text-xs font-semibold text-white whitespace-nowrap"
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Set API Key</span>
          </button>
        </div>
      )}

      {/* Live Screen Vision Controls (Mobile-to-AI / PC-to-AI) */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {!hasLiveScreen ? (
            <button
              type="button"
              onClick={onStartAiScreen}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap sm:text-sm"
            >
              <MonitorSmartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Share Screen to AI (Screen AI Ko Dikhayein)</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleSendScreenClick}
                disabled={isLoading || isRecording}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-300 whitespace-nowrap sm:text-sm"
              >
                <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Send Screen to AI (Screen AI Ko Bhejein)</span>
              </button>
              <button
                type="button"
                onClick={onStopScreen}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                <span>Stop Screen</span>
              </button>
            </>
          )}
        </div>

        {hasLiveScreen && (
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 select-none">
            <input
              type="checkbox"
              checked={attachScreenWithPrompt}
              onChange={(e) => setAttachScreenWithPrompt(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            <span>Auto-include live screen</span>
          </label>
        )}
      </div>

      {aiError && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
        >
          {aiError}
        </div>
      )}

      {/* Messages Area */}
      <div className="mt-3.5 max-h-[300px] space-y-2.5 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-3 sm:max-h-[380px]">
        {messages.length === 0 && !isLoading ? (
          <div className="py-5 text-center text-xs text-slate-500 sm:text-sm">
            <p className="font-semibold text-slate-700">
              Share your screen or ask about any Mobile / PC setting by voice or text.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Mic dabayein ya neeche likhein — AI screen dekh kar step-by-step guide karega.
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
                    alt="Captured screen"
                    className="mb-2 max-h-32 w-auto rounded-lg border border-white/20 object-contain"
                  />
                )}
                <p className="whitespace-pre-line">{msg.text}</p>
                {msg.role === 'assistant' && (
                  <div className="mt-1.5 flex items-center justify-end border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      onClick={() => onReplayAudio(msg)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Listen</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 sm:text-sm">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600 shrink-0" aria-hidden="true" />
              <span>AI is checking... (Soch raha hai...)</span>
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* Bottom Input Bar: Mic + Text + Ask */}
      <form onSubmit={handleSubmit} className="mt-3.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onToggleMic(hasLiveScreen && attachScreenWithPrompt)}
          disabled={isLoading}
          aria-label={isRecording ? 'Stop listening and send' : 'Tap to speak'}
          className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-3.5 font-semibold disabled:opacity-50 whitespace-nowrap shrink-0 ${
            isRecording
              ? 'bg-red-600 text-white'
              : 'border border-blue-200 bg-blue-50 text-blue-700'
          }`}
        >
          {isRecording ? (
            <>
              <Square className="h-4 w-4 fill-current shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm">Stop</span>
            </>
          ) : (
            <>
              <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="hidden text-sm sm:inline">Mic (Bolein)</span>
            </>
          )}
        </button>

        <label htmlFor="ai-text-input" className="sr-only">
          Ask AI a question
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
              : 'Ask about settings or anything...'
          }
          className="h-[48px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
        />

        <button
          type="submit"
          disabled={!inputText.trim() || isLoading || isRecording}
          aria-label="Send question"
          className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0"
        >
          <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </section>
  );
}
