import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  RotateCw,
  Square,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { ConnectionStatus } from '../hooks/useScreenShare';
import { StatusIndicator } from './StatusIndicator';

interface ViewerViewProps {
  roomCode: string;
  status: ConnectionStatus;
  remoteStream: MediaStream | null;
  errorMessage: string | null;
  onJoinRoom: (code: string) => void;
  onStopViewing: () => void;
}

export function ViewerView({
  roomCode,
  status,
  remoteStream,
  errorMessage,
  onJoinRoom,
  onStopViewing,
}: ViewerViewProps) {
  const [inputCode, setInputCode] = useState(roomCode);
  const [isMuted, setIsMuted] = useState(true);
  const [isCover, setIsCover] = useState(false);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resolution, setResolution] = useState<string>('');
  const [needsManualPlay, setNeedsManualPlay] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (roomCode && roomCode !== inputCode) {
      setInputCode(roomCode);
    }
  }, [roomCode]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (remoteStream) {
      video.srcObject = remoteStream;
      video.muted = isMuted;
      video
        .play()
        .then(() => setNeedsManualPlay(false))
        .catch(() => setNeedsManualPlay(true));
    } else {
      video.srcObject = null;
      setResolution('');
    }
  }, [remoteStream]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleVideoResize = () => {
    const video = videoRef.current;
    if (video && video.videoWidth > 0 && video.videoHeight > 0) {
      setResolution(`${video.videoWidth} × ${video.videoHeight}`);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onJoinRoom(inputCode);
  };

  const handleToggleFullscreen = async () => {
    const stage = stageRef.current;
    if (!stage) return;

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (stage.requestFullscreen) {
        await stage.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const handleRotate = () => {
    setRotation((prev) => ((prev + 90) % 360) as 0 | 90 | 180 | 270);
  };

  const handleManualPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    video
      .play()
      .then(() => setNeedsManualPlay(false))
      .catch(() => {});
  };

  const isStreaming = Boolean(remoteStream);
  const cleanCode = inputCode.replace(/\D/g, '').slice(0, 6);

  return (
    <section
      aria-label="PC Screen Viewer"
      className="mx-auto w-full max-w-6xl space-y-5"
    >
      {/* Top status & quick join bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onStopViewing}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back (Wapas)</span>
            </button>

            <div>
              <h1 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
                Watch Live Screen (Live Screen Dekhein)
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <StatusIndicator status={status} />
                {resolution && (
                  <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
                    · {resolution}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Code input form for connecting or switching room */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label htmlFor="viewer-room-code" className="sr-only">
              6-Digit Room Code
            </label>
            <input
              id="viewer-room-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={cleanCode}
              onChange={(e) => setInputCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              aria-label="Enter 6-digit Room Code"
              className="h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-4 text-center font-mono text-xl font-bold tracking-[0.25em] text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none sm:w-44"
            />
            <button
              type="submit"
              disabled={cleanCode.length !== 6 || status === 'connecting'}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0"
            >
              <Tv className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isStreaming ? 'Reconnect (Dobara Jodein)' : 'Connect (Jodein)'}</span>
            </button>
          </form>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            {errorMessage}
          </div>
        )}
      </div>

      {/* Live Full HD Video Stage */}
      <div
        ref={stageRef}
        className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-800 bg-[#090D16] shadow-sm sm:min-h-[440px] lg:min-h-[520px]"
      >
        {/* Video Viewport */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden p-2 sm:p-4">
          {isStreaming ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted={isMuted}
              onLoadedMetadata={handleVideoResize}
              onResize={handleVideoResize}
              style={{
                transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
              }}
              className={`max-h-[70vh] w-full transition-transform duration-200 ${
                isFullscreen ? 'max-h-[90vh]' : ''
              } ${isCover ? 'object-cover' : 'object-contain'}`}
            />
          ) : (
            <div className="mx-auto max-w-md px-4 py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800/80 text-slate-300">
                <Tv className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-lg font-semibold text-white sm:text-xl">
                {status === 'connecting'
                  ? 'Connecting to live screen...'
                  : 'Enter 6-digit Room Code above'}
              </h2>
              <p className="mt-1.5 text-xs text-slate-400 sm:text-sm">
                {status === 'connecting'
                  ? 'Doosre device se rabta ho raha hai, chand second intezar karein.'
                  : 'Mobile ya PC par "Share My Screen" dabane ke baad milne wala 6-digit code upar daalein.'}
              </p>
            </div>
          )}

          {needsManualPlay && isStreaming && (
            <button
              type="button"
              onClick={handleManualPlay}
              className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 text-white"
            >
              <span className="rounded-xl bg-blue-600 px-6 py-3.5 text-base font-semibold shadow-lg">
                Tap to Start Video (Video Chalane Ke Liye Dabayein)
              </span>
            </button>
          )}
        </div>

        {/* Bottom Viewer Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900/95 px-4 py-3 text-slate-200">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {isMuted ? (
                <>
                  <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Unmute (Awaz Kholein)</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Mute (Awaz Band)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleRotate}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Rotate ({rotation}°)</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCover((c) => !c)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <span>{isCover ? 'Fit Screen' : 'Fill Screen'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Exit Fullscreen</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Fullscreen (Badi Screen)</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onStopViewing}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
            <span>Stop Sharing (Screen Band Karein)</span>
          </button>
        </div>
      </div>
    </section>
  );
}
