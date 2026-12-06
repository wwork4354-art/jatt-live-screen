import { useCallback, useEffect, useRef, useState } from 'react';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  screenPreviewUrl?: string;
  audioDataUrl?: string;
}

export const AI_LANGUAGES = [
  { id: 'auto', label: 'Auto-Detect (All Languages)' },
  { id: 'Roman Urdu', label: 'Roman Urdu' },
  { id: 'Urdu', label: 'Urdu (اردو)' },
  { id: 'Punjabi', label: 'Punjabi (ਪੰਜਾਬੀ / شاہ مکھی)' },
  { id: 'Hindi', label: 'Hindi (हिन्दी)' },
  { id: 'English', label: 'English' },
  { id: 'Arabic', label: 'Arabic (العربية)' },
  { id: 'Spanish', label: 'Spanish (Español)' },
  { id: 'French', label: 'French (Français)' },
] as const;

export interface CapturedFrame {
  base64: string;
  mimeType: string;
  previewUrl: string;
}

export async function captureStreamFrame(stream: MediaStream): Promise<CapturedFrame> {
  const track = stream.getVideoTracks()[0];
  if (!track || track.readyState === 'ended') {
    throw new Error('No active video screen found. (Koi live screen active nahi hai.)');
  }

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        reject(new Error('Screen capture timed out. (Screen capture nahi ho saki.)'));
      }, 2500);

      const onReady = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          window.clearTimeout(timeout);
          resolve();
        }
      };

      video.onloadeddata = onReady;
      video.onresize = onReady;
      video.play().then(onReady).catch(() => {});
    });

    const maxEdge = 1280;
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable.');
    }
    ctx.drawImage(video, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    const base64 = dataUrl.split(',')[1] ?? '';
    return {
      base64,
      mimeType: 'image/jpeg',
      previewUrl: dataUrl,
    };
  } finally {
    video.pause();
    video.srcObject = null;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.split(',')[1] ?? '';
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedAudioMime(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    for (const type of candidates) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
  }
  return '';
}

export function useLiveAI(activeScreenStream: MediaStream | null) {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [language, setLanguage] = useState<string>('auto');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const messagesRef = useRef<AiChatMessage[]>([]);
  const isMutedRef = useRef<boolean>(false);
  const languageRef = useRef<string>('auto');
  const pendingScreenFlagRef = useRef<boolean>(false);

  messagesRef.current = messages;
  isMutedRef.current = isSpeakerMuted;
  languageRef.current = language;

  const stopAudioPlayback = useCallback(() => {
    if (audioPlayerRef.current) {
      try {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.currentTime = 0;
      } catch {
        // Ignore audio stop error
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speechSynthesis cancel error
      }
    }
    setIsSpeaking(false);
  }, []);

  const speakWithBrowserFallback = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }
  }, []);

  const playAudioUrl = useCallback(
    async (dataUrl: string, fallbackText?: string) => {
      stopAudioPlayback();
      const audio = audioPlayerRef.current ?? new Audio();
      audioPlayerRef.current = audio;
      audio.src = dataUrl;
      audio.onended = () => setIsSpeaking(false);
      audio.onerror = () => {
        setIsSpeaking(false);
        if (fallbackText) speakWithBrowserFallback(fallbackText);
      };

      try {
        setIsSpeaking(true);
        await audio.play();
      } catch {
        setIsSpeaking(false);
        if (fallbackText) {
          speakWithBrowserFallback(fallbackText);
        }
      }
    },
    [speakWithBrowserFallback, stopAudioPlayback]
  );

  const fetchAndSpeakReply = useCallback(
    async (messageId: string, text: string, lang: string) => {
      if (isMutedRef.current) return;
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, language: lang }),
        });
        if (!res.ok) {
          speakWithBrowserFallback(text);
          return;
        }
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (!data.audioBase64) {
          speakWithBrowserFallback(text);
          return;
        }
        const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, audioDataUrl: dataUrl } : m))
        );
        if (!isMutedRef.current) {
          await playAudioUrl(dataUrl, text);
        }
      } catch {
        if (!isMutedRef.current) {
          speakWithBrowserFallback(text);
        }
      }
    },
    [playAudioUrl, speakWithBrowserFallback]
  );

  const askAssistant = useCallback(
    async (options: {
      prompt?: string;
      audioBase64?: string;
      audioMimeType?: string;
      includeScreen?: boolean;
    }) => {
      setAiError(null);
      setIsLoading(true);
      stopAudioPlayback();

      let screenFrame: CapturedFrame | null = null;
      if (options.includeScreen) {
        if (!activeScreenStream) {
          setIsLoading(false);
          setAiError(
            'No live shared screen active right now. Start or join a screen first. (Abhi koi live screen active nahi hai.)'
          );
          return;
        }
        try {
          screenFrame = await captureStreamFrame(activeScreenStream);
        } catch (err) {
          setIsLoading(false);
          setAiError(
            err instanceof Error ? err.message : 'Failed to capture screen frame.'
          );
          return;
        }
      }

      const historyPayload = messagesRef.current.slice(-6).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        text: m.text,
      }));

      try {
        const res = await fetch('/api/ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: options.prompt?.trim() ?? '',
            audioBase64: options.audioBase64,
            audioMimeType: options.audioMimeType,
            screenBase64: screenFrame?.base64,
            screenMimeType: screenFrame?.mimeType,
            language: languageRef.current,
            history: historyPayload,
          }),
        });

        const data = (await res.json()) as {
          transcript?: string;
          reply?: string;
          error?: string;
        };

        if (!res.ok || !data.reply) {
          throw new Error(data.error || 'AI could not respond. Please try again.');
        }

        const userMsg: AiChatMessage = {
          id: `u_${Date.now()}`,
          role: 'user',
          text: data.transcript || options.prompt || 'Look at my screen',
          screenPreviewUrl: screenFrame?.previewUrl,
        };

        const aiMsgId = `a_${Date.now() + 1}`;
        const aiMsg: AiChatMessage = {
          id: aiMsgId,
          role: 'assistant',
          text: data.reply,
        };

        // Cap history to 12 items to keep memory light on 3GB RAM Android devices
        setMessages((prev) => [...prev, userMsg, aiMsg].slice(-12));
        setIsLoading(false);

        if (!isMutedRef.current) {
          void fetchAndSpeakReply(aiMsgId, data.reply, languageRef.current);
        }
      } catch (err) {
        setIsLoading(false);
        setAiError(
          err instanceof Error
            ? err.message
            : 'Could not reach AI assistant. (AI se rabta nahi ho saka.)'
        );
      }
    },
    [activeScreenStream, fetchAndSpeakReply, stopAudioPlayback]
  );

  const stopRecording = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(
    async (includeScreen = false) => {
      if (isRecording) {
        stopRecording();
        return;
      }

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setAiError(
          'Microphone is not supported in this browser. Please type your question. (Is browser mein mic support nahi — type karein.)'
        );
        return;
      }

      setAiError(null);
      stopAudioPlayback();
      pendingScreenFlagRef.current = includeScreen;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;

        const mimeType = pickSupportedAudioMime();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        audioChunksRef.current = [];
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        recorder.onstop = async () => {
          if (recordTimerRef.current !== null) {
            window.clearInterval(recordTimerRef.current);
            recordTimerRef.current = null;
          }
          if (micStreamRef.current) {
            for (const track of micStreamRef.current.getTracks()) {
              track.stop();
            }
            micStreamRef.current = null;
          }

          const chunks = audioChunksRef.current;
          audioChunksRef.current = [];
          setIsRecording(false);
          setRecordingSeconds(0);

          if (chunks.length === 0) return;

          const finalMime = recorder.mimeType || mimeType || 'audio/webm';
          const blob = new Blob(chunks, { type: finalMime });
          if (blob.size < 400) return;

          try {
            const audioBase64 = await blobToBase64(blob);
            await askAssistant({
              audioBase64,
              audioMimeType: finalMime,
              includeScreen: pendingScreenFlagRef.current,
            });
          } catch (err) {
            setAiError(
              err instanceof Error ? err.message : 'Failed to process voice message.'
            );
          }
        };

        recorder.start(250);
        setIsRecording(true);
        setRecordingSeconds(0);
        recordTimerRef.current = window.setInterval(() => {
          setRecordingSeconds((sec) => {
            if (sec + 1 >= 25) {
              stopRecording();
              return 25;
            }
            return sec + 1;
          });
        }, 1000);
      } catch (err) {
        const domName = err instanceof DOMException ? err.name : '';
        if (domName === 'NotAllowedError' || domName === 'PermissionDeniedError') {
          setAiError(
            'Microphone permission denied. Allow mic in browser settings or type below. (Mic ki ijazat nahi mili — neeche likh kar poochein.)'
          );
        } else {
          setAiError(
            'Could not access microphone. (Mic chalu nahi ho saka.)'
          );
        }
        setIsRecording(false);
      }
    },
    [askAssistant, isRecording, stopAudioPlayback, stopRecording]
  );

  const toggleSpeakerMute = useCallback(() => {
    setIsSpeakerMuted((prev) => {
      const next = !prev;
      if (next) {
        stopAudioPlayback();
      }
      return next;
    });
  }, [stopAudioPlayback]);

  const replayMessageAudio = useCallback(
    (msg: AiChatMessage) => {
      if (msg.audioDataUrl) {
        void playAudioUrl(msg.audioDataUrl, msg.text);
      } else {
        void fetchAndSpeakReply(msg.id, msg.text, languageRef.current);
      }
    },
    [fetchAndSpeakReply, playAudioUrl]
  );

  const clearMessages = useCallback(() => {
    stopAudioPlayback();
    setMessages([]);
    setAiError(null);
  }, [stopAudioPlayback]);

  useEffect(() => {
    return () => {
      stopRecording();
      stopAudioPlayback();
      if (micStreamRef.current) {
        for (const track of micStreamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, [stopAudioPlayback, stopRecording]);

  return {
    messages,
    language,
    setLanguage,
    isLoading,
    isRecording,
    recordingSeconds,
    isSpeaking,
    isSpeakerMuted,
    aiError,
    setAiError,
    askAssistant,
    startRecording,
    stopRecording,
    toggleSpeakerMute,
    stopAudioPlayback,
    replayMessageAudio,
    clearMessages,
  };
}
