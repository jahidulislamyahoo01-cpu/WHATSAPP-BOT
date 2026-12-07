import crypto from 'crypto';
import axios, { type AxiosInstance } from 'axios';

const DEFAULT_APPWRITE_ENDPOINT = 'https://sgp.cloud.appwrite.io/v1';

export const APPWRITE_COLLECTIONS = {
  SETTINGS: 'app_settings',
  ORDERS: 'orders',
  SESSIONS: 'chat_sessions',
} as const;

let cachedClient: AxiosInstance | null = null;
let cachedConfigSig = '';
let schemaInitialized = false;
let schemaInitPromise: Promise<boolean> | null = null;
let runtimeFallbackConfig: {
  endpoint?: string;
  projectId?: string;
  databaseId?: string;
  apiKey?: string;
} = {};

// Hash deduplication caches to prevent redundant writes
const lastSavedDocHashes = new Map<string, string>();
const pendingSessionTimers = new Map<string, NodeJS.Timeout>();
const pendingSessionPayloads = new Map<string, any>();

function cleanEnvVal(v: unknown): string {
  return String(v || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

function normalizeAppwriteEndpoint(raw: string): string {
  let ep = cleanEnvVal(raw || DEFAULT_APPWRITE_ENDPOINT).replace(/\/+$/, '');
  if (!ep) return DEFAULT_APPWRITE_ENDPOINT;
  if (!/^https?:\/\//i.test(ep)) ep = `https://${ep}`;
  try {
    const parsed = new URL(ep);
    const host = parsed.hostname.toLowerCase();
    // Guard against accidental copy-paste of non-Appwrite domains (e.g. google.com) into Render env vars
    if (!host || /(^|\.)google\.com$|(^|\.)gmail\.com$|(^|\.)github\.com$/.test(host)) {
      return DEFAULT_APPWRITE_ENDPOINT;
    }
  } catch {
    return DEFAULT_APPWRITE_ENDPOINT;
  }
  if (!/\/v1$/i.test(ep)) ep = `${ep}/v1`;
  return ep;
}

export function setRuntimeAppwriteConfig(cfg: {
  endpoint?: string;
  projectId?: string;
  databaseId?: string;
  apiKey?: string;
}) {
  runtimeFallbackConfig = {
    endpoint: cfg.endpoint ? cleanEnvVal(cfg.endpoint) : runtimeFallbackConfig.endpoint,
    projectId: cfg.projectId ? cleanEnvVal(cfg.projectId) : runtimeFallbackConfig.projectId,
    databaseId: cfg.databaseId ? cleanEnvVal(cfg.databaseId) : runtimeFallbackConfig.databaseId,
    apiKey: cfg.apiKey ? cleanEnvVal(cfg.apiKey) : runtimeFallbackConfig.apiKey,
  };
  cachedClient = null;
  cachedConfigSig = '';
  schemaInitialized = false;
}

function getAppwriteConfig() {
  const projectId = cleanEnvVal(process.env.APPWRITE_PROJECT_ID) || cleanEnvVal(runtimeFallbackConfig.projectId);
  const databaseId = cleanEnvVal(process.env.APPWRITE_DATABASE_ID) || cleanEnvVal(runtimeFallbackConfig.databaseId);
  const apiKey = cleanEnvVal(process.env.APPWRITE_API_KEY) || cleanEnvVal(runtimeFallbackConfig.apiKey);
  const rawEndpoint = cleanEnvVal(process.env.APPWRITE_ENDPOINT) || cleanEnvVal(runtimeFallbackConfig.endpoint);
  const endpoint = normalizeAppwriteEndpoint(rawEndpoint || DEFAULT_APPWRITE_ENDPOINT);
  return { endpoint, projectId, databaseId, apiKey };
}

export function isAppwriteConfigured(): boolean {
  const { endpoint, projectId, databaseId, apiKey } = getAppwriteConfig();
  return Boolean(endpoint && projectId && databaseId && apiKey);
}

const appwriteDiag: {
  endpointHost: string | null;
  databaseIdSuffix: string | null;
  probeStatus: number | null;
  lastError: string | null;
  lastDurationMs: number | null;
  settingsLoaded: boolean;
  ordersLoaded: number;
  sessionsLoaded: number;
  sessionsHydrationInProgress: boolean;
} = {
  endpointHost: null,
  databaseIdSuffix: null,
  probeStatus: null,
  lastError: null,
  lastDurationMs: null,
  settingsLoaded: false,
  ordersLoaded: 0,
  sessionsLoaded: 0,
  sessionsHydrationInProgress: false,
};

export function getAppwriteDiagnostics() {
  const { endpoint, databaseId } = getAppwriteConfig();
  let endpointHost: string | null = appwriteDiag.endpointHost;
  try {
    if (!endpointHost && endpoint) endpointHost = new URL(endpoint).hostname;
  } catch {}
  return {
    ...appwriteDiag,
    endpointHost,
    databaseIdSuffix: databaseId ? `...${databaseId.slice(-4)}` : null,
  };
}

export function getAppwriteStatusSummary() {
  const { endpoint, projectId, databaseId, apiKey } = getAppwriteConfig();
  const missingVars: string[] = [];
  if (!projectId) missingVars.push('APPWRITE_PROJECT_ID');
  if (!databaseId) missingVars.push('APPWRITE_DATABASE_ID');
  if (!apiKey) missingVars.push('APPWRITE_API_KEY');
  return {
    configured: Boolean(endpoint && projectId && databaseId && apiKey),
    endpoint,
    projectId,
    databaseId,
    hasApiKey: Boolean(apiKey),
    missingVars,
    schemaInitialized,
  };
}

function getClient(overrideEndpoint?: string): AxiosInstance | null {
  const { endpoint: cfgEndpoint, projectId, databaseId, apiKey } = getAppwriteConfig();
  const endpoint = overrideEndpoint ? normalizeAppwriteEndpoint(overrideEndpoint) : cfgEndpoint;
  if (!endpoint || !projectId || !databaseId || !apiKey) return null;

  const sig = `${endpoint}|${projectId}|${databaseId}|${apiKey.slice(0, 12)}`;
  if (!cachedClient || cachedConfigSig !== sig) {
    cachedClient = axios.create({
      baseURL: `${endpoint}/databases/${databaseId}`,
      timeout: 45000,
      headers: {
        'X-Appwrite-Project': projectId,
        'X-Appwrite-Key': apiKey,
        'Content-Type': 'application/json',
      },
      validateStatus: () => true,
    });
    cachedConfigSig = sig;
  }
  return cachedClient;
}

function computeHash(obj: any): string {
  try {
    return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
  } catch {
    return String(Math.random());
  }
}

export function toAppwriteDocId(rawId: string): string {
  const clean = String(rawId || '').trim();
  if (/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(clean)) {
    return clean;
  }
  return 'h_' + crypto.createHash('sha256').update(clean).digest('hex').slice(0, 32);
}

async function ensureCollectionWithAttributes(
  client: AxiosInstance,
  collectionId: string,
  name: string,
  attributes: Array<{ key: string; size: number; required: boolean }>
): Promise<boolean> {
  const getCol = await client.get(`/collections/${collectionId}`);
  if (getCol.status === 404) {
    const createCol = await client.post('/collections', {
      collectionId,
      name,
    });
    if (createCol.status >= 400 && createCol.status !== 409) {
      console.warn(`[Appwrite] Failed to create collection ${collectionId}:`, createCol.status, createCol.data);
      return false;
    }
  } else if (getCol.status >= 400) {
    console.warn(`[Appwrite] Failed to check collection ${collectionId}:`, getCol.status, getCol.data);
    return false;
  }

  const attrsRes = await client.get(`/collections/${collectionId}/attributes`);
  const existingAttrs: any[] = Array.isArray(attrsRes.data?.attributes) ? attrsRes.data.attributes : [];
  const existingKeys = new Set(existingAttrs.map((a) => a.key));

  let createdAny = false;
  for (const attr of attributes) {
    if (!existingKeys.has(attr.key)) {
      const res = await client.post(`/collections/${collectionId}/attributes/string`, {
        key: attr.key,
        size: attr.size,
        required: attr.required,
      });
      if (res.status < 400 || res.status === 409) {
        createdAny = true;
      } else {
        console.warn(`[Appwrite] Attribute creation notice (${collectionId}.${attr.key}):`, res.status, res.data);
      }
    }
  }

  if (createdAny || existingAttrs.some((a) => a.status !== 'available')) {
    const requiredKeys = attributes.map((a) => a.key);
    for (let attempt = 0; attempt < 25; attempt++) {
      await new Promise((r) => setTimeout(r, 400));
      const checkRes = await client.get(`/collections/${collectionId}/attributes`);
      const list: any[] = Array.isArray(checkRes.data?.attributes) ? checkRes.data.attributes : [];
      const allReady = requiredKeys.every((k) => list.some((a) => a.key === k && a.status === 'available'));
      if (allReady) break;
    }
  }

  return true;
}

async function probeAppwriteRegion(client: AxiosInstance): Promise<AxiosInstance> {
  let probeStatus: number | null = null;
  let probeData: any = null;
  let probeErrMsg = '';
  try {
    const probe = await client.get('/collections');
    probeStatus = probe.status;
    probeData = probe.data;
  } catch (e: any) {
    probeErrMsg = String(e?.message || e).slice(0, 80);
  }

  appwriteDiag.probeStatus = probeStatus;
  try {
    appwriteDiag.endpointHost = new URL(getAppwriteConfig().endpoint).hostname;
  } catch {}

  const isValidAppwriteJson =
    probeStatus !== null &&
    probeStatus >= 200 &&
    probeStatus < 300 &&
    probeData &&
    typeof probeData === 'object' &&
    Array.isArray(probeData.collections);

  if (isValidAppwriteJson) {
    appwriteDiag.lastError = null;
    return client;
  }

  const regions = [
    'https://sgp.cloud.appwrite.io/v1',
    'https://fra.cloud.appwrite.io/v1',
    'https://nyc.cloud.appwrite.io/v1',
    'https://syd.cloud.appwrite.io/v1',
    'https://tor.cloud.appwrite.io/v1',
  ];
  for (const regEp of regions) {
    const testClient = getClient(regEp);
    if (!testClient) continue;
    try {
      const r = await testClient.get('/collections');
      if (r.status >= 200 && r.status < 300 && r.data && typeof r.data === 'object' && Array.isArray(r.data.collections)) {
        process.env.APPWRITE_ENDPOINT = regEp;
        runtimeFallbackConfig.endpoint = regEp;
        cachedClient = null;
        cachedConfigSig = '';
        appwriteDiag.probeStatus = r.status;
        appwriteDiag.lastError = null;
        try {
          appwriteDiag.endpointHost = new URL(regEp).hostname;
        } catch {}
        console.log(`[Appwrite] Auto-selected verified regional endpoint: ${regEp}`);
        return getClient() || testClient;
      }
    } catch {
      // try next region
    }
  }

  appwriteDiag.lastError =
    probeErrMsg ||
    `probe_${probeStatus ?? 'err'}:${String(probeData?.message || (probeStatus === 200 ? 'non_appwrite_response' : 'unauthorized_or_not_found')).slice(0, 80)}`;
  return client;
}

export async function ensureAppwriteSchema(): Promise<boolean> {
  if (schemaInitialized) return true;
  if (schemaInitPromise) return schemaInitPromise;

  let client = getClient();
  if (!client) return false;

  schemaInitPromise = (async () => {
    try {
      client = await probeAppwriteRegion(client!);

      const [okSettings, okOrders, okSessions] = await Promise.all([
        ensureCollectionWithAttributes(
          client!,
          APPWRITE_COLLECTIONS.SETTINGS,
          'App Settings & Knowledge',
          [
            { key: 'payload', size: 1000000, required: true },
            { key: 'updatedAt', size: 64, required: false },
          ]
        ),
        ensureCollectionWithAttributes(
          client!,
          APPWRITE_COLLECTIONS.ORDERS,
          'Orders',
          [
            { key: 'orderId', size: 128, required: true },
            { key: 'updatedAt', size: 64, required: false },
            { key: 'payload', size: 250000, required: true },
          ]
        ),
        ensureCollectionWithAttributes(
          client!,
          APPWRITE_COLLECTIONS.SESSIONS,
          'Chat Sessions',
          [
            { key: 'sessionId', size: 255, required: true },
            { key: 'updatedAt', size: 64, required: false },
            { key: 'payload', size: 1000000, required: true },
          ]
        ),
      ]);

      schemaInitialized = okSettings && okOrders && okSessions;
      if (schemaInitialized) {
        console.log('[Appwrite] Database schema verified & ready.');
      }
      return schemaInitialized;
    } catch (err: any) {
      console.warn('[Appwrite] Schema check failed:', err?.message || err);
      return false;
    } finally {
      schemaInitPromise = null;
    }
  })();

  return schemaInitPromise;
}

async function upsertDocument(
  collectionId: string,
  docId: string,
  data: Record<string, any>,
  dedupeKey?: string
): Promise<boolean> {
  const client = getClient();
  if (!client) return false;
  if (!(await ensureAppwriteSchema())) return false;

  const cacheKey = `${collectionId}:${docId}`;
  const hash = computeHash(dedupeKey ? data[dedupeKey] : data);
  if (lastSavedDocHashes.get(cacheKey) === hash) {
    return true;
  }

  try {
    // Try update first (most common case after initial creation)
    const patchRes = await client.patch(`/collections/${collectionId}/documents/${docId}`, { data });
    if (patchRes.status >= 200 && patchRes.status < 300) {
      lastSavedDocHashes.set(cacheKey, hash);
      return true;
    }

    if (patchRes.status === 404) {
      const postRes = await client.post(`/collections/${collectionId}/documents`, {
        documentId: docId,
        data,
      });
      if (postRes.status >= 200 && postRes.status < 300) {
        lastSavedDocHashes.set(cacheKey, hash);
        return true;
      }
      if (postRes.status === 409) {
        const retryPatch = await client.patch(`/collections/${collectionId}/documents/${docId}`, { data });
        if (retryPatch.status >= 200 && retryPatch.status < 300) {
          lastSavedDocHashes.set(cacheKey, hash);
          return true;
        }
      }
      console.warn(`[Appwrite] Insert failed (${collectionId}/${docId}):`, postRes.status, postRes.data?.message || postRes.data);
      return false;
    }

    console.warn(`[Appwrite] Update failed (${collectionId}/${docId}):`, patchRes.status, patchRes.data?.message || patchRes.data);
    return false;
  } catch (err: any) {
    console.warn(`[Appwrite] Upsert error (${collectionId}/${docId}):`, err?.message || err);
    return false;
  }
}

async function listAllDocuments(
  collectionId: string,
  options?: { pageSize?: number; orderDescAttr?: string; onPage?: (docs: any[]) => void }
): Promise<any[]> {
  const client = getClient();
  if (!client) return [];

  const pageSize = Math.max(5, Math.min(100, options?.pageSize || 100));
  let orderAttr = options?.orderDescAttr || '';
  const allDocs: any[] = [];
  let cursorAfter: string | null = null;

  try {
    for (let page = 0; page < 200; page++) {
      const queries: string[] = [JSON.stringify({ method: 'limit', values: [pageSize] })];
      if (orderAttr) {
        queries.push(JSON.stringify({ method: 'orderDesc', attribute: orderAttr }));
      }
      if (cursorAfter) {
        queries.push(JSON.stringify({ method: 'cursorAfter', values: [cursorAfter] }));
      }
      const qs = queries.map((q) => `queries[]=${encodeURIComponent(q)}`).join('&');

      let res = await client.get(`/collections/${collectionId}/documents?${qs}`);
      // Fallback cleanly if orderDesc attribute isn't indexed on an older collection
      if (res.status === 400 && orderAttr && page === 0) {
        orderAttr = '';
        const fallbackQs = [JSON.stringify({ method: 'limit', values: [pageSize] })]
          .map((q) => `queries[]=${encodeURIComponent(q)}`)
          .join('&');
        res = await client.get(`/collections/${collectionId}/documents?${fallbackQs}`);
      }
      // Retry once on transient 5xx
      if (res.status >= 500) {
        await new Promise((r) => setTimeout(r, 600));
        res = await client.get(`/collections/${collectionId}/documents?${qs}`);
      }

      if (res.status === 404) {
        appwriteDiag.lastError = `collection_404:${collectionId}`;
        return [];
      }
      if (res.status >= 400) {
        const msg = String(res.data?.message || res.status);
        appwriteDiag.lastError = `list_${collectionId}_${res.status}:${msg.slice(0, 80)}`;
        console.warn(`[Appwrite] List failed (${collectionId}):`, res.status, msg);
        break;
      }
      if (!res.data || typeof res.data !== 'object' || !Array.isArray(res.data.documents)) {
        appwriteDiag.lastError = `invalid_json_${collectionId}`;
        break;
      }
      const docs: any[] = res.data.documents;
      if (docs.length === 0) break;
      allDocs.push(...docs);
      if (options?.onPage) {
        try {
          options.onPage(docs);
        } catch {}
      }
      if (docs.length < pageSize) break;
      cursorAfter = docs[docs.length - 1].$id;
    }
  } catch (err: any) {
    appwriteDiag.lastError = `list_${collectionId}_err:${String(err?.message || err).slice(0, 80)}`;
    console.warn(`[Appwrite] List error (${collectionId}):`, err?.message || err);
  }

  return allDocs;
}

function buildSafeSessionJson(session: any): string {
  const rawJson = JSON.stringify(session);
  if (Buffer.byteLength(rawJson, 'utf8') <= 850_000) return rawJson;

  // Compact oversized inline base64 blobs on messages while keeping all http(s)/proxy image URLs intact
  const msgs = Array.isArray(session.messages) ? [...session.messages] : [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    if (m && typeof m.image === 'string' && !m.image.startsWith('http') && m.image.length > 60_000) {
      msgs[i] = { ...m, image: undefined };
    }
    if (m && typeof m.text === 'string' && /^data:image\//i.test(m.text) && m.text.length > 60_000) {
      msgs[i] = { ...msgs[i], text: '[Customer sent an image attachment]' };
    }
  }
  const compact = JSON.stringify({ ...session, messages: msgs });
  if (Buffer.byteLength(compact, 'utf8') <= 950_000) return compact;

  // If still huge, keep the most recent 120 messages
  return JSON.stringify({ ...session, messages: msgs.slice(-120) });
}

function buildSafeKnowledgeJson(data: any): string {
  const sanitizedCrawledPages = Array.isArray(data.crawledPages)
    ? data.crawledPages.map((p: any) => ({
        id: p.id,
        url: p.url,
        title: p.title || 'Gift Ghor Page',
        pageType: p.pageType || 'page',
        status: p.status || 'success',
        wordCount: p.wordCount || 0,
        itemsFound: p.itemsFound || 1,
        crawledAt: p.crawledAt || new Date().toISOString(),
        contentSummary: typeof p.contentSummary === 'string' ? p.contentSummary.slice(0, 2000) : '',
      }))
    : [];

  const sanitizedUploadedFiles = Array.isArray(data.uploadedFiles)
    ? data.uploadedFiles.map((f: any) => ({
        ...f,
        rawContent: typeof f.rawContent === 'string' ? f.rawContent.slice(0, 4000) : '',
      }))
    : [];

  const payload = {
    products: Array.isArray(data.products) ? data.products : [],
    crawledPages: sanitizedCrawledPages,
    uploadedFiles: sanitizedUploadedFiles,
    faqs: Array.isArray(data.faqs) ? data.faqs : [],
    lastTrainedAt: data.lastTrainedAt,
    trainingVersion: data.trainingVersion,
  };

  let json = JSON.stringify(payload);
  if (Buffer.byteLength(json, 'utf8') > 850_000) {
    payload.crawledPages = payload.crawledPages.map((p: any) => ({
      ...p,
      contentSummary: typeof p.contentSummary === 'string' ? p.contentSummary.slice(0, 500) : '',
    }));
    json = JSON.stringify(payload);
  }
  return json;
}

export async function saveSettingsToAppwrite(data: {
  adminPasswordHash: string;
  botInstructions?: string;
  adminSettings?: any;
  teamMembers?: any[];
  branding: any;
  deliveryPolicy: any;
  products: any[];
  crawledPages: any[];
  uploadedFiles: any[];
  faqs: any[];
  lastTrainedAt: string;
  trainingVersion: number;
}): Promise<boolean> {
  if (!isAppwriteConfigured()) return false;

  let cleanAdminSettings = data.adminSettings;
  if (cleanAdminSettings && typeof cleanAdminSettings === 'object') {
    const { geminiUsageStats: _g, appwriteApiKey: _awKey, ...rest } = cleanAdminSettings;
    cleanAdminSettings = rest;
  }

  const nowIso = new Date().toISOString();
  const globalPayload = JSON.stringify({
    adminPasswordHash: data.adminPasswordHash,
    botInstructions: data.botInstructions,
    adminSettings: cleanAdminSettings,
    teamMembers: data.teamMembers || [],
    branding: data.branding,
    deliveryPolicy: data.deliveryPolicy,
    lastTrainedAt: data.lastTrainedAt,
    trainingVersion: data.trainingVersion,
  });

  const kbPayload = buildSafeKnowledgeJson(data);

  const [okGlobal, okKb] = await Promise.all([
    upsertDocument(APPWRITE_COLLECTIONS.SETTINGS, 'global', { payload: globalPayload, updatedAt: nowIso }, 'payload'),
    upsertDocument(APPWRITE_COLLECTIONS.SETTINGS, 'knowledge_base', { payload: kbPayload, updatedAt: nowIso }, 'payload'),
  ]);

  return okGlobal && okKb;
}

export async function saveZendeskCredentialsToAppwrite(zdConfig: Record<string, any>): Promise<boolean> {
  if (!isAppwriteConfigured() || !zdConfig) return false;
  return upsertDocument(
    APPWRITE_COLLECTIONS.SETTINGS,
    'zendesk_credentials',
    {
      payload: JSON.stringify(zdConfig),
      updatedAt: new Date().toISOString(),
    },
    'payload'
  );
}

export async function saveFacebookCredentialsToAppwrite(fbConfig: Record<string, any>): Promise<boolean> {
  if (!isAppwriteConfigured() || !fbConfig) return false;
  return upsertDocument(
    APPWRITE_COLLECTIONS.SETTINGS,
    'facebook_credentials',
    {
      payload: JSON.stringify(fbConfig),
      updatedAt: new Date().toISOString(),
    },
    'payload'
  );
}

export async function saveSecurityAuditToAppwrite(audit: {
  loginHistory: any[];
  unauthorizedLoginAttempts: any[];
  blockedIps: any[];
}): Promise<boolean> {
  if (!isAppwriteConfigured() || !audit) return false;
  const payload = JSON.stringify({
    loginHistory: Array.isArray(audit.loginHistory) ? audit.loginHistory.slice(0, 150) : [],
    unauthorizedLoginAttempts: Array.isArray(audit.unauthorizedLoginAttempts)
      ? audit.unauthorizedLoginAttempts.slice(0, 150)
      : [],
    blockedIps: Array.isArray(audit.blockedIps) ? audit.blockedIps : [],
    updatedAt: new Date().toISOString(),
  });
  return upsertDocument(
    APPWRITE_COLLECTIONS.SETTINGS,
    'security_audit',
    {
      payload,
      updatedAt: new Date().toISOString(),
    },
    'payload'
  );
}

export async function saveOrderToAppwrite(order: any): Promise<boolean> {
  if (!isAppwriteConfigured() || !order || !order.id) return false;
  const docId = toAppwriteDocId(order.id);
  const { updatedAt: _u, ...rest } = order;
  return upsertDocument(
    APPWRITE_COLLECTIONS.ORDERS,
    docId,
    {
      orderId: String(order.id).slice(0, 128),
      updatedAt: String(order.updatedAt || order.createdAt || new Date().toISOString()),
      payload: JSON.stringify(rest),
    },
    'payload'
  );
}

export async function deleteOrderFromAppwrite(orderId: string): Promise<boolean> {
  const client = getClient();
  if (!client || !orderId) return false;
  const docId = toAppwriteDocId(orderId);
  try {
    const res = await client.delete(`/collections/${APPWRITE_COLLECTIONS.ORDERS}/documents/${docId}`);
    lastSavedDocHashes.delete(`${APPWRITE_COLLECTIONS.ORDERS}:${docId}`);
    return res.status < 400 || res.status === 404;
  } catch (err: any) {
    console.warn('[Appwrite] Delete order error:', err?.message || err);
    return false;
  }
}

export async function saveSessionToAppwrite(session: any): Promise<boolean> {
  if (!isAppwriteConfigured() || !session || !session.id) return false;
  const docId = toAppwriteDocId(session.id);
  const { updatedAt: _u, ...rest } = session;
  return upsertDocument(
    APPWRITE_COLLECTIONS.SESSIONS,
    docId,
    {
      sessionId: String(session.id).slice(0, 255),
      updatedAt: String(session.lastActivity || new Date().toISOString()),
      payload: buildSafeSessionJson(rest),
    },
    'payload'
  );
}

export async function deleteSessionFromAppwrite(sessionId: string): Promise<boolean> {
  const client = getClient();
  if (!client || !sessionId) return false;
  const docId = toAppwriteDocId(sessionId);
  try {
    const res = await client.delete(`/collections/${APPWRITE_COLLECTIONS.SESSIONS}/documents/${docId}`);
    lastSavedDocHashes.delete(`${APPWRITE_COLLECTIONS.SESSIONS}:${docId}`);
    return res.status < 400 || res.status === 404;
  } catch (err: any) {
    console.warn('[Appwrite] Delete session error:', err?.message || err);
    return false;
  }
}

export function queueSessionSyncToAppwrite(session: any, delayMs: number = 2500): void {
  if (!isAppwriteConfigured() || !session || !session.id) return;
  const sid = String(session.id);
  pendingSessionPayloads.set(sid, session);
  if (pendingSessionTimers.has(sid)) return;
  const timer = setTimeout(() => {
    pendingSessionTimers.delete(sid);
    const latest = pendingSessionPayloads.get(sid);
    pendingSessionPayloads.delete(sid);
    if (latest) {
      saveSessionToAppwrite(latest).catch(() => {});
    }
  }, delayMs);
  pendingSessionTimers.set(sid, timer);
}

function parseAppwriteSessionDocs(docs: any[]): Record<string, any> {
  const sessions: Record<string, any> = {};
  for (const d of docs) {
    try {
      const parsed = typeof d.payload === 'string' ? JSON.parse(d.payload) : null;
      const sid = parsed?.id || d.sessionId || d.$id;
      if (parsed && sid) {
        sessions[sid] = {
          ...parsed,
          id: sid,
        };
        lastSavedDocHashes.set(`${APPWRITE_COLLECTIONS.SESSIONS}:${d.$id}`, computeHash(d.payload));
      }
    } catch {
      // ignore malformed doc
    }
  }
  return sessions;
}

export async function loadCoreStateFromAppwrite(): Promise<{
  settings?: any;
  knowledgeBase?: any;
  zendeskCredentials?: any;
  facebookCredentials?: any;
  securityAudit?: {
    loginHistory?: any[];
    unauthorizedLoginAttempts?: any[];
    blockedIps?: any[];
    updatedAt?: string;
  };
  orders?: Record<string, any>;
} | null> {
  if (!isAppwriteConfigured()) return null;
  const client = getClient();
  if (!client) return null;

  const t0 = Date.now();
  try {
    await probeAppwriteRegion(client);

    const result: {
      settings?: any;
      knowledgeBase?: any;
      zendeskCredentials?: any;
      facebookCredentials?: any;
      securityAudit?: {
        loginHistory?: any[];
        unauthorizedLoginAttempts?: any[];
        blockedIps?: any[];
        updatedAt?: string;
      };
      orders?: Record<string, any>;
    } = {};

    const [settingsDocs, orderDocs] = await Promise.all([
      listAllDocuments(APPWRITE_COLLECTIONS.SETTINGS, { pageSize: 50 }),
      listAllDocuments(APPWRITE_COLLECTIONS.ORDERS, { pageSize: 100 }),
    ]);

    for (const d of settingsDocs) {
      try {
        const parsed = typeof d.payload === 'string' ? JSON.parse(d.payload) : null;
        if (!parsed) continue;
        lastSavedDocHashes.set(`${APPWRITE_COLLECTIONS.SETTINGS}:${d.$id}`, computeHash(d.payload));
        if (d.$id === 'global') {
          result.settings = { ...parsed, updatedAt: parsed.updatedAt || d.updatedAt || d.$updatedAt };
        } else if (d.$id === 'knowledge_base') {
          result.knowledgeBase = { ...parsed, updatedAt: parsed.updatedAt || d.updatedAt || d.$updatedAt };
        } else if (d.$id === 'zendesk_credentials') {
          result.zendeskCredentials = { ...parsed, updatedAt: d.updatedAt };
        } else if (d.$id === 'facebook_credentials') {
          result.facebookCredentials = { ...parsed, updatedAt: d.updatedAt };
        } else if (d.$id === 'security_audit') {
          result.securityAudit = { ...parsed, updatedAt: parsed.updatedAt || d.updatedAt || d.$updatedAt };
        }
      } catch {
        // ignore malformed json
      }
    }

    if (orderDocs.length > 0) {
      const orders: Record<string, any> = {};
      for (const d of orderDocs) {
        try {
          const parsed = typeof d.payload === 'string' ? JSON.parse(d.payload) : null;
          const oid = parsed?.id || d.orderId || d.$id;
          if (parsed && oid) {
            orders[oid] = {
              ...parsed,
              id: oid,
              updatedAt: parsed.updatedAt || d.updatedAt,
            };
            lastSavedDocHashes.set(`${APPWRITE_COLLECTIONS.ORDERS}:${d.$id}`, computeHash(d.payload));
          }
        } catch {
          // ignore malformed doc
        }
      }
      result.orders = orders;
    }

    appwriteDiag.settingsLoaded = Boolean(result.settings);
    appwriteDiag.ordersLoaded = Object.keys(result.orders || {}).length;
    appwriteDiag.lastDurationMs = Date.now() - t0;
    if (settingsDocs.length > 0 && orderDocs.length > 0) {
      schemaInitialized = true;
    }
    console.log(
      `[Appwrite] Core loaded in ${appwriteDiag.lastDurationMs}ms: ${appwriteDiag.ordersLoaded} orders, settings=${appwriteDiag.settingsLoaded}, zdCreds=${Boolean(result.zendeskCredentials)}`
    );
    return result;
  } catch (err: any) {
    appwriteDiag.lastError = `core_err:${String(err?.message || err).slice(0, 80)}`;
    console.warn('[Appwrite] loadCoreStateFromAppwrite error:', err?.message || err);
    return null;
  }
}

export async function loadSessionsFromAppwrite(
  onBatch?: (batchSessions: Record<string, any>) => void
): Promise<Record<string, any>> {
  if (!isAppwriteConfigured()) return {};
  const client = getClient();
  if (!client) return {};

  const t0 = Date.now();
  appwriteDiag.sessionsHydrationInProgress = true;
  const allSessions: Record<string, any> = {};
  try {
    await listAllDocuments(APPWRITE_COLLECTIONS.SESSIONS, {
      pageSize: 20,
      orderDescAttr: 'updatedAt',
      onPage: (docs) => {
        const parsedBatch = parseAppwriteSessionDocs(docs);
        Object.assign(allSessions, parsedBatch);
        appwriteDiag.sessionsLoaded = Object.keys(allSessions).length;
        if (onBatch && Object.keys(parsedBatch).length > 0) {
          onBatch(parsedBatch);
        }
      },
    });
    appwriteDiag.sessionsLoaded = Object.keys(allSessions).length;
    appwriteDiag.lastDurationMs = (appwriteDiag.lastDurationMs || 0) + (Date.now() - t0);
    console.log(`[Appwrite] Loaded ${appwriteDiag.sessionsLoaded} chat sessions in ${Date.now() - t0}ms`);
  } catch (err: any) {
    appwriteDiag.lastError = `sessions_err:${String(err?.message || err).slice(0, 80)}`;
    console.warn('[Appwrite] loadSessionsFromAppwrite error:', err?.message || err);
  } finally {
    appwriteDiag.sessionsHydrationInProgress = false;
  }
  return allSessions;
}

export async function loadStateFromAppwrite(): Promise<{
  settings?: any;
  knowledgeBase?: any;
  zendeskCredentials?: any;
  facebookCredentials?: any;
  orders?: Record<string, any>;
  sessions?: Record<string, any>;
} | null> {
  if (!isAppwriteConfigured()) return null;
  const core = await loadCoreStateFromAppwrite();
  if (!core) return null;
  const sessions = await loadSessionsFromAppwrite();
  return {
    ...core,
    sessions: Object.keys(sessions).length > 0 ? sessions : undefined,
  };
}

export async function syncAllToAppwrite(
  dbData: any,
  options?: { forceFullSync?: boolean; batchSize?: number; zdPayload?: Record<string, any>; fbPayload?: Record<string, any> }
): Promise<{
  ok: boolean;
  ordersSynced: number;
  sessionsSynced: number;
  settingsSynced: boolean;
}> {
  if (!isAppwriteConfigured() || !dbData) {
    return { ok: false, ordersSynced: 0, sessionsSynced: 0, settingsSynced: false };
  }

  if (options?.forceFullSync) {
    lastSavedDocHashes.clear();
  }

  const ready = await ensureAppwriteSchema();
  if (!ready) {
    return { ok: false, ordersSynced: 0, sessionsSynced: 0, settingsSynced: false };
  }

  const settingsSynced = await saveSettingsToAppwrite(dbData);
  if (options?.zdPayload) {
    await saveZendeskCredentialsToAppwrite(options.zdPayload);
  }
  if (options?.fbPayload) {
    await saveFacebookCredentialsToAppwrite(options.fbPayload);
  }

  const batchSize = Math.max(1, Math.min(20, options?.batchSize || 10));
  let ordersSynced = 0;
  const orderList = Object.values(dbData.orders || {}) as any[];
  for (let i = 0; i < orderList.length; i += batchSize) {
    const chunk = orderList.slice(i, i + batchSize);
    const results = await Promise.all(chunk.map((o) => saveOrderToAppwrite(o)));
    ordersSynced += results.filter(Boolean).length;
  }

  let sessionsSynced = 0;
  const sessionList = Object.values(dbData.sessions || {}) as any[];
  for (let i = 0; i < sessionList.length; i += batchSize) {
    const chunk = sessionList.slice(i, i + batchSize);
    const results = await Promise.all(chunk.map((s) => saveSessionToAppwrite(s)));
    sessionsSynced += results.filter(Boolean).length;
  }

  console.log(`[Appwrite] Sync completed: settings=${settingsSynced}, orders=${ordersSynced}/${orderList.length}, sessions=${sessionsSynced}/${sessionList.length}`);
  return {
    ok: settingsSynced && ordersSynced === orderList.length && sessionsSynced === sessionList.length,
    ordersSynced,
    sessionsSynced,
    settingsSynced,
  };
}

function normalizePhoneTail(phone: unknown): string {
  const raw = String(phone || '')
    .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    .replace(/\D/g, '');
  return raw.length >= 10 ? raw.slice(-10) : '';
}

function formatSingleOrderSummary(order: any): string {
  if (!order) return '';
  const ordNum = order.orderNumber || order.id || 'Order';
  const item = order.productName || 'Gift Ghor Item';
  const qty = Number(order.quantity || 1);
  const total = Number(order.totalAmount || order.codAmount || 0);
  const status = order.status || 'pending';
  const dateStr = order.createdAt ? String(order.createdAt).slice(0, 10) : '';
  return `#${ordNum}: ${item}${qty > 1 ? ` x${qty}` : ''} (BDT ${total}, status: ${status}${dateStr ? `, ${dateStr}` : ''})`;
}

/**
 * Step B (Redis Cache Miss): Queries Appwrite ONCE to retrieve the customer's
 * stored session document (last 15 chat messages + profile) and past orders.
 */
export async function fetchCustomerContextFromAppwriteOnce(params: {
  sessionId: string;
  customerId?: string;
  channel?: string;
  phone?: string;
}): Promise<{
  found: boolean;
  profile: {
    name: string | null;
    phone: string | null;
    address: string | null;
    pastOrdersCount: number;
    lastOrderSummary: string | null;
  };
  messages: any[];
  sessionRecord: any | null;
  pastOrders: any[];
}> {
  const emptyResult = {
    found: false,
    profile: {
      name: null,
      phone: null,
      address: null,
      pastOrdersCount: 0,
      lastOrderSummary: null,
    },
    messages: [] as any[],
    sessionRecord: null as any,
    pastOrders: [] as any[],
  };

  if (!isAppwriteConfigured() || !params?.sessionId) {
    return emptyResult;
  }

  const client = getClient();
  if (!client) return emptyResult;

  try {
    const docId = toAppwriteDocId(params.sessionId);
    const orderQueries = [
      `queries[]=${encodeURIComponent(JSON.stringify({ method: 'limit', values: [100] }))}`,
      `queries[]=${encodeURIComponent(JSON.stringify({ method: 'orderDesc', attribute: 'updatedAt' }))}`,
    ].join('&');

    // Run single session doc lookup + single orders snapshot lookup in parallel
    const [sessionRes, ordersResRaw] = await Promise.all([
      client.get(`/collections/${APPWRITE_COLLECTIONS.SESSIONS}/documents/${docId}`).catch(() => null),
      client.get(`/collections/${APPWRITE_COLLECTIONS.ORDERS}/documents?${orderQueries}`).catch(() => null),
    ]);

    let ordersRes = ordersResRaw;
    if (ordersRes && ordersRes.status === 400) {
      const fallbackOrderQuery = `queries[]=${encodeURIComponent(JSON.stringify({ method: 'limit', values: [100] }))}`;
      ordersRes = await client
        .get(`/collections/${APPWRITE_COLLECTIONS.ORDERS}/documents?${fallbackOrderQuery}`)
        .catch(() => ordersResRaw);
    }

    let sessionRecord: any = null;
    if (sessionRes && sessionRes.status >= 200 && sessionRes.status < 300 && sessionRes.data?.payload) {
      try {
        sessionRecord = JSON.parse(sessionRes.data.payload);
        lastSavedDocHashes.set(
          `${APPWRITE_COLLECTIONS.SESSIONS}:${sessionRes.data.$id || docId}`,
          computeHash(sessionRes.data.payload)
        );
      } catch {
        sessionRecord = null;
      }
    }

    const phoneCandidates = new Set<string>();
    const addPhone = (p: unknown) => {
      const tail = normalizePhoneTail(p);
      if (tail) phoneCandidates.add(tail);
    };
    addPhone(params.phone);
    addPhone(sessionRecord?.customerPhone);
    addPhone(sessionRecord?.orderExtracted?.customerPhone);

    const sessionMessages = Array.isArray(sessionRecord?.messages) ? sessionRecord.messages : [];
    const recent15 = sessionMessages.slice(-15);

    const rawOrderDocs: any[] = Array.isArray(ordersRes?.data?.documents) ? ordersRes.data.documents : [];
    const matchedOrders: any[] = [];
    const altFbId = params.channel === 'facebook' && params.customerId ? `fb_${params.customerId}` : '';

    for (const od of rawOrderDocs) {
      try {
        const parsedOrder = typeof od.payload === 'string' ? JSON.parse(od.payload) : null;
        if (!parsedOrder || parsedOrder.status === 'cancelled') continue;
        const oidMatch =
          parsedOrder.sessionId === params.sessionId ||
          (altFbId && parsedOrder.sessionId === altFbId) ||
          (params.customerId && parsedOrder.sessionId === params.customerId);
        const oPhoneTail = normalizePhoneTail(parsedOrder.customerPhone);
        const phoneMatch = Boolean(oPhoneTail && phoneCandidates.has(oPhoneTail));
        if (oidMatch || phoneMatch) {
          matchedOrders.push({ ...parsedOrder, id: parsedOrder.id || od.orderId || od.$id });
        }
      } catch {
        // ignore malformed order payload
      }
    }

    matchedOrders.sort(
      (a, b) =>
        new Date(b.createdAt || b.updatedAt || 0).getTime() -
        new Date(a.createdAt || a.updatedAt || 0).getTime()
    );

    const latestOrder = matchedOrders[0] || null;
    const rawName =
      sessionRecord?.customerName ||
      sessionRecord?.orderExtracted?.customerName ||
      latestOrder?.customerName ||
      null;
    const cleanName =
      rawName && !/^(Website Visitor|Facebook Customer|Customer|Zendesk )/i.test(String(rawName).trim())
        ? String(rawName).trim()
        : null;
    const cleanPhone =
      sessionRecord?.customerPhone ||
      sessionRecord?.orderExtracted?.customerPhone ||
      latestOrder?.customerPhone ||
      params.phone ||
      null;
    const cleanAddress =
      sessionRecord?.customerAddress ||
      sessionRecord?.orderExtracted?.customerAddress ||
      latestOrder?.customerAddress ||
      null;

    const hasExistingRecords = Boolean(
      recent15.length > 0 ||
        matchedOrders.length > 0 ||
        cleanName ||
        cleanPhone ||
        cleanAddress
    );

    return {
      found: hasExistingRecords,
      profile: {
        name: cleanName ? String(cleanName) : null,
        phone: cleanPhone ? String(cleanPhone) : null,
        address: cleanAddress ? String(cleanAddress) : null,
        pastOrdersCount: matchedOrders.length,
        lastOrderSummary: latestOrder ? formatSingleOrderSummary(latestOrder) : null,
      },
      messages: recent15,
      sessionRecord,
      pastOrders: matchedOrders,
    };
  } catch (err: any) {
    console.warn('[Appwrite] Cache-miss lookup error:', err?.message || err);
    return emptyResult;
  }
}

/**
 * Step 4 (Async Write-Behind): Persists updated customer profile fields & session
 * messages to Appwrite in the background without blocking chat response latency.
 */
export function persistCustomerSessionAsync(
  session: any,
  profileUpdates?: { name?: string | null; phone?: string | null; address?: string | null }
): void {
  if (!isAppwriteConfigured() || !session || !session.id) return;

  if (profileUpdates) {
    if (profileUpdates.name && !session.customerName) session.customerName = profileUpdates.name;
    if (profileUpdates.phone && !session.customerPhone) session.customerPhone = profileUpdates.phone;
    if (profileUpdates.address && !session.customerAddress) session.customerAddress = profileUpdates.address;
  }

  // Use setImmediate so HTTP/webhook response completes before Appwrite network I/O begins
  setImmediate(() => {
    saveSessionToAppwrite(session).catch((err) => {
      console.warn('[Appwrite Async Write-Behind Warning]:', err?.message || err);
    });
  });
}

