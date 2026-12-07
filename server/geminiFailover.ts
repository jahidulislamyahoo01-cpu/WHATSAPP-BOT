import { ThinkingLevel } from '@google/genai';

export type GeminiCooldownReason = 'rate_limit' | 'invalid_key' | 'not_found' | 'overloaded' | 'timeout' | 'error';

interface CooldownEntry {
  until: number;
  reason: GeminiCooldownReason;
  message: string;
}

interface DiscoveredModelsEntry {
  models: Set<string>;
  allModels: Set<string>;
  orderedList: string[];
  fetchedAt: number;
}

export interface QuotaPoolConfig {
  poolId: string;
  rpmLimit: number;
  softRpm: number;
  tpmLimit: number;
  softTpm: number;
  rpdLimit: number;
  softRpd: number;
}

interface UsageSample {
  ts: number;
  tokens: number;
  countAsRequest?: boolean;
}

export interface DailyPoolUsageEntry {
  datePT: string;
  requests: number;
  tokens: number;
  errors429: number;
  exhaustedToday?: boolean;
}

export interface KeyModelQuotaRow {
  model: string;
  poolId: string;
  role: string;
  rpmUsed: number;
  rpmLimit: number;
  rpmRemaining: number;
  tpmUsed: number;
  tpmLimit: number;
  tpmRemaining: number;
  rpdUsed: number;
  rpdLimit: number;
  rpdRemaining: number;
  dailyTokensUsed: number;
  errors429Today: number;
  utilizationPct: number;
  ewmaLatencyMs: number;
  cooldownRemainingSec: number;
  status: 'ready' | 'near_limit' | 'cooling' | 'rpd_full' | 'unavailable';
}

// Shared in-memory cooldown state across customer chat, admin agent, audio transcription, and live voice
const keyCooldowns = new Map<string, CooldownEntry>(); // key: maskedKey
const keyModelCooldowns = new Map<string, CooldownEntry>(); // key: `${maskedKey}::${model}`
const modelCooldowns = new Map<string, CooldownEntry>(); // key: model (global stall/503 circuit-breaker)
const modelFailureBurst = new Map<string, number[]>(); // timestamps of recent 503/timeout per model
const modelLatencyEwma = new Map<string, number>(); // live EWMA latency (ms) per model

// 60-second sliding-window RPM & TPM tracker per `${maskedKey}::${poolId}` and globally per `maskedKey`
const keyPoolUsageWindow = new Map<string, UsageSample[]>();
const keyGlobalUsageWindow = new Map<string, UsageSample[]>();
// Daily RPD & Token ledger per `${maskedKey}::${poolId}` (resets at Midnight Pacific Time matching Google AI Studio)
const keyPoolDailyUsage = new Map<string, DailyPoolUsageEntry>();
const modeModelCursor = new Map<string, number>();
const USAGE_WINDOW_MS = 60_000;

export function getCurrentQuotaDatePT(): string {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

// Per-key discovered models cache from /v1beta/models (30 min TTL)
const keyModelsCache = new Map<string, DiscoveredModelsEntry>();
const inflightDiscovery = new Map<string, Promise<DiscoveredModelsEntry | null>>();
const MODEL_DISCOVERY_TTL_MS = 30 * 60_000;

const COOLDOWN_MS: Record<GeminiCooldownReason, number> = {
  rate_limit: 65_000,   // 65s cooldown when a key hits 429/quota on a model
  invalid_key: 900_000, // 15m cooldown when an API key is invalid/rejected
  not_found: 1800_000,  // 30m cooldown when a model isn't available on that key
  overloaded: 22_000,   // 22s cooldown when 503/high demand hits
  timeout: 30_000,      // 30s cooldown when a model times out/stalls
  error: 12_000,        // 12s brief backoff for transient unknown errors
};

export function recordModelLatency(modelName: string, latencyMs: number, ok: boolean): void {
  if (!modelName || !Number.isFinite(latencyMs)) return;
  const sample = ok ? Math.max(200, latencyMs) : Math.max(9000, latencyMs + 3000);
  const prev = modelLatencyEwma.get(modelName);
  const next = prev !== undefined ? Math.round(prev * 0.6 + sample * 0.4) : Math.round(sample);
  modelLatencyEwma.set(modelName, next);
}

export function getModelLatencyEwma(modelName: string): number {
  const existing = modelLatencyEwma.get(modelName);
  if (existing !== undefined) return existing;
  // Sensible initial priors: lite models ~2.2s, heavier flash/hydrogen ~4.5s
  if (/flash-lite/i.test(modelName)) return 2200;
  if (/gemma-4-26b/i.test(modelName)) return 3000;
  if (/gemma-4-31b/i.test(modelName)) return 3600;
  return 4500;
}

/**
 * Map a model name to its real Google AI Studio Free-Tier quota pool & soft headroom limits (RPM, TPM, RPD).
 */
export function getQuotaPoolInfo(modelName: string): QuotaPoolConfig {
  const m = String(modelName || '').trim().toLowerCase();

  if (m.includes('gemma-4-31b')) {
    return { poolId: 'pool:gemma-4-31b', rpmLimit: 30, softRpm: 24, tpmLimit: 16_000, softTpm: 13_500, rpdLimit: 14_400, softRpd: 12_000 };
  }
  if (m.includes('gemma-4-26b')) {
    return { poolId: 'pool:gemma-4-26b', rpmLimit: 30, softRpm: 24, tpmLimit: 16_000, softTpm: 13_500, rpdLimit: 14_400, softRpd: 12_000 };
  }
  if (m.includes('3.5-flash-lite')) {
    return { poolId: 'pool:3.5-flash-lite', rpmLimit: 15, softRpm: 12, tpmLimit: 250_000, softTpm: 210_000, rpdLimit: 500, softRpd: 450 };
  }
  if (m.includes('3.1-flash-lite') || m === 'gemini-flash-lite-latest') {
    return { poolId: 'pool:3.1-flash-lite', rpmLimit: 15, softRpm: 12, tpmLimit: 250_000, softTpm: 210_000, rpdLimit: 500, softRpd: 450 };
  }
  if (m.includes('3.5-flash')) {
    return { poolId: 'pool:3.5-flash', rpmLimit: 10, softRpm: 8, tpmLimit: 250_000, softTpm: 210_000, rpdLimit: 250, softRpd: 225 };
  }
  if (m.includes('3.6-flash')) {
    return { poolId: 'pool:3.6-flash', rpmLimit: 5, softRpm: 4, tpmLimit: 250_000, softTpm: 210_000, rpdLimit: 250, softRpd: 225 };
  }
  if (m.includes('3.7-flash')) {
    return { poolId: 'pool:3.7-flash', rpmLimit: 5, softRpm: 4, tpmLimit: 250_000, softTpm: 210_000, rpdLimit: 250, softRpd: 225 };
  }
  if (m.includes('3.8-flash')) {
    return { poolId: 'pool:3.8-flash', rpmLimit: 5, softRpm: 4, tpmLimit: 250_000, softTpm: 210_000, rpdLimit: 250, softRpd: 225 };
  }
  if (m.includes('3-flash') || m === 'gemini-flash-latest') {
    return { poolId: 'pool:3-flash', rpmLimit: 5, softRpm: 4, tpmLimit: 250_000, softTpm: 210_000, rpdLimit: 250, softRpd: 225 };
  }
  if (m.includes('4-hydrogen')) {
    return { poolId: 'pool:4-hydrogen', rpmLimit: 5, softRpm: 4, tpmLimit: 250_000, softTpm: 210_000, rpdLimit: 250, softRpd: 225 };
  }
  if (m.includes('3.5-transcribe')) {
    return { poolId: 'pool:3.5-transcribe', rpmLimit: 3, softRpm: 3, tpmLimit: 10_000, softTpm: 8_500, rpdLimit: 250, softRpd: 225 };
  }
  if (m.includes('native-audio')) {
    return { poolId: 'pool:native-audio-live', rpmLimit: 9999, softRpm: 9999, tpmLimit: 1_000_000, softTpm: 850_000, rpdLimit: 9999, softRpd: 9999 };
  }
  if (m.includes('live')) {
    return { poolId: `pool:${m}`, rpmLimit: 9999, softRpm: 9999, tpmLimit: 65_000, softTpm: 55_000, rpdLimit: 9999, softRpd: 9999 };
  }

  return { poolId: `pool:${m || 'default'}`, rpmLimit: 5, softRpm: 4, tpmLimit: 250_000, softTpm: 200_000, rpdLimit: 250, softRpd: 225 };
}

export function estimateRequestTokens(contents: unknown, systemInstruction?: string): number {
  let chars = systemInstruction ? systemInstruction.length : 0;
  try {
    if (typeof contents === 'string') {
      chars += contents.length;
    } else if (Array.isArray(contents)) {
      for (const item of contents) {
        if (typeof item === 'string') {
          chars += item.length;
        } else if (item && typeof item === 'object') {
          const parts = Array.isArray((item as any).parts) ? (item as any).parts : [];
          for (const p of parts) {
            if (typeof p?.text === 'string') chars += p.text.length;
            else if (p?.inlineData?.data) chars += 600;
          }
        }
      }
    }
  } catch {
    chars += 1000;
  }
  return Math.max(50, Math.ceil(chars / 3.2));
}

function pruneAndGetSamples(map: Map<string, UsageSample[]>, bucketKey: string, now = Date.now()): UsageSample[] {
  const existing = map.get(bucketKey);
  if (!existing || existing.length === 0) return [];
  const cutoff = now - USAGE_WINDOW_MS;
  const active = existing.filter((s) => s.ts > cutoff);
  if (active.length === 0) {
    map.delete(bucketKey);
    return [];
  }
  if (active.length !== existing.length) {
    map.set(bucketKey, active);
  }
  return active;
}

function getOrInitDailyBucket(maskedKey: string, poolId: string): DailyPoolUsageEntry {
  const todayPT = getCurrentQuotaDatePT();
  const bucketKey = `${maskedKey}::${poolId}`;
  const existing = keyPoolDailyUsage.get(bucketKey);
  if (existing && existing.datePT === todayPT) {
    return existing;
  }
  const fresh: DailyPoolUsageEntry = {
    datePT: todayPT,
    requests: 0,
    tokens: 0,
    errors429: 0,
    exhaustedToday: false,
  };
  keyPoolDailyUsage.set(bucketKey, fresh);
  return fresh;
}

export function hydrateDailyKeyPoolQuota(snapshot?: {
  quotaDatePT?: string;
  entries?: Record<string, DailyPoolUsageEntry>;
}): void {
  if (!snapshot || typeof snapshot !== 'object') return;
  const todayPT = getCurrentQuotaDatePT();
  if (snapshot.quotaDatePT !== todayPT || !snapshot.entries || typeof snapshot.entries !== 'object') {
    return;
  }
  for (const [bucketKey, val] of Object.entries(snapshot.entries)) {
    if (!val || typeof val !== 'object') continue;
    keyPoolDailyUsage.set(bucketKey, {
      datePT: todayPT,
      requests: Math.max(0, Number(val.requests || 0)),
      tokens: Math.max(0, Number(val.tokens || 0)),
      errors429: Math.max(0, Number(val.errors429 || 0)),
      exhaustedToday: Boolean(val.exhaustedToday),
    });
  }
}

export function exportDailyKeyPoolQuotaSnapshot(): {
  quotaDatePT: string;
  entries: Record<string, DailyPoolUsageEntry>;
} {
  const todayPT = getCurrentQuotaDatePT();
  const entries: Record<string, DailyPoolUsageEntry> = {};
  for (const [k, v] of keyPoolDailyUsage.entries()) {
    if (v.datePT === todayPT) {
      entries[k] = { ...v };
    } else {
      keyPoolDailyUsage.delete(k);
    }
  }
  return { quotaDatePT: todayPT, entries };
}

export function recordKeyModelUsage(
  maskedKey: string,
  modelName: string,
  tokens = 0,
  countRequest = true
): void {
  if (!maskedKey || !modelName) return;
  const pool = getQuotaPoolInfo(modelName);
  const bucketKey = `${maskedKey}::${pool.poolId}`;
  const now = Date.now();
  const tok = Math.max(0, Math.round(tokens || 0));

  if (countRequest) {
    const active = pruneAndGetSamples(keyPoolUsageWindow, bucketKey, now);
    active.push({ ts: now, tokens: tok, countAsRequest: true });
    keyPoolUsageWindow.set(bucketKey, active);

    const globalActive = pruneAndGetSamples(keyGlobalUsageWindow, maskedKey, now);
    globalActive.push({ ts: now, tokens: tok, countAsRequest: true });
    keyGlobalUsageWindow.set(maskedKey, globalActive);

    const daily = getOrInitDailyBucket(maskedKey, pool.poolId);
    daily.requests += 1;
    daily.tokens += tok;
  } else if (tok > 0) {
    // Adjust token count only (e.g. post-response actual output tokens) without double-counting RPM/RPD
    const active = pruneAndGetSamples(keyPoolUsageWindow, bucketKey, now);
    if (active.length > 0) {
      active[active.length - 1].tokens += tok;
    } else {
      active.push({ ts: now, tokens: tok, countAsRequest: false });
    }
    keyPoolUsageWindow.set(bucketKey, active);

    const daily = getOrInitDailyBucket(maskedKey, pool.poolId);
    daily.tokens += tok;
  }
}

export function getKeyGlobalRpm(maskedKey: string): number {
  if (!maskedKey) return 0;
  return pruneAndGetSamples(keyGlobalUsageWindow, maskedKey).filter((s) => s.countAsRequest !== false).length;
}

export function getKeyModelWindowStats(
  maskedKey: string,
  modelName: string,
  estimatedNextTokens = 0
): {
  rpm: number;
  tpm: number;
  rpd: number;
  dailyTokens: number;
  errors429Today: number;
  softRpm: number;
  softTpm: number;
  softRpd: number;
  rpmLimit: number;
  tpmLimit: number;
  rpdLimit: number;
  nearRpm: boolean;
  nearTpm: boolean;
  nearRpd: boolean;
  rpdExhausted: boolean;
  utilizationRatio: number;
} {
  const pool = getQuotaPoolInfo(modelName);
  const bucketKey = `${maskedKey}::${pool.poolId}`;
  const active = pruneAndGetSamples(keyPoolUsageWindow, bucketKey);
  let rpm = 0;
  let tpm = 0;
  for (const s of active) {
    if (s.countAsRequest !== false) rpm += 1;
    tpm += s.tokens;
  }

  const daily = getOrInitDailyBucket(maskedKey, pool.poolId);
  const rpd = daily.requests;
  const rpdExhausted = Boolean(daily.exhaustedToday) || rpd >= pool.rpdLimit;

  const nearRpm = rpm >= pool.softRpm;
  const nearTpm = tpm + estimatedNextTokens > pool.softTpm;
  const nearRpd = rpd >= pool.softRpd;
  const rpmRatio = rpm / Math.max(1, pool.softRpm);
  const tpmRatio = tpm / Math.max(1, pool.softTpm);
  const rpdRatio = rpd / Math.max(1, pool.softRpd);

  return {
    rpm,
    tpm,
    rpd,
    dailyTokens: daily.tokens,
    errors429Today: daily.errors429,
    softRpm: pool.softRpm,
    softTpm: pool.softTpm,
    softRpd: pool.softRpd,
    rpmLimit: pool.rpmLimit,
    tpmLimit: pool.tpmLimit,
    rpdLimit: pool.rpdLimit,
    nearRpm,
    nearTpm,
    nearRpd,
    rpdExhausted,
    utilizationRatio: Math.max(rpmRatio, tpmRatio, rpdRatio),
  };
}

export function isGemmaModel(modelName: string): boolean {
  return /^gemma-/i.test(String(modelName || '').trim());
}

export function classifyGeminiError(errMsg: string): GeminiCooldownReason {
  const msg = String(errMsg || '');
  if (/Timeout|AbortError|aborted|ETIMEDOUT|ECONNRESET|EAI_AGAIN|fetch failed/i.test(msg)) return 'timeout';
  if (/API_KEY_INVALID|API key not valid|API key expired|\b403\b|PERMISSION_DENIED|invalid api key|CONSUMER_SUSPENDED/i.test(msg)) return 'invalid_key';
  if (/\b429\b|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg)) return 'rate_limit';
  if (/\b404\b|NOT_FOUND|not found|no longer available|not supported|INVALID_ARGUMENT.*model/i.test(msg)) return 'not_found';
  if (/\b503\b|\b500\b|\b502\b|\b504\b|INTERNAL|UNAVAILABLE|high demand|overloaded/i.test(msg)) return 'overloaded';
  return 'error';
}

export function seedDiscoveredModels(maskedKey: string, listedModels: string[]): void {
  if (!maskedKey || !Array.isArray(listedModels) || listedModels.length === 0) return;
  const cleaned = listedModels
    .map((m) => String(m || '').replace(/^models\//, '').trim())
    .filter(Boolean);
  if (cleaned.length === 0) return;
  const textOnly = cleaned.filter(
    (name) => !/embedding|imagen|veo|tts|transcribe|native-audio|live|aqa|robotics|computer-use|image/i.test(name)
  );
  keyModelsCache.set(maskedKey, {
    models: new Set(textOnly.length > 0 ? textOnly : cleaned),
    allModels: new Set(cleaned),
    orderedList: textOnly.length > 0 ? textOnly : cleaned,
    fetchedAt: Date.now(),
  });
}

export async function discoverModelsForKey(rawKey: string, maskedKey: string): Promise<DiscoveredModelsEntry | null> {
  if (!rawKey || !maskedKey) return null;
  const cached = keyModelsCache.get(maskedKey);
  if (cached && Date.now() - cached.fetchedAt < MODEL_DISCOVERY_TTL_MS) {
    return cached;
  }
  const existingPromise = inflightDiscovery.get(maskedKey);
  if (existingPromise) return existingPromise;

  const p = (async (): Promise<DiscoveredModelsEntry | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(rawKey)}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      const data = (await res.json()) as any;
      if (Array.isArray(data?.models)) {
        const allNames = data.models
          .map((m: any) => String(m?.name || '').replace(/^models\//, '').trim())
          .filter(Boolean);

        const generateTextModels = data.models
          .filter((m: any) => {
            const name = String(m?.name || '').replace(/^models\//, '');
            const methods: string[] = Array.isArray(m?.supportedGenerationMethods)
              ? m.supportedGenerationMethods
              : [];
            if (methods.length > 0 && !methods.includes('generateContent')) return false;
            if (/embedding|imagen|veo|tts|transcribe|native-audio|live|aqa|robotics|computer-use|image/i.test(name)) {
              return false;
            }
            return Boolean(name);
          })
          .map((m: any) => String(m.name).replace(/^models\//, ''));

        const entry: DiscoveredModelsEntry = {
          models: new Set(generateTextModels),
          allModels: new Set(allNames),
          orderedList: generateTextModels,
          fetchedAt: Date.now(),
        };
        keyModelsCache.set(maskedKey, entry);
        return entry;
      }
      if (data?.error) {
        const reason = classifyGeminiError(String(data.error.message || ''));
        if (reason === 'invalid_key') {
          markGeminiFailureCooldown(maskedKey, '*', String(data.error.message || 'Invalid API key'));
        }
      }
    } catch {
      clearTimeout(timer);
    } finally {
      inflightDiscovery.delete(maskedKey);
    }
    return null;
  })();

  inflightDiscovery.set(maskedKey, p);
  return p;
}

export async function warmUpGeminiModelDiscovery<T extends { rawKey: string; maskedKey: string }>(
  keysMeta: T[]
): Promise<void> {
  if (!Array.isArray(keysMeta) || keysMeta.length === 0) return;
  const slice = keysMeta.slice(0, 50);
  const now = Date.now();
  const cachedReadyCount = slice.filter((k) => {
    const entry = keyModelsCache.get(k.maskedKey);
    return entry && now - entry.fetchedAt < MODEL_DISCOVERY_TTL_MS;
  }).length;

  if (cachedReadyCount >= 1) {
    const uncached = slice.filter((k) => {
      const entry = keyModelsCache.get(k.maskedKey);
      return !entry || now - entry.fetchedAt >= MODEL_DISCOVERY_TTL_MS;
    });
    if (uncached.length > 0) {
      Promise.allSettled(uncached.map((k) => discoverModelsForKey(k.rawKey, k.maskedKey))).catch(() => {});
    }
    return;
  }

  await Promise.race([
    Promise.allSettled(slice.map((k) => discoverModelsForKey(k.rawKey, k.maskedKey))),
    new Promise((resolve) => setTimeout(resolve, 1200)),
  ]);
}

export function isModelSupportedByKeyCache(maskedKey: string, modelName: string): boolean {
  const cached = keyModelsCache.get(maskedKey);
  if (!cached || (cached.models.size === 0 && cached.allModels.size === 0)) return true;
  if (cached.allModels.has(modelName) || cached.models.has(modelName)) return true;
  if (/live|native-audio|transcribe/i.test(modelName)) return true;
  return false;
}

export function markGeminiFailureCooldown(
  maskedKey: string,
  model: string,
  errMsg: string,
  latencyMs = 9500
): GeminiCooldownReason {
  const reason = classifyGeminiError(errMsg);
  const now = Date.now();
  let duration = COOLDOWN_MS[reason] || 12_000;

  if (reason === 'rate_limit' && model && model !== '*') {
    const pool = getQuotaPoolInfo(model);
    const daily = getOrInitDailyBucket(maskedKey, pool.poolId);
    daily.errors429 += 1;
    // Detect daily RPD exhaustion vs per-minute RPM/TPM 429
    if (/PerDay|RPD|requests per day|daily/i.test(errMsg)) {
      daily.exhaustedToday = true;
      daily.requests = Math.max(daily.requests, pool.rpdLimit);
      duration = 4 * 3600_000; // Cool down for 4h (or until PT date rolls over)
    }
  }

  const entry: CooldownEntry = {
    until: now + duration,
    reason,
    message: String(errMsg || '').slice(0, 140),
  };

  if (reason === 'invalid_key') {
    keyCooldowns.set(maskedKey, entry);
  } else {
    keyModelCooldowns.set(`${maskedKey}::${model}`, entry);
  }

  // Update model latency EWMA on timeout/overload so slow models drop down automatically
  if (reason === 'timeout' || reason === 'overloaded') {
    recordModelLatency(model, latencyMs, false);
  }

  // Global model stall / overload circuit-breaker:
  // If a model times out OR gets 2+ 503 high-demand errors within 25s across keys,
  // temporarily cool down the whole model for 25s so we don't burn 7 keys x 8.5s on a hung backend.
  if (model && model !== '*') {
    if (reason === 'timeout') {
      modelCooldowns.set(model, {
        until: now + 28_000,
        reason,
        message: entry.message,
      });
    } else if (reason === 'overloaded') {
      // Google 503 "high demand" is model-wide across all keys; cool immediately for 18s
      modelCooldowns.set(model, {
        until: now + 18_000,
        reason,
        message: entry.message,
      });
    } else if (reason === 'not_found') {
      // If 2+ keys confirm 404, globally skip for 30m
      const recent = (modelFailureBurst.get(`404:${model}`) || []).filter((ts) => now - ts < 60_000);
      recent.push(now);
      modelFailureBurst.set(`404:${model}`, recent);
      if (recent.length >= 2) {
        modelCooldowns.set(model, {
          until: now + 1800_000,
          reason,
          message: entry.message,
        });
      }
    }
  }

  return reason;
}

export function clearGeminiSuccessCooldown(maskedKey: string, model: string, latencyMs?: number): void {
  keyCooldowns.delete(maskedKey);
  keyModelCooldowns.delete(`${maskedKey}::${model}`);
  modelCooldowns.delete(model);
  modelFailureBurst.delete(model);
  if (typeof latencyMs === 'number' && latencyMs > 0) {
    recordModelLatency(model, latencyMs, true);
  }
}

export function isModelGloballyCooling(model: string): boolean {
  const mEntry = modelCooldowns.get(model);
  if (!mEntry) return false;
  if (mEntry.until <= Date.now()) {
    modelCooldowns.delete(model);
    return false;
  }
  return true;
}

export function getCooldownRemainingMs(maskedKey: string, model: string): number {
  const now = Date.now();
  const kEntry = keyCooldowns.get(maskedKey);
  if (kEntry && kEntry.until > now) return kEntry.until - now;

  const mEntry = modelCooldowns.get(model);
  if (mEntry && mEntry.until > now) return mEntry.until - now;

  const kmEntry = keyModelCooldowns.get(`${maskedKey}::${model}`);
  if (kmEntry && kmEntry.until > now) return kmEntry.until - now;

  return 0;
}

/**
 * Select candidate keys for a given model using equal-spread load balancing across ALL keys.
 */
export function selectKeysForModel<T extends { maskedKey: string }>(
  keysMeta: T[],
  model: string,
  startIndex: number,
  maxCandidates: number = 50,
  estimatedTokens: number = 0
): Array<{ keyMeta: T; originalIndex: number; inCooldown: boolean }> {
  const total = keysMeta.length;
  if (total === 0) return [];

  // If the whole model is stalled/503-cooling, don't waste 7 keys probing it unless called in recovery pass
  const globalModelCool = isModelGloballyCooling(model);

  const freshHealthy: Array<{ keyMeta: T; originalIndex: number; inCooldown: boolean; util: number; rpdRatio: number; globalRpm: number; order: number }> = [];
  const nearLimitHealthy: Array<{ keyMeta: T; originalIndex: number; inCooldown: boolean; util: number; rpdRatio: number; globalRpm: number; order: number }> = [];
  const cooling: Array<{ keyMeta: T; originalIndex: number; remMs: number }> = [];

  for (let offset = 0; offset < total; offset++) {
    const idx = (startIndex + offset) % total;
    const km = keysMeta[idx];

    if (!isModelSupportedByKeyCache(km.maskedKey, model)) {
      continue;
    }

    const stats = getKeyModelWindowStats(km.maskedKey, model, estimatedTokens);
    const remMs = getCooldownRemainingMs(km.maskedKey, model);

    if (remMs <= 0 && !globalModelCool && !stats.rpdExhausted) {
      const globalRpm = getKeyGlobalRpm(km.maskedKey);
      const rpdRatio = stats.rpd / Math.max(1, stats.rpdLimit);
      if (stats.nearRpm || stats.nearTpm || stats.nearRpd) {
        nearLimitHealthy.push({
          keyMeta: km,
          originalIndex: idx,
          inCooldown: false,
          util: stats.utilizationRatio,
          rpdRatio,
          globalRpm,
          order: offset,
        });
      } else {
        freshHealthy.push({
          keyMeta: km,
          originalIndex: idx,
          inCooldown: false,
          util: stats.utilizationRatio,
          rpdRatio,
          globalRpm,
          order: offset,
        });
      }
    } else {
      const kEntry = keyCooldowns.get(km.maskedKey);
      const kmEntry = keyModelCooldowns.get(`${km.maskedKey}::${model}`);
      const mEntry = modelCooldowns.get(model);
      const isPermanentSkip =
        kEntry?.reason === 'invalid_key' ||
        kmEntry?.reason === 'not_found' ||
        mEntry?.reason === 'not_found' ||
        stats.rpdExhausted;
      if (!isPermanentSkip) {
        cooling.push({ keyMeta: km, originalIndex: idx, remMs: remMs || 15_000 });
      }
    }
  }

  if (freshHealthy.length > 0 || nearLimitHealthy.length > 0) {
    const sortFn = (a: typeof freshHealthy[number], b: typeof freshHealthy[number]) => {
      if (Math.abs(a.util - b.util) > 0.05) return a.util - b.util;
      if (Math.abs(a.rpdRatio - b.rpdRatio) > 0.05) return a.rpdRatio - b.rpdRatio;
      if (a.globalRpm !== b.globalRpm) return a.globalRpm - b.globalRpm;
      return a.order - b.order;
    };
    freshHealthy.sort(sortFn);
    nearLimitHealthy.sort(sortFn);
    return [...freshHealthy, ...nearLimitHealthy]
      .slice(0, maxCandidates)
      .map(({ keyMeta, originalIndex, inCooldown }) => ({ keyMeta, originalIndex, inCooldown }));
  }

  if (globalModelCool) {
    return [];
  }

  if (cooling.length > 0) {
    cooling.sort((a, b) => a.remMs - b.remMs);
    return cooling.slice(0, Math.min(3, cooling.length)).map((c) => ({
      keyMeta: c.keyMeta,
      originalIndex: c.originalIndex,
      inCooldown: true,
    }));
  }

  return [];
}

/**
 * Evenly distribute load across ALL fast & healthy candidate models using live RPM, TPM, RPD & EWMA latency:
 */
export function getPrioritizedCandidateModels<T extends { maskedKey: string }>(
  keysMeta: T[],
  baseModels: Array<{ name: string; timeoutMs: number }>,
  mode: 'chat' | 'agent' | 'transcribe' | 'light_json' = 'chat',
  estimatedTokens: number = 0
): Array<{ name: string; timeoutMs: number }> {
  const result = [...baseModels];
  const seen = new Set(result.map((m) => m.name));
  const seenPools = new Set(result.map((m) => getQuotaPoolInfo(m.name).poolId));

  const allDiscovered = new Set<string>();
  for (const k of keysMeta) {
    const entry = keyModelsCache.get(k.maskedKey);
    if (entry) {
      for (const m of entry.orderedList) allDiscovered.add(m);
    }
  }

  // Skip deprecated 2.5-flash & 2.5-flash-lite (return 404 on newer keys) + 0/0 / non-standard models
  const skipPattern = /gemini-1\.|gemini-2\.|thinking|pro|carbon|neon|argon|tts|image|audio|live|exp|omni|nano-banana|lyria|antigravity|deep-research/i;
  for (const m of allDiscovered) {
    if (seen.has(m) || skipPattern.test(m)) continue;
    const poolId = getQuotaPoolInfo(m).poolId;
    if (seenPools.has(poolId)) continue;
    if (/flash|hydrogen/i.test(m)) {
      seen.add(m);
      seenPools.add(poolId);
      result.push({ name: m, timeoutMs: mode === 'agent' ? 7500 : 5200 });
    }
  }

  const filtered = result.filter((m) => {
    if (isGemmaModel(m.name) && estimatedTokens > 13_500) {
      return false;
    }
    return true;
  });

  if (keysMeta.length === 0 || filtered.length === 0) return filtered;

  const cursor = modeModelCursor.get(mode) || 0;
  modeModelCursor.set(mode, (cursor + 1) % Math.max(1, filtered.length));

  const len = filtered.length;
  const scored = filtered.map((m, baseIdx) => {
    const globalCooling = isModelGloballyCooling(m.name);
    const ewma = getModelLatencyEwma(m.name);
    const isSlow = ewma > 6000;

    let hasFreshKey = false;
    let hasAnyNonCoolingKey = false;
    let sumUtil = 0;
    let healthyCount = 0;
    let minUtil = 999;

    if (!globalCooling) {
      for (const k of keysMeta) {
        if (!isModelSupportedByKeyCache(k.maskedKey, m.name)) continue;
        const remMs = getCooldownRemainingMs(k.maskedKey, m.name);
        if (remMs > 0) continue;
        const stats = getKeyModelWindowStats(k.maskedKey, m.name, estimatedTokens);
        if (stats.rpdExhausted) continue;
        hasAnyNonCoolingKey = true;
        healthyCount++;
        sumUtil += stats.utilizationRatio;
        if (!stats.nearRpm && !stats.nearTpm && !stats.nearRpd) {
          hasFreshKey = true;
        }
        if (stats.utilizationRatio < minUtil) {
          minUtil = stats.utilizationRatio;
        }
      }
    }

    const avgUtil = healthyCount > 0 ? sumUtil / healthyCount : 999;
    // Quantize utilization into headroom buckets so 1% usage on a fast Lite model NEVER pushes it behind slow/503 preview models!
    const utilBand = avgUtil < 0.35 ? 0 : avgUtil < 0.7 ? 1 : 2;
    // Tier 0: Fast + fresh keys; Tier 1: Slow but healthy; Tier 2: Near-limit; Tier 3: Cooling/stalled/RPD-full
    let tier = 3;
    if (!globalCooling && hasFreshKey && !isSlow) tier = 0;
    else if (!globalCooling && hasFreshKey && isSlow) tier = 1;
    else if (!globalCooling && hasAnyNonCoolingKey) tier = 2;

    const rotatedIdx = (baseIdx - (cursor % len) + len) % len;
    return { m, baseIdx, rotatedIdx, tier, utilBand, avgUtil, minUtil, ewma };
  });

  scored.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.utilBand !== b.utilBand) return a.utilBand - b.utilBand;
    // Within healthy headroom (<35%), strongly prefer genuinely fast models (e.g. ~2s Lite vs ~4.5s Flash)
    if (Math.abs(a.ewma - b.ewma) > 900) return a.ewma - b.ewma;
    if (a.utilBand > 0 && Math.abs(a.avgUtil - b.avgUtil) > 0.05) return a.avgUtil - b.avgUtil;
    return a.rotatedIdx - b.rotatedIdx;
  });

  return scored.map((s) => s.m);
}

/**
 * Build live per-key × per-model RPM / TPM / RPD quota ledger for Admin API Health Dashboard & diagnostics.
 */
export function getQuotaMatrixForKeys<T extends { maskedKey: string }>(
  keysMeta: T[],
  configuredModels: Array<{ model: string; role: string }>
): Record<string, KeyModelQuotaRow[]> {
  const out: Record<string, KeyModelQuotaRow[]> = {};
  for (const km of keysMeta) {
    const rows: KeyModelQuotaRow[] = [];
    for (const cfg of configuredModels) {
      const pool = getQuotaPoolInfo(cfg.model);
      const stats = getKeyModelWindowStats(km.maskedKey, cfg.model, 0);
      const remMs = getCooldownRemainingMs(km.maskedKey, cfg.model);
      const supported = isModelSupportedByKeyCache(km.maskedKey, cfg.model);

      let status: KeyModelQuotaRow['status'] = 'ready';
      if (!supported) status = 'unavailable';
      else if (stats.rpdExhausted) status = 'rpd_full';
      else if (remMs > 0) status = 'cooling';
      else if (stats.nearRpm || stats.nearTpm || stats.nearRpd) status = 'near_limit';

      const utilizationPct = Math.min(
        100,
        Math.round(
          Math.max(
            stats.rpm / Math.max(1, stats.rpmLimit),
            stats.tpm / Math.max(1, stats.tpmLimit),
            stats.rpd / Math.max(1, stats.rpdLimit)
          ) * 100
        )
      );

      rows.push({
        model: cfg.model,
        poolId: pool.poolId,
        role: cfg.role,
        rpmUsed: stats.rpm,
        rpmLimit: stats.rpmLimit,
        rpmRemaining: Math.max(0, stats.rpmLimit - stats.rpm),
        tpmUsed: stats.tpm,
        tpmLimit: stats.tpmLimit,
        tpmRemaining: Math.max(0, stats.tpmLimit - stats.tpm),
        rpdUsed: stats.rpd,
        rpdLimit: stats.rpdLimit,
        rpdRemaining: Math.max(0, stats.rpdLimit - stats.rpd),
        dailyTokensUsed: stats.dailyTokens,
        errors429Today: stats.errors429Today,
        utilizationPct,
        ewmaLatencyMs: getModelLatencyEwma(cfg.model),
        cooldownRemainingSec: remMs > 0 ? Math.ceil(remMs / 1000) : 0,
        status,
      });
    }
    out[km.maskedKey] = rows;
  }
  return out;
}

// Exponential moving average TTFT (ms) per model observed during live voice cascade turns
const voiceModelTtftEwma = new Map<string, number>();

export function recordVoiceModelTtft(modelName: string, ttftMs: number): void {
  if (!modelName || !Number.isFinite(ttftMs) || ttftMs <= 0) return;
  const prev = voiceModelTtftEwma.get(modelName);
  voiceModelTtftEwma.set(modelName, prev ? Math.round(prev * 0.65 + ttftMs * 0.35) : Math.round(ttftMs));
}

export function getVoiceOptimizedCandidateModels<T extends { maskedKey: string }>(
  keysMeta: T[],
  baseModels: Array<{ name: string; timeoutMs: number }>
): Array<{ name: string; timeoutMs: number }> {
  const candidates = getPrioritizedCandidateModels(keysMeta, baseModels, 'chat').map((m) => ({
    ...m,
    timeoutMs: Math.min(m.timeoutMs, 4800),
  }));

  if (voiceModelTtftEwma.size === 0) {
    return candidates;
  }

  return candidates.sort((a, b) => {
    const ta = voiceModelTtftEwma.get(a.name);
    const tb = voiceModelTtftEwma.get(b.name);
    if (ta !== undefined && tb !== undefined && Math.abs(ta - tb) > 400) return ta - tb;
    return 0;
  });
}

/**
 * Build fast thinkingConfig per model:
 * - Gemma 4: no thinkingConfig.
 * - Gemini 4 / 3.6 / 3.7 / 3.8: ONLY ThinkingLevel.LOW (MINIMAL throws 400 on 3.7/3.8/4!).
 * - Gemini 3.1-flash-lite / 3-flash / 3.5-flash-lite: ThinkingLevel.MINIMAL for voice/light_json, LOW for chat.
 */
export function buildFastModelRequestConfig(
  modelName: string,
  baseConfig: Record<string, any>,
  mode: 'chat' | 'agent' | 'transcribe' | 'voice' | 'light_json' = 'chat',
  abortSignal?: AbortSignal,
  skipThinkingConfig: boolean = false
): Record<string, any> {
  const cfg: Record<string, any> = { ...baseConfig };

  if (abortSignal) {
    cfg.abortSignal = abortSignal;
  }

  if (isGemmaModel(modelName)) {
    delete cfg.thinkingConfig;
    return cfg;
  }

  if (modelName === 'gemini-4-hydrogen' || /gemini-4/i.test(modelName)) {
    delete cfg.temperature;
    if (!skipThinkingConfig) {
      cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    return cfg;
  }

  if (!skipThinkingConfig && !/transcribe/i.test(modelName)) {
    if (/gemini-2\.5/i.test(modelName)) {
      cfg.thinkingConfig = {
        thinkingBudget: mode === 'agent' ? 256 : 0,
      };
    } else if (/gemini-3\.(?:6|7|8)/i.test(modelName)) {
      // 3.6 / 3.7 / 3.8 reject ThinkingLevel.MINIMAL (400 INVALID_ARGUMENT)
      cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    } else if (/gemini-3/i.test(modelName)) {
      cfg.thinkingConfig = {
        thinkingLevel: mode === 'voice' || mode === 'transcribe' || mode === 'light_json'
          ? ThinkingLevel.MINIMAL
          : ThinkingLevel.LOW,
      };
    }
  }

  return cfg;
}

let liveModelRotationCursor = 0;
export function getRotatedLiveModelCandidates(baseList: string[]): string[] {
  if (!Array.isArray(baseList) || baseList.length <= 1) return baseList;
  const idx = liveModelRotationCursor % baseList.length;
  liveModelRotationCursor = (liveModelRotationCursor + 1) % baseList.length;
  return [...baseList.slice(idx), ...baseList.slice(0, idx)];
}

// High-RPM (30+30 RPM / 16K TPM) pool + Fast Flash pools for lightweight JSON/intent tasks
export const LIGHT_JSON_CANDIDATE_MODELS: Array<{ name: string; timeoutMs: number }> = [
  { name: 'gemma-4-26b-a4b-it', timeoutMs: 4800 },
  { name: 'gemma-4-31b-it', timeoutMs: 5000 },
  { name: 'gemini-3.5-flash-lite', timeoutMs: 4800 },
  { name: 'gemini-3.1-flash-lite-preview', timeoutMs: 4800 },
  { name: 'gemini-flash-lite-latest', timeoutMs: 5000 },
  { name: 'gemini-3.8-flash', timeoutMs: 5200 },
  { name: 'gemini-3.7-flash', timeoutMs: 5200 },
  { name: 'gemini-3.6-flash', timeoutMs: 5500 },
  { name: 'gemini-3-flash-preview', timeoutMs: 5500 },
  { name: 'gemini-4-hydrogen', timeoutMs: 5800 },
];

export const VOICE_CANDIDATE_MODELS: Array<{ name: string; timeoutMs: number }> = [
  { name: 'gemini-3.5-flash-lite', timeoutMs: 4000 },
  { name: 'gemini-3.1-flash-lite-preview', timeoutMs: 4000 },
  { name: 'gemini-flash-lite-latest', timeoutMs: 4200 },
  { name: 'gemini-3.8-flash', timeoutMs: 4800 },
  { name: 'gemini-3.7-flash', timeoutMs: 4800 },
  { name: 'gemini-3.6-flash', timeoutMs: 5000 },
  { name: 'gemini-3.5-flash', timeoutMs: 5000 },
  { name: 'gemini-3-flash-preview', timeoutMs: 5000 },
  { name: 'gemini-4-hydrogen', timeoutMs: 5500 },
];

// Fast-first + distinct endpoints so parallel failover sweeps all healthy pools in <10s
export const CHAT_CANDIDATE_MODELS: Array<{ name: string; timeoutMs: number }> = [
  { name: 'gemini-3.5-flash-lite', timeoutMs: 4800 },
  { name: 'gemini-3.1-flash-lite-preview', timeoutMs: 4800 },
  { name: 'gemini-flash-lite-latest', timeoutMs: 5000 },
  { name: 'gemini-3.8-flash', timeoutMs: 5200 },
  { name: 'gemini-3.7-flash', timeoutMs: 5200 },
  { name: 'gemini-3-flash-preview', timeoutMs: 5200 },
  { name: 'gemini-4-hydrogen', timeoutMs: 5500 },
  { name: 'gemini-3.6-flash', timeoutMs: 5500 },
  { name: 'gemini-3.5-flash', timeoutMs: 5500 },
  { name: 'gemma-4-26b-a4b-it', timeoutMs: 5200 },
  { name: 'gemma-4-31b-it', timeoutMs: 5500 },
];

// Admin Agent (tool calling): put fast Lite models first + compact timeouts so agent never stalls 60s
export const ADMIN_AGENT_CANDIDATE_MODELS: Array<{ name: string; timeoutMs: number }> = [
  { name: 'gemini-3.5-flash-lite', timeoutMs: 5800 },
  { name: 'gemini-3.1-flash-lite-preview', timeoutMs: 5800 },
  { name: 'gemini-flash-lite-latest', timeoutMs: 6000 },
  { name: 'gemini-3.8-flash', timeoutMs: 6500 },
  { name: 'gemini-3.7-flash', timeoutMs: 6500 },
  { name: 'gemini-3-flash-preview', timeoutMs: 6500 },
  { name: 'gemini-4-hydrogen', timeoutMs: 7000 },
  { name: 'gemini-3.6-flash', timeoutMs: 6800 },
  { name: 'gemini-3.5-flash', timeoutMs: 6800 },
];

export const AUDIO_TRANSCRIBE_CANDIDATE_MODELS: Array<{ name: string; timeoutMs: number }> = [
  { name: 'gemini-3.5-transcribe', timeoutMs: 6000 },
  { name: 'gemini-3.5-flash-lite', timeoutMs: 6500 },
  { name: 'gemini-3.1-flash-lite-preview', timeoutMs: 6500 },
  { name: 'gemini-3.8-flash', timeoutMs: 7000 },
  { name: 'gemini-3.7-flash', timeoutMs: 7000 },
  { name: 'gemini-3.6-flash', timeoutMs: 7500 },
  { name: 'gemini-3-flash-preview', timeoutMs: 7500 },
  { name: 'gemini-4-hydrogen', timeoutMs: 8500 },
];
