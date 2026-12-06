import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import express from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getAiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }

  return {
    ai: new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    }),
    ttsAi: new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    }),
  };
}

const clients = getAiClients();

function sanitizeMime(mime: unknown, fallback: string, allowedPrefixes: string[]): string {
  if (typeof mime !== 'string') return fallback;
  const clean = mime.split(';')[0].trim().toLowerCase();
  if (allowedPrefixes.some((prefix) => clean.startsWith(prefix))) {
    return clean;
  }
  return fallback;
}

function buildSystemInstruction(language: string): string {
  const langRule =
    !language || language === 'auto'
      ? "Detect the exact language and script of the user's question (English, Roman Urdu, Urdu script, Punjabi Shahmukhi/Gurmukhi/Roman Punjabi, Hindi, Arabic, or any world language) and reply strictly in that EXACT same language and script."
      : `Reply strictly in ${language}.`;

  return [
    'You are Jatt Live AI, a fast, helpful assistant built into Jatt Live AI & Screen Connect.',
    langRule,
    'If a live screen image is provided, inspect what is visible on the screen and give clear, numbered step-by-step guidance.',
    'Keep answers concise (2 to 5 short sentences or crisp steps) so they are effortless to read on mobile phones and sound natural when read aloud.',
    'Write plain clean text without markdown symbols like asterisks, backticks, or hash headers.',
  ].join(' ');
}

function extractApiError(err: unknown): { status: number; message: string } {
  if (err && typeof err === 'object') {
    const anyErr = err as { status?: number; message?: string };
    const status = typeof anyErr.status === 'number' && anyErr.status >= 400 ? anyErr.status : 500;
    const message = typeof anyErr.message === 'string' ? anyErr.message : 'AI request failed.';
    return { status, message };
  }
  return { status: 500, message: 'AI request failed.' };
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiReady: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/ai', async (req, res) => {
    const activeClients = clients ?? getAiClients();
    if (!activeClients) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      prompt?: unknown;
      audioBase64?: unknown;
      audioMimeType?: unknown;
      screenBase64?: unknown;
      screenMimeType?: unknown;
      language?: unknown;
      history?: unknown;
    };

    const language = typeof body.language === 'string' ? body.language.trim() : 'auto';
    let userPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';

    try {
      // Step 1: Transcribe voice recording if audioBase64 was sent
      if (typeof body.audioBase64 === 'string' && body.audioBase64.length > 0 && !userPrompt) {
        const audioMime = sanitizeMime(body.audioMimeType, 'audio/webm', ['audio/']);
        const transcribePrompt =
          language && language !== 'auto'
            ? `Transcribe this spoken audio accurately in ${language}. Return only the spoken words as plain text.`
            : 'Transcribe this spoken audio accurately in the exact language spoken (such as English, Urdu, Punjabi, Hindi, Arabic, or any other language). Return only the spoken words as plain text.';

        const transcribeResp = await activeClients.ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: audioMime,
                  data: body.audioBase64,
                },
              },
              { text: transcribePrompt },
            ],
          },
        });

        userPrompt = (transcribeResp.text ?? '').trim();
        if (!userPrompt) {
          res.status(400).json({
            error:
              'Could not hear clear speech. Please speak closer to the mic and try again. (Awaz saaf nahi aayi — dobara bolein.)',
          });
          return;
        }
      }

      const hasScreen = typeof body.screenBase64 === 'string' && body.screenBase64.length > 0;
      if (!userPrompt && !hasScreen) {
        res.status(400).json({
          error: 'Please speak, type a question, or send your screen. (Sawal likhein, bolein, ya screen bhejein.)',
        });
        return;
      }

      const finalQuestion =
        userPrompt ||
        'Look at this live screen image and explain what is on the screen, then guide me step-by-step.';

      const currentParts: Array<Record<string, unknown>> = [];
      if (hasScreen) {
        const screenMime = sanitizeMime(body.screenMimeType, 'image/jpeg', ['image/']);
        currentParts.push({
          inlineData: {
            mimeType: screenMime,
            data: body.screenBase64 as string,
          },
        });
      }
      currentParts.push({ text: finalQuestion });

      // Include recent conversation turns (capped at 6) for smooth follow-up context
      const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
      if (Array.isArray(body.history)) {
        const recent = body.history.slice(-6);
        for (const turn of recent) {
          if (
            turn &&
            typeof turn === 'object' &&
            (turn.role === 'user' || turn.role === 'model') &&
            typeof turn.text === 'string' &&
            turn.text.trim()
          ) {
            contents.push({
              role: turn.role,
              parts: [{ text: turn.text.trim() }],
            });
          }
        }
      }
      contents.push({ role: 'user', parts: currentParts });

      const aiResp = await activeClients.ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: buildSystemInstruction(language),
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const reply = (aiResp.text ?? '').trim();
      if (!reply) {
        res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
        return;
      }

      res.json({
        transcript: userPrompt || finalQuestion,
        reply,
      });
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/tts', async (req, res) => {
    const activeClients = clients ?? getAiClients();
    if (!activeClients) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as { text?: unknown; language?: unknown };
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const speakText = rawText.slice(0, 900);

    try {
      const ttsResp = await activeClients.ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: speakText,
                speechMetadata: {
                  style: 'Warm, clear, natural conversational voice',
                },
              } as Record<string, unknown>,
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: 'Kore',
              },
            },
          },
        },
      });

      const base64Audio = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Voice generation did not return audio.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jatt Live AI & Screen Connect listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
