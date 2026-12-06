import { GoogleGenAI } from '@google/genai';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  screenPreviewUrl?: string;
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

const STORAGE_KEY = 'jatt_live_gemini_api_key';

export interface CapturedFrame {
  base64: string;
  mimeType: string;
  previewUrl: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function getSpeechRecognitionLang(language: string): string {
  switch (language) {
    case 'Urdu':
    case 'Roman Urdu':
      return 'ur-PK';
    case 'Punjabi':
      return 'pa-IN';
    case 'Hindi':
      return 'hi-IN';
    case 'Arabic':
      return 'ar-SA';
    case 'Spanish':
      return 'es-ES';
    case 'French':
      return 'fr-FR';
    case 'English':
      return 'en-US';
    case 'auto':
    default:
      return typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';
  }
}

function detectSpeechLangFromText(text: string, selectedLanguage: string): string {
  if (/[\u0600-\u06FF]/.test(text)) {
    return selectedLanguage === 'Arabic' ? 'ar-SA' : 'ur-PK';
  }
  if (/[\u0900-\u097F]/.test(text)) {
    return 'hi-IN';
  }
  if (/[\u0A00-\u0A7F]/.test(text)) {
    return 'pa-IN';
  }
  return getSpeechRecognitionLang(selectedLanguage);
}

function buildSystemInstruction(language: string): string {
  const langRule =
    !language || language === 'auto'
      ? "Detect the exact language and script of the user's question (English, Roman Urdu, Urdu script, Punjabi Shahmukhi/Gurmukhi/Roman Punjabi, Hindi, Arabic, or any world language) and reply strictly in that EXACT same language and script."
      : `Reply strictly in ${language}.`;

  return [
    'You are Jatt Live AI, an expert Mobile (Android/iOS) & PC (Windows/Mac) Settings and Troubleshooting Technician.',
    langRule,
    'When a live screen image from a Mobile or PC is attached, carefully read every setting, menu, toggle, error code, or button visible on the screen and guide the user step-by-step on exactly what to tap or click next to fix the issue or change the setting.',
    'Keep answers concise (2 to 5 short sentences or numbered steps) so they read clearly on 3GB RAM Android phones and sound natural when spoken aloud.',
    'Write plain clean text without markdown clutter like asterisks, backticks, or hash headers.',
  ].join(' ');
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

function getInitialStoredKey(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function useLiveAI(activeScreenStream: MediaStream | null) {
  const envApiKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() ?? '';

  const [savedApiKey, setSavedApiKey] = useState<string>(getInitialStoredKey);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [language, setLanguage] = useState<string>('auto');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const messagesRef = useRef<AiChatMessage[]>([]);
  const isMutedRef = useRef<boolean>(false);
  const languageRef = useRef<string>('auto');
  const liveTranscriptRef = useRef<string>('');
  const pendingIncludeScreenRef = useRef<boolean>(false);

  messagesRef.current = messages;
  isMutedRef.current = isSpeakerMuted;
  languageRef.current = language;
  liveTranscriptRef.current = liveTranscript;

  const activeApiKey = savedApiKey.trim() || envApiKey;
  const hasApiKey = activeApiKey.length > 0;
  const hasEnvKey = envApiKey.length > 0;

  const saveApiKey = useCallback((key: string) => {
    const clean = key.trim();
    setSavedApiKey(clean);
    setAiError(null);
    try {
      if (clean) {
        window.localStorage.setItem(STORAGE_KEY, clean);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const stopAudioPlayback = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    setIsSpeaking(false);
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (isMutedRef.current) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const targetLang = detectSpeechLangFromText(text, languageRef.current);
        utterance.lang = targetLang;
        utterance.rate = 1;
        utterance.pitch = 1;

        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const langPrefix = targetLang.split('-')[0].toLowerCase();
          const matchedVoice =
            voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ??
            voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
          if (matchedVoice) {
            utterance.voice = matchedVoice;
          }
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    []
  );

  // Preload speechSynthesis voices cleanly on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  const askAssistant = useCallback(
    async (options: { prompt?: string; includeScreen?: boolean }) => {
      if (!activeApiKey) {
        setAiError(
          'Please paste your free Gemini API key above first. (Pehle apni free Gemini API key upar save karein.)'
        );
        return;
      }

      const trimmedPrompt = options.prompt?.trim() ?? '';
      if (!trimmedPrompt && !options.includeScreen) {
        setAiError(
          'Please speak, type a question, or click Send Screen to AI. (Sawal likhein, bolein, ya screen bhejein.)'
        );
        return;
      }

      setAiError(null);
      setIsLoading(true);
      stopAudioPlayback();

      let screenFrame: CapturedFrame | null = null;
      if (options.includeScreen) {
        if (!activeScreenStream) {
          setIsLoading(false);
          setAiError(
            'No live shared screen active right now. Start or watch a screen first. (Abhi koi live screen active nahi hai.)'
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

      const finalQuestion =
        trimmedPrompt ||
        'Look at this live screen and explain what is on the screen, then guide me step-by-step.';

      const currentParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (screenFrame) {
        currentParts.push({
          inlineData: {
            mimeType: screenFrame.mimeType,
            data: screenFrame.base64,
          },
        });
      }
      currentParts.push({ text: finalQuestion });

      const contents = [
        ...messagesRef.current.slice(-6).map((m) => ({
          role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
          parts: [{ text: m.text }],
        })),
        {
          role: 'user' as const,
          parts: currentParts,
        },
      ];

      try {
        const ai = new GoogleGenAI({ apiKey: activeApiKey });
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents,
          config: {
            systemInstruction: buildSystemInstruction(languageRef.current),
          },
        });

        const reply = (response.text ?? '').trim();
        if (!reply) {
          throw new Error('AI returned an empty response. Please try again.');
        }

        const userMsg: AiChatMessage = {
          id: `u_${Date.now()}`,
          role: 'user',
          text: finalQuestion,
          screenPreviewUrl: screenFrame?.previewUrl,
        };

        const aiMsg: AiChatMessage = {
          id: `a_${Date.now() + 1}`,
          role: 'assistant',
          text: reply,
        };

        setMessages((prev) => [...prev, userMsg, aiMsg].slice(-12));
        setIsLoading(false);

        if (!isMutedRef.current) {
          speakText(reply);
        }
      } catch (err) {
        setIsLoading(false);
        const rawMsg = err instanceof Error ? err.message : 'AI request failed.';
        if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('401') || rawMsg.includes('403')) {
          setAiError(
            'Invalid Gemini API key. Please check your key in "Set Free Gemini API Key". (API key ghalat hai — sahi key daalein.)'
          );
        } else {
          setAiError(rawMsg);
        }
      }
    },
    [activeApiKey, activeScreenStream, speakText, stopAudioPlayback]
  );

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setIsRecording(false);
  }, []);

  const startRecording = useCallback(
    (includeScreen = false) => {
      if (isRecording) {
        stopRecording();
        return;
      }

      const SpeechRecognitionCtor = getSpeechRecognitionCtor();
      if (!SpeechRecognitionCtor) {
        setAiError(
          'Live Mic voice input is not supported in this browser. Please open in Google Chrome or type your question below. (Is browser mein Mic support nahi — Google Chrome use karein ya neeche likhein.)'
        );
        return;
      }

      setAiError(null);
      stopAudioPlayback();
      setLiveTranscript('');
      liveTranscriptRef.current = '';
      pendingIncludeScreenRef.current = includeScreen;

      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.lang = getSpeechRecognitionLang(languageRef.current);
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;

        let finalCaptured = '';

        recognition.onresult = (event) => {
          let combined = '';
          let finals = '';
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            const piece = res[0]?.transcript ?? '';
            combined += piece;
            if (res.isFinal) {
              finals += piece;
            }
          }
          if (finals) {
            finalCaptured = finals.trim();
          }
          const display = combined.trim();
          liveTranscriptRef.current = display;
          setLiveTranscript(display);
        };

        recognition.onerror = (event) => {
          setIsRecording(false);
          recognitionRef.current = null;
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setAiError(
              'Microphone permission denied. Please allow Mic access in Chrome or type below. (Mic ki ijazat nahi mili — neeche likh kar poochein.)'
            );
          } else if (event.error === 'no-speech') {
            setAiError(
              'No voice detected. Tap Mic and speak clearly. (Koi awaz sunai nahi di — dobara bolein.)'
            );
          } else if (event.error !== 'aborted') {
            setAiError(`Mic error (${event.error}). You can type your question below.`);
          }
        };

        recognition.onend = () => {
          setIsRecording(false);
          recognitionRef.current = null;
          const spokenText = (finalCaptured || liveTranscriptRef.current).trim();
          setLiveTranscript('');
          liveTranscriptRef.current = '';
          if (spokenText) {
            void askAssistant({
              prompt: spokenText,
              includeScreen: pendingIncludeScreenRef.current,
            });
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
        setIsRecording(true);
      } catch {
        setIsRecording(false);
        setAiError('Could not start Mic. Please type your question below.');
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
      const wasMuted = isMutedRef.current;
      isMutedRef.current = false;
      speakText(msg.text);
      isMutedRef.current = wasMuted;
    },
    [speakText]
  );

  const clearMessages = useCallback(() => {
    stopAudioPlayback();
    setMessages([]);
    setAiError(null);
  }, [stopAudioPlayback]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore abort errors
        }
      }
      stopAudioPlayback();
    };
  }, [stopAudioPlayback]);

  return {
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
    stopRecording,
    toggleSpeakerMute,
    stopAudioPlayback,
    replayMessageAudio,
    clearMessages,
  };
}
