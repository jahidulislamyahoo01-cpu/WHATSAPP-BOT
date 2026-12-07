import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  setLogLevel,
  type Firestore,
} from 'firebase/firestore/lite';

let firebaseApp: FirebaseApp | null = null;
let firestoreDb: Firestore | null = null;
let sdkLogLevelConfigured = false;
const QUOTA_STATUS_FILE = path.join(process.cwd(), '.firestore_quota_status.json');
// Server-side unauthenticated Web SDK Firestore writes are blocked by zero-trust firestore.rules
// (`allow read, write: if false`). Persistence is handled by Appwrite Primary + local disk + Redis.
const FIRESTORE_CLIENT_SDK_SYNC_ENABLED = process.env.ENABLE_FIRESTORE_CLIENT_BACKUP === 'true';
let permissionDeniedPaused = !FIRESTORE_CLIENT_SDK_SYNC_ENABLED;

/**
 * Firestore Spark free-tier daily quotas reset at midnight America/Los_Angeles (Pacific Time).
 * Computes the next Pacific midnight (+ 5 min safety buffer) from `fromMs`.
 */
function getNextPacificMidnightMs(fromMs: number = Date.now()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(fromMs));

    const getNum = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const hour = getNum('hour') % 24;
    const minute = getNum('minute');
    const second = getNum('second');
    const elapsedTodaySec = hour * 3600 + minute * 60 + second;
    const remainingSec = Math.max(900, 24 * 3600 - elapsedTodaySec + 300); // +5m buffer
    return fromMs + remainingSec * 1000;
  } catch {
    return fromMs + 24 * 3600 * 1000;
  }
}

interface QuotaStatusState {
  isQuotaExceeded: boolean;
  isReadQuotaExceeded?: boolean;
  isWriteQuotaExceeded?: boolean;
  quotaExceededAt: number;
  nextResetAt: number;
  readQuotaNextResetAt?: number;
  writeQuotaNextResetAt?: number;
}

function loadQuotaStatus(): QuotaStatusState {
  try {
    if (fs.existsSync(QUOTA_STATUS_FILE)) {
      const data = JSON.parse(fs.readFileSync(QUOTA_STATUS_FILE, 'utf-8'));
      if (data && typeof data === 'object' && (data.isQuotaExceeded || data.isReadQuotaExceeded || data.isWriteQuotaExceeded)) {
        const exceededAt = Number(data.quotaExceededAt) || Date.now();
        const nextResetAt = Number(data.nextResetAt) || getNextPacificMidnightMs(exceededAt);
        const isRead = typeof data.isReadQuotaExceeded === 'boolean' ? data.isReadQuotaExceeded : Boolean(data.isQuotaExceeded);
        const isWrite = typeof data.isWriteQuotaExceeded === 'boolean' ? data.isWriteQuotaExceeded : Boolean(data.isQuotaExceeded);
        return {
          isQuotaExceeded: isRead || isWrite,
          isReadQuotaExceeded: isRead,
          isWriteQuotaExceeded: isWrite,
          quotaExceededAt: exceededAt,
          nextResetAt,
          readQuotaNextResetAt: Number(data.readQuotaNextResetAt) || (isRead ? nextResetAt : 0),
          writeQuotaNextResetAt: Number(data.writeQuotaNextResetAt) || (isWrite ? nextResetAt : 0),
        };
      }
    }
  } catch {
    // ignore corrupt status file
  }
  return {
    isQuotaExceeded: false,
    isReadQuotaExceeded: false,
    isWriteQuotaExceeded: false,
    quotaExceededAt: 0,
    nextResetAt: 0,
    readQuotaNextResetAt: 0,
    writeQuotaNextResetAt: 0,
  };
}

const initialQuota = loadQuotaStatus();
let isReadQuotaExceeded = Boolean(initialQuota.isReadQuotaExceeded);
let isWriteQuotaExceeded = Boolean(initialQuota.isWriteQuotaExceeded);
let quotaExceededAt = initialQuota.quotaExceededAt;
let readQuotaNextResetAt = initialQuota.readQuotaNextResetAt || 0;
let writeQuotaNextResetAt = initialQuota.writeQuotaNextResetAt || 0;

// Track content hashes so unchanged docs (e.g. app_settings/global on every chat saveDB) never burn Firestore write units
let lastSavedSettingsHash: string | null = null;
const lastSavedOrderHashes = new Map<string, string>();
const lastSavedSessionHashes = new Map<string, string>();
const lastSavedFbCredsHash: { value: string | null } = { value: null };
const lastSavedZdCredsHash: { value: string | null } = { value: null };

// Debounce timers for high-frequency callers (saveDB / syncSession)
let pendingSettingsTimer: NodeJS.Timeout | null = null;
let pendingSettingsData: Parameters<typeof saveSettingsToFirestore>[0] | null = null;
const pendingSessionTimers = new Map<string, NodeJS.Timeout>();
const pendingSessionPayloads = new Map<string, any>();

function computeHash(obj: any): string {
  try {
    return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
  } catch {
    return String(Math.random());
  }
}

function stripUpdatedAt(obj: any): any {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const { updatedAt: _u, ...rest } = obj;
  return rest;
}

/**
 * Recursively strips undefined values from objects and arrays so Firestore setDoc does not throw errors
 */
export function cleanForFirestore(obj: any): any {
  if (obj === undefined) return null;
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => cleanForFirestore(item)).filter((item) => item !== undefined);
  }
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = cleanForFirestore(value);
    }
  }
  return clean;
}

function isQuotaErrorObj(err: any): boolean {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || err || '');
  return (
    code === 'resource-exhausted' ||
    msg.includes('Quota limit exceeded') ||
    msg.includes('Quota exceeded') ||
    msg.includes('RESOURCE_EXHAUSTED')
  );
}

function persistQuotaStatus() {
  try {
    if (!isReadQuotaExceeded && !isWriteQuotaExceeded) {
      if (fs.existsSync(QUOTA_STATUS_FILE)) fs.unlinkSync(QUOTA_STATUS_FILE);
      return;
    }
    fs.writeFileSync(
      QUOTA_STATUS_FILE,
      JSON.stringify({
        isQuotaExceeded: isReadQuotaExceeded || isWriteQuotaExceeded,
        isReadQuotaExceeded,
        isWriteQuotaExceeded,
        quotaExceededAt,
        nextResetAt: Math.max(readQuotaNextResetAt, writeQuotaNextResetAt),
        readQuotaNextResetAt,
        writeQuotaNextResetAt,
      }),
      'utf-8'
    );
  } catch {
    // ignore disk write error
  }
}

function checkQuotaError(err: any, opKind?: 'read' | 'write'): boolean {
  if (isQuotaErrorObj(err)) {
    const now = Date.now();
    const nextResetAt = getNextPacificMidnightMs(now);
    const msg = String(err?.message || err || '').toLowerCase();
    const mentionsRead = msg.includes('read units') || msg.includes('daily read');
    const mentionsWrite = msg.includes('write units') || msg.includes('daily write');

    const hitRead = mentionsRead || (!mentionsWrite && opKind === 'read');
    const hitWrite = mentionsWrite || (!mentionsRead && opKind === 'write') || (!mentionsRead && !mentionsWrite && !opKind);

    if (hitRead && !isReadQuotaExceeded) {
      console.warn(
        `[Firebase] Firestore daily read quota reached. Pausing Firestore reads until ~${new Date(nextResetAt).toISOString()} (Appwrite Primary + local disk continue seamlessly).`
      );
    }
    if (hitWrite && !isWriteQuotaExceeded) {
      console.warn(
        `[Firebase] Firestore daily write quota reached. Pausing Firestore writes until ~${new Date(nextResetAt).toISOString()} (Appwrite Primary + local disk continue seamlessly).`
      );
    }

    quotaExceededAt = now;
    if (hitRead) {
      isReadQuotaExceeded = true;
      readQuotaNextResetAt = nextResetAt;
    }
    if (hitWrite) {
      isWriteQuotaExceeded = true;
      writeQuotaNextResetAt = nextResetAt;
      // Cancel any queued debounced writes immediately
      if (pendingSettingsTimer) {
        clearTimeout(pendingSettingsTimer);
        pendingSettingsTimer = null;
        pendingSettingsData = null;
      }
      for (const t of pendingSessionTimers.values()) clearTimeout(t);
      pendingSessionTimers.clear();
      pendingSessionPayloads.clear();
    }

    persistQuotaStatus();
    return true;
  }
  return false;
}

function logNonQuotaFirestoreError(operationType: 'get' | 'list' | 'write' | 'delete', docPath: string, err: any) {
  const msg = err instanceof Error ? err.message : String(err);
  if (/Missing or insufficient permissions|permission-denied/i.test(msg)) {
    if (!permissionDeniedPaused) {
      permissionDeniedPaused = true;
      console.warn(
        `[Firebase] Firestore client-SDK sync paused (${operationType} ${docPath} denied by security rules). Appwrite Primary + local storage continue seamlessly.`
      );
    }
    return;
  }
  console.error(`[Firebase] ${operationType} failed (${docPath}):`, msg);
}

export function shouldSkipFirestoreRead(): boolean {
  if (permissionDeniedPaused) return true;
  if (!isReadQuotaExceeded) return false;
  const resetThreshold = readQuotaNextResetAt || getNextPacificMidnightMs(quotaExceededAt);
  if (Date.now() >= resetThreshold) {
    isReadQuotaExceeded = false;
    readQuotaNextResetAt = 0;
    persistQuotaStatus();
    return false;
  }
  return true;
}

export function shouldSkipFirestoreWrite(): boolean {
  if (permissionDeniedPaused) return true;
  if (!isWriteQuotaExceeded) return false;
  const resetThreshold = writeQuotaNextResetAt || getNextPacificMidnightMs(quotaExceededAt);
  if (Date.now() >= resetThreshold) {
    isWriteQuotaExceeded = false;
    writeQuotaNextResetAt = 0;
    persistQuotaStatus();
    return false;
  }
  return true;
}

export function resetFirestoreQuotaPause(): void {
  isReadQuotaExceeded = false;
  isWriteQuotaExceeded = false;
  quotaExceededAt = 0;
  readQuotaNextResetAt = 0;
  writeQuotaNextResetAt = 0;
  persistQuotaStatus();
}

export function getFirestoreQuotaStatus(): QuotaStatusState {
  shouldSkipFirestoreRead();
  shouldSkipFirestoreWrite();
  return {
    isQuotaExceeded: isReadQuotaExceeded || isWriteQuotaExceeded,
    isReadQuotaExceeded,
    isWriteQuotaExceeded,
    quotaExceededAt,
    nextResetAt: Math.max(readQuotaNextResetAt, writeQuotaNextResetAt),
    readQuotaNextResetAt,
    writeQuotaNextResetAt,
  };
}

export function getFirestoreInstance(): Firestore | null {
  if (firestoreDb) return firestoreDb;

  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) {
      console.warn('[Firebase] firebase-applet-config.json not found. Falling back to local storage.');
      return null;
    }

    if (!sdkLogLevelConfigured) {
      // Route all errors through our structured try/catch handlers so expected quota pauses do not spam raw RPC error traces
      setLogLevel('silent');
      sdkLogLevelConfigured = true;
    }

    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    if (!getApps().length) {
      firebaseApp = initializeApp(config);
    } else {
      firebaseApp = getApps()[0];
    }

    const dbId = config.firestoreDatabaseId || '(default)';
    firestoreDb = getFirestore(firebaseApp, dbId);
    console.log(`[Firebase] Firestore initialized successfully with database: ${dbId}`);
    return firestoreDb;
  } catch (err) {
    console.error('[Firebase] Failed to initialize Firestore:', err);
    return null;
  }
}

/**
 * Loads state from Firestore (app_settings, orders, chat_sessions).
 * Loads Appwrite Primary first so Firestore Backup can perform incremental `updatedAt` delta queries,
 * cutting startup Firestore read units by ~99%.
 */
export async function loadStateFromFirestore(options?: {
  ordersSinceIso?: string;
  sessionsSinceIso?: string;
  forceFullScan?: boolean;
}): Promise<{
  settings?: any;
  facebookCredentials?: any;
  zendeskCredentials?: any;
  orders?: Record<string, any>;
  sessions?: Record<string, any>;
} | null> {
  if (shouldSkipFirestoreRead()) {
    console.log('[Firebase] Skipping Firestore startup reads while daily read quota is paused.');
    return null;
  }
  const db = getFirestoreInstance();
  if (!db) return null;

  try {
    const result: {
      settings?: any;
      facebookCredentials?: any;
      zendeskCredentials?: any;
      orders?: Record<string, any>;
      sessions?: Record<string, any>;
    } = {};

    // 1. Load global settings (branding, deliveryPolicy, faqs, crawledPages, uploadedFiles, adminPasswordHash, etc.)
    try {
      const settingsDoc = doc(db, 'app_settings', 'global');
      const settingsSnap = await getDoc(settingsDoc);
      if (settingsSnap.exists()) {
        result.settings = settingsSnap.data();
        console.log('[Firebase] Loaded global settings from Firestore');
      }
    } catch (e) {
      if (checkQuotaError(e, 'read')) return result;
      logNonQuotaFirestoreError('get', 'app_settings/global', e);
    }

    // 1b. Load dedicated Facebook credentials doc (tiny doc immune to 1MB global settings cap)
    try {
      const fbDoc = doc(db, 'app_settings', 'facebook_credentials');
      const fbSnap = await getDoc(fbDoc);
      if (fbSnap.exists()) {
        result.facebookCredentials = fbSnap.data();
        lastSavedFbCredsHash.value = computeHash(cleanForFirestore(stripUpdatedAt(result.facebookCredentials)));
        console.log('[Firebase] Loaded dedicated Facebook credentials from Firestore');
      }
    } catch (e) {
      if (checkQuotaError(e, 'read')) return result;
      logNonQuotaFirestoreError('get', 'app_settings/facebook_credentials', e);
    }

    // 1c. Load dedicated Zendesk & SunCo credentials doc (tiny doc immune to 1MB global settings cap)
    try {
      const zdDoc = doc(db, 'app_settings', 'zendesk_credentials');
      const zdSnap = await getDoc(zdDoc);
      if (zdSnap.exists()) {
        result.zendeskCredentials = zdSnap.data();
        lastSavedZdCredsHash.value = computeHash(cleanForFirestore(stripUpdatedAt(result.zendeskCredentials)));
        console.log('[Firebase] Loaded dedicated Zendesk credentials from Firestore');
      }
    } catch (e) {
      if (checkQuotaError(e, 'read')) return result;
      logNonQuotaFirestoreError('get', 'app_settings/zendesk_credentials', e);
    }

    // 2. Load orders collection (incremental delta if local/SQL already populated)
    try {
      const ordersCol = collection(db, 'orders');
      const ordersQuery =
        !options?.forceFullScan && options?.ordersSinceIso
          ? query(ordersCol, where('updatedAt', '>', options.ordersSinceIso))
          : ordersCol;
      const ordersSnap = await getDocs(ordersQuery);
      const orders: Record<string, any> = {};
      ordersSnap.forEach((d) => {
        const data = d.data();
        orders[d.id] = data;
        lastSavedOrderHashes.set(d.id, computeHash(cleanForFirestore(stripUpdatedAt(data))));
      });
      result.orders = orders;
      console.log(
        `[Firebase] Loaded ${Object.keys(orders).length} orders from Firestore${!options?.forceFullScan && options?.ordersSinceIso ? ' (incremental)' : ''}`
      );
    } catch (e) {
      if (checkQuotaError(e, 'read')) return result;
      logNonQuotaFirestoreError('list', 'orders', e);
    }

    // 3. Load chat sessions collection (incremental delta if local/SQL already populated)
    try {
      const sessionsCol = collection(db, 'chat_sessions');
      const sessionsQuery =
        !options?.forceFullScan && options?.sessionsSinceIso
          ? query(sessionsCol, where('updatedAt', '>', options.sessionsSinceIso))
          : sessionsCol;
      const sessionsSnap = await getDocs(sessionsQuery);
      const sessions: Record<string, any> = {};
      sessionsSnap.forEach((d) => {
        const data = d.data();
        sessions[d.id] = data;
        lastSavedSessionHashes.set(d.id, computeHash(cleanForFirestore(stripUpdatedAt(data))));
      });
      result.sessions = sessions;
      console.log(
        `[Firebase] Loaded ${Object.keys(sessions).length} sessions from Firestore${!options?.forceFullScan && options?.sessionsSinceIso ? ' (incremental)' : ''}`
      );
    } catch (e) {
      if (checkQuotaError(e, 'read')) return result;
      logNonQuotaFirestoreError('list', 'chat_sessions', e);
    }

    return result;
  } catch (err) {
    if (!checkQuotaError(err, 'read')) {
      logNonQuotaFirestoreError('get', 'app_settings/global', err);
    }
    return null;
  }
}

export async function saveFacebookCredentialsToFirestore(fbConfig: {
  facebookPageId?: string;
  facebookPageName?: string;
  facebookAppId?: string;
  facebookAppSecret?: string;
  facebookAccessToken?: string;
  facebookWebhookVerifyToken?: string;
  facebookAutoReplyEnabled?: boolean;
  facebookMessengerEnabled?: boolean;
  facebookConnectedUserName?: string;
  facebookConnectedUserId?: string;
  facebookConnectedPages?: Array<{
    id: string;
    name: string;
    category?: string;
    pictureUrl?: string;
    accessToken: string;
    enabled: boolean;
    webhookSubscribed?: boolean;
    connectedAt?: string;
  }>;
  facebookTokenUpdatedAt?: string;
}): Promise<boolean> {
  if (shouldSkipFirestoreWrite()) return false;
  const db = getFirestoreInstance();
  if (!db) return false;

  const baseClean = cleanForFirestore(fbConfig);
  const hash = computeHash(baseClean);
  if (lastSavedFbCredsHash.value === hash) return true;

  try {
    const fbDoc = doc(db, 'app_settings', 'facebook_credentials');
    await setDoc(fbDoc, {
      ...baseClean,
      updatedAt: new Date().toISOString(),
    });
    lastSavedFbCredsHash.value = hash;
    console.log('[Firebase] Saved dedicated Facebook credentials to Firestore');
    return true;
  } catch (err) {
    if (checkQuotaError(err)) return false;
    logNonQuotaFirestoreError('write', 'app_settings/facebook_credentials', err);
    return false;
  }
}

export async function saveZendeskCredentialsToFirestore(zdConfig: {
  zendeskEnabled?: boolean;
  zendeskSubdomain?: string;
  zendeskEmail?: string;
  zendeskApiToken?: string;
  zendeskBotUserId?: string;
  zendeskAutoReplyEnabled?: boolean;
  zendeskReplyVisibility?: 'internal' | 'public';
  zendeskSyncHumanHandoverToTicket?: boolean;
  zendeskWebhookId?: string;
  zendeskWebhookSigningSecret?: string;
  zendeskWebhookBearerToken?: string;
  zendeskConnectedAt?: string;
  zendeskSunCoAppId?: string;
  zendeskSunCoKeyId?: string;
  zendeskSunCoSecret?: string;
  zendeskSunCoIntegrationId?: string;
  zendeskSunCoWebhookId?: string;
  zendeskSunCoWebhookSecret?: string;
  zendeskSunCoConnectedAt?: string;
  zendeskSunCoChannels?: Array<{ id: string; type: string; displayName: string; status: string }>;
  aiTestModeOnly?: boolean;
  aiTestWhitelistSenders?: string;
}): Promise<boolean> {
  if (shouldSkipFirestoreWrite()) return false;
  const db = getFirestoreInstance();
  if (!db) return false;

  const baseClean = cleanForFirestore(zdConfig);
  const hash = computeHash(baseClean);
  if (lastSavedZdCredsHash.value === hash) return true;

  try {
    const zdDoc = doc(db, 'app_settings', 'zendesk_credentials');
    await setDoc(zdDoc, {
      ...baseClean,
      updatedAt: new Date().toISOString(),
    });
    lastSavedZdCredsHash.value = hash;
    console.log('[Firebase] Saved dedicated Zendesk credentials to Firestore');
    return true;
  } catch (err) {
    if (checkQuotaError(err)) return false;
    logNonQuotaFirestoreError('write', 'app_settings/zendesk_credentials', err);
    return false;
  }
}

function buildSanitizedSettingsPayload(data: {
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
}) {
  const sanitizedCrawledPages = Array.isArray(data.crawledPages)
    ? data.crawledPages.map((p) => {
        let summary = typeof p.contentSummary === 'string' ? p.contentSummary : '';
        if (summary.length > 2000) {
          summary = summary.substring(0, 2000);
        }
        return {
          id: p.id,
          url: p.url,
          title: p.title || 'Gift Ghor Page',
          pageType: p.pageType || 'page',
          status: p.status || 'success',
          wordCount: p.wordCount || 0,
          itemsFound: p.itemsFound || 1,
          crawledAt: p.crawledAt || new Date().toISOString(),
          contentSummary: summary,
        };
      })
    : [];

  const sanitizedUploadedFiles = Array.isArray(data.uploadedFiles)
    ? data.uploadedFiles.map((f) => ({
        ...f,
        rawContent: typeof f.rawContent === 'string' ? f.rawContent.substring(0, 4000) : '',
      }))
    : [];

  // Strip ephemeral per-request Gemini telemetry & secret Appwrite API key from Firestore app_settings/global
  let sanitizedAdminSettings = data.adminSettings;
  if (sanitizedAdminSettings && typeof sanitizedAdminSettings === 'object') {
    const { geminiUsageStats: _g, appwriteApiKey: _awKey, ...restAdminSettings } = sanitizedAdminSettings;
    sanitizedAdminSettings = restAdminSettings;
  }

  return {
    adminPasswordHash: data.adminPasswordHash,
    botInstructions: data.botInstructions,
    adminSettings: sanitizedAdminSettings,
    teamMembers: data.teamMembers || [],
    branding: data.branding,
    deliveryPolicy: data.deliveryPolicy,
    products: data.products,
    crawledPages: sanitizedCrawledPages,
    uploadedFiles: sanitizedUploadedFiles,
    faqs: data.faqs,
    lastTrainedAt: data.lastTrainedAt,
    trainingVersion: data.trainingVersion,
  };
}

/**
 * Debounced settings sync so chat/message bursts calling saveDB() coalesce and skip unchanged payloads.
 */
export function queueSettingsSyncToFirestore(
  data: Parameters<typeof saveSettingsToFirestore>[0],
  delayMs: number = 5000
): void {
  if (shouldSkipFirestoreWrite()) return;
  pendingSettingsData = data;
  if (pendingSettingsTimer) return;
  pendingSettingsTimer = setTimeout(() => {
    const latest = pendingSettingsData;
    pendingSettingsTimer = null;
    pendingSettingsData = null;
    if (latest) {
      saveSettingsToFirestore(latest).catch(() => {});
    }
  }, delayMs);
}

/**
 * Saves global settings to Firestore doc app_settings/global (hash-deduplicated)
 */
export async function saveSettingsToFirestore(data: {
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
  if (shouldSkipFirestoreWrite()) return false;
  const db = getFirestoreInstance();
  if (!db) return false;

  try {
    const basePayload = cleanForFirestore(buildSanitizedSettingsPayload(data));
    const settingsHash = computeHash(basePayload);
    if (lastSavedSettingsHash === settingsHash) {
      return true;
    }

    const payload: any = {
      ...basePayload,
      updatedAt: new Date().toISOString(),
    };

    // Calculate approximate payload size in bytes
    let payloadSize = Buffer.byteLength(JSON.stringify(payload), 'utf8');

    // If approaching 700KB (Firestore limit is 1,048,576 bytes = 1MB), compress crawled summaries further
    if (payloadSize > 700000) {
      console.warn(`[Firebase] Notice: Payload size (${payloadSize} bytes) is high. Compressing crawled pages for Firestore...`);
      payload.crawledPages = (basePayload.crawledPages || []).map((p: any) => ({
        ...p,
        contentSummary: p.contentSummary ? p.contentSummary.substring(0, 600) : '',
      }));
      payloadSize = Buffer.byteLength(JSON.stringify(payload), 'utf8');
      console.log(`[Firebase] Reduced payload size to ${payloadSize} bytes`);
    }

    const settingsDoc = doc(db, 'app_settings', 'global');
    await setDoc(settingsDoc, cleanForFirestore(payload));
    lastSavedSettingsHash = settingsHash;
    console.log(`[Firebase] Global settings successfully saved to Firestore (${(payloadSize / 1024).toFixed(1)} KB)`);
    return true;
  } catch (err: any) {
    if (checkQuotaError(err)) return false;
    logNonQuotaFirestoreError('write', 'app_settings/global', err);

    // Fallback: If it still hit a size error, attempt writing without crawledPages content summaries
    if (err && (err.message?.includes('exceeds the maximum allowed size') || err.message?.includes('cannot be written because its size'))) {
      try {
        console.warn('[Firebase] Attempting fallback lightweight save to Firestore...');
        const minimalCrawledPages = (data.crawledPages || []).map((p) => ({
          id: p.id,
          url: p.url,
          title: p.title,
          pageType: p.pageType,
          status: p.status,
          wordCount: p.wordCount,
          itemsFound: p.itemsFound,
          crawledAt: p.crawledAt,
          contentSummary: typeof p.contentSummary === 'string' ? p.contentSummary.substring(0, 200) : '',
        }));

        const fallbackPayload = {
          adminPasswordHash: data.adminPasswordHash,
          adminSettings: data.adminSettings,
          branding: data.branding,
          deliveryPolicy: data.deliveryPolicy,
          products: data.products,
          crawledPages: minimalCrawledPages,
          uploadedFiles: (data.uploadedFiles || []).map((f) => ({ ...f, rawContent: (f.rawContent || '').substring(0, 1000) })),
          faqs: data.faqs,
          lastTrainedAt: data.lastTrainedAt,
          trainingVersion: data.trainingVersion,
          updatedAt: new Date().toISOString(),
        };

        const settingsDoc = doc(db, 'app_settings', 'global');
        await setDoc(settingsDoc, cleanForFirestore(fallbackPayload));
        console.log('[Firebase] Fallback settings successfully saved to Firestore.');
        return true;
      } catch (fallbackErr) {
        if (!checkQuotaError(fallbackErr)) {
          logNonQuotaFirestoreError('write', 'app_settings/global', fallbackErr);
        }
      }
    }
    return false;
  }
}

/**
 * Saves single order to Firestore collection 'orders' (hash-deduplicated)
 */
export async function saveOrderToFirestore(order: any): Promise<boolean> {
  if (shouldSkipFirestoreWrite()) return false;
  const db = getFirestoreInstance();
  if (!db || !order || !order.id) return false;

  const baseClean = cleanForFirestore(stripUpdatedAt(order));
  const hash = computeHash(baseClean);
  if (lastSavedOrderHashes.get(order.id) === hash) return true;

  try {
    const orderDoc = doc(db, 'orders', order.id);
    await setDoc(orderDoc, {
      ...baseClean,
      updatedAt: new Date().toISOString(),
    });
    lastSavedOrderHashes.set(order.id, hash);
    return true;
  } catch (err) {
    if (checkQuotaError(err)) return false;
    logNonQuotaFirestoreError('write', `orders/${order.id}`, err);
    return false;
  }
}

/**
 * Deletes order from Firestore collection 'orders'
 */
export async function deleteOrderFromFirestore(orderId: string): Promise<boolean> {
  if (shouldSkipFirestoreWrite()) return false;
  const db = getFirestoreInstance();
  if (!db || !orderId) return false;

  try {
    const orderDoc = doc(db, 'orders', orderId);
    await deleteDoc(orderDoc);
    lastSavedOrderHashes.delete(orderId);
    return true;
  } catch (err) {
    if (checkQuotaError(err)) return false;
    logNonQuotaFirestoreError('delete', `orders/${orderId}`, err);
    return false;
  }
}

/**
 * Coalesces rapid session updates (message + echo + read watermark) into a single Firestore write.
 */
export function queueSessionSyncToFirestore(session: any, delayMs: number = 2500): void {
  if (shouldSkipFirestoreWrite()) return;
  if (!session || !session.id) return;
  pendingSessionPayloads.set(session.id, session);
  if (pendingSessionTimers.has(session.id)) return;
  const timer = setTimeout(() => {
    pendingSessionTimers.delete(session.id);
    const latest = pendingSessionPayloads.get(session.id);
    pendingSessionPayloads.delete(session.id);
    if (latest) {
      saveSessionToFirestore(latest).catch(() => {});
    }
  }, delayMs);
  pendingSessionTimers.set(session.id, timer);
}

function buildSafeSessionPayloadForFirestore(session: any): any {
  const baseClean = cleanForFirestore(stripUpdatedAt(session));
  let byteSize = 0;
  try {
    byteSize = Buffer.byteLength(JSON.stringify(baseClean), 'utf8');
  } catch {
    byteSize = 0;
  }
  if (byteSize <= 850_000) return baseClean;

  // Compact huge inline base64 images on older messages so Firestore 1MB limit never drops the session
  const msgs = Array.isArray(baseClean.messages) ? [...baseClean.messages] : [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    if (m && typeof m.image === 'string' && !m.image.startsWith('http') && m.image.length > 60_000) {
      msgs[i] = { ...m, image: undefined };
    }
    if (m && typeof m.text === 'string' && /^data:image\//i.test(m.text) && m.text.length > 60_000) {
      msgs[i] = { ...msgs[i], text: '[Customer sent an image attachment]' };
    }
  }
  return cleanForFirestore({ ...baseClean, messages: msgs });
}

/**
 * Saves single session to Firestore collection 'chat_sessions' (hash-deduplicated)
 */
export async function saveSessionToFirestore(session: any): Promise<boolean> {
  if (shouldSkipFirestoreWrite()) return false;
  const db = getFirestoreInstance();
  if (!db || !session || !session.id) return false;

  const safeClean = buildSafeSessionPayloadForFirestore(session);
  const hash = computeHash(safeClean);
  if (lastSavedSessionHashes.get(session.id) === hash) return true;

  try {
    const sessionDoc = doc(db, 'chat_sessions', session.id);
    await setDoc(sessionDoc, {
      ...safeClean,
      updatedAt: new Date().toISOString(),
    });
    lastSavedSessionHashes.set(session.id, hash);
    return true;
  } catch (err) {
    if (checkQuotaError(err)) return false;
    logNonQuotaFirestoreError('write', `chat_sessions/${session.id}`, err);
    return false;
  }
}

/**
 * Backfills orders missing from Firestore (e.g., created while offline/quota-paused)
 */
export async function syncMissingOrdersToFirestore(
  ordersMap: Record<string, any>,
  maxPerRun: number = 30
): Promise<number> {
  if (shouldSkipFirestoreWrite() || !ordersMap) return 0;
  const db = getFirestoreInstance();
  if (!db) return 0;

  let synced = 0;
  const missing = Object.values(ordersMap)
    .filter((o: any) => o && o.id && !lastSavedOrderHashes.has(o.id))
    .sort((a: any, b: any) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime())
    .slice(0, maxPerRun);

  for (const o of missing) {
    if (shouldSkipFirestoreWrite()) break;
    const ok = await saveOrderToFirestore(o);
    if (ok) synced++;
  }
  if (synced > 0) {
    console.log(`[Firebase] Backfilled ${synced} missing orders to Firestore.`);
  }
  return synced;
}

/**
 * Backfills sessions missing from Firestore (e.g., created while offline/quota-paused)
 */
export async function syncMissingSessionsToFirestore(
  sessionsMap: Record<string, any>,
  maxPerRun: number = 30
): Promise<number> {
  if (shouldSkipFirestoreWrite() || !sessionsMap) return 0;
  const db = getFirestoreInstance();
  if (!db) return 0;

  let synced = 0;
  const missing = Object.values(sessionsMap)
    .filter((s: any) => s && s.id && !lastSavedSessionHashes.has(s.id))
    .sort((a: any, b: any) => new Date(b.lastActivity || 0).getTime() - new Date(a.lastActivity || 0).getTime())
    .slice(0, maxPerRun);

  for (const s of missing) {
    if (shouldSkipFirestoreWrite()) break;
    const ok = await saveSessionToFirestore(s);
    if (ok) synced++;
  }
  if (synced > 0) {
    console.log(`[Firebase] Backfilled ${synced} missing chat sessions to Firestore.`);
  }
  return synced;
}

/**
 * Saves a notification log (orders, live agent requests, OTP) to Firestore
 */
export async function saveNotificationToFirestore(notification: {
  id: string;
  type: 'order' | 'live_agent' | 'otp';
  recipients: string[];
  subject: string;
  details: any;
  sentAt: string;
  status: string;
}): Promise<boolean> {
  if (shouldSkipFirestoreWrite()) return false;
  const db = getFirestoreInstance();
  if (!db) return false;

  try {
    const notifDoc = doc(db, 'notifications', notification.id);
    await setDoc(notifDoc, cleanForFirestore(notification));
    return true;
  } catch (err) {
    if (checkQuotaError(err)) return false;
    logNonQuotaFirestoreError('write', `notifications/${notification.id}`, err);
    return false;
  }
}

/**
 * Saves a login event log to Firestore collection 'login_logs'
 */
export async function logLoginActivityToFirestore(log: {
  email: string;
  name: string;
  method: 'google' | 'password';
  ipAddress?: string;
}): Promise<boolean> {
  if (shouldSkipFirestoreWrite()) return false;
  const db = getFirestoreInstance();
  if (!db) return false;

  try {
    const logId = `log_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const logDoc = doc(db, 'login_logs', logId);
    await setDoc(logDoc, cleanForFirestore({
      ...log,
      timestamp: new Date().toISOString(),
    }));
    return true;
  } catch (err) {
    if (checkQuotaError(err)) return false;
    logNonQuotaFirestoreError('write', 'login_logs', err);
    return false;
  }
}

/**
 * Fetches login event logs from Firestore collection 'login_logs' (bounded with limit to save quota)
 */
export async function getLoginLogs(limitCount: number = 50): Promise<any[]> {
  if (shouldSkipFirestoreRead()) return [];
  const db = getFirestoreInstance();
  if (!db) return [];

  try {
    const logsCol = collection(db, 'login_logs');
    const logsQuery = query(logsCol, orderBy('timestamp', 'desc'), limit(limitCount));
    const querySnapshot = await getDocs(logsQuery);
    const logs: any[] = [];
    querySnapshot.forEach((doc) => {
      logs.push({ id: doc.id, ...doc.data() });
    });
    return logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, limitCount);
  } catch (err) {
    if (!checkQuotaError(err, 'read')) {
      logNonQuotaFirestoreError('list', 'login_logs', err);
    }
    return [];
  }
}


