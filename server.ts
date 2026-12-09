import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '12mb' }));

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// speechMetadata and speechConfig require v1beta
let ttsAiClient: GoogleGenAI | null = null;
function getTtsAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!ttsAiClient) {
    ttsAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return ttsAiClient;
}

const ttsAudioCache = new Map<string, string>();
const MAX_TTS_CACHE_ITEMS = 40;

function isTransientGeminiError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|high demand|overloaded|fetch failed|ECONNRESET|ETIMEDOUT/i.test(
    text
  );
}

function getGeminiHttpStatus(err: unknown): number {
  const text = err instanceof Error ? err.message : String(err);
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(text)) return 429;
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(text)) return 503;
  return 500;
}

function extractFriendlyGeminiError(err: unknown, fallbackMsg: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
    return 'Server AI sedang padat sementara. Silakan coba beberapa detik lagi.';
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return 'Batas permintaan AI sementara tercapai. Tunggu sebentar lalu coba lagi.';
  }
  if (/403|400|API_KEY_INVALID|PERMISSION_DENIED/i.test(raw)) {
    return 'Kunci API Gemini tidak valid atau belum aktif di Settings > Secrets.';
  }
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) return parsed.error.message;
  } catch {
    // Ignore non-JSON error strings
  }
  return raw || fallbackMsg;
}

async function withGeminiRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientGeminiError(err) || attempt === maxAttempts - 1) {
        throw err;
      }
      const delay = 350 * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastErr;
}

app.post('/api/voice-transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType } = req.body ?? {};
    if (
      typeof audioBase64 !== 'string' ||
      audioBase64.length === 0 ||
      typeof mimeType !== 'string' ||
      !mimeType.startsWith('audio/')
    ) {
      res.status(400).json({
        error: 'Payload audio tidak valid.',
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Layanan transkripsi Gemini belum dikonfigurasi (GEMINI_API_KEY tidak tersedia).',
      });
      return;
    }

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: 'Transkripsikan ucapan perintah smart home berikut dalam bahasa Indonesia (atau Inggris jika diucapkan dalam bahasa Inggris) secara persis tanpa tanda kutip atau penjelasan tambahan. Perhatikan nama asisten suara adalah "Nuke" (sering diucapkan "nuk", "nyuk", atau "nuke") serta istilah seperti "lampu 1", "lampu 2", "AC", "suhu", "Digital Twin", dan "Dashboard".',
            },
          ],
        },
      })
    );

    const transcript = (response.text ?? '').trim();
    res.json({ transcript });
  } catch (err) {
    res.status(getGeminiHttpStatus(err)).json({
      error: extractFriendlyGeminiError(err, 'Gagal memproses audio suara.'),
    });
  }
});

app.post('/api/voice-tts', async (req, res) => {
  try {
    const { text } = req.body ?? {};
    if (typeof text !== 'string' || text.trim().length === 0 || text.length > 400) {
      res.status(400).json({
        error: 'Teks suara tidak valid.',
      });
      return;
    }

    const cleanText = text.trim();
    const cached = ttsAudioCache.get(cleanText);
    if (cached) {
      res.json({ audioBase64: cached, mimeType: 'audio/wav' });
      return;
    }

    const ttsAi = getTtsAiClient();
    if (!ttsAi) {
      res.status(503).json({
        error:
          'Layanan suara Gemini belum dikonfigurasi (GEMINI_API_KEY tidak tersedia).',
      });
      return;
    }

    const generateSpeechWithModel = (model: string) =>
      withGeminiRetry(
        () =>
          ttsAi.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: {
                      style:
                        'Cute, cheerful, sweet 7-year-old Indonesian little girl, high-pitched youthful child voice, bright bubbly and adorable tone, clear natural Indonesian pronunciation',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Zephyr' },
                },
              },
            },
          }),
        2
      );

    let response;
    try {
      response = await generateSpeechWithModel('gemini-3.8-flash-tts');
    } catch (primaryErr) {
      if (isTransientGeminiError(primaryErr)) {
        response = await generateSpeechWithModel('gemini-3.8-flash-lite-tts');
      } else {
        throw primaryErr;
      }
    }

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      res.status(502).json({
        error: 'Model suara tidak mengembalikan audio.',
      });
      return;
    }

    if (ttsAudioCache.size >= MAX_TTS_CACHE_ITEMS) {
      const oldestKey = ttsAudioCache.keys().next().value;
      if (oldestKey) {
        ttsAudioCache.delete(oldestKey);
      }
    }
    ttsAudioCache.set(cleanText, base64Audio);

    res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
  } catch (err) {
    res.status(getGeminiHttpStatus(err)).json({
      error: extractFriendlyGeminiError(err, 'Gagal menghasilkan suara Nuke.'),
    });
  }
});

interface AssistantHistoryItem {
  role: 'user' | 'model';
  text: string;
}

app.post('/api/voice-assistant', async (req, res) => {
  try {
    const { transcript, context, history } = req.body ?? {};
    if (typeof transcript !== 'string' || transcript.trim().length === 0) {
      res.status(400).json({
        error: 'Pertanyaan atau perintah tidak boleh kosong.',
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Layanan asisten Nuke belum dikonfigurasi (GEMINI_API_KEY tidak tersedia).',
      });
      return;
    }

    const safeContext =
      context && typeof context === 'object' ? context : {};
    const lamp1 = safeContext.lamp1Status === 'OFF' ? 'OFF (Mati)' : 'ON (Nyala)';
    const lamp2 = safeContext.lamp2Status === 'OFF' ? 'OFF (Mati)' : 'ON (Nyala)';
    const roomTemp =
      typeof safeContext.roomTemperature === 'number'
        ? `${safeContext.roomTemperature.toFixed(1)} °C`
        : 'belum ada data sensor';
    const targetTemp =
      typeof safeContext.targetTemperature === 'number'
        ? `${safeContext.targetTemperature.toFixed(1)} °C`
        : '24.0 °C';
    const mqttStatus =
      typeof safeContext.connectionStatus === 'string'
        ? safeContext.connectionStatus
        : 'unknown';
    const activeView =
      safeContext.activeView === 'dashboard'
        ? 'Panel & NodeMCU'
        : 'Digital Twin 3D';

    const safeHistory: AssistantHistoryItem[] = Array.isArray(history)
      ? history
          .filter(
            (item): item is AssistantHistoryItem =>
              Boolean(item) &&
              (item.role === 'user' || item.role === 'model') &&
              typeof item.text === 'string' &&
              item.text.trim().length > 0
          )
          .slice(-6)
      : [];

    const historyPrompt =
      safeHistory.length > 0
        ? `\nRiwayat percakapan singkat sebelumnya:\n${safeHistory
            .map((h) => `${h.role === 'user' ? 'Pengguna' : 'Nuke'}: ${h.text}`)
            .join('\n')}\n`
        : '';

    const systemInstruction = `Kamu adalah "Nuke", asisten suara rumah pintar (smart home) sekaligus teman ngobrol yang pintar, berpengetahuan luas, ramah, dan punya karakter anak kecil perempuan Indonesia yang imut dan ceria.

Tugasmu:
1. Menjawab BERBAGAI MACAM hal yang ditanyakan pengguna: pengetahuan umum, sains, matematika, sejarah, tips sehari-hari, tebak-tebakan, cerita singkat, obrolan santai, maupun status perangkat rumah pintar saat ini.
2. Jika pengguna juga meminta pengendalian perangkat secara langsung atau tersirat (misal "gelap nih terangin dong", "gerah banget", "aku mau tidur matiin lampu dan dinginin kamar"), sertakan aksi kontrol perangkat pada field JSON yang sesuai. Jika hanya bertanya atau mengobrol, biarkan semua aksi kontrol bernilai "NONE" (atau 0 untuk suhu).

Kondisi Smart Home Saat Ini:
- Lampu 1 (lampu gantung): ${lamp1}
- Lampu 2 (lampu meja belajar): ${lamp2}
- Suhu ruangan terbaca sensor: ${roomTemp}
- Target suhu AC saat ini: ${targetTemp}
- Koneksi broker MQTT: ${mqttStatus}
- Tampilan aktif di layar: ${activeView}

Informasi Proyek:
- Nama Pembuat: Ikal Anri Saputra
- Pembimbing: Pak Ucok S.Kom., M.T.

Aturan gaya bicara \`replyText\`:
- Gunakan bahasa Indonesia yang natural, hangat, sopan, ceria, dan imut khas anak perempuan kecil (misalnya sesekali pakai "kak", "nih", "yaa", tanpa berlebihan).
- Jawab singkat dan padat (maksimal 2-3 kalimat pendek, sekitar 15-45 kata) agar nyaman langsung dibacakan dengan suara TTS.
- JANGAN pakai markdown (*, #, \`), bullet point, atau emoji dalam \`replyText\` karena teks ini akan langsung diucapkan oleh sistem suara.`;

    const runAssistantWithModel = (
      model: string,
      thinkingLevel: ThinkingLevel
    ) =>
      withGeminiRetry(
        () =>
          ai.models.generateContent({
            model,
            contents: `${historyPrompt}Ucapan pengguna saat ini: "${transcript.trim()}"`,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  replyText: {
                    type: Type.STRING,
                    description:
                      'Jawaban lisan Nuke dalam bahasa Indonesia tanpa markdown atau emoji (maksimal 2-3 kalimat).',
                  },
                  lamp1Command: {
                    type: Type.STRING,
                    enum: ['ON', 'OFF', 'NONE'],
                    description: 'Perintah untuk Lampu 1 jika diminta, atau NONE.',
                  },
                  lamp2Command: {
                    type: Type.STRING,
                    enum: ['ON', 'OFF', 'NONE'],
                    description: 'Perintah untuk Lampu 2 jika diminta, atau NONE.',
                  },
                  targetTemperature: {
                    type: Type.NUMBER,
                    description:
                      'Target suhu AC baru antara 16 sampai 30 jika diminta mengubah suhu AC, atau 0 jika tidak diubah.',
                  },
                  switchView: {
                    type: Type.STRING,
                    enum: ['digital_twin', 'dashboard', 'NONE'],
                    description: 'Ganti tampilan layar jika diminta, atau NONE.',
                  },
                },
                required: [
                  'replyText',
                  'lamp1Command',
                  'lamp2Command',
                  'targetTemperature',
                  'switchView',
                ],
              },
            },
          }),
        2
      );

    let response;
    try {
      response = await runAssistantWithModel(
        'gemini-4-hydrogen',
        ThinkingLevel.LOW
      );
    } catch (primaryErr) {
      if (isTransientGeminiError(primaryErr)) {
        response = await runAssistantWithModel(
          'gemini-3.1-flash-lite',
          ThinkingLevel.MINIMAL
        );
      } else {
        throw primaryErr;
      }
    }

    const rawJson = (response.text ?? '{}')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '');

    const parsed = JSON.parse(rawJson) as {
      replyText?: string;
      lamp1Command?: string;
      lamp2Command?: string;
      targetTemperature?: number;
      switchView?: string;
    };

    const replyText =
      typeof parsed.replyText === 'string' && parsed.replyText.trim()
        ? parsed.replyText.trim()
        : 'Iyaa kak, Nuke denger kok! Ada lagi yang mau ditanyain?';

    const lamp1Command =
      parsed.lamp1Command === 'ON' || parsed.lamp1Command === 'OFF'
        ? parsed.lamp1Command
        : 'NONE';
    const lamp2Command =
      parsed.lamp2Command === 'ON' || parsed.lamp2Command === 'OFF'
        ? parsed.lamp2Command
        : 'NONE';

    let targetTemperature: number | null = null;
    if (
      typeof parsed.targetTemperature === 'number' &&
      Number.isFinite(parsed.targetTemperature) &&
      parsed.targetTemperature >= 16 &&
      parsed.targetTemperature <= 30
    ) {
      targetTemperature = Math.round(parsed.targetTemperature * 2) / 2;
    }

    const switchView =
      parsed.switchView === 'digital_twin' || parsed.switchView === 'dashboard'
        ? parsed.switchView
        : 'NONE';

    res.json({
      replyText,
      lamp1Command,
      lamp2Command,
      targetTemperature,
      switchView,
    });
  } catch (err) {
    res.status(getGeminiHttpStatus(err)).json({
      error: extractFriendlyGeminiError(err, 'Gagal memproses jawaban Nuke.'),
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer();
