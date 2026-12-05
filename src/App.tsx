import { Monitor, Smartphone, Tv } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { HostView } from './components/HostView';
import { StatusIndicator } from './components/StatusIndicator';
import { ViewerView } from './components/ViewerView';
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
    if (mode !== 'home') {
      stopSharing();
    }
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  };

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
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ScreenBridge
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
              View on PC
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('android-tips')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Android Tips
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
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

        {mode === 'home' && (
          <div className="space-y-10">
            {/* Hero Title & Status Bar */}
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance sm:text-4xl">
                  Live Mobile-to-PC Screen Sharing
                </h1>
                <p className="mt-2 text-base text-slate-600 sm:text-lg">
                  Apne mobile ki screen baghair kisi app ke seedha PC par Full HD mein dekhein.
                </p>
              </div>
              <div className="shrink-0">
                <StatusIndicator status={status} />
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm font-medium text-red-800"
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

            {/* Two Primary Modes Grid */}
            <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">
              {/* Mode 1: Share Mobile Screen */}
              <article
                id="share-mode"
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Smartphone className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">
                        Share Mobile Screen
                      </h2>
                      <p className="text-sm font-medium text-blue-700">
                        Apni Screen Share Karein
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                    Generates a simple 6-digit Room Code so your PC can view your phone screen live.
                    Works directly in Chrome without installing any app.
                  </p>

                  {/* Quality selector tailored for old Android phones & Full HD */}
                  <div className="mt-6">
                    <span className="block text-xs font-semibold text-slate-500">
                      Video Quality · Speed Chunein
                    </span>
                    <div
                      role="group"
                      aria-label="Video Quality Preset"
                      className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1"
                    >
                      {QUALITY_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setQuality(opt.id)}
                          className={`min-h-[44px] rounded-lg px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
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

                <div className="mt-8">
                  <button
                    type="button"
                    onClick={() => void startSharing()}
                    className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-xl bg-blue-600 px-6 py-4 text-base font-bold text-white shadow-sm transition-colors hover:bg-blue-700 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  >
                    <Smartphone className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>Share Mobile Screen (Apni Screen Share Karein)</span>
                  </button>
                </div>
              </article>

              {/* Mode 2: View Screen on PC */}
              <article
                id="view-mode"
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                      <Monitor className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">
                        View Screen on PC
                      </h2>
                      <p className="text-sm font-medium text-slate-600">
                        PC Par Screen Dekhein
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
                    Enter the 6-digit Room Code shown on the phone to watch the live mobile screen in
                    Full HD with fullscreen and rotation controls.
                  </p>

                  <form id="pc-join-form" onSubmit={handleHomeJoinSubmit} className="mt-6">
                    <label
                      htmlFor="home-room-code"
                      className="block text-xs font-semibold text-slate-500"
                    >
                      Enter 6-Digit Room Code · 6 Hindson Ka Code Daalein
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
                      className="mt-2 h-14 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 text-center font-mono text-3xl font-bold tracking-[0.28em] text-slate-900 tabular-nums placeholder:text-slate-300 focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </form>
                </div>

                <div className="mt-8">
                  <button
                    type="submit"
                    form="pc-join-form"
                    disabled={homeCodeInput.length !== 6}
                    className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-xl bg-slate-900 px-6 py-4 text-base font-bold text-white shadow-sm transition-colors hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                  >
                    <Tv className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>View Screen on PC (PC Par Screen Dekhein)</span>
                  </button>
                </div>
              </article>
            </div>

            {/* 3-Step Bilingual Guide */}
            <section
              id="how-it-works"
              aria-labelledby="how-heading"
              className="border-t border-slate-200 pt-8"
            >
              <h2 id="how-heading" className="font-display text-xl font-bold text-slate-900">
                How It Works · Kaise Istemal Karein
              </h2>
              <div className="mt-5 grid gap-6 md:grid-cols-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    01. Tap Share on Mobile
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    Phone par &ldquo;Share Mobile Screen&rdquo; dabayein aur screen recording ki
                    ijazat (Start Now) dein. Aapko ek 6-digit code milega.
                  </p>
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    02. Enter Code on PC
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    PC browser par 6-digit code daalein ya mobile se copy kiya hua link seedha PC
                    par kholein.
                  </p>
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    03. Watch Live &amp; Stop Anytime
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    Screen seedha peer-to-peer chalegi. Jab band karna ho to laal &ldquo;Stop
                    Sharing&rdquo; button dabayein.
                  </p>
                </div>
              </div>
            </section>

            {/* Old Android Compatibility Tips */}
            <section
              id="android-tips"
              aria-labelledby="tips-heading"
              className="border-t border-slate-200 pt-8"
            >
              <h2 id="tips-heading" className="font-display text-lg font-bold text-slate-900">
                Smooth Streaming on Older Android Phones · Purane Android Ke Liye Tips
              </h2>
              <div className="mt-3 grid gap-4 text-sm text-slate-600 sm:grid-cols-2">
                <p>
                  <strong className="font-semibold text-slate-900">Use Google Chrome:</strong>{' '}
                  WhatsApp ya Facebook ke andar link na kholein; hamesha Chrome browser mein kholein
                  taake screen sharing option sahi kaam kare.
                </p>
                <p>
                  <strong className="font-semibold text-slate-900">Select 480p or 720p:</strong>{' '}
                  Agar purana phone garam ho ya video ruke, to upar &ldquo;Old Phone (480p)&rdquo;
                  ya &ldquo;Fast HD (720p)&rdquo; chunein.
                </p>
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:px-6">
          <span>ScreenBridge · Direct Peer-to-Peer WebRTC Screen Sharing</span>
          <span>Free · No Login Required · Koi App Install Karne Ki Zaroorat Nahi</span>
        </div>
      </footer>
    </div>
  );
}
