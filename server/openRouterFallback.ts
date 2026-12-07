/**
 * OpenRouter Free & High-Availability Fallback Engine for Gift Ghor Omni-Channel
 * Triggered automatically whenever Gemini keys are exhausted / rate-limited / timing out.
 * Reads API keys strictly from environment variables (`OPENROUTER_API_KEY`, `OPENROUTER_API_KEYS`)
 * or server-side Admin Settings (never hardcoded in source control).
 */

export interface OpenRouterKeyMeta {
  keyIndex: number;
  keyLabel: string;
  maskedKey: string;
  rawKey: string;
  source: string;
}

export interface OpenRouterChatResult {
  text: string;
  model: string;
  latencyMs: number;
  keyMeta: OpenRouterKeyMeta;
  totalTokens?: number;
}

const modelCooldownUntil = new Map<string, number>();

const TEXT_FALLBACK_MODELS: Array<{ model: string; timeoutMs: number }> = [
  { model: 'nvidia/nemotron-3.5-lightning:free', timeoutMs: 9000 },
  { model: 'openrouter/free', timeoutMs: 11000 },
  { model: 'google/gemma-4-31b-it:free', timeoutMs: 10000 },
  { model: 'google/gemma-4-26b-a4b-it:free', timeoutMs: 9000 },
  { model: 'baidu/ernie-5.5-flash-preview:free', timeoutMs: 9000 },
];

const VISION_FALLBACK_MODELS: Array<{ model: string; timeoutMs: number }> = [
  { model: 'google/gemma-4-31b-it:free', timeoutMs: 11000 },
  { model: 'google/gemma-4-26b-a4b-it:free', timeoutMs: 10000 },
  { model: 'nvidia/nemotron-3.5-super-vl:free', timeoutMs: 11000 },
  { model: 'inclusionai/ling-3.2-flash:free', timeoutMs: 10000 },
  { model: 'openrouter/free', timeoutMs: 11000 },
];

const AUDIO_FALLBACK_MODELS: Array<{ model: string; timeoutMs: number }> = [
  { model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', timeoutMs: 12000 },
];

export function getOpenRouterKeysWithMeta(extraKeys?: string): OpenRouterKeyMeta[] {
  const seen = new Map<string, OpenRouterKeyMeta>();

  const pushKey = (raw: string, source: string) => {
    const trimmed = String(raw || '')
      .trim()
      .replace(/^["'\[\]]+|["'\[\]]+$/g, '')
      .trim();
    if (!trimmed || trimmed.length < 20) return;
    if (!/^sk-or-/i.test(trimmed)) return;
    if (seen.has(trimmed)) return;
    const keyIndex = seen.size + 1;
    const maskedKey = `${trimmed.slice(0, 9)}••••${trimmed.slice(-4)}`;
    seen.set(trimmed, {
      keyIndex,
      keyLabel: `OpenRouter #${keyIndex}`,
      maskedKey,
      rawKey: trimmed,
      source,
    });
  };

  for (const [envName, val] of Object.entries(process.env)) {
    if (!val) continue;
    const upper = envName.toUpperCase();
    if (!upper.includes('OPENROUTER')) continue;
    const parts = String(val)
      .split(/[\n,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    parts.forEach((p, idx) => pushKey(p, parts.length > 1 ? `${envName}[${idx + 1}]` : envName));
  }

  if (extraKeys) {
    String(extraKeys)
      .split(/[\n,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((p, idx) => pushKey(p, `adminSettings.openrouterApiKey[${idx + 1}]`));
  }

  return Array.from(seen.values());
}

function isModelInCooldown(keyMasked: string, model: string): boolean {
  const until = modelCooldownUntil.get(`${keyMasked}::${model}`);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(`${keyMasked}::${model}`);
    return false;
  }
  return true;
}

function markModelCooldown(keyMasked: string, model: string, status: number, errMsg: string): void {
  let ttlMs = 30_000;
  if (status === 401 || status === 403 || status === 402) ttlMs = 5 * 60_000;
  else if (status === 404) ttlMs = 15 * 60_000;
  else if (status === 429 || /rate|TooManyRequests/i.test(errMsg)) ttlMs = 45_000;
  modelCooldownUntil.set(`${keyMasked}::${model}`, Date.now() + ttlMs);
}

function convertGeminiContentsToOpenRouterMessages(
  contents: any[],
  systemInstruction?: string
): { messages: any[]; hasImages: boolean } {
  const messages: any[] = [];
  let hasImages = false;

  if (systemInstruction && String(systemInstruction).trim()) {
    messages.push({ role: 'system', content: String(systemInstruction).trim() });
  }

  for (const turn of contents || []) {
    const role = turn?.role === 'model' ? 'assistant' : 'user';
    const parts = Array.isArray(turn?.parts) ? turn.parts : [];
    const contentBlocks: any[] = [];

    for (const part of parts) {
      if (part?.text && String(part.text).trim()) {
        contentBlocks.push({ type: 'text', text: String(part.text) });
      } else if (part?.inlineData?.data && part?.inlineData?.mimeType) {
        const mime = String(part.inlineData.mimeType);
        if (mime.startsWith('image/')) {
          hasImages = true;
          contentBlocks.push({
            type: 'image_url',
            image_url: { url: `data:${mime};base64,${part.inlineData.data}` },
          });
        }
      }
    }

    if (contentBlocks.length === 0) continue;
    if (contentBlocks.length === 1 && contentBlocks[0].type === 'text') {
      messages.push({ role, content: contentBlocks[0].text });
    } else {
      messages.push({ role, content: contentBlocks });
    }
  }

  return { messages, hasImages };
}

export async function callOpenRouterChatFallback(params: {
  contents: any[];
  systemInstruction?: string;
  maxTokens?: number;
  temperature?: number;
  extraKeys?: string;
  onTelemetry?: (info: {
    keyMeta: OpenRouterKeyMeta;
    model: string;
    ok: boolean;
    latencyMs: number;
    totalTokens?: number;
    error?: string;
  }) => void;
}): Promise<OpenRouterChatResult | null> {
  const keys = getOpenRouterKeysWithMeta(params.extraKeys);
  if (keys.length === 0) return null;

  const { messages, hasImages } = convertGeminiContentsToOpenRouterMessages(
    params.contents,
    params.systemInstruction
  );
  if (messages.length === 0) return null;

  const baseCandidates = hasImages ? VISION_FALLBACK_MODELS : TEXT_FALLBACK_MODELS;
  const maxOutputTokens = Math.max(Number(params.maxTokens || 800), 650);
  const temperature = typeof params.temperature === 'number' ? params.temperature : 0.7;
  const deadline = Date.now() + 24_000;

  for (const keyMeta of keys) {
    // Prefer models not currently in cooldown, then cooled-down models only as last resort
    const orderedModels = [
      ...baseCandidates.filter((m) => !isModelInCooldown(keyMeta.maskedKey, m.model)),
      ...baseCandidates.filter((m) => isModelInCooldown(keyMeta.maskedKey, m.model)),
    ];

    for (const { model, timeoutMs } of orderedModels) {
      const remaining = deadline - Date.now();
      if (remaining < 1800) return null;

      // Retry without `reasoning` field if a provider returns 400 rejecting reasoning param
      for (let attempt = 0; attempt < 2; attempt++) {
        const startMs = Date.now();
        const controller = new AbortController();
        const effectiveTimeout = Math.min(timeoutMs, Math.max(2000, deadline - Date.now()));
        const timer = setTimeout(() => controller.abort(), effectiveTimeout);

        try {
          const payload: Record<string, any> = {
            model,
            messages,
            max_tokens: maxOutputTokens,
            temperature,
          };
          if (attempt === 0) {
            payload.reasoning = { effort: 'none' };
          }

          const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${keyMeta.rawKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': 'https://ai.giftghorbd.com',
              'X-Title': 'Gift Ghor AI Support',
            },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          clearTimeout(timer);

          const rawText = await res.text();
          let parsed: any = null;
          try {
            parsed = rawText ? JSON.parse(rawText) : null;
          } catch {
            parsed = null;
          }

          const latencyMs = Date.now() - startMs;

          if (!res.ok) {
            const errMsg = String(
              parsed?.error?.metadata?.raw ||
                parsed?.error?.message ||
                `HTTP ${res.status}`
            ).slice(0, 220);

            if (attempt === 0 && res.status === 400 && /reasoning|unknown.*field|unsupported/i.test(errMsg)) {
              continue;
            }

            markModelCooldown(keyMeta.maskedKey, model, res.status, errMsg);
            params.onTelemetry?.({ keyMeta, model, ok: false, latencyMs, error: errMsg });
            console.warn(`[OpenRouter Fallback] [${model}] HTTP ${res.status} (${latencyMs}ms): ${errMsg}`);
            break;
          }

          const choiceMsg = parsed?.choices?.[0]?.message;
          const contentRaw = choiceMsg?.content;
          const cleanedText = String(contentRaw || '')
            .replace(/^(?:assistant|model|system)\s*[:\n]+\s*/i, '')
            .trim();

          if (cleanedText) {
            modelCooldownUntil.delete(`${keyMeta.maskedKey}::${model}`);
            const totalTokens = Number(parsed?.usage?.total_tokens || 0) || undefined;
            params.onTelemetry?.({ keyMeta, model, ok: true, latencyMs, totalTokens });
            console.log(`[OpenRouter Fallback] ⚡ Reply via [${model}] in ${latencyMs}ms (${keyMeta.keyLabel})`);
            return {
              text: cleanedText,
              model,
              latencyMs,
              keyMeta,
              totalTokens,
            };
          }

          // Empty content (e.g., model burned tokens in reasoning) -> retry next model
          const emptyErr = 'Empty response content';
          markModelCooldown(keyMeta.maskedKey, model, 502, emptyErr);
          params.onTelemetry?.({ keyMeta, model, ok: false, latencyMs, error: emptyErr });
          break;
        } catch (err: any) {
          clearTimeout(timer);
          const latencyMs = Date.now() - startMs;
          const errMsg = err?.name === 'AbortError'
            ? `Timeout (${model} after ${effectiveTimeout}ms)`
            : String(err?.message || err);
          markModelCooldown(keyMeta.maskedKey, model, 504, errMsg);
          params.onTelemetry?.({ keyMeta, model, ok: false, latencyMs, error: errMsg });
          console.warn(`[OpenRouter Fallback] [${model}] error (${latencyMs}ms): ${errMsg}`);
          break;
        }
      }
    }
  }

  return null;
}

export async function transcribeAudioWithOpenRouter(params: {
  audioBase64: string;
  mimeType: string;
  extraKeys?: string;
}): Promise<string> {
  const keys = getOpenRouterKeysWithMeta(params.extraKeys);
  if (keys.length === 0 || !params.audioBase64) return '';

  const lowerMime = String(params.mimeType || '').toLowerCase();
  const format = lowerMime.includes('mp3') || lowerMime.includes('mpeg')
    ? 'mp3'
    : lowerMime.includes('wav')
    ? 'wav'
    : lowerMime.includes('ogg') || lowerMime.includes('opus')
    ? 'ogg'
    : lowerMime.includes('aac')
    ? 'aac'
    : lowerMime.includes('mp4') || lowerMime.includes('m4a')
    ? 'mp4'
    : 'webm';

  for (const keyMeta of keys) {
    for (const { model, timeoutMs } of AUDIO_FALLBACK_MODELS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${keyMeta.rawKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://ai.giftghorbd.com',
            'X-Title': 'Gift Ghor AI Audio Transcribe',
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: 'user',
                content: [
                  {
                    type: 'text',
                    text: 'Transcribe this Bangladeshi customer audio word-for-word in Bengali script or Banglish cleanly. Output ONLY the exact transcribed text with zero preamble.',
                  },
                  {
                    type: 'input_audio',
                    input_audio: {
                      data: params.audioBase64,
                      format,
                    },
                  },
                ],
              },
            ],
            max_tokens: 300,
            temperature: 0.1,
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        const parsed = await res.json().catch(() => null);
        const text = String(parsed?.choices?.[0]?.message?.content || '').trim();
        if (text) {
          console.log(`[OpenRouter Audio] Transcribed via [${model}]`);
          return text;
        }
      } catch {
        clearTimeout(timer);
      }
    }
  }
  return '';
}
