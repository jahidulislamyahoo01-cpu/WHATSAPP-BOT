import Redis from 'ioredis';

export const SESSION_TTL_SECONDS = 86400; // 24 hours
export const APPWRITE_HISTORY_LIMIT = 15;
export const REDIS_HISTORY_LIMIT = 20;

/** @type {Redis | null} */
let sharedRedisClient = null;
let sharedRedisUrlSignature = '';
let lastRedisWarnAt = 0;

/**
 * Masks any credentials inside a Redis connection URI before logging.
 * @param {string} rawUrl
 * @returns {string}
 */
function sanitizeRedisEndpointForLog(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return `${parsed.protocol}//${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}`;
  } catch {
    return 'redis://<invalid-or-unparsed>';
  }
}

/**
 * Sanitizes channel / customerId segments before assembling Redis keys (`session:{channel}:{customerId}`).
 * Prevents key-space injection via colons, whitespace, or control characters.
 * @param {string} value
 * @param {string} fallback
 * @returns {string}
 */
function sanitizeKeySegment(value, fallback = 'unknown') {
  const cleaned = String(value || '')
    .trim()
    .replace(/[\r\n\t\s:]+/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 128);
  return cleaned || fallback;
}

/**
 * Builds the canonical Redis session key: `session:{channel}:{customerId}`.
 * @param {string} channel
 * @param {string} customerId
 * @returns {string}
 */
export function buildRedisSessionKey(channel, customerId) {
  const safeChannel = sanitizeKeySegment(channel, 'web').toLowerCase();
  const safeCustomerId = sanitizeKeySegment(customerId, 'anon');
  return `session:${safeChannel}:${safeCustomerId}`;
}

/**
 * Builds ioredis client options from a Redis connection string.
 * Automatically configures `tls: { rejectUnauthorized: false }` for `rediss://` URLs
 * (required for Heroku Key-Value Store / self-signed TLS endpoints).
 * @param {string} redisUrl
 * @returns {import('ioredis').RedisOptions}
 */
export function createRedisClientOptions(redisUrl) {
  const trimmed = String(redisUrl || '').trim();
  const isTls = /^rediss:\/\//i.test(trimmed);

  /** @type {import('ioredis').RedisOptions} */
  const options = {
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
    commandTimeout: 2500,
    enableReadyCheck: true,
    keepAlive: 10000,
    retryStrategy(times) {
      if (times > 8) return null; // Stop aggressive reconnect loops; fall back cleanly
      return Math.min(times * 250, 3000);
    },
  };

  if (isTls) {
    options.tls = {
      rejectUnauthorized: false,
    };
  }

  return options;
}

/**
 * Returns the singleton ioredis client initialized from `process.env.REDIS_URL`.
 * Returns `null` gracefully if `REDIS_URL` is not configured.
 * @param {string} [overrideUrl]
 * @returns {Redis | null}
 */
export function getRedisClient(overrideUrl) {
  const redisUrl = String(overrideUrl ?? process.env.REDIS_URL ?? '').trim();
  if (!redisUrl) return null;

  if (sharedRedisClient && sharedRedisUrlSignature === redisUrl) {
    return sharedRedisClient;
  }

  if (sharedRedisClient) {
    try {
      sharedRedisClient.disconnect();
    } catch {
      // ignore cleanup errors
    }
    sharedRedisClient = null;
  }

  try {
    const client = new Redis(redisUrl, createRedisClientOptions(redisUrl));
    const safeHost = sanitizeRedisEndpointForLog(redisUrl);

    client.on('connect', () => {
      console.log(`[Redis] Connected to ${safeHost}`);
    });

    client.on('error', (err) => {
      const now = Date.now();
      if (now - lastRedisWarnAt > 15000) {
        lastRedisWarnAt = now;
        console.warn(`[Redis] Connection warning (${safeHost}):`, err?.message || 'Redis error');
      }
    });

    sharedRedisClient = client;
    sharedRedisUrlSignature = redisUrl;
    return sharedRedisClient;
  } catch (err) {
    console.warn('[Redis] Failed to initialize client:', err?.message || err);
    return null;
  }
}

/**
 * Checks whether a display name is a real customer name (not a generic placeholder).
 * @param {unknown} name
 * @returns {string | null}
 */
function cleanCustomerName(name) {
  const raw = String(name || '').trim();
  if (!raw) return null;
  if (/^(Website Visitor|Facebook Customer|Customer|Zendesk\s|Unknown|Guest)/i.test(raw)) {
    return null;
  }
  return raw.slice(0, 120);
}

/**
 * Normalizes a customer profile object to the canonical Redis schema.
 * @param {any} rawProfile
 * @returns {{ name: string | null; phone: string | null; address: string | null; pastOrdersCount: number; lastOrderSummary: string | null }}
 */
export function normalizeCustomerProfile(rawProfile = {}) {
  return {
    name: cleanCustomerName(rawProfile?.name),
    phone: rawProfile?.phone ? String(rawProfile.phone).trim().slice(0, 40) : null,
    address: rawProfile?.address ? String(rawProfile.address).trim().slice(0, 300) : null,
    pastOrdersCount: Math.max(0, Number(rawProfile?.pastOrdersCount || 0) || 0),
    lastOrderSummary: rawProfile?.lastOrderSummary
      ? String(rawProfile.lastOrderSummary).trim().slice(0, 400)
      : null,
  };
}

/**
 * Strips heavy inline base64 data URIs before persisting message history in Redis
 * while retaining text transcripts, voice/image indicators, timestamps, and short HTTP URLs.
 * @param {any} msg
 */
export function sanitizeMessageForCache(msg) {
  if (!msg || typeof msg !== 'object') return null;

  const clean = {
    id: String(msg.id || `msg-${Date.now()}`),
    sender: msg.sender === 'user' ? 'user' : msg.sender === 'admin' ? 'admin' : 'bot',
    text: String(msg.text || '').slice(0, 4000),
    timestamp: String(msg.timestamp || new Date().toISOString()),
    ...(msg.isVoice ? { isVoice: true } : {}),
    ...(msg.sentiment ? { sentiment: String(msg.sentiment) } : {}),
    ...(msg.platformMessageId ? { platformMessageId: String(msg.platformMessageId) } : {}),
    ...(msg.repliedVia ? { repliedVia: String(msg.repliedVia) } : {}),
  };

  if (typeof msg.image === 'string' && /^https?:\/\//i.test(msg.image)) {
    clean.image = msg.image.slice(0, 1000);
  }
  if (typeof msg.audio === 'string' && /^https?:\/\//i.test(msg.audio)) {
    clean.audio = msg.audio.slice(0, 1000);
  }

  return clean;
}

/**
 * Formats an order record into a concise single-line summary for prompt memory.
 * @param {any} order
 * @returns {string | null}
 */
export function formatOrderSummaryLine(order) {
  if (!order) return null;
  const ordNum = order.orderNumber || order.id || 'Order';
  const item = order.productName || 'Gift Ghor Item';
  const qty = Number(order.quantity || 1);
  const total = Number(order.totalAmount || order.codAmount || 0);
  const status = order.status || 'pending';
  const dateStr = order.createdAt ? String(order.createdAt).slice(0, 10) : '';
  return `#${ordNum}: ${item}${qty > 1 ? ` x${qty}` : ''} (BDT ${total}, status: ${status}${dateStr ? `, ${dateStr}` : ''})`;
}

/**
 * Normalizes customer persona cache object.
 * Stored in Redis with 24h TTL to eliminate repetitive full-history parsing.
 * @param {any} rawPersona
 */
export function normalizeCustomerPersona(rawPersona = {}) {
  return {
    languageStyle: rawPersona?.languageStyle ? String(rawPersona.languageStyle).slice(0, 80) : 'Bangla (বাংলা)',
    formality: rawPersona?.formality ? String(rawPersona.formality).slice(0, 60) : 'Respectful ("আপনি")',
    salutation: rawPersona?.salutation ? String(rawPersona.salutation).slice(0, 30) : null,
    preferredTopics: Array.isArray(rawPersona?.preferredTopics)
      ? rawPersona.preferredTopics.slice(0, 4).map((t) => String(t).slice(0, 50))
      : [],
    summary: rawPersona?.summary ? String(rawPersona.summary).slice(0, 180) : '',
    updatedAt: rawPersona?.updatedAt || new Date().toISOString(),
  };
}

/**
 * Derives a lightweight persona (~60 tokens) from messages without heavy repetitive scanning.
 * @param {any[]} [messages]
 * @param {any} [existingPersona]
 * @param {string | null} [existingSalutation]
 */
export function deriveCustomerPersonaFromMessages(messages = [], existingPersona = null, existingSalutation = null) {
  if (existingPersona?.salutation && existingPersona?.summary) {
    return normalizeCustomerPersona(existingPersona);
  }

  const userTexts = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && m.sender === 'user' && m.text)
    .map((m) => String(m.text));
  const combined = userTexts.join(' ').toLowerCase();

  const hasBangla = /[\u0980-\u09FF]/.test(combined);
  const hasLatin = /[a-zA-Z]{3,}/.test(combined);
  const languageStyle = hasBangla && hasLatin ? 'Bangla + Banglish' : hasLatin && !hasBangla ? 'Banglish (Latin script)' : 'Bangla (বাংলা)';

  let salutation = existingSalutation || existingPersona?.salutation || null;
  if (!salutation) {
    if (/(?:আপু|apu)/i.test(combined)) salutation = 'আপু';
    else if (/(?:ভাইয়া|ভাই|bhaiya|vaiya)/i.test(combined)) salutation = 'ভাইয়া';
  }

  const topics = [];
  if (/(?:wallet|ওয়ালেট|পার্স|মানিব্যাগ)/i.test(combined)) topics.push('Wallets');
  if (/(?:bag|ব্যাগ|vanity|ভ্যানিটি|bucket|বাকেট)/i.test(combined)) topics.push('Bags');
  if (/(?:pearl|পার্ল|মুক্তা|উইশ)/i.test(combined)) topics.push('Wish Pearl');
  if (/(?:chur|চুর|চুড়ি)/i.test(combined)) topics.push('Chur');

  const formality = /(?:তুমি|tumi)/i.test(combined) && !/(?:আপনি|apni)/i.test(combined) ? 'Casual ("তুমি")' : 'Respectful ("আপনি")';

  return normalizeCustomerPersona({
    languageStyle,
    formality,
    salutation,
    preferredTopics: topics,
    summary: `${languageStyle} | ${formality}${salutation ? ` | "${salutation}"` : ''}${topics.length > 0 ? ` | Int: ${topics.join(', ')}` : ''}`,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Normalizes a full Redis session memory object.
 * @param {any} raw
 * @param {number} [maxMessages]
 * @returns {{
 *   isReturningCustomer: boolean;
 *   profile: { name: string | null; phone: string | null; address: string | null; pastOrdersCount: number; lastOrderSummary: string | null };
 *   persona: { languageStyle: string; formality: string; salutation: string | null; preferredTopics: string[]; summary: string; updatedAt: string };
 *   messages: any[];
 * }}
 */
export function normalizeSessionMemory(raw = {}, maxMessages = REDIS_HISTORY_LIMIT) {
  const profile = normalizeCustomerProfile(raw?.profile || {});
  const msgs = Array.isArray(raw?.messages)
    ? raw.messages.map(sanitizeMessageForCache).filter(Boolean).slice(-maxMessages)
    : [];

  const persona = normalizeCustomerPersona(raw?.persona || deriveCustomerPersonaFromMessages(msgs, null, null));

  const isReturningCustomer = Boolean(
    raw?.isReturningCustomer === true ||
      profile.pastOrdersCount > 0 ||
      Boolean(profile.phone && profile.address)
  );

  return {
    isReturningCustomer,
    profile,
    persona,
    messages: msgs,
  };
}

/**
 * Cache-Aside Session Loader (Steps A, B, C):
 * - Step A: Checks Redis for `session:{channel}:{customerId}`.
 * - Step C (Cache Hit): Reads directly from Redis without hitting Appwrite, refreshing 24h TTL.
 * - Step B (Cache Miss): Queries Appwrite ONCE to fetch profile/orders + last 15 messages,
 *   sets `isReturningCustomer`, caches into Redis for 24h (86400s), and returns it.
 *
 * @param {object} params
 * @param {string} params.channel
 * @param {string} params.customerId
 * @param {string} [params.sessionId]
 * @param {string} [params.phone]
 * @param {any} [params.localSession]
 * @param {any[]} [params.localOrders]
 * @param {(query: { sessionId: string; customerId: string; channel: string; phone?: string }) => Promise<any>} [params.fetchFromAppwriteOnce]
 * @param {Redis | null} [params.redisClient]
 */
export async function getOrLoadCustomerSessionMemory({
  channel,
  customerId,
  sessionId,
  phone,
  localSession,
  localOrders = [],
  fetchFromAppwriteOnce,
  redisClient,
}) {
  const key = buildRedisSessionKey(channel, customerId);
  const resolvedSessionId = sessionId || String(customerId);
  const redis = redisClient !== undefined ? redisClient : getRedisClient();

  // Step A: Check Redis first
  if (redis) {
    try {
      const cachedRaw = await redis.get(key);
      if (cachedRaw) {
        // Step C (Cache Hit): Parse directly from Redis, refresh 24h TTL, zero Appwrite reads
        const parsed = JSON.parse(cachedRaw);
        const memory = normalizeSessionMemory(parsed, REDIS_HISTORY_LIMIT);

        // Extend TTL to 24h on every active hit (non-blocking if possible, awaited safely with timeout)
        redis.expire(key, SESSION_TTL_SECONDS).catch((err) => {
          console.warn('[Redis] TTL refresh warning:', err?.message || err);
        });

        return {
          key,
          memory,
          cacheStatus: 'HIT',
          appwriteQueried: false,
          hydratedSessionRecord: null,
        };
      }
    } catch (err) {
      console.warn('[Redis] Cache read failed, falling back to Appwrite:', err?.message || err);
    }
  }

  // Step B (Cache Miss): Query Appwrite ONCE for customer profile, order history & last 15 messages
  let appwriteData = null;
  let appwriteQueried = false;
  if (typeof fetchFromAppwriteOnce === 'function') {
    appwriteQueried = true;
    try {
      appwriteData = await fetchFromAppwriteOnce({
        sessionId: resolvedSessionId,
        customerId: String(customerId),
        channel: String(channel),
        phone,
      });
    } catch (err) {
      console.warn('[RedisSessionService] Appwrite cache-miss lookup failed:', err?.message || err);
      appwriteData = null;
    }
  }

  const appwriteMsgs = Array.isArray(appwriteData?.messages) ? appwriteData.messages : [];
  const localMsgs = Array.isArray(localSession?.messages) ? localSession.messages : [];
  const combinedSeedMsgs = (appwriteMsgs.length > 0 ? appwriteMsgs : localMsgs).slice(-APPWRITE_HISTORY_LIMIT);

  const validLocalOrders = (Array.isArray(localOrders) ? localOrders : []).filter(
    (o) => o && o.status !== 'cancelled'
  );
  const appwriteOrders = Array.isArray(appwriteData?.pastOrders) ? appwriteData.pastOrders : [];
  const effectiveOrders = appwriteOrders.length > 0 ? appwriteOrders : validLocalOrders;
  const latestOrder = effectiveOrders[0] || null;

  const awProfile = appwriteData?.profile || {};
  const mergedProfile = normalizeCustomerProfile({
    name: awProfile.name || localSession?.customerName || localSession?.orderExtracted?.customerName || latestOrder?.customerName,
    phone: awProfile.phone || localSession?.customerPhone || localSession?.orderExtracted?.customerPhone || latestOrder?.customerPhone || phone,
    address: awProfile.address || localSession?.customerAddress || localSession?.orderExtracted?.customerAddress || latestOrder?.customerAddress,
    pastOrdersCount: Math.max(Number(awProfile.pastOrdersCount || 0), effectiveOrders.length),
    lastOrderSummary: awProfile.lastOrderSummary || (latestOrder ? formatOrderSummaryLine(latestOrder) : null),
  });

  const hasExistingRecords = Boolean(
    appwriteData?.found ||
      combinedSeedMsgs.length > 0 ||
      mergedProfile.pastOrdersCount > 0 ||
      mergedProfile.name ||
      mergedProfile.phone ||
      mergedProfile.address
  );

  const persona = normalizeCustomerPersona(deriveCustomerPersonaFromMessages(combinedSeedMsgs, null, null));

  const memory = {
    isReturningCustomer: hasExistingRecords,
    profile: mergedProfile,
    persona,
    messages: combinedSeedMsgs.map(sanitizeMessageForCache).filter(Boolean).slice(-APPWRITE_HISTORY_LIMIT),
  };

  // Populate Redis with 24-hour TTL (86400s) so subsequent messages stay hot without Appwrite reads
  if (redis) {
    try {
      await redis.set(key, JSON.stringify(memory), 'EX', SESSION_TTL_SECONDS);
    } catch (err) {
      console.warn('[Redis] Failed to write hydrated cache entry:', err?.message || err);
    }
  }

  return {
    key,
    memory,
    cacheStatus: 'MISS',
    appwriteQueried,
    hydratedSessionRecord: appwriteData?.sessionRecord || null,
  };
}

/**
 * Dynamically builds the ultra-compact `[CUSTOMER PERSONA & MEMORY]` block (~60–90 tokens)
 * for Gemini's systemInstruction. Eliminates duplicate conversation transcripts since recent turns
 * are already supplied in contents/chatHistory.
 * @param {any} [memory]
 * @returns {string}
 */
export function buildCustomerMemoryPrompt(memory) {
  const safeMemory = normalizeSessionMemory(memory || {});
  const { isReturningCustomer, profile, persona } = safeMemory;

  const salutationLine = persona?.salutation
    ? `- Address Customer Strictly As: "${persona.salutation}"`
    : '- Address Customer Warmly: Polite friendly boutique tone (match language; do not guess gender blindly)';

  const prefTopicLine =
    persona?.preferredTopics && persona.preferredTopics.length > 0
      ? `- Active Topic Interest: ${persona.preferredTopics.join(', ')}`
      : '';

  if (isReturningCustomer) {
    const profileParts = [
      profile.name ? `Name: ${profile.name}` : null,
      profile.phone ? `Phone: ${profile.phone}` : null,
      profile.address ? `Address: ${profile.address}` : null,
    ].filter(Boolean);

    return `[CUSTOMER PERSONA & MEMORY (CACHED IN REDIS)]
- Status: RETURNING VALUED CUSTOMER (Past Orders: ${profile.pastOrdersCount})
${profileParts.length > 0 ? `- Saved Profile: ${profileParts.join(' | ')}` : '- Saved Profile: On file'}
${profile.lastOrderSummary ? `- Last Order: ${profile.lastOrderSummary}` : ''}
${salutationLine}
- Customer Communication Style: ${persona?.languageStyle || 'Bangla'} (${persona?.formality || 'Polite'})
${prefTopicLine ? `${prefTopicLine}\n` : ''}- AI Directive: Greet warmly as a returning customer. Acknowledge saved info if ordering, but ALWAYS still confirm the exact product & color before confirming Cash on Delivery.`.trim();
  }

  return `[CUSTOMER PERSONA & MEMORY (CACHED IN REDIS)]
- Status: NEW VISITOR
${salutationLine}
- Customer Style: ${persona?.languageStyle || 'Bangla'} (${persona?.formality || 'Polite'})
${prefTopicLine ? `${prefTopicLine}\n` : ''}- AI Directive: Welcome warmly. Answer questions concisely. When ordering, ensure ALL 5 details are gathered (Product, Color, Name, Phone, Address).`.trim();
}

/**
 * Appends up to two turn messages (user + AI reply) to Redis `messages` (trimmed to latest 20),
 * updates customer profile & persona fields, refreshes the 24-hour TTL (86400s), and triggers non-blocking
 * background persistence to Appwrite.
 *
 * @param {object} params
 * @param {string} params.channel
 * @param {string} params.customerId
 * @param {any} [params.currentMemory]
 * @param {any} [params.userMessage]
 * @param {any} [params.aiReplyMessage]
 * @param {{ name?: string | null; phone?: string | null; address?: string | null; pastOrdersCount?: number; lastOrderSummary?: string | null }} [params.profileUpdates]
 * @param {{ languageStyle?: string; formality?: string; salutation?: string | null; preferredTopics?: string[]; summary?: string }} [params.personaUpdates]
 * @param {(payload: { channel: string; customerId: string; memory: any; profileUpdates: any }) => Promise<any> | void} [params.persistToAppwrite]
 * @param {Redis | null} [params.redisClient]
 */
export async function appendMessagesAndSyncAsync({
  channel,
  customerId,
  currentMemory,
  userMessage,
  aiReplyMessage,
  profileUpdates = {},
  personaUpdates,
  persistToAppwrite,
  redisClient,
}) {
  const key = buildRedisSessionKey(channel, customerId);
  const redis = redisClient !== undefined ? redisClient : getRedisClient();

  let baseMemory = currentMemory ? normalizeSessionMemory(currentMemory, REDIS_HISTORY_LIMIT) : null;
  if (!baseMemory && redis) {
    try {
      const existingRaw = await redis.get(key);
      if (existingRaw) baseMemory = normalizeSessionMemory(JSON.parse(existingRaw), REDIS_HISTORY_LIMIT);
    } catch {
      // ignore read failure during update
    }
  }
  if (!baseMemory) {
    baseMemory = normalizeSessionMemory({}, REDIS_HISTORY_LIMIT);
  }

  const nextMessages = [...baseMemory.messages];
  const pushUnique = (rawMsg) => {
    const clean = sanitizeMessageForCache(rawMsg);
    if (!clean) return;
    if (!nextMessages.some((m) => m.id === clean.id)) {
      nextMessages.push(clean);
    }
  };

  if (userMessage) pushUnique(userMessage);
  if (aiReplyMessage) pushUnique(aiReplyMessage);

  const trimmedMessages = nextMessages.slice(-REDIS_HISTORY_LIMIT);

  const mergedProfile = normalizeCustomerProfile({
    name: cleanCustomerName(profileUpdates.name) || baseMemory.profile.name,
    phone: profileUpdates.phone || baseMemory.profile.phone,
    address: profileUpdates.address || baseMemory.profile.address,
    pastOrdersCount: Math.max(
      Number(baseMemory.profile.pastOrdersCount || 0),
      Number(profileUpdates.pastOrdersCount || 0)
    ),
    lastOrderSummary: profileUpdates.lastOrderSummary || baseMemory.profile.lastOrderSummary,
  });

  // Dynamically update or inherit cached Persona in Redis so future turns need zero recalculation
  const mergedPersona = normalizeCustomerPersona({
    ...baseMemory.persona,
    ...(personaUpdates || {}),
    ...(userMessage || aiReplyMessage
      ? deriveCustomerPersonaFromMessages(
          [userMessage, aiReplyMessage].filter(Boolean),
          baseMemory.persona,
          personaUpdates?.salutation || baseMemory.persona?.salutation
        )
      : {}),
  });

  const nextMemory = {
    isReturningCustomer: Boolean(
      baseMemory.isReturningCustomer ||
        mergedProfile.pastOrdersCount > 0 ||
        Boolean(mergedProfile.phone && mergedProfile.address)
    ),
    profile: mergedProfile,
    persona: mergedPersona,
    messages: trimmedMessages,
  };

  if (redis) {
    try {
      await redis.set(key, JSON.stringify(nextMemory), 'EX', SESSION_TTL_SECONDS);
    } catch (err) {
      console.warn('[Redis] Failed to update session cache:', err?.message || err);
    }
  }

  // Non-blocking background write to Appwrite so response latency stays < 1s
  if (typeof persistToAppwrite === 'function') {
    setImmediate(() => {
      Promise.resolve(
        persistToAppwrite({
          channel,
          customerId,
          memory: nextMemory,
          profileUpdates: mergedProfile,
        })
      ).catch((err) => {
        console.warn('[Appwrite Background Write-Behind Error]:', err?.message || err);
      });
    });
  }

  return {
    key,
    memory: nextMemory,
  };
}
