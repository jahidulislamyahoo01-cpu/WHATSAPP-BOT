/**
 * Cartesia AI Voice Engine (Startup Grant Integration) for Gift Ghor
 * Ultra-low latency (<150ms TTFA via persistent WebSocket TTS), high-fidelity multilingual TTS
 * Supporting natural Bangladeshi Bengali (বাংলা) & English conversational voices.
 *
 * Official Sonic-3 / Sonic-3.6 models (44+ languages including Bengali 'bn') tailored for:
 * - Public Website Customer Care Live Voice (Arindam / Kian / Rupam)
 * - Admin Live Voice Call (Pooja / Sohini / Oindrila / Poulomi)
 * - Chat Widget & Admin Assistant Voice Playback
 */
import WebSocket from 'ws';

export interface CartesiaKeyMeta {
  keyIndex: number;
  keyLabel: string;
  maskedKey: string;
  rawKey: string;
  source: string;
}

export interface CartesiaModelOption {
  id: string;
  name: string;
  supportsBangla: boolean;
  description: string;
}

export interface CartesiaVoiceOption {
  id: string;
  name: string;
  gender: 'female' | 'male';
  language?: string;
  personaMatch: string;
  description: string;
}

export const CARTESIA_API_VERSION = '2026-08-14';
export const DEFAULT_CARTESIA_MODEL_ID = process.env.CARTESIA_MODEL_ID || 'sonic-3.5';

export const CARTESIA_MODELS: CartesiaModelOption[] = [
  {
    id: 'sonic-3.5',
    name: 'sonic-3.5 (Fastest — আল্ট্রা-লো ল্যাটেন্সি বাংলা)',
    supportsBangla: true,
    description: 'সবচেয়ে কম ল্যাটেন্সি (TTFA ~116ms) ও স্থিতিশীল বাংলা (bn) লাইভ ভয়েস মডেল',
  },
  {
    id: 'sonic-3.6',
    name: 'sonic-3.6 (Latest Flagship — বাংলা সাপোর্টেড)',
    supportsBangla: true,
    description: 'নতুন ও এক্সপ্রেসিভ বাংলা (bn) উচ্চারণ (হালকা বেশি সময় নেয়)',
  },
  {
    id: 'sonic-3',
    name: 'sonic-3 (Standard Sonic 3 — বাংলা সাপোর্টেড)',
    supportsBangla: true,
    description: 'স্ট্যান্ডার্ড Sonic 3 বাংলা ও বহুভাষিক মডেল',
  },
  {
    id: 'sonic-preview',
    name: 'sonic-preview (Beta Preview)',
    supportsBangla: true,
    description: 'Cartesia-এর লেটেস্ট বিটা ফিচার টেস্টিং মডেল',
  },
  {
    id: 'sonic-2',
    name: 'sonic-2 (Legacy — শুধুমাত্র ইংরেজি/মূল ভাষা)',
    supportsBangla: false,
    description: 'পুরোনো প্রজন্মের মডেল (বাংলা সাপোর্ট সীমিত)',
  },
  {
    id: 'sonic-turbo',
    name: 'sonic-turbo (Legacy Low Latency — English)',
    supportsBangla: false,
    description: 'ইংরেজি ফাস্ট-রেসপন্স লেগ্যাসি মডেল',
  },
];

export const CARTESIA_VOICES: CartesiaVoiceOption[] = [
  // Official Verified Native Bengali (bn) Cartesia Voices (Tested live with sonic-3.6)
  {
    id: '59ba7dee-8f9a-432f-a6c0-ffb33666b654',
    name: 'Pooja · তানহা (Native Bengali Female)',
    gender: 'female',
    language: 'bn',
    personaMatch: 'Zephyr / তানহা (Default Bengali Admin)',
    description: 'Cartesia অফিশিয়াল নেটিভ বাংলা নারী কণ্ঠ — স্পষ্ট, মিষ্টি ও স্বাভাবিক কথাবার্তার জন্য সেরা',
  },
  {
    id: 'cd983593-81f5-4b9d-abad-21791ee86363',
    name: 'Arindam · Attitude Boy (Native Bengali Male)',
    gender: 'male',
    language: 'bn',
    personaMatch: 'Fenrir / Attitude Boy (Default Bengali Customer)',
    description: 'Cartesia অফিশিয়াল নেটিভ বাংলা পুরুষ কণ্ঠ — স্মার্ট ও কনফিডেন্ট কাস্টমার কেয়ারের জন্য সেরা',
  },
  {
    id: '314be1d2-3d14-468d-be40-08a1af7df49d',
    name: 'Kian · Alone Boy (Native Bengali Male)',
    gender: 'male',
    language: 'bn',
    personaMatch: 'Charon / Alone Boy',
    description: 'শান্ত, গভীর ও রিল্যাক্সড নেটিভ বাংলা পুরুষ কণ্ঠ',
  },
  {
    id: 'ddf9ec71-3337-4a8a-a318-9a42f72433e2',
    name: 'Rupam · রাফি (Native Bengali Male)',
    gender: 'male',
    language: 'bn',
    personaMatch: 'Puck / রাফি',
    description: 'স্মার্ট, স্পষ্ট ও প্রফেশনাল নেটিভ বাংলা পুরুষ কণ্ঠ',
  },
  {
    id: 'd23ab7c3-2d90-4e26-aab9-a06766086ef7',
    name: 'Sohini · নাবিলা (Native Bengali Female)',
    gender: 'female',
    language: 'bn',
    personaMatch: 'Aoede / নাবিলা',
    description: 'উষ্ণ, প্রাণবন্ত ও চটপটে নেটিভ বাংলা নারী কণ্ঠ',
  },
  {
    id: 'bac0a799-d4e1-4655-8430-2a116dc09d8a',
    name: 'Oindrila · সারা (Native Bengali Female)',
    gender: 'female',
    language: 'bn',
    personaMatch: 'Kore / সারা',
    description: 'স্পষ্ট, উজ্জ্বল ও ফ্রেন্ডলি কাস্টমার সাপোর্ট বাংলা নারী কণ্ঠ',
  },
  {
    id: '9c35520a-73f9-4c9e-b6c6-69027a3819bd',
    name: 'Poulomi · মিষ্টি (Native Bengali Female)',
    gender: 'female',
    language: 'bn',
    personaMatch: 'মিষ্টি / Expressive',
    description: 'সপ্রতিভ, কোমল ও আন্তরিক নেটিভ বাংলা নারী কণ্ঠ',
  },
];

export const DEFAULT_CARTESIA_FEMALE_VOICE = '59ba7dee-8f9a-432f-a6c0-ffb33666b654'; // Pooja (Native Bengali)
export const DEFAULT_CARTESIA_MALE_VOICE = 'cd983593-81f5-4b9d-abad-21791ee86363'; // Arindam (Native Bengali)
const DEFAULT_FEMALE_VOICE = DEFAULT_CARTESIA_FEMALE_VOICE;
const DEFAULT_MALE_VOICE = DEFAULT_CARTESIA_MALE_VOICE;

// Remap deprecated/non-existent Cartesia UUIDs to live verified Native Bengali (bn) voices
const LEGACY_DEAD_CARTESIA_VOICE_MAP: Record<string, string> = {
  '2ba861ea-7cdc-43d1-8608-4045b5a41de5': DEFAULT_MALE_VOICE, // Old Rubel -> Arindam
  'd46abd1d-2d02-43e8-819f-51fb652c1c61': '314be1d2-3d14-468d-be40-08a1af7df49d', // Old Alone Boy -> Kian
  'a0e998e3-18c7-4f90-ab31-5e4d303be08c': 'ddf9ec71-3337-4a8a-a318-9a42f72433e2', // Old Rafi -> Rupam
  '248be419-c632-4f23-adf1-5324ed7dbf10': 'd23ab7c3-2d90-4e26-aab9-a06766086ef7', // Old Nabila -> Sohini
  '79f8b5fb-2298-4f07-b223-3e15647a7329': 'bac0a799-d4e1-4655-8430-2a116dc09d8a', // Old Sara -> Oindrila
  '156fb8d2-335b-4950-9cb3-a2d33befec77': '9c35520a-73f9-4c9e-b6c6-69027a3819bd', // Old Misti -> Poulomi
};

/**
 * Resolve the optimal Cartesia Voice ID based on persona or legacy Gemini voice name
 */
export function resolveCartesiaVoiceId(inputVoiceOrPersona?: string): string {
  if (!inputVoiceOrPersona) return DEFAULT_FEMALE_VOICE;

  const raw = String(inputVoiceOrPersona).trim();
  const mappedLegacy = LEGACY_DEAD_CARTESIA_VOICE_MAP[raw.toLowerCase()];
  if (mappedLegacy) {
    return mappedLegacy;
  }

  // If already a valid live Cartesia voice ID (UUID format)
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)) {
    return raw;
  }

  const lower = raw.toLowerCase();

  // Owner / Custom Male Voices
  if (lower.includes('shuvo') || lower.includes('শুভ')) {
    return '3ebc0b3e-4c29-4dd1-9ae2-7efcb1e6bbd7'; // Shuvo (Owner custom Bengali voice)
  }

  // Male Personas
  if (lower.includes('alone') || lower.includes('charon') || lower.includes('kian')) {
    return '314be1d2-3d14-468d-be40-08a1af7df49d'; // Kian (Native Bengali Male)
  }
  if (lower.includes('attitude') || lower.includes('fenrir') || lower.includes('rubel') || lower.includes('arindam')) {
    return DEFAULT_MALE_VOICE; // Arindam (Native Bengali Male)
  }
  if (lower.includes('puck') || lower.includes('rafi') || lower.includes('রাফি') || lower.includes('rupam')) {
    return 'ddf9ec71-3337-4a8a-a318-9a42f72433e2'; // Rupam (Native Bengali Male)
  }

  // Female Personas
  if (lower.includes('aoede') || lower.includes('nabila') || lower.includes('নাবিলা') || lower.includes('sohini')) {
    return 'd23ab7c3-2d90-4e26-aab9-a06766086ef7'; // Sohini (Native Bengali Female)
  }
  if (lower.includes('kore') || lower.includes('sara') || lower.includes('সারা') || lower.includes('oindrila')) {
    return 'bac0a799-d4e1-4655-8430-2a116dc09d8a'; // Oindrila (Native Bengali Female)
  }
  if (lower.includes('misti') || lower.includes('মিষ্টি') || lower.includes('poulomi')) {
    return '9c35520a-73f9-4c9e-b6c6-69027a3819bd'; // Poulomi (Native Bengali Female)
  }
  if (lower.includes('zephyr') || lower.includes('tanha') || lower.includes('তানহা') || lower.includes('pooja')) {
    return DEFAULT_FEMALE_VOICE; // Pooja (Native Bengali Female)
  }

  return DEFAULT_FEMALE_VOICE;
}

/**
 * Retrieve Cartesia API keys from Environment Variables and Admin Settings
 */
export function getCartesiaKeysWithMeta(extraKey?: string): CartesiaKeyMeta[] {
  const seen = new Map<string, CartesiaKeyMeta>();

  const pushKey = (raw: string, source: string) => {
    const trimmed = String(raw || '')
      .trim()
      .replace(/^Bearer\s+/i, '')
      .replace(/^["'\[\]]+|["'\[\]]+$/g, '')
      .trim();
    if (!trimmed || trimmed.length < 15) return;
    if (seen.has(trimmed)) return;

    const keyIndex = seen.size + 1;
    const prefix = trimmed.slice(0, 6);
    const suffix = trimmed.slice(-4);
    const maskedKey = `${prefix}••••${suffix}`;

    seen.set(trimmed, {
      keyIndex,
      keyLabel: `Cartesia Key #${keyIndex} (${source})`,
      maskedKey,
      rawKey: trimmed,
      source,
    });
  };

  if (extraKey) pushKey(extraKey, 'Admin Settings');

  if (process.env.CARTESIA_API_KEY) {
    pushKey(process.env.CARTESIA_API_KEY, 'CARTESIA_API_KEY env');
  }

  const multiKeys = process.env.CARTESIA_API_KEYS;
  if (multiKeys) {
    for (const chunk of multiKeys.split(/[,;\n]+/)) {
      pushKey(chunk, 'CARTESIA_API_KEYS env');
    }
  }

  return Array.from(seen.values());
}

/**
 * Check if Cartesia is configured with at least one active key
 */
export function isCartesiaConfigured(extraKey?: string): boolean {
  return getCartesiaKeysWithMeta(extraKey).length > 0;
}

/**
 * Fetch available voices (including cloned/custom voices & Bengali voices) directly from user's Cartesia account
 */
export async function fetchCartesiaAccountVoices(extraKey?: string): Promise<{
  ok: boolean;
  voices: CartesiaVoiceOption[];
  error?: string;
}> {
  const keys = getCartesiaKeysWithMeta(extraKey);
  if (keys.length === 0) {
    return { ok: false, voices: CARTESIA_VOICES, error: 'Cartesia API Key পাওয়া যায়নি।' };
  }

  let lastError = '';
  for (const keyMeta of keys) {
    try {
      const resp = await fetch('https://api.cartesia.ai/voices?limit=100', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${keyMeta.rawKey}`,
          'Cartesia-Version': CARTESIA_API_VERSION,
        },
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        throw new Error(`HTTP ${resp.status}: ${txt || resp.statusText}`);
      }
      const data: any = await resp.json();
      const rawList = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];

      const accountVoices: CartesiaVoiceOption[] = rawList
        .filter((v: any) => v?.id && v?.name)
        .map((v: any) => {
          const lang = String(v.language || '').toLowerCase();
          const desc = String(v.description || '');
          const isFem = /female|woman|girl|lady|feminine|pooja|tanha|nabila|sara/i.test(`${v.name} ${desc} ${v.gender || ''}`);
          return {
            id: String(v.id),
            name: `${v.name}${lang ? ` (${lang})` : ''}`,
            gender: isFem ? 'female' : 'male',
            language: lang || 'multilingual',
            personaMatch: v.is_owner ? 'Your Custom / Cloned Voice' : 'Cartesia Library',
            description: desc || 'Cartesia Voice',
          };
        });

      // Merge curated defaults with fetched account voices without duplicates
      const mergedMap = new Map<string, CartesiaVoiceOption>();
      for (const v of CARTESIA_VOICES) mergedMap.set(v.id, v);
      for (const v of accountVoices) {
        if (!mergedMap.has(v.id)) mergedMap.set(v.id, v);
      }

      return { ok: true, voices: Array.from(mergedMap.values()) };
    } catch (err: any) {
      lastError = String(err?.message || err);
    }
  }

  return { ok: false, voices: CARTESIA_VOICES, error: lastError || 'Failed to fetch voices' };
}

export interface CartesiaSynthesisOptions {
  text: string;
  voiceId?: string;
  modelId?: string; // defaults to 'sonic-3.6'
  language?: string; // defaults to 'bn' (Bangla)
  container?: 'raw' | 'wav' | 'mp3';
  sampleRate?: 24000 | 16000 | 44100;
  extraKey?: string;
}

export interface CartesiaSynthesisResult {
  buffer: Buffer;
  latencyMs: number;
  contentType: string;
  sampleRate: number;
  modelUsed: string;
  keyMeta: CartesiaKeyMeta;
}

/**
 * Synthesize speech via Cartesia REST API (2026-08-14) with sub-100ms TTFB
 * Includes automatic Sonic-3 fallback chain if a specific snapshot model ID returns 400/404.
 */
export async function synthesizeCartesiaAudio(
  opts: CartesiaSynthesisOptions
): Promise<CartesiaSynthesisResult> {
  const keys = getCartesiaKeysWithMeta(opts.extraKey);
  if (keys.length === 0) {
    throw new Error('No Cartesia API Key configured. Please add CARTESIA_API_KEY in environment or Settings.');
  }

  const cleanText = String(opts.text || '')
    .replace(/[*#_`~>]/g, '')
    .replace(/https?:\S+/g, 'link')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .trim();

  if (!cleanText || !/[a-zA-Z0-9\u0980-\u09FF]/.test(cleanText)) {
    throw new Error('Cannot synthesize empty or punctuation-only text');
  }

  const voiceId = resolveCartesiaVoiceId(opts.voiceId);
  const requestedModelId = String(opts.modelId || DEFAULT_CARTESIA_MODEL_ID).trim() || 'sonic-3.6';
  const container = opts.container || 'raw';
  const sampleRate = opts.sampleRate || 24000;
  const language = opts.language || 'bn';

  // If primary requested model fails due to model availability on account/tier, fall back cleanly through Sonic 3 variants
  const modelChain = Array.from(new Set([requestedModelId, 'sonic-3.6', 'sonic-3', 'sonic-3.5']));

  let lastError: any = null;

  for (const keyMeta of keys) {
    for (const candidateModel of modelChain) {
      const startMs = Date.now();
      try {
        // Cartesia-Version 2026-08-14 uses direct voice UUID string (legacy { mode: 'id', id } was deprecated/removed)
        const payload: Record<string, any> = {
          model_id: candidateModel,
          transcript: cleanText,
          voice: voiceId,
          output_format: {
            container,
            encoding: container === 'mp3' ? 'mp3' : 'pcm_s16le',
            sample_rate: sampleRate,
          },
          language,
        };

        const response = await fetch('https://api.cartesia.ai/tts/bytes', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${keyMeta.rawKey}`,
            'Cartesia-Version': CARTESIA_API_VERSION,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          const errMsg = `Cartesia HTTP ${response.status} [${candidateModel}]: ${errBody || response.statusText}`;
          // Only try next fallback model if it's a model/validation 400/404/422 error; auth 401/402/429 should try next key
          if (response.status === 400 || response.status === 404 || response.status === 422) {
            lastError = new Error(errMsg);
            console.warn(`[Cartesia] Model fallback from ${candidateModel}:`, errMsg);
            continue;
          }
          throw new Error(errMsg);
        }

        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const latencyMs = Date.now() - startMs;

        const contentType =
          container === 'wav'
            ? 'audio/wav'
            : container === 'mp3'
              ? 'audio/mpeg'
              : 'audio/pcm;rate=24000';

        return {
          buffer,
          latencyMs,
          contentType,
          sampleRate,
          modelUsed: candidateModel,
          keyMeta,
        };
      } catch (err: any) {
        lastError = err;
        console.warn(`[Cartesia] Key ${keyMeta.maskedKey} [${candidateModel}] error:`, err?.message || err);
        break; // Move to next API key on network/auth/quota errors
      }
    }
  }

  throw lastError || new Error('All Cartesia API keys/models failed');
}

/**
 * Synthesize speech directly as Base64 PCM 16-bit 24kHz
 * Matches WebSocket audio message payload: `{ type: 'audio', data: base64Pcm }`
 */
export async function synthesizeCartesiaPcmBase64(
  opts: Omit<CartesiaSynthesisOptions, 'container'>
): Promise<{ base64Pcm: string; latencyMs: number; modelUsed: string; keyMeta: CartesiaKeyMeta }> {
  const result = await synthesizeCartesiaAudio({
    ...opts,
    container: 'raw',
    sampleRate: opts.sampleRate || 24000,
  });

  return {
    base64Pcm: result.buffer.toString('base64'),
    latencyMs: result.latencyMs,
    modelUsed: result.modelUsed,
    keyMeta: result.keyMeta,
  };
}

/**
 * Test Cartesia Connection & synthesize a benchmark Bengali audio snippet
 */
export async function testCartesiaConnection(
  apiKey?: string,
  modelId?: string,
  voiceId?: string
): Promise<{
  ok: boolean;
  latencyMs?: number;
  audioBase64?: string;
  sampleRate?: number;
  modelUsed?: string;
  voiceUsed?: string;
  maskedKey?: string;
  error?: string;
}> {
  try {
    const testPhrase = 'আসসালামু আলাইকুম, গিফট ঘরে আপনাকে স্বাগতম। কার্তেশিয়া ভয়েস ইঞ্জিন সফলভাবে কানেক্ট হয়েছে।';
    const targetVoice = resolveCartesiaVoiceId(voiceId || DEFAULT_FEMALE_VOICE);
    const voiceObj = CARTESIA_VOICES.find((v) => v.id === targetVoice);
    const result = await synthesizeCartesiaAudio({
      text: testPhrase,
      voiceId: targetVoice,
      modelId: modelId || DEFAULT_CARTESIA_MODEL_ID,
      language: 'bn',
      container: 'wav',
      sampleRate: 24000,
      extraKey: apiKey,
    });

    return {
      ok: true,
      latencyMs: result.latencyMs,
      audioBase64: result.buffer.toString('base64'),
      sampleRate: result.sampleRate,
      modelUsed: result.modelUsed,
      voiceUsed: voiceObj?.name || targetVoice,
      maskedKey: result.keyMeta.maskedKey,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: String(err?.message || err),
    };
  }
}

/**
 * Cartesia Real-Time Conversational Speech Streamer (Ultra-Low Latency WebSocket + REST Failover)
 * Pre-warms a persistent Cartesia WebSocket (`wss://api.cartesia.ai/tts/websocket`) at call start,
 * streams incremental LLM tokens via `context_id` + `continue: true` (~120-200ms TTFA),
 * maintains 16-bit PCM byte alignment across chunks, supports <20ms barge-in `cancel: true`,
 * and automatically falls back to HTTP `/tts/bytes` if the WebSocket momentarily drops.
 */
export class CartesiaLiveStreamer {
  private buffer = '';
  private generationId = 0;
  private queue: Promise<void> = Promise.resolve();
  private onAudioChunk: (base64Pcm: string, text: string) => void;
  private onError?: (errMsg: string) => void;
  private voiceId: string;
  private modelId: string;
  private extraKey?: string;

  private ws: WebSocket | null = null;
  private wsConnectingPromise: Promise<WebSocket | null> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private isClosed = false;

  private activeContextId: string | null = null;
  private contextSeq = 0;
  private sentAnyInTurn = false;
  private chunksSynthesizedInTurn = 0;
  private turnFallbackTexts: string[] = [];
  private carryByte: Buffer | null = null;
  private outPcmChunks: Buffer[] = [];
  private outPcmBytes = 0;
  private hasEmittedFirstChunkInTurn = false;
  private turnDoneContextId: string | null = null;
  private pendingTurnDoneResolve: ((count: number) => void) | null = null;
  private pendingTurnDoneTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: {
    voiceId: string;
    modelId?: string;
    extraKey?: string;
    onAudioChunk: (base64Pcm: string, text: string) => void;
    onError?: (errMsg: string) => void;
  }) {
    this.voiceId = resolveCartesiaVoiceId(options.voiceId);
    this.modelId = options.modelId || DEFAULT_CARTESIA_MODEL_ID;
    this.extraKey = options.extraKey;
    this.onAudioChunk = options.onAudioChunk;
    this.onError = options.onError;
    // Pre-warm Cartesia WebSocket immediately in parallel with Gemini setup
    this.ensureWsConnected().catch(() => {});
  }

  warmUp() {
    if (!this.isClosed) {
      this.ensureWsConnected().catch(() => {});
    }
  }

  updateVoice(voiceId: string) {
    this.voiceId = resolveCartesiaVoiceId(voiceId);
  }

  updateModel(modelId: string) {
    if (modelId && modelId.trim()) {
      this.modelId = modelId.trim();
    }
  }

  private getPrimaryKey(): string | null {
    const keys = getCartesiaKeysWithMeta(this.extraKey);
    return keys.length > 0 ? keys[0].rawKey : null;
  }

  private ensureWsConnected(): Promise<WebSocket | null> {
    if (this.isClosed) return Promise.resolve(null);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(this.ws);
    }
    if (this.wsConnectingPromise) {
      return this.wsConnectingPromise;
    }

    const rawKey = this.getPrimaryKey();
    if (!rawKey) return Promise.resolve(null);

    this.wsConnectingPromise = new Promise<WebSocket | null>((resolve) => {
      let settled = false;
      const done = (sock: WebSocket | null) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          this.wsConnectingPromise = null;
          resolve(sock);
        }
      };

      const timeout = setTimeout(() => {
        done(null);
      }, 2200);

      try {
        const wsUrl = `wss://api.cartesia.ai/tts/websocket?api_key=${encodeURIComponent(rawKey)}&cartesia_version=${encodeURIComponent(CARTESIA_API_VERSION)}`;
        const socket = new WebSocket(wsUrl);

        socket.on('open', () => {
          if (this.isClosed) {
            try { socket.close(); } catch {}
            done(null);
            return;
          }
          this.ws = socket;
          if (this.pingTimer) clearInterval(this.pingTimer);
          this.pingTimer = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              try { socket.ping(); } catch {}
            }
          }, 15000);
          done(socket);
        });

        socket.on('message', (rawData) => {
          if (this.isClosed) return;
          try {
            const msg = JSON.parse(rawData.toString());
            const ctxId = msg?.context_id;
            if (!ctxId || ctxId !== this.activeContextId) {
              return;
            }

            if (msg.type === 'chunk' && typeof msg.data === 'string' && msg.data.length > 0) {
              // Refresh stall watchdog while active audio chunks are streaming
              if (this.pendingTurnDoneTimer) {
                clearTimeout(this.pendingTurnDoneTimer);
                this.pendingTurnDoneTimer = setTimeout(() => {
                  this.resolvePendingTurnDone();
                }, 4000);
              }
              let pcmBuf = Buffer.from(msg.data, 'base64');
              if (this.carryByte && this.carryByte.length > 0) {
                pcmBuf = Buffer.concat([this.carryByte, pcmBuf]);
                this.carryByte = null;
              }
              if (pcmBuf.length % 2 === 1) {
                this.carryByte = pcmBuf.subarray(pcmBuf.length - 1);
                pcmBuf = pcmBuf.subarray(0, pcmBuf.length - 1);
              }
              if (pcmBuf.length >= 2) {
                if (!this.hasEmittedFirstChunkInTurn) {
                  this.hasEmittedFirstChunkInTurn = true;
                  this.chunksSynthesizedInTurn += 1;
                  this.onAudioChunk(pcmBuf.toString('base64'), '');
                } else {
                  this.outPcmChunks.push(pcmBuf);
                  this.outPcmBytes += pcmBuf.length;
                  // Coalesce subsequent WebSocket PCM frames into smooth ~50ms buffers (2400 bytes @ 24kHz PCM16)
                  if (this.outPcmBytes >= 2400) {
                    this.flushOutPcmBuffer();
                  }
                }
              }
            } else if (msg.type === 'done' || msg.done === true) {
              this.turnDoneContextId = ctxId;
              this.carryByte = null;
              this.flushOutPcmBuffer();
              this.resolvePendingTurnDone();
            } else if (msg.type === 'error' || msg.error) {
              const errMsg = String(msg.error || msg.message || 'Cartesia WS synthesis error');
              console.warn('[CartesiaLiveStreamer WS] Server error:', errMsg);
              if (this.chunksSynthesizedInTurn === 0 && this.turnFallbackTexts.length > 0) {
                // Attempt REST fallback for this turn before triggering engine fallback
                const fallbackText = this.turnFallbackTexts.join(' ').trim();
                const gen = this.generationId;
                this.turnFallbackTexts = [];
                this.runRestFallback(fallbackText, gen).then((ok) => {
                  if (!ok && gen === this.generationId) {
                    this.onError?.(errMsg);
                  }
                  this.resolvePendingTurnDone();
                });
              } else {
                this.resolvePendingTurnDone();
              }
            }
          } catch {
            // ignore malformed WS frames
          }
        });

        socket.on('error', (err: any) => {
          console.warn('[CartesiaLiveStreamer WS] Socket error:', err?.message || err);
          if (this.ws === socket) this.ws = null;
          done(null);
        });

        socket.on('close', () => {
          if (this.ws === socket) this.ws = null;
          if (this.pingTimer) {
            clearInterval(this.pingTimer);
            this.pingTimer = null;
          }
          if (this.pendingTurnDoneResolve) {
            this.resolvePendingTurnDone();
          }
          done(null);
          // Warm-reconnect in background if call is still active so next turn has zero handshake latency
          if (!this.isClosed) {
            setTimeout(() => {
              if (!this.isClosed && !this.ws && !this.wsConnectingPromise) {
                this.ensureWsConnected().catch(() => {});
              }
            }, 250);
          }
        });
      } catch {
        done(null);
      }
    });

    return this.wsConnectingPromise;
  }

  private flushOutPcmBuffer() {
    if (this.outPcmChunks.length === 0) return;
    const merged =
      this.outPcmChunks.length === 1 ? this.outPcmChunks[0] : Buffer.concat(this.outPcmChunks);
    this.outPcmChunks = [];
    this.outPcmBytes = 0;
    if (merged.length >= 2) {
      this.chunksSynthesizedInTurn += 1;
      this.onAudioChunk(merged.toString('base64'), '');
    }
  }

  private resolvePendingTurnDone() {
    if (this.pendingTurnDoneTimer) {
      clearTimeout(this.pendingTurnDoneTimer);
      this.pendingTurnDoneTimer = null;
    }
    const resolver = this.pendingTurnDoneResolve;
    if (resolver) {
      this.pendingTurnDoneResolve = null;
      const count = this.chunksSynthesizedInTurn;
      this.chunksSynthesizedInTurn = 0;
      this.sentAnyInTurn = false;
      this.activeContextId = null;
      this.turnDoneContextId = null;
      this.turnFallbackTexts = [];
      this.carryByte = null;
      this.outPcmChunks = [];
      this.outPcmBytes = 0;
      this.hasEmittedFirstChunkInTurn = false;
      resolver(count);
    }
  }

  private async runRestFallback(text: string, genId: number): Promise<boolean> {
    if (genId !== this.generationId || !text || !/[a-zA-Z0-9\u0980-\u09FF]/.test(text)) {
      return false;
    }
    try {
      const res = await synthesizeCartesiaPcmBase64({
        text,
        voiceId: this.voiceId,
        modelId: this.modelId,
        language: 'bn',
        extraKey: this.extraKey,
      });
      if (genId === this.generationId && res.base64Pcm && res.base64Pcm.length > 0) {
        this.chunksSynthesizedInTurn += 1;
        this.onAudioChunk(res.base64Pcm, text);
        return true;
      }
      return false;
    } catch (err: any) {
      console.warn('[CartesiaLiveStreamer] REST fallback failed:', err?.message || err);
      return false;
    }
  }

  private cleanTokenForSpeech(raw: string): string {
    return raw
      .replace(/৳\s*([\d০-৯,]+)(?:\s*\/-)?/g, '$1 টাকা')
      .replace(/\/-/g, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/[*#_`~>]/g, '')
      .replace(/https?:\S+/g, 'link');
  }

  pushText(delta: string) {
    if (this.isClosed || !delta) return;
    this.buffer = this.cleanTokenForSpeech(this.buffer + delta);

    // Ultra-fast opening trigger: send first complete Bengali word (>=5 chars) or clause immediately (~0ms wait)
    if (!this.sentAnyInTurn) {
      const openingPunct = this.buffer.match(/^(.*?[।?!,\n;]+)(\s*.*)$/s);
      if (openingPunct && openingPunct[1].trim().length >= 4 && /[a-zA-Z0-9\u0980-\u09FF]/.test(openingPunct[1])) {
        const piece = openingPunct[1] + (openingPunct[2]?.startsWith(' ') ? ' ' : '');
        this.buffer = openingPunct[2]?.startsWith(' ') ? openingPunct[2].slice(1) : (openingPunct[2] || '');
        this.enqueueWsSend(piece, true, this.generationId);
        return;
      }
      if (this.buffer.length >= 5) {
        const spaceIdx = this.buffer.lastIndexOf(' ');
        if (spaceIdx >= 4 && !this.buffer.slice(0, spaceIdx).trimEnd().endsWith('৳')) {
          const piece = this.buffer.slice(0, spaceIdx + 1);
          this.buffer = this.buffer.slice(spaceIdx + 1);
          if (/[a-zA-Z0-9\u0980-\u09FF]/.test(piece)) {
            this.enqueueWsSend(piece, true, this.generationId);
          }
          return;
        }
      }
      return;
    }

    // Subsequent chunks in the same context_id: flush on clause/sentence boundary (>=8 chars) or >=18 chars at word boundary
    const strongMatch = this.buffer.match(/^(.*?[।?!,\n;]+)(\s*.*)$/s);
    if (strongMatch && strongMatch[1].trim().length >= 8 && /[a-zA-Z0-9\u0980-\u09FF]/.test(strongMatch[1])) {
      const piece = strongMatch[1] + (strongMatch[2]?.startsWith(' ') ? ' ' : '');
      this.buffer = strongMatch[2]?.startsWith(' ') ? strongMatch[2].slice(1) : (strongMatch[2] || '');
      this.enqueueWsSend(piece, true, this.generationId);
      return;
    }

    if (this.buffer.length >= 18) {
      const lastSpaceIdx = this.buffer.lastIndexOf(' ');
      if (lastSpaceIdx >= 7 && !this.buffer.slice(0, lastSpaceIdx).trimEnd().endsWith('৳')) {
        const piece = this.buffer.slice(0, lastSpaceIdx + 1);
        this.buffer = this.buffer.slice(lastSpaceIdx + 1);
        if (/[a-zA-Z0-9\u0980-\u09FF]/.test(piece)) {
          this.enqueueWsSend(piece, true, this.generationId);
        }
      }
    }
  }

  flush(onTurnSettled?: (synthesizedCount: number) => void) {
    if (this.isClosed) {
      onTurnSettled?.(0);
      return;
    }
    const remaining = this.cleanTokenForSpeech(this.buffer).replace(/৳/g, ' টাকা ');
    this.buffer = '';
    const hasAlnumRemaining = /[a-zA-Z0-9\u0980-\u09FF]/.test(remaining);

    if (hasAlnumRemaining || this.sentAnyInTurn) {
      this.enqueueWsSend(hasAlnumRemaining ? remaining.trimStart() : '', false, this.generationId);
    }

    const gen = this.generationId;
    this.queue = this.queue.then(async () => {
      if (gen !== this.generationId || this.isClosed) return;

      // If nothing was sent in this turn (e.g., silent tool-only turn), settle immediately
      if (!this.activeContextId && !this.sentAnyInTurn && this.chunksSynthesizedInTurn === 0 && this.turnFallbackTexts.length === 0) {
        onTurnSettled?.(0);
        return;
      }

      // If WebSocket succeeded in queuing, wait for `{ type: 'done' }` from Cartesia WS
      if (this.activeContextId && this.ws && this.ws.readyState === WebSocket.OPEN) {
        if (this.turnDoneContextId === this.activeContextId) {
          this.flushOutPcmBuffer();
          const count = this.chunksSynthesizedInTurn;
          this.chunksSynthesizedInTurn = 0;
          this.sentAnyInTurn = false;
          this.activeContextId = null;
          this.turnDoneContextId = null;
          this.turnFallbackTexts = [];
          this.carryByte = null;
          this.outPcmChunks = [];
          this.outPcmBytes = 0;
          this.hasEmittedFirstChunkInTurn = false;
          if (gen === this.generationId) {
            onTurnSettled?.(count);
          }
          return;
        }
        const synthesized = await new Promise<number>((resolve) => {
          this.pendingTurnDoneResolve = resolve;
          this.pendingTurnDoneTimer = setTimeout(() => {
            this.resolvePendingTurnDone();
          }, 4000);
        });
        if (gen === this.generationId) {
          onTurnSettled?.(synthesized);
        }
      } else {
        this.flushOutPcmBuffer();
        // WS dropped before or during turn flush: run REST fallback if no chunks emitted yet
        if (this.chunksSynthesizedInTurn === 0 && this.turnFallbackTexts.length > 0) {
          const fullText = this.turnFallbackTexts.join(' ').trim();
          this.turnFallbackTexts = [];
          const ok = await this.runRestFallback(fullText, gen);
          if (!ok && gen === this.generationId) {
            this.onError?.('Cartesia WebSocket & REST synthesis unavailable');
          }
        }
        const count = this.chunksSynthesizedInTurn;
        this.chunksSynthesizedInTurn = 0;
        this.sentAnyInTurn = false;
        this.activeContextId = null;
        this.turnDoneContextId = null;
        this.turnFallbackTexts = [];
        this.carryByte = null;
        this.outPcmChunks = [];
        this.outPcmBytes = 0;
        this.hasEmittedFirstChunkInTurn = false;
        if (!this.isClosed) {
          this.ensureWsConnected().catch(() => {});
        }
        if (gen === this.generationId) {
          onTurnSettled?.(count);
        }
      }
    });
  }

  interrupt() {
    this.generationId += 1;
    const prevCtx = this.activeContextId;
    this.buffer = '';
    this.carryByte = null;
    this.outPcmChunks = [];
    this.outPcmBytes = 0;
    this.hasEmittedFirstChunkInTurn = false;
    this.turnDoneContextId = null;
    this.sentAnyInTurn = false;
    this.turnFallbackTexts = [];
    this.activeContextId = null;

    if (prevCtx && this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ context_id: prevCtx, cancel: true }));
      } catch {}
    }

    if (this.pendingTurnDoneResolve) {
      this.resolvePendingTurnDone();
    } else {
      this.chunksSynthesizedInTurn = 0;
    }
    this.queue = Promise.resolve();
  }

  reset() {
    this.interrupt();
  }

  close() {
    this.isClosed = true;
    this.interrupt();
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
  }

  private enqueueWsSend(transcript: string, shouldContinue: boolean, genId: number) {
    if (transcript.trim()) {
      this.turnFallbackTexts.push(transcript.trim());
    }
    const isOpeningPacket = !this.sentAnyInTurn;
    if (!this.sentAnyInTurn) {
      this.sentAnyInTurn = true;
    }

    this.queue = this.queue.then(async () => {
      if (genId !== this.generationId || this.isClosed) return;

      const sock = await this.ensureWsConnected();
      if (genId !== this.generationId || this.isClosed) return;

      if (sock && sock.readyState === WebSocket.OPEN) {
        if (!this.activeContextId) {
          this.contextSeq += 1;
          this.turnDoneContextId = null;
          this.activeContextId = `gg-${genId}-${this.contextSeq}-${Date.now()}`;
        }
        try {
          sock.send(JSON.stringify({
            model_id: this.modelId,
            transcript,
            voice: { mode: 'id', id: this.voiceId },
            language: 'bn',
            context_id: this.activeContextId,
            output_format: {
              container: 'raw',
              encoding: 'pcm_s16le',
              sample_rate: 24000,
            },
            continue: shouldContinue,
            max_buffer_delay_ms: isOpeningPacket ? 0 : 60,
          }));
          return;
        } catch (sendErr: any) {
          console.warn('[CartesiaLiveStreamer WS] Send failed, switching turn to REST fallback:', sendErr?.message || sendErr);
        }
      }

      // REST Fallback only when WS unavailable at final flush or when no chunks yet
      if (!shouldContinue && this.turnFallbackTexts.length > 0 && this.chunksSynthesizedInTurn === 0) {
        const fullText = this.turnFallbackTexts.join(' ').trim();
        this.turnFallbackTexts = [];
        const ok = await this.runRestFallback(fullText, genId);
        if (!ok && genId === this.generationId) {
          this.onError?.('Cartesia WebSocket & REST synthesis unavailable');
        }
      }
    });
  }
}
