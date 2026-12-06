import { Monitor, Smartphone, Tv } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { AskAIPanel } from './components/AskAIPanel';
import { HostView } from './components/HostView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { StatusIndicator } from './components/StatusIndicator';
import { ViewerView } from './components/ViewerView';
import { useLiveAI } from './hooks/useLiveAI';
import { type QualityPreset, useScreenShare } from './hooks/useScreenShare';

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
    setQuality,
    setErrorMessage,
    startSharing,
    joinRoom,
    stopSharing,
  } = useScreenShare();

  const activeScreenStream =
    mode === 'host' ? localStream : mode === 'viewer' ? remoteStream : null;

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

  const [homeCodeInput, setHomeCodeInput] = useState('');

  // Auto-join when opened via a shared ?room=123456 link
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room')?.replace(/\D/g, '').slice(0, 6);
    if (urlRoom && urlRoom.length === 6) {
      setHomeCodeInput(urlRoom);
      void joinRoom(urlRoom);
    }
  }, [joinRoom]);

  const handleHomeJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    void joinRoom(homeCodeInput);
  };

  const scrollToSection = (id: string) => {
    if (mode !== 'home' && id !== 'ask-ai') {
      stopSharing();
    }
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  };

  const aiPanelNode = (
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
      hasEnvKey={hasEnvKey}
      savedApiKey={savedApiKey}
      onSaveApiKey={saveApiKey}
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
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] text-slate-900">
      {/* Top Bar Contract: Brand wordmark — Nav links — 1 Primary Action */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:h-16 sm:px-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              stopSharing();
            }}
            className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-xl"
          >
            Jatt Live AI &amp; Screen Connect
          </a>

          <nav
            aria-label="Primary Navigation"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection('share-mode')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Share Screen
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('view-mode')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Watch Screen
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('ask-ai')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Ask AI
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            {mode === 'home' ? (
              <button
                type="button"
                onClick={() => void startSharing()}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 sm:text-sm"
              >
                Share Screen
              </button>
            ) : (
              <button
                type="button"
                onClick={stopSharing}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 whitespace-nowrap shrink-0 sm:text-sm"
              >
                Stop Sharing
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 sm:py-8">
        {mode === 'host' && (
          <div className="space-y-6">
            <HostView
              roomCode={roomCode}
              status={status}
              viewerCount={viewerCount}
              localStream={localStream}
              onStopSharing={stopSharing}
            />
            <div className="mx-auto w-full max-w-3xl">{aiPanelNode}</div>
          </div>
        )}

        {mode === 'viewer' && (
          <div className="space-y-6">
            <ViewerView
              roomCode={roomCode}
              status={status}
              remoteStream={remoteStream}
              errorMessage={errorMessage}
              onJoinRoom={(code) => void joinRoom(code)}
              onStopViewing={stopSharing}
            />
            {aiPanelNode}
          </div>
        )}

        {mode === 'home' && (
          <div className="space-y-7">
            {/* Compact Hero Header & Live Status */}
            <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-5 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 text-balance sm:text-3xl">
                  4-Way Live Screen Share &amp; AI Assistant
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 sm:text-base">
                  Mobile-to-PC · PC-to-Mobile · Mobile-to-Mobile · PC-to-PC · Apni zuban mein AI se poochein
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <PWAInstallButton />
                <StatusIndicator status={status} />
              </div>
            </div>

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

            {/* Two Universal Modes: Share My Screen & Watch Live Screen */}
            <div className="grid gap-5 lg:grid-cols-2 lg:items-stretch">
              {/* Mode 1: Share My Screen */}
              <article
                id="share-mode"
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Smartphone className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
                        Share My Screen
                      </h2>
                      <p className="text-xs font-medium text-blue-700 sm:text-sm">
                        Apni Screen Share Karein (Mobile ya PC)
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-slate-600">
                    Get a 6-digit Room Code to share this screen live with any phone or computer.
                  </p>

                  <div className="mt-4">
                    <span className="block text-xs font-semibold text-slate-500">
                      Quality · Speed Chunein
                    </span>
                    <div
                      role="group"
                      aria-label="Video Quality Preset"
                      className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1"
                    >
                      {QUALITY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setQuality(opt.id)}
                          className={`min-h-[42px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            quality === opt.id
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => void startSharing()}
                    className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:text-base"
                  >
                    <Smartphone className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Share My Screen (Apni Screen Share Karein)</span>
                  </button>
                </div>
              </article>

              {/* Mode 2: Watch Live Screen */}
              <article
                id="view-mode"
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                      <Monitor className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
                        Watch Live Screen
                      </h2>
                      <p className="text-xs font-medium text-slate-600 sm:text-sm">
                        Live Screen Dekhein (Mobile ya PC Par)
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-slate-600">
                    Enter the 6-digit Room Code to view any Mobile or PC screen live in Full HD.
                  </p>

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
                      className="mt-1.5 h-13 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 text-center font-mono text-2xl font-bold tracking-[0.26em] text-slate-900 tabular-nums placeholder:text-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none sm:text-3xl"
                    />
                  </form>
                </div>

                <div className="mt-6">
                  <button
                    type="submit"
                    form="pc-join-form"
                    disabled={homeCodeInput.length !== 6}
                    className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:text-base"
                  >
                    <Tv className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Watch Live Screen (Live Screen Dekhein)</span>
                  </button>
                </div>
              </article>
            </div>

            {/* Built-in Live AI Assistant Panel */}
            {aiPanelNode}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:px-6">
          <span>Jatt Live AI &amp; Screen Connect</span>
          <span>4-Way WebRTC Screen Share · Multilingual Voice &amp; Vision AI</span>
        </div>
      </footer>
      <OfflineBanner />
    </div>
  );
}
