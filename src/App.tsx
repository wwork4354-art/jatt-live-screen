import { KeyRound, Laptop, MessageSquare, Monitor, Smartphone, Square, Tv } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { ApiKeyTab } from './components/ApiKeyTab';
import { AskAIPanel } from './components/AskAIPanel';
import { HostView } from './components/HostView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { StatusIndicator } from './components/StatusIndicator';
import { SyncTextPad } from './components/SyncTextPad';
import { ViewerView } from './components/ViewerView';
import { useLiveAI } from './hooks/useLiveAI';
import { type QualityPreset, useScreenShare } from './hooks/useScreenShare';

type AppTab = 'ai' | 'connect' | 'key';

const QUALITY_OPTIONS: Array<{ id: QualityPreset; label: string }> = [
  { id: 'auto', label: 'Fast HD (720p)' },
  { id: 'fhd', label: 'Full HD (1080p)' },
  { id: 'saver', label: 'Old Phone (480p)' },
];

export default function App() {
  const {
    mode,
    status,
    roomCode,
    viewerCount,
    localStream,
    remoteStream,
    errorMessage,
    quality,
    syncedText,
    setQuality,
    setErrorMessage,
    sendSyncedText,
    startAiScreen,
    startSharing,
    joinRoom,
    connectSyncRoom,
    stopSharing,
  } = useScreenShare();

  const activeScreenStream =
    mode === 'host' || mode === 'ai-screen'
      ? localStream
      : mode === 'viewer'
        ? remoteStream
        : null;

  const {
    messages,
    language,
    setLanguage,
    isLoading,
    isRecording,
    liveTranscript,
    isSpeaking,
    isSpeakerMuted,
    aiError,
    hasApiKey,
    hasEnvKey,
    savedApiKey,
    saveApiKey,
    askAssistant,
    startRecording,
    toggleSpeakerMute,
    stopAudioPlayback,
    replayMessageAudio,
    clearMessages,
  } = useLiveAI(activeScreenStream);

  const [activeTab, setActiveTab] = useState<AppTab>('ai');
  const [homeCodeInput, setHomeCodeInput] = useState('');

  // Auto-join when opened via a shared ?room=123456 link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room')?.replace(/\D/g, '').slice(0, 6);
    if (urlRoom && urlRoom.length === 6) {
      setHomeCodeInput(urlRoom);
      setActiveTab('connect');
      void joinRoom(urlRoom);
    }
  }, [joinRoom]);

  const handleHomeJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    setActiveTab('connect');
    void joinRoom(homeCodeInput);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] text-slate-900">
      {/* Slim Header + Clean 3-Tab Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-13 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 truncate">
            Jatt Live AI &amp; Screen Connect
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <StatusIndicator status={status} viewerCount={viewerCount} isHost={mode === 'host'} />
            {mode !== 'home' && (
              <button
                type="button"
                onClick={stopSharing}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
              >
                <Square className="h-3 w-3 fill-current shrink-0" aria-hidden="true" />
                <span>Stop</span>
              </button>
            )}
          </div>
        </div>

        {/* 3 Clean Fast Tabs */}
        <nav
          aria-label="Main Tabs"
          className="mx-auto grid max-w-5xl grid-cols-3 gap-1 border-t border-slate-100 px-2 py-1.5 sm:px-6"
        >
          <button
            type="button"
            onClick={() => setActiveTab('ai')}
            aria-current={activeTab === 'ai' ? 'page' : undefined}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold whitespace-nowrap sm:text-sm ${
              activeTab === 'ai'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">1. Ask AI &amp; Screen</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('connect')}
            aria-current={activeTab === 'connect' ? 'page' : undefined}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold whitespace-nowrap sm:text-sm ${
              activeTab === 'connect'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Laptop className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">2. Connect Devices</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('key')}
            aria-current={activeTab === 'key' ? 'page' : undefined}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold whitespace-nowrap sm:text-sm ${
              activeTab === 'key'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">3. API Key</span>
          </button>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-4 sm:px-6 sm:py-6">
        {/* TAB 1: Ask AI & Screen (Mobile-to-AI / PC-to-AI + Voice & Text) */}
        <div className={activeTab === 'ai' ? 'space-y-4' : 'hidden'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 sm:text-sm">
              {mode === 'ai-screen'
                ? 'Live Screen ready for AI · Screen AI ke liye tayyar hai'
                : roomCode
                  ? `Connected Room ${roomCode} · Live screen & typing sync active`
                  : 'Mobile & PC Settings Technician · Apni zuban mein poochein'}
            </p>
            <PWAInstallButton />
          </div>

          <AskAIPanel
            messages={messages}
            language={language}
            onLanguageChange={setLanguage}
            isLoading={isLoading}
            isRecording={isRecording}
            liveTranscript={liveTranscript}
            isSpeaking={isSpeaking}
            isSpeakerMuted={isSpeakerMuted}
            aiError={aiError}
            hasLiveScreen={Boolean(activeScreenStream)}
            hasApiKey={hasApiKey}
            onOpenApiKeyTab={() => setActiveTab('key')}
            onStartAiScreen={() => void startAiScreen()}
            onStopScreen={stopSharing}
            onAskText={(prompt, includeScreen) =>
              void askAssistant({ prompt, includeScreen })
            }
            onSendScreenOnly={(prompt) =>
              void askAssistant({ prompt, includeScreen: true })
            }
            onToggleMic={(includeScreen) => void startRecording(includeScreen)}
            onToggleSpeakerMute={toggleSpeakerMute}
            onStopSpeaking={stopAudioPlayback}
            onReplayAudio={replayMessageAudio}
            onClear={clearMessages}
          />
        </div>

        {/* TAB 2: Connect Devices (Screen + Live Typing) */}
        <div className={activeTab === 'connect' ? 'space-y-5' : 'hidden'}>
          {errorMessage && (
            <div
              role="alert"
              className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="min-h-[36px] shrink-0 rounded-lg px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                Dismiss
              </button>
            </div>
          )}

          {mode === 'host' && (
            <HostView
              roomCode={roomCode}
              status={status}
              viewerCount={viewerCount}
              localStream={localStream}
              onStopSharing={stopSharing}
            />
          )}

          {mode === 'viewer' && (
            <ViewerView
              roomCode={roomCode}
              status={status}
              remoteStream={remoteStream}
              errorMessage={errorMessage}
              onJoinRoom={(code) => void joinRoom(code)}
              onStopViewing={stopSharing}
            />
          )}

          {mode === 'sync' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div>
                <p className="text-xs font-medium text-slate-500">Live Sync Room Code</p>
                <p className="font-mono text-2xl font-bold tracking-[0.2em] text-slate-900 tabular-nums">
                  {roomCode}
                </p>
              </div>
              <button
                type="button"
                onClick={stopSharing}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-700"
              >
                <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                <span>Stop Sync (Band Karein)</span>
              </button>
            </div>
          )}

          {(mode === 'home' || mode === 'ai-screen') && (
            <div className="grid gap-4 lg:grid-cols-2 lg:items-stretch">
              {/* Share My Screen (Mobile -> PC / PC -> Mobile) */}
              <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
                <div>
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Smartphone className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        Share My Screen
                      </h2>
                      <p className="text-xs font-medium text-blue-700">
                        Apni Screen Share Karein (Mobile ↔ PC)
                      </p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <span className="block text-xs font-semibold text-slate-500">
                      Quality · Speed Chunein
                    </span>
                    <div
                      role="group"
                      aria-label="Video Quality Preset"
                      className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
                    >
                      {QUALITY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setQuality(opt.id)}
                          className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold whitespace-nowrap ${
                            quality === opt.id
                              ? 'bg-white text-slate-900'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => void startSharing()}
                    className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white hover:bg-blue-700 sm:text-base"
                  >
                    <Smartphone className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Share My Screen (Apni Screen Share Karein)</span>
                  </button>
                </div>
              </article>

              {/* Watch Live Screen (PC -> Mobile / Mobile -> PC) */}
              <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
                <div>
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                      <Monitor className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900">
                        Watch Live Screen
                      </h2>
                      <p className="text-xs font-medium text-slate-600">
                        Live Screen Dekhein (Mobile ya PC Par)
                      </p>
                    </div>
                  </div>

                  <form id="pc-join-form" onSubmit={handleHomeJoinSubmit} className="mt-4">
                    <label
                      htmlFor="home-room-code"
                      className="block text-xs font-semibold text-slate-500"
                    >
                      6-Digit Room Code · 6 Hindson Ka Code Daalein
                    </label>
                    <input
                      id="home-room-code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      value={homeCodeInput}
                      onChange={(e) =>
                        setHomeCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="123456"
                      className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 text-center font-mono text-2xl font-bold tracking-[0.26em] text-slate-900 tabular-nums placeholder:text-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </form>
                </div>

                <div className="mt-5">
                  <button
                    type="submit"
                    form="pc-join-form"
                    disabled={homeCodeInput.length !== 6}
                    className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 sm:text-base"
                  >
                    <Tv className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Watch Live Screen (Live Screen Dekhein)</span>
                  </button>
                </div>
              </article>
            </div>
          )}

          {/* Live Two-Way Remote Typing & Quick Clipboard Sync */}
          <SyncTextPad
            roomCode={roomCode}
            syncedText={syncedText}
            onChangeText={sendSyncedText}
            onQuickCreateSyncRoom={() => void connectSyncRoom()}
            onQuickJoinSyncRoom={(code) => void connectSyncRoom(code)}
          />
        </div>

        {/* TAB 3: API Key */}
        <div className={activeTab === 'key' ? 'block' : 'hidden'}>
          <ApiKeyTab
            hasApiKey={hasApiKey}
            hasEnvKey={hasEnvKey}
            savedApiKey={savedApiKey}
            onSaveApiKey={saveApiKey}
          />
        </div>
      </main>

      <OfflineBanner />
    </div>
  );
}
