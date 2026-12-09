export type VoiceActionResult =
  | {
      type: 'lamp';
      targets: Array<'lampu1' | 'lampu2'>;
      command: 'ON' | 'OFF';
      feedbackText: string;
    }
  | {
      type: 'ac_set';
      temperature: number;
      feedbackText: string;
    }
  | {
      type: 'ac_delta';
      delta: number;
      feedbackText: string;
    }
  | {
      type: 'view';
      view: 'digital_twin' | 'dashboard';
      feedbackText: string;
    }
  | {
      type: 'wake_ack';
      feedbackText: string;
    }
  | {
      type: 'ignored_no_wake';
      feedbackText: string;
    }
  | {
      type: 'assistant_query';
      query: string;
      feedbackText: string;
    }
  | {
      type: 'assistant_actions';
      lamp1Command?: 'ON' | 'OFF';
      lamp2Command?: 'ON' | 'OFF';
      targetTemperature?: number;
      switchView?: 'digital_twin' | 'dashboard';
      feedbackText: string;
    }
  | {
      type: 'unknown';
      feedbackText: string;
    };

export interface ParseVoiceOptions {
  requireWakeWord?: boolean;
  isAlreadyAwake?: boolean;
}

const WAKE_WORD_REGEX = /\b(nuke|nuk|nyuk|nyuke|nuki|nuq|nukeh|nukey)\b/i;

const INDONESIAN_NUMBER_WORDS: Record<string, number> = {
  'enam belas': 16,
  'tujuh belas': 17,
  'delapan belas': 18,
  'sembilan belas': 19,
  'dua puluh': 20,
  'dua puluh satu': 21,
  'dua puluh dua': 22,
  'dua puluh tiga': 23,
  'dua puluh empat': 24,
  'dua puluh lima': 25,
  'dua puluh enam': 26,
  'dua puluh tujuh': 27,
  'dua puluh delapan': 28,
  'dua puluh sembilan': 29,
  'tiga puluh': 30,
};

function extractTemperatureValue(normalized: string): number | null {
  // Match numeric values like "20", "22.5", "22,5"
  const numMatch = normalized.match(/\b(\d{2}(?:[.,]\d)?)\b/);
  if (numMatch) {
    const val = Number(numMatch[1].replace(',', '.'));
    if (Number.isFinite(val)) {
      return Math.min(30, Math.max(16, Math.round(val * 2) / 2));
    }
  }

  // Match spoken Indonesian number phrases (longest first)
  const sortedEntries = Object.entries(INDONESIAN_NUMBER_WORDS).sort(
    (a, b) => b[0].length - a[0].length
  );
  for (const [phrase, value] of sortedEntries) {
    if (normalized.includes(phrase)) {
      const hasHalf =
        normalized.includes(`${phrase} setengah`) ||
        normalized.includes(`${phrase} koma lima`);
      return Math.min(30, Math.max(16, value + (hasHalf ? 0.5 : 0)));
    }
  }

  return null;
}

export function parseVoiceCommand(
  rawTranscript: string,
  options?: ParseVoiceOptions
): VoiceActionResult {
  const rawLower = rawTranscript.toLowerCase().trim();
  if (!rawLower) {
    return {
      type: 'unknown',
      feedbackText: 'Tidak ada perintah suara yang terdeteksi.',
    };
  }

  const requireWakeWord = options?.requireWakeWord ?? true;
  const isAlreadyAwake = options?.isAlreadyAwake ?? false;
  const hasWakeWord = WAKE_WORD_REGEX.test(rawLower);

  if (requireWakeWord && !hasWakeWord && !isAlreadyAwake) {
    return {
      type: 'ignored_no_wake',
      feedbackText: `Nuke tidak menyahut karena Anda belum memanggil nama "Nuke". Ucapkan misalnya: "Nuke, nyalakan lampu 1".`,
    };
  }

  // Strip wake word and common conversational greetings to parse the actual command
  const text = rawLower
    .replace(/\b(hey|hai|halo|hello|ok|oke|hi|permisi|tolong|coba|dong|ya|yah)\b/gi, ' ')
    .replace(new RegExp(WAKE_WORD_REGEX.source, 'gi'), ' ')
    .replace(/[,.:;!?'"`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // User only called "Nuke" (or "Halo Nuke") -> Nuke responds/acknowledges
  if (!text) {
    return {
      type: 'wake_ack',
      feedbackText:
        'Iyaa kak, Nuke di sini! Mau ngobrol, tanya sesuatu, atau atur lampu dan AC?',
    };
  }

  // If the utterance is a question or conversational request, let Gemini Nuke answer
  const looksLikeQuestionOrChat =
    rawLower.includes('?') ||
    /\b(apa|apakah|berapa|kenapa|mengapa|siapa|kapan|dimana|di mana|bagaimana|gimana|cerita|ceritain|dongeng|pantun|jokes|tebak|jelaskan|jelasin|rekomendasi|saran|menurut|status|kondisi|hitung|kabar|bisa|tolongin|what|why|how|who|when|where|explain|tell)\b/i.test(
      text
    );

  if (looksLikeQuestionOrChat) {
    return {
      type: 'assistant_query',
      query: text,
      feedbackText: '',
    };
  }

  // 1. View switching commands
  if (
    text.includes('digital twin') ||
    text.includes('tampilan 3d') ||
    text.includes('mode 3d') ||
    text.includes('ruangan 3d')
  ) {
    return {
      type: 'view',
      view: 'digital_twin',
      feedbackText: 'Okeey, Nuke buka tampilan Digital Twin 3D yaa!',
    };
  }

  if (
    text.includes('dashboard') ||
    text.includes('dasbor') ||
    text.includes('nodemcu') ||
    text.includes('wiring')
  ) {
    return {
      type: 'view',
      view: 'dashboard',
      feedbackText: 'Okeey, Nuke buka panel Dashboard dan NodeMCU yaa!',
    };
  }

  // 2. Lamp control commands
  const turnOnMatched =
    /\b(nyala|nyalakan|nyalain|hidup|hidupkan|hidupin|on|buka|aktifkan)\b/.test(
      text
    );
  const turnOffMatched =
    /\b(mati|matikan|matiin|padam|padamkan|off|tutup|nonaktifkan)\b/.test(
      text
    );

  const mentionsLamp =
    text.includes('lampu') ||
    text.includes('lamp') ||
    text.includes('light') ||
    text.includes('gantung') ||
    text.includes('meja');

  if (mentionsLamp && (turnOnMatched || turnOffMatched)) {
    const command: 'ON' | 'OFF' = turnOffMatched ? 'OFF' : 'ON';
    const actionLabel = command === 'ON' ? 'dinyalakan' : 'dimatikan';

    const wantsAll =
      text.includes('semua') ||
      text.includes('keduanya') ||
      text.includes('dua-duanya') ||
      text.includes('all');

    const wantsLamp1 =
      /\b(1|satu|gantung|utama|atas|one)\b/.test(text);
    const wantsLamp2 =
      /\b(2|dua|meja|belajar|kerja|two|desk)\b/.test(text);

    if (wantsAll || (wantsLamp1 && wantsLamp2) || (!wantsLamp1 && !wantsLamp2)) {
      return {
        type: 'lamp',
        targets: ['lampu1', 'lampu2'],
        command,
        feedbackText: `Okeey, Lampu 1 dan Lampu 2 sudah ${actionLabel} yaa!`,
      };
    }

    if (wantsLamp1) {
      return {
        type: 'lamp',
        targets: ['lampu1'],
        command,
        feedbackText: `Okeey, Lampu 1 sudah ${actionLabel} yaa!`,
      };
    }

    if (wantsLamp2) {
      return {
        type: 'lamp',
        targets: ['lampu2'],
        command,
        feedbackText: `Okeey, Lampu 2 sudah ${actionLabel} yaa!`,
      };
    }
  }

  // 3. AC & Room Temperature commands
  const mentionsAcOrTemp =
    /\b(ac|ace|ase|suhu|temperatur|temperature|dingin|dinginkan|hangat|panas|sejuk)\b/.test(
      text
    );

  if (mentionsAcOrTemp) {
    const explicitTemp = extractTemperatureValue(text);
    if (explicitTemp !== null) {
      return {
        type: 'ac_set',
        temperature: explicitTemp,
        feedbackText: `Siap, suhu AC Nuke atur ke ${explicitTemp.toFixed(1)} derajat Celsius yaa!`,
      };
    }

    if (turnOffMatched || text.includes('standby') || text.includes('hemat')) {
      return {
        type: 'ac_set',
        temperature: 28.0,
        feedbackText: 'Okeey, AC Nuke atur ke mode hemat 28.0 derajat Celsius yaa!',
      };
    }

    if (
      /\b(turun|turunkan|kurang|kurangi|kecil|kecilkan|dingin|dinginkan|sejuk)\b/.test(
        text
      )
    ) {
      return {
        type: 'ac_delta',
        delta: -2.0,
        feedbackText: 'Okeey, suhu AC Nuke turunin 2 derajat yaa!',
      };
    }

    if (
      /\b(naik|naikkan|tambah|besarkan|hangat|hangatkan|panas|panaskan)\b/.test(
        text
      )
    ) {
      return {
        type: 'ac_delta',
        delta: 2.0,
        feedbackText: 'Okeey, suhu AC Nuke naikin 2 derajat yaa!',
      };
    }

    if (turnOnMatched) {
      return {
        type: 'ac_set',
        temperature: 22.0,
        feedbackText: 'Siap, AC sudah dinyalakan di suhu sejuk 22.0 derajat Celsius yaa!',
      };
    }
  }

  return {
    type: 'assistant_query',
    query: text,
    feedbackText: '',
  };
}
