import { Content, FunctionDeclaration, GoogleGenAI, Part } from '@google/genai';
import { CartesiaLiveStreamer } from './cartesiaVoiceService.js';
import {
  AUDIO_TRANSCRIBE_CANDIDATE_MODELS,
  VOICE_CANDIDATE_MODELS,
  buildFastModelRequestConfig,
  clearGeminiSuccessCooldown,
  estimateRequestTokens,
  getPrioritizedCandidateModels,
  getVoiceOptimizedCandidateModels,
  markGeminiFailureCooldown,
  recordKeyModelUsage,
  recordVoiceModelTtft,
  selectKeysForModel,
  warmUpGeminiModelDiscovery,
} from './geminiFailover.js';
import {
  buildPromptInjectionRefusalReply,
  detectCustomerPromptInjectionAttempt,
  redactSensitiveDataFromAiReply,
  sanitizePlainTextInput,
} from './securityUtils.js';

export interface CascadeKeyMeta {
  keyIndex: number;
  keyLabel: string;
  source: string;
  maskedKey: string;
  rawKey: string;
}

export interface CascadeToolResult {
  success: boolean;
  data?: any;
  error?: string;
  mutated?: boolean;
  confirmedOrder?: any;
}

/**
 * Trim excess leading/trailing silence from 16kHz 16-bit mono PCM while preserving
 * ~96ms head & tail margins so opening/closing Bangla phonemes stay intact and payload stays compact.
 */
export function trimPcmSilence(pcmBuf: Buffer, sampleRate: number = 16000, threshold: number = 220): Buffer {
  if (pcmBuf.length < 2560) return pcmBuf;
  const windowBytes = 640; // 20ms @ 16kHz mono PCM16
  const marginBytes = Math.round(sampleRate * 2 * 0.096); // ~96ms margin

  let firstActiveOffset = -1;
  let lastActiveOffset = -1;

  for (let offset = 0; offset + 1 < pcmBuf.length; offset += windowBytes) {
    const end = Math.min(pcmBuf.length - 1, offset + windowBytes);
    let peak = 0;
    for (let i = offset; i < end; i += 4) {
      const v = Math.abs(pcmBuf.readInt16LE(i));
      if (v > peak) peak = v;
    }
    if (peak >= threshold) {
      if (firstActiveOffset < 0) firstActiveOffset = offset;
      lastActiveOffset = end;
    }
  }

  if (firstActiveOffset < 0 || lastActiveOffset < 0) return pcmBuf;
  const sliceStart = Math.max(0, firstActiveOffset - marginBytes) & ~1;
  const sliceEnd = Math.min(pcmBuf.length, lastActiveOffset + marginBytes) & ~1;
  if (sliceEnd - sliceStart >= 2560) {
    return pcmBuf.subarray(sliceStart, sliceEnd);
  }
  return pcmBuf;
}

/**
 * Wrap raw 16-bit mono PCM into a standard 44-byte RIFF/WAVE base64 payload (~0.1ms sync).
 */
export function pcm16ToWavBase64(pcmBuf: Buffer, sampleRate: number = 16000): string {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // Linear PCM
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32); // Block align
  header.writeUInt16LE(16, 34); // Bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([header, pcmBuf]).toString('base64');
}

/**
 * Lightweight voice-optimized store context (~75% fewer tokens than full text-chat context).
 * Includes full live catalog prices, stock counts, color variants & delivery rates so standard
 * product/price/delivery answers finish in 0 tool round-trips.
 */
export function buildCompactVoiceStoreContext(db: any, defaultCatalog: any[]): string {
  const products: any[] = db?.products || defaultCatalog || [];
  const compactCatalog = products
    .map((p: any) => {
      const fallbackItem = (defaultCatalog || []).find((s: any) => s.id === p.id);
      const title = p.title && p.title !== 'Item' && p.title.length >= 5 ? p.title : fallbackItem?.title || p.title;
      const qty = typeof p.stockQuantity === 'number' ? p.stockQuantity : 25;
      const threshold = typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 3;
      const stockTag =
        qty === 0 || p.stockStatus === 'out_of_stock'
          ? 'Out of Stock'
          : qty <= threshold
            ? `Low (${qty})`
            : `In Stock (${qty})`;

      const variants = p.variants && p.variants.length > 0 ? p.variants : fallbackItem?.variants || [];
      let colorList = '';
      if (variants.length > 0) {
        colorList = ' | Colors: ' + variants.map((v: any) => v.label || v.name).filter(Boolean).join(', ');
      } else if (p.colorVariants && Object.keys(p.colorVariants).length > 0) {
        colorList =
          ' | Colors: ' +
          Object.entries(p.colorVariants)
            .map(([c, q]) => `${c}(${q})`)
            .join(', ');
      }

      const tl = String(title || '').toLowerCase();
      let alias = '';
      if (tl.includes('bucket')) alias = ' [বাকেট ব্যাগ]';
      else if (tl.includes('curved')) alias = ' [কার্ভড ফ্ল্যাপ ব্যাগ]';
      else if (tl.includes('daisy')) alias = ' [ডেইজি ওয়ালেট]';
      else if (tl.includes('vanity')) alias = ' [ভ্যানিটি ব্যাগ]';
      else if (tl.includes('pearl')) alias = ' [উইশ পার্ল সেট]';
      else if (tl.includes('rabbit')) alias = ' [র‍্যাবিট ওয়ালেট]';
      else if (tl.includes('bow')) alias = ' [বো ওয়ালেট]';

      return `- #${p.id} ${title}${alias} | ৳${p.price} | ${stockTag}${colorList}`;
    })
    .join('\n');

  const faqsList = (db?.faqs || [])
    .slice(0, 4)
    .map((f: any) => `Q: ${f.question} | A: ${f.answer}`)
    .join('\n');

  const insideFee = db?.deliveryPolicy?.insideDhakaCost || 70;
  const outsideFee = db?.deliveryPolicy?.outsideDhakaCost || 130;
  const insideTime = db?.deliveryPolicy?.deliveryTimeDhaka || '24-48 hours';
  const outsideTime = db?.deliveryPolicy?.deliveryTimeOutside || '48-72 hours';
  const helpline = db?.adminSettings?.whatsappNumber || '01799949455';

  return `LIVE STORE SNAPSHOT (GIFT GHOR):
- Payment: Cash on Delivery (COD) nationwide (zero advance), plus PayStation (bKash/Nagad/Rocket/Cards).
- Delivery: Inside Dhaka ৳${insideFee} (${insideTime}), Outside Dhaka ৳${outsideFee} (${outsideTime}).
- Return: ${db?.deliveryPolicy?.returnPolicyText || '7-day easy return & exchange'} | Helpline: ${helpline}

LIVE CATALOG (USE DIRECTLY FOR INSTANT ANSWERS WITHOUT TOOL CALLS; only call search_products_and_stock if something is missing):
${compactCatalog}

${faqsList ? `FAQS:\n${faqsList}\n` : ''}ANTI-DUPLICATE ORDER PROTOCOL:
- NEVER confirm or place a second order after one order is confirmed unless customer explicitly asks for another separate order (isAdditionalNewOrder=true).`;
}

/**
 * Ultra-compact Admin Voice snapshot (~1KB instead of 20KB+) so Admin Live Voice responds with
 * low TTFT and calls admin tools only when specific order/chat/inventory/analytics details are requested.
 */
export function buildCompactAdminVoiceContext(db: any, defaultCatalog: any[]): string {
  const products: any[] = db?.products || defaultCatalog || [];
  const orders: any[] = Object.values(db?.orders || {});
  const sessions: any[] = Object.values(db?.sessions || {});

  const counts: Record<string, number> = { pending: 0, confirmed: 0, steadfast_booked: 0, delivered: 0 };
  let totalVolume = 0;
  for (const ord of orders) {
    const st = String(ord?.status || 'pending');
    if (st in counts) counts[st] += 1;
    if (st !== 'cancelled') totalVolume += Number(ord?.totalAmount || 0) || 0;
  }

  const lowStockNames = products
    .filter((p) => {
      const qty = typeof p.stockQuantity === 'number' ? p.stockQuantity : 25;
      const th = typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 3;
      return qty === 0 || p.stockStatus === 'out_of_stock' || qty <= th;
    })
    .slice(0, 6)
    .map((p) => `${p.title}(${typeof p.stockQuantity === 'number' ? p.stockQuantity : 0})`);

  const handovers = sessions.filter((s) => s?.requestedHuman || s?.mode === 'admin_takeover').length;
  const insideFee = db?.deliveryPolicy?.insideDhakaCost || 70;
  const outsideFee = db?.deliveryPolicy?.outsideDhakaCost || 130;

  return `LIVE BUSINESS SNAPSHOT:
- Orders: ${orders.length} total (Pending: ${counts.pending}, Confirmed: ${counts.confirmed}, Steadfast: ${counts.steadfast_booked}, Delivered: ${counts.delivered}) | Volume: ৳${totalVolume.toLocaleString('en-US')}
- Catalog: ${products.length} products | Low/Out stock: ${lowStockNames.length > 0 ? lowStockNames.join(', ') : 'None'}
- Chats: ${sessions.length} total (${handovers} handover/takeover)
- Delivery: Dhaka ৳${insideFee}, Outside ৳${outsideFee}
- Use your live admin functions whenever exact orders, products, chats, Steadfast, emails, or Analytics are requested.`;
}

export class DirectVoiceCascadeSession {
  private readonly mode: 'customer' | 'admin';
  private readonly helplineNumber?: string;
  private readonly systemInstruction: string;
  private readonly tools: FunctionDeclaration[];
  private readonly cartesiaStreamer: CartesiaLiveStreamer;
  private readonly getKeysMeta: () => CascadeKeyMeta[];
  private readonly getActiveKeyIndex: () => number;
  private readonly setActiveKeyIndex: (idx: number) => void;
  private readonly recordTelemetry: (params: any) => void;
  private readonly executeTool: (name: string, args: Record<string, any>) => Promise<CascadeToolResult>;
  private readonly sendToClient: (payload: Record<string, any>) => void;
  private readonly onUserTranscript?: (text: string, turnId: number) => void;
  private readonly onBotTurnDone?: (botText: string, interrupted: boolean, turnId: number) => void;

  private pcmChunks: Buffer[] = [];
  private pcmTotalBytes = 0;
  private conversationHistory: Content[] = [];
  private turnSeq = 0;
  private activeAbortController: AbortController | null = null;
  private isClosed = false;
  private isProcessingTurn = false;
  private discoveryWarmPromise: Promise<void>;

  public getActiveTurnId(): number {
    return this.turnSeq;
  }

  constructor(options: {
    mode: 'customer' | 'admin';
    helplineNumber?: string;
    systemInstruction: string;
    tools: FunctionDeclaration[];
    cartesiaStreamer: CartesiaLiveStreamer;
    getKeysMeta: () => CascadeKeyMeta[];
    getActiveKeyIndex: () => number;
    setActiveKeyIndex: (idx: number) => void;
    recordTelemetry: (params: any) => void;
    executeTool: (name: string, args: Record<string, any>) => Promise<CascadeToolResult>;
    sendToClient: (payload: Record<string, any>) => void;
    onUserTranscript?: (text: string, turnId: number) => void;
    onBotTurnDone?: (botText: string, interrupted: boolean, turnId: number) => void;
  }) {
    this.mode = options.mode;
    this.helplineNumber = options.helplineNumber;
    this.systemInstruction = options.systemInstruction;
    this.tools = options.tools;
    this.cartesiaStreamer = options.cartesiaStreamer;
    this.getKeysMeta = options.getKeysMeta;
    this.getActiveKeyIndex = options.getActiveKeyIndex;
    this.setActiveKeyIndex = options.setActiveKeyIndex;
    this.recordTelemetry = options.recordTelemetry;
    this.executeTool = options.executeTool;
    this.sendToClient = options.sendToClient;
    this.onUserTranscript = options.onUserTranscript;
    this.onBotTurnDone = options.onBotTurnDone;

    this.discoveryWarmPromise = warmUpGeminiModelDiscovery(this.getKeysMeta()).catch(() => {});
  }

  handleSpeechStart() {
    if (this.isClosed) return;
    this.pcmChunks = [];
    this.pcmTotalBytes = 0;
    // Guarantee Cartesia WS socket stays warm while customer is still talking
    this.cartesiaStreamer.warmUp();
  }

  handleAudioFrame(base64Pcm16k: string) {
    if (this.isClosed || !base64Pcm16k) return;
    // Cap single utterance at ~16 seconds
    if (this.pcmTotalBytes >= 512000) return;
    try {
      const buf = Buffer.from(base64Pcm16k, 'base64');
      if (buf.length > 0) {
        this.pcmChunks.push(buf);
        this.pcmTotalBytes += buf.length;
      }
    } catch {
      // ignore malformed base64
    }
  }

  async handleSpeechEnd() {
    if (this.isClosed) return;
    const chunks = this.pcmChunks;
    const totalBytes = this.pcmTotalBytes;
    this.pcmChunks = [];
    this.pcmTotalBytes = 0;

    // Require at least ~128ms of 16kHz mono PCM (4096 bytes)
    if (chunks.length === 0 || totalBytes < 4096) {
      return;
    }

    const rawPcmBuf = Buffer.concat(chunks);
    let maxAbs = 0;
    for (let i = 0; i + 1 < rawPcmBuf.length; i += 4) {
      const sample = Math.abs(rawPcmBuf.readInt16LE(i));
      if (sample > maxAbs) maxAbs = sample;
    }
    if (maxAbs < 200) {
      return;
    }

    const trimmedPcm = trimPcmSilence(rawPcmBuf, 16000, 220);
    const wavBase64 = pcm16ToWavBase64(trimmedPcm, 16000);
    await this.processTurn({ wavBase64, audioBytes: trimmedPcm.length });
  }

  async handleTextTurn(text: string) {
    if (this.isClosed || !text.trim()) return;
    await this.processTurn({ textInput: text.trim() });
  }

  handleInterrupt() {
    this.turnSeq += 1;
    this.pcmChunks = [];
    this.pcmTotalBytes = 0;
    if (this.activeAbortController) {
      try {
        this.activeAbortController.abort();
      } catch {}
      this.activeAbortController = null;
    }
    this.cartesiaStreamer.interrupt();
  }

  close() {
    this.isClosed = true;
    this.handleInterrupt();
    this.conversationHistory = [];
  }

  private pushHistoryTurn(userEntry: Content, botText: string) {
    if (botText.trim()) {
      this.conversationHistory.push(userEntry, {
        role: 'model',
        parts: [{ text: botText.trim() }],
      });
    }
    // Keep last 12 turns (24 text entries) for ultra-fast prompt prefill
    if (this.conversationHistory.length > 24) {
      this.conversationHistory = this.conversationHistory.slice(-24);
    }
  }

  private async transcribeAudioInBackground(
    wavBase64: string,
    turnId: number,
    userHistoryEntry: Content,
    preferredStartKeyIdx: number
  ) {
    try {
      await this.discoveryWarmPromise;
      const keysMeta = this.getKeysMeta();
      if (keysMeta.length === 0 || this.isClosed) return;

      const candidates = getPrioritizedCandidateModels(keysMeta, AUDIO_TRANSCRIBE_CANDIDATE_MODELS, 'transcribe');
      for (const modelCfg of candidates.slice(0, 2)) {
        const keyList = selectKeysForModel(keysMeta, modelCfg.name, preferredStartKeyIdx, Math.min(2, keysMeta.length));
        for (const { keyMeta } of keyList) {
          if (this.isClosed) return;
          const startMs = Date.now();
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          try {
            recordKeyModelUsage(keyMeta.maskedKey, modelCfg.name, 700);
            const ai = new GoogleGenAI({
              apiKey: keyMeta.rawKey,
              httpOptions: {
                apiVersion: 'v1beta',
                headers: { 'User-Agent': 'aistudio-build' },
              },
            });
            const reqConfig = buildFastModelRequestConfig(
              modelCfg.name,
              {
                maxOutputTokens: 120,
                temperature: 0.1,
              },
              'transcribe',
              controller.signal,
              /transcribe/i.test(modelCfg.name)
            );
            const resp = await ai.models.generateContent({
              model: modelCfg.name,
              contents: [
                {
                  role: 'user',
                  parts: [
                    { inlineData: { mimeType: 'audio/wav', data: wavBase64 } },
                    {
                      text: 'Transcribe what the Bangladeshi speaker said cleanly into natural Bengali (keep English product words if spoken). Output ONLY the exact spoken words.',
                    },
                  ],
                },
              ],
              config: reqConfig,
            });
            clearTimeout(timer);
            const transcript = String(resp?.text || '').trim();
            const latencyMs = Date.now() - startMs;
            if (transcript) {
              clearGeminiSuccessCooldown(keyMeta.maskedKey, modelCfg.name, latencyMs);
              this.recordTelemetry({
                task: 'voice_stt',
                keyMeta,
                model: modelCfg.name,
                ok: true,
                latencyMs,
              });
              if (userHistoryEntry.parts?.[0]) {
                userHistoryEntry.parts[0] = { text: transcript };
              }
              if (!this.isClosed) {
                this.sendToClient({ type: 'input_transcript', text: transcript, isBackgroundStt: true });
                this.onUserTranscript?.(transcript, turnId);
              }
              return;
            }
          } catch (err: any) {
            clearTimeout(timer);
            markGeminiFailureCooldown(keyMeta.maskedKey, modelCfg.name, String(err?.message || err), Date.now() - startMs);
          }
        }
      }
    } catch {
      // non-fatal
    }
  }

  private async processTurn(input: { wavBase64?: string; textInput?: string; audioBytes?: number }) {
    if (this.isClosed) return;

    if (this.isProcessingTurn) {
      this.handleInterrupt();
    }

    this.turnSeq += 1;
    const myTurnId = this.turnSeq;
    const turnStartedAt = Date.now();
    const abortCtrl = new AbortController();
    this.activeAbortController = abortCtrl;
    this.isProcessingTurn = true;

    this.sendToClient({ type: 'turn_start', turnId: myTurnId });

    const keysMeta = this.getKeysMeta();
    if (keysMeta.length === 0) {
      this.isProcessingTurn = false;
      this.sendToClient({
        type: 'error',
        message: 'কোনো Gemini API Key পাওয়া যায়নি। দয়া করে Settings / Environment চেক করুন।',
      });
      return;
    }

    const userHistoryEntry: Content = {
      role: 'user',
      parts: [{ text: input.textInput || '[কাস্টমার ভয়েসে কথা বলেছেন]' }],
    };

    let bgSttTriggered = false;
    const triggerBackgroundSttOnce = (primaryKeyIdx: number) => {
      if (bgSttTriggered || !input.wavBase64) return;
      bgSttTriggered = true;
      const sttKeyIdx = keysMeta.length > 1 ? (primaryKeyIdx + 1) % keysMeta.length : primaryKeyIdx;
      this.transcribeAudioInBackground(input.wavBase64, myTurnId, userHistoryEntry, sttKeyIdx).catch(() => {});
    };

    if (input.textInput) {
      const cleanInputText = sanitizePlainTextInput(input.textInput, 1500);
      this.sendToClient({ type: 'input_transcript', text: cleanInputText, isBackgroundStt: true, turnId: myTurnId });
      this.onUserTranscript?.(cleanInputText, myTurnId);

      if (this.mode === 'customer' && detectCustomerPromptInjectionAttempt(cleanInputText)) {
        const refusal = buildPromptInjectionRefusalReply(this.helplineNumber || '01799949455');
        this.cartesiaStreamer.pushText(refusal);
        this.sendToClient({ type: 'output_transcript', text: refusal, turnId: myTurnId });
        this.cartesiaStreamer.flush(() => {
          if (myTurnId === this.turnSeq && !this.isClosed) {
            this.onBotTurnDone?.(refusal, false, myTurnId);
            this.sendToClient({ type: 'turn_complete', turnId: myTurnId });
          }
          this.isProcessingTurn = false;
        });
        return;
      }
    }

    const activeUserContent: Content = input.wavBase64
      ? {
          role: 'user',
          parts: [
            { inlineData: { mimeType: 'audio/wav', data: input.wavBase64 } },
            {
              text:
                this.mode === 'customer'
                  ? 'কাস্টমারের এই বাংলা ভয়েস মেসেজটি শুনে সরাসরি স্বাভাবিক ১–২ বাক্যে উত্তর দাও।'
                  : 'এই বাংলা ভয়েস মেসেজটি শুনে সরাসরি স্বাভাবিক ২–৩ বাক্যে উত্তর দাও।',
            },
          ],
        }
      : {
          role: 'user',
          parts: [{ text: input.textInput || '' }],
        };

    await this.discoveryWarmPromise;
    if (myTurnId !== this.turnSeq || this.isClosed) {
      this.isProcessingTurn = false;
      return;
    }

    const candidates = getVoiceOptimizedCandidateModels(keysMeta, VOICE_CANDIDATE_MODELS);

    let fullBotText = '';
    let lastError = '';
    let succeeded = false;
    let firstTokenMs = 0;
    let toolRoundsUsed = 0;
    let usedModelName = '';

    const estVoiceTokens = estimateRequestTokens(this.conversationHistory, this.systemInstruction) + 400;
    modelLoop: for (const modelCfg of candidates) {
      const keyCandidates = selectKeysForModel(
        keysMeta,
        modelCfg.name,
        this.getActiveKeyIndex(),
        keysMeta.length,
        estVoiceTokens
      );

      for (const { keyMeta, originalIndex } of keyCandidates) {
        if (myTurnId !== this.turnSeq || this.isClosed || abortCtrl.signal.aborted) {
          break modelLoop;
        }

        let skipThinking = false;
        for (let cfgTry = 0; cfgTry < 2; cfgTry++) {
          if (myTurnId !== this.turnSeq || this.isClosed || abortCtrl.signal.aborted) {
            break modelLoop;
          }

          const startMs = Date.now();
          let emittedAnyToUser = false;
          let attemptTtftMs = 0;
          const attemptCtrl = new AbortController();
          const onTurnAbort = () => {
            try { attemptCtrl.abort(); } catch {}
          };
          abortCtrl.signal.addEventListener('abort', onTurnAbort, { once: true });

          try {
            recordKeyModelUsage(keyMeta.maskedKey, modelCfg.name, estVoiceTokens);
            const ai = new GoogleGenAI({
              apiKey: keyMeta.rawKey,
              httpOptions: {
                apiVersion: 'v1beta',
                headers: { 'User-Agent': 'aistudio-build' },
              },
            });

            const turnContents: Content[] = [...this.conversationHistory, activeUserContent];
            let roundBotText = '';

            for (let round = 0; round < 4; round++) {
              if (myTurnId !== this.turnSeq || this.isClosed || abortCtrl.signal.aborted) {
                break modelLoop;
              }

              const reqConfig = buildFastModelRequestConfig(
                modelCfg.name,
                {
                  systemInstruction: this.systemInstruction,
                  tools: this.tools.length > 0 ? [{ functionDeclarations: this.tools }] : undefined,
                  maxOutputTokens: this.mode === 'admin' ? 320 : 180,
                  temperature: 0.65,
                },
                'voice',
                attemptCtrl.signal,
                skipThinking
              );

              let gotFirstStreamChunk = false;
              const timeoutGuard = setTimeout(() => {
                if (!gotFirstStreamChunk && !emittedAnyToUser) {
                  try {
                    attemptCtrl.abort();
                  } catch {}
                }
              }, modelCfg.timeoutMs);

              const roundModelParts: Part[] = [];
              const roundFunctionCalls: Array<{ id?: string; name: string; args?: Record<string, any> }> = [];

              try {
                const stream = await ai.models.generateContentStream({
                  model: modelCfg.name,
                  contents: turnContents,
                  config: reqConfig,
                });

                for await (const chunk of stream) {
                  if (!gotFirstStreamChunk) {
                    gotFirstStreamChunk = true;
                    attemptTtftMs = Date.now() - startMs;
                    clearTimeout(timeoutGuard);
                  }
                  if (myTurnId !== this.turnSeq || this.isClosed || abortCtrl.signal.aborted) {
                    break modelLoop;
                  }

                  const parts: Part[] = chunk?.candidates?.[0]?.content?.parts || [];
                  for (const part of parts) {
                    if (typeof part.text === 'string' && part.text.length > 0) {
                      if (!emittedAnyToUser) {
                        firstTokenMs = Date.now() - turnStartedAt;
                        // Launch background STT AFTER AI starts speaking so zero API/uplink contention occurs!
                        triggerBackgroundSttOnce(originalIndex);
                      }
                      const emittedChunk =
                        this.mode === 'customer'
                          ? redactSensitiveDataFromAiReply(part.text, this.helplineNumber)
                          : part.text;
                      roundBotText += emittedChunk;
                      emittedAnyToUser = true;
                      this.cartesiaStreamer.pushText(emittedChunk);
                      this.sendToClient({ type: 'output_transcript', text: emittedChunk, turnId: myTurnId });
                      roundModelParts.push(part);
                    } else if (part.functionCall?.name) {
                      roundModelParts.push(part);
                      roundFunctionCalls.push({
                        id: part.functionCall.id,
                        name: part.functionCall.name,
                        args: (part.functionCall.args as Record<string, any>) || {},
                      });
                    } else if ((part as any).thoughtSignature) {
                      roundModelParts.push(part);
                    }
                  }

                  if (parts.length === 0 && typeof chunk?.text === 'string' && chunk.text.length > 0) {
                    if (!emittedAnyToUser) {
                      firstTokenMs = Date.now() - turnStartedAt;
                      triggerBackgroundSttOnce(originalIndex);
                    }
                    const emittedChunk =
                      this.mode === 'customer'
                        ? redactSensitiveDataFromAiReply(chunk.text, this.helplineNumber)
                        : chunk.text;
                    roundBotText += emittedChunk;
                    emittedAnyToUser = true;
                    this.cartesiaStreamer.pushText(emittedChunk);
                    this.sendToClient({ type: 'output_transcript', text: emittedChunk, turnId: myTurnId });
                    roundModelParts.push({ text: emittedChunk });
                  }
                }
              } finally {
                clearTimeout(timeoutGuard);
              }

              if (roundFunctionCalls.length === 0) {
                if (roundBotText.trim()) {
                  fullBotText = roundBotText.trim();
                  succeeded = true;
                  toolRoundsUsed = round;
                }
                break;
              }

              const functionResponseParts: Part[] = [];
              for (const call of roundFunctionCalls) {
                if (myTurnId !== this.turnSeq || this.isClosed || abortCtrl.signal.aborted) {
                  break modelLoop;
                }
                this.sendToClient({
                  type: 'tool_status',
                  tool: call.name,
                  status: 'running',
                  mutated: false,
                  turnId: myTurnId,
                });
                const res = await this.executeTool(call.name, call.args || {});
                if (res.success && res.confirmedOrder) {
                  this.sendToClient({ type: 'order_confirmed', order: res.confirmedOrder, turnId: myTurnId });
                }
                this.sendToClient({
                  type: 'tool_status',
                  tool: call.name,
                  status: res.success ? 'done' : 'error',
                  mutated: Boolean(res.mutated && res.success),
                  turnId: myTurnId,
                });
                functionResponseParts.push({
                  functionResponse: {
                    id: call.id,
                    name: call.name,
                    response: res.success ? { result: res.data } : { error: res.error || 'Tool error' },
                  },
                });
              }

              turnContents.push(
                { role: 'model', parts: roundModelParts },
                { role: 'user', parts: functionResponseParts }
              );
            }

            if (succeeded) {
              const latencyMs = Date.now() - startMs;
              usedModelName = modelCfg.name;
              clearGeminiSuccessCooldown(keyMeta.maskedKey, modelCfg.name, latencyMs);
              if (attemptTtftMs > 0 && toolRoundsUsed === 0) {
                recordVoiceModelTtft(modelCfg.name, attemptTtftMs);
              }
              this.setActiveKeyIndex((originalIndex + 1) % keysMeta.length);
              this.recordTelemetry({
                task: this.mode === 'customer' ? 'customer_live_voice' : 'live_voice',
                keyMeta,
                model: modelCfg.name,
                ok: true,
                latencyMs,
              });
              break modelLoop;
            }
          } catch (err: any) {
            if (myTurnId !== this.turnSeq || this.isClosed || abortCtrl.signal.aborted) {
              break modelLoop;
            }
            lastError = String(err?.message || err);
            const latencyMs = Date.now() - startMs;

            // Immediately retry same key without thinkingConfig if model rejected ThinkingLevel.MINIMAL
            if (!emittedAnyToUser && cfgTry === 0 && /thinking|INVALID_ARGUMENT/i.test(lastError) && !/API_KEY_INVALID/i.test(lastError)) {
              skipThinking = true;
              continue;
            }

            const reason = markGeminiFailureCooldown(keyMeta.maskedKey, modelCfg.name, lastError, latencyMs);
            this.recordTelemetry({
              task: this.mode === 'customer' ? 'customer_live_voice' : 'live_voice',
              keyMeta,
              model: modelCfg.name,
              ok: false,
              latencyMs,
              error: lastError,
            });
            if (emittedAnyToUser) {
              succeeded = Boolean(fullBotText.trim());
              usedModelName = modelCfg.name;
              break modelLoop;
            }
            if (reason === 'not_found' || reason === 'overloaded' || reason === 'timeout') {
              break;
            }
            break;
          } finally {
            abortCtrl.signal.removeEventListener('abort', onTurnAbort);
          }
        }
      }
    }

    if (this.activeAbortController === abortCtrl) {
      this.activeAbortController = null;
    }

    const wasInterrupted = myTurnId !== this.turnSeq || this.isClosed || abortCtrl.signal.aborted;
    this.isProcessingTurn = false;

    if (wasInterrupted) {
      if (fullBotText.trim()) {
        this.pushHistoryTurn(userHistoryEntry, fullBotText);
      }
      this.onBotTurnDone?.(fullBotText, true, myTurnId);
      return;
    }

    if (succeeded && fullBotText.trim()) {
      triggerBackgroundSttOnce(this.getActiveKeyIndex());
      this.pushHistoryTurn(userHistoryEntry, fullBotText);
      this.cartesiaStreamer.flush((_synthesizedCount) => {
        if (myTurnId === this.turnSeq && !this.isClosed) {
          console.log(
            `[VoiceLatency] mode=${this.mode} model=${usedModelName} ttftMs=${firstTokenMs} totalMs=${Date.now() - turnStartedAt} toolRounds=${toolRoundsUsed} audioKB=${Math.round((input.audioBytes || 0) / 1024)}`
          );
          this.onBotTurnDone?.(fullBotText, false, myTurnId);
          this.sendToClient({ type: 'turn_complete', turnId: myTurnId });
        }
      });
    } else if (!this.isClosed) {
      console.warn('[DirectVoiceCascade] Turn failed across candidates:', lastError);
      this.sendToClient({
        type: 'error',
        message: 'দুঃখিত, এই মুহূর্তে ভয়েস উত্তর তৈরি করা যায়নি। আবার বলুন অথবা একটু পর চেষ্টা করুন।',
      });
    }
  }
}
