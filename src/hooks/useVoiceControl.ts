import { useCallback, useEffect, useRef, useState } from 'react';
import {
  parseVoiceCommand,
  type VoiceActionResult,
} from '../utils/voiceCommandParser';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((ev: Event) => void) | null;
  onend: ((ev: Event) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function getSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result ?? '');
      const commaIndex = dataUrl.indexOf(',');
      if (commaIndex === -1) {
        reject(new Error('Format audio tidak valid'));
        return;
      }
      resolve(dataUrl.slice(commaIndex + 1));
    };
    reader.onerror = () => reject(new Error('Gagal membaca rekaman audio'));
    reader.readAsDataURL(blob);
  });
}

const SILENT_WAV_DATA_URL =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

async function safeParseJson<T>(res: Response): Promise<T | null> {
  try {
    const raw = await res.text();
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export interface SmartHomeVoiceContext {
  lamp1Status: 'ON' | 'OFF';
  lamp2Status: 'ON' | 'OFF';
  roomTemperature: number | null;
  targetTemperature: number;
  connectionStatus: string;
  activeView: 'digital_twin' | 'dashboard';
}

interface AssistantHistoryItem {
  role: 'user' | 'model';
  text: string;
}

interface UseVoiceControlOptions {
  onCommand: (action: VoiceActionResult) => void;
  smartHomeContext?: SmartHomeVoiceContext;
}

export function useVoiceControl({
  onCommand,
  smartHomeContext,
}: UseVoiceControlOptions) {
  const hasSpeechApi = getSpeechRecognitionConstructor() !== null;
  const hasMediaRecorder =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const isSupported = hasSpeechApi || hasMediaRecorder;

  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [voiceModeLabel, setVoiceModeLabel] = useState<'browser' | 'gemini'>(
    hasSpeechApi ? 'browser' : 'gemini'
  );
  const [panelOpen, setPanelOpen] = useState(false);
  const [speechReplyEnabled, setSpeechReplyEnabled] = useState(true);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [isAwake, setIsAwake] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [ignoredMessage, setIgnoredMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const silenceRafRef = useRef<number | null>(null);
  const maxRecordTimerRef = useRef<number | null>(null);
  const preferServerRecorderRef = useRef<boolean>(!hasSpeechApi);

  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const unlockedAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const assistantAbortRef = useRef<AbortController | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const historyRef = useRef<AssistantHistoryItem[]>([]);

  const onCommandRef = useRef(onCommand);
  const contextRef = useRef(smartHomeContext);
  const speechReplyRef = useRef(speechReplyEnabled);
  const isAwakeRef = useRef(false);
  const awakeTimerRef = useRef<number | null>(null);
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    contextRef.current = smartHomeContext;
  }, [smartHomeContext]);

  useEffect(() => {
    speechReplyRef.current = speechReplyEnabled;
  }, [speechReplyEnabled]);

  const stopSpeaking = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.onended = null;
      activeAudioRef.current.onerror = null;
      activeAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    if (!speechReplyEnabled) {
      stopSpeaking();
    }
  }, [speechReplyEnabled, stopSpeaking]);

  const unlockAudioPlayback = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      if (!unlockedAudioRef.current) {
        unlockedAudioRef.current = new Audio();
      }
      const el = unlockedAudioRef.current;
      if (el.paused) {
        el.src = SILENT_WAV_DATA_URL;
        el.volume = 0.01;
        void el.play().catch(() => {});
      }
    } catch {
      // Ignore unlock failures
    }
  }, []);

  const speakWithBrowserFallback = useCallback((text: string) => {
    if (
      !speechReplyRef.current ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      setIsSpeaking(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      utterance.pitch = 1.65;
      utterance.rate = 1.05;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }
  }, []);

  const speakFeedback = useCallback(
    async (text: string) => {
      if (!speechReplyRef.current || typeof window === 'undefined') {
        return;
      }

      stopSpeaking();

      const playAudioDataUrl = async (dataUrl: string) => {
        const audio = unlockedAudioRef.current ?? new Audio();
        unlockedAudioRef.current = audio;
        audio.pause();
        audio.volume = 1;
        audio.src = dataUrl;
        activeAudioRef.current = audio;
        setIsSpeaking(true);
        audio.onended = () => {
          if (activeAudioRef.current === audio) {
            activeAudioRef.current = null;
            setIsSpeaking(false);
          }
        };
        audio.onerror = () => {
          if (activeAudioRef.current === audio) {
            activeAudioRef.current = null;
            setIsSpeaking(false);
          }
        };
        await audio.play();
      };

      const cachedDataUrl = ttsCacheRef.current.get(text);
      if (cachedDataUrl) {
        try {
          await playAudioDataUrl(cachedDataUrl);
        } catch {
          speakWithBrowserFallback(text);
        }
        return;
      }

      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setIsSpeaking(true);

      try {
        const res = await fetch('/api/voice-tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
          signal: controller.signal,
        });

        const data = await safeParseJson<{
          audioBase64?: string;
          mimeType?: string;
          error?: string;
        }>(res);

        if (!res.ok || !data?.audioBase64) {
          throw new Error(data?.error || 'Gagal memuat suara Nuke.');
        }

        const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        if (ttsCacheRef.current.size >= 30) {
          const oldest = ttsCacheRef.current.keys().next().value;
          if (oldest) ttsCacheRef.current.delete(oldest);
        }
        ttsCacheRef.current.set(text, dataUrl);

        if (!controller.signal.aborted) {
          await playAudioDataUrl(dataUrl);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Keep the text reply visible and fall back cleanly to browser voice if server TTS is temporarily busy
        speakWithBrowserFallback(text);
      }
    },
    [speakWithBrowserFallback, stopSpeaking]
  );

  const clearAwakeWindow = useCallback(() => {
    if (awakeTimerRef.current !== null) {
      window.clearTimeout(awakeTimerRef.current);
      awakeTimerRef.current = null;
    }
    isAwakeRef.current = false;
    setIsAwake(false);
  }, []);

  const activateAwakeWindow = useCallback(() => {
    if (awakeTimerRef.current !== null) {
      window.clearTimeout(awakeTimerRef.current);
    }
    isAwakeRef.current = true;
    setIsAwake(true);
    awakeTimerRef.current = window.setTimeout(() => {
      isAwakeRef.current = false;
      setIsAwake(false);
      awakeTimerRef.current = null;
    }, 15000);
  }, []);

  const scheduleClearFeedback = useCallback((delayMs = 9000) => {
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
    }
    clearTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      setIgnoredMessage(null);
      setErrorMessage(null);
      setInterimTranscript('');
    }, delayMs);
  }, []);

  const askNukeAssistant = useCallback(
    async (userQuery: string, rawCleaned: string) => {
      if (assistantAbortRef.current) {
        assistantAbortRef.current.abort();
      }
      const controller = new AbortController();
      assistantAbortRef.current = controller;

      setIsThinking(true);
      setErrorMessage(null);
      setIgnoredMessage(null);
      setStatusMessage(null);

      try {
        const res = await fetch('/api/voice-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: userQuery || rawCleaned,
            context: contextRef.current ?? {},
            history: historyRef.current,
          }),
          signal: controller.signal,
        });

        const data = await safeParseJson<{
          replyText?: string;
          lamp1Command?: 'ON' | 'OFF' | 'NONE';
          lamp2Command?: 'ON' | 'OFF' | 'NONE';
          targetTemperature?: number | null;
          switchView?: 'digital_twin' | 'dashboard' | 'NONE';
          error?: string;
        }>(res);

        if (!res.ok || !data) {
          throw new Error(data?.error || 'Nuke gagal memproses pertanyaan.');
        }

        const replyText =
          data.replyText?.trim() ||
          'Iyaa kak, Nuke siap bantu! Ada hal lain yang mau ditanyakan?';

        const hasDeviceActions =
          data.lamp1Command === 'ON' ||
          data.lamp1Command === 'OFF' ||
          data.lamp2Command === 'ON' ||
          data.lamp2Command === 'OFF' ||
          typeof data.targetTemperature === 'number' ||
          data.switchView === 'digital_twin' ||
          data.switchView === 'dashboard';

        if (hasDeviceActions) {
          onCommandRef.current({
            type: 'assistant_actions',
            lamp1Command:
              data.lamp1Command === 'ON' || data.lamp1Command === 'OFF'
                ? data.lamp1Command
                : undefined,
            lamp2Command:
              data.lamp2Command === 'ON' || data.lamp2Command === 'OFF'
                ? data.lamp2Command
                : undefined,
            targetTemperature:
              typeof data.targetTemperature === 'number'
                ? data.targetTemperature
                : undefined,
            switchView:
              data.switchView === 'digital_twin' ||
              data.switchView === 'dashboard'
                ? data.switchView
                : undefined,
            feedbackText: replyText,
          });
        }

        historyRef.current = [
          ...historyRef.current.slice(-4),
          { role: 'user', text: userQuery || rawCleaned },
          { role: 'model', text: replyText },
        ];

        activateAwakeWindow();
        setStatusMessage(replyText);
        void speakFeedback(replyText);
        scheduleClearFeedback(20000);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        const msg =
          err instanceof Error ? err.message : 'Gagal menghubungi asisten Nuke.';
        setErrorMessage(msg);
        scheduleClearFeedback(9000);
      } finally {
        if (assistantAbortRef.current === controller) {
          assistantAbortRef.current = null;
        }
        setIsThinking(false);
      }
    },
    [activateAwakeWindow, scheduleClearFeedback, speakFeedback]
  );

  const executeTranscript = useCallback(
    (rawText: string) => {
      const cleaned = rawText.trim();
      setLastTranscript(cleaned);
      setInterimTranscript('');

      const parsed = parseVoiceCommand(cleaned, {
        requireWakeWord: true,
        isAlreadyAwake: isAwakeRef.current,
      });

      if (parsed.type === 'ignored_no_wake') {
        // Nuke stays silent and does not execute device actions when not called by name
        setIgnoredMessage(parsed.feedbackText);
        setStatusMessage(null);
        setErrorMessage(null);
        scheduleClearFeedback(8000);
        return;
      }

      if (parsed.type === 'wake_ack') {
        activateAwakeWindow();
        setStatusMessage(parsed.feedbackText);
        setIgnoredMessage(null);
        setErrorMessage(null);
        void speakFeedback(parsed.feedbackText);
        scheduleClearFeedback(15000);
        return;
      }

      if (parsed.type === 'assistant_query') {
        void askNukeAssistant(parsed.query, cleaned);
        return;
      }

      onCommandRef.current(parsed);

      if (parsed.type === 'unknown') {
        setErrorMessage(parsed.feedbackText);
        setStatusMessage(null);
        setIgnoredMessage(null);
      } else {
        clearAwakeWindow();
        setStatusMessage(parsed.feedbackText);
        setIgnoredMessage(null);
        setErrorMessage(null);
        void speakFeedback(parsed.feedbackText);
      }
      scheduleClearFeedback(10000);
    },
    [
      activateAwakeWindow,
      askNukeAssistant,
      clearAwakeWindow,
      scheduleClearFeedback,
      speakFeedback,
    ]
  );

  const cleanupMediaCapture = useCallback(() => {
    if (silenceRafRef.current !== null) {
      cancelAnimationFrame(silenceRafRef.current);
      silenceRafRef.current = null;
    }
    if (maxRecordTimerRef.current !== null) {
      window.clearTimeout(maxRecordTimerRef.current);
      maxRecordTimerRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  const startMediaRecorderFallback = useCallback(
    async (existingStream?: MediaStream) => {
      try {
        const stream =
          existingStream ??
          (await navigator.mediaDevices.getUserMedia({ audio: true }));
        mediaStreamRef.current = stream;

        const mimeType = getSupportedAudioMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        const chunks: Blob[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunks.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const finalMime = recorder.mimeType || mimeType || 'audio/webm';
          cleanupMediaCapture();
          setIsListening(false);

          if (chunks.length === 0) {
            setErrorMessage('Rekaman kosong. Silakan coba ucapkan perintah lagi.');
            scheduleClearFeedback();
            return;
          }

          setIsTranscribing(true);
          try {
            const blob = new Blob(chunks, { type: finalMime });
            const audioBase64 = await blobToBase64(blob);
            const cleanMime = finalMime.split(';')[0] || 'audio/webm';

            const res = await fetch('/api/voice-transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: cleanMime,
              }),
            });

            const data = await safeParseJson<{
              transcript?: string;
              error?: string;
            }>(res);

            if (!res.ok || !data) {
              throw new Error(data?.error || 'Gagal mentranskripsi audio.');
            }

            if (!data.transcript) {
              setErrorMessage(
                'Tidak ada ucapan yang tertangkap. Coba ucapkan lebih jelas atau ketik perintah di bawah.'
              );
              scheduleClearFeedback();
              return;
            }

            executeTranscript(data.transcript);
          } catch (err) {
            const msg =
              err instanceof Error
                ? err.message
                : 'Gagal memproses rekaman suara.';
            setErrorMessage(msg);
            scheduleClearFeedback();
          } finally {
            setIsTranscribing(false);
          }
        };

        setVoiceModeLabel('gemini');
        setIsListening(true);
        setErrorMessage(null);
        setIgnoredMessage(null);
        setStatusMessage(null);
        setInterimTranscript('');

        recorder.start(250);

        // Auto-stop on silence after speech or max 6 seconds
        try {
          const audioCtx = new AudioContext();
          audioContextRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.fftSize);
          let hasSpoken = false;
          let silentSince = 0;

          const monitorVolume = () => {
            if (
              !mediaRecorderRef.current ||
              mediaRecorderRef.current.state !== 'recording'
            ) {
              return;
            }

            analyser.getByteTimeDomainData(dataArray);
            let sumSquares = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const normalized = (dataArray[i] - 128) / 128;
              sumSquares += normalized * normalized;
            }
            const rms = Math.sqrt(sumSquares / dataArray.length);
            const now = performance.now();

            if (rms > 0.025) {
              hasSpoken = true;
              silentSince = 0;
            } else if (hasSpoken) {
              if (silentSince === 0) {
                silentSince = now;
              } else if (now - silentSince > 1100) {
                if (mediaRecorderRef.current.state === 'recording') {
                  mediaRecorderRef.current.stop();
                }
                return;
              }
            }

            silenceRafRef.current = requestAnimationFrame(monitorVolume);
          };

          silenceRafRef.current = requestAnimationFrame(monitorVolume);
        } catch {
          // If AudioContext fails, max timer still stops recording cleanly
        }

        maxRecordTimerRef.current = window.setTimeout(() => {
          if (
            mediaRecorderRef.current &&
            mediaRecorderRef.current.state === 'recording'
          ) {
            mediaRecorderRef.current.stop();
          }
        }, 6000);
      } catch (err) {
        cleanupMediaCapture();
        setIsListening(false);
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Izin mikrofon ditolak browser. Anda tetap bisa mengetik perintah di bawah.'
            : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'Mikrofon tidak ditemukan pada perangkat ini. Gunakan perintah teks di bawah.'
            : 'Tidak dapat mengakses mikrofon. Gunakan perintah teks di bawah.';
        setErrorMessage(msg);
        scheduleClearFeedback();
      }
    },
    [cleanupMediaCapture, executeTranscript, scheduleClearFeedback]
  );

  const stopListening = useCallback(() => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === 'recording'
    ) {
      mediaRecorderRef.current.stop();
      return;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(async () => {
    stopSpeaking();
    setPanelOpen(true);

    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }

    setErrorMessage(null);
    setIgnoredMessage(null);
    setStatusMessage(null);
    setInterimTranscript('');

    // Step 1: Unlock microphone permission explicitly via getUserMedia (fixes iframe permission silently failing)
    let unlockedStream: MediaStream | undefined;
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        unlockedStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Izin mikrofon ditolak. Aktifkan izin mikrofon di browser atau ketik perintah di bawah.'
            : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'Mikrofon tidak ditemukan. Gunakan kotak perintah teks di bawah.'
            : 'Gagal mengakses mikrofon. Gunakan kotak perintah teks di bawah.';
        setErrorMessage(msg);
        scheduleClearFeedback();
        return;
      }
    }

    const RecognitionCtor = getSpeechRecognitionConstructor();

    // Use MediaRecorder + Gemini Transcribe directly if SpeechRecognition unavailable or failed before
    if (!RecognitionCtor || preferServerRecorderRef.current) {
      await startMediaRecorderFallback(unlockedStream);
      return;
    }

    // Release probe stream before starting browser SpeechRecognition
    if (unlockedStream) {
      unlockedStream.getTracks().forEach((t) => t.stop());
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      recognitionRef.current = null;
    }

    const recognition = new RecognitionCtor();
    recognition.lang = 'id-ID';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    let finalProcessed = false;
    let latestTranscript = '';
    let fallbackTriggered = false;

    setVoiceModeLabel('browser');

    recognition.onstart = () => {
      setIsListening(true);
      setErrorMessage(null);
      setIgnoredMessage(null);
      setStatusMessage(null);
      setInterimTranscript('');
    };

    recognition.onresult = (event) => {
      let combinedInterim = '';
      let finalText = '';

      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const phrase = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalText += ` ${phrase}`;
        } else {
          combinedInterim += ` ${phrase}`;
        }
      }

      const currentBest = (finalText || combinedInterim).trim();
      if (currentBest) {
        latestTranscript = currentBest;
        setInterimTranscript(currentBest);
      }

      if (finalText.trim() && !finalProcessed) {
        finalProcessed = true;
        executeTranscript(finalText.trim());
      }
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      setInterimTranscript('');

      // Automatic seamless fallback to MediaRecorder + Gemini Transcribe on iframe/network/service errors
      if (
        (event.error === 'network' ||
          event.error === 'service-not-allowed' ||
          event.error === 'not-allowed') &&
        hasMediaRecorder &&
        !fallbackTriggered
      ) {
        fallbackTriggered = true;
        preferServerRecorderRef.current = true;
        recognitionRef.current = null;
        startMediaRecorderFallback();
        return;
      }

      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setErrorMessage(
          'Izin mikrofon ditolak oleh browser. Gunakan kotak perintah teks di bawah.'
        );
      } else if (event.error === 'no-speech') {
        setErrorMessage(
          'Tidak ada suara terdeteksi. Coba ucapkan lagi atau ketik perintah di bawah.'
        );
      } else if (event.error === 'audio-capture') {
        setErrorMessage(
          'Mikrofon tidak ditemukan pada perangkat ini. Gunakan perintah teks di bawah.'
        );
      } else if (event.error !== 'aborted') {
        setErrorMessage(`Gagal memproses suara (${event.error}).`);
      }
      scheduleClearFeedback();
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      // Execute interim transcript if speech ended before isFinal flag fired
      if (!finalProcessed && !fallbackTriggered && latestTranscript.trim()) {
        finalProcessed = true;
        executeTranscript(latestTranscript.trim());
      }
    };

    try {
      recognition.start();
    } catch {
      if (hasMediaRecorder) {
        preferServerRecorderRef.current = true;
        await startMediaRecorderFallback();
      } else {
        setIsListening(false);
        setErrorMessage('Tidak dapat memulai mikrofon. Coba lagi.');
        scheduleClearFeedback();
      }
    }
  }, [
    executeTranscript,
    hasMediaRecorder,
    scheduleClearFeedback,
    startMediaRecorderFallback,
  ]);

  const toggleListening = useCallback(() => {
    unlockAudioPlayback();
    if (isListening) {
      stopListening();
    } else if (!isTranscribing && !isThinking) {
      startListening();
    }
  }, [
    isListening,
    isThinking,
    isTranscribing,
    startListening,
    stopListening,
    unlockAudioPlayback,
  ]);

  const submitTextCommand = useCallback(
    (phrase: string) => {
      if (!phrase.trim() || isThinking) return;
      unlockAudioPlayback();
      setPanelOpen(true);
      executeTranscript(phrase);
    },
    [executeTranscript, isThinking, unlockAudioPlayback]
  );

  const dismissFeedback = useCallback(() => {
    setPanelOpen(false);
    setStatusMessage(null);
    setIgnoredMessage(null);
    setErrorMessage(null);
    setInterimTranscript('');
    clearAwakeWindow();
  }, [clearAwakeWindow]);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
      if (awakeTimerRef.current !== null) {
        window.clearTimeout(awakeTimerRef.current);
      }
      if (assistantAbortRef.current) {
        assistantAbortRef.current.abort();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore abort
        }
      }
      cleanupMediaCapture();
      stopSpeaking();
    };
  }, [cleanupMediaCapture, stopSpeaking]);

  return {
    isSupported,
    isListening,
    isTranscribing,
    isThinking,
    isSpeaking,
    isAwake,
    voiceModeLabel,
    panelOpen,
    setPanelOpen,
    speechReplyEnabled,
    setSpeechReplyEnabled,
    interimTranscript,
    lastTranscript,
    statusMessage,
    ignoredMessage,
    errorMessage,
    toggleListening,
    submitTextCommand,
    dismissFeedback,
  };
}
