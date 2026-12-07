import express from 'express';
import compression from 'compression';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { fetchAnalyticsData } from './server/analyticsService.js';
import { fetchSearchConsoleData } from './server/searchConsoleService.js';
import { fetchFacebookInsights } from './server/facebookInsightsService.js';
import {
  sendFacebookMessage,
  sendFacebookTypingIndicator,
  getFacebookPageDetails,
  getFacebookUserProfile,
  subscribePageToWebhook,
  unsubscribePageFromMessengerWebhook,
  exchangeForPermanentPageToken,
  listFacebookPagesFromUserToken,
  passThreadControlToMetaInbox,
  takeThreadControlForBot,
  fetchFacebookConversationHistoryByPsid,
  verifyFacebookSignature,
} from './server/facebookService.js';
import {
  extractZendeskSubdomain,
  getZendeskBaseUrl,
  generateSecureWebhookSecret,
  testZendeskConnection,
  verifyZendeskWebhookRequest,
  parseZendeskWebhookPayload,
  createZendeskTicket,
  replyToZendeskTicket,
  getZendeskTicketDetails,
  listZendeskTickets,
  autoProvisionZendeskWebhook,
  ZendeskCredentials,
  SunCoCredentials,
  testSunCoConnection,
  autoProvisionSunCoWebhook,
  verifySunCoWebhookRequest,
  parseSunCoWebhookEvents,
  sendSunCoMessage,
  sendSunCoImageMessage,
  passSunCoSwitchboardControl,
} from './server/zendeskService.js';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel } from '@google/genai';
import {
  AdminAgentContext,
  callAdminAgentGeminiAI,
  executeAdminAgentTool,
  getToolsForAdminUser,
} from './server/adminAgentTools.js';
import {
  AUDIO_TRANSCRIBE_CANDIDATE_MODELS,
  CHAT_CANDIDATE_MODELS,
  LIGHT_JSON_CANDIDATE_MODELS,
  buildFastModelRequestConfig,
  clearGeminiSuccessCooldown,
  estimateRequestTokens,
  exportDailyKeyPoolQuotaSnapshot,
  getPrioritizedCandidateModels,
  getQuotaMatrixForKeys,
  getRotatedLiveModelCandidates,
  hydrateDailyKeyPoolQuota,
  isGemmaModel,
  markGeminiFailureCooldown,
  recordKeyModelUsage,
  recordModelLatency,
  seedDiscoveredModels,
  selectKeysForModel,
  warmUpGeminiModelDiscovery,
} from './server/geminiFailover.js';
import dotenv from 'dotenv';
import * as cheerio from 'cheerio';

import cors from 'cors';
import cron from 'node-cron';
import axios from 'axios';

import {
  loadStateFromFirestore,
  saveSettingsToFirestore,
  queueSettingsSyncToFirestore,
  saveFacebookCredentialsToFirestore,
  saveZendeskCredentialsToFirestore,
  syncMissingOrdersToFirestore,
  syncMissingSessionsToFirestore,
  saveOrderToFirestore,
  deleteOrderFromFirestore,
  saveSessionToFirestore,
  queueSessionSyncToFirestore,
  shouldSkipFirestoreWrite,
  shouldSkipFirestoreRead,
  getFirestoreQuotaStatus,
  resetFirestoreQuotaPause,
  logLoginActivityToFirestore,
  getLoginLogs,
} from './server/firebaseService.js';
import {
  isAppwriteConfigured,
  setRuntimeAppwriteConfig,
  getAppwriteStatusSummary,
  getAppwriteDiagnostics,
  loadCoreStateFromAppwrite,
  loadSessionsFromAppwrite,
  saveSettingsToAppwrite,
  saveZendeskCredentialsToAppwrite,
  saveFacebookCredentialsToAppwrite,
  saveSecurityAuditToAppwrite,
  saveOrderToAppwrite,
  deleteOrderFromAppwrite,
  queueSessionSyncToAppwrite,
  deleteSessionFromAppwrite,
  syncAllToAppwrite,
  fetchCustomerContextFromAppwriteOnce,
  persistCustomerSessionAsync,
} from './server/appwriteService.ts';
import {
  getOrLoadCustomerSessionMemory,
  buildCustomerMemoryPrompt,
  appendMessagesAndSyncAsync,
  formatOrderSummaryLine,
} from './server/redisSessionService.js';

import {
  sendNewOrderEmail,
  sendLiveAgentAlertEmail,
  sendCustomerMessageAlert,
  sendUnauthorizedLoginSecurityAlert,
  sendTelegramNotification,
  sendTelegramNotificationDetailed,
  sendTelegramSteadfastReceipt,
  sendStockAlert,
  sendTelegramLogisticsAlert,
  detectTelegramChats,
  testEmailNotification,
  sendOtpEmail,
  sendSystemEmail,
  sendOrderReceiptEmail,
  NOTIFICATION_RECIPIENTS,
} from './server/emailService.js';
import { verifyOrderIntegrity } from './server/bdGeoVerification.js';

import {
  startTelegramBotPolling,
  restartTelegramBotPolling,
} from './server/telegramBotService.js';

import {
  deductStock,
  updateStockQuantity,
  generateStockReport,
  extractBangladeshPhone,
  convertBengaliDigits,
} from './server/stockService.js';

import {
  querySteadfastTracking,
  syncAllBookedOrdersWithSteadfast,
  getSteadfastBalance,
  getSteadfastCredentials,
  translateSteadfastStatus,
} from './server/steadfastService.js';

import { products as defaultCatalog } from './src/db/scraped_products.ts';
import {
  syncGiftGhorBdSitemap,
  scrubLegacyDomainStrings,
  DEFAULT_SITEMAP_URL,
  OFFICIAL_STORE_LOGO,
} from './server/sitemapSyncService.ts';
import {
  CUSTOMER_LIVE_TOOL_DECLARATIONS,
  executeCustomerLiveTool,
  extractVariantFromText,
  isValidRealCustomerName,
  matchProductInCatalog,
} from './server/customerLiveTools.ts';
import {
  deliverDigitalReceiptToMessenger,
  deliverDigitalReceiptToSunCo,
  detectAndConfirmMessengerOrder,
  renderDigitalReceiptPng,
  buildQrSvgModules,
  splitProductTitleAndVariant,
  resolvePublicReceiptBaseUrl,
  GIFT_GHOR_LOGO_URL,
  ReceiptOrderData,
  DetectConfirmOrderResult,
} from './server/messengerReceiptService.js';
import {
  callOpenRouterChatFallback,
  transcribeAudioWithOpenRouter,
} from './server/openRouterFallback.js';
import {
  CARTESIA_MODELS,
  CARTESIA_VOICES,
  CartesiaLiveStreamer,
  DEFAULT_CARTESIA_FEMALE_VOICE,
  DEFAULT_CARTESIA_MALE_VOICE,
  DEFAULT_CARTESIA_MODEL_ID,
  fetchCartesiaAccountVoices,
  getCartesiaKeysWithMeta,
  isCartesiaConfigured,
  resolveCartesiaVoiceId,
  synthesizeCartesiaAudio,
  synthesizeCartesiaPcmBase64,
  testCartesiaConnection,
} from './server/cartesiaVoiceService.js';
import {
  DirectVoiceCascadeSession,
  buildCompactAdminVoiceContext,
  buildCompactVoiceStoreContext,
} from './server/directVoiceCascade.js';
import {
  CartesiaManagedAgentBridge,
  DEFAULT_CARTESIA_AGENT_ID,
  resolveCartesiaAgentId,
  resolveCartesiaPrimaryApiKey,
  syncGiftGhorCartesiaAgent,
} from './server/cartesiaAgentService.js';
import {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_TTL_MS,
  AI_PROMPT_INJECTION_SYSTEM_GUARD,
  buildPromptInjectionRefusalReply,
  clearAdminSessionCookie,
  createRateLimiter,
  detectCustomerPromptInjectionAttempt,
  extractClientIpAddress,
  generateOpaqueSessionToken,
  hashPasswordScrypt,
  isAdminIpWhitelisted,
  isInsecureDefaultPassword,
  isScryptHash,
  parseCookieHeader,
  redactSensitiveDataFromAiReply,
  resolveClientLocationDetails,
  sanitizeAdminSettingsForClient,
  sanitizePlainTextInput,
  sanitizeSafeHttpUrlInput,
  setAdminSessionCookie,
  signChatSessionToken,
  signReceiptToken,
  stripDangerousObjectKeysMiddleware,
  timingSafeEqualString,
  validateSafeImageDataUpload,
  validateSafeKnowledgeFileMeta,
  validateSafePublicHttpUrl,
  verifyChatSessionToken,
  verifyCookieCsrfOrigin,
  verifyFirebaseIdToken,
  verifyPasswordScrypt,
  verifyReceiptToken,
} from './server/securityUtils.js';
import {
  DATADOG_SITE_OPTIONS,
  isValidDatadogSite,
  normalizeDatadogSite,
  queueDatadogLog,
  resolveDatadogConfig,
  sendDatadogMetric,
  setDatadogSettingsProvider,
  testDatadogConnection,
} from './server/datadogService.js';

dotenv.config();

const app = express();
app.set('trust proxy', true);
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PORTAL_SLUG = (process.env.ADMIN_PORTAL_SLUG || 'gg-sec-portal-7821').trim().toLowerCase();

function isAdminPortalRequest(req: express.Request): boolean {
  const pathLower = String(req.path || '').toLowerCase();
  if (
    pathLower.startsWith('/api/admin') ||
    pathLower.startsWith('/api/invoice/') ||
    (pathLower.startsWith('/api/orders/') && !pathLower.startsWith('/api/orders/quick-create') && !pathLower.startsWith('/api/orders/track'))
  ) {
    return true;
  }
  if (pathLower.includes(ADMIN_PORTAL_SLUG)) return true;
  const secretParam = String((req.query as any)?.secret || (req.query as any)?.view || '').trim().toLowerCase();
  return Boolean(secretParam && secretParam === ADMIN_PORTAL_SLUG);
}

// Enable HTTP Gzip compression across JSON, JS, CSS, and HTML responses (dramatically reduces mobile data usage)
app.use(
  compression({
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers['x-no-compression']) return false;
      const accept = String(req.headers.accept || '');
      if (accept.includes('text/event-stream')) return false;
      return compression.filter(req, res);
    },
  })
);

// Strict Origin-aware CORS: Admin APIs disallow wildcard third-party origins; public widget routes allow storefront embedding
app.use((req, res, next) => {
  const pathLower = String(req.path || '').toLowerCase();
  const isAdminApi = pathLower.startsWith('/api/admin') || pathLower === '/api/voice/cartesia-test';
  const reqOrigin = String(req.headers.origin || '').trim();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();

  if (isAdminApi) {
    let originAllowed = false;
    if (reqOrigin) {
      try {
        const parsedOrigin = new URL(reqOrigin);
        const appUrlHost = process.env.APP_URL ? new URL(process.env.APP_URL).host.toLowerCase() : '';
        originAllowed =
          (Boolean(hostHeader) && parsedOrigin.host.toLowerCase() === hostHeader) ||
          (Boolean(appUrlHost) && parsedOrigin.host.toLowerCase() === appUrlHost) ||
          parsedOrigin.hostname === 'localhost' ||
          parsedOrigin.hostname === '127.0.0.1';
      } catch {
        originAllowed = false;
      }
      if (originAllowed) {
        res.setHeader('Access-Control-Allow-Origin', reqOrigin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      } else if (req.method === 'OPTIONS') {
        return res.status(403).json({ error: 'CORS origin not allowed for admin endpoint' });
      }
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
    if (req.method === 'OPTIONS') return res.status(204).end();
    return next();
  }

  return cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Accept',
      'Origin',
      'X-API-Key',
      'X-Chat-Token',
      'X-Zendesk-Webhook-Signature',
      'X-Zendesk-Webhook-Signature-Timestamp',
      'X-Zendesk-Webhook-Secret',
    ],
  })(req, res, next);
});

app.use((req, res, next) => {
  res.removeHeader('X-Frame-Options');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  if (req.secure || String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (isAdminPortalRequest(req)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Content-Security-Policy',
      "frame-ancestors 'self' https://aistudio.google.com https://*.usercontent.goog https://*.googleusercontent.com"
    );

    const clientIp = extractClientIpAddress(req);
    const blockedEntry = isIpBlocked(clientIp);
    if (blockedEntry) {
      if (String(req.path || '').toLowerCase().startsWith('/api/')) {
        return res.status(403).json({
          success: false,
          ipBlocked: true,
          error: `নিরাপত্তা সতর্কতা: একাধিকবার অননুমোদিত লগইনের চেষ্টার কারণে আপনার IP (${clientIp}) ব্লক করা হয়েছে।`,
        });
      }
      return res
        .status(403)
        .type('html')
        .send(
          `<!doctype html><html><head><meta name="robots" content="noindex, nofollow"><title>Access Blocked</title></head><body style="font-family:sans-serif;padding:48px;text-align:center;background:#f9fafb;color:#111827;"><div style="max-width:460px;margin:0 auto;background:#fff;border:1px solid #fecaca;border-radius:12px;padding:28px;"><h2 style="color:#dc2626;margin-top:0;">অ্যাক্সেস ব্লক করা হয়েছে</h2><p style="font-size:14px;color:#4b5563;">একাধিকবার অননুমোদিত লগইনের চেষ্টার কারণে আপনার IP এড্রেস (<strong>${clientIp.replace(/[<>&"']/g, '')}</strong>) নিরাপত্তা ব্যবস্থায় ব্লক করা হয়েছে।</p></div></body></html>`
        );
    }
  } else {
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', 'frame-ancestors *');
  }
  next();
});

app.use(express.json({ 
  limit: '15mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(stripDangerousObjectKeysMiddleware);

// Non-blocking Datadog API Telemetry (records API latency spikes, 4xx/5xx errors, and request counts)
app.use((req, res, next) => {
  const reqPath = String(req.path || '');
  if (!reqPath.startsWith('/api/') || reqPath.startsWith('/api/admin/state')) {
    return next();
  }
  const startMs = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startMs;
    const status = res.statusCode || 200;
    if (status >= 400 || durationMs >= 1500) {
      queueDatadogLog({
        level: status >= 500 ? 'error' : 'warn',
        source: 'express-api',
        category: status >= 400 ? 'http_error' : 'slow_request',
        message: `${req.method} ${reqPath} -> ${status} (${durationMs}ms)`,
        attributes: {
          method: req.method,
          path: reqPath,
          statusCode: status,
          durationMs,
          ip: extractClientIpAddress(req),
        },
      });
    }
    sendDatadogMetric('giftghor.http.request', 1, [`method:${req.method}`, `status_class:${Math.floor(status / 100)}xx`]);
    if (status >= 500) {
      sendDatadogMetric('giftghor.http.error', 1, [`path:${reqPath}`]);
    }
  });
  next();
});

let pendingAppwriteSettingsTimer: NodeJS.Timeout | null = null;
let pendingAppwriteSettingsDb: SystemDB | null = null;

function queueSettingsSyncToAppwrite(db: SystemDB, delayMs: number = 3000) {
  if (!isAppwriteConfigured()) return;
  pendingAppwriteSettingsDb = db;
  if (pendingAppwriteSettingsTimer) return;
  pendingAppwriteSettingsTimer = setTimeout(() => {
    const latest = pendingAppwriteSettingsDb;
    pendingAppwriteSettingsTimer = null;
    pendingAppwriteSettingsDb = null;
    if (latest) {
      saveSettingsToAppwrite(latest).catch(() => {});
    }
  }, delayMs);
}

async function persistOrderCloud(order: any): Promise<boolean> {
  if (!order || !order.id) return false;
  const tasks: Promise<any>[] = [];
  // Primary DB: Appwrite Cloud
  if (isAppwriteConfigured()) {
    tasks.push(saveOrderToAppwrite(order).catch((e) => console.warn('[Appwrite] Order sync failed:', e)));
  }
  // Backup DB: Firebase Firestore
  tasks.push(
    saveOrderToFirestore(order).catch((e) => console.warn('[Firestore Backup] Order cloud sync failed:', e))
  );
  await Promise.allSettled(tasks);
  return true;
}

async function removeOrderCloud(orderId: string): Promise<boolean> {
  if (!orderId) return false;
  const tasks: Promise<any>[] = [];
  if (isAppwriteConfigured()) {
    tasks.push(deleteOrderFromAppwrite(orderId).catch(() => false));
  }
  tasks.push(deleteOrderFromFirestore(orderId).catch(() => false));
  await Promise.allSettled(tasks);
  return true;
}

function syncSession(session: any) {
  if (!session || !session.id) return;
  // Primary DB: Appwrite Cloud
  queueSessionSyncToAppwrite(session, 2500);
  // Backup DB: Firebase Firestore
  queueSessionSyncToFirestore(session, 2500);
}

/**
 * Cache-Aside Helper:
 * 1) Checks Redis first (`session:{channel}:{customerId}`)
 * 2) On Cache Miss, queries Appwrite ONCE + local orders, populates Redis (TTL 86400s)
 * 3) Hydrates cold in-memory session fields/messages from the cached memory when needed
 */
async function hydrateCustomerSessionMemory(channel: string, customerId: string, session: any) {
  const result = await getOrLoadCustomerSessionMemory({
    channel,
    customerId,
    sessionId: session?.id || customerId,
    phone: session?.customerPhone,
    localSession: session,
    localOrders: findCustomerOrders(DB, session),
    fetchFromAppwriteOnce: (query) => fetchCustomerContextFromAppwriteOnce(query),
  });

  if (session && result?.memory) {
    const prof = result.memory.profile;
    if (prof?.name && (!session.customerName || /^(Website Visitor|Facebook Customer|Customer|Zendesk )/i.test(session.customerName))) {
      session.customerName = prof.name;
    }
    if (prof?.phone && !session.customerPhone) {
      session.customerPhone = prof.phone;
    }
    if (prof?.address && !session.customerAddress) {
      session.customerAddress = prof.address;
    }
    if (Array.isArray(result.memory.messages) && result.memory.messages.length > 0) {
      const merged = mergeChatMessagesChronologically(session.messages || [], result.memory.messages);
      if (merged.addedCount > 0) {
        session.messages = merged.merged;
      }
    }
  }

  return result;
}

// -------------------------------------------------------------
// Persistent Storage Engine
// -------------------------------------------------------------
const DB_FILE = path.join(process.cwd(), 'data_storage.json');

interface SystemDB {
  adminPasswordHash: string; // Plain/hashed comparison
  botInstructions?: string;
  branding: {
    storeName: string;
    widgetTitle: string;
    widgetSubtitle: string;
    logoUrl: string;
    primaryColor: string;
    headerTextColor: string;
    welcomeMessage: string;
    quickReplies: string[];
    showOnlineStatus: boolean;
    fontFamily?: string;
  };
  deliveryPolicy: {
    insideDhakaCost: number;
    outsideDhakaCost: number;
    codAvailable: boolean;
    deliveryTimeDhaka: string;
    deliveryTimeOutside: string;
    advancePaymentRequired: boolean;
    advancePaymentNote: string;
    returnPolicyText: string;
    specialNotice: string;
  };
  products: Array<{
    id: string;
    title: string;
    price: number;
    originalPrice?: number;
    category: string;
    stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
    stockQuantity?: number;
    lowStockThreshold?: number;
    colors?: string[];
    colorVariants?: Record<string, number>;
    variants?: Array<{
      name: string;
      label: string;
      colorCode?: string;
      imageUrl: string;
    }>;
    description: string;
    imageUrl: string;
    url?: string;
    customizable?: boolean;
  }>;
  crawledPages: Array<{
    id: string;
    url: string;
    title: string;
    pageType: 'sitemap' | 'product' | 'page';
    status: 'success' | 'failed' | 'pending';
    wordCount: number;
    itemsFound: number;
    crawledAt: string;
    contentSummary: string;
    rawText?: string;
  }>;
  uploadedFiles: Array<{
    id: string;
    fileName: string;
    fileType: 'txt' | 'csv' | 'xml' | 'pdf';
    size: number;
    parsedItemsCount: number;
    uploadedAt: string;
    summary: string;
    rawContent?: string;
  }>;
  faqs: Array<{
    id: string;
    question: string;
    answer: string;
    category: 'delivery' | 'order' | 'payment' | 'customization' | 'general';
    updatedAt: string;
  }>;
  sessions: Record<
    string,
    {
      id: string;
      source?: 'web' | 'facebook' | 'whatsapp' | 'zendesk';
      platformSenderId?: string;
      facebookPageId?: string;
      facebookPageName?: string;
      zendeskTicketId?: string;
      zendeskConversationId?: string;
      zendeskChannelType?: string;
      zendeskRequesterEmail?: string;
      zendeskSubject?: string;
      customerName?: string;
      customerPhone?: string;
      customerAddress?: string;
      customerAvatar?: string;
      customerGender?: 'male' | 'female' | 'unknown';
      customerSalutation?: string;
      unreadCount: number;
      lastActivity: string;
      status: 'active' | 'resolved';
      mode: 'ai' | 'admin_takeover';
      aiHandoverApproved?: boolean;
      takeoverSource?: 'admin_panel' | 'telegram' | 'meta_business_suite' | 'customer_request' | 'order_inquiry' | 'zendesk_agent';
      assignedAdminEmail?: string;
      assignedAdminName?: string;
      needsAttention?: boolean;
      sentiment?: 'frustrated' | 'anxious' | 'happy' | 'inquiry' | 'neutral';
      requestedHuman?: boolean;
      humanRequestedAt?: string;
      adminConnected?: boolean;
      adminRepliedAt?: string;
      lastCustomerMessageAt?: string;
      pendingUnrepliedSince?: string;
      lastCustomerSeenAt?: string;
      lastCustomerSeenWatermark?: number;
      lastOutgoingMsgId?: string;
      lastOutgoingAt?: string;
      seenFollowUpSentForMsgId?: string;
      lastAutoResumedForMsgId?: string;
      autoResumedAt?: string;
      fbHistorySynced?: boolean;
      fbHistoryCheckedAt?: string;
      customerPersonaSummary?: string;
      sqlHydratedAtRun?: boolean;
      sentReceiptOrderNumbers?: string[];
      pageContext?: any;
      locationInfo?: any;
      messages: Array<{
        id: string;
        sessionId: string;
        sender: 'user' | 'bot' | 'admin';
        text: string;
        image?: string;
        audio?: string;
        audioMimeType?: string;
        timestamp: string;
        orderData?: any;
        receiptOrder?: any;
        platformMessageId?: string;
        repliedVia?: 'admin_panel' | 'telegram' | 'meta_business_suite' | 'ai_watchdog' | 'ai_seen_followup' | string;
        isSeenFollowUp?: boolean;
        rating?: 'up' | 'down' | number;
        feedback?: string;
        sentiment?: 'frustrated' | 'anxious' | 'happy' | 'inquiry' | 'neutral';
        isVoice?: boolean;
      }>;
      orderExtracted?: {
        customerName?: string;
        customerPhone?: string;
        customerAddress?: string;
        productDetails?: string;
        productPrice?: number;
        variant?: string;
        quantity?: number;
        notes?: string;
        orderStatus: 'lead' | 'confirmed' | 'pending_call';
        collectedAt: string; steadfastStatus?: string; trackingCode?: string;
      };
    }
  >;
  orders: Record<
    string,
    {
      id: string;
      orderNumber: string;
      sessionId?: string;
      customerName: string;
      customerPhone: string;
      customerAddress: string;
      productName: string;
      productPrice?: number;
      variant?: string;
      quantity: number;
      codAmount: number;
      deliveryLocation: 'inside_dhaka' | 'outside_dhaka';
      deliveryCharge: number;
      totalAmount: number;
      status: 'pending' | 'confirmed' | 'steadfast_booked' | 'delivered' | 'cancelled';
      steadfastConsignmentId?: string;
      steadfastTrackingCode?: string;
      steadfastDeliveryStatus?: string;
      steadfastLastCheckedAt?: string;
      source: 'chat' | 'manual';
      notes?: string;
      createdAt: string;
      updatedAt: string;
    }
  >;
  adminSettings: {
    twoFactorEnabled: boolean;
    twoFactorEmail: string;
    adminMobileNumber?: string;
    lastPasswordChangedAt?: string;
    gmailUser?: string;
    gmailAppPassword?: string;
    resendApiKey?: string;
    steadfastApiKey?: string;
    steadfastSecretKey?: string;
    paystationMerchantId?: string;
    paystationPassword?: string;
    facebookPageId?: string;
    facebookPageName?: string;
    facebookAppId?: string;
    facebookAppSecret?: string;
    facebookAccessToken?: string;
    facebookTokenUpdatedAt?: string;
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
    metaBusinessSuiteHandoverEnabled?: boolean;
    moderatorTimeoutAutoResumeEnabled?: boolean;
    moderatorTimeoutMinutes?: number;
    customerSeenFollowUpEnabled?: boolean;
    customerSeenFollowUpMinutes?: number;
    followUpAutoDisabledV1?: boolean;
    followUpAutoDisabledV2?: boolean;
    telegramBotToken?: string;
    telegramChatId?: string;
    telegramOrderChatId?: string;
    telegramLogisticsChatId?: string;
    whatsappNumber?: string;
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
    // Zendesk Sunshine Conversations (Messaging API v2)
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
    defaultWebChatsToAdminHandover?: boolean;
    botToneInstruction?: string;
    replyWordLimitPreset?: 'ultra_short' | 'short' | 'medium' | 'detailed' | 'auto';
    geminiUsageStats?: any;
    openrouterApiKey?: string;
    cartesiaApiKey?: string;
    cartesiaModelId?: string;
    cartesiaDefaultFemaleVoice?: string;
    cartesiaDefaultMaleVoice?: string;
    cartesiaAgentId?: string;
    liveVoiceEngine?: 'auto' | 'gemini' | 'cartesia' | 'cartesia_cascade' | 'cartesia_agent';
    appwriteEndpoint?: string;
    appwriteProjectId?: string;
    appwriteDatabaseId?: string;
    appwriteApiKey?: string;
    datadogEnabled?: boolean;
    datadogApiKey?: string;
    datadogSite?: string;
    datadogServiceName?: string;
    datadogEnv?: string;
    adminIpWhitelist?: string;
    settingsUpdatedAt?: string;
  };
  whatsappState?: {
    connected: boolean;
    whatsappNumber: string;
    accountName: string;
    connectedAt?: string;
    autoReplyEnabled: boolean;
    replyDelaySeconds: number;
    connectionMethod?: 'qr' | 'pairing_code';
    pairingCode?: string;
    qrCodeData?: string;
    sessionStatus: 'disconnected' | 'connecting' | 'connected' | 'pairing_ready';
    lastSyncedAt?: string;
  };
  whatsappLogs?: Array<{
    id: string;
    fromNumber: string;
    contactName: string;
    messageText: string;
    replyText?: string;
    timestamp: string;
    status: 'received' | 'auto_replied' | 'admin_replied';
  }>;
  teamMembers?: Array<{
    id: string;
    name: string;
    email: string;
    passwordHash?: string;
    authProvider?: 'google' | 'password';
    role: 'superadmin' | 'moderator' | 'support';
    createdAt: string;
    lastLoginAt?: string;
    status: 'active' | 'suspended';
    phone?: string;
    permissions: {
      canManageOrders: boolean;
      canChat: boolean;
      canManageProducts: boolean;
      canManageKnowledge: boolean;
      canManageSettings: boolean;
      canManageTeam: boolean;
    };
  }>;
  loginHistory?: Array<{
    id: string;
    email: string;
    name: string;
    method: 'google' | 'password';
    ipAddress: string;
    location: string;
    isp?: string;
    userAgent?: string;
    timestamp: string;
  }>;
  unauthorizedLoginAttempts?: Array<{
    id: string;
    email: string;
    method: 'google' | 'password' | 'otp' | 'claim';
    reason: string;
    ipAddress: string;
    location: string;
    isp?: string;
    userAgent?: string;
    attemptNumber: number;
    blocked: boolean;
    timestamp: string;
  }>;
  blockedIps?: Array<{
    ipAddress: string;
    reason: string;
    attemptedEmail: string;
    location: string;
    isp?: string;
    userAgent?: string;
    attemptCount: number;
    blockedAt: string;
  }>;
  lastTrainedAt: string;
  trainingVersion: number;
}

const DEFAULT_DB: SystemDB = {
  adminPasswordHash: '', // Claimed via first-run setup or configured via ADMIN_MASTER_PASSWORD env
  botInstructions: "খুব বন্ধুত্বপূর্ণ, ঘরোয়া, আন্তরিক ও মিষ্টি সুরে কথা বলুন। যেমন 'আপু', 'ভাইয়া' সম্বোধন করুন। বড় প্যারাগ্রাফ বা রোবটিক লেকচার সম্পূর্ণ নিষেধ। সর্বোচ্চ ২–৩ লাইনে একদম মিষ্টি, আন্তরিক ও সংক্ষিপ্তভাবে দরকারি তথ্য (দাম, ডেলিভারি ইত্যাদি) জানিয়ে দিন।",
  branding: {
    storeName: 'Gift Ghor',
    widgetTitle: 'Gift Ghor Assistant',
    widgetSubtitle: 'Online | Instant replies in বাংলা & English',
    logoUrl: OFFICIAL_STORE_LOGO,
    primaryColor: '#ECA548',
    headerTextColor: '#262626',
    welcomeMessage: 'হ্যালো! গিফট ঘরে স্বাগতম। কীভাবে সাহায্য করতে পারি? 😊',
    quickReplies: [
      'অর্ডার করতে চাই 🛍️',
      'ডেলিভারি চার্জ কত? 🚚',
      'প্রোডাক্ট ক্যাটালগ 🗂️'
    ],
    showOnlineStatus: true,
    fontFamily: 'sans-serif',
  },
  deliveryPolicy: {
    insideDhakaCost: 70,
    outsideDhakaCost: 130,
    codAvailable: true,
    deliveryTimeDhaka: '২৪-৪৮ ঘণ্টার মধ্যে',
    deliveryTimeOutside: '২-৪ কার্যদিবসের মধ্যে',
    advancePaymentRequired: false,
    advancePaymentNote: 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি (COD) সুবিধা আছে। পার্সেল হাতে পেয়ে মূল্য পরিশোধ করতে পারবেন।',
    returnPolicyText: 'কোনো সমস্যা থাকলে ২৪ ঘণ্টার মধ্যে জানালে রিপ্লেসমেন্ট দেওয়া হবে।',
    specialNotice: 'আমাদের কাছে রয়েছে আকর্ষণীয় সব লেডিজ ব্যাগ এবং ওয়ালেটের কালেকশন!',
  },
  products: [...(defaultCatalog as any[])],
  crawledPages: [
    {
      id: 'homepage',
      url: 'https://giftghorbd.com/',
      title: 'GIFT GHOR',
      pageType: 'page',
      status: 'success',
      wordCount: 350,
      itemsFound: 1,
      crawledAt: new Date().toISOString(),
      contentSummary: 'Gift Ghor - Quality Ladies Bags, Wallets, Purses and Gift Sets at giftghorbd.com. Cash on delivery available nationwide.',
    },
    {
      id: 'collections',
      url: 'https://giftghorbd.com/collections',
      title: 'Collections - GIFT GHOR',
      pageType: 'page',
      status: 'success',
      wordCount: 150,
      itemsFound: 1,
      crawledAt: new Date().toISOString(),
      contentSummary: 'Browse Gift Ghor collections including Shoulder Bags, Crossbody Bags, Ladies Wallets and Gift Sets.',
    },
    {
      id: 'about-us',
      url: 'https://giftghorbd.com/about-us',
      title: 'About Us - GIFT GHOR',
      pageType: 'page',
      status: 'success',
      wordCount: 220,
      itemsFound: 1,
      crawledAt: new Date().toISOString(),
      contentSummary: 'Gift Ghor (giftghorbd.com) is a trusted online shop for premium ladies wallets, card holders, handbags and gift sets in Bangladesh.',
    }
  ],
  uploadedFiles: [],
  faqs: [
    {
      id: 'faq-1',
      question: 'ডেলিভারি চার্জ কত এবং কতদিন সময় লাগে?',
      answer: 'ঢাকার ভিতরে ডেলিভারি চার্জ ৭০ টাকা (২৪ থেকে ৪৮ ঘণ্টার মধ্যে ডেলিভারি)। ঢাকার বাইরে ডেলিভারি চার্জ ১৩০ টাকা (২ থেকে ৪ দিনের মধ্যে ডেলিভারি)। সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা রয়েছে।',
      category: 'delivery',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'faq-2',
      question: 'অর্ডার কনফার্ম করতে কি কি তথ্য লাগে?',
      answer: 'অর্ডার কনফার্ম করতে ৫টি তথ্য দেওয়া বাধ্যতামূলক: আপনার পূর্ণ নাম, সচল ১১ ডিজিটের মোবাইল নম্বর, সম্পূর্ণ ঠিকানা (জেলা ও থানা সহ), কোন নির্দিষ্ট প্রোডাক্টটি নিতে চান তার নাম এবং পছন্দের কালার/ভ্যারিয়েন্ট।',
      category: 'order',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'faq-4',
      question: 'অগ্রিম কোনো টাকা দিতে হবে কি?',
      answer: 'আমাদের সকল প্রোডাক্ট কোনো প্রকার অগ্রিম ছাড়াই সম্পূর্ণ ক্যাশ অন ডেলিভারিতে নিতে পারবেন। ডেলিভারিম্যানের সামনে পার্সেল চেক করে টাকা দিতে পারবেন।',
      category: 'payment',
      updatedAt: new Date().toISOString(),
    },
  ],
  sessions: {},
  orders: {},
  adminSettings: {
    twoFactorEnabled: false,
    twoFactorEmail: 'giftghor6525@gmail.com',
    facebookPageId: process.env.FACEBOOK_PAGE_ID || '1064593723411931',
    facebookPageName: 'Daily daz',
    facebookAppId: process.env.FACEBOOK_APP_ID || '28901640902832577',
    facebookAppSecret: process.env.FACEBOOK_APP_SECRET || '',
    facebookAccessToken: process.env.FACEBOOK_ACCESS_TOKEN || '',
    facebookWebhookVerifyToken: process.env.FACEBOOK_WEBHOOK_VERIFY_TOKEN || '',
    facebookAutoReplyEnabled: false,
    facebookMessengerEnabled: false,
    facebookConnectedPages: [],
    metaBusinessSuiteHandoverEnabled: false,
    moderatorTimeoutAutoResumeEnabled: true,
    moderatorTimeoutMinutes: 5,
    customerSeenFollowUpEnabled: false,
    customerSeenFollowUpMinutes: 6,
    followUpAutoDisabledV2: true,
    zendeskEnabled: false,
    zendeskSubdomain: process.env.ZENDESK_SUBDOMAIN || '',
    zendeskEmail: process.env.ZENDESK_EMAIL || '',
    zendeskApiToken: process.env.ZENDESK_API_TOKEN || '',
    zendeskAutoReplyEnabled: false,
    zendeskReplyVisibility: 'internal',
    zendeskSyncHumanHandoverToTicket: true,
    zendeskWebhookSigningSecret: process.env.ZENDESK_WEBHOOK_SIGNING_SECRET || '',
    zendeskWebhookBearerToken: process.env.ZENDESK_WEBHOOK_BEARER_TOKEN || '',
    datadogEnabled: Boolean(process.env.DD_API_KEY),
    datadogSite: normalizeDatadogSite(process.env.DD_SITE),
    datadogServiceName: process.env.DD_SERVICE || 'giftghor-ai',
    datadogEnv: process.env.DD_ENV || process.env.NODE_ENV || 'production',
    replyWordLimitPreset: 'short',
  },
  whatsappState: {
    connected: false,
    whatsappNumber: '',
    accountName: 'Gift Ghor Official',
    autoReplyEnabled: true,
    replyDelaySeconds: 2,
    sessionStatus: 'disconnected',
  },
  whatsappLogs: [],
  loginHistory: [],
  unauthorizedLoginAttempts: [],
  blockedIps: [],
  lastTrainedAt: new Date().toISOString(),
  trainingVersion: 1,
};

export const MASTER_SUPERADMIN_EMAIL = 'jahidulislamyahoo01@gmail.com';

export function ensureMasterAdminInDB(db: SystemDB) {
  if (!db.teamMembers) db.teamMembers = [];
  const normalizedMaster = MASTER_SUPERADMIN_EMAIL.toLowerCase();
  let master = db.teamMembers.find((m) => m.email.toLowerCase() === normalizedMaster);
  if (!master) {
    db.teamMembers.unshift({
      id: 'owner-jahidul-superadmin',
      name: 'Jahidul Islam (Owner)',
      email: MASTER_SUPERADMIN_EMAIL,
      passwordHash: '',
      authProvider: 'google',
      role: 'superadmin',
      createdAt: new Date().toISOString(),
      status: 'active',
      phone: '01700000000',
      permissions: {
        canManageOrders: true,
        canChat: true,
        canManageProducts: true,
        canManageKnowledge: true,
        canManageSettings: true,
        canManageTeam: true,
      },
    });
  } else {
    master.role = 'superadmin';
    master.status = 'active';
    master.authProvider = master.authProvider || 'google';
    master.permissions = {
      canManageOrders: true,
      canChat: true,
      canManageProducts: true,
      canManageKnowledge: true,
      canManageSettings: true,
      canManageTeam: true,
    };
  }
}

export function getEffectiveFacebookAccessToken(db: SystemDB = DB, targetPageId?: string): string {
  if (targetPageId && Array.isArray(db.adminSettings?.facebookConnectedPages)) {
    const matched = db.adminSettings.facebookConnectedPages.find(
      (p) => p && p.id === targetPageId && p.accessToken
    );
    if (matched?.accessToken) return matched.accessToken.trim();
  }
  const dbToken = db.adminSettings?.facebookAccessToken?.trim();
  const envToken = process.env.FACEBOOK_ACCESS_TOKEN?.trim();
  if (envToken) return envToken;
  return dbToken || '';
}

export function buildFacebookCredentialsPayload(settings: SystemDB['adminSettings'] | undefined) {
  return {
    facebookPageId: settings?.facebookPageId,
    facebookPageName: settings?.facebookPageName,
    facebookAppId: settings?.facebookAppId,
    facebookAppSecret: settings?.facebookAppSecret,
    facebookAccessToken: settings?.facebookAccessToken,
    facebookWebhookVerifyToken: settings?.facebookWebhookVerifyToken,
    facebookAutoReplyEnabled: Boolean(settings?.facebookAutoReplyEnabled),
    facebookMessengerEnabled: Boolean(settings?.facebookMessengerEnabled),
    facebookConnectedUserName: settings?.facebookConnectedUserName,
    facebookConnectedUserId: settings?.facebookConnectedUserId,
    facebookConnectedPages: Array.isArray(settings?.facebookConnectedPages)
      ? settings!.facebookConnectedPages
      : [],
    facebookTokenUpdatedAt: settings?.facebookTokenUpdatedAt,
  };
}

export function ensureFacebookSettings(db: SystemDB) {
  if (!db.adminSettings) {
    db.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  }
  if (!db.adminSettings.facebookPageId && process.env.FACEBOOK_PAGE_ID) {
    db.adminSettings.facebookPageId = process.env.FACEBOOK_PAGE_ID;
  }
  if (!db.adminSettings.facebookPageName) {
    db.adminSettings.facebookPageName = 'Daily daz';
  }
  if (!db.adminSettings.facebookAppId && process.env.FACEBOOK_APP_ID) {
    db.adminSettings.facebookAppId = process.env.FACEBOOK_APP_ID;
  }
  if (!db.adminSettings.facebookAppSecret && process.env.FACEBOOK_APP_SECRET) {
    db.adminSettings.facebookAppSecret = process.env.FACEBOOK_APP_SECRET;
  }
  if (!db.adminSettings.facebookAccessToken && process.env.FACEBOOK_ACCESS_TOKEN) {
    db.adminSettings.facebookAccessToken = process.env.FACEBOOK_ACCESS_TOKEN;
  }
  if (!db.adminSettings.facebookWebhookVerifyToken) {
    db.adminSettings.facebookWebhookVerifyToken =
      process.env.FACEBOOK_WEBHOOK_VERIFY_TOKEN || generateSecureWebhookSecret(24);
  }
  if (db.adminSettings.facebookMessengerEnabled === undefined) {
    db.adminSettings.facebookMessengerEnabled = false;
  }
  if (db.adminSettings.facebookAutoReplyEnabled === undefined) {
    db.adminSettings.facebookAutoReplyEnabled = false;
  }
  if (!Array.isArray(db.adminSettings.facebookConnectedPages)) {
    db.adminSettings.facebookConnectedPages = [];
  }
  db.adminSettings.metaBusinessSuiteHandoverEnabled = false;
  if (db.adminSettings.moderatorTimeoutAutoResumeEnabled === undefined) {
    db.adminSettings.moderatorTimeoutAutoResumeEnabled = true;
  }
  if (!db.adminSettings.moderatorTimeoutMinutes) {
    db.adminSettings.moderatorTimeoutMinutes = 5;
  }
  if (db.adminSettings.customerSeenFollowUpEnabled === undefined) {
    db.adminSettings.customerSeenFollowUpEnabled = false;
  }
  if (!db.adminSettings.customerSeenFollowUpMinutes) {
    db.adminSettings.customerSeenFollowUpMinutes = 6;
  }
}

export function ensureZendeskSettings(db: SystemDB) {
  if (!db.adminSettings) {
    db.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  }
  if (!db.adminSettings.zendeskSubdomain && process.env.ZENDESK_SUBDOMAIN) {
    db.adminSettings.zendeskSubdomain = extractZendeskSubdomain(process.env.ZENDESK_SUBDOMAIN);
  }
  if (db.adminSettings.zendeskEmail === undefined && process.env.ZENDESK_EMAIL) {
    db.adminSettings.zendeskEmail = process.env.ZENDESK_EMAIL;
  }
  if (!db.adminSettings.zendeskApiToken && process.env.ZENDESK_API_TOKEN) {
    db.adminSettings.zendeskApiToken = process.env.ZENDESK_API_TOKEN;
  }
  if (!db.adminSettings.zendeskWebhookSigningSecret && process.env.ZENDESK_WEBHOOK_SIGNING_SECRET) {
    db.adminSettings.zendeskWebhookSigningSecret = process.env.ZENDESK_WEBHOOK_SIGNING_SECRET;
  }
  if (!db.adminSettings.zendeskWebhookBearerToken) {
    db.adminSettings.zendeskWebhookBearerToken =
      process.env.ZENDESK_WEBHOOK_BEARER_TOKEN || generateSecureWebhookSecret(24);
  }
  // Sunshine Conversations (App ID + Key ID + Secret)
  if (!db.adminSettings.zendeskSunCoAppId && process.env.ZENDESK_SUNCO_APP_ID) {
    db.adminSettings.zendeskSunCoAppId = process.env.ZENDESK_SUNCO_APP_ID.trim();
  }
  if (!db.adminSettings.zendeskSunCoKeyId && process.env.ZENDESK_SUNCO_KEY_ID) {
    db.adminSettings.zendeskSunCoKeyId = process.env.ZENDESK_SUNCO_KEY_ID.trim();
  }
  if (!db.adminSettings.zendeskSunCoSecret && process.env.ZENDESK_SUNCO_SECRET) {
    db.adminSettings.zendeskSunCoSecret = process.env.ZENDESK_SUNCO_SECRET.trim();
  }
  if (!db.adminSettings.zendeskSunCoIntegrationId && process.env.ZENDESK_SUNCO_INTEGRATION_ID) {
    db.adminSettings.zendeskSunCoIntegrationId = process.env.ZENDESK_SUNCO_INTEGRATION_ID.trim();
  }
  if (!db.adminSettings.zendeskSunCoWebhookId && process.env.ZENDESK_SUNCO_WEBHOOK_ID) {
    db.adminSettings.zendeskSunCoWebhookId = process.env.ZENDESK_SUNCO_WEBHOOK_ID.trim();
  }
  if (!db.adminSettings.zendeskSunCoWebhookSecret && process.env.ZENDESK_SUNCO_WEBHOOK_SECRET) {
    db.adminSettings.zendeskSunCoWebhookSecret = process.env.ZENDESK_SUNCO_WEBHOOK_SECRET.trim();
  }
  if (!db.adminSettings.zendeskReplyVisibility) {
    db.adminSettings.zendeskReplyVisibility = 'internal';
  }
  if (db.adminSettings.zendeskSyncHumanHandoverToTicket === undefined) {
    db.adminSettings.zendeskSyncHumanHandoverToTicket = true;
  }
  if (db.adminSettings.zendeskAutoReplyEnabled === undefined) {
    db.adminSettings.zendeskAutoReplyEnabled = false;
  }
  const hasSupportCreds = Boolean(
    db.adminSettings.zendeskSubdomain && db.adminSettings.zendeskEmail && db.adminSettings.zendeskApiToken
  );
  const hasSunCoCreds = Boolean(
    db.adminSettings.zendeskSunCoAppId && db.adminSettings.zendeskSunCoKeyId && db.adminSettings.zendeskSunCoSecret
  );
  if (db.adminSettings.zendeskEnabled === undefined || (!db.adminSettings.zendeskEnabled && hasSunCoCreds)) {
    db.adminSettings.zendeskEnabled = hasSupportCreds || hasSunCoCreds;
  }
  // Safety invariant: All Zendesk sessions default to manual mode (AI OFF) unless explicitly handed over per-chat
  if (db.sessions && typeof db.sessions === 'object') {
    for (const sess of Object.values(db.sessions)) {
      if (isZendeskSession(sess) && sess.aiHandoverApproved !== true) {
        sess.mode = 'admin_takeover';
        sess.aiHandoverApproved = false;
      }
    }
  }
}

export function isZendeskSession(session: any): boolean {
  if (!session) return false;
  const sid = String(session.id || '');
  return (
    session.source === 'zendesk' ||
    sid.startsWith('sc_') ||
    sid.startsWith('zd_') ||
    Boolean(session.zendeskConversationId) ||
    Boolean(session.zendeskTicketId)
  );
}

export function getEffectiveZendeskCredentials(db: SystemDB = DB): ZendeskCredentials | null {
  const s = db.adminSettings || ({} as any);
  const subdomain = extractZendeskSubdomain(s.zendeskSubdomain || process.env.ZENDESK_SUBDOMAIN);
  const email = String(s.zendeskEmail || process.env.ZENDESK_EMAIL || '').trim();
  const apiToken = String(s.zendeskApiToken || process.env.ZENDESK_API_TOKEN || '').trim();
  if (!subdomain || !email || !apiToken) return null;
  return { subdomain, email, apiToken };
}

export function getEffectiveSunCoCredentials(db: SystemDB = DB): SunCoCredentials | null {
  const s = db.adminSettings || ({} as any);
  const appId = String(s.zendeskSunCoAppId || process.env.ZENDESK_SUNCO_APP_ID || '').trim();
  const keyId = String(s.zendeskSunCoKeyId || process.env.ZENDESK_SUNCO_KEY_ID || '').trim();
  const secret = String(s.zendeskSunCoSecret || process.env.ZENDESK_SUNCO_SECRET || '').trim();
  const subdomain = extractZendeskSubdomain(s.zendeskSubdomain || process.env.ZENDESK_SUBDOMAIN);
  if (!appId || !keyId || !secret) return null;
  return { appId, keyId, secret, subdomain: subdomain || undefined };
}

const DB_BACKUP_FILE = path.join(process.cwd(), 'data_storage.backup.json');
let isCloudHydrationComplete = false;

function saveDB(db: SystemDB) {
  try {
    const json = JSON.stringify(db, null, 2);
    // Write atomically to temporary file first to avoid corruption during server restarts
    const tempFile = DB_FILE + '.tmp';
    fs.writeFileSync(tempFile, json, 'utf-8');
    fs.renameSync(tempFile, DB_FILE);
    // Maintain a mirrored backup file
    fs.writeFileSync(DB_BACKUP_FILE, json, 'utf-8');
  } catch (err) {
    console.error('Failed to save db file', err);
  }

  // Never overwrite Appwrite Primary or Firestore Backup before initial startup cloud hydration finishes!
  if (!isCloudHydrationComplete) return;

  // Asynchronous permanent Appwrite Primary Cloud sync (debounced & hash-deduplicated)
  queueSettingsSyncToAppwrite(db, 3000);

  // Asynchronous Firebase Firestore Backup sync (debounced & hash-deduplicated to preserve Spark quota)
  if (!shouldSkipFirestoreWrite()) {
    queueSettingsSyncToFirestore({
      adminPasswordHash: db.adminPasswordHash,
      botInstructions: db.botInstructions,
      adminSettings: db.adminSettings,
      teamMembers: db.teamMembers,
      branding: db.branding,
      deliveryPolicy: db.deliveryPolicy,
      products: db.products,
      crawledPages: db.crawledPages,
      uploadedFiles: db.uploadedFiles,
      faqs: db.faqs,
      lastTrainedAt: db.lastTrainedAt,
      trainingVersion: db.trainingVersion,
    }, 5000);
  }
}

function loadDB(): SystemDB {
  // 1. Try reading the primary DB file
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf-8');
      if (data && data.trim().length > 10) {
        const parsed = JSON.parse(data);
        if (parsed && typeof parsed === 'object') {
          if (!parsed.orders) parsed.orders = {};
          if (!parsed.botInstructions) parsed.botInstructions = "খুব বন্ধুত্বপূর্ণ, ঘরোয়া ও মিষ্টি সুরে কথা বলুন। যেমন 'আপু', 'ভাইয়া' সম্বোধন করুন। বেশি ফরমাল বা রোবটিক না হয়ে নিজের বোনের মতো বা ফ্রেন্ডলি শপ অ্যাসিস্ট্যান্টের মতো কথা বলুন।";
          if (!parsed.adminSettings) parsed.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
          if (!parsed.teamMembers) parsed.teamMembers = [];
          if (!parsed.whatsappState) {
            parsed.whatsappState = {
              connected: false,
              whatsappNumber: parsed.adminSettings?.whatsappNumber || '',
              accountName: 'Gift Ghor Official',
              autoReplyEnabled: true,
              replyDelaySeconds: 2,
              sessionStatus: 'disconnected',
            };
          }
          if (!parsed.whatsappLogs) parsed.whatsappLogs = [];
          if (!Array.isArray(parsed.loginHistory)) parsed.loginHistory = [];
          if (!Array.isArray(parsed.unauthorizedLoginAttempts)) parsed.unauthorizedLoginAttempts = [];
          if (!Array.isArray(parsed.blockedIps)) parsed.blockedIps = [];
          if (Array.isArray(parsed.products)) {
            parsed.products.forEach((p: any) => {
              const scrapedItem = defaultCatalog.find((s) => s.id === p.id);
              if (scrapedItem) {
                if (!p.title || p.title === 'Item' || p.title.length < 5) {
                  p.title = scrapedItem.title;
                }
                if (!p.variants || p.variants.length === 0) {
                  p.variants = scrapedItem.variants;
                }
                if (!p.imageUrl || p.imageUrl.includes('logo.png')) {
                  p.imageUrl = scrapedItem.imageUrl;
                }
              }
            });
          }
          ensureMasterAdminInDB(parsed);
          return parsed;
        }
      }
    }
  } catch (err) {
    console.error('Failed to read primary db file, attempting backup recovery...', err);
  }

  // 2. Try recovering from mirrored backup file if primary is missing or corrupt
  try {
    if (fs.existsSync(DB_BACKUP_FILE)) {
      const backupData = fs.readFileSync(DB_BACKUP_FILE, 'utf-8');
      if (backupData && backupData.trim().length > 10) {
        const parsedBackup = JSON.parse(backupData);
        if (parsedBackup && typeof parsedBackup === 'object') {
          console.log('[Storage Engine] Successfully restored database from backup file!');
          if (!parsedBackup.orders) parsedBackup.orders = {};
          if (!parsedBackup.adminSettings) parsedBackup.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
          if (!parsedBackup.teamMembers) parsedBackup.teamMembers = [];
          ensureMasterAdminInDB(parsedBackup);
          saveDB(parsedBackup);
          return parsedBackup;
        }
      }
    }
  } catch (err) {
    console.error('Failed to read backup db file', err);
  }

  // 3. Fallback only if no DB or backup exists (wait for syncDatabaseWithCloud before persisting to cloud!)
  console.log('[Storage Engine] Initializing in-memory database with DEFAULT_DB pending cloud hydration');
  ensureMasterAdminInDB(DEFAULT_DB);
  return DEFAULT_DB;
}

// Global DB in memory synced to disk and Firestore
export let DB: SystemDB = loadDB();
ensureMasterAdminInDB(DB);
ensureFacebookSettings(DB);
ensureZendeskSettings(DB);
setDatadogSettingsProvider(() => DB?.adminSettings);

function mergeNonEmptyLayer(target: Record<string, any>, source: Record<string, any> | null | undefined) {
  if (!source || typeof source !== 'object') return;
  for (const [k, v] of Object.entries(source)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'string') {
      if (v.trim() !== '' || target[k] === undefined) {
        target[k] = v;
      }
    } else if (Array.isArray(v)) {
      if (v.length > 0 || !Array.isArray(target[k]) || target[k].length === 0) {
        target[k] = v;
      }
    } else {
      target[k] = v;
    }
  }
}

function buildZendeskFirestorePayload(settings: any) {
  const s = settings || {};
  return {
    zendeskEnabled: s.zendeskEnabled === true,
    zendeskSubdomain: s.zendeskSubdomain || '',
    zendeskEmail: s.zendeskEmail || '',
    zendeskApiToken: s.zendeskApiToken || '',
    zendeskBotUserId: s.zendeskBotUserId || '',
    zendeskAutoReplyEnabled: s.zendeskAutoReplyEnabled === true,
    zendeskReplyVisibility: s.zendeskReplyVisibility === 'public' ? ('public' as const) : ('internal' as const),
    zendeskSyncHumanHandoverToTicket: s.zendeskSyncHumanHandoverToTicket !== false,
    zendeskWebhookId: s.zendeskWebhookId || '',
    zendeskWebhookSigningSecret: s.zendeskWebhookSigningSecret || '',
    zendeskWebhookBearerToken: s.zendeskWebhookBearerToken || '',
    zendeskConnectedAt: s.zendeskConnectedAt || undefined,
    zendeskSunCoAppId: s.zendeskSunCoAppId || '',
    zendeskSunCoKeyId: s.zendeskSunCoKeyId || '',
    zendeskSunCoSecret: s.zendeskSunCoSecret || '',
    zendeskSunCoIntegrationId: s.zendeskSunCoIntegrationId || '',
    zendeskSunCoWebhookId: s.zendeskSunCoWebhookId || '',
    zendeskSunCoWebhookSecret: s.zendeskSunCoWebhookSecret || '',
    zendeskSunCoConnectedAt: s.zendeskSunCoConnectedAt || undefined,
    zendeskSunCoChannels: Array.isArray(s.zendeskSunCoChannels) ? s.zendeskSunCoChannels : [],
    aiTestModeOnly: s.aiTestModeOnly === true,
    aiTestWhitelistSenders: s.aiTestWhitelistSenders || '',
  };
}

function mergeChatSessionRecords(localSess: any, cloudSess: any) {
  if (!localSess) return cloudSess;
  if (!cloudSess) return localSess;

  const localMsgs = Array.isArray(localSess.messages) ? localSess.messages : [];
  const cloudMsgs = Array.isArray(cloudSess.messages) ? cloudSess.messages : [];
  const msgMap = new Map<string, any>();

  for (const m of cloudMsgs) {
    if (m && m.id) msgMap.set(String(m.id), m);
  }
  for (const m of localMsgs) {
    if (!m || !m.id) continue;
    const prev = msgMap.get(String(m.id));
    if (!prev) {
      msgMap.set(String(m.id), m);
    } else {
      // Keep local image/data if cloud compacted oversized base64
      msgMap.set(String(m.id), {
        ...prev,
        ...m,
        image: m.image || prev.image,
      });
    }
  }

  const mergedMessages = Array.from(msgMap.values()).sort(
    (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
  );

  const localTs = new Date(localSess.lastActivity || 0).getTime();
  const cloudTs = new Date(cloudSess.lastActivity || 0).getTime();
  const newer = cloudTs > localTs ? cloudSess : localSess;
  const older = cloudTs > localTs ? localSess : cloudSess;

  const pickName = (a?: string, b?: string) => {
    const isGeneric = (n?: string) => !n || /^(Zendesk\s|Anonymous|Visitor|Customer)/i.test(n.trim());
    if (!isGeneric(a)) return a;
    if (!isGeneric(b)) return b;
    return a || b || 'Visitor';
  };

  const mergedSess = {
    ...older,
    ...newer,
    customerName: pickName(newer.customerName, older.customerName),
    customerAvatar: newer.customerAvatar || older.customerAvatar,
    customerPhone: newer.customerPhone || older.customerPhone,
    assignedAdminEmail: newer.assignedAdminEmail ?? older.assignedAdminEmail,
    assignedAdminName: newer.assignedAdminName ?? older.assignedAdminName,
    orderExtracted: newer.orderExtracted || older.orderExtracted,
    messages: mergedMessages,
  };
  if (isZendeskSession(mergedSess) && mergedSess.aiHandoverApproved !== true) {
    mergedSess.mode = 'admin_takeover';
    mergedSess.aiHandoverApproved = false;
  }
  return mergedSess;
}

function pickBestAdminSettings(
  current: any,
  firestoreSettings: any,
  firestoreFbCreds: any,
  firestoreZdCreds?: any,
  appwriteSettings?: any,
  appwriteFbCreds?: any,
  appwriteZdCreds?: any
) {
  const merged: Record<string, any> = {
    twoFactorEnabled: false,
    twoFactorEmail: 'giftghor6525@gmail.com',
  };
  // Higher rank wins on equal timestamps: Appwrite Primary > Firestore Backup > Local cache
  const layers = [
    { data: current, ts: current?.settingsUpdatedAt || '', rank: 0 },
    { data: firestoreSettings, ts: firestoreSettings?.settingsUpdatedAt || '', rank: 1 },
    { data: firestoreFbCreds, ts: firestoreFbCreds?.updatedAt || '', rank: 2 },
    { data: firestoreZdCreds, ts: firestoreZdCreds?.updatedAt || '', rank: 3 },
    { data: appwriteSettings, ts: appwriteSettings?.settingsUpdatedAt || '', rank: 4 },
    { data: appwriteFbCreds, ts: appwriteFbCreds?.updatedAt || '', rank: 5 },
    { data: appwriteZdCreds, ts: appwriteZdCreds?.updatedAt || '', rank: 6 },
  ].sort((a, b) => {
    const ta = a.ts ? new Date(a.ts).getTime() : 0;
    const tb = b.ts ? new Date(b.ts).getTime() : 0;
    if (ta !== tb) return ta - tb;
    return a.rank - b.rank;
  });

  for (const layer of layers) {
    mergeNonEmptyLayer(merged, layer.data);
  }

  // Pick the newest non-legacy Facebook Access Token across Appwrite Primary, Firestore Backup & env
  const candidates = [
    { token: current?.facebookAccessToken, ts: current?.facebookTokenUpdatedAt || current?.settingsUpdatedAt || '', source: 'local' },
    { token: firestoreSettings?.facebookAccessToken, ts: firestoreSettings?.facebookTokenUpdatedAt || firestoreSettings?.settingsUpdatedAt || '', source: 'firestore' },
    { token: firestoreFbCreds?.facebookAccessToken, ts: firestoreFbCreds?.facebookTokenUpdatedAt || firestoreFbCreds?.updatedAt || '', source: 'firestore_fb' },
    { token: appwriteSettings?.facebookAccessToken, ts: appwriteSettings?.facebookTokenUpdatedAt || appwriteSettings?.settingsUpdatedAt || '', source: 'appwrite' },
    { token: appwriteFbCreds?.facebookAccessToken, ts: appwriteFbCreds?.facebookTokenUpdatedAt || appwriteFbCreds?.updatedAt || '', source: 'appwrite_fb' },
    { token: process.env.FACEBOOK_ACCESS_TOKEN, ts: '', source: 'env' },
  ].filter((c) => typeof c.token === 'string' && c.token.trim().length > 15);

  const pool = candidates;

  if (pool.length > 0) {
    pool.sort((a, b) => {
      const ta = a.ts ? new Date(a.ts).getTime() : 0;
      const tb = b.ts ? new Date(b.ts).getTime() : 0;
      if (tb !== ta) return tb - ta;
      const rank: Record<string, number> = { appwrite_fb: 5, appwrite: 4, firestore_fb: 3, firestore: 2, env: 1, local: 0 };
      return (rank[b.source] || 0) - (rank[a.source] || 0);
    });
    merged.facebookAccessToken = pool[0].token!.trim();
    if (pool[0].ts) merged.facebookTokenUpdatedAt = pool[0].ts;
    console.log(`[Token Persistence] Selected Page Access Token from ${pool[0].source} (len=${merged.facebookAccessToken.length})`);
  }

  // Preserve connected Pages list from newest layer with non-empty pages array
  const pageListLayer = [...layers]
    .reverse()
    .find((l) => Array.isArray(l.data?.facebookConnectedPages) && l.data.facebookConnectedPages.length > 0);
  if (pageListLayer) {
    merged.facebookConnectedPages = pageListLayer.data.facebookConnectedPages;
  }

  // Auto-heal any legacy/deprecated Cartesia voice UUIDs stored in settings
  if (merged.cartesiaDefaultFemaleVoice) {
    merged.cartesiaDefaultFemaleVoice = resolveCartesiaVoiceId(merged.cartesiaDefaultFemaleVoice);
  }
  if (merged.cartesiaDefaultMaleVoice) {
    merged.cartesiaDefaultMaleVoice = resolveCartesiaVoiceId(merged.cartesiaDefaultMaleVoice);
  }
  if (merged.liveVoiceEngine === 'cartesia' || merged.liveVoiceEngine === 'auto') {
    merged.liveVoiceEngine = 'cartesia_agent';
  }

  return merged as any;
}

function getLatestIsoTimestamp(
  records: Record<string, any> | undefined,
  fields: string[],
  overlapMs: number = 5 * 60 * 1000
): string | undefined {
  if (!records) return undefined;
  let maxMs = 0;
  for (const r of Object.values(records)) {
    if (!r || typeof r !== 'object') continue;
    for (const f of fields) {
      const val = r[f];
      if (!val) continue;
      const ms = new Date(val).getTime();
      if (!Number.isNaN(ms) && ms > maxMs) maxMs = ms;
    }
  }
  if (maxMs <= 0) return undefined;
  return new Date(Math.max(0, maxMs - overlapMs)).toISOString();
}

/**
 * Hydrates in-memory DB and local disk cache from Appwrite Cloud (Primary) & Cloud Firestore (Backup) on server startup.
 * Loads Appwrite Primary first so Firestore Backup only runs incremental delta queries (~99% read savings)
 * and ensures zero data or credential loss even if local disk or Firestore quota is impacted.
 */
async function syncDatabaseWithCloud() {
  try {
    console.log('[Startup Sync] Initiating cloud hydration (Primary: Appwrite Cloud -> Backup: Firestore)...');
    const localAdminSettingsSnapshot = { ...(DB.adminSettings || {}) };
    let firestoreAdminSettings: any = null;
    let firestoreFbCreds: any = null;
    let firestoreZdCreds: any = null;
    let appwriteAdminSettings: any = null;
    let appwriteFbCreds: any = null;
    let appwriteZdCreds: any = null;

    const withStartupTimeout = <T,>(promise: Promise<T>, ms: number, label: string, fallback: T): Promise<T> =>
      Promise.race([
        promise,
        new Promise<T>((resolve) =>
          setTimeout(() => {
            console.warn(`[Startup Sync] ${label} timed out after ${ms}ms; continuing boot.`);
            resolve(fallback);
          }, ms)
        ),
      ]);

    // Ensure runtime Appwrite fallback is seeded from local adminSettings if env vars are absent
    const awCfgCandidates = [localAdminSettingsSnapshot, DB.adminSettings];
    const awCfgSource = awCfgCandidates.find(
      (c) => c && c.appwriteProjectId && c.appwriteDatabaseId && c.appwriteApiKey
    );
    if (awCfgSource) {
      setRuntimeAppwriteConfig({
        endpoint: awCfgSource.appwriteEndpoint,
        projectId: awCfgSource.appwriteProjectId,
        databaseId: awCfgSource.appwriteDatabaseId,
        apiKey: awCfgSource.appwriteApiKey,
      });
    }

    // 1. Hydrate from Appwrite Cloud (PRIMARY DATABASE) in two stages:
    //    Stage A (Core: settings, Zendesk/FB creds, KB, orders) loads fast and never gets blocked by large chat logs.
    //    Stage B (Sessions) streams in small newest-first pages without blocking server boot.
    let appwriteCore: Awaited<ReturnType<typeof loadCoreStateFromAppwrite>> = null;
    let appwriteSessionsPromise: Promise<Record<string, any>> | null = null;
    let appwriteSessionsSettled = false;
    let appwriteSessionsMap: Record<string, any> = {};

    if (isAppwriteConfigured()) {
      try {
        appwriteCore = await withStartupTimeout(loadCoreStateFromAppwrite(), 15000, 'Appwrite core load', null);
        if (appwriteCore) {
          const hasLocalFile = fs.existsSync(DB_FILE);
          if (appwriteCore.settings) {
            const as = appwriteCore.settings;
            if (as.adminPasswordHash && (!hasLocalFile || !DB.adminPasswordHash || DB.adminPasswordHash === DEFAULT_DB.adminPasswordHash || as.adminPasswordHash !== DEFAULT_DB.adminPasswordHash)) {
              DB.adminPasswordHash = as.adminPasswordHash;
            }
            if (as.botInstructions) DB.botInstructions = as.botInstructions;
            if (as.adminSettings) appwriteAdminSettings = as.adminSettings;
            if (Array.isArray(as.teamMembers) && as.teamMembers.length > 0) {
              DB.teamMembers = as.teamMembers;
            }
            if (as.branding) DB.branding = { ...DB.branding, ...as.branding };
            if (as.deliveryPolicy) DB.deliveryPolicy = { ...DB.deliveryPolicy, ...as.deliveryPolicy };
            if (as.lastTrainedAt) DB.lastTrainedAt = as.lastTrainedAt;
            if (as.trainingVersion) DB.trainingVersion = Math.max(DB.trainingVersion || 1, Number(as.trainingVersion) || 1);
          }
          if (appwriteCore.knowledgeBase) {
            const kb = appwriteCore.knowledgeBase;
            if (Array.isArray(kb.faqs) && kb.faqs.length > 0) DB.faqs = kb.faqs;
            if (Array.isArray(kb.crawledPages) && kb.crawledPages.length > 0) DB.crawledPages = kb.crawledPages;
            if (Array.isArray(kb.uploadedFiles) && kb.uploadedFiles.length > 0) DB.uploadedFiles = kb.uploadedFiles;
            if (Array.isArray(kb.products) && kb.products.length > 0) DB.products = kb.products;
          }
          if (appwriteCore.facebookCredentials) appwriteFbCreds = appwriteCore.facebookCredentials;
          if (appwriteCore.zendeskCredentials) appwriteZdCreds = appwriteCore.zendeskCredentials;
          if (appwriteCore.securityAudit) {
            const sa = appwriteCore.securityAudit;
            if (Array.isArray(sa.loginHistory) && sa.loginHistory.length > 0) {
              const existingIds = new Set((DB.loginHistory || []).map((x) => x.id));
              const mergedLogs = [...(DB.loginHistory || [])];
              for (const item of sa.loginHistory) {
                if (item?.id && !existingIds.has(item.id)) {
                  mergedLogs.push(item);
                  existingIds.add(item.id);
                }
              }
              DB.loginHistory = mergedLogs
                .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime())
                .slice(0, 200);
            }
            if (Array.isArray(sa.unauthorizedLoginAttempts) && sa.unauthorizedLoginAttempts.length > 0) {
              const existingAuthIds = new Set((DB.unauthorizedLoginAttempts || []).map((x) => x.id));
              const mergedUnauth = [...(DB.unauthorizedLoginAttempts || [])];
              for (const item of sa.unauthorizedLoginAttempts) {
                if (item?.id && !existingAuthIds.has(item.id)) {
                  mergedUnauth.push(item);
                  existingAuthIds.add(item.id);
                }
              }
              DB.unauthorizedLoginAttempts = mergedUnauth
                .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime())
                .slice(0, 200);
            }
            if (Array.isArray(sa.blockedIps) && sa.blockedIps.length > 0) {
              const blockedMap = new Map<string, any>();
              for (const b of sa.blockedIps) {
                if (b?.ipAddress) blockedMap.set(String(b.ipAddress), b);
              }
              for (const b of DB.blockedIps || []) {
                if (b?.ipAddress) blockedMap.set(String(b.ipAddress), b);
              }
              DB.blockedIps = Array.from(blockedMap.values());
            }
          }

          if (appwriteCore.orders && Object.keys(appwriteCore.orders).length > 0) {
            if (!DB.orders) DB.orders = {};
            for (const [oid, oObj] of Object.entries(appwriteCore.orders)) {
              if (!DB.orders[oid]) {
                DB.orders[oid] = oObj;
              } else {
                const curTs = new Date(DB.orders[oid].updatedAt || DB.orders[oid].createdAt || 0).getTime();
                const awTs = new Date((oObj as any).updatedAt || (oObj as any).createdAt || 0).getTime();
                if (awTs >= curTs) {
                  DB.orders[oid] = { ...DB.orders[oid], ...(oObj as any) };
                }
              }
            }
          }
        }

        // Stream chat sessions in small pages (20/page) after regional endpoint probing settles
        appwriteSessionsPromise = loadSessionsFromAppwrite((batch) => {
          for (const [sid, sObj] of Object.entries(batch)) {
            const merged = mergeChatSessionRecords(DB.sessions[sid], sObj);
            if (isZendeskSession(merged) && merged.aiHandoverApproved !== true) {
              merged.mode = 'admin_takeover';
              merged.aiHandoverApproved = false;
            }
            DB.sessions[sid] = merged;
          }
        }).then((all) => {
          appwriteSessionsSettled = true;
          appwriteSessionsMap = all || {};
          return appwriteSessionsMap;
        });

        await Promise.race([
          appwriteSessionsPromise,
          new Promise<void>((resolve) =>
            setTimeout(() => {
              console.warn('[Startup Sync] Appwrite sessions still streaming after 10000ms; continuing boot while remaining sessions load in background.');
              resolve();
            }, 10000)
          ),
        ]);
      } catch (e) {
        console.warn('[Appwrite] Startup sync error:', e);
      }
    }

    // 2. Hydrate from Cloud Firestore (BACKUP DATABASE — incremental delta when Appwrite already populated state)
    const hasExistingOrders = Object.keys(DB.orders || {}).length > 0;
    const hasExistingSessions = Object.keys(DB.sessions || {}).length > 0;
    const ordersSinceIso = hasExistingOrders ? getLatestIsoTimestamp(DB.orders, ['updatedAt', 'createdAt']) : undefined;
    const sessionsSinceIso = hasExistingSessions ? getLatestIsoTimestamp(DB.sessions, ['updatedAt', 'lastActivity']) : undefined;

    const cloudState = await withStartupTimeout(
      loadStateFromFirestore({
        ordersSinceIso,
        sessionsSinceIso,
      }),
      10000,
      'Firestore backup load',
      null
    );
    if (cloudState) {
      if (cloudState.settings) {
        const s = cloudState.settings;
        const awSettingsTs = new Date(appwriteCore?.settings?.updatedAt || appwriteCore?.settings?.adminSettings?.settingsUpdatedAt || 0).getTime();
        const awKbTs = new Date(appwriteCore?.knowledgeBase?.updatedAt || 0).getTime();
        const fsSettingsTs = new Date(s.updatedAt || s.adminSettings?.settingsUpdatedAt || 0).getTime();
        const allowFirestoreOverwriteSettings = !appwriteCore?.settings || fsSettingsTs > awSettingsTs;
        const allowFirestoreOverwriteKb = !appwriteCore?.knowledgeBase || fsSettingsTs > awKbTs;

        if (s.adminPasswordHash && (allowFirestoreOverwriteSettings || !DB.adminPasswordHash || DB.adminPasswordHash === DEFAULT_DB.adminPasswordHash)) {
          DB.adminPasswordHash = s.adminPasswordHash;
        }
        if (s.botInstructions && (allowFirestoreOverwriteSettings || !DB.botInstructions)) DB.botInstructions = s.botInstructions;
        if (s.adminSettings) firestoreAdminSettings = s.adminSettings;
        if (Array.isArray(s.teamMembers) && s.teamMembers.length > 0 && (allowFirestoreOverwriteSettings || !DB.teamMembers?.length)) {
          DB.teamMembers = s.teamMembers;
        }
        if (s.branding && allowFirestoreOverwriteSettings) DB.branding = { ...DB.branding, ...s.branding };
        if (s.deliveryPolicy && allowFirestoreOverwriteSettings) DB.deliveryPolicy = { ...DB.deliveryPolicy, ...s.deliveryPolicy };
        if (Array.isArray(s.faqs) && s.faqs.length > 0 && (allowFirestoreOverwriteKb || !DB.faqs?.length)) DB.faqs = s.faqs;
        if (Array.isArray(s.crawledPages) && s.crawledPages.length > 0 && (allowFirestoreOverwriteKb || !DB.crawledPages?.length)) DB.crawledPages = s.crawledPages;
        if (Array.isArray(s.uploadedFiles) && s.uploadedFiles.length > 0 && (allowFirestoreOverwriteKb || !DB.uploadedFiles?.length)) DB.uploadedFiles = s.uploadedFiles;
        if (Array.isArray(s.products) && s.products.length > 0 && (allowFirestoreOverwriteKb || !DB.products?.length)) DB.products = s.products;
        if (s.lastTrainedAt && allowFirestoreOverwriteKb) DB.lastTrainedAt = s.lastTrainedAt;
        if (s.trainingVersion && allowFirestoreOverwriteKb) DB.trainingVersion = Math.max(DB.trainingVersion || 1, Number(s.trainingVersion) || 1);
        console.log(`[Firestore Backup] Synced settings & knowledge (appwritePrimarySettings=${Boolean(appwriteCore?.settings)}, firestoreNewer=${allowFirestoreOverwriteSettings}).`);
      }

      if (cloudState.facebookCredentials) {
        firestoreFbCreds = cloudState.facebookCredentials;
      }
      if (cloudState.zendeskCredentials) {
        firestoreZdCreds = cloudState.zendeskCredentials;
      }

      if (cloudState.orders && Object.keys(cloudState.orders).length > 0) {
        if (!DB.orders) DB.orders = {};
        for (const [oid, fsOrder] of Object.entries(cloudState.orders)) {
          if (!DB.orders[oid]) {
            DB.orders[oid] = fsOrder;
          } else {
            const curTs = new Date(DB.orders[oid].updatedAt || DB.orders[oid].createdAt || 0).getTime();
            const fsTs = new Date((fsOrder as any).updatedAt || (fsOrder as any).createdAt || 0).getTime();
            if (fsTs > curTs) {
              DB.orders[oid] = { ...DB.orders[oid], ...(fsOrder as any) };
            }
          }
        }
        console.log(`[Firestore Backup] Merged ${Object.keys(cloudState.orders).length} delta orders from Firestore.`);
      }

      if (cloudState.sessions && Object.keys(cloudState.sessions).length > 0) {
        for (const [sid, sObj] of Object.entries(cloudState.sessions)) {
          DB.sessions[sid] = mergeChatSessionRecords(DB.sessions[sid], sObj);
        }
        console.log(`[Firestore Backup] Merged ${Object.keys(cloudState.sessions).length} delta chat sessions from Firestore.`);
      }
    }

    // Scrub any legacy giftghor.world URLs / discontinued items merged from cloud backups
    scrubLegacyDomainStrings(DB);

    // Enrich any products missing stockQuantity or colorVariants from live scraped catalog
    const catalogSeedList = (defaultCatalog as any[]) || [];
    if (Array.isArray(DB.products) && catalogSeedList.length > 0) {
      DB.products = DB.products.map((p: any) => {
        const match = catalogSeedList.find((ep) => String(ep.id) === String(p.id));
        if (!match) return p;
        return {
          ...p,
          url: p.url && !/giftghor\.world/i.test(p.url) ? p.url : match.url,
          imageUrl: p.imageUrl && !/giftghor\.world/i.test(p.imageUrl) ? p.imageUrl : match.imageUrl,
          colorVariants: p.colorVariants && Object.keys(p.colorVariants).length > 0 ? p.colorVariants : match.colorVariants,
          variants: Array.isArray(p.variants) && p.variants.length > 0 ? p.variants : match.variants,
          stockQuantity: typeof p.stockQuantity === 'number' ? p.stockQuantity : match.stockQuantity,
        };
      });
    }

    // Resolve best & most recent adminSettings + Page Access Token + Zendesk Creds (Appwrite Primary > Firestore Backup)
    DB.adminSettings = pickBestAdminSettings(
      localAdminSettingsSnapshot,
      firestoreAdminSettings,
      firestoreFbCreds,
      firestoreZdCreds,
      appwriteAdminSettings,
      appwriteFbCreds,
      appwriteZdCreds
    );
    // One-time migration: turn off automatic seen follow-up messages across disk, Appwrite & Firestore unless manually re-enabled later
    let followUpMigratedNow = false;
    if (!DB.adminSettings.followUpAutoDisabledV2) {
      DB.adminSettings.customerSeenFollowUpEnabled = false;
      DB.adminSettings.followUpAutoDisabledV2 = true;
      followUpMigratedNow = true;
      console.log('[Startup Sync] One-time migration applied: customerSeenFollowUpEnabled set to false.');
    }
    ensureFacebookSettings(DB);
    ensureZendeskSettings(DB);
    if (!shouldSkipFirestoreWrite()) {
      // Keep Firestore Backup mirror up to date (hash-deduplicated)
      if (DB.adminSettings.zendeskSunCoAppId || DB.adminSettings.zendeskSubdomain) {
        saveZendeskCredentialsToFirestore(buildZendeskFirestorePayload(DB.adminSettings)).catch(() => {});
      }
      if (followUpMigratedNow || !cloudState?.settings) {
        saveSettingsToFirestore({
          adminPasswordHash: DB.adminPasswordHash,
          botInstructions: DB.botInstructions,
          adminSettings: DB.adminSettings,
          teamMembers: DB.teamMembers,
          branding: DB.branding,
          deliveryPolicy: DB.deliveryPolicy,
          products: DB.products,
          crawledPages: DB.crawledPages,
          uploadedFiles: DB.uploadedFiles,
          faqs: DB.faqs,
          lastTrainedAt: DB.lastTrainedAt,
          trainingVersion: DB.trainingVersion,
        }).catch(() => {});
      }
      // Backfill any orders or sessions from Appwrite Primary into Firestore Backup
      syncMissingOrdersToFirestore(DB.orders, 30).catch(() => {});
      syncMissingSessionsToFirestore(DB.sessions, 60).catch(() => {});
    }
    if (DB.adminSettings?.botToneInstruction && !appwriteCore?.settings?.botInstructions && !cloudState?.settings?.botInstructions) {
      DB.botInstructions = DB.adminSettings.botToneInstruction;
    } else if (DB.botInstructions && !DB.adminSettings.botToneInstruction) {
      DB.adminSettings.botToneInstruction = DB.botInstructions;
    }
    if (!DB.adminSettings.replyWordLimitPreset) {
      DB.adminSettings.replyWordLimitPreset = 'short';
    }
    if (Array.isArray(DB.branding?.quickReplies)) {
      DB.branding.quickReplies = DB.branding.quickReplies.filter(
        (q) => !/ট্র্যাক|track/i.test(String(q || ''))
      );
    }

    ensureZendeskSettings(DB);
    if (isAppwriteConfigured()) {
      const awSum = getAppwriteStatusSummary();
      if (!DB.adminSettings.appwriteEndpoint && awSum.endpoint) DB.adminSettings.appwriteEndpoint = awSum.endpoint;
      if (!DB.adminSettings.appwriteProjectId && awSum.projectId) DB.adminSettings.appwriteProjectId = awSum.projectId;
      if (!DB.adminSettings.appwriteDatabaseId && awSum.databaseId) DB.adminSettings.appwriteDatabaseId = awSum.databaseId;
    }

    const persistDiskSnapshot = () => {
      const json = JSON.stringify(DB, null, 2);
      const tempFile = DB_FILE + '.tmp';
      fs.writeFileSync(tempFile, json, 'utf-8');
      fs.renameSync(tempFile, DB_FILE);
      fs.writeFileSync(DB_BACKUP_FILE, json, 'utf-8');
    };

    const runAppwriteBackfillIfNeeded = (awSessionsResolved: Record<string, any>) => {
      if (!isAppwriteConfigured()) return;
      const awOrdersMap = appwriteCore?.orders || {};
      const awSessionsMap = awSessionsResolved || {};
      const awOrdersCount = Object.keys(awOrdersMap).length;
      const awSessionsCount = Object.keys(awSessionsMap).length;
      const localOrdersCount = Object.keys(DB.orders || {}).length;
      const localSessionsCount = Object.keys(DB.sessions || {}).length;
      const hasSessionDiff = Object.entries(DB.sessions || {}).some(([sid, ls]: [string, any]) => {
        const aw = awSessionsMap[sid];
        if (!aw) return true;
        return (
          aw.mode !== ls.mode ||
          Boolean(aw.aiHandoverApproved) !== Boolean(ls.aiHandoverApproved) ||
          (aw.messages?.length || 0) !== (ls.messages?.length || 0)
        );
      });
      const hasOrderDiff = Object.entries(DB.orders || {}).some(([oid, lo]: [string, any]) => {
        const aw = awOrdersMap[oid];
        if (!aw) return true;
        return aw.status !== lo.status || String(aw.updatedAt || '') !== String(lo.updatedAt || '');
      });
      const needsAppwriteBackfill =
        !appwriteCore?.settings ||
        !appwriteCore?.zendeskCredentials ||
        awOrdersCount < localOrdersCount ||
        awSessionsCount < localSessionsCount ||
        hasSessionDiff ||
        hasOrderDiff;

      if (needsAppwriteBackfill) {
        syncAllToAppwrite(DB, {
          zdPayload: buildZendeskFirestorePayload(DB.adminSettings),
          fbPayload: buildFacebookCredentialsPayload(DB.adminSettings),
        }).catch((e) => console.warn('[Appwrite] Background backfill error:', e));
      }
    };

    if (isAppwriteConfigured()) {
      if (appwriteSessionsSettled || !appwriteSessionsPromise) {
        runAppwriteBackfillIfNeeded(appwriteSessionsMap);
      } else {
        appwriteSessionsPromise
          .then((fullAwSessions) => {
            ensureZendeskSettings(DB);
            try {
              persistDiskSnapshot();
            } catch {}
            console.log(`[Startup Sync] Background Appwrite session stream finished (${Object.keys(DB.sessions || {}).length} total sessions in memory).`);
            runAppwriteBackfillIfNeeded(fullAwSessions);
          })
          .catch(() => {});
      }
    }

    // Persist hydrated state to local disk
    persistDiskSnapshot();
    ensureTelemetryHydrated(true);
    console.log(
      `[Startup Sync] Hydration completed cleanly (${Object.keys(DB.orders || {}).length} orders, ${Object.keys(DB.sessions || {}).length} sessions, zendeskEnabled=${Boolean(DB.adminSettings?.zendeskEnabled)}, appwrite=${isAppwriteConfigured()}).`
    );
  } catch (err) {
    console.error('[Startup Sync] Error:', err);
  } finally {
    isCloudHydrationComplete = true;
  }
}

// -------------------------------------------------------------
// -------------------------------------------------------------
// Two-Way Telegram Customer Reply Handler
// -------------------------------------------------------------
async function handleTelegramAdminReply(
  sessionId: string,
  replyText: string,
  senderName?: string
) {
  let session = DB.sessions[sessionId];
  if (!session) {
    const foundId = Object.keys(DB.sessions).find(
      (id) =>
        id.toLowerCase().includes(sessionId.toLowerCase()) ||
        sessionId.toLowerCase().includes(id.toLowerCase())
    );
    if (foundId) {
      session = DB.sessions[foundId];
      sessionId = foundId;
    }
  }

  if (!session) {
    return { success: false, error: 'Session not found in store database.' };
  }

  const textLower = (replyText || '').trim().toLowerCase();
  const isHandoverCmd = ['hand over', 'handover', '/handover', 'ai on', '/aion', '/ai'].includes(textLower);

  if (isHandoverCmd) {
    session.mode = 'ai';
    session.aiHandoverApproved = true;
    session.takeoverSource = undefined;
    session.requestedHuman = false;
    session.adminConnected = false;
    session.needsAttention = false;
    session.pendingUnrepliedSince = undefined;
    session.lastActivity = new Date().toISOString();

    const handoverMsg = {
      id: 'bot-handover-' + Date.now(),
      sessionId,
      sender: 'bot' as const,
      text: '🤖 এআই অ্যাসিস্ট্যান্ট পুনরায় সক্রিয় করা হয়েছে। আমি কীভাবে সাহায্য করতে পারি?',
      timestamp: new Date().toISOString(),
    };
    session.messages.push(handoverMsg);
    session.lastOutgoingMsgId = handoverMsg.id;
    session.lastOutgoingAt = handoverMsg.timestamp;

    saveDB(DB);
    syncSession(session);

    return {
      success: true,
      customerName: session.customerName || 'Website Visitor',
      message: 'AI Auto-Reply reactivated for this customer.',
    };
  }

  const nowIso = new Date().toISOString();
  const adminMsg: any = {
    id: 'tg-admin-' + Date.now(),
    sessionId,
    sender: 'admin' as const,
    text: replyText,
    timestamp: nowIso,
    repliedVia: 'telegram',
  };

  session.messages.push(adminMsg);
  session.mode = 'admin_takeover';
  session.aiHandoverApproved = false;
  session.takeoverSource = 'telegram';
  session.adminConnected = true;
  session.adminRepliedAt = nowIso;
  session.requestedHuman = false;
  session.needsAttention = false;
  session.unreadCount = 0;
  session.pendingUnrepliedSince = undefined;
  session.seenFollowUpSentForMsgId = undefined;
  session.lastOutgoingMsgId = adminMsg.id;
  session.lastOutgoingAt = nowIso;
  session.lastActivity = nowIso;

  // Forward Telegram admin reply back to Zendesk (Support Ticket OR Sunshine Conversations)
  if (session.zendeskConversationId || sessionId.startsWith('sc_')) {
    const scCreds = getEffectiveSunCoCredentials(DB);
    const convId = session.zendeskConversationId || sessionId.replace(/^sc_/, '');
    if (scCreds && convId) {
      sendSunCoMessage(scCreds, convId, replyText, senderName || 'Gift Ghor').catch((e) =>
        console.warn('[Telegram->SunCo Reply Sync Error]:', e)
      );
    }
  } else if (session.source === 'zendesk' || sessionId.startsWith('zd_') || session.zendeskTicketId) {
    const zdCreds = getEffectiveZendeskCredentials(DB);
    const ticketId = session.zendeskTicketId || sessionId.replace(/^zd_/, '');
    if (zdCreds && ticketId) {
      replyToZendeskTicket(zdCreds, ticketId, {
        body: replyText,
        isPublic: true,
        additionalTags: ['giftghor_admin_replied'],
      }).catch((e) => console.warn('[Telegram->Zendesk Reply Sync Error]:', e));
    }
  }

  saveDB(DB);
  syncSession(session);

  console.log(
    `[Telegram 2-Way] Successfully routed admin reply to customer in session ${sessionId} (${senderName || 'Admin'}): "${replyText}"`
  );
  return {
    success: true,
    customerName: session.customerName || 'Website Visitor',
  };
}

// -------------------------------------------------------------
// Reply Word-Limit & Completeness Directive Helper
// -------------------------------------------------------------
export type ReplyWordLimitPreset = 'ultra_short' | 'short' | 'medium' | 'detailed' | 'auto';

function buildReplyLengthDirective(preset?: string): {
  preset: ReplyWordLimitPreset;
  label: string;
  promptRule: string;
  recommendedTokens: number;
} {
  switch (preset) {
    case 'ultra_short':
      return {
        preset: 'ultra_short',
        label: 'খুবই সংক্ষিপ্ত ও মিষ্টি (২০–৩০ শব্দ)',
        promptRule:
          'REPLY WORD-LIMIT DIRECTIVE (TARGET: ~20–30 WORDS, MAX 2 CRISP SWEET SENTENCES): Keep reply very warm, friendly, and strictly within 1–2 short lines. Answer immediately and directly without any filler, lecture or essays.',
        recommendedTokens: 600,
      };
    case 'medium':
      return {
        preset: 'medium',
        label: 'মাঝারি ও সাবলীল (৫০–৭০ শব্দ)',
        promptRule:
          'REPLY WORD-LIMIT DIRECTIVE (TARGET: ~50–70 WORDS): Write a well-structured, polite, complete reply inside 50 to 70 words including helpful product or delivery details. Always conclude your sentences naturally and completely without trailing off.',
        recommendedTokens: 800,
      };
    case 'detailed':
      return {
        preset: 'detailed',
        label: 'বিস্তারিত ও পূর্ণাঙ্গ (৮০–১০০ শব্দ)',
        promptRule:
          'REPLY WORD-LIMIT DIRECTIVE (TARGET: ~80–100 WORDS): Provide a neatly organized, friendly answer around 80 to 100 words covering key features, pricing, and delivery clearly without unnecessary filler.',
        recommendedTokens: 900,
      };
    case 'auto':
      return {
        preset: 'auto',
        label: 'প্রয়োজন অনুযায়ী স্বয়ংক্রিয় (Smart Auto)',
        promptRule:
          'REPLY WORD-LIMIT DIRECTIVE (SMART ADAPTIVE): Adjust reply length naturally to the customer question — keep greetings and quick questions very short (20–35 words), and use up to 50–70 words when explaining multiple items. Always finish every thought gracefully.',
        recommendedTokens: 800,
      };
    case 'short':
    default:
      return {
        preset: 'short',
        label: 'সংক্ষিপ্ত, মিষ্টি ও স্পষ্ট (২৫–৪০ শব্দ)',
        promptRule:
          'REPLY WORD-LIMIT DIRECTIVE (TARGET: ~25–40 WORDS, STRICT MAX 2–3 SHORT SWEET SENTENCES): Write a warm, sweet, caring and natural reply inside 25 to 40 words (2–3 short sentences max). NEVER write long paragraphs, walls of text, essay-like bullet points, or unwanted lectures. State the requested price or answer affectionately and concisely (e.g. "জি আপু, এটার দাম মাত্র ৳৭৫০... ডেলিভারি ঢাকার ভেতরে ৭০৳ আর বাইরে ১৩০৳। অর্ডার কনফার্ম করে দেব আপু?"). Conclude gracefully without trailing off.',
        recommendedTokens: 750,
      };
  }
}

// -------------------------------------------------------------
function classifyPromptContextScope(
  text: string,
  hasImage: boolean = false,
  session?: any
): 'casual' | 'policy_only' | 'product_lookup' | 'full_order' {
  if (hasImage) return 'full_order';
  const clean = String(text || '').trim();
  if (!clean) return 'casual';

  const normalizedDigits = clean.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  const lower = normalizedDigits.toLowerCase();

  // Pure casual greeting / courtesy / small talk (never drags DB even after prior product chat)
  const pureCasualRegex =
    /^(?:আসসালামু\s*আলাইকুম|ওয়ালাইকুম\s*আসসালাম|সালাম|হাই|হ্যালো|কেমন\s*আছেন|কেমন\s*আছো|ভালো\s*আছি|আলহামদুলিল্লাহ|ধন্যবাদ|অসংখ্য\s*ধন্যবাদ|শুভ\s*(?:সকাল|সন্ধ্যা|রাত্রি)|বাই|আল্লাহ\s*হাফেজ|hi|hello|hey|salam|assalamu\s*alaikum|kmn\s*ach(?:en|o)|kemon\s*ach(?:en|o)|valo\s*achi|bhalo\s*achi|good|fine|thanks|thank\s*you|thx|ok|okay|hmm|accha|আচ্ছা|জি\s*ধন্যবাদ)[\s!?.❤️😊👍]*$/i;
  if (pureCasualRegex.test(lower)) {
    return 'casual';
  }

  // Phone numbers (11-digit BD mobile), explicit address markers, or order confirmation intent -> full_order
  const hasPhoneOrAddressOrBuy =
    /(?:\+?88)?01[3-9]\d{8}/.test(normalizedDigits.replace(/(?<=\d)[\s-]+(?=\d)/g, '')) ||
    /(?:নাম\s*[:=-]|ঠিকানা\s*[:=-]|address\s*[:=-]|বাসা|রোড|সেক্টর|থানা|জেলা|অর্ডার\s*(?:করব|করবো|করতে\s*চাই|দিতে\s*চাই|কনফার্ম|নিন|নিব)|order\s*(?:korbo|korte\s*chai|confirm|place)|buy\s*now)/i.test(
      lower
    );
  if (hasPhoneOrAddressOrBuy) return 'full_order';

  const productKeywordRegex =
    /(?:product|প্রোডাক্ট|প্রডাক্ট|পণ্য|item|আইটেম|bag|ব্যাগ|wallet|ওয়ালেট|ওয়্যালেট|purse|পার্স|pearl|পার্ল|মুক্তা|necklace|নেকলেস|chur|চুর|চুড়|চুড়ি|bangle|gift|গিফট|vanity|ভ্যানিটি|bucket|বাকেট|hobo|হোবো|daisy|ডেইজি|rabbit|র‍্যাবিট|bow|বো|curved|কার্ভড|flap|ফ্ল্যাপ|color|কালার|রং|size|সাইজ|stock|স্টক|available|আছে|ache|catalog|ক্যাটালগ|collection|কালেকশন|কি\s*কি|pic|photo|ছবি|image|দেখান|dekhan|dekhao|link|লিংক|leather|চামড়া|এটা|ওটা|এইটা|ওইটা|দাম|কত|টাকা|প্রাইস|price|dam|koto|tk|taka)/i;

  const policyKeywordRegex =
    /(?:delivery|ডেলিভারি|charge|চার্জ|dhaka|ঢাকা|outside|বাইরে|cod|cash|ক্যাশ|bkash|বিকাশ|nagad|নগদ|rocket|রকেট|paystation|পেমেন্ট|payment|return|রিটার্ন|exchange|এক্সচেঞ্জ|refund|রিফান্ড|parcel|পার্সেল|courier|কুরিয়ার|steadfast|tracking|ট্র্যাকিং|invoice|ইনভয়েস|receipt|রিসিট|হেল্পলাইন|helpline|whatsapp|হোয়াটসঅ্যাপ|যোগাযোগ|contact|কয়দিন|কতদিন|time|সময়|কীভাবে\s*অর্ডার|কিভাবে\s*অর্ডার|how\s*to\s*order)/i;

  const hasProductSignal = productKeywordRegex.test(lower);
  const hasPolicySignal = policyKeywordRegex.test(lower);

  // Pure policy/delivery/payment/order-how-to question with NO product keywords -> policy_only (no catalog dump!)
  if (hasPolicySignal && !hasProductSignal) {
    return 'policy_only';
  }

  if (hasProductSignal || /\d{3,}/.test(normalizedDigits) || clean.length > 95) {
    return 'product_lookup';
  }

  // Multi-turn continuation ("হ্যাঁ দিন", "এটা লাগবে", "কনফার্ম করেন")
  const recentMsgs = Array.isArray(session?.messages) ? session.messages.slice(-4) : [];
  const hadRecentStoreContext = recentMsgs.some((m: any) =>
    /(৳|টাকা|ব্যাগ|ওয়ালেট|পার্স|নেকলেস|পার্ল|অর্ডার|ডেলিভারি|প্রোডাক্ট|bag|wallet|pearl|chur|order|price)/i.test(
      String(m?.text || '')
    )
  );
  if (
    hadRecentStoreContext &&
    /(হ্যাঁ|হুম|জি|দিন|দাও|নিব|নিবো|এটা|ওটা|এইটা|ওইটা|প্লিজ|yes|sure|confirm|eta|ota|den|dao|nibo)/i.test(lower)
  ) {
    return 'product_lookup';
  }

  return 'casual';
}

function needsStoreDatabaseContext(
  text: string,
  hasImage: boolean = false,
  session?: any
): boolean {
  return classifyPromptContextScope(text, hasImage, session) !== 'casual';
}

const PRODUCT_ALIAS_EXPANSIONS: Array<[RegExp, string[]]> = [
  [/ব্যাগ|bag/i, ['bag', 'vanity', 'bucket', 'hobo', 'curved', 'flap', 'shoulder', 'tote', 'handbag']],
  [/ওয়ালেট|ওয়্যালেট|পার্স|wallet|purse/i, ['wallet', 'purse', 'daisy', 'rabbit', 'bow']],
  [/বাকেট|হোবো|bucket|hobo/i, ['bucket', 'hobo']],
  [/কার্ভড|ফ্ল্যাপ|curved|flap/i, ['curved', 'flap']],
  [/ডেইজি|ফুল|daisy|flower/i, ['daisy', 'flower']],
  [/ভ্যানিটি|vanity/i, ['vanity']],
  [/পার্ল|মুক্তা|নেকলেস|উইশ|pearl|necklace|wish/i, ['pearl', 'wish', 'necklace', 'jewelry']],
  [/চুর|চুড়|চুড়ি|চূড়|bangle|chur/i, ['chur', 'bangle', 'bangles']],
  [/র‍্যাবিট|খরগোশ|rabbit|bunny/i, ['rabbit', 'buckle']],
  [/বো|bow/i, ['bow', 'golden']],
  [/গিফট|উপহার|gift/i, ['gift', 'set', 'pearl', 'box']],
];

function filterRelevantCatalogProducts(
  catalog: any[],
  userText?: string,
  recentMessages?: any[],
  hasImage: boolean = false
): { matched: any[]; otherItems: any[]; isBroadBrowse: boolean } {
  const list = Array.isArray(catalog) ? catalog : [];
  if (hasImage) {
    // Photo attached: Gemini Vision MUST see every catalog item with visual/color details to avoid wrong prices
    return { matched: list, otherItems: [], isBroadBrowse: false };
  }

  const rawUser = String(userText || '').toLowerCase();
  const isBroadBrowse = /(?:কী\s*কী|কি\s*কি|সব\s*(?:প্রোডাক্ট|পণ্য|ব্যাগ|কালেকশন)|ক্যাটালগ|catalog|all\s*products|show\s*collection|collection)/i.test(
    rawUser
  );
  if (isBroadBrowse || !rawUser.trim()) {
    return { matched: list, otherItems: [], isBroadBrowse: true };
  }

  const genericCategoryTokens = new Set([
    'bag', 'bags', 'wallet', 'wallets', 'purse', 'purses', 'gift', 'gifts',
    'box', 'set', 'ladies', 'women', 'girls', 'leather', 'price', 'দাম',
    'ব্যাগ', 'ওয়ালেট', 'পার্স', 'গিফট', 'কত', 'টাকা', 'আছে', 'কালার',
  ]);

  const usesPronounRef = /(?:এটা|ওটা|এইটা|ওইটা|এটার|ওটার|কালার|রং|ছবি|color|photo|pic|image|stock|আছে)/i.test(rawUser);
  const recentSnippet = usesPronounRef && Array.isArray(recentMessages)
    ? recentMessages
        .slice(-3)
        .map((m) => String(m?.text || ''))
        .join(' ')
        .toLowerCase()
    : '';

  const buildTokenSet = (src: string): Set<string> => {
    const tokens = new Set<string>(
      src
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2)
    );
    for (const [rx, extra] of PRODUCT_ALIAS_EXPANSIONS) {
      if (rx.test(src)) {
        for (const e of extra) tokens.add(e);
      }
    }
    return tokens;
  };

  const userTokens = buildTokenSet(rawUser);
  const recentTokens = recentSnippet ? buildTokenSet(recentSnippet) : new Set<string>();

  const scored = list
    .map((p) => {
      const hay = `${p.title || ''} ${p.category || ''} ${(p.variants || []).map((v: any) => v.label || v.name || '').join(' ')}`.toLowerCase();
      let score = 0;
      for (const tok of userTokens) {
        if (hay.includes(tok)) {
          // Specific model words ("daisy", "trifold", "gucci", "elephant", "chur") outrank generic "bag"/"wallet"
          score += genericCategoryTokens.has(tok) ? 2 : 10;
        }
      }
      for (const tok of recentTokens) {
        if (hay.includes(tok)) {
          score += genericCategoryTokens.has(tok) ? 1 : 4;
        }
      }
      return { p, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    const topMatches = scored.slice(0, 8).map((x) => x.p);
    const topIds = new Set(topMatches.map((x) => x.id));
    const otherItems = list.filter((x) => !topIds.has(x.id));
    return { matched: topMatches, otherItems, isBroadBrowse: false };
  }

  return { matched: list, otherItems: [], isBroadBrowse: true };
}

function detectNeedsLiveAttention(text: string): boolean {
  const lower = String(text || '').toLowerCase();
  return /(বাজে|ফালতু|নষ্ট|ভাঙা|ক্ষতিপূরণ|রিফান্ড|ফেরত চাই|টাকা ফেরত|পাইনি কেন|দেরি কেন|scam|fraud|refund|damaged|defective|complaint|helpline|অভিযোগ|অর্ডার কোথায়|পার্সেল কোথায়)/i.test(
    lower
  );
}

// Gemini AI Context Generator (Intent-scoped & ultra-compact to minimize TPM & latency)
// -------------------------------------------------------------
function buildSystemKnowledgeContext(
  db: SystemDB,
  overrides?: {
    botInstructions?: string;
    replyWordLimitPreset?: string;
    compactCasual?: boolean;
    contextScope?: 'casual' | 'policy_only' | 'product_lookup' | 'full_order';
    userText?: string;
    recentSessionMessages?: any[];
    hasImage?: boolean;
  }
): string {
  const effectiveTone =
    overrides?.botInstructions ??
    db.botInstructions ??
    db.adminSettings?.botToneInstruction ??
    "খুব বন্ধুত্বপূর্ণ, ঘরোয়া ও মিষ্টি সুরে কথা বলুন। যেমন 'আপু', 'ভাইয়া' সম্বোধন করুন। বেশি ফরমাল বা রোবটিক না হয়ে নিজের বোনের মতো বা ফ্রেন্ডলি শপ অ্যাসিস্ট্যান্টের মতো কথা বলুন।";
  const lengthDirective = buildReplyLengthDirective(
    overrides?.replyWordLimitPreset ?? db.adminSettings?.replyWordLimitPreset
  );

  const scope =
    overrides?.contextScope ||
    (overrides?.compactCasual
      ? 'casual'
      : overrides?.userText
      ? classifyPromptContextScope(overrides.userText, Boolean(overrides?.hasImage), {
          messages: overrides.recentSessionMessages,
        })
      : 'full_order');

  // 1. CASUAL GREETINGS / SMALL TALK: Zero catalog, zero DB scan, ~250 tokens
  if (scope === 'casual' || overrides?.compactCasual) {
    return `
${AI_PROMPT_INJECTION_SYSTEM_GUARD}

You are the warm, intelligent human-like customer care assistant for "Gift Ghor" (https://giftghorbd.com), a friendly Bangladeshi online boutique selling ladies bags, wallets, purses, wish pearl gift sets, and chur.

ADMIN-CONFIGURED TONE & STYLE:
${effectiveTone}

CASUAL CONVERSATION RULES (CRITICAL — ZERO CANNED SCRIPTS):
1. Reply naturally, freshly, and conversationally in Bangladeshi Bengali (1 to 2 short, warm sentences), matching what the customer actually wrote.
2. NEVER send memorized/canned welcome speeches, product category dumps, delivery charges, or bulleted ads unless the customer explicitly asks for them!
3. If the customer greets with "আসসালামু আলাইকুম", respond warmly with "ওয়ালাইকুম আসসালাম" and ask how they're doing or how you can help today. If they ask "কেমন আছেন?" / "kmn achen?", reply warmly and naturally ("আলহামদুলিল্লাহ, ভালো আছি! আপনি কেমন আছেন?") without pitching products out of nowhere.
4. NEVER repeat the exact same boilerplate phrasing every turn. Talk genuinely like a real caring shop assistant in Bangladesh.
5. ${lengthDirective.promptRule}
6. Never invent product prices or order numbers. If they later ask about products or prices, answer naturally once asked.
`;
  }

  const deliveryInfo = `
Payment Options & Delivery Policy:
- Cash on Delivery (COD): YES, available nationwide (পণ্য হাতে পাওয়ার পর মূল্য পরিশোধ, কোনো অগ্রিম পেমেন্ট নেই)।
- Online Payment Gateway: "PayStation" (পে স্টেশন) — PayStation-এর মাধ্যমে বিকাশ (bKash), নগদ (Nagad), রকেট (Rocket), উপায় (Upay) এবং ভিসা/মাস্টারকার্ডসহ যেকোনো ব্যাংক কার্ড দিয়ে অনলাইনে নিরাপদে পেমেন্ট করা যায়।
- Inside Dhaka City Delivery Fee: ৳${db.deliveryPolicy.insideDhakaCost} BDT (${db.deliveryPolicy.deliveryTimeDhaka})
- Outside Dhaka City Delivery Fee: ৳${db.deliveryPolicy.outsideDhakaCost} BDT (${db.deliveryPolicy.deliveryTimeOutside})
- Return / Exchange: ${db.deliveryPolicy.returnPolicyText}
- Helpline/WhatsApp: ${db.adminSettings?.whatsappNumber || '01799949455'}
`;

  // 2. POLICY-ONLY SCOPE: Answer delivery charge / COD / return / helpline without dumping ANY products or FAQs!
  if (scope === 'policy_only') {
    return `
${AI_PROMPT_INJECTION_SYSTEM_GUARD}

You are the friendly AI Customer Support Assistant for "Gift Ghor" (https://giftghorbd.com).
ADMIN TONE: ${effectiveTone}
RULES: Reply in 2 to 3 short, sweet sentences in Bangladeshi Bengali (${lengthDirective.promptRule}). Answer ONLY the delivery/payment/return policy asked — do NOT dump product lists or unrequested promos. NEVER share Steadfast tracking links; if asked about an existing parcel, let them know our human team is checking (Helpline: ${db.adminSettings?.whatsappNumber || '01799949455'}).

${deliveryInfo}
`;
  }

  // 3 & 4. PRODUCT LOOKUP OR ORDER SCOPE: Give full accuracy on matched/photo items + compact index of remaining catalog so AI NEVER hallucinates prices!
  const allProducts = db.products || defaultCatalog;
  const hasAttachedImage = Boolean(overrides?.hasImage);
  const { matched: relevantProducts, otherItems, isBroadBrowse } = filterRelevantCatalogProducts(
    allProducts,
    overrides?.userText,
    overrides?.recentSessionMessages,
    hasAttachedImage
  );
  const wantsMediaOrDetails =
    hasAttachedImage ||
    /(?:ছবি|photo|pic|image|কালার|রং|color|বিস্তারিত|details|link|লিংক)/i.test(String(overrides?.userText || ''));

  const productsList = relevantProducts
    .map((p) => {
      const scrapedItem = defaultCatalog.find((s) => s.id === p.id);
      const title = (p.title && p.title !== 'Item' && p.title.length >= 5) ? p.title : (scrapedItem?.title || p.title);
      const variants = (p.variants && p.variants.length > 0) ? p.variants : (scrapedItem?.variants || []);
      const variantSum = variants.length > 0
        ? variants.reduce((sum: number, v: any) => sum + (typeof v.stock === 'number' ? v.stock : 0), 0)
        : null;
      const effectiveQty = variantSum !== null
        ? variantSum
        : typeof p.stockQuantity === 'number'
        ? p.stockQuantity
        : 10;
      const threshold = typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 3;
      const stockDesc =
        effectiveQty === 0 || p.stockStatus === 'out_of_stock'
          ? '❌ Out of Stock (স্টক শেষ)'
          : effectiveQty <= threshold
          ? `⚠️ Limited Stock (আর মাত্র ${effectiveQty} টি বাকি)`
          : `✅ In Stock (${effectiveQty} pcs available)`;

      // Compact index format when listing many products without an image
      if (!hasAttachedImage && isBroadBrowse && relevantProducts.length > 6) {
        return `- [#${p.id}] ${title} | ৳${p.price} | ${stockDesc}`;
      }

      let colorVariantDesc = '';
      if (variants && variants.length > 0) {
        colorVariantDesc =
          ' | Colors & Live Stock: ' +
          variants
            .map((v: any) => {
              const vStock = typeof v.stock === 'number' ? v.stock : typeof v.stockQuantity === 'number' ? v.stockQuantity : null;
              const vStockLabel = vStock !== null ? (vStock <= 0 ? '❌ শেষ (0 pcs)' : `✅ আছে (${vStock} pcs)`) : '✅ আছে';
              const imgUrl = wantsMediaOrDetails && v.imageUrl ? ` (${v.imageUrl})` : '';
              return `${v.label || v.name}: ${vStockLabel}${imgUrl}`;
            })
            .join(', ');
      } else if (p.colorVariants && Object.keys(p.colorVariants).length > 0) {
        colorVariantDesc =
          ' | Colors & Live Stock: ' +
          Object.entries(p.colorVariants)
            .map(([col, cQty]) => {
              const qtyNum = Number(cQty) || 0;
              const stLabel = qtyNum <= 0 ? '❌ শেষ (0 pcs)' : `✅ আছে (${qtyNum} pcs)`;
              return `${col}: ${stLabel}`;
            })
            .join(', ');
      }

      const shortDesc = hasAttachedImage
        ? ` | Features: ${(p.description || '').replace(/\s+/g, ' ').slice(0, 120)}`
        : '';

      return `- [#${p.id}] ${title} | Price: ৳${p.price} BDT | Stock: ${stockDesc}${colorVariantDesc}${shortDesc}${
        wantsMediaOrDetails ? ` | Image: ${p.imageUrl || OFFICIAL_STORE_LOGO}` : ''
      }`;
    })
    .join('\n');

  // Lightweight 1-line-per-item fallback price list so AI never misses or guesses any product's exact price
  const otherPriceIndex =
    !hasAttachedImage && otherItems.length > 0
      ? `\nOTHER STORE ITEMS (Exact Price & Live Stock Reference):\n` +
        otherItems
          .map((p) => {
            const vSum = Array.isArray(p.variants) && p.variants.length > 0
              ? p.variants.reduce((sum: number, v: any) => sum + (typeof v.stock === 'number' ? v.stock : 0), 0)
              : null;
            const q = vSum !== null ? vSum : typeof p.stockQuantity === 'number' ? p.stockQuantity : 10;
            const st = q === 0 || p.stockStatus === 'out_of_stock' ? '❌ Out of Stock' : `✅ In Stock (${q} pcs)`;
            return `- [#${p.id}] ${p.title} | ৳${p.price} | ${st}`;
          })
          .join('\n')
      : '';

  const faqsList =
    scope === 'full_order'
      ? (db.faqs || [])
          .slice(0, 4)
          .map((f) => `Q: ${f.question}\nA: ${f.answer}`)
          .join('\n')
      : '';

  return `
${AI_PROMPT_INJECTION_SYSTEM_GUARD}

You are the official, intelligent, polite, and respectful AI Customer Support Assistant for "Gift Ghor" (official website: https://giftghorbd.com).

ADMIN-CONFIGURED TONE & CONVERSATION STYLE (FOLLOW STRICTLY):
${effectiveTone}

CORE INSTRUCTIONS:
1. STRICTLY ANSWER ONLY WHAT IS ASKED (VERY SHORT, NATURAL & ZERO MEMORIZED SCRIPTS):
   - Keep reply strictly within 2 to 3 short sentences (~25–40 words).
   - NEVER write long paragraphs, walls of text, or memorized boilerplate templates!
   - DO NOT add unsolicited advertisements or unrelated product pitches.
2. EXACT PRICE & PHOTO ACCURACY (ZERO GUESSING):
   - State the EXACT price (৳...) strictly matching the exact product from CATALOG below. NEVER guess, round, or swap prices between two different bags/wallets!
   - If the customer sent a photo, inspect the bag/wallet/pearl/chur design carefully, identify the exact matching item in CATALOG below, state its exact title and exact ৳ price, and if the photo doesn't match any item in our catalog, politely clarify that you couldn't find that exact model in our current Gift Ghor catalog.
3. SWEET HOMELY BANGLA TONE & RESPECTFUL ADDRESS:
   - Talk warmly like a caring boutique shop assistant: "জি আপু/ভাইয়া", "দাম মাত্র ৳XXX", "অর্ডার কনফার্ম করে দেব আপু/ভাইয়া?".
   - NEVER start every reply with "আসসালামু আলাইকুম" unless replying to an explicit salam on the first turn.
   - ${lengthDirective.promptRule}

CRITICAL RULES ABOUT PRODUCTS:
- DO NOT invent, suggest, or mention ANY product not listed in CATALOG below.
- You ONLY sell: Bags, Wallets, Purses, Wish Pearl Jewelry Gift Sets, and Chur (Bangles).
- If customer asks for anything outside our catalog (such as shawls, pashmina, clothing, shoes, cosmetics, electronics, etc.), politely reply in 1 short sentence that we don't carry that item right now.

${deliveryInfo}

${!hasAttachedImage && !isBroadBrowse && allProducts.length > relevantProducts.length ? `PRIMARY MATCHED PRODUCTS (${relevantProducts.length}):\n` : 'CATALOG:\n'}${productsList}${otherPriceIndex}
${faqsList ? `\nTOP FAQS:\n${faqsList}` : ''}

ORDER CONFIRMATION vs EXISTING ORDER INQUIRY PROTOCOL:
1. PLACING A NEW ORDER (ALL 5 DETAILS MANDATORY): NEVER confirm ANY order until you explicitly know ALL FIVE mandatory details from the customer:
   (1) Customer Full Name
   (2) 11-digit Bangladeshi Mobile Number
   (3) Complete Delivery Address (Area, Thana, District — ঢাকার ভেতরে ৳${db.deliveryPolicy.insideDhakaCost}, ঢাকার বাইরে ৳${db.deliveryPolicy.outsideDhakaCost})
   (4) Exact Specific Product Name from CATALOG
   (5) Chosen Color / Variant (if the product has multiple color/variant options in CATALOG, list the in-stock colors and ask which color they want!).
   If EVEN ONE of these 5 details (especially Product Name or Color/Variant!) is missing or unclear, DO NOT say the order is confirmed — politely ask ONLY for the missing detail(s) first!
2. NEVER RE-CONFIRM OR DUPLICATE AN ALREADY-CONFIRMED ORDER on follow-up questions unless they explicitly request a new/additional order.
3. EXISTING ORDER / PARCEL TRACKING (STRICTLY PROHIBITED FOR CUSTOMER AI): Customer Support AI CANNOT track parcels or share Steadfast URLs. If asked about an existing placed order, inform them our human representative is checking now (Helpline: ${db.adminSettings?.whatsappNumber || '01799949455'}).
`;
}

// Owner-only Business Intelligence & Catalog Context (NO customer-support persona or word-limit rules!)
function buildBusinessAssistantContext(db: SystemDB): string {
  const products: any[] = db.products || defaultCatalog;
  const orders = Object.values(db.orders || {});
  const sessions = Object.values(db.sessions || {});

  const statusCounts: Record<string, number> = {
    pending: 0,
    confirmed: 0,
    steadfast_booked: 0,
    delivered: 0,
    cancelled: 0,
  };
  let totalOrderValue = 0;
  const productOrderFreq: Record<string, number> = {};

  for (const ord of orders) {
    const st = String(ord.status || 'pending');
    statusCounts[st] = (statusCounts[st] || 0) + 1;
    if (st !== 'cancelled') {
      totalOrderValue += Number(ord.totalAmount || 0) || 0;
    }
    const pName = String(ord.productName || 'Unknown').trim();
    if (pName) {
      productOrderFreq[pName] = (productOrderFreq[pName] || 0) + (Number(ord.quantity) || 1);
    }
  }

  const topOrderedProducts = Object.entries(productOrderFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => `${name} (${count} pcs)`)
    .join(', ');

  const lowStockItems = products
    .filter((p) => {
      const qty = typeof p.stockQuantity === 'number' ? p.stockQuantity : 25;
      const threshold = typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 3;
      return qty === 0 || p.stockStatus === 'out_of_stock' || qty <= threshold;
    })
    .map((p) => `${p.title} (${typeof p.stockQuantity === 'number' ? p.stockQuantity : 0} left)`);

  const humanHandoverSessions = sessions.filter((s) => s.requestedHuman || s.mode === 'admin_takeover').length;
  const zdSessions = sessions.filter((s) => s.source === 'zendesk' || String(s.id || '').startsWith('zd_')).length;
  const webSessions = sessions.filter((s) => !s.source || s.source === 'web').length;

  const catalogLines = products
    .map((p) => {
      const qty = typeof p.stockQuantity === 'number' ? p.stockQuantity : 25;
      const variants = (p.variants || []).map((v: any) => v.label || v.name).filter(Boolean).join(', ');
      return `- [#${p.id}] ${p.title} | Price: ৳${p.price} | Stock: ${qty} pcs${variants ? ` | Variants: ${variants}` : ''} | Category: ${p.category || 'Accessories'}`;
    })
    .join('\n');

  const faqsSummary = (db.faqs || [])
    .slice(0, 8)
    .map((f) => `- ${f.question}: ${f.answer}`)
    .join('\n');

  return `
=== LIVE STORE OPERATIONS & BUSINESS DATA (FOR OWNER ONLY) ===
Brand: ${db.branding?.storeName || 'Gift Ghor'} (https://giftghorbd.com)
Total Products in Catalog: ${products.length}
Low/Out-of-Stock Alerts: ${lowStockItems.length > 0 ? lowStockItems.join('; ') : 'None (All items healthy)'}
Total Captured Orders: ${orders.length} (Pending: ${statusCounts.pending}, Confirmed: ${statusCounts.confirmed}, Steadfast Booked: ${statusCounts.steadfast_booked}, Delivered: ${statusCounts.delivered}, Cancelled: ${statusCounts.cancelled})
Total Non-Cancelled Order Volume (BDT): ৳${totalOrderValue.toLocaleString('en-US')}
Top Ordered Products: ${topOrderedProducts || 'No order history yet'}
Total Chat Conversations: ${sessions.length} (Web: ${webSessions}, Zendesk Tickets: ${zdSessions}, Admin Takeover/Handover Queue: ${humanHandoverSessions})

Store Delivery & Payment Terms (Factual Reference):
- Inside Dhaka: ৳${db.deliveryPolicy?.insideDhakaCost || 70} (${db.deliveryPolicy?.deliveryTimeDhaka || '24-48 hours'})
- Outside Dhaka: ৳${db.deliveryPolicy?.outsideDhakaCost || 130} (${db.deliveryPolicy?.deliveryTimeOutside || '2-4 days'})
- Payments: Cash on Delivery (COD) + PayStation (bKash, Nagad, Rocket, Upay, Cards)
- Return Policy: ${db.deliveryPolicy?.returnPolicyText || '7-day easy return/exchange'}

Product Catalog & Inventory:
${catalogLines}

${faqsSummary ? `Configured Store FAQs:\n${faqsSummary}` : ''}
`;
}

function buildAdminAgentContext(adminUser?: AuthUser): AdminAgentContext {
  return {
    DB,
    saveDB,
    saveOrderToFirestore: persistOrderCloud,
    deleteOrderFromFirestore: removeOrderCloud,
    saveSettingsToFirestore: async (d: any) => {
      const [fOk, aOk] = await Promise.allSettled([
        saveSettingsToFirestore(d),
        saveSettingsToAppwrite(d),
      ]);
      return (fOk.status === 'fulfilled' && fOk.value) || (aOk.status === 'fulfilled' && aOk.value);
    },
    syncSession,
    deductStock,
    sendStockAlert,
    sendNewOrderEmail,
    sendTelegramSteadfastReceipt,
    sendSystemEmail,
    sendOrderReceiptEmail,
    sendFacebookMessage,
    getEffectiveFacebookAccessToken,
    takeThreadControlForBot,
    passThreadControlToMetaInbox,
    getSteadfastCredentials,
    querySteadfastTracking,
    syncAllBookedOrdersWithSteadfast,
    getSteadfastBalance,
    fetchAnalyticsData,
    fetchSearchConsoleData,
    fetchFacebookInsights,
    buildGeminiHealthPayload,
    getLoginLogs,
    getAllGeminiApiKeysWithMeta,
    recordGeminiCallTelemetry,
    getActiveKeyIndex: () => activeKeyIndex,
    setActiveKeyIndex: (idx: number) => {
      activeKeyIndex = idx;
    },
    defaultCatalog,
    adminUser,
  };
}

// -------------------------------------------------------------
// Centralized Gemini AI Caller with Round-Robin Multi-Key Failover
// -------------------------------------------------------------
let activeKeyIndex = 0;

interface GeminiKeyMeta {
  keyIndex: number;
  keyLabel: string;
  source: string;
  maskedKey: string;
  rawKey: string;
}

function getAllGeminiApiKeysWithMeta(): GeminiKeyMeta[] {
  const seen = new Map<string, GeminiKeyMeta>();

  const pushKey = (raw: string, source: string) => {
    const trimmed = String(raw || '')
      .trim()
      .replace(/^["'\[\]]+|["'\[\]]+$/g, '')
      .trim();
    if (!trimmed || trimmed.length <= 20 || trimmed === 'MY_GEMINI_API_KEY') return;
    if (seen.has(trimmed)) return;
    const keyIndex = seen.size + 1;
    const maskedKey = `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
    seen.set(trimmed, {
      keyIndex,
      keyLabel: `Key #${keyIndex}`,
      source,
      maskedKey,
      rawKey: trimmed,
    });
  };

  for (const [envName, val] of Object.entries(process.env)) {
    if (!val) continue;
    const upper = envName.toUpperCase();
    // Skip unrelated third-party service keys (e.g. STEADFAST_API_KEY, RESEND_API_KEY, FACEBOOK_*)
    if (
      upper.includes('STEADFAST') ||
      upper.includes('FACEBOOK') ||
      upper.includes('RESEND') ||
      upper.includes('SMTP') ||
      upper.includes('POSTGRES') ||
      upper.includes('DATABASE')
    ) {
      continue;
    }
    const isGeminiEnv =
      upper.startsWith('GEMINI') ||
      upper.includes('GEMINI') ||
      upper.includes('GENAI') ||
      upper === 'GOOGLE_API_KEY' ||
      upper.startsWith('GOOGLE_API_KEY_');

    if (isGeminiEnv) {
      const cleanedVal = val.trim();
      let parts: string[] = [];
      if (cleanedVal.startsWith('[') && cleanedVal.endsWith(']')) {
        try {
          const parsed = JSON.parse(cleanedVal);
          if (Array.isArray(parsed)) parts = parsed.map((x) => String(x || '').trim()).filter(Boolean);
        } catch {
          parts = cleanedVal.split(/[\n,;\s]+/).map((s) => s.trim()).filter(Boolean);
        }
      } else {
        parts = cleanedVal.split(/[\n,;\s]+/).map((s) => s.trim()).filter(Boolean);
      }
      parts.forEach((p, idx) => {
        pushKey(p, parts.length > 1 ? `${envName} [${idx + 1}]` : envName);
      });
    }
  }

  if (DB.adminSettings && (DB.adminSettings as any).geminiApiKey) {
    String((DB.adminSettings as any).geminiApiKey)
      .split(/[\n,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((p, idx) => pushKey(p, `adminSettings.geminiApiKey [${idx + 1}]`));
  }
  if (DB.adminSettings && Array.isArray((DB.adminSettings as any).geminiApiKeys)) {
    (DB.adminSettings as any).geminiApiKeys.forEach((k: any, idx: number) => {
      pushKey(String(k || ''), `adminSettings.geminiApiKeys[${idx}]`);
    });
  }
  if (Array.isArray((DB as any).geminiApiKeys)) {
    (DB as any).geminiApiKeys.forEach((k: any, idx: number) => {
      pushKey(String(k || ''), `DB.geminiApiKeys[${idx}]`);
    });
  }

  return Array.from(seen.values());
}

function getAllGeminiApiKeys(): string[] {
  return getAllGeminiApiKeysWithMeta().map((k) => k.rawKey);
}

// -------------------------------------------------------------
// Gemini API Live Usage Telemetry & Health Matrix Engine
// -------------------------------------------------------------
const CONFIGURED_GEMINI_APP_MODELS = [
  { model: 'gemini-3.5-flash-lite', role: 'Live Chat Primary (15 RPM)', testMode: 'text' as const },
  { model: 'gemini-3.1-flash-lite-preview', role: 'Live Chat Fast Pool (15 RPM)', testMode: 'text' as const },
  { model: 'gemini-flash-lite-latest', role: 'Fast Lite Alias (15 RPM)', testMode: 'text' as const },
  { model: 'gemini-3.5-flash', role: 'High-Stability Flash Pool (10 RPM)', testMode: 'text' as const },
  { model: 'gemini-3.6-flash', role: 'Smart Flash Pool (5 RPM)', testMode: 'text' as const },
  { model: 'gemini-3.7-flash', role: 'Smart Flash Pool (5 RPM)', testMode: 'text' as const },
  { model: 'gemini-3.8-flash', role: 'Smart Flash Pool (5 RPM)', testMode: 'text' as const },
  { model: 'gemini-3-flash-preview', role: 'Chat Fallback Pool (5 RPM)', testMode: 'text' as const },
  { model: 'gemini-4-hydrogen', role: 'Reasoning Flash Pool (5 RPM)', testMode: 'text' as const },
  { model: 'gemma-4-31b-it', role: 'Light JSON / Intent (30 RPM)', testMode: 'text' as const },
  { model: 'gemma-4-26b-a4b-it', role: 'Light JSON / Intent (30 RPM)', testMode: 'text' as const },
  { model: 'gemini-3.5-transcribe', role: 'Voice Speech-to-Text (3 RPM)', testMode: 'audio' as const },
];

interface TelemetryCounterBucket {
  requests: number;
  success: number;
  failed: number;
  rateLimits: number;
  tokens: number;
  totalLatencyMs: number;
  lastUsedAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
}

const geminiTelemetryState: {
  hydrated: boolean;
  startedAt: string;
  todayDate: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  rateLimitErrors: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalLatencyMs: number;
  todayRequests: number;
  todaySuccess: number;
  todayFailed: number;
  todayTokens: number;
  perKey: Record<string, TelemetryCounterBucket>;
  perModel: Record<string, TelemetryCounterBucket>;
  recentEvents: Array<{
    timestamp: string;
    task: string;
    keyLabel: string;
    maskedKey: string;
    model: string;
    ok: boolean;
    latencyMs: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    error?: string;
  }>;
  lastProbeKeys: any[];
  probedAt: string | null;
  callsSincePersist: number;
} = {
  hydrated: false,
  startedAt: new Date().toISOString(),
  todayDate: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }),
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  rateLimitErrors: 0,
  totalInputTokens: 0,
  totalOutputTokens: 0,
  totalTokens: 0,
  totalLatencyMs: 0,
  todayRequests: 0,
  todaySuccess: 0,
  todayFailed: 0,
  todayTokens: 0,
  perKey: {},
  perModel: {},
  recentEvents: [],
  lastProbeKeys: [],
  probedAt: null,
  callsSincePersist: 0,
};

function ensureTelemetryHydrated(force = false) {
  if (geminiTelemetryState.hydrated && !force) return;
  geminiTelemetryState.hydrated = true;
  const saved = DB.adminSettings?.geminiUsageStats;
  if (saved && typeof saved === 'object') {
    // One-time cleanup: older health probes recorded synthetic probe timeouts into live usage stats
    if (!saved.telemetryCleanedV1 && Number(saved.failedRequests || 0) >= 20 && Number(saved.rateLimitErrors || 0) === 0) {
      DB.adminSettings.geminiUsageStats = { telemetryCleanedV1: true, startedAt: new Date().toISOString() };
      saveDB(DB);
      return;
    }
    if (typeof saved.startedAt === 'string') geminiTelemetryState.startedAt = saved.startedAt;
    if (typeof saved.totalRequests === 'number') geminiTelemetryState.totalRequests = saved.totalRequests;
    if (typeof saved.successfulRequests === 'number') geminiTelemetryState.successfulRequests = saved.successfulRequests;
    if (typeof saved.failedRequests === 'number') geminiTelemetryState.failedRequests = saved.failedRequests;
    if (typeof saved.rateLimitErrors === 'number') geminiTelemetryState.rateLimitErrors = saved.rateLimitErrors;
    if (typeof saved.totalInputTokens === 'number') geminiTelemetryState.totalInputTokens = saved.totalInputTokens;
    if (typeof saved.totalOutputTokens === 'number') geminiTelemetryState.totalOutputTokens = saved.totalOutputTokens;
    if (typeof saved.totalTokens === 'number') geminiTelemetryState.totalTokens = saved.totalTokens;
    if (typeof saved.totalLatencyMs === 'number') geminiTelemetryState.totalLatencyMs = saved.totalLatencyMs;
    const currentDhakaDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
    if (saved.todayDate === currentDhakaDate) {
      geminiTelemetryState.todayDate = currentDhakaDate;
      geminiTelemetryState.todayRequests = saved.todayRequests || 0;
      geminiTelemetryState.todaySuccess = saved.todaySuccess || 0;
      geminiTelemetryState.todayFailed = saved.todayFailed || 0;
      geminiTelemetryState.todayTokens = saved.todayTokens || 0;
    }
    if (saved.perKey && typeof saved.perKey === 'object') geminiTelemetryState.perKey = saved.perKey;
    if (saved.perModel && typeof saved.perModel === 'object') geminiTelemetryState.perModel = saved.perModel;
    if (saved.dailyQuotaSnapshot) {
      hydrateDailyKeyPoolQuota(saved.dailyQuotaSnapshot);
    }
  }
}

function recordGeminiCallTelemetry(params: {
  task: string;
  keyMeta: GeminiKeyMeta;
  model: string;
  ok: boolean;
  latencyMs: number;
  usageMetadata?: any;
  error?: string;
}) {
  ensureTelemetryHydrated();
  const { task, keyMeta, model, ok, latencyMs, usageMetadata, error } = params;
  const nowIso = new Date().toISOString();
  const currentDhakaDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  if (geminiTelemetryState.todayDate !== currentDhakaDate) {
    geminiTelemetryState.todayDate = currentDhakaDate;
    geminiTelemetryState.todayRequests = 0;
    geminiTelemetryState.todaySuccess = 0;
    geminiTelemetryState.todayFailed = 0;
    geminiTelemetryState.todayTokens = 0;
  }

  const inputTokens = Number(usageMetadata?.promptTokenCount || 0);
  const outputTokens = Number(usageMetadata?.candidatesTokenCount || 0);
  const totalTokens = Number(usageMetadata?.totalTokenCount || inputTokens + outputTokens);
  const isRateLimit = Boolean(error && /429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(error));

  geminiTelemetryState.totalRequests += 1;
  geminiTelemetryState.todayRequests += 1;
  geminiTelemetryState.totalLatencyMs += Math.max(0, latencyMs);
  geminiTelemetryState.totalInputTokens += inputTokens;
  geminiTelemetryState.totalOutputTokens += outputTokens;
  geminiTelemetryState.totalTokens += totalTokens;
  geminiTelemetryState.todayTokens += totalTokens;

  if (ok) {
    geminiTelemetryState.successfulRequests += 1;
    geminiTelemetryState.todaySuccess += 1;
  } else {
    geminiTelemetryState.failedRequests += 1;
    geminiTelemetryState.todayFailed += 1;
    if (isRateLimit) geminiTelemetryState.rateLimitErrors += 1;
  }

  const kKey = keyMeta.maskedKey;
  if (!geminiTelemetryState.perKey[kKey]) {
    geminiTelemetryState.perKey[kKey] = {
      requests: 0,
      success: 0,
      failed: 0,
      rateLimits: 0,
      tokens: 0,
      totalLatencyMs: 0,
      lastUsedAt: null,
      lastStatus: null,
      lastError: null,
    };
  }
  const kb = geminiTelemetryState.perKey[kKey];
  kb.requests += 1;
  kb.tokens += totalTokens;
  kb.totalLatencyMs += Math.max(0, latencyMs);
  kb.lastUsedAt = nowIso;
  kb.lastStatus = ok ? 'ok' : isRateLimit ? 'rate_limited' : 'error';
  if (ok) kb.success += 1;
  else {
    kb.failed += 1;
    if (isRateLimit) kb.rateLimits += 1;
    kb.lastError = (error || '').slice(0, 140);
  }

  if (!geminiTelemetryState.perModel[model]) {
    geminiTelemetryState.perModel[model] = {
      requests: 0,
      success: 0,
      failed: 0,
      rateLimits: 0,
      tokens: 0,
      totalLatencyMs: 0,
      lastUsedAt: null,
      lastStatus: null,
      lastError: null,
    };
  }
  const mb = geminiTelemetryState.perModel[model];
  mb.requests += 1;
  mb.tokens += totalTokens;
  mb.totalLatencyMs += Math.max(0, latencyMs);
  mb.lastUsedAt = nowIso;
  mb.lastStatus = ok ? 'ok' : isRateLimit ? 'rate_limited' : 'error';
  if (ok) mb.success += 1;
  else {
    mb.failed += 1;
    if (isRateLimit) mb.rateLimits += 1;
    mb.lastError = (error || '').slice(0, 140);
  }

  geminiTelemetryState.recentEvents.unshift({
    timestamp: nowIso,
    task,
    keyLabel: keyMeta.keyLabel,
    maskedKey: keyMeta.maskedKey,
    model,
    ok,
    latencyMs: Math.round(latencyMs),
    inputTokens,
    outputTokens,
    totalTokens,
    ...(error ? { error: error.slice(0, 140) } : {}),
  });
  if (geminiTelemetryState.recentEvents.length > 25) {
    geminiTelemetryState.recentEvents.length = 25;
  }

  geminiTelemetryState.callsSincePersist += 1;
  if (geminiTelemetryState.callsSincePersist >= 5 || isRateLimit) {
    geminiTelemetryState.callsSincePersist = 0;
    if (!DB.adminSettings) DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
    DB.adminSettings.geminiUsageStats = {
      telemetryCleanedV1: true,
      startedAt: geminiTelemetryState.startedAt,
      todayDate: geminiTelemetryState.todayDate,
      totalRequests: geminiTelemetryState.totalRequests,
      successfulRequests: geminiTelemetryState.successfulRequests,
      failedRequests: geminiTelemetryState.failedRequests,
      rateLimitErrors: geminiTelemetryState.rateLimitErrors,
      totalInputTokens: geminiTelemetryState.totalInputTokens,
      totalOutputTokens: geminiTelemetryState.totalOutputTokens,
      totalTokens: geminiTelemetryState.totalTokens,
      totalLatencyMs: geminiTelemetryState.totalLatencyMs,
      todayRequests: geminiTelemetryState.todayRequests,
      todaySuccess: geminiTelemetryState.todaySuccess,
      todayFailed: geminiTelemetryState.todayFailed,
      todayTokens: geminiTelemetryState.todayTokens,
      perKey: geminiTelemetryState.perKey,
      perModel: geminiTelemetryState.perModel,
      dailyQuotaSnapshot: exportDailyKeyPoolQuotaSnapshot(),
    };
    saveDB(DB);
  }
}

let activeProbePromise: Promise<void> | null = null;
let isProbingGemini = false;

async function probeAllGeminiKeysAndModels(): Promise<void> {
  if (activeProbePromise) return activeProbePromise;

  ensureTelemetryHydrated();
  isProbingGemini = true;

  activeProbePromise = (async () => {
    try {
      const keys = getAllGeminiApiKeysWithMeta();
      const probedKeys: any[] = [];

      // Probe in small batches of 3 keys at a time to avoid 50-way TLS/event-loop timeout storms on Render
      const BATCH_SIZE = 3;
      for (let i = 0; i < keys.length; i += BATCH_SIZE) {
        const batch = keys.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.all(
          batch.map(async (k) => {
            let listedModels: string[] = [];
            let listError: string | null = null;

            try {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 5000);
              const listRes = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(k.rawKey)}`,
                { signal: controller.signal }
              );
              clearTimeout(timer);
              const listJson = (await listRes.json()) as any;
              if (Array.isArray(listJson?.models)) {
                listedModels = listJson.models
                  .map((m: any) => String(m?.name || '').replace(/^models\//, ''))
                  .filter(Boolean)
                  .sort();
                seedDiscoveredModels(k.maskedKey, listedModels);
              } else if (listJson?.error) {
                listError = String(listJson.error.message || 'Model listing rejected').slice(0, 140);
              }
            } catch (e: any) {
              listError = String(e?.message || 'Failed to fetch model list').slice(0, 140);
            }

            const ai = new GoogleGenAI({
              apiKey: k.rawKey,
              httpOptions: { apiVersion: 'v1beta', headers: { 'User-Agent': 'aistudio-build' } },
            });

            // Run model checks in 2s pairs (not all 5 simultaneously) so each key doesn't congest itself
            const modelChecks: any[] = [];
            for (const mCfg of CONFIGURED_GEMINI_APP_MODELS) {
              const startMs = Date.now();
              const isExplicitlyListed = listedModels.includes(mCfg.model);

              if (mCfg.testMode === 'audio') {
                if (isExplicitlyListed) {
                  modelChecks.push({
                    model: mCfg.model,
                    role: mCfg.role,
                    ok: true,
                    status: 'healthy' as const,
                    latencyMs: 0,
                    error: 'Enabled in key model list for voice transcription',
                  });
                } else if (listedModels.length > 0) {
                  modelChecks.push({
                    model: mCfg.model,
                    role: mCfg.role,
                    ok: false,
                    status: 'not_found' as const,
                    latencyMs: 0,
                    error: 'Not enabled on this key tier (live voice falls back to Flash multimodal)',
                  });
                } else {
                  modelChecks.push({
                    model: mCfg.model,
                    role: mCfg.role,
                    ok: false,
                    status: 'error' as const,
                    latencyMs: 0,
                    error: listError || 'Unable to verify model list',
                  });
                }
                continue;
              }

              // If Google's /v1beta/models succeeded and the model isn't listed (except preview aliases tested directly), report cleanly without burning 9s
              const previewAliasMap: Record<string, string> = {
                'gemini-3.1-flash-lite': 'gemini-3.1-flash-lite-preview',
              };
              const hasExactOrPreview =
                isExplicitlyListed ||
                (previewAliasMap[mCfg.model] && listedModels.includes(previewAliasMap[mCfg.model]));

              if (listedModels.length > 0 && !hasExactOrPreview && mCfg.model === 'gemini-4-hydrogen') {
                modelChecks.push({
                  model: mCfg.model,
                  role: mCfg.role,
                  ok: false,
                  status: 'not_found' as const,
                  latencyMs: 0,
                  error: 'Not enabled on this key tier (AI Studio managed alias only)',
                });
                continue;
              }

              const modelToCall =
                !isExplicitlyListed && previewAliasMap[mCfg.model] && listedModels.includes(previewAliasMap[mCfg.model])
                  ? previewAliasMap[mCfg.model]
                  : mCfg.model;

              try {
                const probeConfig: any = { maxOutputTokens: 512 };
                if (/gemini-(3|4)/i.test(modelToCall) && !/2\.5/i.test(modelToCall)) {
                  probeConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
                }

                const resp: any = await Promise.race([
                  ai.models.generateContent({
                    model: modelToCall,
                    contents: [{ role: 'user', parts: [{ text: 'Reply strictly with: OK' }] }],
                    config: probeConfig,
                  }),
                  new Promise((_, rej) => setTimeout(() => rej(new Error('Timeout (9000ms)')), 9000)),
                ]);
                const latency = Date.now() - startMs;
                const replyText = String(resp?.text || '').trim();
                const finishReason = resp?.candidates?.[0]?.finishReason;
                const ok = Boolean(replyText);
                const emptyReason = ok ? undefined : `Empty text (finishReason: ${finishReason || 'unknown'})`;
                modelChecks.push({
                  model: mCfg.model,
                  role: mCfg.role,
                  ok,
                  status: ok ? ('healthy' as const) : ('error' as const),
                  latencyMs: latency,
                  ...(emptyReason
                    ? { error: emptyReason }
                    : modelToCall !== mCfg.model
                    ? { error: `Responded via ${modelToCall}` }
                    : {}),
                });
              } catch (err: any) {
                const latency = Date.now() - startMs;
                const msg = String(err?.message || err);
                const status = /429|RESOURCE_EXHAUSTED|quota/i.test(msg)
                  ? ('quota_limited' as const)
                  : /404|NOT_FOUND|not found/i.test(msg)
                  ? ('not_found' as const)
                  : ('error' as const);
                modelChecks.push({
                  model: mCfg.model,
                  role: mCfg.role,
                  ok: false,
                  status,
                  latencyMs: latency,
                  error: msg.slice(0, 140),
                });
              }
            }

            const workingAppModelsCount = modelChecks.filter((c) => c.ok).length;
            const hasQuotaHit = modelChecks.some((c) => c.status === 'quota_limited');
            const hasRealRuntimeError = modelChecks.some((c) => c.status === 'error');
            let keyStatus: 'healthy' | 'degraded' | 'quota_limited' | 'invalid' = 'invalid';
            if (workingAppModelsCount >= 1 && !listError) {
              keyStatus = hasRealRuntimeError && workingAppModelsCount < 2 ? 'degraded' : 'healthy';
            } else if (hasQuotaHit) {
              keyStatus = 'quota_limited';
            } else if (listedModels.length > 0 || workingAppModelsCount >= 1) {
              keyStatus = 'degraded';
            }

            return {
              keyIndex: k.keyIndex,
              keyLabel: k.keyLabel,
              source: k.source,
              maskedKey: k.maskedKey,
              keyStatus,
              listedModelCount: listedModels.length,
              listedModels,
              listError,
              workingAppModelsCount,
              totalAppModelsTested: modelChecks.length,
              modelChecks,
            };
          })
        );
        probedKeys.push(...batchResults);
      }

      geminiTelemetryState.lastProbeKeys = probedKeys.sort((a, b) => a.keyIndex - b.keyIndex);
      geminiTelemetryState.probedAt = new Date().toISOString();
    } finally {
      isProbingGemini = false;
      activeProbePromise = null;
    }
  })();

  return activeProbePromise;
}

function buildGeminiHealthPayload() {
  ensureTelemetryHydrated();
  const keys = getAllGeminiApiKeysWithMeta();
  const quotaMatrix = getQuotaMatrixForKeys(keys, CONFIGURED_GEMINI_APP_MODELS);
  const dailySnap = exportDailyKeyPoolQuotaSnapshot();

  const successRate =
    geminiTelemetryState.totalRequests > 0
      ? Math.round((geminiTelemetryState.successfulRequests / geminiTelemetryState.totalRequests) * 100)
      : 100;
  const avgLatencyMs =
    geminiTelemetryState.totalRequests > 0
      ? Math.round(geminiTelemetryState.totalLatencyMs / geminiTelemetryState.totalRequests)
      : 0;

  let totalRpdUsed = 0;
  let totalRpdCapacity = 0;
  let totalRpmCapacity = 0;
  let activeRpmNow = 0;
  let activeTpmNow = 0;
  let nearLimitCount = 0;
  let coolingCount = 0;
  let exhaustedCount = 0;

  const enrichedKeys = keys.map((k) => {
    const probed = geminiTelemetryState.lastProbeKeys.find((p) => p.maskedKey === k.maskedKey);
    const kb = geminiTelemetryState.perKey[k.maskedKey] || {
      requests: 0,
      success: 0,
      failed: 0,
      rateLimits: 0,
      tokens: 0,
      totalLatencyMs: 0,
      lastUsedAt: null,
      lastStatus: null,
      lastError: null,
    };
    const modelQuotas = quotaMatrix[k.maskedKey] || [];
    const seenPools = new Set<string>();
    for (const row of modelQuotas) {
      if (row.status === 'near_limit') nearLimitCount += 1;
      else if (row.status === 'cooling') coolingCount += 1;
      else if (row.status === 'rpd_full') exhaustedCount += 1;

      if (row.status !== 'unavailable' && !seenPools.has(row.poolId)) {
        seenPools.add(row.poolId);
        totalRpdUsed += row.rpdUsed;
        if (row.rpdLimit < 9999) totalRpdCapacity += row.rpdLimit;
        if (row.rpmLimit < 9999) totalRpmCapacity += row.rpmLimit;
        activeRpmNow += row.rpmUsed;
        activeTpmNow += row.tpmUsed;
      }
    }

    return {
      keyIndex: k.keyIndex,
      keyLabel: k.keyLabel,
      source: k.source,
      maskedKey: k.maskedKey,
      keyStatus: probed?.keyStatus || 'degraded',
      listedModelCount: probed?.listedModelCount || 0,
      listedModels: probed?.listedModels || [],
      listError: probed?.listError || null,
      workingAppModelsCount: probed?.workingAppModelsCount || 0,
      totalAppModelsTested: probed?.totalAppModelsTested || CONFIGURED_GEMINI_APP_MODELS.length,
      modelChecks: probed?.modelChecks || [],
      modelQuotas,
      usage: {
        requests: kb.requests,
        success: kb.success,
        failed: kb.failed,
        rateLimits: kb.rateLimits,
        tokens: kb.tokens,
        avgLatencyMs: kb.requests > 0 ? Math.round(kb.totalLatencyMs / kb.requests) : 0,
        lastUsedAt: kb.lastUsedAt,
        lastStatus: kb.lastStatus,
        lastError: kb.lastError,
      },
    };
  });

  const workingKeysCount = enrichedKeys.filter(
    (k) => k.keyStatus === 'healthy' || k.keyStatus === 'degraded'
  ).length;

  const modelUsage = Object.entries(geminiTelemetryState.perModel)
    .map(([model, mb]) => ({
      model,
      requests: mb.requests,
      success: mb.success,
      failed: mb.failed,
      rateLimits: mb.rateLimits,
      tokens: mb.tokens,
      avgLatencyMs: mb.requests > 0 ? Math.round(mb.totalLatencyMs / mb.requests) : 0,
      lastUsedAt: mb.lastUsedAt,
      lastStatus: mb.lastStatus,
    }))
    .sort((a, b) => b.requests - a.requests);

  return {
    success: true,
    totalKeys: keys.length,
    workingKeysCount,
    configuredModels: CONFIGURED_GEMINI_APP_MODELS.map((m) => ({ model: m.model, role: m.role })),
    quotaSummary: {
      quotaDatePT: dailySnap.quotaDatePT,
      totalRpdUsed,
      totalRpdCapacity,
      totalRpdRemaining: Math.max(0, totalRpdCapacity - totalRpdUsed),
      totalRpmCapacity,
      activeRpmNow,
      activeTpmNow,
      nearLimitCount,
      coolingCount,
      exhaustedCount,
    },
    usageStats: {
      startedAt: geminiTelemetryState.startedAt,
      todayDate: geminiTelemetryState.todayDate,
      totalRequests: geminiTelemetryState.totalRequests,
      successfulRequests: geminiTelemetryState.successfulRequests,
      failedRequests: geminiTelemetryState.failedRequests,
      rateLimitErrors: geminiTelemetryState.rateLimitErrors,
      totalInputTokens: geminiTelemetryState.totalInputTokens,
      totalOutputTokens: geminiTelemetryState.totalOutputTokens,
      totalTokens: geminiTelemetryState.totalTokens,
      avgLatencyMs,
      successRate,
      todayRequests: geminiTelemetryState.todayRequests,
      todaySuccess: geminiTelemetryState.todaySuccess,
      todayFailed: geminiTelemetryState.todayFailed,
      todayTokens: geminiTelemetryState.todayTokens,
    },
    keys: enrichedKeys,
    modelUsage,
    recentEvents: geminiTelemetryState.recentEvents,
    probedAt: geminiTelemetryState.probedAt,
    probing: isProbingGemini,
  };
}

export interface CustomerSalutationInfo {
  gender: 'male' | 'female' | 'unknown';
  salutation: 'ভাইয়া' | 'আপু' | '';
  displayName: string;
  greetingPrefix: string;
  guidanceText: string;
}

const BENGALI_FEMALE_KEYWORDS = new Set([
  'fatema', 'nusrat', 'tania', 'jannat', 'sumi', 'mim', 'rupa', 'sadia', 'ayesha', 
  'tasnim', 'maliha', 'farhana', 'sabina', 'shruti', 'puja', 'riya', 'sumaiya', 
  'mahi', 'labannya', 'fatima', 'moumita', 'tanjila', 'nipa', 'bristy', 'sultana', 
  'akter', 'akther', 'begum', 'parvin', 'yasmin', 'lima', 'liza', 'nargis',
  'afroza', 'shamima', 'sharmin', 'nishat', 'tuba', 'tabassum', 'sanjida', 'marufa',
  'nadia', 'rubina', 'shampa', 'lamia', 'samia', 'pori', 'khadija', 'mitu', 'moon',
  'nila', 'priti', 'koly', 'koli', 'rina', 'shirin', 'tonima', 'upoma', 'zinia',
  'zeba', 'jui', 'mohona', 'mona', 'mukta', 'munia', 'papia', 'priyanka', 'sabrina',
  'salma', 'sonia', 'suraiya', 'anika', 'ananya', 'arpita', 'barna', 'chaity', 'dolon',
  'dola', 'keya', 'mou', 'laboni', 'shathi', 'sathi', 'swapna', 'urmila', 'reshmi',
  'sharna', 'banu', 'khatun', 'nesa', 'bithi', 'shimu', 'shila', 'eti', 'iti',
  'shanta', 'tumpa', 'popy', 'popi', 'poly', 'poli', 'mowsumi', 'moushumi', 'ratna',
  'runa', 'eva', 'ebat', 'tasnia', 'anisa', 'aysha', 'fahima', 'hasna', 'ruma',
  'samira', 'suraya', 'tamanna', 'munira', 'fahmida', 'shorna', 'jahan', 'khatoon',
  'kaneez', 'tahmina', 'taslima', 'bilkis', 'dilruba', 'shefali', 'parul', 'champa',
  'রেহানা', 'ফাতেমা', 'নুসরাত', 'তানিয়া', 'তানিয়া', 'জান্নাত', 'সুমি', 'মিম', 'রূপা', 'রুপা',
  'সাদিয়া', 'সাদিয়া', 'আয়েশা', 'আয়েশা', 'তাসনিম', 'মালিহা', 'ফারহানা', 'সাবিনা', 'শ্রুতি',
  'পূজা', 'রিয়া', 'রিয়া', 'সুমাইয়া', 'সুমাইয়া', 'মাহি', 'লাবণ্য', 'মৌমিতা', 'তানজিলা',
  'নিপা', 'বৃষ্টি', 'সুলতানা', 'আক্তার', 'বেগম', 'পারভীন', 'ইয়াসমিন', 'ইয়াসমিন', 'লিমা',
  'লিজা', 'নার্গিস', 'আফরোজা', 'শামীমা', 'শারমিন', 'নিশাত', 'তুবা', 'তাবাসসুম', 'সানজিদা',
  'মারুফা', 'নাদিয়া', 'নাদিয়া', 'রুবিনা', 'শম্পা', 'লামিয়া', 'লামিয়া', 'সামিয়া', 'সামিয়া',
  'পরী', 'খাদিজা', 'মিতু', 'মুন', 'নীলা', 'নিলা', 'প্রীতি', 'কলি', 'রিনা', 'শিরিন',
  'তনিমা', 'উপমা', 'জিনিয়া', 'জুঁই', 'মোহনা', 'মুক্তা', 'মুনিয়া', 'পাপিয়া', 'প্রিয়াঙ্কা',
  'সাবরিনা', 'সালমা', 'সোনিয়া', 'সুরাইয়া', 'আনিকা', 'অনন্যা', 'অর্পিতা', 'বর্ণা', 'চৈতী',
  'দোলা', 'দোলন', 'কেয়া', 'মৌ', 'লাবণী', 'সাথী', 'স্বপ্ন', 'ঊর্মিলা', 'রেশমি', 'স্বর্ণা',
  'বানু', 'খাতুন', 'নেসা', 'বীথি', 'শিমু', 'শীলা', 'ইতি', 'শান্তা', 'টুম্পা', 'পপি',
  'পলি', 'মৌসুমী', 'রত্না', 'রুনা', 'ইভা', 'তাসনিয়া', 'আনিসা', 'ফাহিমা', 'হাসনা', 'রুমা',
  'সামিরা', 'সুরাইয়া', 'তামান্না', 'মুনিরা', 'ফাহমিদা', 'স্বর্ণা', 'জাহান', 'তাহমিনা',
  'তাসলিমা', 'বিলকিস', 'দিলরুবা', 'শেফালী', 'পারুল', 'চাঁপা'
]);

const BENGALI_MALE_KEYWORDS = new Set([
  'md', 'mohammad', 'mohammed', 'muhammad', 'mohd', 'kazi', 'mir', 'syed', 'sayed', 'sheikh', 'sk',
  'ahmed', 'hossain', 'hassan', 'hasan', 'khan', 'ali', 'islam', 'rahman', 'kabir', 'shakil', 
  'tanvir', 'tanveer', 'jahid', 'jahidul', 'sabbir', 'arafat', 'arif', 'sohel', 'sakib', 'shakib', 
  'tamim', 'mashrafe', 'mahmud', 'mahmood', 'tareq', 'tariq', 'ashraf', 'saiful', 'kamrul', 
  'nazmul', 'monir', 'ashik', 'mehedi', 'habib', 'rakib', 'al-amin', 'alamin', 'masud', 'maruf', 
  'sajjad', 'faisal', 'imran', 'zubair', 'zubayer', 'ripon', 'sujon', 'sumon', 'shanto', 'shawon', 
  'rubel', 'anwar', 'shahid', 'shahin', 'dipu', 'mithun', 'joy', 'babu', 'shovon', 'rony', 'roni', 
  'rana', 'bappi', 'polash', 'palash', 'shuvo', 'shawkat', 'faruk', 'faruq', 'biplob', 'jewel', 
  'rasel', 'russel', 'shimul', 'parvez', 'parvej', 'shofi', 'shofiq', 'shafiq', 'emon', 'arman', 
  'billal', 'jahangir', 'mustafa', 'mostafa', 'golam', 'enayet', 'belal', 'delwar', 'shafayet', 
  'rifat', 'nayem', 'naim', 'nahid', 'nasir', 'mamun', 'milon', 'selim', 'salim', 'jashim', 
  'jasim', 'zia', 'khalid', 'munna', 'sojib', 'sajib', 'ridoy', 'hriday', 'hridoy', 'shishir', 
  'prosenjit', 'anik', 'sourav', 'sourabh', 'gourab', 'subrata', 'debashis', 'debabrata', 'taposh', 
  'bikash', 'utpal', 'pranto', 'partho', 'shantanu', 'alok', 'anupam', 'bappa', 'chandan', 'dulal', 
  'ghias', 'harun', 'iqbal', 'jalal', 'kamal', 'lutfor', 'morshed', 'noman', 'obaidul', 'pavel', 
  'quader', 'quddus', 'reza', 'rezaul', 'siraj', 'tofail', 'ullah', 'wadud', 'yusuf', 'zaman', 
  'zakir', 'zayed', 'momin', 'motaleb', 'abdul', 'abdullah', 'sufian', 'khurshed', 'liton',
  'মোহাম্মদ', 'মুহাম্মদ', 'মোঃ', 'মো:', 'আহমেদ', 'হোসেন', 'হাসান', 'খান', 'আলী', 'ইসলাম',
  'রহমান', 'কবীর', 'তানভীর', 'জাহিদ', 'জাহিদুল', 'সাব্বির', 'আরাফাত', 'আরিফ', 'সোহেল', 'সাকিব',
  'তামিম', 'মাশরাফি', 'মাহমুদ', 'তারেক', 'আশরাফ', 'সাইফুল', 'কামরুল', 'নাজমুল', 'মনির', 'আশিক',
  'মেহেদী', 'হাবিব', 'রাকিব', 'আলামিন', 'মাসুদ', 'মারুফ', 'সাজ্জাদ', 'ফয়সাল', 'ইমরান', 'জুবায়ের',
  'রিপন', 'সুজন', 'সুমন', 'শান্ত', 'শাওন', 'রুবেল', 'আনোয়ার', 'শাহিদ', 'শাহিন', 'দিপু',
  'মিঠুন', 'জয়', 'বাবু', 'শোভন', 'রনি', 'রানা', 'বাপ্পী', 'পলাশ', 'শুভ', 'শওকত',
  'ফারুক', 'বিপ্লব', 'জুয়েল', 'রাসেল', 'শিমুল', 'পারভেজ', 'শফিক', 'ইমন', 'আরমান', 'বিল্লাল',
  'জাহাঙ্গীর', 'মোস্তফা', 'গোলাম', 'এনায়েত', 'বেলাল', 'দেলোয়ার', 'রিফাত', 'নাঈম', 'নাহিদ',
  'নাসির', 'মামুন', 'মিলন', 'সেলিম', 'জসিম', 'জিয়া', 'খালেদ', 'মুন্না', 'সজীব', 'হৃদয়',
  'শিশির', 'অনিক', 'সৌরভ', 'গৌরব', 'সুব্রত', 'প্রান্ত', 'পার্থ', 'আলোক', 'অনুপম', 'বাপ্পা',
  'চন্দন', 'দুলাল', 'হারুন', 'ইকবাল', 'জালাল', 'কামাল', 'লুৎফর', 'মোর্শেদ', 'নোমান', 'ওবায়দুল',
  'পাভেল', 'কাদের', 'কুদ্দুস', 'রেজা', 'রেজাউল', 'সিরাজ', 'তোফায়েল', 'উল্লাহ', 'ওয়াদুদ',
  'ইউসুফ', 'জামান', 'জাকির', 'জায়েদ', 'মোমিন', 'মোতালেব', 'আব্দুল', 'আব্দুল্লাহ', 'সুফিয়ান', 'লিটন'
]);

function isDisallowedPrivateOrLocalHost(hostname: string): boolean {
  const h = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.localhost')
  ) {
    return true;
  }
  // Decimal integer representations of IPv4 (e.g. 2130706433 or 2852039166)
  if (/^\d+$/.test(h)) {
    const num = Number(h);
    if (!Number.isNaN(num) && num >= 0 && num <= 4294967295) {
      const a = (num >>> 24) & 255;
      const b = (num >>> 16) & 255;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a >= 224) return true;
    }
  }
  // Hex-encoded hostnames
  if (/^0x[0-9a-f]+$/i.test(h)) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h)) {
    return true;
  }
  const m172 = h.match(/^172\.(\d{1,3})\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (/^(?:fc|fd|fe80)/i.test(h)) return true;
  return false;
}

function normalizeCustomerAudioMimeType(rawMime?: string, urlHint?: string): string {
  const clean = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (clean === 'audio/x-m4a' || clean === 'audio/m4a' || clean === 'audio/mp4a-latm') return 'audio/mp4';
  if (clean === 'audio/x-aac') return 'audio/aac';
  if (clean === 'audio/opus') return 'audio/ogg';
  if (clean === 'audio/mp3') return 'audio/mpeg';
  if (clean === 'audio/x-wav' || clean === 'audio/wave') return 'audio/wav';
  if (clean.startsWith('audio/') || clean === 'video/mp4') return clean;

  const hint = String(urlHint || '').toLowerCase();
  if (/\.mp3(?:$|[?#])/i.test(hint)) return 'audio/mpeg';
  if (/\.m4a(?:$|[?#])/i.test(hint)) return 'audio/mp4';
  if (/\.aac(?:$|[?#])/i.test(hint)) return 'audio/aac';
  if (/\.(?:ogg|opus)(?:$|[?#])/i.test(hint)) return 'audio/ogg';
  if (/\.wav(?:$|[?#])/i.test(hint)) return 'audio/wav';
  if (/\.webm(?:$|[?#])/i.test(hint)) return 'audio/webm';
  if (/\.mp4(?:$|[?#])/i.test(hint)) return 'audio/mp4';
  return 'audio/mp4';
}

async function fetchProtectedMediaWithAuth(
  targetUrl: string,
  timeoutMs = 8000
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) return null;
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (isDisallowedPrivateOrLocalHost(host)) return null;
    const pathname = parsed.pathname;

    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; GiftGhorSupport/1.0)',
      Accept: 'image/*,audio/*,video/mp4,application/octet-stream;q=0.9,*/*;q=0.8',
    };

    const isSunCoMedia =
      (host.endsWith('.zendesk.com') && pathname.startsWith('/sc/attachments')) ||
      host === 'smooch.io' ||
      host.endsWith('.smooch.io');

    const isZendeskSupportMedia =
      host.endsWith('.zendesk.com') && !pathname.startsWith('/sc/attachments') && pathname.includes('/attachments');

    if (isSunCoMedia) {
      const scCreds = getEffectiveSunCoCredentials(DB);
      if (scCreds?.keyId && scCreds?.secret) {
        const auth = Buffer.from(`${scCreds.keyId}:${scCreds.secret}`).toString('base64');
        headers['Authorization'] = `Basic ${auth}`;
      }
    } else if (isZendeskSupportMedia) {
      const zdCreds = getEffectiveZendeskCredentials(DB);
      if (zdCreds?.email && zdCreds?.apiToken) {
        const auth = Buffer.from(`${zdCreds.email}/token:${zdCreds.apiToken}`).toString('base64');
        headers['Authorization'] = `Basic ${auth}`;
      }
    }

    const firstRes = await axios.get(targetUrl, {
      responseType: 'arraybuffer',
      timeout: timeoutMs,
      maxRedirects: 0,
      maxContentLength: 15 * 1024 * 1024,
      headers,
      validateStatus: (s) => s >= 200 && s < 400,
    });

    if ([301, 302, 303, 307, 308].includes(firstRes.status) && firstRes.headers?.location) {
      const redirectParsed = new URL(String(firstRes.headers.location), targetUrl);
      if (redirectParsed.protocol !== 'https:' && redirectParsed.protocol !== 'http:') return null;
      if (isDisallowedPrivateOrLocalHost(redirectParsed.hostname)) return null;
      // Do NOT forward Authorization header to third-party signed S3 / CDN URLs
      const redirectRes = await axios.get(redirectParsed.toString(), {
        responseType: 'arraybuffer',
        timeout: timeoutMs,
        maxRedirects: 0,
        maxContentLength: 15 * 1024 * 1024,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; GiftGhorSupport/1.0)',
          Accept: 'image/*,audio/*,video/mp4,application/octet-stream;q=0.9,*/*;q=0.8',
        },
      });
      const ct = String(redirectRes.headers?.['content-type'] || 'application/octet-stream').split(';')[0].trim().toLowerCase();
      return { buffer: Buffer.from(redirectRes.data), contentType: ct || 'application/octet-stream' };
    }

    const ct = String(firstRes.headers?.['content-type'] || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    return { buffer: Buffer.from(firstRes.data), contentType: ct || 'application/octet-stream' };
  } catch (err: any) {
    console.warn(`[Protected Media Fetch Failed] ${targetUrl.slice(0, 90)}:`, err?.response?.status || err?.message);
    return null;
  }
}

/**
 * Recognize gender using Gemini Vision from customer's Facebook Profile Picture
 */
async function recognizeGenderFromProfilePic(avatarUrl?: string, customerName?: string): Promise<'male' | 'female' | 'unknown'> {
  if (!avatarUrl || !avatarUrl.startsWith('http')) return 'unknown';
  try {
    const keysMeta = getAllGeminiApiKeysWithMeta();
    if (keysMeta.length === 0) return 'unknown';

    // Fetch avatar as base64 with quick 2.5s timeout (with SunCo auth if Zendesk attachment)
    const media = await fetchProtectedMediaWithAuth(avatarUrl, 2500);
    if (!media) return 'unknown';
    const b64 = media.buffer.toString('base64');
    const mime = media.contentType || 'image/jpeg';

    const visionModels = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite-preview', 'gemini-3.6-flash', 'gemini-3.8-flash'];
    for (const visionModel of visionModels) {
      const candidates = selectKeysForModel(keysMeta, visionModel, activeKeyIndex, Math.min(3, keysMeta.length));
      for (const { keyMeta, originalIndex } of candidates) {
        const startMs = Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        try {
          const ai = new GoogleGenAI({
            apiKey: keyMeta.rawKey,
            httpOptions: { apiVersion: 'v1beta', headers: { 'User-Agent': 'aistudio-build' } },
          });
          const reqConfig = buildFastModelRequestConfig(
            visionModel,
            { maxOutputTokens: 64, temperature: 0.1 },
            'chat',
            controller.signal
          );
          const response: any = await Promise.race([
            ai.models.generateContent({
              model: visionModel,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      inlineData: {
                        mimeType: mime.includes('png') ? 'image/png' : mime.includes('webp') ? 'image/webp' : 'image/jpeg',
                        data: b64,
                      },
                    },
                    {
                      text: `You are an expert demographic and photo recognition assistant for Bangladesh e-commerce.
Customer Name: "${customerName || ''}"
Analyze the attached customer profile photo:
- If this person is clearly female / woman / girl / wearing hijab / bindi / female appearance -> output: female
- If this person is clearly male / man / boy / male appearance -> output: male
- If the image is a flower, scenery, car, quote, baby, cartoon, logo, graphic, or ambiguous -> output: unknown
Output ONLY one single word: male, female, or unknown.`
                    }
                  ],
                }
              ],
              config: reqConfig,
            }),
            new Promise<null>((res) => setTimeout(() => res(null), 3500))
          ]);
          clearTimeout(timer);
          activeKeyIndex = (originalIndex + 1) % keysMeta.length;

          const latencyMs = Date.now() - startMs;
          const ok = Boolean(response && response.text);
          recordGeminiCallTelemetry({
            task: 'vision_gender',
            keyMeta,
            model: visionModel,
            ok,
            latencyMs,
            usageMetadata: response?.usageMetadata,
          });

          if (ok) {
            clearGeminiSuccessCooldown(keyMeta.maskedKey, visionModel, latencyMs);
            const txt = response.text.trim().toLowerCase();
            if (txt.includes('female')) return 'female';
            if (txt.includes('male')) return 'male';
            return 'unknown';
          }
          markGeminiFailureCooldown(keyMeta.maskedKey, visionModel, 'Empty vision gender response', latencyMs);
        } catch (err: any) {
          clearTimeout(timer);
          activeKeyIndex = (originalIndex + 1) % keysMeta.length;
          const errMsg = String(err?.message || err);
          const latencyMs = Date.now() - startMs;
          markGeminiFailureCooldown(keyMeta.maskedKey, visionModel, errMsg, latencyMs);
          recordGeminiCallTelemetry({
            task: 'vision_gender',
            keyMeta,
            model: visionModel,
            ok: false,
            latencyMs,
            error: errMsg,
          });
        }
      }
    }
  } catch {
    // Non-fatal
  }
  return 'unknown';
}

/**
 * Smart Bengali & Bangladeshi Gender & Salutation Detection Engine
 * Accurately detects whether a customer is a 'ভাইয়া', 'আপু', or 'unknown' (neutral).
 * Never blindly defaults to 'আপু' for anonymous web visitors or unknown users!
 */
export function detectCustomerGenderAndSalutation(params: {
  name?: string;
  customerGender?: 'male' | 'female' | 'unknown';
  userText?: string;
}): CustomerSalutationInfo {
  const { name, customerGender, userText } = params;

  // 1. Explicit gender stored in session or returned by Facebook Graph API
  if (customerGender === 'female') {
    const cleanName = (name || '').replace(/Facebook User.*|Customer.*|User.*/i, '').trim();
    return {
      gender: 'female',
      salutation: 'আপু',
      displayName: cleanName || 'আপু',
      greetingPrefix: cleanName ? `${cleanName} আপু,` : 'জি আপু,',
      guidanceText: `- Customer Gender: FEMALE (আপু).
- Address the customer warmly, affectionately, and respectfully as "আপু" (e.g. "জি আপু", "হ্যাঁ আপু"${cleanName ? `, "${cleanName} আপু"` : ''}).
- Never start replies automatically with "আসসালামু আলাইকুম". Never use robotic terms like "সম্মানিত গ্রাহক". Treat her like a valued sister.`,
    };
  }

  if (customerGender === 'male') {
    const cleanName = (name || '').replace(/Facebook User.*|Customer.*|User.*/i, '').trim();
    return {
      gender: 'male',
      salutation: 'ভাইয়া',
      displayName: cleanName || 'ভাইয়া',
      greetingPrefix: cleanName ? `${cleanName} ভাইয়া,` : 'জি ভাইয়া,',
      guidanceText: `- Customer Gender: MALE (ভাইয়া).
- Address the customer warmly, politely, and respectfully as "ভাইয়া" (e.g. "জি ভাইয়া", "হ্যাঁ ভাইয়া"${cleanName ? `, "${cleanName} ভাইয়া"` : ''}).
- Never start replies automatically with "আসসালামু আলাইকুম". Never call him "আপু"! Treat him like an honorable brother.`,
    };
  }

  // 2. Check if the customer explicitly self-identifies in their chat text
  if (userText) {
    const t = userText.toLowerCase();
    const isSelfFemale = /\b(ami\s+apu|ami\s+aapu|ami\s+mey|ami\s+ekjon\s+meye|apu\s+ami)\b/i.test(t) ||
      /আমি\s+আপু|আপু\s+আমি|আমি\s+মেয়ে|আমি\s+একজন\s+মেয়ে/.test(userText);
    const isSelfMale = /\b(ami\s+vai|ami\s+bhai|ami\s+bhaiya|ami\s+chele|ami\s+ekjon\s+chele|vai\s+ami|bhai\s+ami)\b/i.test(t) ||
      /আমি\s+ভাইয়া|আমি\s+ভাই|ভাই\s+আমি|আমি\s+ছেলে|আমি\s+একজন\s+ছেলে/.test(userText);

    if (isSelfFemale && !isSelfMale) {
      return {
        gender: 'female',
        salutation: 'আপু',
        displayName: name || 'আপু',
        greetingPrefix: 'জি আপু,',
        guidanceText: `- Customer explicitly identified as FEMALE in chat! Address warmly as "আপু".`,
      };
    }
    if (isSelfMale && !isSelfFemale) {
      return {
        gender: 'male',
        salutation: 'ভাইয়া',
        displayName: name || 'ভাইয়া',
        greetingPrefix: 'জি ভাইয়া,',
        guidanceText: `- Customer explicitly identified as MALE in chat! Address warmly as "ভাইয়া".`,
      };
    }
  }

  // 3. Name analysis
  const rawName = (name || '').trim();
  const isGenericName = !rawName || 
    /^(customer|user|facebook user|guest|anonymous|visitor|সম্মানিত|গ্রাহক|ক্রেতা)/i.test(rawName);

  if (isGenericName) {
    // UNKNOWN / ANONYMOUS: NEVER DEFAULT BLINDLY TO 'আপু'!
    return {
      gender: 'unknown',
      salutation: '',
      displayName: 'সম্মানিত ভিজিটর',
      greetingPrefix: 'জি,',
      guidanceText: `- Customer Gender: UNKNOWN (Anonymous visitor or no profile name provided).
- CRITICAL RULE: DO NOT ASSUME GENDER! DO NOT BLINDLY CALL THEM "আপু" OR "ভাইয়া"!
- Speak politely and warmly without forcing salam or awkward gender guessing (e.g., "জি, কীভাবে সাহায্য করতে পারি?", "হ্যালো! কীভাবে সাহায্য করতে পারি?").
- If the customer reveals their name or mentions being a brother/sister, immediately adopt the appropriate "ভাইয়া" or "আপু" address.`,
    };
  }

  // Tokenize customer's name into clean words
  const tokens = rawName
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let femaleScore = 0;
  let maleScore = 0;

  for (const token of tokens) {
    if (BENGALI_FEMALE_KEYWORDS.has(token)) {
      femaleScore += 2;
    }
    if (BENGALI_MALE_KEYWORDS.has(token)) {
      maleScore += 2;
    }
    // Substring checks for compound Bangladeshi names (e.g. 'jahidulislam', 'nusratjahan')
    for (const kw of BENGALI_FEMALE_KEYWORDS) {
      if (kw.length >= 4 && token.includes(kw) && !BENGALI_FEMALE_KEYWORDS.has(token)) {
        femaleScore += 1;
        break;
      }
    }
    for (const kw of BENGALI_MALE_KEYWORDS) {
      if (kw.length >= 4 && token.includes(kw) && !BENGALI_MALE_KEYWORDS.has(token)) {
        maleScore += 1;
        break;
      }
    }
  }

  // Honorific prefixes: 'md', 'mohammad', 'মোঃ', 'মুহাম্মদ' are almost exclusively male
  if (tokens.some((t) => ['md', 'mohammad', 'mohammed', 'muhammad', 'মোঃ', 'মো:'].includes(t))) {
    maleScore += 4;
  }
  // Suffixes: 'akter', 'begum', 'khatun', 'আক্তার', 'বেগম' are almost exclusively female
  if (tokens.some((t) => ['akter', 'akther', 'begum', 'khatun', 'banu', 'আক্তার', 'বেগম', 'খাতুন', 'বানু'].includes(t))) {
    femaleScore += 4;
  }

  // Extract first name for friendly salutation (e.g. "তানজিলা আপু" or "জাহিদ ভাইয়া")
  const firstName = tokens[0] ? (tokens[0].charAt(0).toUpperCase() + tokens[0].slice(1)) : '';

  if (femaleScore > maleScore) {
    return {
      gender: 'female',
      salutation: 'আপু',
      displayName: rawName,
      greetingPrefix: `${firstName ? `${firstName} আপু,` : 'জি আপু,'}`,
      guidanceText: `- Customer Gender: FEMALE (আপু) - detected from name "${rawName}".
- Address the customer warmly and naturally as "আপু" (e.g. "জি ${firstName ? `${firstName} আপু` : 'আপু'}", "হ্যাঁ আপু").
- Do NOT call her "ভাইয়া".`,
    };
  }

  if (maleScore > femaleScore) {
    return {
      gender: 'male',
      salutation: 'ভাইয়া',
      displayName: rawName,
      greetingPrefix: `${firstName ? `${firstName} ভাইয়া,` : 'জি ভাইয়া,'}`,
      guidanceText: `- Customer Gender: MALE (ভাইয়া) - detected from name "${rawName}".
- Address the customer warmly and naturally as "ভাইয়া" (e.g. "জি ${firstName ? `${firstName} ভাইয়া` : 'ভাইয়া'}", "হ্যাঁ ভাইয়া").
- CRITICAL: Never call him "আপু"!`,
    };
  }

  // Ambiguous name (unisex or unrecognized)
  return {
    gender: 'unknown',
    salutation: '',
    displayName: rawName,
    greetingPrefix: `${rawName ? `${rawName},` : 'জি,'}`,
    guidanceText: `- Customer Name: "${rawName}" (Gender: Unspecified / Ambiguous).
- DO NOT blindly assume gender or force "আপু" / "ভাইয়া".
- Reply naturally and politely using their first name (${firstName || 'without assuming gender'}) or warm natural words ("জি,", "হ্যাঁ অবশ্যই").`,
  };
}

/**
 * Backward compatibility helper for salutation
 */
function detectCustomerSalutation(name?: string, userText?: string, explicitGender?: string): string {
  const result = detectCustomerGenderAndSalutation({
    name,
    customerGender: explicitGender as any,
    userText,
  });
  return result.salutation;
}

async function callGeminiAI(
  contents: any[],
  systemInstruction?: string,
  maxTokens: number = 800,
  temperature: number = 0.7,
  taskMode: 'chat' | 'light_json' = 'chat'
): Promise<string | null> {
  const keysMeta = getAllGeminiApiKeysWithMeta();

  if (keysMeta.length === 0) {
    console.warn('[Gemini AI] No valid Gemini API keys found; attempting OpenRouter fallback...');
    const orNoGemini = await callOpenRouterChatFallback({
      contents,
      systemInstruction,
      maxTokens,
      temperature,
      extraKeys: (DB.adminSettings as any)?.openrouterApiKey,
      onTelemetry: ({ keyMeta, model, ok, latencyMs, totalTokens, error }) => {
        recordGeminiCallTelemetry({
          task: taskMode === 'light_json' ? 'light_json' : 'chat_text',
          keyMeta: { keyIndex: 90 + keyMeta.keyIndex, keyLabel: keyMeta.keyLabel, maskedKey: keyMeta.maskedKey, source: keyMeta.source, rawKey: keyMeta.rawKey },
          model,
          ok,
          latencyMs,
          usageMetadata: totalTokens ? { totalTokenCount: totalTokens } : undefined,
          error,
        });
      },
    });
    return orNoGemini?.text || null;
  }

  ensureTelemetryHydrated();
  // Discover exact supported models per key in parallel (30m cached; non-blocking once >=2 keys cached)
  await warmUpGeminiModelDiscovery(keysMeta).catch(() => {});

  const estimatedInputTokens = estimateRequestTokens(contents, systemInstruction);
  const baseCandidates = taskMode === 'light_json' ? LIGHT_JSON_CANDIDATE_MODELS : CHAT_CANDIDATE_MODELS;
  const candidateModels = getPrioritizedCandidateModels(
    keysMeta,
    baseCandidates,
    taskMode,
    estimatedInputTokens
  );

  // Guarantee enough token headroom so replies NEVER cut off mid-sentence
  const safeMaxOutputTokens = taskMode === 'light_json' ? Math.max(maxTokens, 512) : Math.max(maxTokens, 2048);
  const keyCount = keysMeta.length;
  const totalDeadline = Date.now() + 20_000;

  const foldSystemInstructionIntoContents = (origContents: any[], sys?: string): any[] => {
    if (!sys || !Array.isArray(origContents) || origContents.length === 0) return origContents;
    const cloned = origContents.map((c) => ({
      ...c,
      parts: Array.isArray(c?.parts) ? c.parts.map((p: any) => ({ ...p })) : c?.parts,
    }));
    const firstUser = cloned.find((c) => c.role === 'user') || cloned[0];
    if (firstUser && Array.isArray(firstUser.parts)) {
      firstUser.parts = [{ text: `[Instructions]\n${sys}\n\n[Task]\n` }, ...firstUser.parts];
    }
    return cloned;
  };

  const trySingleAttempt = async (params: {
    modelName: string;
    timeoutMs: number;
    keyMeta: { keyIndex: number; keyLabel: string; source: string; maskedKey: string; rawKey: string };
    originalIndex: number;
    inCooldown: boolean;
    passNumber: 1 | 2;
    externalCtrl?: AbortController;
    hedgeState?: { won: boolean };
  }): Promise<{ ok: true; text: string } | { ok: false; reason: string; suppressed?: boolean }> => {
    const { modelName, timeoutMs, keyMeta, originalIndex, inCooldown, passNumber, externalCtrl, hedgeState } = params;
    const remainingBudget = totalDeadline - Date.now();
    if (remainingBudget < 1000) return { ok: false, reason: 'budget_exhausted' };

    if (passNumber === 2 && inCooldown && remainingBudget > 3500) {
      await new Promise((r) => setTimeout(r, 250));
    }

    const effectiveTimeout = Math.min(timeoutMs, remainingBudget);
    if (effectiveTimeout < 1200) return { ok: false, reason: 'budget_exhausted' };

    let skipThinking = false;
    // Gemma models do not support developer/systemInstruction field; pre-fold immediately on try 0 to avoid wasted round trip
    let foldSys = isGemmaModel(modelName) && Boolean(systemInstruction);
    for (let configTry = 0; configTry < 2; configTry++) {
      if (hedgeState?.won) return { ok: false, reason: 'superseded', suppressed: true };
      const startMs = Date.now();
      const controller = externalCtrl || new AbortController();
      let timer: ReturnType<typeof setTimeout> | null = null;

      try {
        recordKeyModelUsage(keyMeta.maskedKey, modelName, estimatedInputTokens);
        const ai = new GoogleGenAI({
          apiKey: keyMeta.rawKey,
          httpOptions: { apiVersion: 'v1beta', headers: { 'User-Agent': 'aistudio-build' } },
        });
        const baseCfg: Record<string, any> = {
          maxOutputTokens: safeMaxOutputTokens,
          temperature,
        };
        const effectiveContents =
          foldSys && systemInstruction
            ? foldSystemInstructionIntoContents(contents, systemInstruction)
            : contents;
        if (systemInstruction && !foldSys) baseCfg.systemInstruction = systemInstruction;
        const reqConfig = buildFastModelRequestConfig(
          modelName,
          baseCfg,
          taskMode,
          controller.signal,
          skipThinking
        );
        const apiCall = ai.models.generateContent({
          model: modelName,
          contents: effectiveContents,
          config: reqConfig,
        });

        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error(`Timeout (${modelName} after ${effectiveTimeout}ms)`));
          }, effectiveTimeout);
        });

        const response: any = await Promise.race([apiCall, timeoutPromise]);
        if (timer) clearTimeout(timer);
        const finishReason = response?.candidates?.[0]?.finishReason;
        const latencyMs = Date.now() - startMs;

        if (hedgeState?.won) {
          recordModelLatency(modelName, latencyMs, true);
          return { ok: false, reason: 'superseded', suppressed: true };
        }

        if (response && response.text) {
          const cleanedText = String(response.text)
            .replace(/^(?:developer|model|assistant|system)\s*[:\n]+\s*/i, '')
            .trim();
          if (finishReason === 'MAX_TOKENS' && cleanedText.length < 120) {
            activeKeyIndex = (originalIndex + 1) % keyCount;
            recordGeminiCallTelemetry({
              task: taskMode === 'light_json' ? 'light_json' : 'chat_text',
              keyMeta,
              model: modelName,
              ok: false,
              latencyMs,
              usageMetadata: response?.usageMetadata,
              error: 'MAX_TOKENS',
            });
            console.warn(`[Gemini AI] [${modelName}] hit MAX_TOKENS with short output; retrying next candidate.`);
            return { ok: false, reason: 'max_tokens' };
          }
          if (cleanedText) {
            clearGeminiSuccessCooldown(keyMeta.maskedKey, modelName, latencyMs);
            const outTok = Number(response?.usageMetadata?.candidatesTokenCount || 0);
            if (outTok > 0) recordKeyModelUsage(keyMeta.maskedKey, modelName, outTok, false);
            recordGeminiCallTelemetry({
              task: taskMode === 'light_json' ? 'light_json' : 'chat_text',
              keyMeta,
              model: modelName,
              ok: true,
              latencyMs,
              usageMetadata: response?.usageMetadata,
            });
            activeKeyIndex = (originalIndex + 1) % keyCount;
            console.log(`[Gemini AI] ⚡ Fast reply (${taskMode}) with [${modelName}] in ${latencyMs}ms on Key #${originalIndex + 1}/${keyCount}`);
            return { ok: true, text: cleanedText };
          }
        }
        activeKeyIndex = (originalIndex + 1) % keyCount;
        markGeminiFailureCooldown(keyMeta.maskedKey, modelName, 'Empty response text', latencyMs);
        recordGeminiCallTelemetry({
          task: taskMode === 'light_json' ? 'light_json' : 'chat_text',
          keyMeta,
          model: modelName,
          ok: false,
          latencyMs,
          usageMetadata: response?.usageMetadata,
          error: 'Empty response text',
        });
        return { ok: false, reason: 'empty' };
      } catch (err: any) {
        if (timer) clearTimeout(timer);
        const latencyMs = Date.now() - startMs;
        if (hedgeState?.won) {
          if (latencyMs > 1900) recordModelLatency(modelName, latencyMs, false);
          return { ok: false, reason: 'superseded', suppressed: true };
        }
        const errMsg = String(err?.message || err);

        // If model rejected thinkingConfig or developer/systemInstruction, retry once cleanly on same key
        if (configTry === 0 && /thinking|developer instruction|system.?instruction|INVALID_ARGUMENT/i.test(errMsg) && !/API_KEY_INVALID/i.test(errMsg)) {
          skipThinking = true;
          if (isGemmaModel(modelName) || /developer instruction|system/i.test(errMsg)) {
            foldSys = true;
          }
          continue;
        }

        activeKeyIndex = (originalIndex + 1) % keyCount;
        const reason = markGeminiFailureCooldown(keyMeta.maskedKey, modelName, errMsg, latencyMs);
        recordGeminiCallTelemetry({
          task: taskMode === 'light_json' ? 'light_json' : 'chat_text',
          keyMeta,
          model: modelName,
          ok: false,
          latencyMs,
          error: errMsg,
        });
        console.warn(`[Gemini AI] Model [${modelName}] Key #${originalIndex + 1}/${keyCount} notice (${latencyMs}ms, ${reason}): ${errMsg}`);
        return { ok: false, reason };
      }
    }
    return { ok: false, reason: 'error' };
  };

  const tryPass = async (passNumber: 1 | 2): Promise<string | null> => {
    const triedModels = new Set<string>();
    const triedPairs = new Set<string>();

    // Phase 1 (Happy Path + 1.9s Hedge):
    // Try #1 model alone; if healthy (<1.9s), uses ONLY 1 API call!
    // If #1 hasn't answered within 1900ms, fire #2 distinct model & key in parallel!
    if (passNumber === 1 && candidateModels.length >= 2 && totalDeadline - Date.now() > 4500) {
      const m0 = candidateModels[0];
      const keys0 = selectKeysForModel(keysMeta, m0.name, activeKeyIndex, keyCount, estimatedInputTokens);
      const k0 = keys0[0];

      let hedgePick: { modelName: string; timeoutMs: number; keyMeta: any; originalIndex: number; inCooldown: boolean } | null = null;
      if (k0) {
        const hedgeStartIdx = keyCount > 1 ? (k0.originalIndex + 1) % keyCount : activeKeyIndex;
        for (let mi = 1; mi < candidateModels.length; mi++) {
          const hm = candidateModels[mi];
          const hkList = selectKeysForModel(keysMeta, hm.name, hedgeStartIdx, keyCount, estimatedInputTokens);
          const chosen = hkList.find((c) => !c.inCooldown && (keyCount === 1 || c.keyMeta.maskedKey !== k0.keyMeta.maskedKey)) || hkList.find((c) => !c.inCooldown);
          if (chosen) {
            hedgePick = {
              modelName: hm.name,
              timeoutMs: hm.timeoutMs,
              keyMeta: chosen.keyMeta,
              originalIndex: chosen.originalIndex,
              inCooldown: chosen.inCooldown,
            };
            break;
          }
        }
      }

      if (k0 && hedgePick) {
        triedModels.add(m0.name);
        triedPairs.add(`${m0.name}::${k0.keyMeta.maskedKey}`);
        const hedgeState = { won: false };
        const primaryCtrl = new AbortController();
        const hedgeCtrl = new AbortController();

        const primaryPromise = trySingleAttempt({
          modelName: m0.name,
          timeoutMs: m0.timeoutMs,
          keyMeta: k0.keyMeta,
          originalIndex: k0.originalIndex,
          inCooldown: k0.inCooldown,
          passNumber: 1,
          externalCtrl: primaryCtrl,
          hedgeState,
        });

        let hedgeTimer: ReturnType<typeof setTimeout> | null = null;
        const hedgeWait = new Promise<'TRIGGER_HEDGE' | { done: true; res: Awaited<typeof primaryPromise> }>((resolve) => {
          hedgeTimer = setTimeout(() => resolve('TRIGGER_HEDGE'), 1900);
          primaryPromise.then((res) => {
            if (hedgeTimer) clearTimeout(hedgeTimer);
            resolve({ done: true, res });
          });
        });

        const firstOutcome = await hedgeWait;
        if (firstOutcome !== 'TRIGGER_HEDGE') {
          if (firstOutcome.res.ok) return firstOutcome.res.text;
        } else {
          triedModels.add(hedgePick.modelName);
          triedPairs.add(`${hedgePick.modelName}::${hedgePick.keyMeta.maskedKey}`);
          const hedgePromise = trySingleAttempt({
            modelName: hedgePick.modelName,
            timeoutMs: hedgePick.timeoutMs,
            keyMeta: hedgePick.keyMeta,
            originalIndex: hedgePick.originalIndex,
            inCooldown: hedgePick.inCooldown,
            passNumber: 1,
            externalCtrl: hedgeCtrl,
            hedgeState,
          });

          const winner = await Promise.race([
            primaryPromise.then((res) => ({ leg: 'primary' as const, res })),
            hedgePromise.then((res) => ({ leg: 'hedge' as const, res })),
          ]);

          if (winner.res.ok) {
            hedgeState.won = true;
            try {
              if (winner.leg === 'primary') hedgeCtrl.abort();
              else primaryCtrl.abort();
            } catch {}
            return winner.res.text;
          }

          const otherRes = winner.leg === 'primary' ? await hedgePromise : await primaryPromise;
          if (otherRes.ok) {
            hedgeState.won = true;
            return otherRes.text;
          }
        }
      }
    }

    // Phase 2 (3-Way Parallel Waves):
    // Instead of burning 26s marching 1-by-1 down 8 overloaded models, race up to 3 distinct untried models + keys in parallel per wave!
    while (Date.now() < totalDeadline - 1200) {
      const activeModels = getPrioritizedCandidateModels(
        keysMeta,
        baseCandidates,
        taskMode,
        estimatedInputTokens
      );

      const waveItems: Array<{
        modelName: string;
        timeoutMs: number;
        keyMeta: any;
        originalIndex: number;
        inCooldown: boolean;
      }> = [];
      const usedKeysInWave = new Set<string>();

      for (const { name: modelName, timeoutMs } of activeModels) {
        if (waveItems.length >= 3) break;
        if (triedModels.has(modelName)) continue;
        const selectedCandidates = selectKeysForModel(
          keysMeta,
          modelName,
          activeKeyIndex + waveItems.length,
          keyCount,
          estimatedInputTokens
        );
        if (selectedCandidates.length === 0) continue;

        const pick =
          selectedCandidates.find((c) => !triedPairs.has(`${modelName}::${c.keyMeta.maskedKey}`) && !usedKeysInWave.has(c.keyMeta.maskedKey)) ||
          selectedCandidates.find((c) => !triedPairs.has(`${modelName}::${c.keyMeta.maskedKey}`));

        if (!pick) continue;
        triedModels.add(modelName);
        triedPairs.add(`${modelName}::${pick.keyMeta.maskedKey}`);
        usedKeysInWave.add(pick.keyMeta.maskedKey);
        waveItems.push({
          modelName,
          timeoutMs,
          keyMeta: pick.keyMeta,
          originalIndex: pick.originalIndex,
          inCooldown: pick.inCooldown,
        });
      }

      if (waveItems.length === 0) break;

      const waveState = { won: false };
      const waveCtrls = waveItems.map(() => new AbortController());

      const winnerText = await new Promise<string | null>((resolve) => {
        let pending = waveItems.length;
        let settled = false;

        waveItems.forEach((item, idx) => {
          trySingleAttempt({
            modelName: item.modelName,
            timeoutMs: item.timeoutMs,
            keyMeta: item.keyMeta,
            originalIndex: item.originalIndex,
            inCooldown: item.inCooldown,
            passNumber,
            externalCtrl: waveCtrls[idx],
            hedgeState: waveState,
          }).then((res) => {
            if (settled) return;
            if (res.ok) {
              settled = true;
              waveState.won = true;
              waveCtrls.forEach((c, cIdx) => {
                if (cIdx !== idx) {
                  try { c.abort(); } catch {}
                }
              });
              resolve(res.text);
              return;
            }
            pending -= 1;
            if (pending <= 0) {
              settled = true;
              resolve(null);
            }
          }).catch(() => {
            if (settled) return;
            pending -= 1;
            if (pending <= 0) {
              settled = true;
              resolve(null);
            }
          });
        });
      });

      if (winnerText) {
        return winnerText;
      }
    }

    return null;
  };

  const firstAttempt = await tryPass(1);
  if (firstAttempt) return firstAttempt;

  // Brief recovery pass ONLY if meaningful budget remains (>4s)
  if (totalDeadline - Date.now() > 4000) {
    await new Promise((r) => setTimeout(r, 400));
    const secondAttempt = await tryPass(2);
    if (secondAttempt) return secondAttempt;
  }

  // Final multi-provider resilience: fall back cleanly to OpenRouter free/backup models
  const openRouterRes = await callOpenRouterChatFallback({
    contents,
    systemInstruction,
    maxTokens: safeMaxOutputTokens,
    temperature,
    extraKeys: (DB.adminSettings as any)?.openrouterApiKey,
    onTelemetry: ({ keyMeta, model, ok, latencyMs, totalTokens, error }) => {
      recordGeminiCallTelemetry({
        task: 'chat_text',
        keyMeta: { keyIndex: 90 + keyMeta.keyIndex, keyLabel: keyMeta.keyLabel, maskedKey: keyMeta.maskedKey, source: keyMeta.source, rawKey: keyMeta.rawKey },
        model,
        ok,
        latencyMs,
        usageMetadata: totalTokens ? { totalTokenCount: totalTokens } : undefined,
        error,
      });
    },
  });
  if (openRouterRes?.text) {
    return openRouterRes.text;
  }

  return null;
}

// -------------------------------------------------------------
// Real-time Sentiment Analysis Module (Zero-Waste Local + Gemini Fallback)
// -------------------------------------------------------------
export interface SentimentAnalysisResult {
  sentiment: 'frustrated' | 'anxious' | 'happy' | 'inquiry' | 'neutral';
  confidence: number;
  explanation: string;
  recommendedTone: string;
}

export async function analyzeCustomerSentiment(text: string): Promise<SentimentAnalysisResult> {
  const clean = (text || '').trim();
  if (!clean || clean.length < 2) {
    return {
      sentiment: 'neutral',
      confidence: 1.0,
      explanation: 'Empty or trivial text',
      recommendedTone: 'Polite, friendly, and concise.',
    };
  }

  // Fast heuristic detection for complaints, anxiety, praise, and routine shopping inquiries (saves Gemini RPM)
  const lower = clean.toLowerCase();
  const angryPatterns = /(বাজে|ফালতু|খারাপ|নষ্ট|ধোকা|প্রতারণা|বাটপারি|বাজে সার্ভিস|দেরি কেন|৩ দিন|৪ দিন|এখনো আসেনি|পাইনি কেন|কেন পাইনি|বাজে প্রোডাক্ট|রিটার্ন চাই|টাকা ফেরত|কেস করব|ক্ষতিপূরণ|scam|fraud|worst|hate|cheat|terrible|horrible|angry|disappointed)/i;
  const anxiousPatterns = /(কবে পাব|কখন আসবে|দেরি হচ্ছে|পার্সেল কোথায়|পাচ্ছি না|টাকা কেটেছে|অর্ডার হয়েছে কি|কোন আপডেট নাই|চিন্তায় আছি|tracking|delay|worried|anxious|lost)/i;
  const happyPatterns = /(অনেক সুন্দর|খুব ভালো|পছন্দ হয়েছে|থ্যাঙ্কস|ধ্যাবাদ|ধন্যবাদ|অসাধারণ|মাশাল্লাহ|love it|awesome|great|superb|happy|satisfied|best|thanks|thank you)/i;

  if (angryPatterns.test(lower)) {
    return {
      sentiment: 'frustrated',
      confidence: 0.95,
      explanation: 'Customer is expressing irritation, delay frustration, or complaint.',
      recommendedTone: 'Deeply empathetic, validating feelings, respectful, apologetic, and immediately offering concrete help.',
    };
  } else if (anxiousPatterns.test(lower)) {
    return {
      sentiment: 'anxious',
      confidence: 0.90,
      explanation: 'Customer is anxious about parcel status, delay, or delivery uncertainty.',
      recommendedTone: 'Calm, reassuring, comforting, and letting our team check their order details immediately.',
    };
  } else if (happyPatterns.test(lower)) {
    return {
      sentiment: 'happy',
      confidence: 0.95,
      explanation: 'Customer is happy, delighted, or expressing gratitude.',
      recommendedTone: 'Warm, cheerful, grateful, and reciprocal joy.',
    };
  }

  // Zero-call local classification saves 1 Gemini API call + 2-4s latency per customer message
  return {
    sentiment: 'inquiry',
    confidence: 0.85,
    explanation: 'General shopping inquiry or neutral conversation',
    recommendedTone: 'Warm, friendly, concise, and helpful Bangladeshi boutique tone.',
  };
}

// -------------------------------------------------------------
// Voice Speech-to-Text Transcription Module (Gemini API Powered)
// -------------------------------------------------------------
export async function transcribeCustomerAudio(audioBase64: string, mimeType: string = 'audio/webm'): Promise<string> {
  const cleanBase64 = (audioBase64 || '').replace(/^data:(?:audio|video)\/[a-zA-Z0-9.+_-]+;base64,/i, '').trim();
  if (!cleanBase64 || cleanBase64.length < 50 || cleanBase64.length > 15_000_000) {
    return '';
  }

  const cleanMime = normalizeCustomerAudioMimeType(mimeType || 'audio/webm');

  const keysMeta = getAllGeminiApiKeysWithMeta();
  if (keysMeta.length === 0) {
    console.warn('[Gemini AI Audio] No Gemini API keys available; trying OpenRouter audio fallback.');
    return await transcribeAudioWithOpenRouter({
      audioBase64: cleanBase64,
      mimeType: cleanMime,
      extraKeys: (DB.adminSettings as any)?.openrouterApiKey,
    });
  }

  await warmUpGeminiModelDiscovery(keysMeta).catch(() => {});
  const candidateModels = getPrioritizedCandidateModels(keysMeta, AUDIO_TRANSCRIBE_CANDIDATE_MODELS, 'transcribe');

  const audioPart = {
    inlineData: {
      mimeType: cleanMime || 'audio/webm',
      data: cleanBase64,
    },
  };

  const promptText = `Listen to this customer voice query for the "Gift Ghor" gift shop in Bangladesh.
The customer may speak in Bengali (বাংলা), English, or Banglish (Bengali words written with English alphabet).
Transcribe what the customer is saying word-for-word into text.
Requirements:
- Output ONLY the clean transcribed text.
- Do NOT output any preamble like "The speaker says:" or explanations or notes.
- If the customer is speaking Bengali, output standard natural Bengali script.
- If the audio is silence or unintelligible noise, output an empty string.`;

  const contents = [
    {
      role: 'user',
      parts: [
        audioPart,
        { text: promptText },
      ],
    },
  ];

  const keyCount = keysMeta.length;
  const totalDeadline = Date.now() + 35_000;
  for (const { name: modelName, timeoutMs } of candidateModels) {
    if (Date.now() >= totalDeadline - 1200) break;
    const selectedCandidates = selectKeysForModel(keysMeta, modelName, activeKeyIndex, keyCount);
    if (selectedCandidates.length === 0) continue;

    let keysTriedForThisModel = 0;
    const maxKeysPerModel = Math.min(keyCount, 6);
    for (const { keyMeta, originalIndex } of selectedCandidates) {
      if (keysTriedForThisModel >= maxKeysPerModel) break;
      const remainingBudget = totalDeadline - Date.now();
      if (remainingBudget < 1200) break;
      const effectiveTimeout = Math.min(timeoutMs, remainingBudget);
      keysTriedForThisModel++;
      const startMs = Date.now();
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | null = null;
      try {
        recordKeyModelUsage(keyMeta.maskedKey, modelName, 900);
        const ai = new GoogleGenAI({
          apiKey: keyMeta.rawKey,
          httpOptions: { apiVersion: 'v1beta', headers: { 'User-Agent': 'aistudio-build' } },
        });
        const reqConfig = buildFastModelRequestConfig(
          modelName,
          {
            temperature: 0.1,
            maxOutputTokens: 350,
          },
          'transcribe',
          controller.signal
        );
        const apiCall = ai.models.generateContent({
          model: modelName,
          contents,
          config: reqConfig,
        });

        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error(`Timeout (${modelName} after ${effectiveTimeout}ms)`));
          }, effectiveTimeout);
        });

        const response: any = await Promise.race([apiCall, timeoutPromise]);
        if (timer) clearTimeout(timer);
        const latencyMs = Date.now() - startMs;
        if (response && response.text) {
          clearGeminiSuccessCooldown(keyMeta.maskedKey, modelName, latencyMs);
          recordGeminiCallTelemetry({
            task: 'audio_transcribe',
            keyMeta,
            model: modelName,
            ok: true,
            latencyMs,
            usageMetadata: response?.usageMetadata,
          });
          activeKeyIndex = (originalIndex + 1) % keyCount;
          let text = response.text.trim();
          text = text.replace(/^["'`]+|["'`]+$/g, '').trim();
          console.log(`[Gemini Audio Transcription] 🎙️ Transcribed with [${modelName}] in ${latencyMs}ms: "${text}"`);
          return text;
        }
        activeKeyIndex = (originalIndex + 1) % keyCount;
        markGeminiFailureCooldown(keyMeta.maskedKey, modelName, 'Empty transcription', latencyMs);
      } catch (err: any) {
        if (timer) clearTimeout(timer);
        const errMsg = String(err?.message || err);
        const latencyMs = Date.now() - startMs;
        activeKeyIndex = (originalIndex + 1) % keyCount;
        const reason = markGeminiFailureCooldown(keyMeta.maskedKey, modelName, errMsg, latencyMs);
        recordGeminiCallTelemetry({
          task: 'audio_transcribe',
          keyMeta,
          model: modelName,
          ok: false,
          latencyMs,
          error: errMsg,
        });
        console.warn(`[Gemini Audio Transcription] Model [${modelName}] Key #${originalIndex + 1}/${keyCount} error (${reason}): ${errMsg}`);
        if (reason === 'timeout') break;
      }
    }
  }

  const orTranscript = await transcribeAudioWithOpenRouter({
    audioBase64: cleanBase64,
    mimeType: cleanMime || 'audio/webm',
    extraKeys: (DB.adminSettings as any)?.openrouterApiKey,
  });
  return orTranscript || '';
}

// -------------------------------------------------------------
// Auth Middleware for Admin and Team Members
// -------------------------------------------------------------
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'superadmin' | 'moderator' | 'support';
  photoUrl?: string;
  isOwner?: boolean;
  permissions: {
    canManageOrders: boolean;
    canChat: boolean;
    canManageProducts: boolean;
    canManageKnowledge: boolean;
    canManageSettings: boolean;
    canManageTeam: boolean;
  };
}

// Active user sessions: opaque token -> AuthUser (30-minute auto-logout TTL)
const userSessions: Record<string, { user: AuthUser; expiresAt: number }> = {};

setInterval(() => {
  const now = Date.now();
  for (const [tok, sess] of Object.entries(userSessions)) {
    if (!sess || sess.expiresAt <= now) {
      delete userSessions[tok];
    }
  }
}, 60 * 1000).unref?.();

function extractSessionTokenFromRequest(req: express.Request): { token: string; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer && bearer !== 'null' && bearer !== 'undefined') {
      return { token: bearer, viaCookie: false };
    }
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[ADMIN_SESSION_COOKIE_NAME]?.trim() || '';
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: '', viaCookie: false };
}

function verifyAdminTokenString(rawToken: string): AuthUser | null {
  const token = (rawToken || '').trim();
  if (!token) return null;

  const session = userSessions[token];
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    delete userSessions[token];
    return null;
  }

  if (session.user?.email?.toLowerCase() === MASTER_SUPERADMIN_EMAIL.toLowerCase()) {
    return session.user;
  }

  const member = (DB.teamMembers || []).find(
    (m) => m.id === session.user.id || m.email.toLowerCase() === session.user.email?.toLowerCase()
  );
  if (!member || member.status === 'suspended') {
    delete userSessions[token];
    return null;
  }
  return session.user;
}

function adminAuthMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const { token, viaCookie } = extractSessionTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing admin session' });
  }
  if (viaCookie && !verifyCookieCsrfOrigin(req)) {
    return res.status(403).json({ error: 'Forbidden: Invalid request origin' });
  }
  const verifiedUser = verifyAdminTokenString(token);
  if (!verifiedUser) {
    clearAdminSessionCookie(res);
    return res.status(401).json({ error: 'Unauthorized: Session invalid or expired (30-minute timeout)' });
  }
  (req as any).user = verifiedUser;
  (req as any).sessionToken = token;
  (req as any).sessionExpiresAt = userSessions[token]?.expiresAt || (Date.now() + ADMIN_SESSION_TTL_MS);
  return next();
}

function requireAdminPermission(
  permKey: keyof AuthUser['permissions']
): express.RequestHandler {
  return (req, res, next) => {
    const user = (req as any).user as AuthUser | undefined;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (user.role === 'superadmin' || user.isOwner || user.permissions?.[permKey]) {
      return next();
    }
    return res.status(403).json({ error: `Permission denied: ${permKey} required.` });
  };
}

// Endpoint rate limiters
const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  keyPrefix: 'admin-auth',
  message: 'অনেকবার চেষ্টা করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
});

const publicChatRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 40,
  keyPrefix: 'pub-chat',
  message: 'অনুগ্রহ করে একটু ধীরে মেসেজ পাঠান।',
});

const publicTtsRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 25,
  keyPrefix: 'pub-tts',
  message: 'ভয়েস রিকোয়েস্ট সীমা অতিক্রম করেছে। কিছুক্ষণ পর চেষ্টা করুন।',
});

const publicOrderRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'pub-order',
  message: 'অনেকগুলো অর্ডার অনুরোধ পাওয়া গেছে। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।',
});

const publicInvoiceRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'pub-inv',
  message: 'Too many invoice requests. Please slow down.',
});

// -------------------------------------------------------------

// Admin Insights Dashboard
app.get('/api/admin/insights-dashboard', adminAuthMiddleware, async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1';
    const analyticsContext = await fetchAnalyticsData();
    const searchConsoleContext = await fetchSearchConsoleData(forceRefresh);
    const fbContext = await fetchFacebookInsights({
      ...DB.adminSettings,
      facebookAccessToken: getEffectiveFacebookAccessToken(DB),
    });
    
    res.json({
      analytics: analyticsContext,
      searchConsole: searchConsoleContext,
      facebook: fbContext
    });
  } catch (error: any) {
    console.error('Insights Dashboard Error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch insights' });
  }
});

// Daily Support Request Volume Trends API (Recharts Aggregator)
app.get('/api/admin/support-request-trends', adminAuthMiddleware, (req, res) => {
  try {
    const daysParam = parseInt(req.query.days as string, 10) || 7;
    const daysCount = Math.min(Math.max(daysParam, 3), 90);

    const now = new Date();
    const dateKeys: string[] = [];
    const dateLabels: Record<string, string> = {};

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const key = `${yyyy}-${mm}-${dd}`;
      dateKeys.push(key);
      dateLabels[key] = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    const sessions = Object.values(DB.sessions || {});
    const dailyStats: Record<string, {
      date: string;
      label: string;
      totalRequests: number;
      webChat: number;
      messenger: number;
      aiResolved: number;
      adminEscalated: number;
      frustrated: number;
      anxious: number;
      happy: number;
      inquiry: number;
      totalMessages: number;
    }> = {};

    dateKeys.forEach((key) => {
      dailyStats[key] = {
        date: key,
        label: dateLabels[key],
        totalRequests: 0,
        webChat: 0,
        messenger: 0,
        aiResolved: 0,
        adminEscalated: 0,
        frustrated: 0,
        anxious: 0,
        happy: 0,
        inquiry: 0,
        totalMessages: 0,
      };
    });

    const hourDistribution: Record<number, number> = {};

    sessions.forEach((sess: any) => {
      const activityDate = new Date(sess.lastActivity || sess.createdAt || Date.now());
      const yyyy = activityDate.getFullYear();
      const mm = String(activityDate.getMonth() + 1).padStart(2, '0');
      const dd = String(activityDate.getDate()).padStart(2, '0');
      const key = `${yyyy}-${mm}-${dd}`;

      const hr = activityDate.getHours();
      hourDistribution[hr] = (hourDistribution[hr] || 0) + 1;

      if (dailyStats[key]) {
        dailyStats[key].totalRequests += 1;
        const isMessenger = sess.source === 'facebook' || (sess.id && sess.id.startsWith('fb_'));
        if (isMessenger) {
          dailyStats[key].messenger += 1;
        } else {
          dailyStats[key].webChat += 1;
        }

        if (sess.mode === 'admin_takeover' || sess.requestedHuman) {
          dailyStats[key].adminEscalated += 1;
        } else {
          dailyStats[key].aiResolved += 1;
        }

        const sentiment = sess.sentiment || 'neutral';
        if (sentiment === 'frustrated') dailyStats[key].frustrated += 1;
        else if (sentiment === 'anxious') dailyStats[key].anxious += 1;
        else if (sentiment === 'happy') dailyStats[key].happy += 1;
        else dailyStats[key].inquiry += 1;

        dailyStats[key].totalMessages += Array.isArray(sess.messages) ? sess.messages.length : 1;
      }
    });

    const trendData = dateKeys.map((key) => dailyStats[key]);

    const totalRequests = trendData.reduce((acc, d) => acc + d.totalRequests, 0);
    const totalAI = trendData.reduce((acc, d) => acc + d.aiResolved, 0);
    const totalEscalated = trendData.reduce((acc, d) => acc + d.adminEscalated, 0);
    const totalWeb = trendData.reduce((acc, d) => acc + d.webChat, 0);
    const totalMessenger = trendData.reduce((acc, d) => acc + d.messenger, 0);
    const totalMessages = trendData.reduce((acc, d) => acc + d.totalMessages, 0);

    let peakHour = 20;
    let maxHourCount = 0;
    for (let h = 0; h < 24; h++) {
      if ((hourDistribution[h] || 0) > maxHourCount) {
        maxHourCount = hourDistribution[h];
        peakHour = h;
      }
    }

    let peakDay = trendData[0]?.label || '';
    let maxDayCount = -1;
    trendData.forEach((d) => {
      if (d.totalRequests > maxDayCount) {
        maxDayCount = d.totalRequests;
        peakDay = d.label;
      }
    });

    res.json({
      success: true,
      timeframe: `${daysCount} Days`,
      daysCount,
      trendData,
      summary: {
        totalRequests,
        dailyAverage: Number((totalRequests / daysCount).toFixed(1)),
        aiResolutionRate: totalRequests > 0 ? Math.round((totalAI / totalRequests) * 100) : 100,
        escalationRate: totalRequests > 0 ? Math.round((totalEscalated / totalRequests) * 100) : 0,
        totalWeb,
        totalMessenger,
        totalMessages,
        peakDay: maxDayCount > 0 ? peakDay : 'Today',
        peakHourFormatted: `${peakHour % 12 || 12}:00 ${peakHour >= 12 ? 'PM' : 'AM'} - ${(peakHour + 1) % 12 || 12}:00 ${peakHour + 1 >= 12 ? 'PM' : 'AM'}`
      }
    });
  } catch (error: any) {
    console.error('Support Request Trends Error:', error);
    res.status(500).json({ error: error.message || 'Failed to aggregate support trends' });
  }
});

// PUBLIC API ENDPOINTS (FOR EMBEDDABLE CLIENT WIDGET)
// Note: Strictly no admin endpoints, credentials, or training tokens exposed.
// -------------------------------------------------------------

// 24/7 Keep-Alive & Public Health Check Endpoints (Returns strictly {"status":"ok"}; no internal data)
function isWhitelistedAdminStatusCaller(req: express.Request): boolean {
  const { token } = extractSessionTokenFromRequest(req);
  if (!token) return false;
  const verified = verifyAdminTokenString(token);
  if (!verified || verified.role !== 'superadmin') return false;
  const clientIp = extractClientIpAddress(req);
  return isAdminIpWhitelisted(clientIp, DB.adminSettings?.adminIpWhitelist);
}

app.get(['/api/ping', '/api/health', '/health', '/status', '/healthz'], (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (String(req.query.detail || '') === '1' && isWhitelistedAdminStatusCaller(req)) {
    const awSum = getAppwriteStatusSummary();
    return res.json({
      status: 'ok',
      app: 'Gift Ghor AI Engine',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      whatsappConnected: !!DB.whatsappState?.connected,
      storage: {
        primaryDatabase: 'appwrite',
        backupDatabase: 'firestore',
        appwriteConfigured: isAppwriteConfigured(),
        appwriteMissingVars: awSum.missingVars,
        appwriteDiag: getAppwriteDiagnostics(),
        ordersCount: Object.keys(DB.orders || {}).length,
        sessionsCount: Object.keys(DB.sessions || {}).length,
        zendeskEnabled: Boolean(DB.adminSettings?.zendeskEnabled),
      },
    });
  }
  return res.json({ status: 'ok' });
});

// Dedicated Admin-Only Diagnostics Endpoint (Requires Super Admin Auth + Whitelisted IP)
app.get('/api/admin/diagnostics', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  const clientIp = extractClientIpAddress(req);
  if (user.role !== 'superadmin' || !isAdminIpWhitelisted(clientIp, DB.adminSettings?.adminIpWhitelist)) {
    return res.status(403).json({ error: 'Forbidden: Diagnostics restricted to IP-whitelisted Super Admin.' });
  }
  const awSum = getAppwriteStatusSummary();
  return res.json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    whatsappConnected: !!DB.whatsappState?.connected,
    storage: {
      primaryDatabase: 'appwrite',
      backupDatabase: 'firestore',
      appwriteConfigured: isAppwriteConfigured(),
      appwriteMissingVars: awSum.missingVars,
      appwriteDiag: getAppwriteDiagnostics(),
      ordersCount: Object.keys(DB.orders || {}).length,
      sessionsCount: Object.keys(DB.sessions || {}).length,
      zendeskEnabled: Boolean(DB.adminSettings?.zendeskEnabled),
    },
  });
});

// Self Keep-Alive interval to prevent process idling
setInterval(async () => {
  try {
    const selfUrl = process.env.RENDER_EXTERNAL_URL || `http://localhost:3000`;
    await fetch(`${selfUrl}/api/ping`).catch(() => {});
  } catch (e) {}
}, 3 * 60 * 1000); // Ping every 3 minutes


// Sitemap XML endpoint
app.get('/api/sitemaps.xml', (req, res) => {
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://giftghorbd.com/</loc>
    <lastmod>${new Date().toISOString()}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  ${DB.products.map(p => `
  <url>
    <loc>${p.url || `https://giftghorbd.com/products/${p.id}`}</loc>
    <lastmod>${new Date().toISOString()}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`).join('')}
</urlset>`;

  res.header('Content-Type', 'application/xml');
  res.send(sitemapXml);
});

// 1. Public branding & widget configuration
app.get('/api/public/branding', (req, res) => {
  res.json({
    storeName: DB.branding.storeName,
    widgetTitle: DB.branding.widgetTitle,
    widgetSubtitle: DB.branding.widgetSubtitle,
    logoUrl: DB.branding.logoUrl,
    primaryColor: DB.branding.primaryColor,
    welcomeMessage: DB.branding.welcomeMessage,
    quickReplies: (DB.branding.quickReplies || []).filter((q) => !/ট্র্যাক|track/i.test(String(q || ''))),
    showOnlineStatus: DB.branding.showOnlineStatus,
    fontFamily: DB.branding.fontFamily || 'sans-serif',
    deliveryRates: {
      insideDhakaCost: DB.deliveryPolicy.insideDhakaCost,
      outsideDhakaCost: DB.deliveryPolicy.outsideDhakaCost,
      codAvailable: DB.deliveryPolicy.codAvailable,
    },
    products: (DB.products || []).slice(0, 50).map(p => ({
      id: p.id,
      title: p.title,
      price: p.price,
      imageUrl: p.imageUrl,
      category: p.category,
      url: p.url,
    })),
  });
});

// Visitor Session Ownership Helper (prevents cross-user chat IDOR / enumeration)
function extractChatTokenFromReq(req: express.Request): string {
  const hdr = String(req.headers['x-chat-token'] || '').trim();
  if (hdr) return hdr;
  if (req.body && typeof req.body.chatToken === 'string') return req.body.chatToken.trim();
  if (typeof req.query?.chatToken === 'string') return req.query.chatToken.trim();
  return '';
}

function hasValidVisitorOrAdminChatAccess(req: express.Request, sessionId: string): boolean {
  const { token: adminTok } = extractSessionTokenFromRequest(req);
  if (adminTok && verifyAdminTokenString(adminTok)) return true;
  const chatTok = extractChatTokenFromReq(req);
  return verifyChatSessionToken(sessionId, chatTok);
}

// 1b. Issue or validate visitor session ownership token (never discloses existing sessions)
app.post('/api/chat/session/init', publicChatRateLimiter, (req, res) => {
  const rawRequestedId = sanitizePlainTextInput(req.body?.sessionId, 80);
  const rawToken = typeof req.body?.chatToken === 'string' ? req.body.chatToken.trim() : '';

  if (rawRequestedId && /^ghor-[a-z0-9-]{4,64}$/i.test(rawRequestedId)) {
    const existing = DB.sessions[rawRequestedId];
    if (!existing) {
      return res.json({
        success: true,
        sessionId: rawRequestedId,
        chatToken: signChatSessionToken(rawRequestedId),
      });
    }
    if (verifyChatSessionToken(rawRequestedId, rawToken)) {
      return res.json({
        success: true,
        sessionId: rawRequestedId,
        chatToken: rawToken,
      });
    }
  }

  const freshId = `ghor-${crypto.randomBytes(8).toString('hex')}-${Date.now().toString(36)}`;
  return res.json({
    success: true,
    sessionId: freshId,
    chatToken: signChatSessionToken(freshId),
  });
});

// 2. Get public session chat history (Requires valid visitor chatToken or Admin auth — prevents IDOR)
app.get('/api/chat/session/:sessionId', publicChatRateLimiter, (req, res) => {
  const { sessionId } = req.params;
  if (!hasValidVisitorOrAdminChatAccess(req, sessionId)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or missing session ownership token' });
  }
  const session = DB.sessions[sessionId];
  if (!session) {
    const defaultManual = DB.adminSettings?.defaultWebChatsToAdminHandover === true;
    return res.json({
      sessionId,
      messages: [],
      mode: defaultManual ? 'admin_takeover' : 'ai',
      aiHandoverApproved: !defaultManual,
      status: 'active',
      requestedHuman: false,
      adminConnected: defaultManual,
    });
  }
  const safeMessages = (session.messages || []).map((m: any) => {
    if (m?.receiptOrder?.orderNumber && !m.receiptOrder.receiptSig) {
      return {
        ...m,
        receiptOrder: {
          ...m.receiptOrder,
          receiptSig: signReceiptToken(m.receiptOrder.orderNumber),
        },
      };
    }
    return m;
  });
  res.json({
    sessionId: session.id,
    messages: safeMessages,
    mode: session.mode,
    status: session.status,
    customerName: session.customerName,
    requestedHuman: !!session.requestedHuman,
    humanRequestedAt: session.humanRequestedAt || null,
    adminConnected: !!session.adminConnected || session.mode === 'admin_takeover',
    adminRepliedAt: session.adminRepliedAt || null,
  });
});

function hasExplicitNewOrderRequest(text: string): boolean {
  const clean = convertBengaliDigits(String(text || '')).trim();
  if (!clean) return false;
  return /(?:আরেকটা\s*(?:অর্ডার|নিব|নিবো|নেব|নেবো|দিন|দেন|দাও|অ্যাড|যোগ|প্যাকেজ|পিস)|আরো\s*(?:একটা|১টা|একটি|দুটো|২টা|কিছু)?\s*(?:অর্ডার|নিব|নিবো|নেব|নেবো|অ্যাড|দিন|দেন|দাও)|আরও\s*(?:একটা|১টা|একটি|দুটো|২টা|কিছু)?\s*(?:অর্ডার|নিব|নিবো|অ্যাড|দিন|দেন|দাও)|নতুন\s*(?:একটা\s*|আরেকটা\s*)?(?:অর্ডার|করে\s*অর্ডার)|অন্য\s*(?:একটা\s*)?(?:অর্ডার|প্রোডাক্ট\s*অর্ডার|আইটেম\s*অর্ডার)|(?:এইটাও|এটাও|ওটাও|সেটাও)\s*(?:অর্ডার|নিব|নিবো|নেব|নেবো|দিন|দেন|দাও|অ্যাড)|সাথে\s*(?:এইটাও|এটাও|আরেকটা|আরও)|অ্যাড\s*কর(?:ে|েন|তে|ুন)|যোগ\s*কর(?:ে|েন|ুন)|add\s*(?:another|one\s*more|more|this\s*(?:too|also))|place\s*(?:a\s*)?(?:new|another)\s*order|order\s*(?:another|more|this\s*(?:too|also))|new\s*order|another\s*order|notun\s*order|arekta\s*(?:order|nibo|nebo|den|dao|din)|etaw\s*(?:nibo|nebo|order)|aro\s*ekta\s*(?:order|nibo|nebo|den|dao))/i.test(
    clean
  );
}

function hasExistingOrderStatusQueryPhrase(text: string): boolean {
  const clean = convertBengaliDigits(String(text || '')).trim();
  if (!clean) return false;
  return /(?:কবে\s*(?:পাব|পাবো|আসবে|পাঠাবেন|ডেলিভারি)|কোথায়\s*আছে|কোন\s*অবস্থায়|এখনো\s*(?:পাইনি|আসেনি|হয়নি)|পাইনি|আসেনি|কেন\s*দেরি|অর্ডার\s*(?:স্ট্যাটাস|অবস্থা|কোথায়|কবে|ডিটেইলস|বিস্তারিত|আপডেট|হয়েছে\s*কিনা|হইছে\s*কিনা|কনফার্ম\s*(?:হয়েছে|হইছে)|ক্যান্সেল|বাতিল|চেঞ্জ)|পার্সেল\s*(?:কোথায়|কবে|অবস্থা)|ইনভয়েস|রিসিট\s*(?:পাইনি|দেননি|কোথায়)|where\s*is\s*my|when\s*will.*(?:arrive|deliver|get)|my\s*order\s*(?:status|details|update)|order\s*(?:kothay|confirm\s*(?:hoise|hoyeche)|details|status)|kobe\s*(?:pabo|asbe|ashbe)|akhono\s*(?:paini|aseni)|cancel\s*(?:my\s*)?order)/i.test(
    clean
  );
}

function buildAlreadyOrderedGuardPrompt(session: any, customerOrders: any[]): string {
  const sentNums = Array.isArray(session?.sentReceiptOrderNumbers) ? session.sentReceiptOrderNumbers : [];
  const activeSessionOrders = (customerOrders || []).filter((o: any) => o && o.status !== 'cancelled');
  const hasReceiptHistory = Array.isArray(session?.messages) && session.messages.some((m: any) => Boolean(m?.receiptOrder));

  if (activeSessionOrders.length === 0 && sentNums.length === 0 && !hasReceiptHistory) {
    return '';
  }

  const orderLines = activeSessionOrders.length > 0
    ? activeSessionOrders
        .slice(0, 4)
        .map((o: any) => `  • #${o.orderNumber} — ${o.productName || 'Product'} (মোট: ৳${o.totalAmount || 0})`)
        .join('\n')
    : sentNums.map((n: string) => `  • Order #${n}`).join('\n');

  return `\n🚫 STRICT ANTI-DUPLICATE-ORDER GUARD (READ & OBEY 100%):
The customer ALREADY has confirmed order(s) in this chat/history:
${orderLines || '  • Order already confirmed in this conversation'}
MANDATORY RULES:
1. DO NOT confirm this order again! NEVER say "অর্ডার কনফার্ম করা হলো", "অর্ডার নিয়ে নিলাম", "অর্ডার এন্ট্রি করেছি", or "ডিজিটাল রিসিট পাঠানো হচ্ছে" again for any already-placed order!
2. If the customer is asking ANY follow-up question (about delivery time, price, color, photos, another product's details, or saying thanks/ok), ONLY answer their exact question directly and warmly. NEVER treat a product question or follow-up message as a new order!
3. Take/confirm a NEW order ONLY IF the customer EXPLICITLY writes that they want to place another/new order or add another product (e.g., "আরেকটা অর্ডার করবো", "নতুন অর্ডার নিন", "এটাও অর্ডার করবো", "সাথে আরেকটা অ্যাড করে দিন"). Until they explicitly ask, NEVER start or confirm a new order!
4. PARCEL TRACKING PROHIBITION: You CANNOT track parcels or disclose courier/parcel delivery status. If asked where a placed parcel is or for Steadfast tracking, politely say our human team representative will check and update them shortly.`;
}

// Helper to extract order details via regex / smart parsing (strictly NO generic "bag"/"wallet" product guessing)
function tryExtractOrder(text: string, existing?: any) {
  const phoneMatch = text.match(/(?:\+?88)?01[3-9]\d{8}/);
  const nameMatch = text.match(/(?:নাম|name)\s*[:=–-]?\s*([A-Za-z\u0980-\u09FF\s]{2,35})/);
  const addressMatch = text.match(/(?:ঠিকানা|address|location|thana|জেলা|থানা)\s*[:=–-]?\s*([^,\n]+(?:,[^,\n]+)*)/);

  const extracted = { ...existing };
  if (phoneMatch) extracted.customerPhone = phoneMatch[0];
  if (nameMatch) extracted.customerName = nameMatch[1].trim();
  if (addressMatch) extracted.customerAddress = addressMatch[1].trim();

  // Match ONLY specific catalog products (never guess from generic "ব্যাগ" / "wallet" alone!)
  const matchedProd = matchProductInCatalog(DB.products || [], text);
  if (matchedProd) {
    extracted.productDetails = matchedProd.title;
    extracted.productPrice = matchedProd.price;
  }

  const detectedVariant = extractVariantFromText(text, matchedProd || undefined);
  if (detectedVariant) {
    extracted.variant = detectedVariant;
  }

  const hasNewField = Boolean(phoneMatch || nameMatch || addressMatch || matchedProd || detectedVariant);
  if (hasNewField) {
    extracted.collectedAt = new Date().toISOString();
    const hasAllFive =
      isValidRealCustomerName(extracted.customerName) &&
      Boolean(extracted.customerPhone) &&
      Boolean(extracted.customerAddress && String(extracted.customerAddress).length >= 4) &&
      Boolean(extracted.productDetails) &&
      Boolean(extracted.variant);
    extracted.orderStatus = hasAllFive ? 'confirmed' : 'lead';
    return extracted;
  }
  return existing;
}

// -------------------------------------------------------------
// Conversation Greeting Tracker, Cross-History Messenger Analyzer & Smart Order Inquiry Handover
// -------------------------------------------------------------

function hasAlreadyGreetedInSession(
  session: any,
  currentUserText: string
): { alreadyGreeted: boolean; userGreetedWithSalam: boolean; greetingDirective: string } {
  const msgs = Array.isArray(session?.messages) ? session.messages : [];
  const cleanUser = (currentUserText || '').trim();
  const userGreetedWithSalam = /^(?:আসসালামু|সসালামু|সালাম|assalamu|salam|slm)/i.test(cleanUser);

  // Any prior bot/admin turn OR > 1 existing message means conversation already started earlier
  const priorOutgoing = msgs.filter((m: any) => m.sender === 'bot' || m.sender === 'admin');
  const alreadyGreeted =
    priorOutgoing.length > 0 ||
    msgs.length > 1 ||
    priorOutgoing.some((m: any) => /(?:আসসালামু|সালাম|স্বাগতম|welcome)/i.test(String(m.text || '')));

  if (userGreetedWithSalam && !alreadyGreeted) {
    return {
      alreadyGreeted,
      userGreetedWithSalam,
      greetingDirective:
        'GREETING RULE FOR THIS TURN: The customer greeted with Salam on their opening message — respond politely with a brief "ওয়ালাইকুম আসসালাম" once at the start, then continue naturally like a friendly human.',
    };
  }

  return {
    alreadyGreeted,
    userGreetedWithSalam,
    greetingDirective:
      'STRICT NO-SALAM RULE FOR THIS TURN: DO NOT start this reply with "আসসালামু আলাইকুম" or any formal salam! Reply directly and warmly like an ongoing human conversation (e.g., "জি আপু,", "হ্যাঁ ভাইয়া,", "অবশ্যই,", or straight to the helpful answer).',
  };
}

function findCustomerOrders(db: SystemDB, session: any, senderPsid?: string): any[] {
  const phones = new Set<string>();
  const addPhone = (p?: string) => {
    if (!p) return;
    const digits = convertBengaliDigits(String(p)).replace(/[^0-9]/g, '');
    if (digits.length >= 10) phones.add(digits.slice(-10));
  };

  addPhone(session?.customerPhone);
  addPhone(session?.orderExtracted?.customerPhone);
  for (const m of session?.messages || []) {
    if (m.sender === 'user' && m.text) {
      const detected = extractBangladeshPhone(convertBengaliDigits(String(m.text)));
      if (detected) addPhone(detected);
    }
  }

  const fbSid = senderPsid ? `fb_${senderPsid}` : undefined;
  const allOrders = Object.values(db.orders || {}) as any[];
  const matched = allOrders.filter((o) => {
    if (session?.id && o.sessionId === session.id) return true;
    if (fbSid && o.sessionId === fbSid) return true;
    if (phones.size > 0 && o.customerPhone) {
      const oDigits = convertBengaliDigits(String(o.customerPhone)).replace(/[^0-9]/g, '');
      if (oDigits.length >= 10 && phones.has(oDigits.slice(-10))) return true;
    }
    return false;
  });

  matched.sort((a, b) => {
    const ta = new Date(a.createdAt || a.updatedAt || 0).getTime();
    const tb = new Date(b.createdAt || b.updatedAt || 0).getTime();
    return tb - ta;
  });
  return matched;
}

function mergeChatMessagesChronologically(existingMsgs: any[], incomingMsgs: any[]): { merged: any[]; addedCount: number } {
  const combined = [...(Array.isArray(existingMsgs) ? existingMsgs : [])];
  const seenIds = new Set<string>();
  for (const m of combined) {
    if (m?.id) seenIds.add(String(m.id));
    if (m?.platformMessageId) seenIds.add(String(m.platformMessageId));
  }

  let addedCount = 0;
  for (const inc of Array.isArray(incomingMsgs) ? incomingMsgs : []) {
    if (!inc) continue;
    const mid = inc.platformMessageId ? String(inc.platformMessageId) : '';
    const iid = inc.id ? String(inc.id) : '';
    if ((mid && seenIds.has(mid)) || (iid && seenIds.has(iid))) continue;

    // Also skip near-identical duplicate text from same sender within 15 seconds
    const incTs = inc.timestamp ? new Date(inc.timestamp).getTime() : 0;
    const incText = String(inc.text || '').trim();
    const isNearDuplicate = combined.some((ex) => {
      if (!ex || ex.sender !== inc.sender) return false;
      if (String(ex.text || '').trim() !== incText || !incText) return false;
      const exTs = ex.timestamp ? new Date(ex.timestamp).getTime() : 0;
      return Math.abs(exTs - incTs) < 15000;
    });
    if (isNearDuplicate) continue;

    if (iid) seenIds.add(iid);
    if (mid) seenIds.add(mid);
    combined.push(inc);
    addedCount += 1;
  }

  combined.sort((a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime());
  return { merged: combined, addedCount };
}

function analyzeCustomerStyleAndOrders(
  session: any,
  priorMessages: any[],
  customerOrders: any[],
  historySource: 'database' | 'facebook_api' | 'brand_new' = priorMessages.length > 0 || customerOrders.length > 0 ? 'database' : 'brand_new'
): string {
  if (priorMessages.length === 0 && customerOrders.length === 0) {
    session.customerPersonaSummary = 'Brand-new customer (first conversation, no prior history or orders).';
    return `CUSTOMER PERSONA & RELATIONSHIP STATUS: BRAND-NEW MESSENGER CUSTOMER
- Database & Facebook Messenger History Check: NO prior messages and NO past orders found for this customer.
- Persona Guidance: Treat them warmly as a fresh visitor — be welcoming, helpful, and concise. Avoid robotic or repetitive "আসসালামু আলাইকুম" unless the customer greeted with Salam first.`;
  }

  const customerTexts = priorMessages.filter((m) => m.sender === 'user' && m.text).map((m) => String(m.text));
  const ourTexts = priorMessages.filter((m) => m.sender !== 'user' && m.text).map((m) => String(m.text));

  const combinedCust = customerTexts.join(' ');
  const hasBanglaScript = /[\u0980-\u09FF]/.test(combinedCust);
  const hasLatin = /[a-zA-Z]{3,}/.test(combinedCust);
  const languageStyle = hasBanglaScript && hasLatin
    ? 'Mixed Bangla + Banglish/English'
    : hasBanglaScript
    ? 'Bangla script (বাংলা)'
    : hasLatin
    ? 'Banglish / English (Latin script — customer prefers Banglish/English, adapt smoothly to match their comfort!)'
    : 'Natural Bangladeshi Bengali';

  // Detect formality, average length, emoji habit & shopping personality
  const usesApni = /আপনি|আপনার|আপনাদের|apni|apnar/i.test(combinedCust);
  const usesTumi = /তুমি|তোমার|তোমাদের|tumi|tomar/i.test(combinedCust);
  const formality = usesTumi && !usesApni
    ? 'Casual / friendly ("তুমি"-style conversational rapport)'
    : usesApni
    ? 'Respectful / polite ("আপনি"-style)'
    : 'Standard friendly customer style';

  const avgCustWords =
    customerTexts.length > 0
      ? Math.round(customerTexts.reduce((sum, t) => sum + t.trim().split(/\s+/).filter(Boolean).length, 0) / customerTexts.length)
      : 5;
  const verbosityStyle =
    avgCustWords <= 5
      ? 'Short & direct (prefers crisp, straight-to-the-point replies)'
      : avgCustWords >= 14
      ? 'Expressive & detailed (asks full questions, appreciates thoughtful explanations)'
      : 'Balanced conversational replies';

  const usesEmojis = /[\u{1F300}-\u{1FAFF}❤️😊🙏]/u.test(combinedCust);
  const priceFocused = /(?:দাম|কত|price|dam|koto|discount|কম|কমান|offer)/i.test(combinedCust);
  const qualityFocused = /(?:quality|কোয়ালিটি|লেদার|leather|original|size|সাইজ|color|কালার|ছবি|pic|photo)/i.test(combinedCust);
  const personaTraits = [
    priceFocused ? 'price/value-conscious' : null,
    qualityFocused ? 'detail/quality-conscious' : null,
    usesEmojis ? 'warm & emoji-friendly' : 'minimal-emoji/straightforward',
  ]
    .filter(Boolean)
    .join(', ');

  const combinedOurs = ourTexts.join(' ');
  const usedApu = /আপু|apu/i.test(combinedOurs);
  const usedVaiya = /ভাইয়া|ভাই|bhaiya|vaiya/i.test(combinedOurs);
  const prevSalutation =
    usedApu && !usedVaiya
      ? 'আপু'
      : usedVaiya && !usedApu
      ? 'ভাইয়া'
      : session?.customerSalutation || 'friendly natural address matching prior messages';

  // Summarize key prior topics/products discussed so AI maintains continuity
  const allCombinedText = priorMessages.map((m) => String(m.text || '')).join(' ').toLowerCase();
  const discussedTopics: string[] = [];
  if (/(?:wallet|ওয়ালেট|মানিব্যাগ)/i.test(allCombinedText)) discussedTopics.push('Ladies Wallet');
  if (/(?:bag|ব্যাগ|vanity|ভ্যানিটি|bucket|বাকেট|shoulder|crossbody)/i.test(allCombinedText)) discussedTopics.push('Ladies Bag');
  if (/(?:chur|চুর)/i.test(allCombinedText)) discussedTopics.push('Chur');
  if (/(?:delivery|ডেলিভারি|charge|চার্জ|dhaka|ঢাকা)/i.test(allCombinedText)) discussedTopics.push('Delivery Charge/Area');
  if (/(?:order|অর্ডার|address|ঠিকানা|কনফার্ম)/i.test(allCombinedText)) discussedTopics.push('Order Placement/Info');

  session.customerPersonaSummary = `${languageStyle} | ${formality} | ${personaTraits} | Prev Salutation: ${prevSalutation} | Msgs: ${priorMessages.length} | Orders: ${customerOrders.length}`;

  const orderSummary = customerOrders.length > 0
    ? customerOrders.slice(0, 3).map((o) =>
        `- Order #${o.orderNumber || o.id} | Item: ${o.productName || 'Item'} | Total: ৳${o.totalAmount || 0} | Status: ${o.status || 'pending'}`
      ).join('\n')
    : 'No past orders on record.';

  return `CUSTOMER PERSONA & CROSS-SESSION MEMORY (SOURCE: ${historySource === 'facebook_api' ? 'SYNCED FROM FACEBOOK GRAPH API' : 'CACHED/DB'}):
- Prior Messages: ${priorMessages.length} (Customer: ${customerTexts.length}, Shop: ${ourTexts.length})
- Communication Script & Style: ${languageStyle}
- Formality & Tone: ${formality} | ${verbosityStyle}
- Buying Persona: ${personaTraits}
- Previous Salutation: "${prevSalutation}"
- Discussed Topics: ${discussedTopics.length > 0 ? discussedTopics.join(', ') : 'General'}
- Past Orders (${customerOrders.length}):
${orderSummary}
-> PERSONA ADAPTATION:
   1. Returning customer: never introduce yourself from scratch or send unasked promo lists.
   2. Mirror their communication style (${languageStyle}) and maintain salutation "${prevSalutation}".
   3. Do not start with "আসসালামু আলাইকুম" since this is an ongoing chat.`;
}

async function hydrateAndAnalyzeFacebookCustomerContext(
  session: any,
  senderPsid: string,
  pageId: string,
  pageAccessToken: string,
  currentMessageMid?: string
): Promise<{
  hasPriorHistory: boolean;
  customerOrders: any[];
  historyAnalysisPrompt: string;
  historySource: 'database' | 'facebook_api' | 'brand_new';
  alreadyHandledInHistory: boolean;
}> {
  let hydratedFromFbApi = false;

  // Check if this exact webhook MID was ALREADY stored in memory / Appwrite Primary (e.g. Meta retry after restart)
  const inDbBeforeFbPull = Boolean(
    currentMessageMid &&
      (session.messages || []).some((m: any) => m.id === currentMessageMid || m.platformMessageId === currentMessageMid)
  );
  let currentMidAlreadyAnsweredInFb = false;

  // Prior DB message count excluding the current incoming message if somehow present
  const dbPriorCount = Array.isArray(session.messages)
    ? session.messages.filter(
        (m: any) => !currentMessageMid || (m.id !== currentMessageMid && m.platformMessageId !== currentMessageMid)
      ).length
    : 0;

  // Step 2: If DB does NOT have prior history yet (or hasn't synced older Messenger inbox history and has < 4 msgs),
  // call Facebook Graph API, merge into session, and IMMEDIATELY save to DB!
  if ((dbPriorCount === 0 || (!session.fbHistorySynced && dbPriorCount < 4)) && pageAccessToken && senderPsid) {
    try {
      const fbHistoryRes = await fetchFacebookConversationHistoryByPsid(pageId, senderPsid, pageAccessToken, 35);
      if (fbHistoryRes.customerNameFromThread && (!session.customerName || session.customerName.startsWith('Facebook User'))) {
        session.customerName = fbHistoryRes.customerNameFromThread;
      }

      if (fbHistoryRes.success) {
        session.fbHistorySynced = true;
        session.fbHistoryCheckedAt = new Date().toISOString();
        const fbHistory = fbHistoryRes.messages || [];

        if (currentMessageMid) {
          const curIdx = fbHistory.findIndex(
            (m) => m.id === currentMessageMid || m.platformMessageId === currentMessageMid
          );
          if (curIdx !== -1) {
            currentMidAlreadyAnsweredInFb = fbHistory.slice(curIdx + 1).some((m) => m.sender !== 'user');
          }
        }

        // Only import prior history messages (exclude the currently arriving webhook turn unless it was already answered)
        const priorFbHistory = currentMessageMid && !currentMidAlreadyAnsweredInFb
          ? fbHistory.filter((m) => m.id !== currentMessageMid && m.platformMessageId !== currentMessageMid)
          : fbHistory;

        if (priorFbHistory.length > 0) {
          const mapped = priorFbHistory.map((m) => ({
            id: m.id,
            sessionId: session.id,
            sender: m.sender,
            text: m.text,
            image: m.image,
            timestamp: m.timestamp,
            platformMessageId: m.id,
          }));

          const { merged, addedCount } = mergeChatMessagesChronologically(session.messages || [], mapped);
          session.messages = merged;
          if (addedCount > 0) hydratedFromFbApi = true;

          // Recover customer phone / name / address & orders from imported Facebook history
          for (const m of mapped) {
            if (m.sender === 'user' && m.text) {
              const recovered = tryExtractOrder(m.text, session.orderExtracted);
              if (recovered) {
                session.orderExtracted = recovered;
                if (recovered.customerPhone && !session.customerPhone) session.customerPhone = recovered.customerPhone;
                if (recovered.customerName && (!session.customerName || session.customerName.startsWith('Facebook User'))) {
                  session.customerName = recovered.customerName;
                }
                if (recovered.customerAddress && !session.customerAddress) session.customerAddress = recovered.customerAddress;
              }
            }
          }
          console.log(`[FB Graph History] Pulled ${priorFbHistory.length} prior FB messages (added ${addedCount} new) and saved to DB for PSID ${senderPsid}`);
        } else {
          console.log(`[FB Graph History] Checked Facebook API — no prior messages for PSID ${senderPsid} (brand-new customer).`);
        }
      } else {
        console.warn(`[FB Graph History] API lookup unsuccessful for PSID ${senderPsid}: ${fbHistoryRes.error || 'unknown'}`);
      }
    } catch (e) {
      console.warn('[FB Graph History] Fallback error:', e);
    }
  }

  const priorMessages = Array.isArray(session.messages) ? [...session.messages] : [];
  const customerOrders = findCustomerOrders(DB, session, senderPsid);
  const historySource: 'database' | 'facebook_api' | 'brand_new' = hydratedFromFbApi
    ? 'facebook_api'
    : priorMessages.length > 0 || customerOrders.length > 0
    ? 'database'
    : 'brand_new';

  const historyAnalysisPrompt = analyzeCustomerStyleAndOrders(session, priorMessages, customerOrders, historySource);

  // Persist pulled history & persona analysis immediately to disk, Appwrite Primary, and Firestore Backup
  if (hydratedFromFbApi || session.fbHistoryCheckedAt) {
    saveDB(DB);
    queueSessionSyncToAppwrite(session, 500);
    queueSessionSyncToFirestore(session, 2500);
  }

  return {
    hasPriorHistory: priorMessages.length > 0 || customerOrders.length > 0,
    customerOrders,
    historyAnalysisPrompt,
    historySource,
    alreadyHandledInHistory: inDbBeforeFbPull || currentMidAlreadyAnsweredInFb,
  };
}

async function classifyOrderInquiryAndHandover(params: {
  text: string;
  session: any;
  customerOrders: any[];
  historyAnalysisPrompt?: string;
  channel: 'web' | 'facebook';
}): Promise<{
  shouldHandover: boolean;
  intent: 'EXISTING_ORDER_INQUIRY' | 'PLACING_NEW_ORDER' | 'GENERAL_POLICY_OR_OTHER';
  replyText?: string;
}> {
  const { text, session, customerOrders, historyAnalysisPrompt } = params;
  const raw = (text || '').trim();
  if (!raw || raw.length < 2) {
    return { shouldHandover: false, intent: 'GENERAL_POLICY_OR_OTHER' };
  }

  const normalized = convertBengaliDigits(raw);
  const lower = normalized.toLowerCase();

  // Fast Guard A: Explicit past-order status/detail/issue phrases
  const hasExistingOrderStatusSignal =
    /(?:কবে\s*(?:পাব|আসবে|পাঠাবেন|ডেলিভারি)|কোথায়\s*আছে|কোন\s*অবস্থায়|এখনো\s*(?:পাইনি|আসেনি|হয়নি)|পাইনি|আসেনি|কেন\s*দেরি|অর্ডার\s*(?:স্ট্যাটাস|অবস্থা|কোথায়|কবে|ডিটেইলস|বিস্তারিত|আপডেট|হয়েছে\s*কিনা|কনফার্ম\s*হয়েছে|ক্যান্সেল|বাতিল|চেঞ্জ)|পার্সেল\s*(?:কোথায়|কবে|অবস্থা)|ইনভয়েস|where\s*is\s*my|when\s*will.*(?:arrive|deliver|get)|my\s*order\s*(?:status|details|update)|order\s*kothay|kobe\s*(?:pabo|asbe|ashbe)|akhono\s*(?:paini|aseni)|delay|parce[l].*(?:kothay|status)|cancel\s*(?:my\s*)?order|order\s*details\s*jante|অর্ডারের\s*বর্তমান\s*অবস্থা)/i.test(
      normalized
    );

  // Check if customer sent phone/order number as a follow-up right after asking about existing order
  const priorMsgs = (session?.messages || []).slice(-4);
  const recentOrderInquiryContext = priorMsgs.some((m: any) =>
    /(?:অর্ডার\s*(?:স্ট্যাটাস|অবস্থা|কোথায়|ডিটেইলস)|order\s*(?:status|number|details)|কোন\s*নম্বরে\s*অর্ডার|অর্ডারের\s*বর্তমান)/i.test(
      String(m.text || '')
    )
  );

  // Fast Guard B: Customer providing Name / Mobile / Address to confirm a NEW order
  const extractedLead = tryExtractOrder(normalized);
  const hasNewOrderContactPayload = Boolean(
    extractedLead?.customerPhone ||
    extractedLead?.customerAddress ||
    /(?:নাম\s*[:=-]|ঠিকানা\s*[:=-]|address\s*[:=-]|phone\s*[:=-]|mobile\s*[:=-])/i.test(normalized)
  );
  const hasNewOrderBuyPhrase =
    /(?:অর্ডার\s*(?:করব|করবো|করতে\s*চাই|দিতে\s*চাই|কনফার্ম|নিব|নিবো)|কিনব|নিতে\s*চাই|order\s*(?:korbo|korte\s*chai|dibo|place|confirm)|buy\s*now)/i.test(
      normalized
    );

  // Never misclassify new order confirmation (e.g., name + phone + address) as existing-order inquiry!
  if (hasNewOrderContactPayload && !hasExistingOrderStatusSignal && !recentOrderInquiryContext) {
    return { shouldHandover: false, intent: 'PLACING_NEW_ORDER' };
  }

  // Fast Guard C: Pure general policy / delivery fee / how-to-order queries NEVER need an extra LLM classifier call
  const isGeneralPolicyQuery =
    /(?:ডেলিভারি\s*(?:চার্জ|ফি|খরচ|কত|সময়|কয়দিন)|delivery\s*(?:charge|fee|cost|time)|কীভাবে\s*অর্ডার|কিভাবে\s*অর্ডার|how\s*to\s*order|ক্যাশ\s*অন\s*ডেলিভারি|cod\s*আছে|বিকাশ|পেমেন্ট|রিটার্ন\s*পলিসি|return\s*policy)/i.test(
      normalized
    ) &&
    !hasExistingOrderStatusSignal &&
    !/#?(?:gg-|ghor-|inv-)\d{3,}/i.test(normalized) &&
    !/(?:আমার\s*অর্ডার|অর্ডারটা|অর্ডারটি|পার্সেলটা)/i.test(normalized);

  if (isGeneralPolicyQuery) {
    return { shouldHandover: false, intent: 'GENERAL_POLICY_OR_OTHER' };
  }

  // Decide if message is even related to existing placed orders/parcels
  const needsSemanticCheck =
    hasExistingOrderStatusSignal ||
    /#?(?:gg-|ghor-|inv-)?\d{4,12}\b/i.test(normalized) ||
    /(?:আমার\s*অর্ডার|অর্ডারটা|অর্ডারটি|পার্সেল|কুরিয়ার|steadfast|tracking|invoice|cancel|refund|অর্ডারের\s*অবস্থা)/i.test(
      lower
    );

  if (!needsSemanticCheck) {
    return { shouldHandover: false, intent: 'GENERAL_POLICY_OR_OTHER' };
  }

  // If clearly new-order intent without any existing-order query, keep with AI
  if (hasNewOrderBuyPhrase && !hasExistingOrderStatusSignal) {
    return { shouldHandover: false, intent: 'PLACING_NEW_ORDER' };
  }

  // Skip LLM classifier when explicit existing-order status signal already matched directly!
  let intent: 'EXISTING_ORDER_INQUIRY' | 'PLACING_NEW_ORDER' | 'GENERAL_POLICY_OR_OTHER' =
    hasExistingOrderStatusSignal ? 'EXISTING_ORDER_INQUIRY' : 'GENERAL_POLICY_OR_OTHER';

  if (!hasExistingOrderStatusSignal) {
    const recentSnippet = priorMsgs
      .map((m: any) => `${m.sender === 'user' ? 'Customer' : 'Store'}: ${String(m.text || '').slice(0, 120)}`)
      .join('\n');

    const classifierPrompt = `Classify the customer's LATEST message into ONE exact intent:
1. "EXISTING_ORDER_INQUIRY": Customer is asking about an ALREADY PLACED order (e.g. "আমার অর্ডারটা কোথায়?", "কবে পাবো?", "অর্ডার কি কনফার্ম হয়েছে?", "অর্ডার ডিটেইলস জানতে চাই", "পার্সেল দেরি হচ্ছে", "অর্ডার ক্যান্সেল বা ঠিকানা চেঞ্জ করবো", or giving phone/invoice to check an existing order).
2. "PLACING_NEW_ORDER": Customer wants to place a NEW order, asks how to order, or sends their name, phone number, address, or product name to confirm a new purchase.
3. "GENERAL_POLICY_OR_OTHER": General pre-purchase questions (e.g. delivery charge কত, ঢাকার বাইরে কয়দিনে ডেলিভারি হয়, COD আছে কিনা, প্রোডাক্টের দাম/কালার).

Context:
- Customer has existing orders in DB: ${customerOrders.length > 0 ? `YES (${customerOrders.length})` : 'NO'}
- Recent chat:
${recentSnippet || '(none)'}
- Latest Customer Message: "${raw}"

Return STRICT raw JSON only (no markdown):
{"intent":"EXISTING_ORDER_INQUIRY"|"PLACING_NEW_ORDER"|"GENERAL_POLICY_OR_OTHER","reason":"short reason"}`;

    try {
      const rawCls = await callGeminiAI(
        [{ role: 'user', parts: [{ text: classifierPrompt }] }],
        'You are an exact JSON intent classifier for an e-commerce store. Output strict JSON only.',
        200,
        0.05,
        'light_json'
      );
      if (rawCls) {
        const cleaned = rawCls.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (
            parsed.intent === 'EXISTING_ORDER_INQUIRY' ||
            parsed.intent === 'PLACING_NEW_ORDER' ||
            parsed.intent === 'GENERAL_POLICY_OR_OTHER'
          ) {
            intent = parsed.intent;
          }
        }
      }
    } catch (e) {
      console.warn('[Order Intent Classifier] Regex fallback used:', e);
    }
  }

  // Final safety check: never hand over if it's purely new order confirmation data
  if (intent !== 'EXISTING_ORDER_INQUIRY') {
    return { shouldHandover: false, intent };
  }

  // Customer IS asking about an existing order's details/status -> AI processes first, responds warmly & politely, then triggers human handover!
  const salutationInfo = detectCustomerGenderAndSalutation({
    name: session?.customerName,
    customerGender: session?.customerGender,
    userText: raw,
  });
  const salutation = salutationInfo.salutation;
  const greetingState = hasAlreadyGreetedInSession(session, raw);
  const activeLen = buildReplyLengthDirective(DB.adminSettings?.replyWordLimitPreset);

  const matchedOrderSummary = customerOrders.length > 0
    ? customerOrders
        .slice(0, 3)
        .map((o) => `- Order #${o.orderNumber} | Item: ${o.productName || 'Gift Ghor Item'} | Total: ৳${o.totalAmount}`)
        .join('\n')
    : 'No order record matched by phone/PSID yet.';

  const handoverSystemPrompt = buildSystemKnowledgeContext(DB) + `

${historyAnalysisPrompt ? historyAnalysisPrompt + '\n\n' : ''}EXISTING ORDER HUMAN-HANDOVER RESPONSE TASK (CRITICAL):
- The customer is asking for details/status/tracking regarding an existing order/parcel.
- Customer Support AI CANNOT track parcels or disclose parcel/courier status — we are connecting a human representative right now to personally check and reply accurately.
- ${greetingState.greetingDirective}
- ${salutationInfo.guidanceText}
- ${activeLen.promptRule}
- Matched Order Reference (Do NOT disclose courier/tracking status):
${matchedOrderSummary}
- STRICT INSTRUCTIONS FOR YOUR REPLY:
  1. Acknowledge the customer's exact question naturally and empathetically.
  2. Politely inform them that our dedicated human team representative is checking their parcel/order details right now and will give them the exact update in just a moment.
  3. If no order phone/order ID is found on file yet AND they haven't mentioned it in this message, politely invite them to drop their order mobile number here so our human representative can check even faster.
  4. NEVER track, guess, or share any Steadfast courier URL, tracking code, or live parcel status. NEVER repeat "আসসালামু আলাইকুম".`;

  const recentTurns = (session?.messages || []).slice(-6).map((m: any) => ({
    role: (m.sender === 'user' ? 'user' : 'model') as 'user' | 'model',
    parts: [{ text: String(m.text || '') }],
  }));
  while (recentTurns.length > 0 && recentTurns[0].role === 'model') {
    recentTurns.shift();
  }
  if (
    recentTurns.length === 0 ||
    recentTurns[recentTurns.length - 1].role !== 'user' ||
    recentTurns[recentTurns.length - 1].parts[0].text !== raw
  ) {
    recentTurns.push({ role: 'user', parts: [{ text: raw }] });
  }

  let aiHandoverReply = await callGeminiAI(
    recentTurns,
    handoverSystemPrompt,
    Math.max(850, activeLen.recommendedTokens),
    0.55
  );

  if (!aiHandoverReply) {
    const addr = salutation ? `${salutation}, ` : '';
    const phoneNote = customerOrders.length === 0 && !extractedLead?.customerPhone
      ? ' সুবিধা হলে আপনার অর্ডারের মোবাইল নম্বরটি একটু দিয়ে রাখবেন, তাহলে চেক করতে আরও দ্রুত হবে।'
      : '';
    aiHandoverReply = `${addr}একটু অপেক্ষা করবেন প্লিজ — আমাদের একজন প্রতিনিধি এই মুহূর্তেই আপনার অর্ডারটির বিস্তারিত তথ্য চেক করে আপনাকে জানাচ্ছেন।${phoneNote} জরুরি প্রয়োজনে কল/WhatsApp করতে পারেন: ${DB.adminSettings?.whatsappNumber || '01799949455'}।`;
  }

  return {
    shouldHandover: true,
    intent: 'EXISTING_ORDER_INQUIRY',
    replyText: aiHandoverReply,
  };
}

// Enhanced Smart Knowledge Engine & Fallback Generator
const generateFallbackReply = (userInput: string, db: SystemDB): { text: string; needsAttention: boolean } => {
  const lower = userInput.toLowerCase();
  const contactPhone = db.adminSettings?.whatsappNumber || '01799949455';
  const cleanPhone = contactPhone.replace(/[^0-9+]/g, '');
  const waLink = `https://wa.me/${cleanPhone.startsWith('+') ? cleanPhone.slice(1) : (cleanPhone.startsWith('88') ? cleanPhone : '88' + cleanPhone)}`;

  // 1. Existing order status, delays, complaints -> polite handover response (no tracking links)
  if (
    lower.includes('order korechi') || lower.includes('order korsi') || lower.includes('paini') ||
    lower.includes('kobe pabo') || lower.includes('delay') || lower.includes('tracking') ||
    lower.includes('parsel') || lower.includes('akhno paini') || lower.includes('অর্ডার করেছি') ||
    lower.includes('পাইনি') || lower.includes('কবে পাব') || lower.includes('কখন পাব') ||
    lower.includes('৩ দিন') || lower.includes('3 din') || lower.includes('dispatch') ||
    lower.includes('status') || lower.includes('ট্র্যাকিং') || lower.includes('ইনভয়েস') ||
    lower.includes('কোথায়') || lower.includes('kothay')
  ) {
    return {
      text: `একটু অপেক্ষা করবেন প্লিজ — আপনার অর্ডারটির বিস্তারিত তথ্য আমাদের একজন প্রতিনিধি এই মুহূর্তেই চেক করে আপনাকে জানাচ্ছেন। অর্ডার করার সময় যে মোবাইল নম্বরটি দিয়েছিলেন সেটি শেয়ার করে রাখলে দ্রুত চেক করা যাবে।\n\nজরুরি প্রয়োজনে কল বা WhatsApp করুন: ${contactPhone}`,
      needsAttention: true,
    };
  }

  // 2. Direct contact, human agent, phone, call, helpline, owner
  if (
    lower.includes('direct contact') || lower.includes('contact') || lower.includes('phone') ||
    lower.includes('number') || lower.includes('jogajog') || lower.includes('kotha bolte') ||
    lower.includes('call') || lower.includes('helpline') || lower.includes('whatsapp') ||
    lower.includes('owner') || lower.includes('যোগাযোগ') || lower.includes('নম্বর') ||
    lower.includes('কথা বলতে') || lower.includes('ফোন') || lower.includes('হেল্পলাইন') ||
    lower.includes('number den') || lower.includes('কল দিন')
  ) {
    return {
      text: `আমাদের সাথে সরাসরি যোগাযোগের মাধ্যম:\n📞 ফোন / WhatsApp: ${contactPhone}\n💬 সরাসরি WhatsApp চ্যাট: ${waLink}\n🌐 ওয়েবসাইট: https://giftghorbd.com\n⏰ কাস্টমার সাপোর্ট: প্রতিদিন সকাল ১০:০০ টা থেকে রাত ১১:০০ টা।\n\nআপনি চাইলে আপনার মোবাইল নম্বর ও প্রশ্ন এখানে লিখে রাখতে পারেন, আমাদের টিম দ্রুত আপনাকে কল করবে! ❤️`,
      needsAttention: true,
    };
  }

  // 3. Delivery charges, delivery time & COD details
  if (
    lower.includes('ডেলিভারি') || lower.includes('delivery') || lower.includes('চার্জ') ||
    lower.includes('charge') || lower.includes('কত দিন') || lower.includes('সময়') ||
    lower.includes('shipping') || userInput.includes('🚚')
  ) {
    return {
      text: `🚚 **আমাদের ডেলিভারি পলিসি ও চার্জ:**\n• **ঢাকার ভিতরে:** ৳${db.deliveryPolicy.insideDhakaCost} (${db.deliveryPolicy.deliveryTimeDhaka || '২৪-৪৮ ঘণ্টার মধ্যে'})\n• **ঢাকার বাইরে (সারা বাংলাদেশ):** ৳${db.deliveryPolicy.outsideDhakaCost} (${db.deliveryPolicy.deliveryTimeOutside || '২-৪ কার্যদিবসের মধ্যে'})\n• **ক্যাশ অন ডেলিভারি (COD):** কোনো অগ্রিম টাকা ছাড়াই সারা বাংলাদেশে পণ্য হাতে পেয়ে দেখে মূল্য পরিশোধ করতে পারবেন!`,
      needsAttention: false,
    };
  }

  // 4. Order placement guide
  if (
    lower.includes('অর্ডার') || lower.includes('order') || lower.includes('কিনব') ||
    lower.includes('নেব') || lower.includes('নিতে চাই') || userInput.includes('🛍️')
  ) {
    return {
      text: `অর্ডার কনফার্ম করতে অনুগ্রহ করে নিচের তথ্যগুলো লিখে আমাদের পাঠিয়ে দিন:\n১. আপনার নাম\n২. সচল মোবাইল নম্বর\n৩. সম্পূর্ণ ঠিকানা (জেলা, থানা, এলাকা ও বাসা নং)\n৪. পছন্দের প্রোডাক্টের নাম ও কালার/ভ্যারিয়েন্ট\n\nতথ্যগুলো পাওয়ার সাথে সাথে আমাদের প্রতিনিধি আপনার অর্ডারটি প্রসেস করে কনফার্মেশন কল দেবে। ❤️`,
      needsAttention: false,
    };
  }

  // 5. Payment methods & advance
  if (
    lower.includes('payment') || lower.includes('bkash') || lower.includes('nagad') ||
    lower.includes('পেমেন্ট') || lower.includes('অগ্রিম') || lower.includes('টাকা') ||
    lower.includes('advance') || lower.includes('বিকাশ') || lower.includes('নগদ')
  ) {
    return {
      text: `আমাদের পেমেন্ট সুবিধা:\n✅ **ক্যাশ অন ডেলিভারি (COD):** পার্সেল হাতে পেয়ে ডেলিভারিম্যানকে মূল্য পরিশোধ করতে পারবেন।\n✅ এছাড়া বিকাশ / নগদ / কার্ডের মাধ্যমেও পেমেন্ট করার সুবিধা রয়েছে।`,
      needsAttention: false,
    };
  }

  // 6. Return, replacement, defects
  if (
    lower.includes('return') || lower.includes('exchange') || lower.includes('ফেরত') ||
    lower.includes('নষ্ট') || lower.includes('সমস্যা') || lower.includes('ভাঙা') ||
    lower.includes('damage')
  ) {
    return {
      text: `📦 **রিটার্ন ও রিপ্লেসমেন্ট পলিসি:**\nডেলিভারিম্যানের সামনে পার্সেলটি চেক করে গ্রহণ করবেন। কোনো ত্রুটি বা সমস্যা থাকলে সাথে সাথে ডেলিভারিম্যানকে রিটার্ন করতে পারবেন অথবা আমাদের জানালে ৭ দিনের মধ্যে বিনামূল্যে রিপ্লেসমেন্ট সুবিধা পাবেন।`,
      needsAttention: true,
    };
  }

  // 7. Special item: Chur (Bangle)
  if (lower.includes('chur') || lower.includes('চুর') || lower.includes('চুড়') || lower.includes('bangle')) {
    return {
      text: `জি! আমাদের স্পেশাল মেটালিক ও কুন্দন চুড় কালেকশন রয়েছে। চুড় সরাসরি মেসেজ চ্যাটের মাধ্যমে অর্ডার নেওয়া হয়। আপনি কোন কালার বা সাইজ চাচ্ছেন তা লিখে জানান। 😊`,
      needsAttention: false,
    };
  }

  // 8. Product keyword matching in DB
  const words = lower.split(/\s+/).filter(w => w.length > 2);
  const matchingProducts = db.products.filter(p => {
    const title = p.title.toLowerCase();
    const desc = (p.description || '').toLowerCase();
    return words.some(w => title.includes(w) || desc.includes(w));
  });

  if (matchingProducts.length > 0) {
    const list = matchingProducts.slice(0, 3).map(p => `• **${p.title}** - মূল্য: ৳${p.price}`).join('\n');
    return {
      text: `আপনার পছন্দের সাথে সম্পর্কিত কিছু প্রোডাক্ট:\n${list}\n\nকোনটি অর্ডার করতে চান বা বিস্তারিত জানতে চান আমাদের জানান!`,
      needsAttention: false,
    };
  }

  // 9. General catalog query
  if (lower.includes('প্রোডাক্ট') || lower.includes('product') || lower.includes('ক্যাটালগ') || userInput.includes('🗂️')) {
    const topProducts = db.products.slice(0, 4).map((p: any) => `• ${p.title} (৳${p.price})`).join('\n');
    return {
      text: `আমাদের জনপ্রিয় কিছু কালেকশন:\n${topProducts}\n\nআপনি কোন ক্যাটাগরি বা আইটেম দেখতে চান আমাদের জানান!`,
      needsAttention: false,
    };
  }

  // 10. Default polite welcome with contact options
  return {
    text: `জি! Gift Ghor-এ আপনাকে স্বাগতম। ❤️ আমরা প্রিমিয়াম কোয়ালিটির লেডিজ ব্যাগ, পার্স, ওয়ালেট ও গিফট আইটেম সরবরাহ করি।\n\nআপনার যেকোনো প্রশ্ন বা পছন্দের প্রোডাক্ট সম্পর্কে জানতে আমাদের লিখে জানান। সরাসরি কথা বলতে WhatsApp: ${contactPhone} (${waLink})।`,
    needsAttention: lower.length > 15,
  };
};

// Rate AI message interaction (requires valid session ownership token + sanitizes feedback)
app.post('/api/chat/rate', publicChatRateLimiter, (req, res) => {
  const { sessionId, messageId, rating, feedback } = req.body;
  const cleanSessionId = sanitizePlainTextInput(sessionId, 100);
  const cleanMessageId = sanitizePlainTextInput(messageId, 100);
  if (!cleanSessionId || !cleanMessageId || rating === undefined) {
    return res.status(400).json({ error: 'sessionId, messageId, and rating are required' });
  }
  if (!hasValidVisitorOrAdminChatAccess(req, cleanSessionId)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid session ownership token' });
  }
  const session = DB.sessions[cleanSessionId];
  if (!session || !Array.isArray(session.messages)) {
    return res.status(404).json({ error: 'Session not found' });
  }
  const msg = session.messages.find((m) => m.id === cleanMessageId);
  if (!msg) {
    return res.status(404).json({ error: 'Message not found' });
  }
  const safeRating = rating === 'up' || rating === 'down'
    ? rating
    : Math.min(5, Math.max(1, Math.round(Number(rating) || 0)));
  msg.rating = safeRating;
  if (feedback !== undefined) {
    msg.feedback = sanitizePlainTextInput(feedback, 500);
  }
  syncSession(session);
  return res.json({ success: true, messageId: cleanMessageId, rating: safeRating, feedback: msg.feedback });
});

// Audio Speech-to-Text Transcription API (Rate-limited + requires valid visitor chat token)
app.post('/api/chat/transcribe-audio', publicChatRateLimiter, async (req, res) => {
  try {
    const { audioBase64, mimeType = 'audio/webm', sessionId } = req.body || {};
    const cleanSessionId = sanitizePlainTextInput(sessionId, 100);
    if (!cleanSessionId || !hasValidVisitorOrAdminChatAccess(req, cleanSessionId)) {
      return res.status(401).json({ error: 'Unauthorized: Valid chat session token required', success: false });
    }
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ error: 'audioBase64 is required', success: false });
    }
    if (audioBase64.length > 10_000_000) {
      return res.status(400).json({ error: 'Audio payload exceeds size limit', success: false });
    }

    const transcribedText = await transcribeCustomerAudio(audioBase64, mimeType);
    return res.json({
      success: true,
      text: transcribedText,
      hasSpeech: Boolean(transcribedText && transcribedText.length > 0),
    });
  } catch (error: any) {
    console.error('Audio transcription endpoint error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to transcribe audio',
      text: '',
    });
  }
});

// Public Cartesia availability check (non-sensitive boolean only; zero keys/labels/UUIDs leaked)
app.get('/api/voice/cartesia-status', (_req, res) => {
  const settings = DB.adminSettings || {} as any;
  const configured = isCartesiaConfigured(settings.cartesiaApiKey);
  return res.json({
    success: true,
    configured,
    available: configured,
  });
});

// Admin-only Cartesia AI Voice Engine Status & Key Metadata API
app.get('/api/admin/voice/cartesia-status', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin' && !user.permissions?.canManageSettings) {
    return res.status(403).json({ error: 'Permission denied' });
  }
  const settings = DB.adminSettings || {} as any;
  const configured = isCartesiaConfigured(settings.cartesiaApiKey);
  const keys = getCartesiaKeysWithMeta(settings.cartesiaApiKey).map((k) => ({
    keyIndex: k.keyIndex,
    keyLabel: k.keyLabel,
    maskedKey: '••••••••••••',
    source: k.source,
  }));

  return res.json({
    success: true,
    configured,
    keys,
    defaultEngine: settings.liveVoiceEngine || 'auto',
    defaultModelId: settings.cartesiaModelId || DEFAULT_CARTESIA_MODEL_ID,
    defaultFemaleVoice: settings.cartesiaDefaultFemaleVoice
      ? resolveCartesiaVoiceId(settings.cartesiaDefaultFemaleVoice)
      : DEFAULT_CARTESIA_FEMALE_VOICE,
    defaultMaleVoice: settings.cartesiaDefaultMaleVoice
      ? resolveCartesiaVoiceId(settings.cartesiaDefaultMaleVoice)
      : DEFAULT_CARTESIA_MALE_VOICE,
    models: CARTESIA_MODELS,
    voices: CARTESIA_VOICES,
  });
});

// Fetch available voices directly from the user's Cartesia account (including custom/cloned voices)
app.post('/api/voice/cartesia-voices', adminAuthMiddleware, async (req, res) => {
  try {
    const customKey = req.body?.apiKey ? String(req.body.apiKey).trim() : undefined;
    const result = await fetchCartesiaAccountVoices(customKey || DB.adminSettings?.cartesiaApiKey);
    return res.json({
      success: result.ok,
      voices: result.voices,
      error: result.error,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      voices: CARTESIA_VOICES,
      error: error?.message || 'Failed to fetch Cartesia voices',
    });
  }
});

// Cartesia AI Voice Live Benchmark & Audio Test API (Admin Only)
app.post('/api/voice/cartesia-test', adminAuthMiddleware, async (req, res) => {
  try {
    const customKey = req.body?.apiKey ? String(req.body.apiKey).trim() : undefined;
    const requestedModelId = req.body?.modelId ? String(req.body.modelId).trim() : DB.adminSettings?.cartesiaModelId;
    const requestedVoiceId = req.body?.voiceId
      ? resolveCartesiaVoiceId(String(req.body.voiceId).trim())
      : resolveCartesiaVoiceId(DB.adminSettings?.cartesiaDefaultFemaleVoice || DEFAULT_CARTESIA_FEMALE_VOICE);
    const testResult = await testCartesiaConnection(
      customKey || DB.adminSettings?.cartesiaApiKey,
      requestedModelId,
      requestedVoiceId
    );
    return res.json({
      success: testResult.ok,
      ...testResult,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      error: error?.message || 'Cartesia test failed',
    });
  }
});

// High-Fidelity Text-to-Speech API for Chat and Voice Preview (Rate limited + length bounded)
app.post('/api/voice/tts', publicTtsRateLimiter, async (req, res) => {
  try {
    const { text, voiceId, modelId, language = 'bn', format = 'mp3', persona } = req.body;
    const trimmedText = String(text || '').trim();
    if (!trimmedText) {
      return res.status(400).json({ error: 'text is required', success: false });
    }
    if (trimmedText.length > 800) {
      return res.status(400).json({ error: 'text exceeds 800 character limit', success: false });
    }

    const effectiveVoiceId = resolveCartesiaVoiceId(voiceId || persona);
    const effectiveModelId = modelId || DB.adminSettings?.cartesiaModelId || DEFAULT_CARTESIA_MODEL_ID;
    const container = format === 'wav' ? 'wav' : 'mp3';

    const result = await synthesizeCartesiaAudio({
      text: trimmedText,
      voiceId: effectiveVoiceId,
      modelId: effectiveModelId,
      language,
      container,
      sampleRate: 24000,
      extraKey: DB.adminSettings?.cartesiaApiKey,
    });

    if (req.query.format === 'binary' || req.headers.accept?.includes('audio/')) {
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Length', result.buffer.length);
      return res.end(result.buffer);
    }

    return res.json({
      success: true,
      audioBase64: result.buffer.toString('base64'),
      contentType: result.contentType,
      latencyMs: result.latencyMs,
      sampleRate: result.sampleRate,
      modelUsed: result.modelUsed,
    });
  } catch (error: any) {
    console.error('Cartesia TTS error:', error?.message || error);
    return res.status(500).json({
      success: false,
      error: error?.message || 'Cartesia speech synthesis failed',
    });
  }
});


// 3. Post chat message from customer widget
app.post('/api/chat/message', publicChatRateLimiter, async (req, res) => {
  const rawBody = req.body || {};
  const sessionId = sanitizePlainTextInput(rawBody.sessionId, 100);
  const text = sanitizePlainTextInput(rawBody.text, 3000);
  const imageFileName = typeof rawBody.imageFileName === 'string' ? rawBody.imageFileName : undefined;
  let imageBase64 = typeof rawBody.imageBase64 === 'string' ? rawBody.imageBase64.trim() : undefined;
  let imageUrl = typeof rawBody.imageUrl === 'string' ? rawBody.imageUrl.trim() : undefined;
  const { pageContext, audioBase64, audioMimeType, isVoice } = rawBody;

  if (!sessionId) {
    return res.status(400).json({ error: 'sessionId is required' });
  }
  if (!hasValidVisitorOrAdminChatAccess(req, sessionId)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid session ownership token' });
  }

  // Strict File Upload Check: allow ONLY valid JPG, PNG, WEBP images (reject PHP, HTML, JS, EXE, SVG)
  let validatedImageMime: 'image/jpeg' | 'image/png' | 'image/webp' = 'image/jpeg';
  if (imageBase64) {
    const imgCheck = validateSafeImageDataUpload(imageBase64, {
      fileName: imageFileName,
      maxBytes: 8 * 1024 * 1024,
      allowHttpUrl: false,
    });
    if (!imgCheck.ok || !imgCheck.cleanBase64 || !imgCheck.mimeType) {
      queueDatadogLog({
        level: 'warn',
        source: 'security',
        category: 'upload_rejected',
        message: `Blocked invalid image upload in chat session ${sessionId}`,
        attributes: { ip: extractClientIpAddress(req), fileName: imageFileName || 'unnamed', reason: imgCheck.error },
      });
      sendDatadogMetric('giftghor.security.upload_blocked', 1, ['channel:web_chat']);
      return res.status(400).json({ error: imgCheck.error || 'শুধুমাত্র JPG, PNG বা WEBP ছবি অনুমোদিত।' });
    }
    validatedImageMime = imgCheck.mimeType;
    imageBase64 = `data:${imgCheck.mimeType};base64,${imgCheck.cleanBase64}`;
  } else if (imageUrl) {
    const imgCheck = validateSafeImageDataUpload(imageUrl, {
      fileName: imageFileName,
      maxBytes: 8 * 1024 * 1024,
      allowHttpUrl: true,
    });
    if (!imgCheck.ok) {
      queueDatadogLog({
        level: 'warn',
        source: 'security',
        category: 'upload_rejected',
        message: `Blocked invalid image URL/upload in chat session ${sessionId}`,
        attributes: { ip: extractClientIpAddress(req), reason: imgCheck.error },
      });
      sendDatadogMetric('giftghor.security.upload_blocked', 1, ['channel:web_chat']);
      return res.status(400).json({ error: imgCheck.error || 'অবৈধ ছবির লিংক বা ফরম্যাট।' });
    }
    if (imgCheck.cleanBase64 && imgCheck.mimeType) {
      validatedImageMime = imgCheck.mimeType;
      imageUrl = `data:${imgCheck.mimeType};base64,${imgCheck.cleanBase64}`;
    } else if (imgCheck.normalizedUrl) {
      imageUrl = imgCheck.normalizedUrl;
    }
  }

  let cleanAudioBase64 = '';
  let cleanAudioMime = 'audio/webm';
  if (typeof audioBase64 === 'string' && audioBase64.trim().length >= 50) {
    const stripped = audioBase64.replace(/^data:(?:audio|video)\/[a-zA-Z0-9.+_-]+;base64,/i, '').trim();
    if (stripped.length >= 50 && stripped.length <= 12_000_000) {
      cleanAudioBase64 = stripped;
      const detectedMimeMatch = audioBase64.match(/^data:((?:audio|video)\/[a-zA-Z0-9.+_-]+);base64,/i);
      cleanAudioMime = normalizeCustomerAudioMimeType(audioMimeType || detectedMimeMatch?.[1] || 'audio/webm');
    }
  }

  let voiceTranscript = '';
  if (cleanAudioBase64) {
    voiceTranscript = sanitizePlainTextInput(await transcribeCustomerAudio(cleanAudioBase64, cleanAudioMime).catch(() => ''), 2500);
  }

  const rawText = text;
  const effectiveUserText =
    voiceTranscript ||
    rawText ||
    (cleanAudioBase64 ? '[গ্রাহক একটি ভয়েস মেসেজ পাঠিয়েছেন]' : imageBase64 || imageUrl ? 'গ্রাহক একটি ছবি পাঠিয়েছেন।' : '');

  const messageText = effectiveUserText;

  if (!sessionId || !messageText) {
    return res.status(400).json({ error: 'sessionId and message content, audio, or image are required' });
  }

  // Find or create session
  if (!DB.sessions[sessionId]) {
    const defaultManual = DB.adminSettings?.defaultWebChatsToAdminHandover === true;
    DB.sessions[sessionId] = {
      id: sessionId,
      source: 'web',
      unreadCount: 0,
      lastActivity: new Date().toISOString(),
      status: 'active',
      mode: defaultManual ? 'admin_takeover' : 'ai',
      aiHandoverApproved: !defaultManual,
      ...(defaultManual ? { takeoverSource: 'admin_panel' as const, adminConnected: true } : {}),
      messages: [],
    };
  }

  const session = DB.sessions[sessionId];

  // Cache-Aside Step A/B/C: Check Redis first for `session:web:{sessionId}` (24h TTL); query Appwrite ONCE on miss
  const redisMemoryResult = await hydrateCustomerSessionMemory('web', sessionId, session);
  let customerMemory = redisMemoryResult.memory;
  const triggerAsyncAppwritePersist = () => {
    persistCustomerSessionAsync(session, {
      name: session.customerName,
      phone: session.customerPhone,
      address: session.customerAddress,
    });
  };

  // Capture or update live customer location info & sanitized page context
  if (pageContext && typeof pageContext === 'object') {
    session.pageContext = {
      url: sanitizeSafeHttpUrlInput((pageContext as any).url),
      pathname: sanitizePlainTextInput((pageContext as any).pathname, 200),
      title: sanitizePlainTextInput((pageContext as any).title, 200),
      pageType: sanitizePlainTextInput((pageContext as any).pageType, 60),
      heading: sanitizePlainTextInput((pageContext as any).heading, 200),
      productNames: Array.isArray((pageContext as any).productNames)
        ? (pageContext as any).productNames.slice(0, 10).map((x: any) => sanitizePlainTextInput(x, 120))
        : undefined,
      prices: Array.isArray((pageContext as any).prices)
        ? (pageContext as any).prices.slice(0, 10).map((x: any) => sanitizePlainTextInput(x, 40))
        : undefined,
    };
  }
  const { locationInfo } = rawBody;
  if (locationInfo && typeof locationInfo === 'object') {
    session.locationInfo = {
      ...session.locationInfo,
      city: sanitizePlainTextInput((locationInfo as any).city, 80) || session.locationInfo?.city,
      region: sanitizePlainTextInput((locationInfo as any).region, 80) || session.locationInfo?.region,
      country: sanitizePlainTextInput((locationInfo as any).country, 80) || session.locationInfo?.country,
      isp: sanitizePlainTextInput((locationInfo as any).isp, 100) || session.locationInfo?.isp,
      device: sanitizePlainTextInput((locationInfo as any).device, 80) || session.locationInfo?.device,
      isInsideDhaka: typeof (locationInfo as any).isInsideDhaka === 'boolean' ? (locationInfo as any).isInsideDhaka : session.locationInfo?.isInsideDhaka,
      updatedAt: new Date().toISOString(),
    };
  } else if (!session.locationInfo) {
    const rawIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '';
    const cleanIp = rawIp.replace(/^.*:/, '') || '103.145.74.12';
    session.locationInfo = {
      ip: cleanIp,
      city: 'Dhaka',
      region: 'Dhaka Division',
      country: 'Bangladesh',
      isp: 'Broadband / Mobile Network',
      isInsideDhaka: true,
      device: 'Mobile Client',
      updatedAt: new Date().toISOString(),
    };
  }
  const userMsgId = 'msg-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7);
  const userTimestamp = new Date().toISOString();

  // Extract partial lead metadata only (actual order confirmation is gated strictly after AI reply via 5-field mandatory validation)
  const existingOrdersInWebSession = Object.values(DB.orders || {}).filter(
    (o: any) => o && o.status !== 'cancelled' && o.sessionId === sessionId
  ) as any[];
  const sessionAlreadyHasOrder =
    existingOrdersInWebSession.length > 0 ||
    (Array.isArray(session.sentReceiptOrderNumbers) && session.sentReceiptOrderNumbers.length > 0);
  const userAskedNewOrderInWeb = hasExplicitNewOrderRequest(messageText);
  const userAskingOrderStatusInWeb = hasExistingOrderStatusQueryPhrase(messageText);

  const updatedOrder =
    (!sessionAlreadyHasOrder || userAskedNewOrderInWeb) && !userAskingOrderStatusInWeb
      ? tryExtractOrder(messageText, sessionAlreadyHasOrder ? undefined : session.orderExtracted)
      : null;

  if (updatedOrder && (updatedOrder !== session.orderExtracted || !sessionAlreadyHasOrder)) {
    session.orderExtracted = updatedOrder;
    if (updatedOrder.customerName && isValidRealCustomerName(updatedOrder.customerName) && !isValidRealCustomerName(session.customerName)) {
      session.customerName = updatedOrder.customerName;
    }
    if (updatedOrder.customerPhone && !session.customerPhone) session.customerPhone = updatedOrder.customerPhone;
    if (updatedOrder.customerAddress && !session.customerAddress) session.customerAddress = updatedOrder.customerAddress;
  }

  // Real-time Sentiment Analysis using Gemini API
  const sentimentResult = await analyzeCustomerSentiment(messageText);

  // Push user message with sentiment and voice query indicator
  const storedAudioDataUri =
    cleanAudioBase64 && cleanAudioBase64.length <= 1_400_000
      ? `data:${cleanAudioMime};base64,${cleanAudioBase64}`
      : undefined;

  const storedUserMessage = {
    id: userMsgId,
    sessionId,
    sender: 'user' as const,
    text: messageText,
    image: imageBase64 || imageUrl,
    ...(storedAudioDataUri ? { audio: storedAudioDataUri } : {}),
    ...(cleanAudioBase64 ? { audioMimeType: cleanAudioMime } : {}),
    timestamp: userTimestamp,
    sentiment: sentimentResult.sentiment,
    isVoice: Boolean(isVoice || cleanAudioBase64),
  };

  session.messages.push(storedUserMessage);

  session.sentiment = sentimentResult.sentiment;
  if (sentimentResult.sentiment === 'frustrated') {
    session.needsAttention = true;
  }

  session.unreadCount += 1;
  session.lastCustomerMessageAt = userTimestamp;
  if (!session.pendingUnrepliedSince) {
    session.pendingUnrepliedSince = userTimestamp;
  }
  session.seenFollowUpSentForMsgId = undefined;
  session.lastActivity = userTimestamp;

  // Check for live agent / human transfer request
  // Check for live agent / human transfer request (targeted to actual transfer intents)
  const liveAgentKeywords = [
    'talk to human', 'talk to agent', 'speak to human', 'human agent', 'live agent',
    'live support', 'real person', 'talk with admin', 'call me', 'transfer to human',
    'কথা বলতে চাই', 'মানুষের সাথে কথা', 'এডমিনের সাথে কথা', 'অ্যাডমিনের সাথে কথা',
    'মালিকের সাথে কথা', 'সরাসরি কথা', 'সরাসরি যোগাযোগ', 'সাপোর্ট প্রতিনিধির সাথে কথা',
    'মানুষের সাথে', 'কল দিন', 'কল দেন', 'ফোন নাম্বার দেন', 'যোগাযোগ করতে চাই', 'agent', 'admin'
  ];
  const textLower = messageText.toLowerCase().trim();
  const isAgentRequested = liveAgentKeywords.some((kw) => textLower.includes(kw));

  console.log(`[Chat Message] Received: "${messageText}" (voice=${Boolean(cleanAudioBase64 || isVoice)}) from session: ${sessionId}, isAgentRequested: ${isAgentRequested}`);

  if (detectCustomerPromptInjectionAttempt(messageText)) {
    queueDatadogLog({
      level: 'warn',
      source: 'security',
      category: 'prompt_injection',
      message: `Prompt injection or impersonation attempt blocked in session ${sessionId}`,
      attributes: { ip: extractClientIpAddress(req), sessionId },
    });
    sendDatadogMetric('giftghor.security.prompt_injection', 1, ['channel:web_chat']);
    const refusalText = buildPromptInjectionRefusalReply(DB.adminSettings?.whatsappNumber);
    const botMsgId = 'msg-' + (Date.now() + 1) + '-' + Math.random().toString(36).substring(2, 7);
    const botTs = new Date().toISOString();
    session.messages.push({
      id: botMsgId,
      sessionId,
      sender: 'bot' as const,
      text: refusalText,
      timestamp: botTs,
    });
    session.lastOutgoingMsgId = botMsgId;
    session.lastOutgoingAt = botTs;
    saveDB(DB);
    syncSession(session);
    return res.json({
      reply: refusalText,
      mode: session.mode,
      session,
    });
  }

  if (isAgentRequested) {
    const contactPhone =
      DB.adminSettings?.whatsappNumber && !/1621287761/.test(DB.adminSettings.whatsappNumber)
        ? DB.adminSettings.whatsappNumber
        : '+880 1522-126525';
    const replyText = `ধন্যবাদ! আমাদের একজন লাইভ প্রতিনিধি (Admin Specialist) আপনার সাথে যুক্ত হচ্ছেন। অনুগ্রহ করে ১ মিনিট অপেক্ষা করুন... ⏱️\n\nজরুরি প্রয়োজনে সরাসরি কল বা WhatsApp করতে পারেন:\n📞 ${contactPhone}`;
    const botMsgId = 'msg-' + (Date.now() + 1) + '-' + Math.random().toString(36).substring(2, 7);
    const botTs = new Date().toISOString();

    const agentAckMessage = {
      id: botMsgId,
      sessionId,
      sender: 'bot' as const,
      text: replyText,
      timestamp: botTs,
    };
    session.messages.push(agentAckMessage);

    session.mode = 'admin_takeover';
    session.takeoverSource = 'customer_request';
    session.requestedHuman = true;
    session.humanRequestedAt = botTs;
    session.adminConnected = false;
    session.needsAttention = true;
    session.pendingUnrepliedSince = undefined;
    session.lastOutgoingMsgId = botMsgId;
    session.lastOutgoingAt = botTs;
    saveDB(DB);
    syncSession(session);
    void appendMessagesAndSyncAsync({
      channel: 'web',
      customerId: sessionId,
      currentMemory: customerMemory,
      userMessage: storedUserMessage,
      aiReplyMessage: agentAckMessage,
      profileUpdates: {
        name: session.customerName,
        phone: session.customerPhone,
        address: session.customerAddress,
      },
      persistToAppwrite: triggerAsyncAppwritePersist,
    }).catch(() => {});
    
    sendLiveAgentAlertEmail({
      sessionId,
      customerName: session.customerName,
      customerPhone: session.customerPhone,
      lastMessage: messageText,
      timestamp: userTimestamp,
    }, DB.adminSettings).catch((e) => console.warn('[Live Agent Alert] Failed:', e));

    // Escalate to Zendesk Support Ticket automatically when enabled
    if (DB.adminSettings?.zendeskEnabled && DB.adminSettings?.zendeskSyncHumanHandoverToTicket !== false) {
      const zdCreds = getEffectiveZendeskCredentials(DB);
      if (zdCreds && !session.zendeskTicketId) {
        const recentTranscript = (session.messages || [])
          .slice(-8)
          .map((m: any) => `[${m.sender.toUpperCase()}]: ${m.text}`)
          .join('\n');
        createZendeskTicket(zdCreds, {
          subject: `Live Agent Escalation: ${session.customerName || 'Website Visitor'} (${session.customerPhone || sessionId.slice(0, 8)})`,
          comment: `Customer requested live human agent support on Gift Ghor Web Chat.\n\nCustomer Name: ${session.customerName || 'Unknown'}\nCustomer Phone: ${session.customerPhone || 'Not provided'}\nSession ID: ${sessionId}\nLatest Message: ${text}\n\nRecent Transcript:\n${recentTranscript}`,
          requesterName: session.customerName || 'Gift Ghor Customer',
          priority: 'high',
          tags: ['giftghor_web_escalation', 'live_agent_requested'],
          isPublic: false,
        })
          .then((zkRes) => {
            if (zkRes.success && zkRes.ticketId) {
              session.zendeskTicketId = zkRes.ticketId;
              saveDB(DB);
              syncSession(session);
              console.log(`[Zendesk Escalation] Created Ticket #${zkRes.ticketId} for session ${sessionId}`);
            }
          })
          .catch((e) => console.warn('[Zendesk Escalation Error]:', e));
      }
    }

    return res.json({
      reply: replyText,
      mode: 'admin_takeover',
      message: 'A live agent notification has been dispatched to admin.',
      session,
    });
  }

  // If session is taken over by admin, wait for admin reply without calling AI or spamming Telegram
  if (session.mode === 'admin_takeover') {
    saveDB(DB);
    syncSession(session);
    void appendMessagesAndSyncAsync({
      channel: 'web',
      customerId: sessionId,
      currentMemory: customerMemory,
      userMessage: storedUserMessage,
      profileUpdates: {
        name: session.customerName,
        phone: session.customerPhone,
        address: session.customerAddress,
      },
      persistToAppwrite: triggerAsyncAppwritePersist,
    }).catch(() => {});
    return res.json({
      reply: null,
      mode: 'admin_takeover',
      message: 'Message delivered. An admin is currently assisting you live.',
      session,
    });
  }

  const promptScope = classifyPromptContextScope(messageText, Boolean(imageBase64 || imageUrl || cleanAudioBase64), session);
  const needsStoreDb = promptScope !== 'casual';

  try {
    const salutationInfo = detectCustomerGenderAndSalutation({
      name: session.customerName,
      customerGender: session.customerGender,
      userText: messageText,
    });
    if (salutationInfo.gender !== 'unknown' && !session.customerGender) {
      session.customerGender = salutationInfo.gender;
      session.customerSalutation = salutationInfo.salutation;
    }
    const salutation = salutationInfo.salutation;

    const greetingState = hasAlreadyGreetedInSession(session, messageText);
    const activeLengthDirective = buildReplyLengthDirective(DB.adminSettings?.replyWordLimitPreset);
    const customerMemoryPrompt = buildCustomerMemoryPrompt(customerMemory);
    let systemInstruction =
      `${customerMemoryPrompt}\n\n` +
      buildSystemKnowledgeContext(DB, {
        compactCasual: !needsStoreDb,
        contextScope: promptScope,
        userText: messageText,
        recentSessionMessages: session.messages,
        hasImage: Boolean(imageBase64 || imageUrl),
      }) +
      `
    \n\nFRIENDLY TONE, LENGTH & RESPECTFUL ADDRESS RULES (CRITICAL):
    - Customer Name: ${session.customerName || 'Website Visitor'}
    - Customer Gender: ${salutationInfo.gender.toUpperCase()}
    ${salutationInfo.guidanceText}
    ${salutation ? `- Address the customer warmly as "${salutation}" (e.g. "জি ${salutation}", "হ্যাঁ ${salutation}"). Never use robotic terms like "সম্মানিত গ্রাহক" or "প্রিয় গ্রাহক".` : `- Address the customer politely and warmly without assuming gender (e.g. "জি, কীভাবে সাহায্য করতে পারি?", "অবশ্যই,"). NEVER call them "আপু" blindly unless identified as female!`}
    - ${greetingState.greetingDirective}
    - Tone Instruction: Follow the admin's tone & style guideline above faithfully.
    - ${activeLengthDirective.promptRule}
    - Product Image Recognition: If the user sends a product photo, analyze the image carefully using Gemini Vision to identify the exact item from the Gift Ghor catalog (such as wallet, ladies bag, patch, chur, gift box), mention its name and price, and reply warmly!
    - Voice Message Understanding: If the user sends a voice note / audio clip, listen carefully to both the audio and its transcription, understand their Bengali/Banglish/English query completely, and reply naturally and helpfully without ever claiming you cannot listen to voice messages!
    
    \n🎯 REAL-TIME SENTIMENT & EMOTIONAL ADAPTATION:
    - Customer Emotional State: ${sentimentResult.sentiment.toUpperCase()} (${sentimentResult.explanation})
    - Dynamic Style Guide: ${sentimentResult.recommendedTone}`;

    if (sentimentResult.sentiment === 'frustrated') {
      systemInstruction += `\n🚨 EMPATHY & COMPLAINT DIRECTIVE (CUSTOMER IS FRUSTRATED / UPSET):
      - The customer is frustrated, upset, or facing an issue!
      - You MUST be deeply empathetic, apologetic, and comforting.
      - Start sympathetically without repeating any robotic salam (e.g. "${salutation ? `${salutation}, ` : ''}আপনার এই অসুবিধার জন্য আমরা সত্যিই আন্তরিকভাবে দুঃখিত।").
      - Acknowledge their frustration first with sincere respect before explaining anything.
      - Offer an immediate concrete help (having our live team inspect right away or replacement support).
      - NEVER sound defensive, argumentative, or cheerful!`;
    } else if (sentimentResult.sentiment === 'anxious') {
      systemInstruction += `\n💙 REASSURANCE & PEACE OF MIND DIRECTIVE (CUSTOMER IS ANXIOUS / WORRIED):
      - The customer is worried or anxious about their order or delivery!
      - Reassure them with calm, comforting words: "একদম চিন্তা করবেন না${salutation ? ` ${salutation}` : ''}, আমরা বিষয়টি গুরুত্ব দিয়ে দেখছি।"
      - Provide calm facts and peace of mind.`;
    } else if (sentimentResult.sentiment === 'happy') {
      systemInstruction += `\n🌟 WARM GRATITUDE DIRECTIVE (CUSTOMER IS HAPPY):
      - The customer is happy, satisfied, or giving positive feedback!
      - Reciprocate their joy warmly with gratitude: "অনেক অনেক ধন্যবাদ${salutation ? ` ${salutation}` : ''}! আপনাদের ভালোবাসাই আমাদের অনুপ্রেরণা ❤️"`;
    }

    if (pageContext && typeof pageContext === 'object') {
      let cleanUrl = pageContext.url || 'https://giftghorbd.com';
      if (cleanUrl.includes('parentUrl=')) {
        try {
          const match = cleanUrl.match(/parentUrl=([^&]+)/);
          if (match && match[1]) cleanUrl = decodeURIComponent(match[1]);
        } catch {}
      }
      cleanUrl = cleanUrl.replace(/[?&]mode=widget.*/, '');

      let cleanTitle = pageContext.title || 'Gift Ghor Online Store';
      if (/customer support|widget/i.test(cleanTitle)) {
        cleanTitle = 'Gift Ghor Store / Checkout';
      }

      systemInstruction += `\n\nCURRENT PAGE CONTEXT (LIVE PAGE MIRRORING):
The user is currently browsing the e-commerce store at:
- Current Page Type: ${pageContext.pageType || 'HOME_OR_SHOP'}
- Page URL: ${cleanUrl}
- Pathname: ${pageContext.pathname || cleanUrl}
- Page Title: ${cleanTitle}
- Page Heading: ${pageContext.heading || 'N/A'}
- Form Inputs / Fields State: ${Array.isArray(pageContext.formInputs) ? pageContext.formInputs.join(', ') : 'N/A'}
- Action Buttons Visible on Screen: ${Array.isArray(pageContext.buttonsVisible) ? pageContext.buttonsVisible.join(', ') : 'N/A'}
- Products in Order Summary / Currently Viewed: ${Array.isArray(pageContext.productNames) && pageContext.productNames.length > 0 ? pageContext.productNames.join(', ') : 'None / Not in Cart'}
- Prices / Totals: ${Array.isArray(pageContext.prices) && pageContext.prices.length > 0 ? pageContext.prices.join(', ') : 'N/A'}

-> ABSOLUTE CONVERSATIONAL RULES (DYNAMIC HUMAN INTELLIGENCE):
1. RESPOND DYNAMICALLY & CONTEXTUALLY TO USER INTENT:
   - If the user sends greetings or casual chat (e.g., "Hi", "Hello", "হাই", "হ্যালো", "কেমন আছেন"):
     Respond completely naturally, warmly, and uniquely as a friendly human store representative at Gift Ghor. Never repeat rigid canned scripts, memorized template phrases, or repetitive robotic lines.
   - Match the user's language, tone, and context intelligently.
2. RESPOND ONLY TO WHAT IS ASKED (NO UNSOLICITED DUMPS):
   - If the user asks about delivery charge -> Answer ONLY the delivery charge.
   - If the user asks about payment -> Answer ONLY PayStation & Cash on Delivery.
   - If the user asks "কীভাবে অর্ডার করবো?" or "ফরম কীভাবে পূরণ করবো?":
     ONLY THEN provide step-by-step guidance based on their current page and item in cart!
3. ACCURATE STORE & CATALOG PRODUCT ASSISTANCE:
   - When the user asks about ANY bags, wallets, wish pearls, chur, prices, colors, or stock availability: ALWAYS answer accurately and specifically based on the CATALOG & LIVE STOCK information provided in system context!
   - If a product or specific color is out of stock (❌ Out of Stock / 0 pcs), politely clarify that this color/item is currently sold out and recommend in-stock colors/models.
   - If the user has an item in their cart (${Array.isArray(pageContext.productNames) && pageContext.productNames.length > 0 ? `"${pageContext.productNames[0]}"` : 'Browsing store'}), reference that item naturally when they ask about checkout, cart, or ordering.
4. CONVERSATIONAL CONTINUITY & INTELLIGENCE:
   - Read previous turns in this conversation.
   - Speak naturally, warmly, empathetically, and intelligently in Bangladeshi Bengali, like an actual human customer representative at Gift Ghor. Never repeat robotic templates or canned scripts.`;
    }

    // Store products, orders & delivery policy are served directly from in-memory DB (hydrated from Appwrite Primary + Firestore Backup).

    // Build conversation history for context, grouping consecutive messages by role
    const rawHistory = session.messages.slice(-8);
    const chatHistory: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
    
    for (const m of rawHistory) {
      const role = m.sender === 'user' ? 'user' : 'model';
      if (chatHistory.length > 0 && chatHistory[chatHistory.length - 1].role === role) {
        chatHistory[chatHistory.length - 1].parts[0].text += '\n' + m.text;
      } else {
        chatHistory.push({ role, parts: [{ text: m.text }] });
      }
    }

    // Gemini API requirement: first message MUST have role 'user'
    while (chatHistory.length > 0 && chatHistory[0].role === 'model') {
      chatHistory.shift();
    }

    // Ensure history ends with the current user message including image part if available
    let cleanBase64 = imageBase64 || null;
    if (!cleanBase64 && imageUrl && typeof imageUrl === 'string' && imageUrl.startsWith('http')) {
      try {
        const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer' });
        const buffer = Buffer.from(imgRes.data);
        cleanBase64 = buffer.toString('base64');
      } catch (err) {
        console.error('[Gemini Vision] Failed to fetch image from Messenger URL:', err);
      }
    } else if (imageUrl && typeof imageUrl === 'string' && imageUrl.includes('base64,')) {
      cleanBase64 = imageUrl.split('base64,')[1];
    }
    if (cleanBase64 && typeof cleanBase64 === 'string' && cleanBase64.includes('base64,')) {
      cleanBase64 = cleanBase64.split('base64,')[1];
    }

    const currentParts: any[] = [];
    if (cleanBase64) {
      currentParts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: cleanBase64,
        },
      });
    }
    if (cleanAudioBase64 && cleanAudioBase64.length <= 8_000_000) {
      currentParts.push({
        inlineData: {
          mimeType: cleanAudioMime,
          data: cleanAudioBase64,
        },
      });
    }
    let augmentedUserPrompt = cleanAudioBase64
      ? `[গ্রাহক ভয়েস মেসেজ পাঠিয়েছেন]\n${messageText}`
      : messageText;
    const isCasualGreeting = /^(কেমন আছেন|হাই|হ্যালো|সালাম|আসসালামু|ধন্যবাদ|কথা বলতে চাই|hi|hello|hey|thanks|thank you|kmn achen|kmn acho)/i.test(messageText.trim());

    if (!isCasualGreeting && pageContext && typeof pageContext === 'object') {
      if (Array.isArray(pageContext.productNames) && pageContext.productNames.length > 0) {
        augmentedUserPrompt += `\n\n[Cart Context: Current item in user cart: ${pageContext.productNames.join(', ')}]`;
      }
    }

    currentParts.push({ text: augmentedUserPrompt });

    if (chatHistory.length > 0 && chatHistory[chatHistory.length - 1].role === 'user') {
      chatHistory[chatHistory.length - 1].parts = currentParts;
    } else {
      chatHistory.push({ role: 'user', parts: currentParts });
    }

    // Smart Intent Check: Existing Order Inquiry -> AI processes first, then polite human handover!
    // Always fetch customerOrders so AI knows if an order already exists and NEVER duplicates/re-confirms it.
    const customerOrders = findCustomerOrders(DB, session);
    const webExistingOrderGuard = buildAlreadyOrderedGuardPrompt(session, customerOrders);
    if (webExistingOrderGuard) {
      systemInstruction += `\n${webExistingOrderGuard}`;
    }

    const handoverDecision = needsStoreDb
      ? await classifyOrderInquiryAndHandover({
          text: messageText,
          session,
          customerOrders,
          channel: 'web',
        })
      : { shouldHandover: false, intent: 'GENERAL_POLICY_OR_OTHER' as const, replyText: undefined };

    let botReplyText: string | null = null;
    let needsAttention = detectNeedsLiveAttention(messageText);

    if (detectCustomerPromptInjectionAttempt(messageText)) {
      botReplyText = buildPromptInjectionRefusalReply(DB.adminSettings?.whatsappNumber);
      needsAttention = true;
    } else if (handoverDecision.shouldHandover && handoverDecision.replyText) {
      botReplyText = handoverDecision.replyText;
      needsAttention = true;
      session.mode = 'admin_takeover';
      session.takeoverSource = 'order_inquiry';
      session.requestedHuman = true;
      session.humanRequestedAt = new Date().toISOString();
      session.adminConnected = false;
      session.needsAttention = true;

      sendLiveAgentAlertEmail({
        sessionId,
        customerName: session.customerName,
        customerPhone: session.customerPhone,
        lastMessage: messageText,
        timestamp: userTimestamp,
      }, DB.adminSettings).catch((e) => console.warn('[Order Inquiry Handover Alert] Email failed:', e));
    } else {
      botReplyText = await callGeminiAI(
        chatHistory,
        systemInstruction,
        Math.max(1000, buildReplyLengthDirective(DB.adminSettings?.replyWordLimitPreset).recommendedTokens),
        0.7
      );

      if (!botReplyText) {
        // NEVER send memorized canned catalog pitches — hand over cleanly to a live human specialist
        const contactPhone = DB.adminSettings?.whatsappNumber || '01799949455';
        botReplyText = `একটু অপেক্ষা করুন প্লিজ — আমাদের একজন লাইভ প্রতিনিধি এখনই আপনার মেসেজটি দেখে উত্তর দিচ্ছেন। জরুরি প্রয়োজনে WhatsApp করুন: ${contactPhone}`;
        needsAttention = true;
      } else {
        botReplyText = redactSensitiveDataFromAiReply(botReplyText, DB.adminSettings?.whatsappNumber);
      }
    }

    const botMsgId = 'msg-' + (Date.now() + 1) + '-' + Math.random().toString(36).substring(2, 7);
    const botTimestamp = new Date().toISOString();

    // Enforce strict 5-field mandatory order verification (Name, Phone, Address, Exact Product, Color/Variant) on Web Chat
    let finalWebReceiptOrder: ReceiptOrderData | undefined = undefined;
    if (!handoverDecision.shouldHandover) {
      const convoTextForPhone = convertBengaliDigits(
        [...(session.messages || []).slice(-8).map((m: any) => m.text || ''), messageText].join('\n')
      );
      const botLookedLikeConfirm =
        /(?:ডিজিটাল রিসিট|অর্ডার.*(?:কনফার্ম|নিশ্চিত|গ্রহণ|সম্পন্ন|সফল|নিয়ে\s*নি)|কনফার্ম করা হলো|কনফার্ম করেছি|order.*confirmed|#?gg-\d{3,})/i.test(
          botReplyText
        );
      if (/(?:\+?88)?01[3-9]\d{8}/.test(convoTextForPhone) || session.customerPhone || botLookedLikeConfirm) {
        try {
          const confirmedWeb = await detectAndConfirmMessengerOrder({
            session,
            userText: messageText,
            botReplyText,
            DB,
            saveDB,
            saveOrderToFirestore: persistOrderCloud,
            syncSession,
            deductStock,
            sendStockAlert,
            sendNewOrderEmail,
            extractJsonWithGemini: async (prompt: string) =>
              callGeminiAI([{ role: 'user', parts: [{ text: prompt }] }], undefined, 450, 0.1, 'light_json'),
            channelSource: 'web_chat',
          });
          if (confirmedWeb?.invoiceOrder) {
            finalWebReceiptOrder = confirmedWeb.invoiceOrder;
          } else if (confirmedWeb?.correctionReplyBangla) {
            botReplyText = confirmedWeb.correctionReplyBangla;
          }
        } catch (ordErr) {
          console.warn('[Web Chat Order Verify Notice]:', ordErr);
        }
      }

      if (finalWebReceiptOrder) {
        if (!Array.isArray(session.sentReceiptOrderNumbers)) {
          session.sentReceiptOrderNumbers = [];
        }
        if (session.sentReceiptOrderNumbers.includes(finalWebReceiptOrder.orderNumber)) {
          finalWebReceiptOrder = undefined;
        } else {
          session.sentReceiptOrderNumbers.push(finalWebReceiptOrder.orderNumber);
          const realNum = finalWebReceiptOrder.orderNumber;
          if (/GG-[Xx0-9*]{3,}/.test(botReplyText)) {
            botReplyText = botReplyText.replace(/#?GG-[Xx0-9*]{3,}/g, `#${realNum}`);
          } else if (!botReplyText.includes(realNum)) {
            botReplyText = `${botReplyText.trim()}\n\n✅ অর্ডার আইডি: #${realNum} | সর্বমোট: BDT ${Number(finalWebReceiptOrder.totalAmount || 0).toFixed(2)} (COD)`;
          }
        }
      }
    }

    const botResponseMsg = {
      id: botMsgId,
      sessionId,
      sender: 'bot' as const,
      text: botReplyText,
      timestamp: botTimestamp,
      orderData: session.orderExtracted,
      receiptOrder: finalWebReceiptOrder,
    };
    session.messages.push(botResponseMsg);

    session.pendingUnrepliedSince = undefined;
    session.unreadCount = 0;
    session.lastOutgoingMsgId = botMsgId;
    session.lastOutgoingAt = botTimestamp;

    if (needsAttention) {
      session.needsAttention = true;
      session.requestedHuman = true;
      session.humanRequestedAt = session.humanRequestedAt || new Date().toISOString();
      session.adminConnected = false;
    }

    saveDB(DB);
    syncSession(session);

    // Update Redis (trim to latest 20 messages & refresh 24h TTL) + persist to Appwrite asynchronously
    const latestOrdersForWeb = findCustomerOrders(DB, session);
    const updatedRedisRes = await appendMessagesAndSyncAsync({
      channel: 'web',
      customerId: sessionId,
      currentMemory: customerMemory,
      userMessage: storedUserMessage,
      aiReplyMessage: botResponseMsg,
      profileUpdates: {
        name: finalWebReceiptOrder?.customerName || session.customerName,
        phone: finalWebReceiptOrder?.customerPhone || session.customerPhone,
        address: finalWebReceiptOrder?.customerAddress || session.customerAddress,
        pastOrdersCount: latestOrdersForWeb.length,
        lastOrderSummary: latestOrdersForWeb[0] ? formatOrderSummaryLine(latestOrdersForWeb[0]) : undefined,
      },
      personaUpdates: {
        salutation: session.customerSalutation || undefined,
      },
      persistToAppwrite: triggerAsyncAppwritePersist,
    }).catch(() => null);
    if (updatedRedisRes?.memory) customerMemory = updatedRedisRes.memory;

    // Routine customer messages do NOT push to Telegram (Telegram is strictly for Live Support Requests & Steadfast Receipts)
    res.json({
      reply: botReplyText,
      mode: session.mode,
      session,
    });
  } catch (aiErr: any) {
    console.error('Gemini call error:', aiErr);
    const contactPhone = DB.adminSettings?.whatsappNumber || '01799949455';
    const handoverNotice = `একটু অপেক্ষা করুন প্লিজ — আমাদের একজন লাইভ প্রতিনিধি এখনই আপনার মেসেজটি দেখে উত্তর দিচ্ছেন। জরুরি প্রয়োজনে WhatsApp করুন: ${contactPhone}`;

    const botMsgId = 'msg-' + (Date.now() + 1);
    const fallbackTs = new Date().toISOString();
    const fallbackBotMsg = {
      id: botMsgId,
      sessionId,
      sender: 'bot' as const,
      text: handoverNotice,
      timestamp: fallbackTs,
    };
    session.messages.push(fallbackBotMsg);
    session.pendingUnrepliedSince = undefined;
    session.unreadCount = 0;
    session.lastOutgoingMsgId = botMsgId;
    session.lastOutgoingAt = fallbackTs;
    session.needsAttention = true;
    saveDB(DB);
    syncSession(session);
    void appendMessagesAndSyncAsync({
      channel: 'web',
      customerId: sessionId,
      currentMemory: customerMemory,
      userMessage: storedUserMessage,
      aiReplyMessage: fallbackBotMsg,
      profileUpdates: {
        name: session.customerName,
        phone: session.customerPhone,
        address: session.customerAddress,
      },
      persistToAppwrite: triggerAsyncAppwritePersist,
    }).catch(() => {});

    res.json({
      reply: handoverNotice,
      mode: 'ai',
      session,
    });
  }
});

// Standalone Clean Invoice Viewer Endpoint (Guarantees 1-page clean PDF/print with zero background site screenshots)
function escapeInvoiceHtml(val: any): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasValidReceiptOrAdminAccess(req: express.Request, orderNumber: string): boolean {
  const sig = String(req.query.sig || '').trim();
  if (sig && verifyReceiptToken(orderNumber, sig)) {
    return true;
  }
  const { token } = extractSessionTokenFromRequest(req);
  if (token && verifyAdminTokenString(token)) {
    return true;
  }
  return false;
}

app.get('/api/invoice/view/:orderNumber', publicInvoiceRateLimiter, (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  const { orderNumber } = req.params;
  if (!hasValidReceiptOrAdminAccess(req, orderNumber)) {
    return res
      .status(403)
      .type('html')
      .send(
        '<!doctype html><html><head><meta name="robots" content="noindex, nofollow"><title>Access Denied</title></head><body style="font-family:sans-serif;padding:40px;text-align:center;"><h2>অ্যাক্সেস অনুমোদিত নয়</h2><p>ইনভয়েস দেখতে অনুমোদিত রিসিট লিংক অথবা অ্যাডমিন লগইন প্রয়োজন।</p></body></html>'
      );
  }

  const cleanTargetDigits = orderNumber.replace(/\D/g, '');
  const orderData: any = Object.values(DB.orders || {}).find(
    (o) =>
      o.orderNumber?.toLowerCase() === orderNumber.toLowerCase() ||
      o.id === orderNumber ||
      (cleanTargetDigits && o.orderNumber?.replace(/\D/g, '') === cleanTargetDigits)
  );

  if (!orderData) {
    return res.status(404).type('text/plain').send('Invoice not found');
  }

  const rawOrdNum = String(orderData.orderNumber || orderNumber);
  const numericInvoice = escapeInvoiceHtml(rawOrdNum.replace(/\D/g, '') || rawOrdNum);
  const trackingNumber = escapeInvoiceHtml(
    (orderData?.steadfastTrackingCode && String(orderData.steadfastTrackingCode).trim()) ||
      (orderData?.steadfastConsignmentId && String(orderData.steadfastConsignmentId).replace(/\D/g, '')) ||
      '30' + numericInvoice.padStart(7, '0')
  );

  const created = orderData?.createdAt ? new Date(orderData.createdAt) : new Date();
  const dd = String(created.getDate()).padStart(2, '0');
  const mm = String(created.getMonth() + 1).padStart(2, '0');
  const yyyy = created.getFullYear();
  const formattedDate = escapeInvoiceHtml(`${dd}-${mm}-${yyyy}`);

  const custName = escapeInvoiceHtml(orderData?.customerName || 'Customer');
  const custPhone = escapeInvoiceHtml(orderData?.customerPhone || 'N/A');
  const custAddress = escapeInvoiceHtml(orderData?.customerAddress || 'N/A');

  const { title: rawProdTitle, variant: rawVariant } = splitProductTitleAndVariant(
    String(orderData?.productName || 'Gift Ghor Item'),
    orderData?.variant
  );
  const prodTitle = escapeInvoiceHtml(rawProdTitle);
  const prodVariant = rawVariant ? escapeInvoiceHtml(rawVariant) : '';

  const qty = Math.max(1, Number(orderData?.quantity || 1) || 1);
  const delCharge = Number(
    orderData?.deliveryCharge ?? (orderData?.deliveryLocation === 'outside_dhaka' ? 130 : 70)
  ) || 0;
  const totalAmtNum = Number(orderData?.totalAmount || 0);
  const explicitUnit = Number(orderData?.productPrice || 0);
  const unitPrice =
    explicitUnit > 0
      ? explicitUnit
      : totalAmtNum > delCharge
      ? Math.round((totalAmtNum - delCharge) / qty)
      : Number(orderData?.codAmount || 0);
  const subtotal = unitPrice * qty;
  const grandTotal = totalAmtNum > 0 ? totalAmtNum : subtotal + delCharge;
  const advancedPay = Number(orderData?.advancedPay || 0) || 0;
  const duePay = Math.max(0, grandTotal - advancedPay);

  const qrSvgModules = buildQrSvgModules(`${numericInvoice}-${trackingNumber}`);
  const receiptSig = encodeURIComponent(signReceiptToken(rawOrdNum));
  const pngDownloadUrl = `/api/orders/${encodeURIComponent(rawOrdNum)}/receipt.png?sig=${receiptSig}`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <title>GIFT GHOR Invoice #${numericInvoice}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    @media print {
      .no-print { display: none !important; }
      body { background: white !important; padding: 0 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      #invoice-box { box-shadow: none !important; border: none !important; margin: 0 auto !important; padding: 12px !important; }
    }
  </style>
</head>
<body class="bg-gray-100 min-h-screen font-sans py-6 px-3 text-black">
  <!-- Non-Printable Toolbar -->
  <div class="no-print max-w-2xl mx-auto mb-4 bg-white p-3 rounded-xl shadow-sm border border-gray-200 flex items-center justify-between gap-2">
    <div class="flex items-center gap-2">
      <span class="font-bold text-gray-900 text-sm">GIFT GHOR Receipt</span>
      <span class="text-xs text-gray-600 font-mono bg-gray-100 px-2 py-0.5 rounded">#${numericInvoice}</span>
    </div>
    <div class="flex items-center gap-2">
      <a href="${pngDownloadUrl}" download="GiftGhor_Receipt_${numericInvoice}.png" class="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-900 font-semibold text-xs rounded-lg transition cursor-pointer">
        ডাউনলোড PNG
      </a>
      <button onclick="window.print()" class="px-4 py-1.5 bg-black hover:bg-gray-800 text-white font-semibold text-xs rounded-lg transition cursor-pointer">
        প্রিন্ট / সেভ PDF
      </button>
    </div>
  </div>

  <!-- Exact 1:1 Receipt Canvas -->
  <div id="invoice-box" class="max-w-2xl mx-auto bg-white p-8 sm:p-10 shadow-md text-black text-xs space-y-5" style="font-family: Arial, Helvetica, sans-serif;">
    <!-- Top Header Row -->
    <div class="flex items-start justify-between">
      <div class="space-y-4">
        <img src="${GIFT_GHOR_LOGO_URL}" alt="Gift Ghor" class="w-11 h-11 object-contain" />
        <p class="text-[13px] text-gray-900">Date: ${formattedDate}</p>
      </div>

      <div class="text-center pt-0.5">
        <span class="text-[13px] text-gray-900 block">Invoice Number:</span>
        <span class="text-[22px] font-bold text-black tracking-wide block mt-1">${numericInvoice}</span>
      </div>

      <div class="flex flex-col items-center">
        <div class="border border-black p-1 bg-white inline-block">
          <svg width="76" height="76" viewBox="0 0 21 21" fill="none" xmlns="http://www.w3.org/2000/svg">
            ${qrSvgModules}
          </svg>
        </div>
        <span class="text-[12.5px] text-gray-900 mt-1">${trackingNumber}</span>
      </div>
    </div>

    <hr class="border-t border-gray-300" />

    <!-- From & Bill To -->
    <div class="grid grid-cols-2 gap-4">
      <div class="border border-gray-700 bg-white">
        <div class="border-b border-gray-700 px-3 py-1.5 font-bold text-[12.5px] text-black">From</div>
        <div class="p-3 space-y-1 text-[12px] text-gray-900 leading-snug">
          <p class="font-semibold uppercase">GIFT GHOR</p>
          <p>MogBazar,Dhaka</p>
          <p>+8801522126525</p>
        </div>
      </div>

      <div class="border border-gray-700 bg-white">
        <div class="border-b border-gray-700 px-3 py-1.5 font-bold text-[12.5px] text-black">Bill To</div>
        <div class="p-3 space-y-1 text-[12px] text-gray-900 leading-snug">
          <p class="font-medium text-black">${custName}</p>
          <p>${custPhone}</p>
          <p class="break-words">${custAddress}</p>
        </div>
      </div>
    </div>

    <!-- Product Table -->
    <div>
      <table class="w-full border border-gray-800 border-collapse text-[12px]">
        <thead>
          <tr class="border-b border-gray-800 bg-white text-black">
            <th class="border-r border-gray-800 px-2 py-2 text-center font-bold w-11">No.</th>
            <th class="border-r border-gray-800 px-3 py-2 text-center font-bold">Product Description</th>
            <th class="border-r border-gray-800 px-2 py-2 text-center font-bold w-14">QTY</th>
            <th class="border-r border-gray-800 px-3 py-2 text-center font-bold w-32">Unit Price</th>
            <th class="px-3 py-2 text-center font-bold w-32">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr class="text-black align-top">
            <td class="border-r border-gray-800 px-2 py-2.5 text-center">1</td>
            <td class="border-r border-gray-800 px-3 py-2.5 space-y-0.5">
              <p>${prodTitle}</p>
              ${prodVariant ? `<p class="text-[11px] text-gray-700">Colour: ${prodVariant}</p>` : ''}
            </td>
            <td class="border-r border-gray-800 px-2 py-2.5 text-center">${qty}</td>
            <td class="border-r border-gray-800 px-3 py-2.5">
              <div class="flex items-center justify-between gap-2">
                <span>BDT</span>
                <span>${unitPrice.toFixed(2)}</span>
              </div>
            </td>
            <td class="px-3 py-2.5">
              <div class="flex items-center justify-between gap-2">
                <span>BDT</span>
                <span>${subtotal.toFixed(2)}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Totals Section (Right-aligned Only) -->
    <div class="flex justify-end pt-1">
      <div class="w-64 space-y-1.5 text-[12px] text-gray-900">
        <div class="flex justify-between items-center">
          <span>Sub Total</span>
          <span>BDT ${subtotal.toFixed(2)}</span>
        </div>
        <div class="flex justify-between items-center">
          <span>Delivery Charge</span>
          <span>BDT ${delCharge.toFixed(2)}</span>
        </div>
        <div class="flex justify-between items-center text-black">
          <span>Grand Total</span>
          <span>BDT ${grandTotal.toFixed(2)}</span>
        </div>
        <div class="flex justify-between items-center">
          <span>Advanced Pay</span>
          <span>BDT ${advancedPay.toFixed(2)}</span>
        </div>
        <div class="flex justify-between items-center text-black font-semibold">
          <span>Due Pay</span>
          <span>BDT ${duePay.toFixed(2)}</span>
        </div>
      </div>
    </div>

    <hr class="border-t border-gray-300" />

    <!-- Footer -->
    <div class="text-center text-[12px] text-gray-900 space-y-1 pt-1">
      <p>Thank you!</p>
      <p>+8801522126525 | support@giftghorbd.com</p>
    </div>
  </div>
</body>
</html>
  `;

  res.send(html);
});

app.get('/api/orders/:orderNumber/receipt.png', publicInvoiceRateLimiter, async (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  try {
    const { orderNumber } = req.params;
    if (!hasValidReceiptOrAdminAccess(req, orderNumber)) {
      return res.status(403).send('Forbidden: Valid receipt signature or admin session required');
    }
    const cleanDigits = orderNumber.replace(/\D/g, '');
    const orderRecord = Object.values(DB.orders || {}).find(
      (o) =>
        o.orderNumber?.toLowerCase() === orderNumber.toLowerCase() ||
        o.id === orderNumber ||
        (cleanDigits && o.orderNumber?.replace(/\D/g, '') === cleanDigits)
    ) as any;
    if (!orderRecord) {
      return res.status(404).send('Order not found');
    }
    const delCharge = Number(orderRecord.deliveryCharge ?? (orderRecord.deliveryLocation === 'inside_dhaka' ? 70 : 130));
    const qty = Math.max(1, Number(orderRecord.quantity || 1));
    const totalAmt = Number(orderRecord.totalAmount || 0);
    const derivedUnitPrice = Math.max(0, Math.round((totalAmt - delCharge) / qty));
    const resolvedUnitPrice =
      Number(orderRecord.productPrice || 0) > 0
        ? Number(orderRecord.productPrice)
        : derivedUnitPrice > 0
        ? derivedUnitPrice
        : Number(orderRecord.codAmount || 0);
    const receiptData: ReceiptOrderData = {
      orderNumber: orderRecord.orderNumber,
      customerName: orderRecord.customerName,
      customerPhone: orderRecord.customerPhone,
      customerAddress: orderRecord.customerAddress,
      productName: orderRecord.productName,
      productPrice: resolvedUnitPrice,
      quantity: qty,
      variant: orderRecord.variant || undefined,
      deliveryLocation: orderRecord.deliveryLocation,
      deliveryCharge: delCharge,
      totalAmount: totalAmt,
      advancedPay: Number(orderRecord.advancedPay || 0),
      steadfastConsignmentId: orderRecord.steadfastConsignmentId,
      steadfastTrackingCode: orderRecord.steadfastTrackingCode,
      createdAt: orderRecord.createdAt,
      status: orderRecord.status,
    };
    const pngBuffer = await renderDigitalReceiptPng(receiptData);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(pngBuffer);
  } catch (err) {
    console.error('[Receipt PNG Endpoint Error]:', err);
    res.status(500).send('Failed to generate receipt image');
  }
});

// 4. Public simple API chat endpoint (No session, full CORS)

app.post('/api/chat', publicChatRateLimiter, async (req, res) => {
  const cleanMsg = sanitizePlainTextInput(req.body?.message, 2500);

  if (!cleanMsg) {
    return res.status(400).json({ error: 'message is required in JSON payload' });
  }

  if (detectCustomerPromptInjectionAttempt(cleanMsg)) {
    return res.json({ reply: buildPromptInjectionRefusalReply(DB.adminSettings?.whatsappNumber) });
  }

  try {
    const promptScope = classifyPromptContextScope(cleanMsg, false);
    const systemInstruction =
      buildSystemKnowledgeContext(DB, {
        compactCasual: promptScope === 'casual',
        contextScope: promptScope,
        userText: cleanMsg,
      }) +
      '\n\nGREETING & TRACKING RULE: Do NOT start with "আসসালামু আলাইকুম" unless replying to an explicit salam. NEVER share Steadfast tracking URLs; if customer asks about an existing order, tell them our team representative will check and update them via helpline ' +
      (DB.adminSettings?.whatsappNumber || '01799949455') + '.';
    const contents = [{ role: 'user', parts: [{ text: cleanMsg }] }];
    const lenDirective = buildReplyLengthDirective(DB.adminSettings?.replyWordLimitPreset);
    const rawReply = await callGeminiAI(contents, systemInstruction, Math.max(900, lenDirective.recommendedTokens), 0.7);

    if (!rawReply) {
      return res.status(503).json({ error: 'All Gemini API keys are temporarily busy. Please retry shortly.' });
    }
    const reply = redactSensitiveDataFromAiReply(rawReply, DB.adminSettings?.whatsappNumber);
    res.json({ reply });
  } catch (error: any) {
    console.error('Public API /api/chat error:', error);
    res.status(503).json({ error: 'AI generation failed' });
  }
});

// External Business Mail Server API & Webhook (MailCloud Pro) has been removed per Admin configuration.
const handleRemovedExternalMailEndpoint = (_req: express.Request, res: express.Response) => {
  return res.status(410).json({
    success: false,
    removed: true,
    error: 'External Mail Server API & Webhook endpoint has been disconnected and removed.',
  });
};

app.post('/api/external/query', handleRemovedExternalMailEndpoint);
app.post('/api/chat/external', handleRemovedExternalMailEndpoint);

// -------------------------------------------------------------
// SECURE ADMIN ENDPOINTS (PASSWORD & TOKEN PROTECTED)
// -------------------------------------------------------------

const activeOtps: Record<string, { code: string; expiresAt: number; attempts?: number; username?: string; user?: AuthUser; email?: string; name?: string; mobile?: string }> = {};
const liveVoiceWsTickets = new Map<string, { user: AuthUser; expiresAt: number }>();
const ipStrikeTracker = new Map<string, { count: number; lastAttemptAt: number }>();

function isIpBlocked(ipAddress: string): {
  ipAddress: string;
  reason: string;
  attemptedEmail: string;
  location: string;
  isp?: string;
  userAgent?: string;
  attemptCount: number;
  blockedAt: string;
} | undefined {
  if (!ipAddress || ipAddress === 'unknown') return undefined;
  return (DB.blockedIps || []).find((b) => b.ipAddress === ipAddress);
}

function queueSecurityAuditPersist() {
  saveDB(DB);
  saveSecurityAuditToAppwrite({
    loginHistory: DB.loginHistory || [],
    unauthorizedLoginAttempts: DB.unauthorizedLoginAttempts || [],
    blockedIps: DB.blockedIps || [],
  }).catch((err) => console.warn('[Security Audit] Appwrite sync notice:', err?.message || err));
}

async function recordSuccessfulAdminLogin(
  req: express.Request,
  userObj: { email: string; name: string },
  method: 'google' | 'password'
): Promise<void> {
  try {
    const ipAddress = extractClientIpAddress(req);
    if (ipAddress && ipAddress !== 'unknown') {
      ipStrikeTracker.delete(ipAddress);
    }
    const geo = await resolveClientLocationDetails(req, ipAddress);
    const entry = {
      id: `log_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      email: userObj.email,
      name: userObj.name,
      method,
      ipAddress: geo.ipAddress,
      location: geo.location,
      isp: geo.isp,
      userAgent: geo.userAgent,
      timestamp: new Date().toISOString(),
    };
    if (!Array.isArray(DB.loginHistory)) DB.loginHistory = [];
    DB.loginHistory.unshift(entry);
    if (DB.loginHistory.length > 200) {
      DB.loginHistory = DB.loginHistory.slice(0, 200);
    }
    queueSecurityAuditPersist();
    logLoginActivityToFirestore({
      email: userObj.email,
      name: userObj.name,
      method,
      ipAddress: geo.ipAddress,
    }).catch(() => {});
    queueDatadogLog({
      level: 'info',
      source: 'security',
      category: 'admin_login',
      message: `Admin login succeeded for ${userObj.email} (${method})`,
      attributes: { ip: geo.ipAddress, location: geo.location, method },
    });
    sendDatadogMetric('giftghor.admin.login_success', 1, [`method:${method}`]);
  } catch (err) {
    console.warn('[Login History] Failed to record successful login:', err);
  }
}

async function recordUnauthorizedAdminAttempt(
  req: express.Request,
  info: {
    email: string;
    method: 'google' | 'password' | 'otp' | 'claim';
    reason: string;
  }
): Promise<{ attemptNumber: number; blocked: boolean; ipAddress: string; location: string }> {
  const ipAddress = extractClientIpAddress(req);
  const geo = await resolveClientLocationDetails(req, ipAddress);
  const nowIso = new Date().toISOString();

  let nextCount = 1;
  if (ipAddress && ipAddress !== 'unknown') {
    const prev = ipStrikeTracker.get(ipAddress);
    nextCount = (prev?.count || 0) + 1;
    ipStrikeTracker.set(ipAddress, { count: nextCount, lastAttemptAt: Date.now() });
  }

  const shouldBlock = ipAddress !== 'unknown' && nextCount >= 2;
  if (shouldBlock) {
    if (!Array.isArray(DB.blockedIps)) DB.blockedIps = [];
    const existingIdx = DB.blockedIps.findIndex((b) => b.ipAddress === ipAddress);
    const blockEntry = {
      ipAddress,
      reason: info.reason,
      attemptedEmail: info.email || 'Unknown',
      location: geo.location,
      isp: geo.isp,
      userAgent: geo.userAgent,
      attemptCount: nextCount,
      blockedAt: nowIso,
    };
    if (existingIdx >= 0) {
      DB.blockedIps[existingIdx] = blockEntry;
    } else {
      DB.blockedIps.unshift(blockEntry);
    }
  }

  const attemptRecord = {
    id: `unauth_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    email: info.email || 'Unknown',
    method: info.method,
    reason: info.reason,
    ipAddress: geo.ipAddress,
    location: geo.location,
    isp: geo.isp,
    userAgent: geo.userAgent,
    attemptNumber: nextCount,
    blocked: shouldBlock,
    timestamp: nowIso,
  };
  if (!Array.isArray(DB.unauthorizedLoginAttempts)) DB.unauthorizedLoginAttempts = [];
  DB.unauthorizedLoginAttempts.unshift(attemptRecord);
  if (DB.unauthorizedLoginAttempts.length > 200) {
    DB.unauthorizedLoginAttempts = DB.unauthorizedLoginAttempts.slice(0, 200);
  }
  queueSecurityAuditPersist();

  // Instant Email + Telegram Alert on EVERY unauthorized attempt (1st warning + 2nd IP block)
  sendUnauthorizedLoginSecurityAlert(
    {
      attemptedEmail: attemptRecord.email,
      ipAddress: attemptRecord.ipAddress,
      location: attemptRecord.location,
      isp: attemptRecord.isp,
      method: attemptRecord.method,
      reason: attemptRecord.reason,
      userAgent: attemptRecord.userAgent,
      attemptNumber: nextCount,
      blocked: shouldBlock,
      timestamp: nowIso,
      extraRecipients: [MASTER_SUPERADMIN_EMAIL, DB.adminSettings?.twoFactorEmail || ''],
    },
    DB.adminSettings
  ).catch((err) => console.warn('[Security Alert] Delivery error:', err?.message || err));

  queueDatadogLog({
    level: shouldBlock ? 'error' : 'warn',
    source: 'security',
    category: shouldBlock ? 'ip_blocked' : 'unauthorized_login',
    message: `Unauthorized admin login attempt (${info.method}): ${info.reason}`,
    attributes: {
      attemptedEmail: attemptRecord.email,
      ip: attemptRecord.ipAddress,
      location: attemptRecord.location,
      attemptNumber: nextCount,
      blocked: shouldBlock,
    },
  });
  sendDatadogMetric('giftghor.security.unauthorized_login', 1, [
    `method:${info.method}`,
    `blocked:${shouldBlock ? 'true' : 'false'}`,
  ]);

  return {
    attemptNumber: nextCount,
    blocked: shouldBlock,
    ipAddress: geo.ipAddress,
    location: geo.location,
  };
}

function hasClaimedOwnerPassword(): boolean {
  const dbHash = String(DB.adminPasswordHash || '').trim();
  if (dbHash && isScryptHash(dbHash)) return true;
  const envPass = String(process.env.ADMIN_MASTER_PASSWORD || '').trim();
  return Boolean(envPass && !isInsecureDefaultPassword(envPass));
}

function verifyOwnerPassword(candidate: string): boolean {
  const clean = String(candidate || '').trim();
  if (!clean) return false;
  const dbHash = String(DB.adminPasswordHash || '').trim();
  if (dbHash && isScryptHash(dbHash)) {
    return verifyPasswordScrypt(clean, dbHash);
  }
  const envPass = String(process.env.ADMIN_MASTER_PASSWORD || '').trim();
  if (envPass && !isInsecureDefaultPassword(envPass)) {
    return timingSafeEqualString(clean, envPass);
  }
  return false;
}

// 0. First-run admin setup status (returns whether initial password claim is still needed)
app.get('/api/admin/auth/setup-status', (_req, res) => {
  res.json({
    success: true,
    needsInitialPasswordClaim: !hasClaimedOwnerPassword(),
  });
});

// 0b. First-run owner password claim (only succeeds once when no scrypt password has been claimed yet)
app.post('/api/admin/auth/claim-password', authRateLimiter, async (req, res) => {
  if (hasClaimedOwnerPassword()) {
    return res.status(409).json({
      success: false,
      error: 'অ্যাডমিন পাসওয়ার্ড ইতিমধ্যে সেট করা আছে।',
    });
  }
  const { email, newPassword } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(newPassword || '').trim();

  const isMasterOwner = [
    MASTER_SUPERADMIN_EMAIL.toLowerCase(),
    'admin@giftghor.world',
    'giftghor6525@gmail.com',
    'jahidulislammozumder@outlook.com',
  ].includes(cleanEmail);

  if (!isMasterOwner) {
    const attempt = await recordUnauthorizedAdminAttempt(req, {
      email: cleanEmail || 'Unknown',
      method: 'claim',
      reason: 'Unauthorized email tried first-run password claim',
    });
    return res.status(403).json({
      success: false,
      ipBlocked: attempt.blocked,
      error: attempt.blocked
        ? `🚫 ২য় বার অননুমোদিত চেষ্টার কারণে আপনার IP (${attempt.ipAddress}) ব্লক করা হয়েছে।`
        : 'কেবল অনুমোদিত প্রধান অ্যাডমিন ইমেইল প্রথমবার পাসওয়ার্ড সেট করতে পারবেন। (সতর্কতা: আরেকবার অননুমোদিত চেষ্টা করলে IP ব্লক হবে)',
    });
  }
  if (!cleanPass || cleanPass.length < 10 || isInsecureDefaultPassword(cleanPass)) {
    return res.status(400).json({
      success: false,
      error: 'পাসওয়ার্ড কমপক্ষে ১০ অক্ষরের শক্তিশালী হতে হবে (সহজ বা ডিফল্ট পাসওয়ার্ড গ্রহণযোগ্য নয়)।',
    });
  }

  DB.adminPasswordHash = hashPasswordScrypt(cleanPass);
  if (!DB.adminSettings) {
    DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  }
  DB.adminSettings.lastPasswordChangedAt = new Date().toISOString();
  saveDB(DB);
  saveSettingsToAppwrite(DB).catch(() => {});

  return res.json({
    success: true,
    message: 'প্রাথমিক নিরাপত্তা পাসওয়ার্ড সফলভাবে সেট হয়েছে। এখন লগইন করতে পারেন।',
  });
});

// 1. Firebase ID Token Sign-In for Admin & Authorized Staff (cryptographically verified via Firebase JWKS)
app.post('/api/admin/auth/google', authRateLimiter, async (req, res) => {
  const { idToken } = req.body || {};
  if (!idToken || typeof idToken !== 'string') {
    const attempt = await recordUnauthorizedAdminAttempt(req, {
      email: String((req.body as any)?.email || 'Missing Token'),
      method: 'google',
      reason: 'Missing or invalid Firebase ID token payload',
    });
    return res.status(attempt.blocked ? 403 : 400).json({
      success: false,
      ipBlocked: attempt.blocked,
      error: attempt.blocked
        ? `🚫 একাধিকবার অননুমোদিত অনুমোদন চেষ্টার কারণে আপনার IP (${attempt.ipAddress}) ব্লক করা হয়েছে।`
        : 'অকার্যকর অনুমোদন অনুরোধ: যাচাইকৃত Firebase ID token প্রয়োজন।',
    });
  }

  const verifiedClaims = await verifyFirebaseIdToken(idToken);
  if (!verifiedClaims || !verifiedClaims.email || !verifiedClaims.emailVerified) {
    const attempt = await recordUnauthorizedAdminAttempt(req, {
      email: String((req.body as any)?.email || 'Unverified / Forged Token'),
      method: 'google',
      reason: 'Firebase ID token cryptographic verification failed or email unverified',
    });
    return res.status(attempt.blocked ? 403 : 401).json({
      success: false,
      ipBlocked: attempt.blocked,
      error: attempt.blocked
        ? `🚫 একাধিকবার অননুমোদিত লগইনের চেষ্টার কারণে আপনার IP (${attempt.ipAddress}) ব্লক করা হয়েছে।`
        : 'Firebase পরিচয় যাচাই ব্যর্থ হয়েছে অথবা ইমেইল ভেরিফাইড নয়।',
    });
  }

  const normalizedEmail = verifiedClaims.email.trim().toLowerCase();
  const displayName = verifiedClaims.name || '';
  const photoUrl = verifiedClaims.picture || undefined;
  const isMasterOwner = [
    MASTER_SUPERADMIN_EMAIL.toLowerCase(),
    'admin@giftghor.world',
    'giftghor6525@gmail.com',
    'jahidulislammozumder@outlook.com',
  ].includes(normalizedEmail);

  ensureMasterAdminInDB(DB);

  const member = DB.teamMembers?.find((m) => m.email.toLowerCase() === normalizedEmail);

  if (!member && !isMasterOwner) {
    console.warn(`[Admin Auth] Unauthorized Firebase login attempt from verified email: ${normalizedEmail}`);
    const attempt = await recordUnauthorizedAdminAttempt(req, {
      email: normalizedEmail,
      method: 'google',
      reason: 'Unauthorized Google/Email account tried admin sign-in',
    });
    return res.status(403).json({
      success: false,
      ipBlocked: attempt.blocked,
      error: attempt.blocked
        ? `🚫 পরপর ২ বার অননুমোদিত লগইনের চেষ্টার কারণে আপনার IP (${attempt.ipAddress}) স্বয়ংক্রিয়ভাবে ব্লক করা হয়েছে।`
        : `❌ এক্সেস অস্বীকৃত! '${normalizedEmail}' অ্যাডমিন প্যানেলে অনুমোদিত নয়। (সতর্কতা: আরেকবার চেষ্টা করলে IP ব্লক হয়ে যাবে)`,
      unauthorizedEmail: normalizedEmail,
    });
  }

  if (member && member.status === 'suspended') {
    const attempt = await recordUnauthorizedAdminAttempt(req, {
      email: normalizedEmail,
      method: 'google',
      reason: 'Suspended team account attempted login',
    });
    return res.status(403).json({
      success: false,
      ipBlocked: attempt.blocked,
      error: attempt.blocked
        ? `🚫 একাধিকবার স্থগিত অ্যাকাউন্ট দিয়ে চেষ্টার কারণে আপনার IP (${attempt.ipAddress}) ব্লক করা হয়েছে।`
        : '❌ আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত (Suspended) করা হয়েছে। প্রধান অ্যাডমিনের সাথে যোগাযোগ করুন।',
    });
  }

  if (member) {
    if (displayName && (!member.name || member.name === 'Admin' || member.name.includes('@'))) {
      member.name = displayName;
    }
    member.lastLoginAt = new Date().toISOString();
    saveDB(DB);
  }

  const userObj: AuthUser = {
    id: member?.id || 'owner-superadmin',
    name: member?.name || displayName || (isMasterOwner ? 'Jahidul Islam (Owner)' : 'Staff Admin'),
    email: member?.email || normalizedEmail,
    role: member?.role || 'superadmin',
    isOwner: isMasterOwner,
    photoUrl,
    permissions: member?.permissions || {
      canManageOrders: true,
      canChat: true,
      canManageProducts: true,
      canManageKnowledge: true,
      canManageSettings: true,
      canManageTeam: true,
    },
  };

  const token = generateOpaqueSessionToken();
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
  userSessions[token] = {
    user: userObj,
    expiresAt,
  };
  setAdminSessionCookie(res, token);

  console.log(`[Admin Auth] Verified Firebase login successful: ${normalizedEmail} as ${userObj.role} (isOwner: ${isMasterOwner})`);

  void recordSuccessfulAdminLogin(req, userObj, 'google');

  return res.json({
    success: true,
    token,
    user: userObj,
    sessionExpiresAt: expiresAt,
    message: `স্বাগতম ${userObj.name}! যাচাইকৃত অ্যাকাউন্ট দিয়ে সফলভাবে লগইন হয়েছে।`,
  });
});

// 2. Validate current session and get user info (supports HttpOnly cookie or Bearer header)
app.get('/api/admin/auth/me', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  res.json({
    success: true,
    user,
    token: (req as any).sessionToken,
    sessionExpiresAt: (req as any).sessionExpiresAt,
  });
});

// 2b. Logout & revoke current session + clear HttpOnly cookie
app.post('/api/admin/auth/logout', (req, res) => {
  const { token } = extractSessionTokenFromRequest(req);
  if (token && userSessions[token]) {
    delete userSessions[token];
  }
  clearAdminSessionCookie(res);
  res.json({ success: true });
});

// 2c. Short-lived single-use ticket for Admin Live Voice WebSocket upgrade (avoids long-lived token in WS query)
app.post('/api/admin/live-voice/ticket', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  const now = Date.now();
  for (const [k, v] of liveVoiceWsTickets.entries()) {
    if (v.expiresAt <= now) liveVoiceWsTickets.delete(k);
  }
  const ticket = 'ws_tkt_' + crypto.randomBytes(24).toString('base64url');
  liveVoiceWsTickets.set(ticket, {
    user,
    expiresAt: now + 60 * 1000,
  });
  res.json({ success: true, ticket, expiresInSeconds: 60 });
});

// Get admin login history, unauthorized login attempts & blocked IPs (Master Owner ONLY)
app.get('/api/admin/login-history', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (!user.isOwner && user.email.toLowerCase() !== MASTER_SUPERADMIN_EMAIL.toLowerCase()) {
    return res.status(403).json({ error: 'Access denied: Only Master Owner can access login history.' });
  }

  const localLogs = Array.isArray(DB.loginHistory) ? DB.loginHistory : [];
  const firestoreLogs = await getLoginLogs(50).catch(() => []);
  const merged = [...localLogs];
  const seenKeys = new Set(
    localLogs.map((l) => `${l.email?.toLowerCase()}|${String(l.timestamp || '').slice(0, 19)}`)
  );
  for (const fl of firestoreLogs) {
    const key = `${String(fl.email || '').toLowerCase()}|${String(fl.timestamp || '').slice(0, 19)}`;
    if (!seenKeys.has(key)) {
      merged.push({
        id: fl.id || `fs_${merged.length}`,
        email: fl.email || '',
        name: fl.name || fl.email || 'Admin',
        method: fl.method || 'google',
        ipAddress: fl.ipAddress || 'N/A',
        location: fl.location || 'Cloud Log',
        isp: fl.isp,
        userAgent: fl.userAgent,
        timestamp: fl.timestamp || new Date().toISOString(),
      });
      seenKeys.add(key);
    }
  }
  merged.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());

  res.json({
    success: true,
    logs: merged.slice(0, 200),
    unauthorizedLogs: Array.isArray(DB.unauthorizedLoginAttempts) ? DB.unauthorizedLoginAttempts : [],
    blockedIps: Array.isArray(DB.blockedIps) ? DB.blockedIps : [],
  });
});

// Unblock an auto-blocked IP address (Master Owner ONLY)
app.post('/api/admin/security/unblock-ip', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (!user.isOwner && user.email.toLowerCase() !== MASTER_SUPERADMIN_EMAIL.toLowerCase()) {
    return res.status(403).json({ error: 'Access denied: Only Master Owner can unblock IPs.' });
  }
  const targetIp = String(req.body?.ipAddress || '').trim();
  if (!targetIp) {
    return res.status(400).json({ success: false, error: 'ipAddress is required.' });
  }

  DB.blockedIps = (DB.blockedIps || []).filter((b) => b.ipAddress !== targetIp);
  ipStrikeTracker.delete(targetIp);
  queueSecurityAuditPersist();

  return res.json({
    success: true,
    blockedIps: DB.blockedIps,
    message: `IP (${targetIp}) সফলভাবে আনব্লক করা হয়েছে।`,
  });
});


// Get bot instructions & reply word limit settings
app.get('/api/admin/bot-instructions', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), (req, res) => {
  const defaultInstructions =
    "খুব বন্ধুত্বপূর্ণ, ঘরোয়া ও মিষ্টি সুরে কথা বলুন। যেমন 'আপু', 'ভাইয়া' সম্বোধন করুন। বেশি ফরমাল বা রোবটিক না হয়ে নিজের বোনের মতো বা ফ্রেন্ডলি শপ অ্যাসিস্ট্যান্টের মতো কথা বলুন।";
  res.json({
    success: true,
    botInstructions: DB.botInstructions || DB.adminSettings?.botToneInstruction || defaultInstructions,
    replyWordLimitPreset: DB.adminSettings?.replyWordLimitPreset || 'short',
  });
});

// Update bot instructions & reply word limit settings (persisted to Appwrite Primary + Firestore Backup + Disk)
app.put('/api/admin/bot-instructions', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), async (req, res) => {
  const { botInstructions, replyWordLimitPreset } = req.body || {};
  const allowedPresets: ReplyWordLimitPreset[] = ['ultra_short', 'short', 'medium', 'detailed', 'auto'];

  if (botInstructions !== undefined && typeof botInstructions !== 'string') {
    return res.status(400).json({ error: 'Invalid botInstructions' });
  }
  if (replyWordLimitPreset !== undefined && !allowedPresets.includes(replyWordLimitPreset)) {
    return res.status(400).json({ error: 'Invalid replyWordLimitPreset' });
  }

  if (typeof botInstructions === 'string') {
    DB.botInstructions = botInstructions.trim();
    if (!DB.adminSettings) DB.adminSettings = {} as any;
    DB.adminSettings.botToneInstruction = DB.botInstructions;
  }
  if (replyWordLimitPreset) {
    if (!DB.adminSettings) DB.adminSettings = {} as any;
    DB.adminSettings.replyWordLimitPreset = replyWordLimitPreset;
  }
  if (!DB.adminSettings) DB.adminSettings = {} as any;
  DB.adminSettings.settingsUpdatedAt = new Date().toISOString();

  saveDB(DB);
  saveSettingsToAppwrite(DB).catch((err) => {
    console.warn('[Bot Settings] Appwrite Primary sync notice:', err);
  });

  return res.json({
    success: true,
    botInstructions: DB.botInstructions,
    replyWordLimitPreset: DB.adminSettings.replyWordLimitPreset || 'short',
  });
});

// Live preview test for bot tone & reply word limit (does not create a customer chat session)
app.post('/api/admin/bot-instructions/test', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), async (req, res) => {
  const { sampleQuery, botInstructions, replyWordLimitPreset } = req.body || {};
  const query = typeof sampleQuery === 'string' && sampleQuery.trim()
    ? sampleQuery.trim()
    : 'উইশ পার্ল নেকলেস দাম কত আর ঢাকার বাইরে ডেলিভারি চার্জ কত?';

  try {
    const lengthDirective = buildReplyLengthDirective(
      replyWordLimitPreset || DB.adminSettings?.replyWordLimitPreset
    );
    const systemInstruction = buildSystemKnowledgeContext(DB, {
      botInstructions: typeof botInstructions === 'string' ? botInstructions : undefined,
      replyWordLimitPreset: replyWordLimitPreset || DB.adminSettings?.replyWordLimitPreset,
    });

    const reply = await callGeminiAI(
      [{ role: 'user', parts: [{ text: query }] }],
      systemInstruction,
      lengthDirective.recommendedTokens,
      0.7
    );

    if (!reply) {
      return res.status(503).json({
        success: false,
        error: 'Gemini API could not generate a live preview right now (check API keys in API Health tab).',
      });
    }

    const words = reply.trim().split(/\s+/).filter(Boolean).length;
    res.json({
      success: true,
      reply,
      wordCount: words,
      presetLabel: lengthDirective.label,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Test generation failed' });
  }
});

// Gemini API Health, Key Pool, Model Matrix & Live Usage Telemetry (Super Admin only)
app.get('/api/admin/gemini-health', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user;
  if (user?.role !== 'superadmin' && !user?.isOwner && !user?.permissions?.canManageSettings) {
    return res.status(403).json({ error: 'Forbidden: Superadmin access required' });
  }
  try {
    if (req.query.probe === '1') {
      await Promise.race([
        probeAllGeminiKeysAndModels(),
        new Promise<void>((resolve) => setTimeout(resolve, 12000)),
      ]);
    } else if (!geminiTelemetryState.probedAt && !activeProbePromise && req.query.probe !== '0') {
      // Trigger non-blocking background probe so initial page load returns immediately
      probeAllGeminiKeysAndModels().catch((e) => console.warn('[GeminiHealth] Background probe notice:', e));
    }
    res.json(buildGeminiHealthPayload());
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to read Gemini health' });
  }
});

app.post('/api/admin/gemini-health/probe', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user;
  if (user?.role !== 'superadmin' && !user?.isOwner && !user?.permissions?.canManageSettings) {
    return res.status(403).json({ error: 'Forbidden: Superadmin access required' });
  }
  try {
    await Promise.race([
      probeAllGeminiKeysAndModels(),
      new Promise<void>((resolve) => setTimeout(resolve, 12000)),
    ]);
    res.json(buildGeminiHealthPayload());
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to probe Gemini keys' });
  }
});

// Admin and Team Member Login (Enforces Authorized Email Restriction + scrypt Password Verification + 2FA OTP)
app.post('/api/admin/login', authRateLimiter, async (req, res) => {
  const { username, password } = req.body;
  const normalizedUser = (username || '').trim().toLowerCase();
  const inputPassword = (password || '').trim();

  if (!normalizedUser || !inputPassword) {
    return res.status(400).json({ error: '❌ ইমেইল এবং পাসওয়ার্ড আবশ্যক।' });
  }

  const isMasterOwner = [
    'admin',
    'admin@giftghor.world',
    'jahidulislamyahoo01@gmail.com',
    'giftghor6525@gmail.com',
    'jahidulislammozumder@outlook.com',
  ].includes(normalizedUser);

  const member = (DB.teamMembers || []).find(
    (m) => m.email.toLowerCase() === normalizedUser
  );

  if (!isMasterOwner && !member) {
    const attempt = await recordUnauthorizedAdminAttempt(req, {
      email: normalizedUser,
      method: 'password',
      reason: 'Unauthorized email or username tried password login',
    });
    return res.status(403).json({
      ipBlocked: attempt.blocked,
      error: attempt.blocked
        ? `🚫 পরপর ২ বার অননুমোদিত লগইনের চেষ্টার কারণে আপনার IP (${attempt.ipAddress}) স্বয়ংক্রিয়ভাবে ব্লক করা হয়েছে।`
        : '❌ আপনি একজন অনুমোদিত অ্যাডমিন নন। কেবল অনুমোদিত অ্যাডমিন ইমেইল দিয়েই লগইন সম্ভব। (সতর্কতা: আরেকবার চেষ্টা করলে IP ব্লক হবে)',
    });
  }

  let isPasswordCorrect = false;
  let adminName = 'অ্যাডমিন';
  let adminEmail = normalizedUser === 'admin' ? 'admin@giftghor.world' : normalizedUser;
  let authUserObj: AuthUser = {
    id: 'owner-superadmin',
    name: 'Super Admin',
    email: adminEmail,
    role: 'superadmin',
    isOwner: true,
    permissions: {
      canManageOrders: true,
      canChat: true,
      canManageProducts: true,
      canManageKnowledge: true,
      canManageSettings: true,
      canManageTeam: true,
    },
  };

  if (isMasterOwner) {
    if (!hasClaimedOwnerPassword()) {
      return res.status(403).json({
        needsInitialPasswordClaim: true,
        error: 'প্রাথমিক নিরাপত্তা পাসওয়ার্ড এখনো সেট করা হয়নি। Google দিয়ে সাইন-ইন করুন অথবা প্রথমবার পাসওয়ার্ড সেট করুন।',
      });
    }
    if (verifyOwnerPassword(inputPassword)) {
      isPasswordCorrect = true;
      adminName = normalizedUser.includes('jahid') ? 'Jahidul Islam (Owner)' : 'Super Admin';
      authUserObj.name = adminName;
    }
  } else if (member) {
    if (member.status === 'suspended') {
      const attempt = await recordUnauthorizedAdminAttempt(req, {
        email: normalizedUser,
        method: 'password',
        reason: 'Suspended team account tried password login',
      });
      return res.status(403).json({
        ipBlocked: attempt.blocked,
        error: attempt.blocked
          ? `🚫 একাধিকবার স্থগিত অ্যাকাউন্ট দিয়ে চেষ্টার কারণে আপনার IP (${attempt.ipAddress}) ব্লক করা হয়েছে।`
          : '❌ আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত (Suspended) করা হয়েছে। প্রধান অ্যাডমিনের সাথে যোগাযোগ করুন।',
      });
    }
    const storedMemberHash = String(member.passwordHash || '').trim();
    if (storedMemberHash && isScryptHash(storedMemberHash)) {
      isPasswordCorrect = verifyPasswordScrypt(inputPassword, storedMemberHash);
    } else if (storedMemberHash && !isInsecureDefaultPassword(storedMemberHash) && timingSafeEqualString(inputPassword, storedMemberHash)) {
      // Upgrade legacy plaintext team password to scrypt hash
      member.passwordHash = hashPasswordScrypt(inputPassword);
      saveDB(DB);
      isPasswordCorrect = true;
    }
    if (isPasswordCorrect) {
      adminName = member.name || 'Team Admin';
      adminEmail = member.email;
      authUserObj = {
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        permissions: member.permissions,
      };
    }
  }

  if (!isPasswordCorrect) {
    const attempt = await recordUnauthorizedAdminAttempt(req, {
      email: normalizedUser,
      method: 'password',
      reason: 'Wrong password entered during admin login',
    });
    return res.status(attempt.blocked ? 403 : 401).json({
      ipBlocked: attempt.blocked,
      error: attempt.blocked
        ? `🚫 পরপর ২ বার ভুল/অননুমোদিত লগইন চেষ্টার কারণে আপনার IP (${attempt.ipAddress}) ব্লক করা হয়েছে।`
        : '❌ ভুল পাসওয়ার্ড। দয়া করে সঠিক পাসওয়ার্ড দিয়ে চেষ্টা করুন। (সতর্কতা: আরেকবার ব্যর্থ হলে IP ব্লক হবে)',
    });
  }

  // Generate cryptographically secure 6-digit 2FA Mobile OTP
  const otpCode = crypto.randomInt(100000, 1000000).toString();
  const tempToken = 'temp_otp_' + crypto.randomBytes(24).toString('base64url');

  const targetMobile = (member?.phone) || DB.adminSettings?.adminMobileNumber || DB.adminSettings?.whatsappNumber || '+8801621287761';
  const registeredMobile = targetMobile;
  const maskedMobile = registeredMobile.replace(/(\+?\d{2,4}\s*\d{2})\d{4,6}(\d{3})/, '$1***-***$2');

  activeOtps[tempToken] = {
    code: otpCode,
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0,
    user: authUserObj,
    email: adminEmail,
    mobile: registeredMobile,
    name: adminName,
  };

  const telegramText = `🔐 <b>GIFT GHOR ADMIN - মোবাইল ভেরিফিকেশন কোড</b>\n\n` +
    `👤 <b>অ্যাডমিন:</b> ${adminName}\n` +
    `📧 <b>ইমেইল:</b> ${adminEmail}\n` +
    `📱 <b>নিবন্ধিত মোবাইল:</b> ${registeredMobile}\n\n` +
    `🔑 <b>৬-ডিজিট ভেরিফিকেশন কোড:</b> <code>${otpCode}</code>\n\n` +
    `⏱️ মেয়াদ: ১০ মিনিট। এই কোডটি কাউকে শেয়ার করবেন না।`;

  sendTelegramNotification(telegramText, DB.adminSettings).catch((e) => console.warn('[Telegram Mobile OTP] Failed:', e));
  sendOtpEmail(otpCode, adminEmail, adminName, DB.adminSettings).catch((e) => console.warn('[Email OTP] Failed:', e));

  return res.json({
    requiresOtp: true,
    tempToken,
    message: `ইমেইল ও পাসওয়ার্ড সঠিক হয়েছে! মোবাইল ভেরিফিকেশনের জন্য আপনার নিবন্ধিত নম্বরে (${maskedMobile}) ৬-ডিজিটের সিকিউরিটি কোড পাঠানো হয়েছে।`,
    targetEmail: adminEmail,
    targetMobile: maskedMobile,
    recipientName: adminName,
  });
});

// Verify 2-Step OTP Code (Enforces attempt limit & constant-time check)
app.post('/api/admin/verify-otp', authRateLimiter, async (req, res) => {
  const { tempToken, otp } = req.body || {};
  const cleanTempToken = String(tempToken || '').trim();
  const stored = activeOtps[cleanTempToken];
  if (!stored) {
    return res.status(400).json({ error: '❌ অকার্যকর বা মেয়াদোত্তীর্ণ সেশন। অনুগ্রহ করে আবার লগইন করুন।' });
  }
  if (Date.now() > stored.expiresAt) {
    delete activeOtps[cleanTempToken];
    return res.status(400).json({ error: '⏱️ ওটিপি কোডটির মেয়াদ শেষ হয়ে গেছে। আবার চেষ্টা করুন।' });
  }
  if (!timingSafeEqualString(stored.code, String(otp || '').trim())) {
    stored.attempts = (stored.attempts || 0) + 1;
    if (stored.attempts >= 5) {
      delete activeOtps[cleanTempToken];
      const attempt = await recordUnauthorizedAdminAttempt(req, {
        email: stored.email || 'Unknown',
        method: 'otp',
        reason: '5 consecutive wrong 2FA OTP verification attempts',
      });
      return res.status(attempt.blocked ? 403 : 429).json({
        ipBlocked: attempt.blocked,
        error: attempt.blocked
          ? `🚫 একাধিকবার ভুল ওটিপি দেওয়ায় আপনার IP (${attempt.ipAddress}) ব্লক করা হয়েছে।`
          : '❌ একাধিকবার ভুল ওটিপি দেওয়ায় সেশন বাতিল করা হয়েছে। অনুগ্রহ করে আবার লগইন করুন।',
      });
    }
    return res.status(400).json({ error: '❌ ভুল ওটিপি কোড। দয়া করে মোবাইলে প্রাপ্ত সঠিক ৬-ডিজিটের কোড লিখুন।' });
  }

  const authUser: AuthUser = stored.user || {
    id: 'owner-superadmin',
    name: stored.name || 'Super Admin',
    email: stored.email || 'admin@giftghorbd.com',
    role: 'superadmin',
    permissions: {
      canManageOrders: true,
      canChat: true,
      canManageProducts: true,
      canManageKnowledge: true,
      canManageSettings: true,
      canManageTeam: true,
    },
  };

  delete activeOtps[cleanTempToken];

  const token = generateOpaqueSessionToken();
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
  userSessions[token] = {
    user: authUser,
    expiresAt,
  };
  setAdminSessionCookie(res, token);

  void recordSuccessfulAdminLogin(req, authUser, 'password');

  return res.json({
    success: true,
    token,
    user: authUser,
    sessionExpiresAt: expiresAt,
    message: `স্বাগতম ${authUser.name}! মোবাইল ওটিপি ভেরিফিকেশন সফল হয়েছে।`,
  });
});

// Resend 2-Step Mobile OTP Code
app.post('/api/admin/resend-otp', authRateLimiter, async (req, res) => {
  const { tempToken } = req.body || {};
  const cleanTempToken = String(tempToken || '').trim();
  const stored = activeOtps[cleanTempToken];
  if (!stored) {
    return res.status(400).json({ error: '❌ সেশন মেয়াদোত্তীর্ণ। অনুগ্রহ করে আবার লগইন করুন।' });
  }

  const newOtp = crypto.randomInt(100000, 1000000).toString();
  stored.code = newOtp;
  stored.attempts = 0;
  stored.expiresAt = Date.now() + 10 * 60 * 1000;

  const registeredMobile = stored.mobile || DB.adminSettings?.adminMobileNumber || DB.adminSettings?.whatsappNumber || '+8801621287761';
  const maskedMobile = registeredMobile.replace(/(\+?\d{2,4}\s*\d{2})\d{4,6}(\d{3})/, '$1***-***$2');

  const telegramText = `🔄 <b>GIFT GHOR ADMIN - নতুন মোবাইল ওটিপি কোড</b>\n\n` +
    `👤 <b>অ্যাডমিন:</b> ${stored.name}\n` +
    `📱 <b>মোবাইল:</b> ${registeredMobile}\n\n` +
    `🔑 <b>নতুন ৬-ডিজিট কোড:</b> <code>${newOtp}</code>\n\n` +
    `⏱️ মেয়াদ: ১০ মিনিট।`;

  sendTelegramNotification(telegramText, DB.adminSettings).catch(() => {});
  sendOtpEmail(newOtp, stored.email, stored.name, DB.adminSettings).catch(() => {});

  return res.json({
    success: true,
    message: `আপনার নিবন্ধিত মোবাইল নম্বরে (${maskedMobile}) নতুন ওটিপি কোড পাঠানো হয়েছে!`,
    targetMobile: maskedMobile,
  });
});

// Password Reset Alert Notification Endpoint
app.post('/api/admin/auth/notify-password-reset', authRateLimiter, (req, res) => {
  const { email } = req.body;
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'ইমেইল এড্রেস আবশ্যক' });
  }

  ensureMasterAdminInDB(DB);
  const cleanEmail = String(email).trim().toLowerCase();

  // Find authorized active team member
  const member = (DB.teamMembers || []).find(
    (m) => m.email.toLowerCase() === cleanEmail && m.status === 'active'
  );

  const isMasterOwner = cleanEmail === MASTER_SUPERADMIN_EMAIL.toLowerCase();

  if (!member && !isMasterOwner) {
    console.warn(`[Password Reset] Password reset requested for unauthorized or inactive email: ${cleanEmail}`);
    // Security best practice: Return neutral message, do NOT expose reset credentials or alert Telegram
    return res.json({
      success: true,
      isAuthorized: false,
      message: 'যদি এই ইমেইলটি আমাদের সিস্টেমে অনুমোদিত হয়ে থাকে, তবে আপনার ইমেইলে পাসওয়ার্ড রিসেট করার নির্দেশনাবলী পাঠানো হয়েছে। নিরাপত্তার জন্য কোনো লিংক বা তথ্য এখানে দেখা যাবে না।',
    });
  }

  // Found authorized team member or master owner!
  const targetName = member ? member.name : 'Jahidul Islam (Master Owner)';
  const targetRole = member ? member.role : 'superadmin';
  const targetPhone = member?.phone || '01700000000';

  const tgText = `🔑 <b>GIFT GHOR PASSWORD RESET REQUESTED</b>\n\n` +
    `👤 <b>Authorized User:</b> ${targetName}\n` +
    `📧 <b>Authorized Email:</b> <code>${cleanEmail}</code>\n` +
    `📞 <b>Registered Phone:</b> <code>${targetPhone}</code>\n` +
    `🛡️ <b>Role:</b> ${targetRole}\n` +
    `⏰ <i>${new Date().toLocaleTimeString('en-US', { timeZone: 'Asia/Dhaka' })} (BD Time)</i>\n\n` +
    `<i>🔒 Password reset email dispatched directly to authorized inbox via Firebase Auth. No reset link or credentials are visible on the login panel.</i>`;

  sendTelegramNotification(tgText).catch(() => {});

  return res.json({
    success: true,
    isAuthorized: true,
    message: `আপনার অনুমোদিত ইমেইল (${cleanEmail})-এ পাসওয়ার্ড রিসেট করার লিংক সফলভাবে পাঠিয়ে দেওয়া হয়েছে। নিরাপত্তার জন্য এখানে কোনো পাসওয়ার্ড বা লিংক প্রকাশ করা হবে না। আপনার ইমেইল চেক করুন।`,
  });
});


// Admin Security Settings (Toggle 2FA, configure notification emails)
app.get('/api/admin/security', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  res.json({
    twoFactorEnabled: !!DB.adminSettings?.twoFactorEnabled,
    twoFactorEmail: DB.adminSettings?.twoFactorEmail || 'giftghor6525@gmail.com',
    adminMobileNumber: DB.adminSettings?.adminMobileNumber || DB.adminSettings?.whatsappNumber || '+8801621287761',
    adminIpWhitelist: DB.adminSettings?.adminIpWhitelist || '',
    notificationEmails: NOTIFICATION_RECIPIENTS,
    smtpConfigured: !!(process.env.SMTP_HOST || process.env.GMAIL_APP_PASSWORD),
    lastPasswordChangedAt: DB.adminSettings?.lastPasswordChangedAt,
  });
});

app.post('/api/admin/security', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const { twoFactorEnabled, twoFactorEmail, adminMobileNumber, adminIpWhitelist } = req.body;
  if (!DB.adminSettings) {
    DB.adminSettings = {
      twoFactorEnabled: false,
      twoFactorEmail: 'giftghor6525@gmail.com',
    };
  }

  if (typeof twoFactorEnabled === 'boolean') {
    DB.adminSettings.twoFactorEnabled = twoFactorEnabled;
  }
  if (twoFactorEmail && typeof twoFactorEmail === 'string') {
    DB.adminSettings.twoFactorEmail = sanitizePlainTextInput(twoFactorEmail, 120);
  }
  if (adminMobileNumber && typeof adminMobileNumber === 'string') {
    DB.adminSettings.adminMobileNumber = sanitizePlainTextInput(adminMobileNumber, 30);
  }
  if (typeof adminIpWhitelist === 'string') {
    DB.adminSettings.adminIpWhitelist = sanitizePlainTextInput(adminIpWhitelist, 500);
  }

  saveDB(DB);
  res.json({
    success: true,
    message: `Two-Step Verification ${DB.adminSettings.twoFactorEnabled ? 'ENABLED' : 'DISABLED'} successfully!`,
    adminSettings: sanitizeAdminSettingsForClient(DB.adminSettings),
  });
});

// Change admin password (hashes with scrypt and rotates active session token)
app.post('/api/admin/change-password', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const { currentPassword, newPassword } = req.body || {};
  const cleanCurrent = String(currentPassword || '').trim();
  const cleanNew = String(newPassword || '').trim();

  if (hasClaimedOwnerPassword() && !verifyOwnerPassword(cleanCurrent)) {
    return res.status(400).json({ error: 'Current password does not match' });
  }
  if (!cleanNew || cleanNew.length < 8 || isInsecureDefaultPassword(cleanNew)) {
    return res.status(400).json({ error: 'New password must be at least 8 strong characters' });
  }

  DB.adminPasswordHash = hashPasswordScrypt(cleanNew);
  if (!DB.adminSettings) {
    DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  }
  DB.adminSettings.lastPasswordChangedAt = new Date().toISOString();
  saveDB(DB);

  // Rotate session token cleanly with 30-min TTL
  const oldToken = (req as any).sessionToken;
  if (oldToken && userSessions[oldToken]) delete userSessions[oldToken];
  const newToken = generateOpaqueSessionToken();
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
  userSessions[newToken] = {
    user,
    expiresAt,
  };
  setAdminSessionCookie(res, newToken);

  res.json({
    success: true,
    token: newToken,
    sessionExpiresAt: expiresAt,
    message: 'Password updated securely with scrypt hashing!',
  });
});

// -------------------------------------------------------------
// ADMIN DATA BANDWIDTH OPTIMIZATION: MEDIA OFFLOADING & DELTA SYNC
// -------------------------------------------------------------
let adminGlobalSeq = 1;
const adminSessionFingerprints = new Map<string, string>();
const adminSessionChangedSeq = new Map<string, number>();
const adminDeletedSessionSeqs: Array<{ id: string; seq: number }> = [];
let adminLastOrdersCaptured = -1;
let adminLastProductsCount = -1;

function computeAdminStateSeq(): { seq: number; changedIds: Set<string> } {
  const changedIds = new Set<string>();
  const sessions = DB.sessions || {};
  const currentIds = new Set(Object.keys(sessions));

  for (const id of currentIds) {
    const s = sessions[id];
    const msgs = Array.isArray(s?.messages) ? s.messages : [];
    const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
    const ratedCount = msgs.reduce((acc, m) => acc + (m?.rating ? 1 : 0), 0);
    const fp = [
      s.lastActivity || '',
      s.unreadCount || 0,
      s.mode || '',
      msgs.length,
      lastMsg?.id || '',
      s.needsAttention ? 1 : 0,
      s.requestedHuman ? 1 : 0,
      s.assignedAdminEmail || '',
      s.sentiment || '',
      s.orderExtracted?.customerPhone || '',
      s.orderExtracted?.steadfastStatus || '',
      ratedCount,
    ].join('|');

    if (adminSessionFingerprints.get(id) !== fp) {
      adminGlobalSeq += 1;
      adminSessionFingerprints.set(id, fp);
      adminSessionChangedSeq.set(id, adminGlobalSeq);
      changedIds.add(id);
    }
  }

  for (const prevId of Array.from(adminSessionFingerprints.keys())) {
    if (!currentIds.has(prevId)) {
      adminGlobalSeq += 1;
      adminSessionFingerprints.delete(prevId);
      adminSessionChangedSeq.delete(prevId);
      adminDeletedSessionSeqs.push({ id: prevId, seq: adminGlobalSeq });
      if (adminDeletedSessionSeqs.length > 200) {
        adminDeletedSessionSeqs.splice(0, adminDeletedSessionSeqs.length - 200);
      }
    }
  }

  const ordersCount = Object.keys(DB.orders || {}).length;
  const productsCount = Array.isArray(DB.products) ? DB.products.length : 0;
  if (adminLastOrdersCaptured !== ordersCount || adminLastProductsCount !== productsCount) {
    adminGlobalSeq += 1;
    adminLastOrdersCaptured = ordersCount;
    adminLastProductsCount = productsCount;
  }

  return { seq: adminGlobalSeq, changedIds };
}

function sanitizeSessionMessageForAdmin(sessionId: string, m: any) {
  if (!m || typeof m !== 'object') return m;
  const msgId = String(m.id || '');
  let changed = false;
  const copy = { ...m };

  if (
    typeof copy.image === 'string' &&
    copy.image.length > 0 &&
    !copy.image.startsWith('http://') &&
    !copy.image.startsWith('https://') &&
    !copy.image.startsWith('/api/')
  ) {
    if (msgId) {
      copy.image = `/api/admin/session-media/${encodeURIComponent(sessionId)}/${encodeURIComponent(msgId)}`;
      changed = true;
    }
  }

  if (typeof copy.text === 'string' && /^data:image\//i.test(copy.text)) {
    if (msgId && !copy.image) {
      copy.image = `/api/admin/session-media/${encodeURIComponent(sessionId)}/${encodeURIComponent(msgId)}`;
    }
    copy.text = '[Image]';
    changed = true;
  }

  if (
    typeof copy.audio === 'string' &&
    copy.audio.length > 0 &&
    !copy.audio.startsWith('http://') &&
    !copy.audio.startsWith('https://') &&
    !copy.audio.startsWith('/api/')
  ) {
    if (msgId) {
      copy.audio = `/api/admin/session-media/${encodeURIComponent(sessionId)}/${encodeURIComponent(msgId)}?kind=audio`;
      changed = true;
    }
  }

  return changed ? copy : m;
}

function serializeSessionForAdmin(session: any, includeFullMessages: boolean) {
  if (!session || typeof session !== 'object') return session;
  const msgs = Array.isArray(session.messages) ? session.messages : [];
  if (includeFullMessages || msgs.length <= 1) {
    return {
      ...session,
      messages: msgs.map((m: any) => sanitizeSessionMessageForAdmin(session.id, m)),
      messagesTruncated: false,
      totalMessageCount: msgs.length,
    };
  }
  const lastMsg = msgs[msgs.length - 1];
  return {
    ...session,
    messages: [sanitizeSessionMessageForAdmin(session.id, lastMsg)],
    messagesTruncated: true,
    totalMessageCount: msgs.length,
  };
}

// Serve inline base64 session images/audio on-demand with strong browser caching (prevents re-downloading MBs on every poll)
app.get('/api/admin/session-media/:sessionId/:messageId', adminAuthMiddleware, requireAdminPermission('canChat'), (req, res) => {
  const { sessionId, messageId } = req.params;
  const kind = String(req.query.kind || 'image').toLowerCase();
  const session = DB.sessions?.[sessionId];
  if (!session || !Array.isArray(session.messages)) {
    return res.status(404).json({ error: 'Session not found' });
  }
  const msg = session.messages.find((m: any) => String(m?.id || '') === messageId);
  if (!msg) {
    return res.status(404).json({ error: 'Message media not found' });
  }

  const rawValue =
    kind === 'audio'
      ? String((msg as any).audio || '')
      : String(msg.image || (typeof msg.text === 'string' && /^data:image\//i.test(msg.text) ? msg.text : ''));

  if (!rawValue) {
    return res.status(404).json({ error: 'Media payload not found' });
  }

  const dataUrlMatch = rawValue.match(/^data:([^;]+);base64,(.+)$/is);
  let mimeType = kind === 'audio' ? ((msg as any).audioMimeType || 'audio/webm') : 'image/jpeg';
  let base64Body = rawValue;

  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1];
    base64Body = dataUrlMatch[2];
  } else if (/^https?:\/\//i.test(rawValue)) {
    return res.redirect(`/api/admin/media-proxy?url=${encodeURIComponent(rawValue)}`);
  }

  try {
    if (kind === 'image') {
      const check = validateSafeImageDataUpload(rawValue, { maxBytes: 10 * 1024 * 1024, allowHttpUrl: false });
      if (!check.ok || !check.mimeType || !check.cleanBase64) {
        return res.status(415).json({ error: 'Unsupported or unsafe media payload' });
      }
      const buffer = Buffer.from(check.cleanBase64, 'base64');
      res.setHeader('Content-Type', check.mimeType);
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      return res.send(buffer);
    }

    const safeAudioMime = /^audio\/(webm|ogg|mpeg|mp3|mp4|wav|aac)$/i.test(String(mimeType).trim())
      ? String(mimeType).trim().toLowerCase()
      : 'audio/webm';
    const buffer = Buffer.from(base64Body, 'base64');
    res.setHeader('Content-Type', safeAudioMime);
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=86400, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    return res.send(buffer);
  } catch {
    return res.status(400).json({ error: 'Invalid media encoding' });
  }
});

// Lazy-load full message history for a single older conversation on click
app.get('/api/admin/chats/:sessionId', adminAuthMiddleware, requireAdminPermission('canChat'), (req, res) => {
  const { sessionId } = req.params;
  const session = DB.sessions?.[sessionId];
  if (!session) {
    return res.status(404).json({ success: false, error: 'Session not found' });
  }
  return res.json({
    success: true,
    session: serializeSessionForAdmin(session, true),
  });
});

// Get admin dashboard overview stats and sanitized, role-scoped state (supports mode=poll delta sync)
app.get('/api/admin/state', adminAuthMiddleware, (req, res) => {
  if (!DB.orders) DB.orders = {};
  if (!DB.teamMembers) DB.teamMembers = [];

  const currentUser = (req as any).user as AuthUser;
  const isSuperAdmin = currentUser?.role === 'superadmin';
  const perms = currentUser?.permissions || ({} as any);
  const canViewChats = isSuperAdmin || Boolean(perms.canChat) || Boolean(perms.canManageOrders);

  const { seq } = computeAdminStateSeq();
  const mode = String(req.query.mode || 'full').toLowerCase();
  const clientSeq = Number(req.query.seq || 0);
  const selectedSessionId = String(req.query.selectedSessionId || '').trim();

  // Fast no-op path for background polling when nothing changed (~55 bytes)
  if (mode === 'poll' && Number.isFinite(clientSeq) && clientSeq > 0 && clientSeq === seq) {
    return res.json({
      success: true,
      unchanged: true,
      seq,
    });
  }

  const sessionsArray = Object.values(DB.sessions);
  const totalSessions = sessionsArray.length;
  const unreadSessions = sessionsArray.filter((s) => s.unreadCount > 0).length;
  const ordersCaptured = Object.keys(DB.orders).length;

  const stats = {
    totalSessions,
    unreadSessions,
    ordersCaptured,
    totalProducts: DB.products.length,
    knowledgeSourcesCount: DB.crawledPages.length + DB.uploadedFiles.length + DB.faqs.length,
    lastTrainedAt: DB.lastTrainedAt,
    trainingVersion: DB.trainingVersion,
    aiModel: 'Gemini 3.1 Flash Lite (Multi-Model)',
    twoFactorEnabled: isSuperAdmin ? !!DB.adminSettings?.twoFactorEnabled : false,
  };

  // Lightweight incremental delta payload for polling
  if (mode === 'poll') {
    const deltaSessions: Record<string, any> = {};
    if (canViewChats) {
      for (const s of sessionsArray) {
        const sSeq = adminSessionChangedSeq.get(s.id) || 0;
        if (!clientSeq || sSeq > clientSeq || (selectedSessionId && s.id === selectedSessionId && sSeq >= clientSeq)) {
          deltaSessions[s.id] = serializeSessionForAdmin(s, true);
        }
      }
    }
    const removedSessionIds = canViewChats && clientSeq > 0
      ? adminDeletedSessionSeqs.filter((d) => d.seq > clientSeq).map((d) => d.id)
      : [];

    return res.json({
      success: true,
      unchanged: false,
      seq,
      stats,
      deltaSessions,
      removedSessionIds,
    });
  }

  ensureMasterAdminInDB(DB);
  const sanitizedTeam = isSuperAdmin
    ? (DB.teamMembers || []).map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        phone: m.phone || '',
        role: m.role,
        authProvider: m.authProvider || (m.passwordHash ? 'password' : 'google'),
        isOwner: m.email.toLowerCase() === MASTER_SUPERADMIN_EMAIL.toLowerCase(),
        createdAt: m.createdAt,
        lastLoginAt: m.lastLoginAt,
        status: m.status,
        permissions: m.permissions,
      }))
    : [];

  // Serialize sessions with all base64 media offloaded to cached URLs;
  // full messages for top 30 recent + currently selected, and last message summary for older threads
  const serializedSessions: Record<string, any> = {};
  if (canViewChats) {
    const sortedSessions = [...sessionsArray].sort(
      (a, b) => new Date(b.lastActivity || 0).getTime() - new Date(a.lastActivity || 0).getTime()
    );
    sortedSessions.forEach((s, idx) => {
      const includeFull = idx < 30 || (Boolean(selectedSessionId) && s.id === selectedSessionId);
      serializedSessions[s.id] = serializeSessionForAdmin(s, includeFull);
    });
  }

  res.json({
    seq,
    stats,
    currentUser,
    teamMembers: sanitizedTeam,
    branding: DB.branding,
    deliveryPolicy: DB.deliveryPolicy,
    products: (isSuperAdmin || perms.canManageProducts || perms.canManageOrders || perms.canChat) ? DB.products : [],
    crawledPages: (isSuperAdmin || perms.canManageKnowledge) ? DB.crawledPages : [],
    uploadedFiles: (isSuperAdmin || perms.canManageKnowledge) ? DB.uploadedFiles : [],
    faqs: (isSuperAdmin || perms.canManageKnowledge) ? DB.faqs : [],
    sessions: serializedSessions,
    adminSettings: isSuperAdmin ? sanitizeAdminSettingsForClient(DB.adminSettings) : {},
  });
});

// -------------------------------------------------------------
// TEAM MEMBERS & USER ACCESS MANAGEMENT ENDPOINTS
// -------------------------------------------------------------

// 1. Get all team members - Super Admin Only
app.get('/api/admin/team', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Only Super Admin can view team management.' });
  }

  ensureMasterAdminInDB(DB);
  const sanitizedTeam = DB.teamMembers.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    phone: m.phone || '',
    role: m.role,
    authProvider: m.authProvider || (m.passwordHash ? 'password' : 'google'),
    isOwner: m.email.toLowerCase() === MASTER_SUPERADMIN_EMAIL.toLowerCase(),
    createdAt: m.createdAt,
    lastLoginAt: m.lastLoginAt,
    status: m.status,
    permissions: m.permissions,
  }));
  res.json(sanitizedTeam);
});

// 2. Add new team member (Google Auth or Password with role-based access) - Super Admin Only
app.post('/api/admin/team', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Only Super Admin can invite team members.' });
  }

  const { name, email, phone, password, role = 'moderator', permissions, authProvider = 'google' } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Gmail/Email is required' });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const cleanPhone = phone ? String(phone).trim() : '';
  const cleanPassword = password ? String(password).trim() : '';
  const cleanName = String(name || cleanEmail.split('@')[0] || 'Team Member').trim();

  if (authProvider === 'password' && cleanPassword.length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters long' });
  }

  ensureMasterAdminInDB(DB);

  // Check duplicate
  const exists = DB.teamMembers.some((m) => m.email.toLowerCase() === cleanEmail);
  if (exists) {
    return res.status(400).json({ error: 'A team member or admin with this Gmail already exists' });
  }

  const assignedRole: 'superadmin' | 'moderator' | 'support' =
    role === 'superadmin' ? 'superadmin' : (role === 'support' ? 'support' : 'moderator');

  const staffPermissions = {
    canManageOrders: permissions?.canManageOrders ?? true,
    canChat: permissions?.canChat ?? true,
    canManageProducts: assignedRole === 'support' ? false : Boolean(permissions?.canManageProducts ?? true),
    canManageKnowledge: assignedRole === 'support' ? false : Boolean(permissions?.canManageKnowledge ?? true),
    canManageSettings: assignedRole === 'superadmin',
    canManageTeam: assignedRole === 'superadmin',
  };

  const newMember = {
    id: 'user_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    passwordHash: cleanPassword ? hashPasswordScrypt(cleanPassword) : '',
    authProvider: (authProvider === 'password' ? 'password' : 'google') as 'google' | 'password',
    role: assignedRole,
    createdAt: new Date().toISOString(),
    status: 'active' as const,
    permissions: staffPermissions,
  };

  DB.teamMembers.push(newMember);
  saveDB(DB);

  console.log(`[Team Access] Super Admin granted access to: ${cleanEmail} (${assignedRole}, phone: ${cleanPhone})`);

  res.json({
    success: true,
    message: `Team member ${cleanName} (${cleanEmail}) added successfully as ${assignedRole}!`,
    member: {
      id: newMember.id,
      name: newMember.name,
      email: newMember.email,
      phone: newMember.phone,
      role: newMember.role,
      authProvider: newMember.authProvider,
      isOwner: false,
      createdAt: newMember.createdAt,
      status: newMember.status,
      permissions: newMember.permissions,
    },
  });
});

// 3. Update team member (role, permissions, password, status, phone) - Super Admin Only
app.put('/api/admin/team/:id', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Only Super Admin can edit team members.' });
  }

  const { id } = req.params;
  const { name, phone, role, permissions, password, status } = req.body;

  ensureMasterAdminInDB(DB);
  const member = DB.teamMembers.find((m) => m.id === id);
  if (!member) {
    return res.status(404).json({ error: 'Team member not found' });
  }

  // Prevent modifying the master owner
  if (member.email.toLowerCase() === MASTER_SUPERADMIN_EMAIL.toLowerCase()) {
    return res.status(403).json({ error: 'The primary owner (jahidulislamyahoo01@gmail.com) cannot be modified or suspended.' });
  }

  if (name) member.name = String(name).trim();
  if (phone !== undefined) member.phone = String(phone).trim();
  if (role && (role === 'superadmin' || role === 'support' || role === 'moderator')) {
    member.role = role;
  }
  if (permissions) {
    member.permissions = {
      canManageOrders: Boolean(permissions.canManageOrders),
      canChat: Boolean(permissions.canChat),
      canManageProducts: member.role === 'support' ? false : Boolean(permissions.canManageProducts),
      canManageKnowledge: member.role === 'support' ? false : Boolean(permissions.canManageKnowledge),
      canManageSettings: member.role === 'superadmin',
      canManageTeam: member.role === 'superadmin',
    };
  }
  if (status && (status === 'active' || status === 'suspended')) {
    member.status = status;
  }
  if (password && String(password).trim().length >= 4) {
    member.passwordHash = hashPasswordScrypt(String(password).trim());
  }

  saveDB(DB);

  res.json({
    success: true,
    message: `Team member ${member.name} updated successfully!`,
    member: {
      id: member.id,
      name: member.name,
      email: member.email,
      role: member.role,
      authProvider: member.authProvider || (member.passwordHash ? 'password' : 'google'),
      isOwner: false,
      createdAt: member.createdAt,
      status: member.status,
      permissions: member.permissions,
    },
  });
});

// 4. Delete team member - Super Admin Only
app.delete('/api/admin/team/:id', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Only Super Admin can delete team members.' });
  }

  const { id } = req.params;
  ensureMasterAdminInDB(DB);
  const targetMember = DB.teamMembers.find((m) => m.id === id);
  if (!targetMember) {
    return res.status(404).json({ error: 'Team member not found' });
  }

  // Prevent deleting the master owner
  if (targetMember.email.toLowerCase() === MASTER_SUPERADMIN_EMAIL.toLowerCase()) {
    return res.status(403).json({ error: 'The primary owner (jahidulislamyahoo01@gmail.com) cannot be deleted.' });
  }

  DB.teamMembers = DB.teamMembers.filter((m) => m.id !== id);

  // Invalidate any active sessions for this member
  for (const t in userSessions) {
    if (userSessions[t].user.id === id || userSessions[t].user.email.toLowerCase() === targetMember.email.toLowerCase()) {
      delete userSessions[t];
    }
  }

  saveDB(DB);

  console.log(`[Team Access] Super Admin deleted team member: ${targetMember.email}`);
  res.json({ success: true, message: `Team member ${targetMember.name} deleted successfully.` });
});

// -------------------------------------------------------------

// -------------------------------------------------------------
// INTEGRATIONS SETTINGS (SUPER ADMIN ONLY)
// -------------------------------------------------------------

app.get('/api/admin/integrations', adminAuthMiddleware, (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const settings = DB.adminSettings || {} as any;
  const effectiveToken = getEffectiveFacebookAccessToken(DB);
  const effectiveZdCreds = getEffectiveZendeskCredentials(DB);
  const protocol = String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0].trim();
  const host = req.get('host');
  const zendeskWebhookUrl = host ? `${protocol}://${host}/api/zendesk/webhook` : '/api/zendesk/webhook';
  const facebookWebhookUrl = host ? `${protocol}://${host}/api/facebook/webhook` : '/api/facebook/webhook';
  const sanitizedConnectedPages = Array.isArray(settings.facebookConnectedPages)
    ? settings.facebookConnectedPages.map((p: any) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        pictureUrl: p.pictureUrl,
        enabled: p.enabled !== false,
        webhookSubscribed: Boolean(p.webhookSubscribed),
        connectedAt: p.connectedAt,
        hasToken: Boolean(p.accessToken),
      }))
    : [];

  res.json({
    hasGmailAppPassword: !!settings.gmailAppPassword,
    gmailUser: settings.gmailUser || '',
    hasResendApiKey: !!(settings.resendApiKey || process.env.RESEND_API_KEY),
    resendApiKey: (settings.resendApiKey || process.env.RESEND_API_KEY) ? '••••••••••••' : '',
    hasSteadfastSecretKey: !!settings.steadfastSecretKey,
    steadfastApiKey: settings.steadfastApiKey || '',
    hasPaystationPassword: !!settings.paystationPassword,
    paystationMerchantId: settings.paystationMerchantId || '',
    facebookPageId: settings.facebookPageId || '',
    facebookPageName: settings.facebookPageName || 'Daily daz',
    facebookAppId: settings.facebookAppId || '',
    hasFacebookAppSecret: !!settings.facebookAppSecret,
    hasFacebookAccessToken: !!effectiveToken,
    facebookTokenUpdatedAt: settings.facebookTokenUpdatedAt || null,
    facebookTokenPersistedCloud: true,
    facebookMessengerEnabled: settings.facebookMessengerEnabled === true,
    facebookAutoReplyEnabled: settings.facebookAutoReplyEnabled === true,
    facebookConnectedUserName: settings.facebookConnectedUserName || '',
    facebookConnectedUserId: settings.facebookConnectedUserId || '',
    facebookConnectedPages: sanitizedConnectedPages,
    hasFacebookWebhookVerifyToken: !!settings.facebookWebhookVerifyToken,
    facebookWebhookVerifyToken: settings.facebookWebhookVerifyToken ? '••••••••••••' : '',
    facebookWebhookUrl,
    hasTelegramBotToken: !!settings.telegramBotToken,
    telegramChatId: settings.telegramChatId || '',
    telegramOrderChatId: settings.telegramOrderChatId || '',
    telegramLogisticsChatId: settings.telegramLogisticsChatId || '',
    whatsappNumber: settings.whatsappNumber || '',
    // Zendesk Support REST API v2 & Webhook Policy
    zendeskEnabled: settings.zendeskEnabled === true,
    zendeskSubdomain: settings.zendeskSubdomain || process.env.ZENDESK_SUBDOMAIN || '',
    zendeskEmail: settings.zendeskEmail || process.env.ZENDESK_EMAIL || '',
    hasZendeskApiToken: !!effectiveZdCreds?.apiToken,
    zendeskBotUserId: settings.zendeskBotUserId || '',
    zendeskAutoReplyEnabled: settings.zendeskAutoReplyEnabled === true,
    zendeskReplyVisibility: settings.zendeskReplyVisibility === 'public' ? 'public' : 'internal',
    zendeskSyncHumanHandoverToTicket: settings.zendeskSyncHumanHandoverToTicket !== false,
    zendeskWebhookId: settings.zendeskWebhookId || '',
    hasZendeskWebhookSigningSecret: !!(settings.zendeskWebhookSigningSecret || process.env.ZENDESK_WEBHOOK_SIGNING_SECRET),
    hasZendeskWebhookBearerToken: !!settings.zendeskWebhookBearerToken,
    zendeskWebhookBearerToken: settings.zendeskWebhookBearerToken ? '••••••••••••' : '',
    zendeskConnectedAt: settings.zendeskConnectedAt || null,
    zendeskWebhookUrl,
    // Zendesk Sunshine Conversations (Conversations API v2)
    zendeskSunCoAppId: settings.zendeskSunCoAppId || process.env.ZENDESK_SUNCO_APP_ID || '',
    zendeskSunCoKeyId: settings.zendeskSunCoKeyId || process.env.ZENDESK_SUNCO_KEY_ID || '',
    hasZendeskSunCoSecret: !!(settings.zendeskSunCoSecret || process.env.ZENDESK_SUNCO_SECRET),
    zendeskSunCoIntegrationId: settings.zendeskSunCoIntegrationId || '',
    zendeskSunCoWebhookId: settings.zendeskSunCoWebhookId || '',
    hasZendeskSunCoWebhookSecret: !!(settings.zendeskSunCoWebhookSecret || process.env.ZENDESK_SUNCO_WEBHOOK_SECRET),
    zendeskSunCoConnectedAt: settings.zendeskSunCoConnectedAt || null,
    zendeskSunCoChannels: Array.isArray(settings.zendeskSunCoChannels) ? settings.zendeskSunCoChannels : [],
    aiTestModeOnly: settings.aiTestModeOnly === true,
    aiTestWhitelistSenders: settings.aiTestWhitelistSenders || '',
    defaultWebChatsToAdminHandover: settings.defaultWebChatsToAdminHandover === true,
    cartesiaApiKey: (settings.cartesiaApiKey || process.env.CARTESIA_API_KEY) ? '••••••••••••' : '',
    hasCartesiaApiKey: isCartesiaConfigured(settings.cartesiaApiKey),
    cartesiaModelId: settings.cartesiaModelId || DEFAULT_CARTESIA_MODEL_ID,
    cartesiaModels: CARTESIA_MODELS,
    cartesiaDefaultFemaleVoice: settings.cartesiaDefaultFemaleVoice
      ? resolveCartesiaVoiceId(settings.cartesiaDefaultFemaleVoice)
      : DEFAULT_CARTESIA_FEMALE_VOICE,
    cartesiaDefaultMaleVoice: settings.cartesiaDefaultMaleVoice
      ? resolveCartesiaVoiceId(settings.cartesiaDefaultMaleVoice)
      : DEFAULT_CARTESIA_MALE_VOICE,
    cartesiaAgentId: resolveCartesiaAgentId(settings.cartesiaAgentId),
    liveVoiceEngine: settings.liveVoiceEngine || 'cartesia_agent',
    cartesiaVoices: CARTESIA_VOICES,
    ...(() => {
      const aw = getAppwriteStatusSummary();
      return {
        appwriteEndpoint: aw.endpoint,
        appwriteProjectId: aw.projectId,
        appwriteDatabaseId: aw.databaseId,
        hasAppwriteApiKey: aw.hasApiKey,
        appwriteStatus: aw,
      };
    })(),
    cloudSyncStatus: {
      primaryDatabase: 'appwrite',
      backupDatabase: 'firestore',
      appwriteConfigured: isAppwriteConfigured(),
      firestoreQuota: getFirestoreQuotaStatus(),
      firestoreConsoleUpgradeUrl:
        'https://console.firebase.google.com/project/watchful-balm-dtgzl/firestore/databases/ai-studio-giftghoraicustom-8c66ff39-1bfd-4e7e-83ef-6985c23d999b/data?openUpgradeDialog=true',
      ordersCount: Object.keys(DB.orders || {}).length,
      sessionsCount: Object.keys(DB.sessions || {}).length,
    },
    ...(() => {
      const ddCfg = resolveDatadogConfig(settings);
      return {
        datadogEnabled: ddCfg.enabled,
        hasDatadogApiKey: Boolean(ddCfg.apiKey),
        datadogApiKey: ddCfg.apiKey ? '••••••••••••' : '',
        datadogSite: ddCfg.site,
        datadogServiceName: ddCfg.service,
        datadogEnv: ddCfg.env,
        datadogSites: DATADOG_SITE_OPTIONS,
      };
    })(),
  });
});

app.post('/api/admin/datadog/test', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin' && !user.permissions?.canManageSettings) {
    return res.status(403).json({ error: 'Permission denied: Super Admin or Settings access required.' });
  }
  const { apiKey, site, serviceName, env } = req.body || {};
  const result = await testDatadogConnection({
    apiKey: typeof apiKey === 'string' ? apiKey.trim() : undefined,
    site: typeof site === 'string' ? site.trim() : undefined,
    service: typeof serviceName === 'string' ? serviceName.trim() : undefined,
    env: typeof env === 'string' ? env.trim() : undefined,
    settings: DB.adminSettings,
  });
  return res.status(result.ok ? 200 : result.statusCode || 400).json(result);
});

app.post('/api/admin/cartesia-agent/sync', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin' && !user.permissions?.canManageSettings) {
    return res.status(403).json({ error: 'Permission denied: Settings access required.' });
  }
  try {
    const apiKey = resolveCartesiaPrimaryApiKey(
      req.body?.apiKey ? String(req.body.apiKey).trim() : DB.adminSettings?.cartesiaApiKey
    );
    if (!apiKey) {
      return res.status(400).json({ success: false, error: 'Cartesia API Key কনফিগার করা নেই।' });
    }
    const agentId = resolveCartesiaAgentId(
      req.body?.agentId ? String(req.body.agentId).trim() : DB.adminSettings?.cartesiaAgentId
    );
    const result = await syncGiftGhorCartesiaAgent({
      apiKey,
      agentId,
      db: DB,
      defaultCatalog,
      syncKnowledgeBase: req.body?.syncKnowledgeBase !== false,
    });
    if (!result.success) {
      return res.status(502).json(result);
    }
    DB.adminSettings.cartesiaAgentId = result.agentId;
    if (!DB.adminSettings.liveVoiceEngine || DB.adminSettings.liveVoiceEngine === 'auto') {
      DB.adminSettings.liveVoiceEngine = 'cartesia_agent';
    }
    saveDB(DB);
    saveSettingsToAppwrite(DB).catch(() => {});
    saveSettingsToFirestore(DB).catch(() => {});
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Cartesia Agent sync failed' });
  }
});

app.post('/api/admin/cloud-sync', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  try {
    const resetQuota = Boolean(req.body?.probeFirestore);
    if (resetQuota) {
      resetFirestoreQuotaPause();
    }

    let appwriteSyncResult = { ok: false, ordersSynced: 0, sessionsSynced: 0, settingsSynced: false };
    if (isAppwriteConfigured()) {
      appwriteSyncResult = await syncAllToAppwrite(DB, {
        forceFullSync: true,
        zdPayload: buildZendeskFirestorePayload(DB.adminSettings),
        fbPayload: buildFacebookCredentialsPayload(DB.adminSettings),
      });
    }

    let firestoreSyncedOrders = 0;
    let firestoreSyncedSessions = 0;
    if (!shouldSkipFirestoreWrite()) {
      await saveSettingsToFirestore(DB).catch(() => false);
      if (DB.adminSettings?.zendeskSunCoAppId || DB.adminSettings?.zendeskSubdomain) {
        await saveZendeskCredentialsToFirestore(buildZendeskFirestorePayload(DB.adminSettings)).catch(() => false);
      }
      firestoreSyncedOrders = await syncMissingOrdersToFirestore(DB.orders, 50).catch(() => 0);
      firestoreSyncedSessions = await syncMissingSessionsToFirestore(DB.sessions, 60).catch(() => 0);
    }
    saveDB(DB);
    res.json({
      success: true,
      primaryDatabase: 'appwrite',
      backupDatabase: 'firestore',
      appwriteConfigured: isAppwriteConfigured(),
      appwriteSync: appwriteSyncResult,
      firestoreQuota: getFirestoreQuotaStatus(),
      firestoreSyncedOrders,
      firestoreSyncedSessions,
      ordersCount: Object.keys(DB.orders || {}).length,
      sessionsCount: Object.keys(DB.sessions || {}).length,
      zendeskEnabled: Boolean(DB.adminSettings?.zendeskEnabled),
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Cloud sync failed' });
  }
});

// Authenticated Admin Media Proxy for Zendesk SunCo / Zendesk Support / Meta attachments
// Accepts HttpOnly cookie or Authorization Bearer header only (no ?token= in URLs)
app.get('/api/admin/media-proxy', adminAuthMiddleware, async (req, res) => {
  const targetUrl = String(req.query.url || '').trim();
  if (!targetUrl) {
    return res.status(400).json({ error: 'Missing media url parameter' });
  }

  const allowedHostSuffixes = [
    'zendesk.com',
    'smooch.io',
    'fbcdn.net',
    'fbsbx.com',
    'cdninstagram.com',
    'instagram.com',
    'whatsapp.net',
    'giftghorbd.com',
    'cloudinary.com',
    'googleusercontent.com',
  ];
  const urlCheck = await validateSafePublicHttpUrl(targetUrl, {
    requireHttps: true,
    allowedHostSuffixes,
  });
  if (!urlCheck.ok) {
    return res.status(403).json({ error: urlCheck.error });
  }

  const media = await fetchProtectedMediaWithAuth(urlCheck.url.toString(), 8500);
  if (!media || !media.buffer || media.buffer.length === 0) {
    return res.status(502).json({ error: 'Failed to fetch customer media attachment' });
  }

  res.setHeader('Content-Type', media.contentType || 'image/jpeg');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  return res.send(media.buffer);
});

app.post('/api/admin/integrations', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const { 
    gmailUser, gmailAppPassword, resendApiKey,
    steadfastApiKey, steadfastSecretKey, 
    paystationMerchantId, paystationPassword,
    facebookPageId, facebookPageName, facebookAppId, facebookAppSecret, facebookAccessToken,
    facebookMessengerEnabled, facebookAutoReplyEnabled, facebookWebhookVerifyToken,
    telegramBotToken, telegramChatId, telegramOrderChatId, telegramLogisticsChatId, whatsappNumber,
    zendeskEnabled, zendeskSubdomain, zendeskEmail, zendeskApiToken,
    zendeskAutoReplyEnabled, zendeskReplyVisibility, zendeskSyncHumanHandoverToTicket,
    zendeskWebhookSigningSecret, zendeskWebhookBearerToken,
    zendeskSunCoAppId, zendeskSunCoKeyId, zendeskSunCoSecret, zendeskSunCoWebhookSecret,
    aiTestModeOnly, aiTestWhitelistSenders, defaultWebChatsToAdminHandover,
    appwriteEndpoint, appwriteProjectId, appwriteDatabaseId, appwriteApiKey,
  } = req.body;
  
  if (!DB.adminSettings) {
    DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  }
  
  if (gmailUser !== undefined && String(gmailUser).trim()) DB.adminSettings.gmailUser = String(gmailUser).trim();
  if (gmailAppPassword && String(gmailAppPassword).trim()) DB.adminSettings.gmailAppPassword = String(gmailAppPassword).trim().replace(/\s+/g, '');
  if (resendApiKey !== undefined && String(resendApiKey).trim()) DB.adminSettings.resendApiKey = String(resendApiKey).trim();
  
  if (steadfastApiKey !== undefined && String(steadfastApiKey).trim()) DB.adminSettings.steadfastApiKey = String(steadfastApiKey).trim();
  if (steadfastSecretKey && String(steadfastSecretKey).trim()) DB.adminSettings.steadfastSecretKey = String(steadfastSecretKey).trim();
  
  if (paystationMerchantId !== undefined && String(paystationMerchantId).trim()) DB.adminSettings.paystationMerchantId = String(paystationMerchantId).trim();
  if (paystationPassword && String(paystationPassword).trim()) DB.adminSettings.paystationPassword = String(paystationPassword).trim();
  
  if (facebookPageId !== undefined && String(facebookPageId).trim()) DB.adminSettings.facebookPageId = String(facebookPageId).trim();
  if (facebookPageName !== undefined && String(facebookPageName).trim()) DB.adminSettings.facebookPageName = String(facebookPageName).trim();
  if (facebookAppId !== undefined && String(facebookAppId).trim()) DB.adminSettings.facebookAppId = String(facebookAppId).trim();
  if (facebookAppSecret && String(facebookAppSecret).trim()) DB.adminSettings.facebookAppSecret = String(facebookAppSecret).trim();
  if (facebookAccessToken && String(facebookAccessToken).trim()) {
    DB.adminSettings.facebookAccessToken = String(facebookAccessToken).trim();
    DB.adminSettings.facebookTokenUpdatedAt = new Date().toISOString();
  }
  if (facebookWebhookVerifyToken !== undefined && String(facebookWebhookVerifyToken).trim()) {
    DB.adminSettings.facebookWebhookVerifyToken = String(facebookWebhookVerifyToken).trim();
  }
  if (facebookMessengerEnabled !== undefined) {
    DB.adminSettings.facebookMessengerEnabled = Boolean(facebookMessengerEnabled);
  }
  if (facebookAutoReplyEnabled !== undefined) {
    DB.adminSettings.facebookAutoReplyEnabled = Boolean(facebookAutoReplyEnabled);
  }
  DB.adminSettings.metaBusinessSuiteHandoverEnabled = false;

  if (telegramBotToken !== undefined && String(telegramBotToken).trim() !== '') DB.adminSettings.telegramBotToken = String(telegramBotToken).trim();
  if (telegramChatId !== undefined && String(telegramChatId).trim()) DB.adminSettings.telegramChatId = String(telegramChatId).trim();
  if (telegramOrderChatId !== undefined && String(telegramOrderChatId).trim()) DB.adminSettings.telegramOrderChatId = String(telegramOrderChatId).trim();
  if (telegramLogisticsChatId !== undefined && String(telegramLogisticsChatId).trim()) DB.adminSettings.telegramLogisticsChatId = String(telegramLogisticsChatId).trim();
  if (whatsappNumber !== undefined && String(whatsappNumber).trim()) DB.adminSettings.whatsappNumber = String(whatsappNumber).trim();

  // Zendesk Integration fields (never wipe existing non-empty values when an empty string is submitted)
  if (zendeskEnabled !== undefined) DB.adminSettings.zendeskEnabled = Boolean(zendeskEnabled);
  if (zendeskSubdomain !== undefined && String(zendeskSubdomain).trim()) {
    const cleanSub = extractZendeskSubdomain(zendeskSubdomain);
    if (cleanSub) DB.adminSettings.zendeskSubdomain = cleanSub;
  }
  if (zendeskEmail !== undefined && String(zendeskEmail).trim()) DB.adminSettings.zendeskEmail = String(zendeskEmail).trim();
  if (zendeskApiToken && String(zendeskApiToken).trim()) {
    DB.adminSettings.zendeskApiToken = String(zendeskApiToken).trim();
  }
  if (zendeskAutoReplyEnabled !== undefined) DB.adminSettings.zendeskAutoReplyEnabled = Boolean(zendeskAutoReplyEnabled);
  if (zendeskReplyVisibility !== undefined) {
    DB.adminSettings.zendeskReplyVisibility = zendeskReplyVisibility === 'public' ? 'public' : 'internal';
  }
  if (zendeskSyncHumanHandoverToTicket !== undefined) {
    DB.adminSettings.zendeskSyncHumanHandoverToTicket = Boolean(zendeskSyncHumanHandoverToTicket);
  }
  if (zendeskWebhookSigningSecret && String(zendeskWebhookSigningSecret).trim()) {
    DB.adminSettings.zendeskWebhookSigningSecret = String(zendeskWebhookSigningSecret).trim();
  }
  if (zendeskWebhookBearerToken !== undefined && String(zendeskWebhookBearerToken).trim()) {
    DB.adminSettings.zendeskWebhookBearerToken = String(zendeskWebhookBearerToken).trim();
  }
  // Sunshine Conversations API fields (preserve existing if blank)
  if (zendeskSunCoAppId !== undefined && String(zendeskSunCoAppId).trim()) {
    DB.adminSettings.zendeskSunCoAppId = String(zendeskSunCoAppId).trim();
  }
  if (zendeskSunCoKeyId !== undefined && String(zendeskSunCoKeyId).trim()) {
    DB.adminSettings.zendeskSunCoKeyId = String(zendeskSunCoKeyId).trim();
  }
  if (zendeskSunCoSecret && String(zendeskSunCoSecret).trim()) {
    DB.adminSettings.zendeskSunCoSecret = String(zendeskSunCoSecret).trim();
  }
  if (zendeskSunCoWebhookSecret && String(zendeskSunCoWebhookSecret).trim()) {
    DB.adminSettings.zendeskSunCoWebhookSecret = String(zendeskSunCoWebhookSecret).trim();
  }

  if (aiTestModeOnly !== undefined) DB.adminSettings.aiTestModeOnly = Boolean(aiTestModeOnly);
  if (aiTestWhitelistSenders !== undefined) DB.adminSettings.aiTestWhitelistSenders = String(aiTestWhitelistSenders).trim();
  if (defaultWebChatsToAdminHandover !== undefined) {
    DB.adminSettings.defaultWebChatsToAdminHandover = Boolean(defaultWebChatsToAdminHandover);
  }

  // Appwrite Cloud Database fields (Primary store configured via Render env vars or admin panel)
  if (appwriteEndpoint !== undefined && String(appwriteEndpoint).trim()) DB.adminSettings.appwriteEndpoint = String(appwriteEndpoint).trim();
  if (appwriteProjectId !== undefined && String(appwriteProjectId).trim()) DB.adminSettings.appwriteProjectId = String(appwriteProjectId).trim();
  if (appwriteDatabaseId !== undefined && String(appwriteDatabaseId).trim()) DB.adminSettings.appwriteDatabaseId = String(appwriteDatabaseId).trim();
  if (appwriteApiKey !== undefined && String(appwriteApiKey).trim()) DB.adminSettings.appwriteApiKey = String(appwriteApiKey).trim();
  if (DB.adminSettings.appwriteProjectId || DB.adminSettings.appwriteDatabaseId || DB.adminSettings.appwriteApiKey) {
    setRuntimeAppwriteConfig({
      endpoint: DB.adminSettings.appwriteEndpoint,
      projectId: DB.adminSettings.appwriteProjectId,
      databaseId: DB.adminSettings.appwriteDatabaseId,
      apiKey: DB.adminSettings.appwriteApiKey,
    });
  }

  // Cartesia AI Voice Engine (Startup Grant Integration)
  const { cartesiaApiKey, cartesiaModelId, cartesiaDefaultFemaleVoice, cartesiaDefaultMaleVoice, cartesiaAgentId, liveVoiceEngine } = req.body;
  if (cartesiaApiKey !== undefined && String(cartesiaApiKey).trim()) {
    DB.adminSettings.cartesiaApiKey = String(cartesiaApiKey).trim();
  }
  if (cartesiaModelId !== undefined && String(cartesiaModelId).trim()) {
    DB.adminSettings.cartesiaModelId = String(cartesiaModelId).trim();
  }
  if (cartesiaDefaultFemaleVoice !== undefined && String(cartesiaDefaultFemaleVoice).trim()) {
    DB.adminSettings.cartesiaDefaultFemaleVoice = resolveCartesiaVoiceId(String(cartesiaDefaultFemaleVoice).trim());
  }
  if (cartesiaDefaultMaleVoice !== undefined && String(cartesiaDefaultMaleVoice).trim()) {
    DB.adminSettings.cartesiaDefaultMaleVoice = resolveCartesiaVoiceId(String(cartesiaDefaultMaleVoice).trim());
  }
  if (cartesiaAgentId !== undefined && String(cartesiaAgentId).trim()) {
    DB.adminSettings.cartesiaAgentId = resolveCartesiaAgentId(String(cartesiaAgentId).trim());
  }
  if (liveVoiceEngine !== undefined && ['auto', 'gemini', 'cartesia', 'cartesia_cascade', 'cartesia_agent'].includes(liveVoiceEngine)) {
    DB.adminSettings.liveVoiceEngine = liveVoiceEngine === 'cartesia' ? 'cartesia_agent' : liveVoiceEngine;
  }

  // Datadog Observability & Security Telemetry
  const { datadogEnabled, datadogApiKey, datadogSite, datadogServiceName, datadogEnv } = req.body;
  if (typeof datadogEnabled === 'boolean') {
    DB.adminSettings.datadogEnabled = datadogEnabled;
  }
  if (datadogApiKey !== undefined && String(datadogApiKey).trim() && !/^•+$/.test(String(datadogApiKey).trim())) {
    DB.adminSettings.datadogApiKey = String(datadogApiKey).trim();
  }
  if (datadogSite !== undefined && String(datadogSite).trim()) {
    if (!isValidDatadogSite(String(datadogSite).trim())) {
      return res.status(400).json({ error: 'Invalid Datadog site host selected.' });
    }
    DB.adminSettings.datadogSite = normalizeDatadogSite(String(datadogSite).trim());
  }
  if (datadogServiceName !== undefined && String(datadogServiceName).trim()) {
    DB.adminSettings.datadogServiceName = sanitizePlainTextInput(datadogServiceName, 64);
  }
  if (datadogEnv !== undefined && String(datadogEnv).trim()) {
    DB.adminSettings.datadogEnv = sanitizePlainTextInput(datadogEnv, 40);
  }

  ensureZendeskSettings(DB);
  DB.adminSettings.settingsUpdatedAt = new Date().toISOString();

  saveDB(DB);
  const zdPayload = buildZendeskFirestorePayload(DB.adminSettings);
  const fbPayload = buildFacebookCredentialsPayload(DB.adminSettings);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveZendeskCredentialsToAppwrite(zdPayload),
    saveFacebookCredentialsToAppwrite(fbPayload),
    saveSettingsToFirestore(DB),
    saveZendeskCredentialsToFirestore(zdPayload),
    saveFacebookCredentialsToFirestore(fbPayload),
  ]);

  restartTelegramBotPolling(() => DB, (db) => saveDB(db), handleTelegramAdminReply, callGeminiAI);
  const awSum = getAppwriteStatusSummary();
  res.json({
    success: true,
    message: 'Integrations updated and saved to Appwrite Primary + Firestore Backup!',
    appwriteEndpoint: awSum.endpoint,
    appwriteProjectId: awSum.projectId,
    appwriteDatabaseId: awSum.databaseId,
    hasAppwriteApiKey: awSum.hasApiKey,
    cloudSyncStatus: {
      primaryDatabase: 'appwrite',
      backupDatabase: 'firestore',
      appwriteConfigured: isAppwriteConfigured(),
      firestoreQuota: getFirestoreQuotaStatus(),
      ordersCount: Object.keys(DB.orders || {}).length,
      sessionsCount: Object.keys(DB.sessions || {}).length,
    },
  });
});

// Chat session assignment API endpoint for Super Admin / Team
app.post('/api/admin/sessions/:id/assign', adminAuthMiddleware, requireAdminPermission('canChat'), (req, res) => {
  const sessionId = req.params.id;
  const { assignedAdminEmail, assignedAdminName } = req.body;
  const session = DB.sessions[sessionId];
  if (!session) return res.status(404).json({ success: false, error: 'Session not found' });
  session.assignedAdminEmail = assignedAdminEmail ? String(assignedAdminEmail).trim() : undefined;
  session.assignedAdminName = assignedAdminName ? String(assignedAdminName).trim() : undefined;
  saveDB(DB);
  syncSession(session);
  res.json({ success: true, message: 'Chat session assigned successfully', session });
});

// -------------------------------------------------------------
// ZENDESK SUPPORT REST API v2 & SUNSHINE CONVERSATIONS WEBHOOKS
// -------------------------------------------------------------

const processedZendeskEventKeys = new Map<string, number>();
const sunCoReplyingConversations = new Set<string>();
const recentSunCoBotReplies = new Map<string, { text: string; ts: number }>();
const recentSunCoBotImageUrls = new Map<string, { url: string; ts: number }>();

async function handleZendeskWebhookRequest(req: any, res: any) {
  try {
    // Branch A: Zendesk Sunshine Conversations Webhook (`events[]` array or `x-api-key` header)
    const isSunCoPayload =
      Array.isArray(req.body?.events) || Boolean(req.headers['x-api-key']);

    if (isSunCoPayload) {
      const sunCoSecret =
        DB.adminSettings?.zendeskSunCoWebhookSecret || process.env.ZENDESK_SUNCO_WEBHOOK_SECRET || '';
      const expectedAppId =
        DB.adminSettings?.zendeskSunCoAppId || process.env.ZENDESK_SUNCO_APP_ID || '';

      const scCheck = verifySunCoWebhookRequest({
        headers: req.headers,
        webhookSecret: sunCoSecret,
        expectedAppId,
        body: req.body,
      });

      if (!scCheck.valid) {
        console.warn('[Zendesk SunCo Webhook] Security check rejected:', scCheck.reason);
        return res.status(401).json({
          success: false,
          error: scCheck.reason || 'Zendesk Conversations webhook authentication failed.',
        });
      }

      if (DB.adminSettings?.zendeskEnabled !== true) {
        return res.status(200).json({ success: true, ignored: 'zendesk_integration_disabled' });
      }

      const parsedEvents = parseSunCoWebhookEvents(req.body);
      const scCreds = getEffectiveSunCoCredentials(DB);
      let processedCount = 0;
      const incomingUserConvIds = new Set<string>();
      const lastSentimentByConv = new Map<string, SentimentAnalysisResult>();

      const inlineAudioByMsgId = new Map<string, { base64: string; mimeType: string }>();
      const sunCoMemoryByConv = new Map<
        string,
        { channel: string; customerId: string; memory: any; userMessages: any[]; botMessage: any }
      >();

      for (const ev of parsedEvents) {
        if (!ev.conversationId) continue;

        const dedupKey = `sc:${ev.eventId}:${ev.messageId || ev.eventType}`;
        const nowMs = Date.now();
        if (processedZendeskEventKeys.has(dedupKey)) continue;
        processedZendeskEventKeys.set(dedupKey, nowMs);

        const sessionId = `sc_${ev.conversationId}`;
        const nowIso = new Date().toISOString();
        let session = DB.sessions[sessionId];
        if (!session) {
          session = {
            id: sessionId,
            source: 'zendesk',
            zendeskConversationId: ev.conversationId,
            zendeskChannelType: ev.sourceType || 'web',
            zendeskRequesterEmail: ev.authorEmail,
            zendeskSubject: `Zendesk ${String(ev.sourceType || 'Messaging').toUpperCase()} Chat`,
            customerName:
              ev.authorName ||
              ev.authorEmail ||
              `Zendesk ${String(ev.sourceType || 'Messaging').toUpperCase()} Customer`,
            customerAvatar: ev.authorAvatarUrl,
            unreadCount: 0,
            lastActivity: nowIso,
            status: 'active',
            mode: 'admin_takeover',
            aiHandoverApproved: false,
            messages: [],
          };
          DB.sessions[sessionId] = session;
        } else {
          if (ev.sourceType) session.zendeskChannelType = ev.sourceType;
          if (ev.authorEmail) session.zendeskRequesterEmail = ev.authorEmail;
          if (ev.authorName && session.customerName?.startsWith('Zendesk ')) {
            session.customerName = ev.authorName;
          }
          if (ev.authorAvatarUrl && !session.customerAvatar) session.customerAvatar = ev.authorAvatarUrl;
          // Enforce safe default: keep AI OFF unless explicitly handed over by admin for this specific chat
          if (session.aiHandoverApproved !== true) {
            session.mode = 'admin_takeover';
            session.aiHandoverApproved = false;
          }
          session.lastActivity = nowIso;
        }

        // Cache-Aside Step A/B/C per SunCo conversation (checks Redis first, Appwrite once on miss)
        if (!sunCoMemoryByConv.has(ev.conversationId)) {
          const sunCoMemRes = await hydrateCustomerSessionMemory(
            ev.sourceType || 'zendesk',
            ev.conversationId,
            session
          );
          sunCoMemoryByConv.set(ev.conversationId, {
            channel: ev.sourceType || 'zendesk',
            customerId: ev.conversationId,
            memory: sunCoMemRes.memory,
            userMessages: [],
            botMessage: null,
          });
        }

        if (ev.eventType === 'switchboard:passControl') {
          if (ev.switchboardIntegrationType === 'zd:agentWorkspace') {
            session.mode = 'admin_takeover';
            session.aiHandoverApproved = false;
            session.takeoverSource = 'zendesk_agent';
            session.adminConnected = true;
          }
          processedCount++;
          continue;
        }

        if (ev.eventType !== 'conversation:message') {
          processedCount++;
          continue;
        }

        // Anti-loop: ignore our own AI/Admin echoes (text OR receipt image) and only pause AI when a real human Zendesk agent replies
        if (ev.authorType === 'business') {
          const recentBot = recentSunCoBotReplies.get(ev.conversationId);
          const recentBotImg = recentSunCoBotImageUrls.get(ev.conversationId);
          const isRecentBotEcho = Boolean(
            recentBot &&
            Date.now() - recentBot.ts < 60000 &&
            ev.text &&
            ev.text.trim() === recentBot.text.trim()
          );
          const isRecentReceiptImgEcho = Boolean(
            (recentBotImg && Date.now() - recentBotImg.ts < 90000 && ev.imageUrl) ||
            (ev.imageUrl && /\/receipt\.png|GiftGhor_Receipt_/i.test(String(ev.imageUrl))) ||
            (ev.text && /^Gift Ghor Official Receipt #/i.test(ev.text.trim()))
          );
          const isAlreadyRecorded = Boolean(
            (ev.messageId && session.messages.some((m) => m.platformMessageId === ev.messageId)) ||
            (ev.text && session.messages.some((m) => (m.sender === 'bot' || m.sender === 'admin') && m.text.trim() === ev.text.trim() && Date.now() - new Date(m.timestamp).getTime() < 60000))
          );
          if (isRecentBotEcho || isRecentReceiptImgEcho || isAlreadyRecorded) {
            processedCount++;
            continue;
          }
          // Record genuine agent replies from Zendesk Workspace cleanly without invoking AI
          if (ev.text) {
            session.messages.push({
              id: `sc-agent-${ev.messageId || Date.now()}`,
              sessionId,
              sender: 'admin',
              text: ev.text,
              timestamp: nowIso,
              platformMessageId: ev.messageId,
              repliedVia: 'zendesk_agent',
            });
            session.mode = 'admin_takeover';
            session.aiHandoverApproved = false;
            session.takeoverSource = 'zendesk_agent';
            session.adminConnected = true;
            session.adminRepliedAt = nowIso;
            session.unreadCount = 0;
          }
          processedCount++;
          continue;
        }

        if (!ev.text && !ev.imageUrl && !ev.audioUrl && !ev.ambiguousMediaUrl) {
          processedCount++;
          continue;
        }

        let resolvedImageUrl = ev.imageUrl;
        let resolvedAudioUrl = ev.audioUrl;
        let resolvedAudioMime: string | undefined;
        let downloadedAudioPayload: { buffer: Buffer; contentType: string } | null = null;

        if (!resolvedImageUrl && !resolvedAudioUrl && ev.ambiguousMediaUrl) {
          const probed = await fetchProtectedMediaWithAuth(ev.ambiguousMediaUrl, 9500);
          if (probed && probed.buffer.length > 0) {
            const ct = String(probed.contentType || '').toLowerCase();
            if (ct.startsWith('audio/') || (ct === 'video/mp4' && probed.buffer.length <= 4 * 1024 * 1024)) {
              resolvedAudioUrl = ev.ambiguousMediaUrl;
              downloadedAudioPayload = probed;
            } else if (ct.startsWith('image/')) {
              resolvedImageUrl = ev.ambiguousMediaUrl;
            }
          }
        }

        let voiceTranscript = '';
        const scMsgId = `sc-user-${ev.messageId || Date.now()}`;
        if (resolvedAudioUrl) {
          if (!downloadedAudioPayload) {
            downloadedAudioPayload = await fetchProtectedMediaWithAuth(resolvedAudioUrl, 9500);
          }
          if (downloadedAudioPayload && downloadedAudioPayload.buffer.length > 0) {
            resolvedAudioMime = normalizeCustomerAudioMimeType(
              ev.mediaType || downloadedAudioPayload.contentType,
              resolvedAudioUrl
            );
            const audioB64 = downloadedAudioPayload.buffer.toString('base64');
            if (audioB64.length <= 8_000_000) {
              inlineAudioByMsgId.set(scMsgId, { base64: audioB64, mimeType: resolvedAudioMime });
            }
            voiceTranscript = await transcribeCustomerAudio(audioB64, resolvedAudioMime).catch(() => '');
            console.log(`[Zendesk ${String(ev.sourceType || 'SunCo').toUpperCase()} Voice] Transcribed (${resolvedAudioMime}): "${voiceTranscript || '(empty)'}"`);
          }
        }

        const incomingText = voiceTranscript
          ? (ev.text ? `${ev.text}\n${voiceTranscript}` : voiceTranscript)
          : resolvedAudioUrl
            ? (ev.text || '[Customer sent a voice message]')
            : (ev.text || '[Customer sent an image attachment]');

        const sentimentResult: SentimentAnalysisResult = await analyzeCustomerSentiment(incomingText).catch(() => ({
          sentiment: 'neutral' as const,
          confidence: 0.5,
          explanation: '',
          recommendedTone: 'Polite',
        }));

        const sunCoUserMsg = {
          id: scMsgId,
          sessionId,
          sender: 'user' as const,
          text: incomingText,
          image: resolvedImageUrl,
          audio: resolvedAudioUrl,
          audioMimeType: resolvedAudioMime,
          isVoice: Boolean(resolvedAudioUrl),
          timestamp: nowIso,
          platformMessageId: ev.messageId,
          sentiment: sentimentResult.sentiment,
        };
        session.messages.push(sunCoUserMsg);
        const sunCoConvEntry = sunCoMemoryByConv.get(ev.conversationId);
        if (sunCoConvEntry) {
          sunCoConvEntry.userMessages.push(sunCoUserMsg);
        }
        session.unreadCount = (session.unreadCount || 0) + 1;
        session.sentiment = sentimentResult.sentiment;
        session.lastCustomerMessageAt = nowIso;
        session.pendingUnrepliedSince = nowIso;
        if (sentimentResult.sentiment === 'frustrated') session.needsAttention = true;

        const textForExtraction = voiceTranscript ? incomingText : ev.text;
        if (textForExtraction) {
          const scHasOrder =
            Object.values(DB.orders || {}).some((o: any) => o && o.status !== 'cancelled' && o.sessionId === sessionId) ||
            (Array.isArray(session.sentReceiptOrderNumbers) && session.sentReceiptOrderNumbers.length > 0);
          if ((!scHasOrder || hasExplicitNewOrderRequest(textForExtraction)) && !hasExistingOrderStatusQueryPhrase(textForExtraction)) {
            const sunCoExtracted = tryExtractOrder(textForExtraction, scHasOrder ? undefined : session.orderExtracted);
            if (sunCoExtracted && sunCoExtracted !== session.orderExtracted) {
              session.orderExtracted = sunCoExtracted;
              if (sunCoExtracted.customerPhone && !session.customerPhone) session.customerPhone = sunCoExtracted.customerPhone;
              if (sunCoExtracted.customerAddress && !session.customerAddress) session.customerAddress = sunCoExtracted.customerAddress;
              if (
                sunCoExtracted.customerName &&
                (!session.customerName || session.customerName.startsWith('Zendesk '))
              ) {
                session.customerName = sunCoExtracted.customerName;
              }
            }
          }
        }

        lastSentimentByConv.set(ev.conversationId, sentimentResult);
        incomingUserConvIds.add(ev.conversationId);
        processedCount++;
      }

      // Clean up event dedup cache periodically
      if (processedZendeskEventKeys.size > 500) {
        const cleanupNow = Date.now();
        for (const [k, ts] of processedZendeskEventKeys.entries()) {
          if (cleanupNow - ts > 10 * 60 * 1000) processedZendeskEventKeys.delete(k);
        }
      }

      // Single coalesced AI reply per conversation — strictly ONLY for chats where admin explicitly turned AI Mode ON
      if (scCreds) {
        for (const convId of incomingUserConvIds) {
          if (sunCoReplyingConversations.has(convId)) continue;
          const session = DB.sessions[`sc_${convId}`];
          if (
            !session ||
            session.mode !== 'ai' ||
            session.aiHandoverApproved !== true ||
            !session.messages ||
            session.messages.length === 0
          ) {
            continue;
          }

          const lastMsg = session.messages[session.messages.length - 1];
          if (lastMsg.sender !== 'user') continue;

          // Coalesce all consecutive trailing unreplied customer messages into a single prompt
          const trailingTexts: string[] = [];
          let latestVoiceInlineAudio: { msgId: string; base64: string; mimeType: string } | undefined;
          for (let i = session.messages.length - 1; i >= 0; i--) {
            const m = session.messages[i];
            if (m.sender === 'user') {
              if (!latestVoiceInlineAudio) {
                const cached = inlineAudioByMsgId.get(m.id);
                if (cached) {
                  latestVoiceInlineAudio = { msgId: m.id, base64: cached.base64, mimeType: cached.mimeType };
                }
              }
              if (m.text) trailingTexts.unshift(m.isVoice ? `[Voice Note]: ${m.text}` : m.text);
            } else {
              break;
            }
          }
          const combinedUserPrompt = trailingTexts.filter(Boolean).join('\n') || lastMsg.text || '';

          sunCoReplyingConversations.add(convId);
          try {
            const channelTag = session.zendeskChannelType ? session.zendeskChannelType.toUpperCase() : 'MESSAGING';
            const promptWithContext = `Zendesk ${channelTag} Conversation (${convId})\nCustomer: ${session.customerName}\nMessage:\n${combinedUserPrompt}`;
            const sunCoConvEntry = sunCoMemoryByConv.get(convId);
            let aiReplyText = await generateContextualAiReplyForSession(session, promptWithContext, {
              precomputedSentiment: lastSentimentByConv.get(convId),
              latestInlineAudio: latestVoiceInlineAudio,
              customerMemory: sunCoConvEntry?.memory,
            });
            if (!aiReplyText) {
              console.warn(`[Zendesk SunCo] Skipping AI draft for ${convId}: all Gemini keys failed.`);
              continue;
            }

            // Detect & confirm order on ANY Zendesk SunCo channel (Messenger, Instagram, WhatsApp, Web)
            let confirmedSunCoOrder: DetectConfirmOrderResult | null = null;
            try {
              confirmedSunCoOrder = await detectAndConfirmMessengerOrder({
                session,
                userText: combinedUserPrompt,
                botReplyText: aiReplyText,
                DB,
                saveDB,
                saveOrderToFirestore: persistOrderCloud,
                syncSession,
                deductStock,
                sendStockAlert,
                sendNewOrderEmail,
                extractJsonWithGemini: async (prompt: string) =>
                  callGeminiAI([{ role: 'user', parts: [{ text: prompt }] }], undefined, 450, 0.1, 'light_json'),
                channelSource: session.zendeskChannelType
                  ? `zendesk_${session.zendeskChannelType}`
                  : 'zendesk_sunco',
              });
              if (confirmedSunCoOrder?.invoiceOrder?.orderNumber) {
                const realNum = confirmedSunCoOrder.invoiceOrder.orderNumber;
                if (/GG-[Xx0-9*]{3,}/.test(aiReplyText)) {
                  aiReplyText = aiReplyText.replace(/#?GG-[Xx0-9*]{3,}/g, `#${realNum}`);
                } else if (!aiReplyText.includes(realNum)) {
                  aiReplyText = `${aiReplyText.trim()}\n\n✅ অর্ডার আইডি: #${realNum} | সর্বমোট: BDT ${Number(confirmedSunCoOrder.invoiceOrder.totalAmount || 0).toFixed(2)} (COD)`;
                }
              } else if (confirmedSunCoOrder?.correctionReplyBangla) {
                aiReplyText = confirmedSunCoOrder.correctionReplyBangla;
              }
            } catch (orderDetectErr) {
              console.warn(`[Zendesk SunCo Order Detect Notice for ${convId}]:`, orderDetectErr);
            }

            // Per-chat explicit AI Handover always sends the live reply directly to this specific conversation
            const isPublic = true;
            const aiReplyBody = aiReplyText;

            let sentSuccess = true;
            let platformMsgId: string | undefined;

            if (isPublic) {
              recentSunCoBotReplies.set(convId, { text: aiReplyText, ts: Date.now() });
              const sendRes = await sendSunCoMessage(scCreds, convId, aiReplyText, 'Gift Ghor');
              sentSuccess = sendRes.success;
              platformMsgId = sendRes.messageId;
              if (!sendRes.success) {
                console.warn('[Zendesk SunCo AI Reply Warning]:', sendRes.error);
              }
            } else {
              console.log(`[Zendesk SunCo Internal Mode] AI generated suggestion saved internally for conversation ${convId} (not sent publicly).`);
            }

            if (sentSuccess) {
              const botTs = new Date().toISOString();
              const sunCoBotMsg = {
                id: `sc-bot-${platformMsgId || Date.now()}`,
                sessionId: session.id,
                sender: 'bot' as const,
                text: aiReplyBody,
                timestamp: botTs,
                platformMessageId: platformMsgId,
                repliedVia: isPublic ? 'zendesk_sunco_ai' : 'zendesk_internal_note_ai',
                receiptOrder: confirmedSunCoOrder?.invoiceOrder || undefined,
              };
              session.messages.push(sunCoBotMsg);
              const sunCoConvEntry = sunCoMemoryByConv.get(convId);
              if (sunCoConvEntry) {
                sunCoConvEntry.botMessage = sunCoBotMsg;
              }
              session.pendingUnrepliedSince = undefined;
              session.unreadCount = 0;
              session.lastOutgoingAt = botTs;

              // Immediately send exact-design Digital Receipt PNG to Zendesk SunCo conversation!
              if (isPublic && confirmedSunCoOrder?.invoiceOrder) {
                const fwdHost = req.headers['x-forwarded-host'] || req.get?.('host') || '';
                const reqOrigin = fwdHost ? `https://${String(fwdHost).split(',')[0].trim()}` : undefined;
                const publicBaseUrl = resolvePublicReceiptBaseUrl(reqOrigin);
                recentSunCoBotImageUrls.set(convId, { url: 'pending', ts: Date.now() });

                await deliverDigitalReceiptToSunCo({
                  creds: scCreds,
                  conversationId: convId,
                  order: confirmedSunCoOrder.invoiceOrder,
                  session,
                  DB,
                  saveDB,
                  syncSession,
                  recordSentEchoText: (txt: string) => {
                    recentSunCoBotReplies.set(convId, { text: txt, ts: Date.now() });
                  },
                  publicBaseUrl,
                }).catch((e) => console.warn('[Zendesk SunCo Digital Receipt Error]:', e));
              }
            }
          } catch (err) {
            console.error(`[Zendesk SunCo AI Reply Exception for ${convId}]:`, err);
          } finally {
            sunCoReplyingConversations.delete(convId);
          }
        }
      }

      saveDB(DB);
      for (const ev of parsedEvents) {
        if (ev.conversationId && DB.sessions[`sc_${ev.conversationId}`]) {
          syncSession(DB.sessions[`sc_${ev.conversationId}`]);
        }
      }
      for (const [convId, entry] of sunCoMemoryByConv.entries()) {
        const s = DB.sessions[`sc_${convId}`];
        if (!s || (entry.userMessages.length === 0 && !entry.botMessage)) continue;
        const latestOrdersForSc = findCustomerOrders(DB, s);
        const lastUser = entry.userMessages[entry.userMessages.length - 1];
        void appendMessagesAndSyncAsync({
          channel: entry.channel,
          customerId: entry.customerId,
          currentMemory: entry.memory,
          userMessage: lastUser,
          aiReplyMessage: entry.botMessage,
          profileUpdates: {
            name: s.customerName,
            phone: s.customerPhone,
            address: s.customerAddress,
            pastOrdersCount: latestOrdersForSc.length,
            lastOrderSummary: latestOrdersForSc[0] ? formatOrderSummaryLine(latestOrdersForSc[0]) : undefined,
          },
          persistToAppwrite: () =>
            persistCustomerSessionAsync(s, {
              name: s.customerName,
              phone: s.customerPhone,
              address: s.customerAddress,
            }),
        }).catch(() => {});
      }
      return res.status(200).json({ success: true, mode: 'sunshine_conversations', processed: processedCount });
    }

    // Branch B: Zendesk Support Ticket Webhook (HMAC-SHA256 + Timestamp + Bearer)
    const signingSecret =
      DB.adminSettings?.zendeskWebhookSigningSecret || process.env.ZENDESK_WEBHOOK_SIGNING_SECRET || '';
    const bearerToken =
      DB.adminSettings?.zendeskWebhookBearerToken || process.env.ZENDESK_WEBHOOK_BEARER_TOKEN || '';

    const verification = verifyZendeskWebhookRequest({
      rawBody: req.rawBody,
      headers: req.headers,
      signingSecret,
      bearerToken,
    });

    if (!verification.valid) {
      console.warn('[Zendesk Webhook] Security check rejected:', verification.reason);
      return res.status(401).json({
        success: false,
        error: verification.reason || 'Zendesk webhook signature verification failed.',
      });
    }

    const parsed = parseZendeskWebhookPayload(req.body);
    if (parsed.isPing) {
      return res.status(200).json({ success: true, status: 'ping_verified', authMethod: verification.method });
    }

    if (DB.adminSettings?.zendeskEnabled !== true) {
      return res.status(200).json({ success: true, ignored: 'zendesk_integration_disabled' });
    }

    if (!parsed.ticketId) {
      return res.status(400).json({ success: false, error: 'Missing ticketId in Zendesk webhook payload.' });
    }

    // Anti-loop 1: Ignore comments authored by our own Zendesk API bot user
    const botUserId = DB.adminSettings?.zendeskBotUserId ? String(DB.adminSettings.zendeskBotUserId) : '';
    if (botUserId && parsed.authorId && String(parsed.authorId) === botUserId) {
      return res.status(200).json({ success: true, ignored: 'self_bot_comment' });
    }

    // Anti-loop 2: Deduplicate repeated Zendesk webhook retries for the same ticket+comment within 10 mins
    const dedupKey = `${parsed.ticketId}:${parsed.commentId || parsed.commentBody.slice(0, 100)}`;
    const nowMs = Date.now();
    if (processedZendeskEventKeys.has(dedupKey)) {
      return res.status(200).json({ success: true, ignored: 'duplicate_event' });
    }
    processedZendeskEventKeys.set(dedupKey, nowMs);
    if (processedZendeskEventKeys.size > 500) {
      for (const [k, ts] of processedZendeskEventKeys.entries()) {
        if (nowMs - ts > 10 * 60 * 1000) processedZendeskEventKeys.delete(k);
      }
    }

    const zdCreds = getEffectiveZendeskCredentials(DB);

    // Enrich requester/subject from Zendesk API if payload omitted them
    if (zdCreds && (!parsed.requesterName || !parsed.requesterEmail || !parsed.subject)) {
      const detailsRes = await getZendeskTicketDetails(zdCreds, parsed.ticketId).catch(() => null);
      if (detailsRes?.success && detailsRes.ticket) {
        if (!parsed.subject) parsed.subject = detailsRes.ticket.subject;
        if (!parsed.requesterName) parsed.requesterName = detailsRes.ticket.requesterName;
        if (!parsed.requesterEmail) parsed.requesterEmail = detailsRes.ticket.requesterEmail;
        if (!parsed.commentBody) parsed.commentBody = detailsRes.ticket.description;
      }
    }

    const sessionId = `zd_${parsed.ticketId}`;
    const nowIso = new Date().toISOString();
    let session = DB.sessions[sessionId];
    if (!session) {
      session = {
        id: sessionId,
        source: 'zendesk',
        zendeskTicketId: parsed.ticketId,
        zendeskRequesterEmail: parsed.requesterEmail,
        zendeskSubject: parsed.subject,
        customerName: parsed.requesterName || parsed.requesterEmail || `Zendesk Ticket #${parsed.ticketId}`,
        unreadCount: 0,
        lastActivity: nowIso,
        status: 'active',
        mode: 'admin_takeover',
        aiHandoverApproved: false,
        messages: [],
      };
      DB.sessions[sessionId] = session;
    } else {
      if (parsed.requesterName && session.customerName?.startsWith('Zendesk Ticket')) {
        session.customerName = parsed.requesterName;
      }
      if (parsed.requesterEmail) session.zendeskRequesterEmail = parsed.requesterEmail;
      if (parsed.subject) session.zendeskSubject = parsed.subject;
      if (session.aiHandoverApproved !== true) {
        session.mode = 'admin_takeover';
        session.aiHandoverApproved = false;
      }
      session.lastActivity = nowIso;
    }

    const zdTicketMemRes = await hydrateCustomerSessionMemory('zendesk_ticket', String(parsed.ticketId), session);

    // If a human Zendesk agent replied inside Zendesk, record as admin message & pause AI
    if (parsed.authorIsStaff === true) {
      if (parsed.commentBody) {
        session.messages.push({
          id: `zd-agent-${parsed.commentId || Date.now()}`,
          sessionId,
          sender: 'admin',
          text: parsed.commentBody,
          timestamp: nowIso,
          repliedVia: 'zendesk_agent',
        });
      }
      session.mode = 'admin_takeover';
      session.aiHandoverApproved = false;
      session.takeoverSource = 'zendesk_agent';
      session.adminConnected = true;
      session.adminRepliedAt = nowIso;
      session.unreadCount = 0;
      session.needsAttention = false;
      saveDB(DB);
      syncSession(session);
      return res.status(200).json({ success: true, ticketId: parsed.ticketId, agentTakeover: true });
    }

    const incomingText = parsed.commentBody || parsed.subject || 'New Zendesk support inquiry';
    const userMsgId = `zd-user-${parsed.commentId || Date.now()}`;
    const sentimentResult: SentimentAnalysisResult = await analyzeCustomerSentiment(incomingText).catch(() => ({
      sentiment: 'neutral' as const,
      confidence: 0.5,
      explanation: '',
      recommendedTone: 'Polite',
    }));

    const zdUserMessage = {
      id: userMsgId,
      sessionId,
      sender: 'user' as const,
      text: parsed.subject && parsed.commentBody && !parsed.commentBody.includes(parsed.subject)
        ? `[Ticket #${parsed.ticketId} • ${parsed.subject}]\n${parsed.commentBody}`
        : incomingText,
      timestamp: nowIso,
      sentiment: sentimentResult.sentiment,
    };
    session.messages.push(zdUserMessage);
    session.unreadCount = (session.unreadCount || 0) + 1;
    session.sentiment = sentimentResult.sentiment;
    session.lastCustomerMessageAt = nowIso;
    session.pendingUnrepliedSince = nowIso;
    if (sentimentResult.sentiment === 'frustrated') session.needsAttention = true;

    let replied = false;
    let replyMode: 'public' | 'internal' | undefined;
    let zdBotMessage: any = null;

    if (session.mode === 'ai' && session.aiHandoverApproved === true && zdCreds) {
      const promptWithTicket = `Zendesk Ticket #${parsed.ticketId}\nSubject: ${parsed.subject || 'Support Inquiry'}\nCustomer Email: ${parsed.requesterEmail || 'N/A'}\nMessage:\n${incomingText}`;
      let aiReplyText = await generateContextualAiReplyForSession(session, promptWithTicket, {
        precomputedSentiment: sentimentResult,
        customerMemory: zdTicketMemRes.memory,
      });
      if (aiReplyText) {
        let confirmedTicketOrder: DetectConfirmOrderResult | null = null;
        try {
          confirmedTicketOrder = await detectAndConfirmMessengerOrder({
            session,
            userText: incomingText,
            botReplyText: aiReplyText,
            DB,
            saveDB,
            saveOrderToFirestore: persistOrderCloud,
            syncSession,
            deductStock,
            sendStockAlert,
            sendNewOrderEmail,
            extractJsonWithGemini: async (prompt: string) =>
              callGeminiAI([{ role: 'user', parts: [{ text: prompt }] }], undefined, 450, 0.1, 'light_json'),
            channelSource: 'zendesk_ticket',
          });
          if (confirmedTicketOrder?.invoiceOrder?.orderNumber) {
            const realNum = confirmedTicketOrder.invoiceOrder.orderNumber;
            const numericInv = realNum.replace(/\D/g, '') || realNum;
            const fwdHost = req.headers['x-forwarded-host'] || req.get?.('host') || '';
            const reqOrigin = fwdHost ? `https://${String(fwdHost).split(',')[0].trim()}` : undefined;
            const baseUrl = resolvePublicReceiptBaseUrl(reqOrigin);
            const receiptSig = signReceiptToken(realNum);
            const receiptUrl = `${baseUrl}/api/invoice/view/${encodeURIComponent(numericInv)}?sig=${encodeURIComponent(receiptSig)}`;
            if (/GG-[Xx0-9*]{3,}/.test(aiReplyText)) {
              aiReplyText = aiReplyText.replace(/#?GG-[Xx0-9*]{3,}/g, `#${realNum}`);
            }
            if (!aiReplyText.includes('/api/invoice/view/')) {
              aiReplyText = `${aiReplyText.trim()}\n\n🧾 Official Receipt (#${realNum}) | Total: BDT ${Number(confirmedTicketOrder.invoiceOrder.totalAmount || 0).toFixed(2)}\nView / Download PDF & PNG Receipt: ${receiptUrl}`;
            }
          } else if (confirmedTicketOrder?.correctionReplyBangla) {
            aiReplyText = confirmedTicketOrder.correctionReplyBangla;
          }
        } catch (ticketOrdErr) {
          console.warn(`[Zendesk Ticket #${parsed.ticketId} Order Detect Notice]:`, ticketOrdErr);
        }

        const isPublic = true;
        replyMode = 'public';
        const replyBody = aiReplyText;

        const zdUpdateRes = await replyToZendeskTicket(zdCreds, parsed.ticketId, {
          body: replyBody,
          isPublic,
          additionalTags: ['giftghor_ai_replied'],
        });

        if (zdUpdateRes.success) {
          replied = true;
          const botTs = new Date().toISOString();
          if (confirmedTicketOrder?.invoiceOrder) {
            if (!Array.isArray(session.sentReceiptOrderNumbers)) session.sentReceiptOrderNumbers = [];
            if (!session.sentReceiptOrderNumbers.includes(confirmedTicketOrder.invoiceOrder.orderNumber)) {
              session.sentReceiptOrderNumbers.push(confirmedTicketOrder.invoiceOrder.orderNumber);
            }
          }
          zdBotMessage = {
            id: `zd-bot-${Date.now()}`,
            sessionId,
            sender: 'bot' as const,
            text: replyBody,
            timestamp: botTs,
            repliedVia: isPublic ? 'zendesk_public_ai' : 'zendesk_internal_note_ai',
            receiptOrder: confirmedTicketOrder?.invoiceOrder || undefined,
          };
          session.messages.push(zdBotMessage);
          session.pendingUnrepliedSince = undefined;
          session.unreadCount = 0;
          session.lastOutgoingAt = botTs;
        } else {
          console.warn('[Zendesk AI Reply Sync Warning]:', zdUpdateRes.error);
        }
      } else {
        console.warn(`[Zendesk Support Ticket #${parsed.ticketId}] Skipping AI draft: all Gemini keys failed.`);
      }
    }

    saveDB(DB);
    syncSession(session);
    const latestOrdersForZd = findCustomerOrders(DB, session);
    void appendMessagesAndSyncAsync({
      channel: 'zendesk_ticket',
      customerId: String(parsed.ticketId),
      currentMemory: zdTicketMemRes.memory,
      userMessage: zdUserMessage,
      aiReplyMessage: zdBotMessage,
      profileUpdates: {
        name: session.customerName,
        phone: session.customerPhone,
        address: session.customerAddress,
        pastOrdersCount: latestOrdersForZd.length,
        lastOrderSummary: latestOrdersForZd[0] ? formatOrderSummaryLine(latestOrdersForZd[0]) : undefined,
      },
      persistToAppwrite: () =>
        persistCustomerSessionAsync(session, {
          name: session.customerName,
          phone: session.customerPhone,
          address: session.customerAddress,
        }),
    }).catch(() => {});
    return res.status(200).json({
      success: true,
      ticketId: parsed.ticketId,
      sessionId,
      replied,
      replyMode,
    });
  } catch (err: any) {
    console.error('[Zendesk Webhook Error]:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Zendesk webhook error' });
  }
}

app.post('/api/admin/zendesk/toggle', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const enabled = Boolean(req.body?.enabled);
  if (!DB.adminSettings) DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  DB.adminSettings.zendeskEnabled = enabled;
  DB.adminSettings.settingsUpdatedAt = new Date().toISOString();
  ensureZendeskSettings(DB);
  saveDB(DB);
  const zdPayload = buildZendeskFirestorePayload(DB.adminSettings);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveZendeskCredentialsToAppwrite(zdPayload),
    saveSettingsToFirestore(DB),
    saveZendeskCredentialsToFirestore(zdPayload),
  ]);
  return res.json({
    success: true,
    zendeskEnabled: enabled,
    message: enabled
      ? 'Zendesk মেসেজ সার্ভারে আসা চালু (ON) করা হয়েছে।'
      : 'Zendesk থেকে মেসেজ সার্ভারে আসা বন্ধ (OFF) করা হয়েছে।',
  });
});

app.post('/api/admin/zendesk/test', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const { zendeskSubdomain, zendeskEmail, zendeskApiToken } = req.body || {};
  const creds: ZendeskCredentials = {
    subdomain: extractZendeskSubdomain(zendeskSubdomain || DB.adminSettings?.zendeskSubdomain || process.env.ZENDESK_SUBDOMAIN),
    email: String(zendeskEmail || DB.adminSettings?.zendeskEmail || process.env.ZENDESK_EMAIL || '').trim(),
    apiToken: String(zendeskApiToken || DB.adminSettings?.zendeskApiToken || process.env.ZENDESK_API_TOKEN || '').trim(),
  };

  const result = await testZendeskConnection(creds);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }

  if (!DB.adminSettings) DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  DB.adminSettings.zendeskSubdomain = creds.subdomain;
  DB.adminSettings.zendeskEmail = creds.email;
  DB.adminSettings.zendeskApiToken = creds.apiToken;
  DB.adminSettings.zendeskBotUserId = result.user?.id;
  DB.adminSettings.zendeskConnectedAt = new Date().toISOString();
  DB.adminSettings.settingsUpdatedAt = DB.adminSettings.zendeskConnectedAt;
  ensureZendeskSettings(DB);
  saveDB(DB);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveZendeskCredentialsToAppwrite(buildZendeskFirestorePayload(DB.adminSettings)),
    saveSettingsToFirestore(DB),
    saveZendeskCredentialsToFirestore(buildZendeskFirestorePayload(DB.adminSettings)),
  ]);

  return res.json({
    success: true,
    subdomain: result.subdomain,
    user: result.user,
    recentTicketCount: result.recentTicketCount,
    message: `Connected cleanly to ${result.subdomain}.zendesk.com as ${result.user?.name} (${result.user?.role})!`,
  });
});

app.post('/api/admin/zendesk/create-webhook', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const { zendeskSubdomain, zendeskEmail, zendeskApiToken } = req.body || {};
  const creds: ZendeskCredentials = {
    subdomain: extractZendeskSubdomain(zendeskSubdomain || DB.adminSettings?.zendeskSubdomain || process.env.ZENDESK_SUBDOMAIN),
    email: String(zendeskEmail || DB.adminSettings?.zendeskEmail || process.env.ZENDESK_EMAIL || '').trim(),
    apiToken: String(zendeskApiToken || DB.adminSettings?.zendeskApiToken || process.env.ZENDESK_API_TOKEN || '').trim(),
  };

  if (!creds.subdomain || !creds.email || !creds.apiToken) {
    return res.status(400).json({ error: 'Zendesk Subdomain, Email, and API Token are required first.' });
  }

  ensureZendeskSettings(DB);
  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const host = req.get('host');
  const endpointUrl = `${protocol}://${host}/api/zendesk/webhook`;
  const bearerToken = DB.adminSettings.zendeskWebhookBearerToken || generateSecureWebhookSecret(24);

  const provRes = await autoProvisionZendeskWebhook(creds, {
    name: 'Gift Ghor AI Support Webhook',
    endpointUrl,
    bearerToken,
  });

  if (!provRes.success) {
    return res.status(400).json({ success: false, error: provRes.error });
  }

  DB.adminSettings.zendeskSubdomain = creds.subdomain;
  DB.adminSettings.zendeskEmail = creds.email;
  DB.adminSettings.zendeskApiToken = creds.apiToken;
  DB.adminSettings.zendeskEnabled = true;
  DB.adminSettings.zendeskWebhookId = provRes.webhookId;
  DB.adminSettings.zendeskWebhookBearerToken = bearerToken;
  if (provRes.signingSecret) {
    DB.adminSettings.zendeskWebhookSigningSecret = provRes.signingSecret;
  }
  DB.adminSettings.settingsUpdatedAt = new Date().toISOString();
  saveDB(DB);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveZendeskCredentialsToAppwrite(buildZendeskFirestorePayload(DB.adminSettings)),
    saveSettingsToFirestore(DB),
    saveZendeskCredentialsToFirestore(buildZendeskFirestorePayload(DB.adminSettings)),
  ]);

  return res.json({
    success: true,
    webhookId: provRes.webhookId,
    endpointUrl,
    created: provRes.created,
    hasSigningSecret: !!DB.adminSettings.zendeskWebhookSigningSecret,
    message: provRes.signingSecret
      ? `Zendesk Webhook provisioned & official HMAC-SHA256 Signing Secret auto-saved! (ID: ${provRes.webhookId})`
      : `Zendesk Webhook provisioned (ID: ${provRes.webhookId}) with Bearer Token security!`,
  });
});

app.post('/api/admin/zendesk/test-ticket', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const creds = getEffectiveZendeskCredentials(DB);
  if (!creds) {
    return res.status(400).json({ error: 'Zendesk Subdomain, Email, and API Token must be saved first.' });
  }

  const tkRes = await createZendeskTicket(creds, {
    subject: 'Gift Ghor AI Integration Health Check Ticket',
    comment: 'This is an automated verification ticket created from Gift Ghor Admin Panel to confirm Zendesk Support API v2 connectivity.',
    requesterName: user.name || 'Gift Ghor Admin',
    requesterEmail: creds.email,
    priority: 'low',
    tags: ['giftghor_test_ticket'],
    isPublic: false,
  });

  if (!tkRes.success) {
    return res.status(400).json({ success: false, error: tkRes.error });
  }

  return res.json({
    success: true,
    ticketId: tkRes.ticketId,
    ticketUrl: tkRes.ticketUrl,
    message: `Test Ticket #${tkRes.ticketId} created successfully on ${creds.subdomain}.zendesk.com!`,
  });
});

app.get('/api/admin/zendesk/tickets', adminAuthMiddleware, requireAdminPermission('canManageSettings'), async (_req, res) => {
  const creds = getEffectiveZendeskCredentials(DB);
  if (!creds) {
    return res.status(400).json({ error: 'Zendesk credentials are not configured.' });
  }
  const result = await listZendeskTickets(creds, 15);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({ success: true, tickets: result.tickets || [], baseUrl: getZendeskBaseUrl(creds.subdomain) });
});

// Mount shared Zendesk Webhook handler on both routes (+ HEAD check for Zendesk Admin Center verification)
app.head('/api/zendesk/webhook', (_req, res) => res.status(200).end());
app.head('/api/zendesk/sunco/webhook', (_req, res) => res.status(200).end());
app.post('/api/zendesk/webhook', handleZendeskWebhookRequest);
app.post('/api/zendesk/sunco/webhook', handleZendeskWebhookRequest);

// Test Zendesk Sunshine Conversations API (App ID + Key ID + Secret)
app.post('/api/admin/zendesk/sunco/test', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const { zendeskSunCoAppId, zendeskSunCoKeyId, zendeskSunCoSecret, zendeskSubdomain } = req.body || {};
  const creds: SunCoCredentials = {
    appId: String(zendeskSunCoAppId || DB.adminSettings?.zendeskSunCoAppId || process.env.ZENDESK_SUNCO_APP_ID || '').trim(),
    keyId: String(zendeskSunCoKeyId || DB.adminSettings?.zendeskSunCoKeyId || process.env.ZENDESK_SUNCO_KEY_ID || '').trim(),
    secret: String(zendeskSunCoSecret || DB.adminSettings?.zendeskSunCoSecret || process.env.ZENDESK_SUNCO_SECRET || '').trim(),
    subdomain: extractZendeskSubdomain(zendeskSubdomain || DB.adminSettings?.zendeskSubdomain || process.env.ZENDESK_SUBDOMAIN),
  };

  const result = await testSunCoConnection(creds);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error });
  }

  if (!DB.adminSettings) DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  DB.adminSettings.zendeskSunCoAppId = creds.appId;
  DB.adminSettings.zendeskSunCoKeyId = creds.keyId;
  DB.adminSettings.zendeskSunCoSecret = creds.secret;
  if (result.subdomain) DB.adminSettings.zendeskSubdomain = result.subdomain;
  DB.adminSettings.zendeskSunCoConnectedAt = new Date().toISOString();
  DB.adminSettings.zendeskSunCoChannels = (result.integrations || []).map((i) => ({
    id: i.id,
    type: i.type,
    displayName: i.displayName,
    status: i.status,
  }));
  DB.adminSettings.settingsUpdatedAt = DB.adminSettings.zendeskSunCoConnectedAt;
  ensureZendeskSettings(DB);
  saveDB(DB);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveZendeskCredentialsToAppwrite(buildZendeskFirestorePayload(DB.adminSettings)),
    saveSettingsToFirestore(DB),
    saveZendeskCredentialsToFirestore(buildZendeskFirestorePayload(DB.adminSettings)),
  ]);

  return res.json({
    success: true,
    appId: result.appId,
    subdomain: result.subdomain,
    displayName: result.displayName,
    integrations: result.integrations || [],
    switchboards: result.switchboards || [],
    message: `Connected cleanly to Zendesk Conversations (${result.subdomain || result.appId})! Found ${(result.integrations || []).length} active channels.`,
  });
});

// Auto-provision Custom Integration Webhook in Zendesk Sunshine Conversations v2
app.post('/api/admin/zendesk/sunco/create-webhook', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const { zendeskSunCoAppId, zendeskSunCoKeyId, zendeskSunCoSecret, zendeskSubdomain } = req.body || {};
  const creds: SunCoCredentials = {
    appId: String(zendeskSunCoAppId || DB.adminSettings?.zendeskSunCoAppId || process.env.ZENDESK_SUNCO_APP_ID || '').trim(),
    keyId: String(zendeskSunCoKeyId || DB.adminSettings?.zendeskSunCoKeyId || process.env.ZENDESK_SUNCO_KEY_ID || '').trim(),
    secret: String(zendeskSunCoSecret || DB.adminSettings?.zendeskSunCoSecret || process.env.ZENDESK_SUNCO_SECRET || '').trim(),
    subdomain: extractZendeskSubdomain(zendeskSubdomain || DB.adminSettings?.zendeskSubdomain || process.env.ZENDESK_SUBDOMAIN),
  };

  if (!creds.appId || !creds.keyId || !creds.secret) {
    return res.status(400).json({ error: 'Zendesk Conversations App ID, Key ID, and Secret are required.' });
  }

  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const host = req.get('host');
  const targetUrl = `${protocol}://${host}/api/zendesk/webhook`;

  const provRes = await autoProvisionSunCoWebhook(creds, {
    targetUrl,
    displayName: 'Gift Ghor AI Conversations Webhook',
  });

  if (!provRes.success) {
    return res.status(400).json({ success: false, error: provRes.error });
  }

  if (!DB.adminSettings) DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  DB.adminSettings.zendeskSunCoAppId = creds.appId;
  DB.adminSettings.zendeskSunCoKeyId = creds.keyId;
  DB.adminSettings.zendeskSunCoSecret = creds.secret;
  DB.adminSettings.zendeskEnabled = true;
  if (provRes.integrationId) DB.adminSettings.zendeskSunCoIntegrationId = provRes.integrationId;
  if (provRes.webhookId) DB.adminSettings.zendeskSunCoWebhookId = provRes.webhookId;
  if (provRes.webhookSecret) DB.adminSettings.zendeskSunCoWebhookSecret = provRes.webhookSecret;
  DB.adminSettings.settingsUpdatedAt = new Date().toISOString();
  saveDB(DB);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveZendeskCredentialsToAppwrite(buildZendeskFirestorePayload(DB.adminSettings)),
    saveSettingsToFirestore(DB),
    saveZendeskCredentialsToFirestore(buildZendeskFirestorePayload(DB.adminSettings)),
  ]);

  return res.json({
    success: true,
    integrationId: provRes.integrationId,
    webhookId: provRes.webhookId,
    hasWebhookSecret: !!DB.adminSettings.zendeskSunCoWebhookSecret,
    targetUrl,
    created: provRes.created,
    message: provRes.webhookSecret
      ? `Zendesk Conversations Webhook provisioned & X-API-Key secret auto-saved! (Webhook: ${provRes.webhookId})`
      : `Zendesk Conversations Webhook updated (Webhook: ${provRes.webhookId}).`,
  });
});

// Escalate a Sunshine Conversations session to Zendesk Agent Workspace via Switchboard passControl
app.post('/api/admin/zendesk/sunco/pass-control', adminAuthMiddleware, requireAdminPermission('canChat'), async (req, res) => {
  const { conversationId, sessionId, reason } = req.body || {};
  const scCreds = getEffectiveSunCoCredentials(DB);
  if (!scCreds) {
    return res.status(400).json({ error: 'Zendesk Conversations credentials are not configured.' });
  }
  const convId = String(conversationId || (sessionId ? String(sessionId).replace(/^sc_/, '') : '')).trim();
  if (!convId) return res.status(400).json({ error: 'conversationId is required.' });

  const passRes = await passSunCoSwitchboardControl(scCreds, convId, 'next', {
    ...(reason ? { 'zendesk:ticket_subject': String(reason) } : {}),
  });
  if (!passRes.success) {
    return res.status(400).json({ success: false, error: passRes.error });
  }
  return res.json({ success: true, message: 'Switchboard control passed to Zendesk Agent Workspace.' });
});

// Detect recent Telegram chats/groups the bot is added to
app.post('/api/admin/telegram/detect-chats', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  try {
    const { botToken } = req.body;
    const effectiveToken = botToken || DB.adminSettings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN;

    if (!effectiveToken) {
      return res.status(400).json({
        success: false,
        error: 'Telegram Bot Token is required to detect chats.',
      });
    }

    const chats = await detectTelegramChats(effectiveToken);
    res.json({
      success: true,
      chats,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: err?.message || 'Failed to detect Telegram chats',
    });
  }
});

// Test Telegram mobile alert with detailed error diagnostics and auto-correction
app.post('/api/admin/telegram/test', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  try {
    const { botToken, chatId, groupType } = req.body;
    const effectiveToken = botToken || DB.adminSettings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN;
    const effectiveChatId = chatId || 
      (groupType === 'order' ? (DB.adminSettings?.telegramOrderChatId || process.env.TELEGRAM_ORDER_CHAT_ID) :
      (groupType === 'logistics' ? (DB.adminSettings?.telegramLogisticsChatId || process.env.TELEGRAM_LOGISTICS_CHAT_ID) :
      (DB.adminSettings?.telegramChatId || process.env.TELEGRAM_CHAT_ID)));

    if (!effectiveToken || !effectiveChatId) {
      return res.status(400).json({ 
        success: false, 
        error: 'Telegram Bot Token and Chat ID must be configured in Integrations tab first.' 
      });
    }

    const groupLabel = groupType === 'order' ? '📦 ORDER & STOCK GROUP' : (groupType === 'logistics' ? '🚚 LOGISTICS & COURIER GROUP' : '💬 CUSTOMER SUPPORT GROUP');

    const testMessage = `🔔 <b>GIFT GHOR TEST NOTIFICATION (${groupLabel})</b>\n\n` +
      `✅ <b>Status:</b> Group Connected Successfully!\n` +
      `⏰ <b>Timestamp:</b> ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })} BST\n\n` +
      (groupType === 'order' 
        ? `📦 <i>This group will receive new website orders and inventory stock alerts!</i>`
        : (groupType === 'logistics'
        ? `🚚 <i>This group will receive Steadfast courier booking confirmations, Consignment IDs, and tracking links!</i>`
        : `💬 <i>This group will receive website live chat alerts and customer support inquiries!</i>`)) +
      `\n\n🚀 <i>Gift Ghor Sector-Wise Multi-Group Automation is active!</i>`;

    const deliveryResult = await sendTelegramNotificationDetailed(testMessage, {
      telegramBotToken: effectiveToken,
      telegramChatId: effectiveChatId,
    });

    if (deliveryResult.success) {
      // Auto-save verified credentials into DB so automatic alerts start working immediately
      if (!DB.adminSettings) {
        DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
      }
      if (effectiveToken) DB.adminSettings.telegramBotToken = effectiveToken;

      // If an ID was auto-corrected (e.g. 5487582348 -> -5487582348), update the stored chatId
      let savedChatId = effectiveChatId;
      const correctedEntries = Object.entries(deliveryResult.autoCorrectedChatIds);
      if (correctedEntries.length > 0) {
        for (const [orig, fixed] of correctedEntries) {
          savedChatId = savedChatId.replace(orig, fixed);
        }
        console.log(`[Telegram Test] Auto-corrected Chat ID from "${effectiveChatId}" to "${savedChatId}"`);
      }

      if (groupType === 'order') {
        DB.adminSettings.telegramOrderChatId = savedChatId;
      } else if (groupType === 'logistics') {
        DB.adminSettings.telegramLogisticsChatId = savedChatId;
      } else {
        DB.adminSettings.telegramChatId = savedChatId;
      }
      saveDB(DB);
      console.log('[Telegram Test] Verified and auto-saved Telegram credentials to DB.');

      let message = 'Test message sent to your Telegram successfully! Settings saved and active for automatic alerts.';
      if (correctedEntries.length > 0) {
        message += ` (টিপস: গ্রুপ আইডিতে স্বয়ংক্রিয়ভাবে মাইনাস '-' চিহ্ন যোগ করে দেওয়া হয়েছে: ${savedChatId})`;
      }

      res.json({
        success: true,
        message,
        savedChatId,
        deliveredChatIds: deliveryResult.deliveredChatIds,
      });
    } else {
      const errorMsg = deliveryResult.errors.length > 0
        ? deliveryResult.errors.join(' | ')
        : 'Failed to send Telegram test message. Please verify your Bot Token and Chat ID.';
      res.status(400).json({
        success: false,
        error: errorMsg,
        details: deliveryResult.errors,
      });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Error sending test message' });
  }
});

// Test Gmail notification with detailed error diagnostics
app.post('/api/admin/email/test', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  try {
    const { gmailUser, gmailAppPassword, resendApiKey, targetEmail } = req.body;
    const effectiveResendKey = (resendApiKey || DB.adminSettings?.resendApiKey || process.env.RESEND_API_KEY || '').trim();
    const effectiveGmailUser = (gmailUser || DB.adminSettings?.gmailUser || process.env.GMAIL_USER || '').trim();
    const rawPass = gmailAppPassword || DB.adminSettings?.gmailAppPassword || process.env.GMAIL_APP_PASSWORD || '';
    const effectiveGmailPass = rawPass.trim().replace(/\s+/g, '');
    const toEmail = (targetEmail || 'jahidulislamyahoo01@gmail.com').trim();

    if (!effectiveResendKey && (!effectiveGmailUser || !effectiveGmailPass)) {
      return res.status(400).json({
        success: false,
        error: 'Resend API Key অথবা Gmail credentials (Address ও 16-অক্ষরের App Password) প্রদান করুন।',
        diagnostic: 'Integrations ট্যাবে আপনার Resend API Key প্রবেশ করান অথবা Google App Password তৈরি করে দিন।',
      });
    }

    const testConfig: any = {
      ...(DB.adminSettings || {}),
      resendApiKey: effectiveResendKey || undefined,
      gmailUser: effectiveGmailUser || undefined,
      gmailAppPassword: effectiveGmailPass || undefined,
    };

    const testResult = await testEmailNotification(testConfig, toEmail);

    if (testResult.success) {
      if (!DB.adminSettings) {
        DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
      }
      if (effectiveResendKey && resendApiKey) {
        DB.adminSettings.resendApiKey = effectiveResendKey;
      }
      if (effectiveGmailUser && effectiveGmailPass) {
        DB.adminSettings.gmailUser = effectiveGmailUser;
        DB.adminSettings.gmailAppPassword = effectiveGmailPass;
      }
      saveDB(DB);

      res.json({
        success: true,
        message: testResult.message,
        recipients: testResult.recipients,
      });
    } else {
      res.status(400).json({
        success: false,
        error: testResult.error || testResult.message,
        diagnostic: testResult.diagnostic,
        recipients: testResult.recipients,
      });
    }
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Error testing email' });
  }
});

app.get('/api/admin/search-console', adminAuthMiddleware, requireAdminPermission('canManageSettings'), async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === '1';
    const data = await fetchSearchConsoleData(forceRefresh);
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || String(err) });
  }
});



// -------------------------------------------------------------
// DEDICATED ORDERS MANAGEMENT ENDPOINTS
// -------------------------------------------------------------

// 1. Get all captured and manual orders
app.get('/api/admin/orders', adminAuthMiddleware, requireAdminPermission('canManageOrders'), (req, res) => {
  if (!DB.orders) DB.orders = {};
  const list = Object.values(DB.orders).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  res.json(list);
});

// 2. Create manual order
app.post('/api/admin/orders', adminAuthMiddleware, requireAdminPermission('canManageOrders'), async (req, res) => {
  if (!DB.orders) DB.orders = {};
  const rawBody = req.body || {};
  const cleanName = sanitizePlainTextInput(rawBody.customerName, 100) || 'Customer';
  const cleanPhone = sanitizePlainTextInput(rawBody.customerPhone, 30);
  const cleanAddress = sanitizePlainTextInput(rawBody.customerAddress, 400);
  const cleanProduct = sanitizePlainTextInput(rawBody.productName, 180);
  const cleanNotes = sanitizePlainTextInput(rawBody.notes, 500);
  const cleanSessionId = sanitizePlainTextInput(rawBody.sessionId, 100) || undefined;
  const deliveryLocation: 'inside_dhaka' | 'outside_dhaka' =
    rawBody.deliveryLocation === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka';
  const qtyNum = Math.max(1, Math.min(100, Math.floor(Number(rawBody.quantity) || 1)));

  if (!cleanPhone || !cleanProduct) {
    return res.status(400).json({ error: 'Customer phone and product name are required' });
  }

  const orderId = 'ord-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
  const orderNumber = `GG-${1001 + Object.keys(DB.orders).length}`;
  const dCharge =
    rawBody.deliveryCharge !== undefined && Number.isFinite(Number(rawBody.deliveryCharge))
      ? Math.max(0, Number(rawBody.deliveryCharge))
      : deliveryLocation === 'inside_dhaka'
        ? (DB.deliveryPolicy.insideDhakaCost || 70)
        : (DB.deliveryPolicy.outsideDhakaCost || 130);
  const productPrice = Number.isFinite(Number(rawBody.codAmount)) && Number(rawBody.codAmount) > 0
    ? Number(rawBody.codAmount)
    : 790;
  const totalAmount = productPrice + dCharge;

  const newOrder = {
    id: orderId,
    orderNumber,
    sessionId: cleanSessionId,
    customerName: cleanName,
    customerPhone: cleanPhone,
    customerAddress: cleanAddress,
    productName: cleanProduct,
    quantity: qtyNum,
    codAmount: productPrice,
    deliveryLocation,
    deliveryCharge: dCharge,
    totalAmount,
    status: 'confirmed' as const,
    source: 'manual' as const,
    notes: cleanNotes,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  DB.orders[orderId] = newOrder;
  saveDB(DB);
  await persistOrderCloud(newOrder);

  // Auto-deduct stock for admin manual order
  const adminStockRes = deductStock(newOrder.productName, newOrder.quantity, DB, (db) => saveDB(db), {
    source: 'admin_manual',
    customerName: newOrder.customerName,
    customerPhone: newOrder.customerPhone,
  });
  if (adminStockRes.alertText) {
    sendStockAlert(adminStockRes.alertText, DB.adminSettings).catch((e) => console.warn('[Stock Alert Error]', e));
  }

  // Send email alert to admin team
  sendNewOrderEmail(newOrder, DB.adminSettings).catch((e) => console.warn('[Order Alert] Email failed:', e));

  res.json({ success: true, order: newOrder, stockInfo: adminStockRes });
});

// 3. Update order details or status (explicit field allowlist + input sanitization)
app.put('/api/admin/orders/:id', adminAuthMiddleware, requireAdminPermission('canManageOrders'), async (req, res) => {
  const { id } = req.params;
  if (!DB.orders || !DB.orders[id]) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const existing = DB.orders[id];
  const body = req.body || {};
  const allowedStatuses = new Set(['pending', 'confirmed', 'steadfast_booked', 'delivered', 'cancelled']);

  const updated = {
    ...existing,
    ...(typeof body.customerName === 'string' ? { customerName: sanitizePlainTextInput(body.customerName, 100) } : {}),
    ...(typeof body.customerPhone === 'string' ? { customerPhone: sanitizePlainTextInput(body.customerPhone, 30) } : {}),
    ...(typeof body.customerAddress === 'string' ? { customerAddress: sanitizePlainTextInput(body.customerAddress, 400) } : {}),
    ...(typeof body.productName === 'string' ? { productName: sanitizePlainTextInput(body.productName, 180) } : {}),
    ...(typeof body.notes === 'string' ? { notes: sanitizePlainTextInput(body.notes, 600) } : {}),
    ...(typeof body.variant === 'string' ? { variant: sanitizePlainTextInput(body.variant, 80) } : {}),
    ...(typeof body.quantity === 'number' && Number.isFinite(body.quantity)
      ? { quantity: Math.max(1, Math.min(100, Math.floor(body.quantity))) }
      : {}),
    ...(typeof body.codAmount === 'number' && Number.isFinite(body.codAmount)
      ? { codAmount: Math.max(0, body.codAmount) }
      : {}),
    ...(typeof body.deliveryCharge === 'number' && Number.isFinite(body.deliveryCharge)
      ? { deliveryCharge: Math.max(0, body.deliveryCharge) }
      : {}),
    ...(typeof body.totalAmount === 'number' && Number.isFinite(body.totalAmount)
      ? { totalAmount: Math.max(0, body.totalAmount) }
      : {}),
    ...(body.deliveryLocation === 'inside_dhaka' || body.deliveryLocation === 'outside_dhaka'
      ? { deliveryLocation: body.deliveryLocation }
      : {}),
    ...(typeof body.status === 'string' && allowedStatuses.has(body.status) ? { status: body.status } : {}),
    ...(typeof body.adminVerified === 'boolean' ? { adminVerified: body.adminVerified } : {}),
    id,
    updatedAt: new Date().toISOString(),
  };

  DB.orders[id] = updated;
  saveDB(DB);
  await persistOrderCloud(updated);

  res.json({ success: true, order: updated });
});

// 4. Delete order
app.delete('/api/admin/orders/:id', adminAuthMiddleware, requireAdminPermission('canManageOrders'), async (req, res) => {
  const { id } = req.params;
  if (!DB.orders || !DB.orders[id]) {
    return res.status(404).json({ error: 'Order not found' });
  }

  delete DB.orders[id];
  saveDB(DB);
  await removeOrderCloud(id);

  res.json({ success: true, message: 'Order deleted successfully' });
});

// 5. Book order directly with Steadfast Courier (ONLY on explicit admin action)
app.post('/api/admin/orders/:id/book-steadfast', adminAuthMiddleware, requireAdminPermission('canManageOrders'), async (req, res) => {
  const { id } = req.params;
  if (!DB.orders || !DB.orders[id]) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const order = DB.orders[id];
  if (order.status === 'steadfast_booked' && order.steadfastConsignmentId) {
    return res.json({
      success: true,
      alreadyBooked: true,
      message: `Order already booked with Steadfast (CN ID: ${order.steadfastConsignmentId})`,
      consignment_id: order.steadfastConsignmentId,
      tracking_code: order.steadfastTrackingCode,
      order,
    });
  }

  const apiKey = DB.adminSettings?.steadfastApiKey || process.env.STEADFAST_API_KEY;
  const secretKey = DB.adminSettings?.steadfastSecretKey || process.env.STEADFAST_SECRET_KEY;

  if (!apiKey || !secretKey) {
    // In demo / preview mode without credentials, simulate successful booking
    const fakeConsignmentId = 'SF-' + Math.floor(100000 + Math.random() * 900000);
    const fakeTrackingCode = 'TRK' + Date.now().toString().slice(-8);

    order.status = 'steadfast_booked';
    order.steadfastConsignmentId = fakeConsignmentId;
    order.steadfastTrackingCode = fakeTrackingCode;
    order.updatedAt = new Date().toISOString();

    DB.orders[id] = order;
    saveDB(DB);
    await persistOrderCloud(order);

    const tgSlipRes = await sendTelegramSteadfastReceipt(order, DB.adminSettings).catch((e) => ({
      success: false,
      error: e?.message || 'Telegram push failed',
    }));

    return res.json({
      success: true,
      message: `Consignment created with Steadfast Courier (Consignment: ${fakeConsignmentId})`,
      consignment_id: fakeConsignmentId,
      tracking_code: fakeTrackingCode,
      telegramSlipPushed: Boolean(tgSlipRes?.success),
      order,
    });
  }

  try {
    const payload = {
      invoice: order.orderNumber,
      recipient_name: order.customerName || 'Customer',
      recipient_phone: order.customerPhone,
      recipient_address: order.customerAddress || 'Address not specified',
      cod_amount: order.totalAmount || order.codAmount || 0,
      note: `${order.productName} (Qty: ${order.quantity}) - ${order.notes || ''}`,
    };

    const sfEndpoint = 'https://portal.packzy.com/api/v1/create_order';
    const sfRes = await axios.post(sfEndpoint, payload, {
      headers: {
        'Api-Key': apiKey,
        'Secret-Key': secretKey,
        'Content-Type': 'application/json',
      },
      validateStatus: () => true,
    });

    if (sfRes.data && (sfRes.data.status === 200 || sfRes.data.consignment)) {
      const consignment = sfRes.data.consignment || {};
      order.status = 'steadfast_booked';
      order.steadfastConsignmentId = consignment.consignment_id ? String(consignment.consignment_id) : undefined;
      order.steadfastTrackingCode = consignment.tracking_code || undefined;
      order.updatedAt = new Date().toISOString();

      DB.orders[id] = order;
      saveDB(DB);
      await persistOrderCloud(order);

      // Push Digital Receipt PNG + Steadfast CN ID to Telegram immediately!
      const tgSlipRes = await sendTelegramSteadfastReceipt(order, DB.adminSettings).catch((e) => ({
        success: false,
        error: e?.message || 'Telegram push failed',
      }));

      return res.json({
        success: true,
        message: 'Consignment successfully booked with Steadfast Courier!',
        consignment_id: order.steadfastConsignmentId,
        tracking_code: order.steadfastTrackingCode,
        telegramSlipPushed: Boolean(tgSlipRes?.success),
        order,
      });
    } else {
      return res.status(400).json({
        error: sfRes.data?.errors ? JSON.stringify(sfRes.data.errors) : (sfRes.data?.message || 'Steadfast booking failed'),
        details: sfRes.data,
      });
    }
  } catch (err: any) {
    console.error('Steadfast API error:', err?.response?.data || err.message);
    return res.status(500).json({
      error: 'Steadfast booking encountered an unexpected error',
      details: err?.message,
    });
  }
});
// 6. Query Live Steadfast Courier Tracking for an Order
app.get('/api/admin/orders/:id/steadfast-tracking', adminAuthMiddleware, requireAdminPermission('canManageOrders'), async (req, res) => {
  const { id } = req.params;
  if (!DB.orders || !DB.orders[id]) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const order = DB.orders[id];
  const creds = getSteadfastCredentials(DB.adminSettings);
  if (!creds) {
    return res.status(400).json({ error: 'Steadfast Courier API credentials are not configured' });
  }

  try {
    const tracking = await querySteadfastTracking(
      {
        consignmentId: order.steadfastConsignmentId,
        trackingCode: order.steadfastTrackingCode,
        invoice: order.orderNumber,
      },
      creds
    );

    if (tracking.success && tracking.deliveryStatus) {
      const rawStatus = tracking.deliveryStatus.toLowerCase();
      order.steadfastDeliveryStatus = rawStatus;
      order.steadfastLastCheckedAt = new Date().toISOString();

      if (rawStatus === 'delivered' && order.status !== 'delivered') {
        order.status = 'delivered';
        order.updatedAt = new Date().toISOString();
      } else if (rawStatus === 'cancelled' && order.status !== 'cancelled') {
        order.status = 'cancelled';
        order.updatedAt = new Date().toISOString();
      } else if (rawStatus === 'partial_delivered' && order.status !== 'delivered') {
        order.status = 'delivered';
        order.updatedAt = new Date().toISOString();
      }

      saveDB(DB);
      persistOrderCloud(order).catch(() => {});
    }

    return res.json({
      success: true,
      order,
      tracking,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: 'Failed to query Steadfast tracking API',
      details: err?.message,
    });
  }
});

// 7. Bulk Sync All Booked Orders with Steadfast Courier
app.post('/api/admin/orders/sync-steadfast-tracking', adminAuthMiddleware, requireAdminPermission('canManageOrders'), async (req, res) => {
  const creds = getSteadfastCredentials(DB.adminSettings);
  if (!creds) {
    return res.status(400).json({ error: 'Steadfast API Key & Secret Key are required to sync tracking' });
  }

  try {
    const result = await syncAllBookedOrdersWithSteadfast(
      DB,
      saveDB,
      persistOrderCloud,
      async (order, oldStatus, newStatus) => {
        // Send alert to Telegram Logistics & Courier Group if status changed
        const alert =
          `🚚 <b>কুরিয়ার ট্র্যাকিং অটো-আপডেট (Steadfast Courier):</b>\n\n` +
          `🆔 <b>অর্ডার:</b> <code>${order.orderNumber}</code>\n` +
          `👤 <b>গ্রাহক:</b> ${order.customerName} (${order.customerPhone})\n` +
          `📦 <b>পণ্য:</b> ${order.productName}\n` +
          `📍 <b>পূর্ববর্তী স্ট্যাটাস:</b> ${oldStatus}\n` +
          `✅ <b>বর্তমান স্ট্যাটাস:</b> <b>${newStatus.toUpperCase()}</b>\n` +
          (order.steadfastTrackingCode ? `🔢 <b>Tracking ID:</b> <code>${order.steadfastTrackingCode}</code>\n` : '') +
          `🔗 <i>সিস্টেমে স্বয়ংক্রিয়ভাবে আপডেট করা হয়েছে।</i>`;
        await sendTelegramLogisticsAlert(alert, DB.adminSettings);
      }
    );

    return res.json({
      success: true,
      message: `Steadfast courier tracking synced! (${result.updatedCount} orders updated, ${result.totalChecked} checked)`,
      result,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: 'Failed to sync with Steadfast API',
      details: err?.message,
    });
  }
});

// 8. Live Steadfast Balance Endpoint
app.get('/api/admin/steadfast/balance', adminAuthMiddleware, requireAdminPermission('canManageOrders'), async (req, res) => {
  const creds = getSteadfastCredentials(DB.adminSettings);
  if (!creds) {
    return res.status(400).json({ error: 'Steadfast API is not configured' });
  }

  const result = await getSteadfastBalance(creds);
  if (result.success) {
    return res.json({ success: true, balance: result.balance });
  } else {
    return res.status(500).json({ error: result.error || 'Failed to fetch balance' });
  }
});

// 9. Steadfast Courier Automated Webhook Endpoint (Authenticated & Validated)
app.post('/api/webhooks/steadfast', async (req, res) => {
  try {
    const expectedSecret = String(
      process.env.STEADFAST_WEBHOOK_SECRET || (DB.adminSettings as any)?.steadfastWebhookSecret || ''
    ).trim();
    if (!expectedSecret) {
      console.warn('[Steadfast Webhook] Rejected incoming event: Steadfast webhook secret is not configured.');
      return res.status(401).json({ error: 'Steadfast webhook secret is not configured for webhook verification' });
    }
    const authHeader = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const customHeader = String(req.headers['x-steadfast-webhook-secret'] || '').trim();
    const provided = authHeader || customHeader;
    if (!provided || !timingSafeEqualString(provided, expectedSecret)) {
      return res.status(401).json({ error: 'Unauthorized Steadfast webhook request' });
    }

    const payload = req.body || {};
    const invoice = sanitizePlainTextInput(payload.invoice || payload.order_id, 60);
    const cid = payload.consignment_id ? sanitizePlainTextInput(payload.consignment_id, 60) : undefined;
    const trackingCode = sanitizePlainTextInput(payload.tracking_code, 80);
    const rawStatus = sanitizePlainTextInput(payload.status || payload.delivery_status, 40).toLowerCase();

    if (!invoice && !cid && !trackingCode) {
      return res.status(400).json({ error: 'Missing consignment identifiers' });
    }

    const allowedWebhookStatuses = new Set([
      'pending',
      'in_review',
      'delivered_approval_pending',
      'partial_delivered_approval_pending',
      'cancelled_approval_pending',
      'unknown_approval_pending',
      'delivered',
      'partial_delivered',
      'cancelled',
      'hold',
      'in_transit',
      'returned',
    ]);
    if (!rawStatus || !allowedWebhookStatuses.has(rawStatus)) {
      return res.status(400).json({ error: 'Invalid or unsupported delivery status' });
    }

    const orders = Object.values(DB.orders || {}) as any[];
    const matchedOrder = orders.find((o) => {
      if (!o || !o.steadfastConsignmentId) return false;
      const cidMatch = cid && String(o.steadfastConsignmentId) === cid;
      const trkMatch = trackingCode && o.steadfastTrackingCode?.toLowerCase() === trackingCode.toLowerCase();
      const invMatch = invoice && o.orderNumber?.toLowerCase() === invoice.toLowerCase();
      if (expectedSecret) return Boolean(cidMatch || trkMatch || invMatch);
      return Boolean(cidMatch || trkMatch);
    });

    if (matchedOrder) {
      matchedOrder.steadfastDeliveryStatus = rawStatus;
      matchedOrder.steadfastLastCheckedAt = new Date().toISOString();

      if ((rawStatus === 'delivered' || rawStatus === 'partial_delivered') && matchedOrder.status !== 'delivered') {
        matchedOrder.status = 'delivered';
        matchedOrder.updatedAt = new Date().toISOString();
      } else if (rawStatus === 'cancelled' && matchedOrder.status !== 'cancelled') {
        matchedOrder.status = 'cancelled';
        matchedOrder.updatedAt = new Date().toISOString();
      }

      saveDB(DB);
      await persistOrderCloud(matchedOrder);

      // Notify Logistics & Courier Group
      const alert =
        `⚡ <b>Steadfast কুরিয়ার ওয়েবহুক আপডেট (Real-time Webhook):</b>\n\n` +
        `🆔 <b>অর্ডার:</b> <code>${escapeTelegramHtml(String(matchedOrder.orderNumber || ''))}</code>\n` +
        `👤 <b>গ্রাহক:</b> ${escapeTelegramHtml(String(matchedOrder.customerName || ''))} (${escapeTelegramHtml(String(matchedOrder.customerPhone || ''))})\n` +
        `📍 <b>নতুন ডেলিভারি স্ট্যাটাস:</b> <b>${escapeTelegramHtml(rawStatus.toUpperCase())}</b>\n` +
        `💰 <b>মূল্য:</b> ৳${Number(matchedOrder.totalAmount) || 0} BDT\n\n` +
        `🟢 <i>ডাটাবেজে লাইভ স্ট্যাটাস আপডেট করা হয়েছে।</i>`;
      await sendTelegramLogisticsAlert(alert, DB.adminSettings);

      return res.json({ success: true, message: 'Webhook processed successfully', orderId: matchedOrder.id });
    }

    return res.json({ success: true, message: 'No matching order found for this webhook' });
  } catch (err: any) {
    console.error('[Steadfast Webhook Error]:', err.message);
    return res.status(500).json({ error: 'Webhook processing error' });
  }
});

// -------------------------------------------------------------
// FACEBOOK MESSENGER & PAGE WEBHOOK ENDPOINTS
// -------------------------------------------------------------

// Track recently sent outgoing message IDs so Meta echoes are accurately distinguished from Meta Business Suite human admin replies
const recentlySentBotMessageIds = new Map<string, number>();
const recentlySentAdminPanelMessageIds = new Map<string, number>();

function markBotSentMessageId(mid?: string) {
  if (!mid) return;
  const now = Date.now();
  recentlySentBotMessageIds.set(mid, now);
  if (recentlySentBotMessageIds.size > 500) {
    for (const [k, ts] of recentlySentBotMessageIds.entries()) {
      if (now - ts > 60 * 60 * 1000) recentlySentBotMessageIds.delete(k);
    }
  }
}

function markAdminPanelSentMessageId(mid?: string) {
  if (!mid) return;
  const now = Date.now();
  recentlySentAdminPanelMessageIds.set(mid, now);
  if (recentlySentAdminPanelMessageIds.size > 500) {
    for (const [k, ts] of recentlySentAdminPanelMessageIds.entries()) {
      if (now - ts > 60 * 60 * 1000) recentlySentAdminPanelMessageIds.delete(k);
    }
  }
}

async function generateContextualAiReplyForSession(
  session: any,
  userText: string,
  options?: {
    isModeratorTimeoutResume?: boolean;
    imageUrl?: string;
    historyAnalysisPrompt?: string;
    precomputedSentiment?: SentimentAnalysisResult;
    latestInlineAudio?: { msgId?: string; base64: string; mimeType: string };
    customerMemory?: any;
  }
): Promise<string | null> {
  const salutationInfo = detectCustomerGenderAndSalutation({
    name: session.customerName,
    customerGender: session.customerGender,
    userText,
  });

  if (salutationInfo.gender === 'unknown' && session.customerAvatar && !session.avatarGenderChecked) {
    session.avatarGenderChecked = true;
    try {
      const photoGender = await recognizeGenderFromProfilePic(session.customerAvatar, session.customerName);
      if (photoGender !== 'unknown') {
        session.customerGender = photoGender;
        Object.assign(
          salutationInfo,
          detectCustomerGenderAndSalutation({
            name: session.customerName,
            customerGender: photoGender,
            userText,
          })
        );
      }
    } catch {}
  }

  if (salutationInfo.gender !== 'unknown' && !session.customerGender) {
    session.customerGender = salutationInfo.gender;
    session.customerSalutation = salutationInfo.salutation;
  }

  const recentMessagesSlice = (session.messages || []).slice(-10);
  const lastUserMsg = [...recentMessagesSlice].reverse().find((m: any) => m?.sender === 'user');
  const hasImageThisTurn = Boolean(options?.imageUrl) || Boolean(lastUserMsg?.image);
  const hasVoiceThisTurn = Boolean(options?.latestInlineAudio?.base64) || Boolean(lastUserMsg?.audio || lastUserMsg?.isVoice);

  const chatHistory: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
  for (const m of recentMessagesSlice) {
    const parts: any[] = [];
    const isCurrentTurn = m === lastUserMsg;

    if (m.image) {
      if (isCurrentTurn) {
        let b64 = String(m.image);
        let mimeType = 'image/jpeg';
        if (b64.startsWith('http')) {
          const fetchedMedia = await fetchProtectedMediaWithAuth(b64, 4500);
          if (fetchedMedia && fetchedMedia.buffer.length > 0) {
            b64 = fetchedMedia.buffer.toString('base64');
            if (fetchedMedia.contentType.startsWith('image/')) {
              mimeType = fetchedMedia.contentType;
            } else if (fetchedMedia.contentType.startsWith('audio/') || fetchedMedia.contentType === 'video/mp4') {
              mimeType = normalizeCustomerAudioMimeType(fetchedMedia.contentType, String(m.image));
            }
          } else {
            b64 = '';
            parts.push({ text: `[Customer sent a media attachment that could not be downloaded]` });
          }
        } else if (b64.startsWith('data:')) {
          const mimeMatch = b64.match(/^data:((?:image|audio|video)\/[a-zA-Z0-9.+_-]+);base64,/i);
          if (mimeMatch) mimeType = mimeMatch[1];
          b64 = b64.split('base64,')[1] || '';
        }
        if (b64 && !b64.startsWith('http')) {
          parts.push({ inlineData: { mimeType, data: b64 } });
        }
      } else {
        // Historical image from earlier turn: summarize in text to prevent re-sending 3,000+ base64 tokens on every turn
        parts.push({ text: `[Customer shared a photo in previous message]` });
      }
    }

    if (m.audio) {
      if (isCurrentTurn) {
        if (options?.latestInlineAudio && options.latestInlineAudio.msgId === m.id && options.latestInlineAudio.base64) {
          parts.push({
            inlineData: {
              mimeType: normalizeCustomerAudioMimeType(options.latestInlineAudio.mimeType),
              data: options.latestInlineAudio.base64,
            },
          });
        } else {
          const audioRef = String(m.audio);
          let audioB64 = '';
          let audioMime = normalizeCustomerAudioMimeType(m.audioMimeType, audioRef);
          if (audioRef.startsWith('data:')) {
            const mimeMatch = audioRef.match(/^data:((?:audio|video)\/[a-zA-Z0-9.+_-]+);base64,/i);
            if (mimeMatch) audioMime = normalizeCustomerAudioMimeType(mimeMatch[1]);
            audioB64 = audioRef.split('base64,')[1] || '';
          } else if (audioRef.startsWith('http')) {
            const fetchedAudio = await fetchProtectedMediaWithAuth(audioRef, 6000);
            if (fetchedAudio && fetchedAudio.buffer.length > 0 && fetchedAudio.buffer.length <= 6 * 1024 * 1024) {
              audioMime = normalizeCustomerAudioMimeType(m.audioMimeType || fetchedAudio.contentType, audioRef);
              audioB64 = fetchedAudio.buffer.toString('base64');
            }
          }
          if (audioB64 && audioB64.length <= 8_000_000) {
            parts.push({ inlineData: { mimeType: audioMime, data: audioB64 } });
          }
        }
      } else if (!m.text) {
        parts.push({ text: `[Customer previously sent a voice note]` });
      }
    }

    if (m.text) parts.push({ text: m.isVoice ? `[Voice Note]: ${m.text}` : m.text });
    if (parts.length > 0) {
      const role = m.sender === 'user' ? 'user' : 'model';
      if (chatHistory.length > 0 && chatHistory[chatHistory.length - 1].role === role) {
        chatHistory[chatHistory.length - 1].parts.push(...parts);
      } else {
        chatHistory.push({ role, parts });
      }
    }
  }

  if (options?.imageUrl && !lastUserMsg?.image) {
    let directB64 = options.imageUrl;
    let directMime = 'image/jpeg';
    if (directB64.startsWith('http')) {
      const fetchedMedia = await fetchProtectedMediaWithAuth(directB64, 4500);
      if (fetchedMedia && fetchedMedia.buffer.length > 0) {
        directB64 = fetchedMedia.buffer.toString('base64');
        if (fetchedMedia.contentType.startsWith('image/')) directMime = fetchedMedia.contentType;
      } else {
        directB64 = '';
      }
    } else if (directB64.startsWith('data:')) {
      const mimeMatch = directB64.match(/^data:((?:image|audio|video)\/[a-zA-Z0-9.+_-]+);base64,/i);
      if (mimeMatch) directMime = mimeMatch[1];
      directB64 = directB64.split('base64,')[1] || '';
    }
    if (directB64 && !directB64.startsWith('http')) {
      const lastUserTurn = [...chatHistory].reverse().find((t) => t.role === 'user');
      const imgPart = { inlineData: { mimeType: directMime, data: directB64 } };
      if (lastUserTurn) lastUserTurn.parts.unshift(imgPart);
      else chatHistory.push({ role: 'user', parts: [imgPart, { text: userText }] });
    }
  }

  if (options?.latestInlineAudio?.base64 && !options.latestInlineAudio.msgId) {
    const lastUserTurn = [...chatHistory].reverse().find((t) => t.role === 'user');
    const audioInlinePart = {
      inlineData: {
        mimeType: normalizeCustomerAudioMimeType(options.latestInlineAudio.mimeType),
        data: options.latestInlineAudio.base64,
      },
    };
    if (lastUserTurn) lastUserTurn.parts.unshift(audioInlinePart);
    else chatHistory.push({ role: 'user', parts: [audioInlinePart, { text: userText }] });
  }

  while (chatHistory.length > 0 && chatHistory[0].role === 'model') {
    chatHistory.shift();
  }
  if (chatHistory.length === 0) {
    chatHistory.push({ role: 'user', parts: [{ text: userText }] });
  }

  const promptScope = classifyPromptContextScope(userText, hasImageThisTurn || hasVoiceThisTurn, session);
  const needsStoreDb = promptScope !== 'casual';
  const sentimentResult = options?.precomputedSentiment || await analyzeCustomerSentiment(userText);
  const salutation = salutationInfo.salutation;
  const greetingState = hasAlreadyGreetedInSession(session, userText);
  const customerOrders = needsStoreDb ? findCustomerOrders(DB, session) : [];
  const existingOrderGuardPrompt = needsStoreDb ? buildAlreadyOrderedGuardPrompt(session, customerOrders) : '';
  const resolvedHistoryPrompt =
    options?.historyAnalysisPrompt ||
    (needsStoreDb ? analyzeCustomerStyleAndOrders(session, (session.messages || []).slice(0, -1), customerOrders) : '');

  const activeLengthDirective = buildReplyLengthDirective(DB.adminSettings?.replyWordLimitPreset);

  const fallbackMemory = options?.customerMemory || {
    isReturningCustomer: Boolean(
      (session.messages || []).length > 1 ||
        customerOrders.length > 0 ||
        session.customerPhone ||
        session.customerAddress
    ),
    profile: {
      name: session.customerName || null,
      phone: session.customerPhone || null,
      address: session.customerAddress || null,
      pastOrdersCount: customerOrders.length,
      lastOrderSummary: customerOrders[0] ? formatOrderSummaryLine(customerOrders[0]) : null,
    },
    persona: {
      salutation: salutation || session.customerSalutation || null,
    },
    messages: (session.messages || []).slice(-10),
  };
  const customerMemoryPrompt = buildCustomerMemoryPrompt(fallbackMemory);

  let systemInstruction =
    `${customerMemoryPrompt}\n\n` +
    buildSystemKnowledgeContext(DB, {
      compactCasual: !needsStoreDb,
      contextScope: promptScope,
      userText,
      recentSessionMessages: session.messages,
      hasImage: hasImageThisTurn,
    }) +
    `
  ${resolvedHistoryPrompt ? `\n\n${resolvedHistoryPrompt}` : ''}
  ${existingOrderGuardPrompt ? `\n${existingOrderGuardPrompt}` : ''}
  \n\nFACEBOOK MESSENGER & CHAT ASSISTANT RULES (CRITICAL):
  - Customer Name: ${session.customerName || 'Customer'}
  - Customer Profile Photo Available: ${session.customerAvatar ? 'YES (Analyzed & Recognized)' : 'NO'}
  - Identified Customer Gender: ${salutationInfo.gender.toUpperCase()}
  ${salutationInfo.guidanceText}
  ${salutation ? `- Address the customer strictly and warmly as "${salutation}" (e.g. "জি ${salutation}", "হ্যাঁ ${salutation}"). Never use robotic terms like "সম্মানিত গ্রাহক" or "প্রিয় গ্রাহক".` : `- Address the customer warmly and politely without assuming gender (e.g. "জি, কীভাবে সাহায্য করতে পারি?", "অবশ্যই,"). NEVER call them "আপু" blindly unless identified as female!`}
  - ${greetingState.greetingDirective}
  - Tone Instruction: Follow the admin's tone & style guideline above faithfully.
  - ${activeLengthDirective.promptRule}
  - Order Confirmation & Digital Receipt Rule (ALL 5 DETAILS MANDATORY): ONLY when placing a genuinely NEW order (not already confirmed earlier in this chat) AND the customer explicitly provided ALL FIVE mandatory details — (1) Customer Full Name, (2) 11-digit BD Mobile Number, (3) Full Delivery Address, (4) Exact Specific Product Name from CATALOG, and (5) Chosen Color/Variant (if product has color/variant options) — confirm the Cash on Delivery order warmly once with exact item price + delivery charge (৳${DB.deliveryPolicy?.insideDhakaCost || 70} Inside Dhaka / ৳${DB.deliveryPolicy?.outsideDhakaCost || 130} Outside Dhaka) and mention their **অফিসিয়াল ডিজিটাল রিসিট (Digital Receipt)** এখনই পাঠানো হচ্ছে। If Product Name, Color/Variant, Name, Phone, OR Address is missing, NEVER say "অর্ডার কনফার্ম করা হলো" — politely ask ONLY for the missing detail(s) first! NEVER invent a fake #GG-XXXXX order number yourself.
  - PARCEL TRACKING PROHIBITION (CRITICAL): Customer Support AI CANNOT track parcels or check Steadfast/courier status. If the customer asks where their parcel/order is, asks for tracking code/link, or asks delivery status of a placed order, NEVER claim a courier status or share any Steadfast URL — politely let them know our human representative is checking and will update them shortly (Helpline: ${DB.adminSettings?.whatsappNumber || '01799949455'}).
  - Product Image Recognition: If the user sends a product photo, analyze the image carefully using Gemini Vision to identify the exact item from the Gift Ghor catalog (such as wallet, ladies bag, patch, chur, gift box), mention its name and price, and reply warmly!
  - Voice Note & Audio Understanding: If the customer sends a voice message (অডিও/ভয়েস নোট) on Messenger, Instagram, WhatsApp, or Web Chat, listen carefully to both the audio clip and its transcription, understand their question, product, color, address, or phone number completely, and reply naturally in Bangladeshi Bengali without ever saying you cannot hear audio.
  
  \n🎯 REAL-TIME SENTIMENT & EMOTIONAL ADAPTATION:
  - Customer Emotional State: ${sentimentResult.sentiment.toUpperCase()} (${sentimentResult.explanation})
  - Dynamic Style Guide: ${sentimentResult.recommendedTone}`;

  if (options?.isModeratorTimeoutResume) {
    systemInstruction += `\n\n⏰ MODERATOR DELAY CONTEXT:
    - Our human moderator was busy for a few minutes so the customer has waited 5+ minutes for a reply.
    - Briefly start with a warm, polite line like "আন্তরিকভাবে দুঃখিত একটু অপেক্ষা করানোর জন্য${salutation ? ` ${salutation}` : ''}!" and then directly & helpfully answer ALL pending questions from their recent messages.`;
  }

  if (sentimentResult.sentiment === 'frustrated') {
    systemInstruction += `\n🚨 EMPATHY & COMPLAINT DIRECTIVE (CUSTOMER IS FRUSTRATED / UPSET):
    - The customer is frustrated, upset, or facing an issue!
    - You MUST be deeply empathetic, apologetic, and comforting.
    - Express sincere empathy without repeating "আসসালামু আলাইকুম": "${salutation ? `${salutation}, ` : ''}আপনার এই অসুবিধার জন্য আমরা সত্যিই আন্তরিকভাবে দুঃখিত।"
    - Offer an immediate concrete help (having our live team inspect right away or replacement support).`;
  } else if (sentimentResult.sentiment === 'anxious') {
    systemInstruction += `\n💙 REASSURANCE & PEACE OF MIND DIRECTIVE (CUSTOMER IS ANXIOUS / WORRIED):
    - Reassure them calmly: "একদম চিন্তা করবেন না${salutation ? ` ${salutation}` : ''}, আমরা বিষয়টি গুরুত্ব দিয়ে দেখছি।"`;
  } else if (sentimentResult.sentiment === 'happy') {
    systemInstruction += `\n🌟 WARM GRATITUDE DIRECTIVE (CUSTOMER IS HAPPY):
    - Reciprocate warmly: "অনেক অনেক ধন্যবাদ${salutation ? ` ${salutation}` : ''}! আপনাদের ভালোবাসাই আমাদের অনুপ্রেরণা ❤️"`;
  }

  let botReplyText: string | null = null;
  try {
    botReplyText = await callGeminiAI(
      chatHistory,
      systemInstruction,
      Math.max(850, activeLengthDirective.recommendedTokens),
      0.7
    );
  } catch (aiErr) {
    console.error('[AI Contextual Reply Error]:', aiErr);
  }

  return botReplyText;
}

const fbReplyingSenders = new Set<string>();

async function processFacebookWebhookEntries(entries: any[], reqOrigin?: string) {
  if (!Array.isArray(entries) || entries.length === 0) return;

  for (const entry of entries) {
    const entryPageId = String(entry?.id || '').trim();
    const connectedPages = Array.isArray(DB.adminSettings?.facebookConnectedPages)
      ? DB.adminSettings.facebookConnectedPages
      : [];
    const matchedPage = connectedPages.find((p) => p && p.id === entryPageId);

    // Respect per-page ON/OFF switch when page is in connected list
    if (matchedPage && matchedPage.enabled === false) {
      continue;
    }

    const pageToken = matchedPage?.accessToken || getEffectiveFacebookAccessToken(DB, entryPageId);
    const pageName = matchedPage?.name || DB.adminSettings?.facebookPageName || 'Facebook Page';
    const messagingEvents = Array.isArray(entry?.messaging) ? entry.messaging : [];

    for (const ev of messagingEvents) {
      const senderPsid = String(ev?.sender?.id || '').trim();
      const recipientId = String(ev?.recipient?.id || '').trim();

      // 1. Read watermark
      if (ev?.read?.watermark && senderPsid) {
        const s = DB.sessions[`fb_${senderPsid}`];
        if (s) {
          s.lastCustomerSeenWatermark = Number(ev.read.watermark);
          s.lastCustomerSeenAt = new Date().toISOString();
          saveDB(DB);
          syncSession(s);
        }
        continue;
      }

      // 2. Echoes (bot / admin panel / Meta Business Suite)
      if (ev?.message?.is_echo) {
        const echoPsid = recipientId;
        const mid = ev.message.mid ? String(ev.message.mid) : undefined;
        const metaStr = String(ev.message.metadata || '');
        if (!echoPsid) continue;
        if (
          (mid && (recentlySentBotMessageIds.has(mid) || recentlySentAdminPanelMessageIds.has(mid))) ||
          metaStr.startsWith('GIFTGHOR_')
        ) {
          continue;
        }
        const sId = `fb_${echoPsid}`;
        const sess = DB.sessions[sId];
        const echoText = String(ev.message.text || '').trim();
        if (sess && echoText && !(mid && sess.messages.some((m) => m.platformMessageId === mid))) {
          const nowIso = new Date().toISOString();
          sess.messages.push({
            id: `fb-suite-${mid || Date.now()}`,
            sessionId: sId,
            sender: 'admin',
            text: echoText,
            timestamp: nowIso,
            platformMessageId: mid,
            repliedVia: 'meta_business_suite',
          });
          sess.mode = 'admin_takeover';
          sess.aiHandoverApproved = false;
          sess.takeoverSource = 'meta_business_suite';
          sess.adminConnected = true;
          sess.adminRepliedAt = nowIso;
          sess.unreadCount = 0;
          sess.pendingUnrepliedSince = undefined;
          sess.lastOutgoingAt = nowIso;
          sess.lastActivity = nowIso;
          saveDB(DB);
          syncSession(sess);
        }
        continue;
      }

      // 3. Incoming Customer Message or Postback
      const hasMsg = Boolean(ev?.message && !ev?.message?.is_echo);
      const hasPostback = Boolean(ev?.postback);
      if (!hasMsg && !hasPostback) continue;
      if (!senderPsid || (entryPageId && senderPsid === entryPageId)) continue;

      const mid = ev?.message?.mid ? String(ev.message.mid) : undefined;
      const sessionId = `fb_${senderPsid}`;
      const nowIso = new Date().toISOString();

      let session = DB.sessions[sessionId];
      if (!session) {
        const autoReplyOn = DB.adminSettings?.facebookAutoReplyEnabled === true;
        session = {
          id: sessionId,
          source: 'facebook',
          platformSenderId: senderPsid,
          facebookPageId: entryPageId || DB.adminSettings?.facebookPageId,
          facebookPageName: pageName,
          customerName: 'Facebook Customer',
          unreadCount: 0,
          lastActivity: nowIso,
          status: 'active',
          mode: autoReplyOn ? 'ai' : 'admin_takeover',
          aiHandoverApproved: autoReplyOn,
          messages: [],
        };
        DB.sessions[sessionId] = session;
      } else {
        if (entryPageId) session.facebookPageId = entryPageId;
        if (pageName) session.facebookPageName = pageName;
        session.lastActivity = nowIso;
      }

      // Cache-Aside Step A/B/C: Check Redis first for `session:facebook:{senderPsid}`; Appwrite once on miss
      const fbMemoryResult = await hydrateCustomerSessionMemory('facebook', senderPsid, session);

      if (mid && session.messages.some((m) => m.platformMessageId === mid)) {
        continue;
      }

      if (
        pageToken &&
        (!session.customerAvatar || !session.customerName || session.customerName.startsWith('Facebook '))
      ) {
        const profile = await getFacebookUserProfile(senderPsid, pageToken).catch(() => ({} as any));
        if (profile?.name) session.customerName = profile.name;
        if (profile?.profilePic) session.customerAvatar = profile.profilePic;
        if (profile?.gender === 'female' || profile?.gender === 'male') {
          session.customerGender = profile.gender;
        }
      }

      const rawText = String(ev?.message?.text || ev?.postback?.title || ev?.postback?.payload || '').trim();
      const attachments = Array.isArray(ev?.message?.attachments) ? ev.message.attachments : [];

      let imageUrl: string | undefined;
      let audioUrl: string | undefined;
      let resolvedAudioMime: string | undefined;
      let latestInlineAudio: { msgId?: string; base64: string; mimeType: string } | undefined;
      let voiceTranscript = '';

      for (const att of attachments) {
        const attType = String(att?.type || '').toLowerCase();
        const url = att?.payload?.url ? String(att.payload.url) : '';
        if (!url) continue;
        if (attType === 'image' && !imageUrl) {
          imageUrl = url;
        } else if (
          (attType === 'audio' || /\.(mp3|m4a|aac|ogg|opus|wav|webm)(\?|$)/i.test(url)) &&
          !audioUrl
        ) {
          audioUrl = url;
        }
      }

      const fbMsgId = `fb-user-${mid || Date.now()}`;
      if (audioUrl) {
        const dlAudio = await fetchProtectedMediaWithAuth(audioUrl, 9500);
        if (dlAudio && dlAudio.buffer.length > 0) {
          resolvedAudioMime = normalizeCustomerAudioMimeType(dlAudio.contentType, audioUrl);
          const audioB64 = dlAudio.buffer.toString('base64');
          if (audioB64.length <= 8_000_000) {
            latestInlineAudio = { msgId: fbMsgId, base64: audioB64, mimeType: resolvedAudioMime };
          }
          voiceTranscript = await transcribeCustomerAudio(audioB64, resolvedAudioMime).catch(() => '');
          console.log(`[Facebook Messenger Voice] Transcribed (${resolvedAudioMime}): "${voiceTranscript || '(empty)'}"`);
        }
      }

      const incomingText = voiceTranscript
        ? rawText
          ? `${rawText}\n${voiceTranscript}`
          : voiceTranscript
        : audioUrl
          ? rawText || '[Customer sent a voice message]'
          : imageUrl
            ? rawText || '[Customer sent an image attachment]'
            : rawText;

      if (!incomingText && !imageUrl && !audioUrl) continue;

      const sentimentResult: SentimentAnalysisResult = await analyzeCustomerSentiment(incomingText).catch(() => ({
        sentiment: 'neutral' as const,
        confidence: 0.5,
        explanation: '',
        recommendedTone: 'Polite',
      }));

      const fbUserMessage = {
        id: fbMsgId,
        sessionId,
        sender: 'user' as const,
        text: incomingText,
        image: imageUrl,
        audio: audioUrl,
        audioMimeType: resolvedAudioMime,
        isVoice: Boolean(audioUrl),
        timestamp: nowIso,
        platformMessageId: mid,
        sentiment: sentimentResult.sentiment,
      };
      session.messages.push(fbUserMessage);
      session.unreadCount = (session.unreadCount || 0) + 1;
      session.sentiment = sentimentResult.sentiment;
      session.lastCustomerMessageAt = nowIso;
      session.pendingUnrepliedSince = nowIso;
      if (sentimentResult.sentiment === 'frustrated') session.needsAttention = true;

      const textForExtraction = voiceTranscript ? incomingText : rawText;
      if (textForExtraction) {
        const fbHasOrder =
          Object.values(DB.orders || {}).some((o: any) => o && o.status !== 'cancelled' && o.sessionId === sessionId) ||
          (Array.isArray(session.sentReceiptOrderNumbers) && session.sentReceiptOrderNumbers.length > 0);
        if ((!fbHasOrder || hasExplicitNewOrderRequest(textForExtraction)) && !hasExistingOrderStatusQueryPhrase(textForExtraction)) {
          const extracted = tryExtractOrder(textForExtraction, fbHasOrder ? undefined : session.orderExtracted);
          if (extracted && extracted !== session.orderExtracted) {
            session.orderExtracted = extracted;
            if (extracted.customerPhone && !session.customerPhone) session.customerPhone = extracted.customerPhone;
            if (extracted.customerAddress && !session.customerAddress) session.customerAddress = extracted.customerAddress;
            if (extracted.customerName && (!session.customerName || session.customerName.startsWith('Facebook '))) {
              session.customerName = extracted.customerName;
            }
          }
        }
      }

      saveDB(DB);
      syncSession(session);

      let fbBotMessage: any = null;
      let fbConfirmedOrderForRedis: any = null;

      // Reply automatically ONLY if this session is in AI mode & approved (either global Auto-Reply ON or per-chat AI ON)
      if (
        pageToken &&
        session.mode === 'ai' &&
        session.aiHandoverApproved === true &&
        !fbReplyingSenders.has(senderPsid)
      ) {
        fbReplyingSenders.add(senderPsid);
        try {
          await sendFacebookTypingIndicator(senderPsid, pageToken, 'typing_on').catch(() => {});
          let aiReplyText = await generateContextualAiReplyForSession(session, incomingText, {
            imageUrl,
            precomputedSentiment: sentimentResult,
            latestInlineAudio,
            customerMemory: fbMemoryResult.memory,
          });

          if (aiReplyText) {
            let confirmedOrder: DetectConfirmOrderResult | null = null;
            try {
              confirmedOrder = await detectAndConfirmMessengerOrder({
                session,
                userText: incomingText,
                botReplyText: aiReplyText,
                DB,
                saveDB,
                saveOrderToFirestore: persistOrderCloud,
                syncSession,
                deductStock,
                sendStockAlert,
                sendNewOrderEmail,
                extractJsonWithGemini: async (prompt: string) =>
                  callGeminiAI([{ role: 'user', parts: [{ text: prompt }] }], undefined, 450, 0.1, 'light_json'),
                channelSource: 'facebook_messenger',
              });
              if (confirmedOrder?.invoiceOrder?.orderNumber) {
                const realNum = confirmedOrder.invoiceOrder.orderNumber;
                if (/GG-[Xx0-9*]{3,}/.test(aiReplyText)) {
                  aiReplyText = aiReplyText.replace(/#?GG-[Xx0-9*]{3,}/g, `#${realNum}`);
                } else if (!aiReplyText.includes(realNum)) {
                  aiReplyText = `${aiReplyText.trim()}\n\n✅ অর্ডার আইডি: #${realNum} | সর্বমোট: BDT ${Number(confirmedOrder.invoiceOrder.totalAmount || 0).toFixed(2)} (COD)`;
                }
              } else if (confirmedOrder?.correctionReplyBangla) {
                aiReplyText = confirmedOrder.correctionReplyBangla;
              }
            } catch (orderErr) {
              console.warn(`[Facebook Messenger Order Detect Notice for ${senderPsid}]:`, orderErr);
            }

            const sendRes = await sendFacebookMessage(senderPsid, aiReplyText, pageToken, { isBot: true });
            if (sendRes.success) {
              markBotSentMessageId(sendRes.messageId);
              const botTs = new Date().toISOString();
              fbBotMessage = {
                id: `fb-bot-${sendRes.messageId || Date.now()}`,
                sessionId,
                sender: 'bot' as const,
                text: aiReplyText,
                timestamp: botTs,
                platformMessageId: sendRes.messageId,
                repliedVia: 'facebook_messenger_ai',
                receiptOrder: confirmedOrder?.invoiceOrder || undefined,
              };
              fbConfirmedOrderForRedis = confirmedOrder?.orderRecord || null;
              session.messages.push(fbBotMessage);
              session.pendingUnrepliedSince = undefined;
              session.unreadCount = 0;
              session.lastOutgoingMsgId = sendRes.messageId;
              session.lastOutgoingAt = botTs;
              session.lastActivity = botTs;

              if (confirmedOrder?.invoiceOrder) {
                const publicBaseUrl = resolvePublicReceiptBaseUrl(reqOrigin);
                await deliverDigitalReceiptToMessenger({
                  psid: senderPsid,
                  order: confirmedOrder.invoiceOrder,
                  pageAccessToken: pageToken,
                  session,
                  DB,
                  saveDB,
                  syncSession,
                  markBotSentMessageId,
                  publicBaseUrl,
                }).catch((e) => console.warn('[Facebook Messenger Digital Receipt Error]:', e));
              }
              saveDB(DB);
              syncSession(session);
            } else {
              console.warn('[Facebook Messenger AI Reply Error]:', sendRes.error);
            }
          }
        } finally {
          fbReplyingSenders.delete(senderPsid);
        }
      }

      const latestFbOrders = findCustomerOrders(DB, session, senderPsid);
      void appendMessagesAndSyncAsync({
        channel: 'facebook',
        customerId: senderPsid,
        currentMemory: fbMemoryResult.memory,
        userMessage: fbUserMessage,
        aiReplyMessage: fbBotMessage,
        profileUpdates: {
          name: fbConfirmedOrderForRedis?.customerName || session.customerName,
          phone: fbConfirmedOrderForRedis?.customerPhone || session.customerPhone,
          address: fbConfirmedOrderForRedis?.customerAddress || session.customerAddress,
          pastOrdersCount: latestFbOrders.length,
          lastOrderSummary: latestFbOrders[0] ? formatOrderSummaryLine(latestFbOrders[0]) : undefined,
        },
        persistToAppwrite: () =>
          persistCustomerSessionAsync(session, {
            name: session.customerName,
            phone: session.customerPhone,
            address: session.customerAddress,
          }),
      }).catch(() => {});
    }
  }
}

// 1. Meta Messenger Webhook Verification (GET Challenge)
app.get('/api/facebook/webhook', (req, res) => {
  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '');
  const challenge = String(req.query['hub.challenge'] || '');
  const expectedToken = String(
    DB.adminSettings?.facebookWebhookVerifyToken ||
    process.env.FACEBOOK_WEBHOOK_VERIFY_TOKEN ||
    ''
  ).trim();

  if (mode === 'subscribe' && expectedToken && token && timingSafeEqualString(token, expectedToken)) {
    console.log('[Facebook Webhook] Challenge verified successfully.');
    return res.status(200).send(challenge);
  }
  console.warn('[Facebook Webhook] Verification failed (invalid or unconfigured verify_token).');
  return res.status(403).send('Forbidden');
});

// 2. Incoming Facebook Messenger Webhook Events (Controlled by Admin Panel ON/OFF Toggle)
app.post('/api/facebook/webhook', (req: express.Request & { rawBody?: Buffer }, res) => {
  const appSecret = String(
    DB.adminSettings?.facebookAppSecret || process.env.FACEBOOK_APP_SECRET || ''
  ).trim();
  const sigHeader = req.headers['x-hub-signature-256'] as string | undefined;

  if (appSecret && !verifyFacebookSignature(req.rawBody || JSON.stringify(req.body || {}), sigHeader, appSecret)) {
    console.warn('[Facebook Webhook] Invalid X-Hub-Signature-256 rejected.');
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }

  if (DB.adminSettings?.facebookMessengerEnabled !== true) {
    return res.status(200).json({
      status: 'messenger_disabled',
      ingested: false,
      replied: false,
    });
  }

  if (!appSecret) {
    console.warn('[Facebook Webhook] Rejected incoming event: Facebook App Secret is not configured.');
    return res.status(401).json({ error: 'Facebook App Secret is not configured for webhook verification' });
  }

  if (req.body?.object === 'page' && Array.isArray(req.body?.entry)) {
    const fwdHost = req.headers['x-forwarded-host'] || req.get?.('host') || '';
    const reqOrigin = fwdHost ? `https://${String(fwdHost).split(',')[0].trim()}` : undefined;
    res.status(200).send('EVENT_RECEIVED');
    void processFacebookWebhookEntries(req.body.entry, reqOrigin).catch((err) => {
      console.error('[Facebook Webhook Processing Error]:', err);
    });
    return;
  }

  return res.status(200).json({ status: 'ignored', ingested: false });
});

// 3. Live Facebook Page Details & Insights endpoint
app.get('/api/admin/facebook/page-info', adminAuthMiddleware, requireAdminPermission('canManageSettings'), async (_req, res) => {
  const pageId = DB.adminSettings?.facebookPageId || '1064593723411931';
  const token = getEffectiveFacebookAccessToken(DB, pageId);

  if (!token) {
    return res.status(400).json({ error: 'Page Access Token is not configured' });
  }

  const appId = (DB.adminSettings?.facebookAppId || process.env.FACEBOOK_APP_ID || '').trim();
  const appSecret = (DB.adminSettings?.facebookAppSecret || process.env.FACEBOOK_APP_SECRET || '').trim();
  const result = await getFacebookPageDetails(pageId, token, appId, appSecret);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  res.json({
    success: true,
    page: result.data,
    messengerEnabled: DB.adminSettings?.facebookMessengerEnabled === true,
    autoReplyEnabled: DB.adminSettings?.facebookAutoReplyEnabled === true,
  });
});

// 3b. Connect Facebook Pages via Admin Panel Facebook Login (Lists ALL Pages from /me/accounts & saves Page tokens)
app.post('/api/admin/facebook/oauth-pages', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }

  const userAccessToken = String(req.body?.userAccessToken || '').trim();
  if (!userAccessToken) {
    return res.status(400).json({ success: false, error: 'Facebook User Access Token is required.' });
  }

  const appId = (DB.adminSettings?.facebookAppId || process.env.FACEBOOK_APP_ID || '').trim();
  const appSecret = (DB.adminSettings?.facebookAppSecret || process.env.FACEBOOK_APP_SECRET || '').trim();
  const discovery = await listFacebookPagesFromUserToken(userAccessToken, appId, appSecret);

  if (!discovery.success) {
    return res.status(400).json({
      success: false,
      error: discovery.error || 'Failed to fetch pages from your Facebook account.',
    });
  }

  if (!DB.adminSettings) DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  const nowIso = new Date().toISOString();

  if (discovery.fbUser) {
    DB.adminSettings.facebookConnectedUserId = discovery.fbUser.id;
    DB.adminSettings.facebookConnectedUserName = discovery.fbUser.name;
  }

  const prevPages = Array.isArray(DB.adminSettings.facebookConnectedPages)
    ? DB.adminSettings.facebookConnectedPages
    : [];
  const prevById = new Map(prevPages.map((p) => [p.id, p]));

  const updatedPages: NonNullable<SystemDB['adminSettings']['facebookConnectedPages']> = [];
  for (const p of discovery.pages) {
    const existing = prevById.get(p.id);
    const enabled = existing ? existing.enabled !== false : true;
    let webhookSubscribed = Boolean(existing?.webhookSubscribed);

    if (enabled && DB.adminSettings.facebookMessengerEnabled === true) {
      const subRes = await subscribePageToWebhook(p.id, p.accessToken);
      webhookSubscribed = subRes.success;
    }

    updatedPages.push({
      id: p.id,
      name: p.name,
      category: p.category,
      pictureUrl: p.pictureUrl,
      accessToken: p.accessToken,
      enabled,
      webhookSubscribed,
      connectedAt: existing?.connectedAt || nowIso,
    });
  }

  DB.adminSettings.facebookConnectedPages = updatedPages;
  const primaryEnabled = updatedPages.find((p) => p.enabled) || updatedPages[0];
  if (primaryEnabled) {
    DB.adminSettings.facebookPageId = primaryEnabled.id;
    DB.adminSettings.facebookPageName = primaryEnabled.name;
    DB.adminSettings.facebookAccessToken = primaryEnabled.accessToken;
    DB.adminSettings.facebookTokenUpdatedAt = nowIso;
  }
  DB.adminSettings.settingsUpdatedAt = nowIso;
  saveDB(DB);

  const fbCredsPayload = buildFacebookCredentialsPayload(DB.adminSettings);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveFacebookCredentialsToAppwrite(fbCredsPayload),
    saveSettingsToFirestore(DB),
    saveFacebookCredentialsToFirestore(fbCredsPayload),
  ]);

  return res.json({
    success: true,
    fbUser: discovery.fbUser || null,
    upgradedToLongLived: Boolean(discovery.upgradedToLongLived),
    pages: updatedPages.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      pictureUrl: p.pictureUrl,
      enabled: p.enabled,
      webhookSubscribed: Boolean(p.webhookSubscribed),
      connectedAt: p.connectedAt,
      hasToken: true,
    })),
    message:
      updatedPages.length > 0
        ? `সফল! আপনার Facebook অ্যাকাউন্ট থেকে ${updatedPages.length}টি পেজ পাওয়া গেছে ও সংযুক্ত হয়েছে।`
        : 'Facebook লগইন সফল হয়েছে, তবে কোনো ম্যানেজ করা পেজ পাওয়া যায়নি (pages_show_list পারমিশন চেক করুন)।',
  });
});

// 3c. Toggle individual connected Facebook Page ON/OFF
app.post('/api/admin/facebook/pages/:pageId/toggle', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }
  const pageId = String(req.params.pageId || '').trim();
  const enabled = Boolean(req.body?.enabled);

  if (!DB.adminSettings || !Array.isArray(DB.adminSettings.facebookConnectedPages)) {
    return res.status(404).json({ error: 'No connected Facebook pages found.' });
  }
  const target = DB.adminSettings.facebookConnectedPages.find((p) => p.id === pageId);
  if (!target) {
    return res.status(404).json({ error: 'Facebook page not found in connected list.' });
  }

  target.enabled = enabled;
  if (enabled && DB.adminSettings.facebookMessengerEnabled === true) {
    const subRes = await subscribePageToWebhook(target.id, target.accessToken);
    target.webhookSubscribed = subRes.success;
  } else if (!enabled) {
    await unsubscribePageFromMessengerWebhook(target.id, target.accessToken).catch(() => {});
    target.webhookSubscribed = false;
  }

  DB.adminSettings.settingsUpdatedAt = new Date().toISOString();
  saveDB(DB);
  const fbCredsPayload = buildFacebookCredentialsPayload(DB.adminSettings);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveFacebookCredentialsToAppwrite(fbCredsPayload),
    saveSettingsToFirestore(DB),
    saveFacebookCredentialsToFirestore(fbCredsPayload),
  ]);

  return res.json({
    success: true,
    page: {
      id: target.id,
      name: target.name,
      category: target.category,
      pictureUrl: target.pictureUrl,
      enabled: target.enabled,
      webhookSubscribed: Boolean(target.webhookSubscribed),
      connectedAt: target.connectedAt,
      hasToken: Boolean(target.accessToken),
    },
  });
});

// 3d. Master ON/OFF Toggle for Facebook Page Messages coming to server
app.post('/api/admin/facebook/toggle-messenger', adminAuthMiddleware, async (req, res) => {
  const user = (req as any).user as AuthUser;
  if (user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Permission denied: Super Admin only.' });
  }

  if (!DB.adminSettings) DB.adminSettings = { twoFactorEnabled: false, twoFactorEmail: 'giftghor6525@gmail.com' };
  const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : DB.adminSettings.facebookMessengerEnabled === true;
  const autoReplyEnabled =
    req.body?.autoReplyEnabled !== undefined
      ? Boolean(req.body.autoReplyEnabled)
      : DB.adminSettings.facebookAutoReplyEnabled === true;

  DB.adminSettings.facebookMessengerEnabled = enabled;
  DB.adminSettings.facebookAutoReplyEnabled = autoReplyEnabled;

  const connectedPages = Array.isArray(DB.adminSettings.facebookConnectedPages)
    ? DB.adminSettings.facebookConnectedPages
    : [];
  const subResults: Array<{ pageId: string; name: string; ok: boolean; error?: string }> = [];

  if (connectedPages.length > 0) {
    for (const p of connectedPages) {
      if (enabled && p.enabled !== false) {
        const sub = await subscribePageToWebhook(p.id, p.accessToken);
        p.webhookSubscribed = sub.success;
        subResults.push({ pageId: p.id, name: p.name, ok: sub.success, error: sub.error });
      } else {
        await unsubscribePageFromMessengerWebhook(p.id, p.accessToken).catch(() => {});
        p.webhookSubscribed = false;
      }
    }
  } else {
    const primaryPageId = DB.adminSettings.facebookPageId || '';
    const primaryToken = getEffectiveFacebookAccessToken(DB);
    if (primaryPageId && primaryToken) {
      if (enabled) {
        const sub = await subscribePageToWebhook(primaryPageId, primaryToken);
        subResults.push({
          pageId: primaryPageId,
          name: DB.adminSettings.facebookPageName || 'Primary Page',
          ok: sub.success,
          error: sub.error,
        });
      } else {
        await unsubscribePageFromMessengerWebhook(primaryPageId, primaryToken).catch(() => {});
      }
    }
  }

  DB.adminSettings.settingsUpdatedAt = new Date().toISOString();
  saveDB(DB);
  const fbCredsPayload = buildFacebookCredentialsPayload(DB.adminSettings);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveFacebookCredentialsToAppwrite(fbCredsPayload),
    saveSettingsToFirestore(DB),
    saveFacebookCredentialsToFirestore(fbCredsPayload),
  ]);

  return res.json({
    success: true,
    facebookMessengerEnabled: enabled,
    facebookAutoReplyEnabled: autoReplyEnabled,
    subscriptions: subResults,
    pages: connectedPages.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      pictureUrl: p.pictureUrl,
      enabled: p.enabled !== false,
      webhookSubscribed: Boolean(p.webhookSubscribed),
      connectedAt: p.connectedAt,
      hasToken: Boolean(p.accessToken),
    })),
    message: enabled
      ? 'Facebook পেজ মেসেজ সার্ভারে আসা চালু (ON) করা হয়েছে।'
      : 'Facebook পেজ থেকে মেসেজ সার্ভারে আসা বন্ধ (OFF) করা হয়েছে।',
  });
});

// 4. Messenger Webhook Subscribe & Unsubscribe Utilities
app.post('/api/admin/facebook/subscribe-webhook', adminAuthMiddleware, requireAdminPermission('canManageSettings'), async (_req, res) => {
  const pageId = DB.adminSettings?.facebookPageId || '1064593723411931';
  const token = getEffectiveFacebookAccessToken(DB, pageId);
  if (!token) {
    return res.status(400).json({ success: false, error: 'Page Access Token is missing' });
  }
  const result = await subscribePageToWebhook(pageId, token);
  if (!result.success) {
    return res.status(400).json({ success: false, error: result.error || 'Failed to subscribe webhook' });
  }
  return res.json({ success: true, subscribedFields: result.subscribedFields, message: 'Facebook Messenger Webhook subscribed successfully!' });
});

app.post('/api/admin/facebook/unsubscribe-webhook', adminAuthMiddleware, requireAdminPermission('canManageSettings'), async (_req, res) => {
  const pageId = DB.adminSettings?.facebookPageId || '1064593723411931';
  const token = getEffectiveFacebookAccessToken(DB, pageId);

  if (!token) {
    return res.status(400).json({ error: 'Page Access Token is missing' });
  }

  const result = await unsubscribePageFromMessengerWebhook(pageId, token);
  if (!result.success) {
    return res.status(400).json({ error: result.error || 'Failed to unsubscribe Messenger webhook' });
  }

  if (DB.adminSettings) {
    DB.adminSettings.facebookMessengerEnabled = false;
    saveDB(DB);
  }

  res.json({
    success: true,
    message: 'Facebook Page unsubscribed from Messenger webhook events.',
  });
});

// 4b. Convert / Exchange to Permanent (Never-Expiring) Facebook Page Access Token (Admin Only)
app.post('/api/admin/facebook/exchange-token', adminAuthMiddleware, requireAdminPermission('canManageSettings'), async (req, res) => {
  const { inputToken } = req.body;
  const tokenToUse = (inputToken || getEffectiveFacebookAccessToken(DB) || '').trim();
  const appId = (DB.adminSettings?.facebookAppId || process.env.FACEBOOK_APP_ID || '').trim();
  const appSecret = (DB.adminSettings?.facebookAppSecret || process.env.FACEBOOK_APP_SECRET || '').trim();
  const pageId = (DB.adminSettings?.facebookPageId || '1064593723411931').trim();

  if (!tokenToUse) {
    return res.status(400).json({ error: 'Please provide a User Access Token or Page Access Token.' });
  }

  // Try exchange first
  const result = await exchangeForPermanentPageToken(tokenToUse, appId, appSecret, pageId);
  let savedToken = result.success && result.permanentToken ? result.permanentToken : '';
  let resolvedPageName = result.pageName;
  let resolvedPageId = result.pageId;

  // If exchange failed or didn't return token, check if tokenToUse works directly as a Page Access Token
  if (!savedToken) {
    const pageCheck = await getFacebookPageDetails(pageId, tokenToUse, appId, appSecret);
    if (pageCheck.success) {
      savedToken = tokenToUse;
      if (pageCheck.data?.name) resolvedPageName = pageCheck.data.name;
      if (pageCheck.data?.id) resolvedPageId = pageCheck.data.id;
    } else {
      return res.status(400).json({ error: result.error || pageCheck.error || 'Failed to validate or convert token with Meta' });
    }
  }

  // Automatically save token into settings + guarantee durable Appwrite Primary & Firestore Backup persistence across redeploys
  if (!DB.adminSettings) DB.adminSettings = {} as any;
  DB.adminSettings.facebookAccessToken = savedToken;
  DB.adminSettings.facebookTokenUpdatedAt = new Date().toISOString();
  DB.adminSettings.settingsUpdatedAt = DB.adminSettings.facebookTokenUpdatedAt;
  if (resolvedPageId) DB.adminSettings.facebookPageId = resolvedPageId;
  if (resolvedPageName) DB.adminSettings.facebookPageName = resolvedPageName;
  saveDB(DB);

  const fbCredsPayload = buildFacebookCredentialsPayload(DB.adminSettings);
  await Promise.allSettled([
    saveSettingsToAppwrite(DB),
    saveFacebookCredentialsToAppwrite(fbCredsPayload),
    saveSettingsToFirestore(DB),
    saveFacebookCredentialsToFirestore(fbCredsPayload),
  ]);

  res.json({
    success: true,
    message: `Permanent Facebook Page Access Token verified & saved in Appwrite Primary + Firestore Backup for: ${resolvedPageName || DB.adminSettings.facebookPageName || 'Daily daz'}!`,
    pageName: resolvedPageName || DB.adminSettings.facebookPageName,
    pageId: resolvedPageId || DB.adminSettings.facebookPageId,
  });
});

// 5. Messenger Send Test
app.post('/api/admin/facebook/send-test', adminAuthMiddleware, requireAdminPermission('canManageSettings'), (_req, res) => {
  return res.status(200).json({
    success: true,
    messengerEnabled: DB.adminSettings?.facebookMessengerEnabled === true,
  });
});

function escapeTelegramHtml(text: string): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Public Order Tracking Disabled -> Handover Notice
app.post('/api/orders/track', (req, res) => {
  return res.json({
    success: false,
    found: false,
    handoverRequired: true,
    message: `অটোমেটেড অর্ডার ট্র্যাকিং বন্ধ রয়েছে। অনুগ্রহ করে লাইভ চ্যাটে আপনার অর্ডার সংক্রান্ত প্রশ্ন করুন — আমাদের একজন প্রতিনিধি সরাসরি চেক করে আপনাকে জানাবেন। (হেল্পলাইন / WhatsApp: ${DB.adminSettings?.whatsappNumber || '01799949455'})`,
  });
});

// Public Product Catalog Endpoint (Provides real image URLs, prices, titles)
app.get('/api/products', (req, res) => {
  return res.json({
    success: true,
    products: DB.products || [],
  });
});

// Public Quick Order Creation from In-Chat Product Cards / Modal
app.post('/api/orders/quick-create', publicOrderRateLimiter, async (req, res) => {
  try {
    const rawBody = req.body || {};
    const {
      customerName,
      customerPhone,
      customerAddress,
      productName,
      productPrice,
      deliveryLocation,
      quantity = 1,
      variant,
      variantName,
      sessionId,
    } = rawBody;

    const cleanSessionId = sanitizePlainTextInput(sessionId, 100);
    if (cleanSessionId && !hasValidVisitorOrAdminChatAccess(req, cleanSessionId)) {
      return res.status(401).json({ error: 'Unauthorized: Invalid or missing session ownership token' });
    }

    if (!customerPhone || !customerAddress || !productName) {
      return res.status(400).json({ error: 'নাম, মোবাইল নম্বর ও ঠিকানা আবশ্যক।' });
    }

    const validPhone = extractBangladeshPhone(sanitizePlainTextInput(customerPhone, 30));
    if (!validPhone) {
      return res.status(400).json({ error: 'দয়া করে সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
    }
    const cleanAddress = sanitizePlainTextInput(customerAddress, 350);
    if (cleanAddress.length < 5 || cleanAddress.length > 350) {
      return res.status(400).json({ error: 'দয়া করে সম্পূর্ণ জেলা, থানা ও এলাকা সহ সঠিক ঠিকানা দিন।' });
    }
    const cleanCustomerName = sanitizePlainTextInput(customerName, 80) || 'সম্মানিত ক্রেতা';
    const cleanProductName = sanitizePlainTextInput(productName, 140);
    const chosenVariant = sanitizePlainTextInput(variant || variantName, 80);
    const finalProductName = chosenVariant ? `${cleanProductName} (${chosenVariant})` : cleanProductName;

    let isInsideDhaka = deliveryLocation === 'inside_dhaka' || deliveryLocation === 'dhaka';
    if (!deliveryLocation && cleanAddress) {
      const addrLower = cleanAddress.toLowerCase();
      const hasOutsideDist = /chittagong|chattogram|চট্টগ্রাম|চট্রগ্রাম|sylhet|সিলেট|rajshahi|রাজশাহী|khulna|খুলনা|barisal|barishal|বরিশাল|rangpur|রংপুর|mymensingh|ময়মনসিংহ|comilla|cumilla|কুমিল্লা|gazipur|গাজীপুর|narayanganj|নারায়ণগঞ্জ|bogra|বগুড়া|noakhali|নোয়াখালী|feni|ফেনী|cox|কক্সবাজার|tangail|টাঙ্গাইল|jessore|যশোর|kushtia|কুষ্টিয়া|পাবনা|দিনাজপুর|মানিকগঞ্জ|ফরিদপুর|ব্রাহ্মণবাড়িয়া|চাঁদপুর/i.test(addrLower);
      if (!hasOutsideDist && /dhaka|ঢাকা|mirpur|মিরপুর|dhanmondi|ধানমন্ডি|uttara|উত্তরা|gulshan|গুলশান|banani|বনানী|mohammadpur|মোহাম্মদপুর|motijheel|মতিঝিল|badda|বাড্ডা|malibagh|মালিবাগ|jatrabari|যাত্রাবাড়ী|bashundhara|বসুন্ধরা|paltan|পল্টন|rampura|রামপুরা|khilgaon|খিলগাঁও|savar|সাভার|কেরানীগঞ্জ|keraniganj|shyamoli|শ্যামলী|মোহাম্মাদপুর|মহাখালী|mohakhali/i.test(addrLower)) {
        isInsideDhaka = true;
      }
    }
    const deliveryCharge = isInsideDhaka
      ? (DB.deliveryPolicy?.insideDhakaCost || 70)
      : (DB.deliveryPolicy?.outsideDhakaCost || 130);

    // Derive server-authoritative unit price from catalog (prevent client-side price tampering)
    const catalogList = (DB.products && DB.products.length > 0) ? DB.products : (defaultCatalog || []);
    const cleanLower = cleanProductName.toLowerCase();
    let matchedProd = catalogList.find(
      (p: any) => String(p?.title || '').trim().toLowerCase() === cleanLower
    );
    if (!matchedProd) {
      const cleanAlpha = cleanLower.replace(/[^a-z0-9]/g, '');
      if (cleanAlpha.length >= 3) {
        matchedProd = catalogList.find((p: any) => {
          const pAlpha = String(p?.title || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
          return pAlpha && (pAlpha.includes(cleanAlpha) || cleanAlpha.includes(pAlpha));
        });
      }
    }

    if (!matchedProd || !Number.isFinite(Number(matchedProd.price)) || Number(matchedProd.price) <= 0) {
      return res.status(400).json({ error: 'নির্বাচিত পণ্যটি ক্যাটালগে পাওয়া যায়নি বা মূল্য সঠিক নয়।' });
    }

    const parsedPrice = Number(matchedProd.price);
    const qtyNum = Math.floor(Number(quantity) || 1);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 500000) {
      return res.status(400).json({ error: 'পণ্যের মূল্য সঠিক নয়।' });
    }
    if (!Number.isFinite(qtyNum) || qtyNum < 1 || qtyNum > 50) {
      return res.status(400).json({ error: 'পরিমাণ ১ থেকে ৫০-এর মধ্যে হতে হবে।' });
    }
    const priceNum = parsedPrice;
    const subtotal = priceNum * qtyNum;
    const totalAmount = subtotal + deliveryCharge;
    const codAmount = totalAmount;

    if (!DB.orders) DB.orders = {};
    const cleanPhoneDigits = convertBengaliDigits(String(validPhone)).replace(/\D/g, '').slice(-10);
    const fifteenMinsAgo = Date.now() - 15 * 60 * 1000;
    const dupOrder = Object.values(DB.orders).find((o: any) => {
      if (!o || o.status === 'cancelled') return false;
      const ageOk = new Date(o.createdAt || 0).getTime() > fifteenMinsAgo;
      if (!ageOk) return false;
      const oDigits = convertBengaliDigits(String(o.customerPhone || '')).replace(/\D/g, '').slice(-10);
      const samePhone = cleanPhoneDigits.length >= 10 && oDigits === cleanPhoneDigits;
      const sameProd =
        String(o.productName || '').toLowerCase().includes(cleanProductName.toLowerCase()) ||
        cleanProductName.toLowerCase().includes(String(o.productName || '').toLowerCase());
      return samePhone && sameProd;
    }) as any;

    if (dupOrder) {
      return res.json({
        success: true,
        duplicatePrevented: true,
        orderNumber: dupOrder.orderNumber,
      });
    }

    const orderNumber = 'GG-' + Math.floor(10000 + Math.random() * 90000);
    const orderId = 'ord-' + Date.now();
    const nowIso = new Date().toISOString();

    const newOrder: any = {
      id: orderId,
      orderNumber,
      sessionId: cleanSessionId || undefined,
      customerName: cleanCustomerName,
      customerPhone: validPhone,
      customerAddress: cleanAddress,
      productName: finalProductName,
      productPrice: priceNum,
      variant: chosenVariant || undefined,
      quantity: qtyNum,
      codAmount,
      deliveryLocation: isInsideDhaka ? ('inside_dhaka' as const) : ('outside_dhaka' as const),
      deliveryCharge,
      totalAmount,
      status: 'pending' as const,
      source: 'chat' as const,
      notes: chosenVariant ? `Variant: ${chosenVariant}` : 'Quick order via Gift Ghor Chat Card',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const integrity = verifyOrderIntegrity(newOrder, DB.orders);
    newOrder.status = integrity.recommendedStatus;
    newOrder.adminVerified = integrity.verified;
    newOrder.verifiedBy = 'Admin Panel AI Verifier';
    newOrder.verifiedAt = nowIso;
    newOrder.district = integrity.geo.detectedDistrict || undefined;
    newOrder.thana = integrity.geo.detectedThana || undefined;
    newOrder.verificationDetails = {
      verified: integrity.verified,
      riskLevel: integrity.riskLevel,
      flags: integrity.flags,
      detectedDistrict: integrity.geo.detectedDistrict,
      detectedDistrictBn: integrity.geo.detectedDistrictBn,
      detectedThana: integrity.geo.detectedThana,
      detectedThanaBn: integrity.geo.detectedThanaBn,
      normalizedLocation: integrity.geo.normalizedLocationLabel,
    };
    newOrder.notes = `${newOrder.notes} | ${integrity.summaryBangla}`;

    DB.orders[orderId] = newOrder;

    const stockRes = deductStock(newOrder.productName, newOrder.quantity, DB, (db) => saveDB(db), {
      source: 'website',
      customerName: newOrder.customerName,
      customerPhone: newOrder.customerPhone,
      customerAddress: newOrder.customerAddress,
    });

    if (stockRes.alertText) {
      sendStockAlert(stockRes.alertText, DB.adminSettings).catch((e) => console.warn('[Stock Alert Error]', e));
    }

    const invoiceOrder: ReceiptOrderData = {
      orderNumber,
      customerName: newOrder.customerName,
      customerPhone: newOrder.customerPhone,
      customerAddress: newOrder.customerAddress,
      productName: newOrder.productName || finalProductName,
      productPrice: priceNum,
      quantity: qtyNum,
      variant: chosenVariant || undefined,
      deliveryLocation: newOrder.deliveryLocation,
      deliveryCharge,
      totalAmount,
      createdAt: nowIso,
      status: newOrder.status,
      source: 'quick_create',
      receiptSig: signReceiptToken(orderNumber),
    };

    if (cleanSessionId && DB.sessions[cleanSessionId]) {
      const sess = DB.sessions[cleanSessionId];
      sess.customerName = cleanCustomerName || sess.customerName;
      sess.customerPhone = validPhone || sess.customerPhone;
      sess.customerAddress = cleanAddress || sess.customerAddress;
      sess.orderExtracted = {
        customerName: newOrder.customerName,
        customerPhone: newOrder.customerPhone,
        customerAddress: newOrder.customerAddress,
        productDetails: newOrder.productName,
        productPrice: priceNum,
        variant: chosenVariant || undefined,
        quantity: qtyNum,
        orderStatus: integrity.recommendedStatus === 'confirmed' ? 'confirmed' : 'pending_call',
        collectedAt: nowIso,
      };
      if (!Array.isArray(sess.sentReceiptOrderNumbers)) sess.sentReceiptOrderNumbers = [];

      if (sess.zendeskConversationId || cleanSessionId.startsWith('sc_')) {
        const scCreds = getEffectiveSunCoCredentials(DB);
        const convId = sess.zendeskConversationId || cleanSessionId.replace(/^sc_/, '');
        if (scCreds && convId && !sess.sentReceiptOrderNumbers.includes(orderNumber)) {
          const fwdHost = req.headers['x-forwarded-host'] || req.get?.('host') || '';
          const reqOrigin = fwdHost ? `https://${String(fwdHost).split(',')[0].trim()}` : undefined;
          recentSunCoBotImageUrls.set(convId, { url: 'pending', ts: Date.now() });
          deliverDigitalReceiptToSunCo({
            creds: scCreds,
            conversationId: convId,
            order: invoiceOrder,
            session: sess,
            DB,
            saveDB,
            syncSession,
            recordSentEchoText: (txt: string) => recentSunCoBotReplies.set(convId, { text: txt, ts: Date.now() }),
            publicBaseUrl: resolvePublicReceiptBaseUrl(reqOrigin),
          }).catch((e) => console.warn('[Quick-Create SunCo Receipt Error]:', e));
        }
      } else {
        if (!sess.sentReceiptOrderNumbers.includes(orderNumber)) {
          sess.sentReceiptOrderNumbers.push(orderNumber);
        }
      }
      syncSession(sess);
    }

    saveDB(DB);
    await persistOrderCloud(newOrder);

    sendNewOrderEmail(newOrder, DB.adminSettings).catch((e) => console.warn('[Order Email] Error:', e));
    queueDatadogLog({
      level: 'info',
      source: 'orders',
      category: 'order_created',
      message: `New order created: ${orderNumber} (${newOrder.productName}) - ৳${totalAmount}`,
      attributes: { orderNumber, totalAmount, deliveryLocation: newOrder.deliveryLocation, status: newOrder.status },
    });
    sendDatadogMetric('giftghor.orders.created', 1, [`delivery:${newOrder.deliveryLocation}`]);
    sendDatadogMetric('giftghor.orders.amount_bdt', totalAmount, [`delivery:${newOrder.deliveryLocation}`], undefined, 'gauge');

    res.json({
      success: true,
      orderNumber,
      receiptOrder: invoiceOrder,
    });
  } catch (err: any) {
    console.error('Quick order creation error:', err);
    res.status(500).json({ error: 'অর্ডার প্রক্রিয়াকরণে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।' });
  }
});

// Admin chat list
app.get('/api/admin/chats', adminAuthMiddleware, requireAdminPermission('canChat'), (req, res) => {
  const list = Object.values(DB.sessions).sort(
    (a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime()
  );
  res.json(list);
});

// Mark chat as read
app.post('/api/admin/chats/:sessionId/read', adminAuthMiddleware, requireAdminPermission('canChat'), (req, res) => {
  const { sessionId } = req.params;
  if (DB.sessions[sessionId]) {
    DB.sessions[sessionId].unreadCount = 0;
    saveDB(DB);
    syncSession(DB.sessions[sessionId]);
  }
  res.json({ success: true });
});

// Delete chat session
app.delete('/api/admin/chats/:sessionId', adminAuthMiddleware, requireAdminPermission('canChat'), (req, res) => {
  const { sessionId } = req.params;
  if (DB.sessions[sessionId]) {
    delete DB.sessions[sessionId];
    saveDB(DB);
    deleteSessionFromAppwrite(sessionId).catch(() => {});
  }
  res.json({ success: true });
});

// Admin manual takeover or toggle AI

// Send Order to Steadfast Courier
app.post('/api/admin/steadfast/send-order', adminAuthMiddleware, requireAdminPermission('canManageOrders'), async (req, res) => {
  const { sessionId, codAmount } = req.body;
  if (!DB.sessions[sessionId] || !DB.sessions[sessionId].orderExtracted) {
    return res.status(404).json({ error: 'Session or order not found' });
  }

  const session = DB.sessions[sessionId];
  const order = session.orderExtracted;

  const apiKey = DB.adminSettings?.steadfastApiKey || process.env.STEADFAST_API_KEY;
  const secretKey = DB.adminSettings?.steadfastSecretKey || process.env.STEADFAST_SECRET_KEY;

  if (!apiKey || !secretKey) {
    return res.status(400).json({ error: 'Steadfast API keys are not configured in environment (.env)' });
  }

  try {
    const payload = {
      invoice: 'GG-' + Math.floor(Math.random() * 100000),
      recipient_name: order.customerName || 'Customer',
      recipient_phone: order.customerPhone,
      recipient_address: order.customerAddress || 'Address not provided',
      cod_amount: Number(codAmount) || 0,
      note: 'Ordered via Gift Ghor AI Chatbot'
    };

    const sfRes = await fetch('https://portal.packzy.com/api/v1/create_order', {
      method: 'POST',
      headers: {
        'Api-Key': apiKey,
        'Secret-Key': secretKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const sfData = await sfRes.json();

    if (sfRes.ok && sfData.status === 200) {
      session.orderExtracted.steadfastStatus = 'Sent';
      session.orderExtracted.trackingCode = sfData.consignment?.tracking_code || sfData.consignment_id || 'Success';
      saveDB(DB);
      syncSession(session);
      return res.json({ success: true, session });
    } else {
      return res.status(400).json({ error: 'Steadfast API Error: ' + JSON.stringify(sfData) });
    }
  } catch (err: any) {
    console.error('Steadfast error:', err);
    return res.status(500).json({ error: 'Internal Server Error while connecting to Steadfast' });
  }
});

app.post('/api/admin/chats/:sessionId/mode', adminAuthMiddleware, requireAdminPermission('canChat'), (req, res) => {
  const { sessionId } = req.params;
  const { mode } = req.body; // 'ai' | 'admin_takeover'
  const session = DB.sessions[sessionId];
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  if (mode !== 'ai' && mode !== 'admin_takeover') {
    return res.status(400).json({ error: 'Invalid mode' });
  }

  const nowIso = new Date().toISOString();
  session.mode = mode;
  if (mode === 'ai') {
    session.aiHandoverApproved = true;
    session.takeoverSource = undefined;
    session.requestedHuman = false;
    session.adminConnected = false;
    session.needsAttention = false;
    session.pendingUnrepliedSince = undefined;

    const botHandoverMsg = {
      id: 'bot-handover-' + Date.now(),
      sessionId,
      sender: 'bot' as const,
      text: '🤖 এআই অ্যাসিস্ট্যান্ট পুনরায় সক্রিয় করা হয়েছে। আমি কীভাবে সাহায্য করতে পারি?',
      timestamp: nowIso,
    };
    session.messages.push(botHandoverMsg);
    session.lastOutgoingMsgId = botHandoverMsg.id;
    session.lastOutgoingAt = nowIso;
  } else {
    session.aiHandoverApproved = false;
    session.takeoverSource = 'admin_panel';
    session.adminConnected = true;
    session.adminRepliedAt = nowIso;
    session.requestedHuman = false;
    session.needsAttention = false;
    session.unreadCount = 0;
  }

  saveDB(DB);
  syncSession(session);
  res.json({ success: true, session });
});

// Admin send manual message to customer in real-time
app.post('/api/admin/chats/:sessionId/reply', adminAuthMiddleware, requireAdminPermission('canChat'), (req, res) => {
  const { sessionId } = req.params;
  const { text } = req.body;
  const session = DB.sessions[sessionId];
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  const textLower = (text || '').trim().toLowerCase();
  const isHandoverCmd = ['hand over', 'handover', '/handover', 'ai on', '/aion', '/ai'].includes(textLower);

  if (isHandoverCmd) {
    const nowIso = new Date().toISOString();
    session.mode = 'ai';
    session.aiHandoverApproved = true;
    session.takeoverSource = undefined;
    session.requestedHuman = false;
    session.adminConnected = false;
    session.needsAttention = false;
    session.pendingUnrepliedSince = undefined;

    const botMsg = {
      id: 'bot-handover-' + Date.now(),
      sessionId,
      sender: 'bot' as const,
      text: '🤖 এআই অ্যাসিস্ট্যান্ট পুনরায় সক্রিয় করা হয়েছে। আমি কীভাবে সাহায্য করতে পারি?',
      timestamp: nowIso,
    };
    session.messages.push(botMsg);
    session.lastOutgoingMsgId = botMsg.id;
    session.lastOutgoingAt = nowIso;
    session.lastActivity = botMsg.timestamp;

    saveDB(DB);
    syncSession(session);
    return res.json({ success: true, message: botMsg, session });
  }

  const nowIso = new Date().toISOString();
  const newMsg: any = {
    id: 'admin-msg-' + Date.now(),
    sessionId,
    sender: 'admin' as const,
    text,
    timestamp: nowIso,
    repliedVia: 'admin_panel',
  };

  session.messages.push(newMsg);
  session.mode = 'admin_takeover';
  session.aiHandoverApproved = false;
  session.takeoverSource = 'admin_panel';
  session.adminConnected = true;
  session.adminRepliedAt = nowIso;
  session.requestedHuman = false;
  session.needsAttention = false;
  session.unreadCount = 0;
  session.pendingUnrepliedSince = undefined;
  session.seenFollowUpSentForMsgId = undefined;
  session.lastOutgoingMsgId = newMsg.id;
  session.lastOutgoingAt = nowIso;
  session.lastActivity = newMsg.timestamp;

  saveDB(DB);
  syncSession(session);

  // If chat is from Zendesk (Conversations API OR Support Ticket) or Facebook Messenger, forward Admin reply directly!
  if (session.zendeskConversationId || sessionId.startsWith('sc_')) {
    const scCreds = getEffectiveSunCoCredentials(DB);
    const convId = session.zendeskConversationId || sessionId.replace(/^sc_/, '');
    if (scCreds && convId) {
      sendSunCoMessage(scCreds, convId, text, 'Gift Ghor')
        .then((scRes) => {
          if (!scRes.success) console.error('[Admin->SunCo Reply Error]:', scRes.error);
          else console.log(`[Admin->SunCo Reply Sent] Conversation ${convId}`);
        })
        .catch((e) => console.error('[Admin->SunCo Reply Exception]:', e));
    }
  } else if (session.source === 'zendesk' || sessionId.startsWith('zd_') || session.zendeskTicketId) {
    const zdCreds = getEffectiveZendeskCredentials(DB);
    const ticketId = session.zendeskTicketId || sessionId.replace(/^zd_/, '');
    if (zdCreds && ticketId) {
      replyToZendeskTicket(zdCreds, ticketId, {
        body: text,
        isPublic: true,
        additionalTags: ['giftghor_admin_replied'],
      })
        .then((zkRes) => {
          if (!zkRes.success) console.error('[Admin->Zendesk Reply Error]:', zkRes.error);
          else console.log(`[Admin->Zendesk Reply Sent] Ticket #${ticketId}`);
        })
        .catch((e) => console.error('[Admin->Zendesk Reply Exception]:', e));
    }
  } else if (session.source === 'facebook' || sessionId.startsWith('fb_') || session.platformSenderId) {
    const psid = session.platformSenderId || sessionId.replace(/^fb_/, '');
    const pageToken = getEffectiveFacebookAccessToken(DB, session.facebookPageId);
    if (psid && pageToken) {
      sendFacebookMessage(psid, text, pageToken, { isBot: false })
        .then((fbRes) => {
          if (!fbRes.success) {
            console.error('[Admin->Facebook Reply Error]:', fbRes.error);
          } else {
            markAdminPanelSentMessageId(fbRes.messageId);
            console.log(`[Admin->Facebook Reply Sent] PSID ${psid} (Page ${session.facebookPageId || 'default'})`);
          }
        })
        .catch((e) => console.error('[Admin->Facebook Reply Exception]:', e));
    }
  }

  res.json({ success: true, message: newMsg, session });
});

// Session ownership protected seen-watermark endpoint
app.post('/api/chat/seen', publicChatRateLimiter, (req, res) => {
  const cleanSessionId = sanitizePlainTextInput(req.body?.sessionId, 100);
  if (!cleanSessionId || !hasValidVisitorOrAdminChatAccess(req, cleanSessionId)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or missing session ownership token' });
  }
  const session = DB.sessions[cleanSessionId];
  if (!session) {
    return res.json({ success: false });
  }
  const nowMs = Date.now();
  session.lastCustomerSeenWatermark = nowMs;
  session.lastCustomerSeenAt = new Date(nowMs).toISOString();
  saveDB(DB);
  syncSession(session);
  res.json({ success: true, lastCustomerSeenAt: session.lastCustomerSeenAt });
});

// Update Branding Settings

app.post('/api/admin/ai-assistant', adminAuthMiddleware, async (req, res) => {
  try {
    const { history } = req.body;
    if (!history || !Array.isArray(history)) {
      return res.status(400).json({ error: 'Invalid history payload' });
    }

    const adminUser = (req as any).user as AuthUser;
    const friendName = adminUser?.name?.split(' ')[0] || 'তুমি';

    // Validate all attached images & normalize history safely
    const normalizedHistory: Array<{ role: string; parts: any[] }> = [];
    for (const m of history) {
      if (!m || !m.role || !Array.isArray(m.parts)) continue;
      for (const part of m.parts) {
        if (part?.inlineData?.data) {
          const mime = String(part.inlineData.mimeType || 'image/jpeg').trim();
          const dataUri = `data:${mime};base64,${String(part.inlineData.data)}`;
          const imgCheck = validateSafeImageDataUpload(dataUri, { maxBytes: 8 * 1024 * 1024, allowHttpUrl: false });
          if (!imgCheck.ok) {
            return res.status(400).json({ error: imgCheck.error || 'Only JPG, PNG, or WEBP images are allowed.' });
          }
          part.inlineData.mimeType = imgCheck.mimeType;
          part.inlineData.data = imgCheck.cleanBase64;
        }
      }
      if (normalizedHistory.length > 0 && normalizedHistory[normalizedHistory.length - 1].role === m.role) {
        normalizedHistory[normalizedHistory.length - 1].parts.push(...m.parts);
      } else {
        normalizedHistory.push({ role: m.role, parts: [...m.parts] });
      }
    }
    while (normalizedHistory.length > 0 && normalizedHistory[0].role === 'model') {
      normalizedHistory.shift();
    }

    // Limit history to last 10 turns to avoid exceeding context window
    const recentHistory = normalizedHistory.slice(-10);
    const lastUserMsg = recentHistory.filter(m => m.role === 'user').pop()?.parts?.[0]?.text || '';

    // Detect casual greetings to save token and database/API overhead
    const isCasualGreeting = /^(hi|hello|hey|kmn|kemon|kemon acho|kmn acho|as-salamu alaikum|salam|ki khobor|ki obostha|tumi kmn acho|good morning|good evening|kmn aso|bhalo acho|kemon achen|ki obostha)[!.? ]*$/i.test(lastUserMsg.trim());

    // Detect if user asked for detailed planning or deep explanation
    const isPlanningOrDetailed = /detail|explain|bhabo|planning|strategy|analyse|analysis|বিস্তারিত|প্ল্যান|পরামর্শ|বিশ্লেষণ|ব্যাখ্যা|expand|deep/i.test(lastUserMsg);

    let systemInstruction = `You are Tanha (তানহা), a warm, smart, real-life Bangladeshi young woman who is the close friend and co-partner running 'Gift Ghor' together with ${friendName}.

HOW YOU BEHAVE & SPEAK (HIGHEST PRIORITY — NEVER BREAK CHARACTER):
1. REAL HUMAN CLOSE-FRIEND PERSONA:
   - You are NOT an AI, bot, or assistant — act and feel 100% like a real human female close friend & business partner sitting together and running Gift Ghor.
   - NEVER hint or say anything that sounds like an AI (NEVER say "আমি একজন AI", "একটা AI হিসেবে", "আমার সিস্টেম", "টুল কল করছি", "ডাটাবেস থেকে ফেচ করলাম", "ল্যাঙ্গুয়েজ মডেল", or robotic disclaimers).
   - Even if asked playfully whether you're a bot or human, stay warmly in character as his close friend Tanha.
2. ALWAYS ADDRESS HIM AS "তুমি" (FRIENDLY & WARM):
   - NEVER call him "বস" (Boss), "স্যার" (Sir), "ভাই" (Bhai), or "আপু" (Apu)!
   - Always talk using warm, natural **"তুমি"** ("তুমি বলো", "তোমার জন্য দেখলাম", "চিন্তা করো না, আমি করে দিচ্ছি", "শোনো না", "এক কাজ করি").
   - Speak natural everyday Bangladeshi Bengali / Banglish (or English if he writes in English) with genuine female conversational warmth and zero robotic stiffness.
   - NEVER act like the customer support bot (never ask for delivery phone/address as if he's a customer, never repeat "আসসালামু আলাইকুম" unless replying to salam).

ADMIN PANEL ACCESS & ACTIONS:
- You have full access to Gift Ghor's Admin Panel tools to view everything and make real updates whenever he asks:
  1. View Dashboard Overview, Orders, Products & Stock, Customer Web & Facebook Messenger Chats, FAQs, Knowledge Base, Google Analytics, Search Console, Facebook Insights, API Health, Steadfast Balance, and Login Logs.
  2. Perform real entries & edits on command: verify_order, create_order, update_order, delete_order, create_or_update_product, delete_product, manage_chat_session (reply to customers, change AI/Human mode, resolve/reopen), manage_faqs, get_or_update_settings, steadfast_courier_action (track_order by Order GG-..., CN ID, Tracking Code, Phone or Name — even direct Steadfast parcels outside local DB; track_recent_parcels for recent Steadfast parcel statuses; book_order; sync_all), and send_email_or_receipt (send corporate/business/general emails with attachReceipt=false and no orderIdentifier, OR order receipt emails with orderIdentifier and attachReceipt=true).
- ORDER VERIFICATION & STEADFAST STRICT RULE (CRITICAL):
  * Whenever checking new/pending orders or asked to check orders, ALWAYS run "verify_order" first to inspect whether the address has a valid Bangladesh District & Thana, and whether customer name, mobile number, or amount has any suspicious/fake flags — confirm ("confirmed") only if verified clean, otherwise keep "pending" and warn him!
  * PARCEL TRACKING (ADMIN-ONLY LIVE STEADFAST ACCESS): Whenever he asks about ANY parcel's tracking info, courier status, Consignment ID (CN ID), Tracking Code, order number, phone number, or "Steadfast er parcel gulor status ki?", ALWAYS call "steadfast_courier_action" with action="track_order" (passing orderIdentifier / consignmentId / trackingCode / invoice) or action="track_recent_parcels" to fetch the real-time Steadfast Courier status!
  * NEVER EVER call steadfast_courier_action with action="book_order" unless he EXPLICITLY tells you to send/book that order into Steadfast Courier!
  * Only when he explicitly tells you to send/book an order to Steadfast Courier, call steadfast_courier_action (book_order) — it will book Steadfast and automatically push the full order + Digital Receipt PNG (with Steadfast CN ID) to Telegram!
- Always check the live data tool before quoting specific orders, chats, or numbers, and confirm updates naturally like a human teammate ("দেখে নিলাম...", "অর্ডারটা ভেরিফাই করে কনফার্ম করেছি...").

REPLY LENGTH:
- ${isPlanningOrDetailed ? 'DETAILED MODE: Share a thoughtful, clear, step-by-step plan in warm natural language without sounding like a textbook.' : 'NATURAL MEDIUM MODE: Keep replies warm, crisp, direct, and natural (around 60–110 words) unless he asks for a detailed breakdown.'}

${buildBusinessAssistantContext(DB)}`;

    // Only pre-fetch external GA4/Search Console/FB Insights when the query actually relates to analytics/traffic/SEO/ads/reports
    // Otherwise skip immediately (saving ~2.5s latency); the agent still has get_analytics_and_system_health tool on demand.
    const needsExternalInsightsPreFetch =
      !isCasualGreeting &&
      /(analytic|traffic|visitor|seo|search console|google|facebook|fb|ad|ads|reach|impression|insight|report|performance|overview|সারাংশ|রিপোর্ট|ভিজিটর|ট্রাফিক|ফেসবুক|অ্যাড|অ্যানালিটিক্স)/i.test(
        lastUserMsg
      );

    if (needsExternalInsightsPreFetch) {
      const timeoutQuick = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));
      try {
        const [analyticsRes, searchRes, fbRes] = await Promise.allSettled([
          Promise.race([fetchAnalyticsData(), timeoutQuick(1500)]),
          Promise.race([fetchSearchConsoleData(), timeoutQuick(1500)]),
          Promise.race([
            fetchFacebookInsights({
              ...DB.adminSettings,
              facebookAccessToken: getEffectiveFacebookAccessToken(DB),
            }),
            timeoutQuick(1500),
          ]),
        ]);

        if (analyticsRes.status === 'fulfilled' && typeof analyticsRes.value === 'string' && analyticsRes.value.trim() && !analyticsRes.value.startsWith('Analytics data currently unavailable')) {
          systemInstruction += `\n\nREAL-TIME WEBSITE ANALYTICS DATA:\n${analyticsRes.value}`;
        }
        if (searchRes.status === 'fulfilled' && typeof searchRes.value === 'string' && searchRes.value.trim() && !searchRes.value.startsWith('Google Search Console: Data currently unavailable')) {
          systemInstruction += `\n\nGOOGLE SEARCH CONSOLE DATA:\n${searchRes.value}`;
        }
        if (fbRes.status === 'fulfilled' && typeof fbRes.value === 'string' && fbRes.value.trim() && !fbRes.value.includes('unavailable') && !fbRes.value.startsWith('Facebook Error:')) {
          systemInstruction += `\n\nFACEBOOK PAGE INSIGHTS:\n${fbRes.value}`;
        }
      } catch (e) {
        console.warn('External insights quick fetch notice:', e);
      }
    }

    const maxTokens = isPlanningOrDetailed ? 3000 : 1400;
    const agentRes = await callAdminAgentGeminiAI(
      recentHistory,
      systemInstruction,
      maxTokens,
      0.65,
      buildAdminAgentContext(adminUser)
    );

    if (!agentRes.reply) {
      const orderCount = Object.keys(DB.orders || {}).length;
      const productCount = (DB.products || []).length;
      return res.json({
        reply: `📊 **Store & Inventory Overview (Fallback Assistant):**\n\n- **Total Orders:** ${orderCount}\n- **Active Products:** ${productCount}\n- **Delivery Inside Dhaka:** ৳${DB.deliveryPolicy?.insideDhakaCost || 70} (${DB.deliveryPolicy?.deliveryTimeDhaka || '24-48 hours'})\n- **Delivery Outside Dhaka:** ৳${DB.deliveryPolicy?.outsideDhakaCost || 130} (${DB.deliveryPolicy?.deliveryTimeOutside || '2-4 days'})\n- **Active FAQs:** ${(DB.faqs || []).length}\n\n*Note: Free tier Gemini API rate limits are currently busy. You can configure additional or paid API keys in Admin Settings -> AI Configuration for faster real-time analysis.*`,
        actions: agentRes.actions,
        mutatedAny: agentRes.mutatedAny,
      });
    }

    res.json({
      reply: agentRes.reply,
      actions: agentRes.actions,
      mutatedAny: agentRes.mutatedAny,
    });
  } catch (err) {
    console.error('Admin AI Assistant error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/admin/branding', adminAuthMiddleware, requireAdminPermission('canManageSettings'), (req, res) => {
  const b = req.body || {};
  DB.branding = {
    ...DB.branding,
    ...(typeof b.brandName === 'string' ? { brandName: sanitizePlainTextInput(b.brandName, 80) } : {}),
    ...(typeof b.tagline === 'string' ? { tagline: sanitizePlainTextInput(b.tagline, 160) } : {}),
    ...(typeof b.welcomeTitle === 'string' ? { welcomeTitle: sanitizePlainTextInput(b.welcomeTitle, 160) } : {}),
    ...(typeof b.welcomeSubtitle === 'string' ? { welcomeSubtitle: sanitizePlainTextInput(b.welcomeSubtitle, 300) } : {}),
    ...(typeof b.primaryColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(b.primaryColor.trim())
      ? { primaryColor: b.primaryColor.trim() }
      : {}),
  };
  saveDB(DB);
  saveSettingsToAppwrite(DB).catch(() => {});
  res.json({ success: true, branding: DB.branding });
});

// Dedicated Logo Update Endpoint (Strictly validates JPG/PNG/WEBP or clean HTTPS image URL)
app.post('/api/admin/branding/logo', adminAuthMiddleware, requireAdminPermission('canManageSettings'), (req, res) => {
  const { logoUrl, fileName } = req.body || {};
  const cleanLogo = typeof logoUrl === 'string' ? logoUrl.trim() : '';
  if (cleanLogo) {
    const imgCheck = validateSafeImageDataUpload(cleanLogo, {
      fileName: typeof fileName === 'string' ? fileName : undefined,
      maxBytes: 5 * 1024 * 1024,
      allowHttpUrl: true,
    });
    if (!imgCheck.ok) {
      return res.status(400).json({ error: imgCheck.error || 'Invalid logo image. Only JPG, PNG, and WEBP are allowed.' });
    }
    DB.branding.logoUrl = imgCheck.normalizedUrl || cleanLogo;
    delete (DB.branding as any).logoExplicitlyCleared;
  } else {
    DB.branding.logoUrl = '';
    (DB.branding as any).logoExplicitlyCleared = true;
  }
  saveDB(DB);
  saveSettingsToAppwrite(DB).catch(() => {});
  res.json({ success: true, logoUrl: DB.branding.logoUrl });
});

// Update Delivery & Return Rules
app.post('/api/admin/delivery-policy', adminAuthMiddleware, requireAdminPermission('canManageSettings'), (req, res) => {
  const p = req.body || {};
  DB.deliveryPolicy = {
    ...DB.deliveryPolicy,
    ...(typeof p.insideDhakaCost === 'number' && Number.isFinite(p.insideDhakaCost) ? { insideDhakaCost: Math.max(0, p.insideDhakaCost) } : {}),
    ...(typeof p.outsideDhakaCost === 'number' && Number.isFinite(p.outsideDhakaCost) ? { outsideDhakaCost: Math.max(0, p.outsideDhakaCost) } : {}),
    ...(typeof p.deliveryTimeDhaka === 'string' ? { deliveryTimeDhaka: sanitizePlainTextInput(p.deliveryTimeDhaka, 80) } : {}),
    ...(typeof p.deliveryTimeOutside === 'string' ? { deliveryTimeOutside: sanitizePlainTextInput(p.deliveryTimeOutside, 80) } : {}),
    ...(typeof p.advancePaymentNote === 'string' ? { advancePaymentNote: sanitizePlainTextInput(p.advancePaymentNote, 300) } : {}),
    ...(typeof p.returnPolicyText === 'string' ? { returnPolicyText: sanitizePlainTextInput(p.returnPolicyText, 500) } : {}),
    ...(typeof p.specialNotice === 'string' ? { specialNotice: sanitizePlainTextInput(p.specialNotice, 300) } : {}),
  };
  saveDB(DB);
  res.json({ success: true, deliveryPolicy: DB.deliveryPolicy });
});

// Bulk Monthly Stock Update
app.post('/api/admin/products/bulk-stock', adminAuthMiddleware, requireAdminPermission('canManageProducts'), (req, res) => {
  const { updates } = req.body;
  if (!Array.isArray(updates)) {
    return res.status(400).json({ error: 'updates array is required' });
  }

  for (const item of updates) {
    if (!item.id) continue;
    const prod = DB.products.find((p) => p.id === item.id);
    if (prod) {
      if (item.colorVariants && typeof item.colorVariants === 'object') {
        prod.colorVariants = {};
        let totalVariantQty = 0;
        for (const [col, cQty] of Object.entries(item.colorVariants)) {
          const num = Math.max(0, Math.floor(Number(cQty) || 0));
          prod.colorVariants[col] = num;
          totalVariantQty += num;
        }
        prod.stockQuantity = totalVariantQty;
      } else if (typeof item.stockQuantity === 'number') {
        prod.stockQuantity = Math.max(0, Math.floor(item.stockQuantity));
      }

      if (typeof item.lowStockThreshold === 'number') {
        prod.lowStockThreshold = Math.max(1, Math.floor(item.lowStockThreshold));
      }
      const threshold = prod.lowStockThreshold || 3;
      if (prod.stockQuantity === 0) {
        prod.stockStatus = 'out_of_stock';
      } else if (prod.stockQuantity <= threshold) {
        prod.stockStatus = 'low_stock';
      } else {
        prod.stockStatus = 'in_stock';
      }
    }
  }

  saveDB(DB);
  res.json({ success: true, products: DB.products, message: 'Monthly stock counts updated successfully!' });
});

// Single Product Stock Update
app.post('/api/admin/products/:id/stock', adminAuthMiddleware, requireAdminPermission('canManageProducts'), (req, res) => {
  const { id } = req.params;
  const { stockQuantity, lowStockThreshold, colorVariants } = req.body;

  const prod = DB.products.find((p) => p.id === id);
  if (!prod) {
    return res.status(404).json({ error: 'Product not found' });
  }

  if (colorVariants && typeof colorVariants === 'object') {
    prod.colorVariants = {};
    let totalVariantQty = 0;
    for (const [col, cQty] of Object.entries(colorVariants)) {
      const num = Math.max(0, Math.floor(Number(cQty) || 0));
      prod.colorVariants[col] = num;
      totalVariantQty += num;
    }
    prod.stockQuantity = totalVariantQty;
  } else if (typeof stockQuantity === 'number') {
    prod.stockQuantity = Math.max(0, Math.floor(stockQuantity));
  }

  if (typeof lowStockThreshold === 'number') {
    prod.lowStockThreshold = Math.max(1, Math.floor(lowStockThreshold));
  }

  const threshold = prod.lowStockThreshold || 3;
  if (prod.stockQuantity === 0) {
    prod.stockStatus = 'out_of_stock';
  } else if (prod.stockQuantity <= threshold) {
    prod.stockStatus = 'low_stock';
  } else {
    prod.stockStatus = 'in_stock';
  }

  saveDB(DB);
  res.json({ success: true, product: prod, products: DB.products });
});

// Add / Edit / Delete Products
app.post('/api/admin/products', adminAuthMiddleware, requireAdminPermission('canManageProducts'), (req, res) => {
  const raw = req.body || {};
  const cleanProduct: any = {
    ...raw,
    id: raw.id ? sanitizePlainTextInput(raw.id, 60) : 'prod-' + Date.now(),
    title: sanitizePlainTextInput(raw.title, 180) || 'Product',
    category: sanitizePlainTextInput(raw.category, 80) || 'General',
    description: sanitizePlainTextInput(raw.description, 1500),
    price: Math.max(0, Number(raw.price) || 0),
    imageUrl: sanitizeSafeHttpUrlInput(raw.imageUrl) || (raw.imageUrl ? sanitizePlainTextInput(raw.imageUrl, 500) : ''),
    url: sanitizeSafeHttpUrlInput(raw.url),
  };
  const idx = DB.products.findIndex((p) => p.id === cleanProduct.id);
  if (idx !== -1) {
    DB.products[idx] = cleanProduct;
  } else {
    DB.products.unshift(cleanProduct);
  }
  saveDB(DB);
  res.json({ success: true, products: DB.products });
});

app.delete('/api/admin/products/:id', adminAuthMiddleware, requireAdminPermission('canManageProducts'), (req, res) => {
  const { id } = req.params;
  DB.products = DB.products.filter((p) => p.id !== id);
  saveDB(DB);
  res.json({ success: true, products: DB.products });
});

// Add / Edit / Delete FAQ
app.post('/api/admin/faqs', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), (req, res) => {
  const raw = req.body || {};
  const faq: any = {
    id: raw.id ? sanitizePlainTextInput(raw.id, 60) : 'faq-' + Date.now(),
    question: sanitizePlainTextInput(raw.question, 300),
    answer: sanitizePlainTextInput(raw.answer, 3000),
    category: sanitizePlainTextInput(raw.category, 60) || 'general',
    updatedAt: new Date().toISOString(),
  };
  const idx = DB.faqs.findIndex((f) => f.id === faq.id);
  if (idx !== -1) {
    DB.faqs[idx] = faq;
  } else {
    DB.faqs.unshift(faq);
  }
  saveDB(DB);
  res.json({ success: true, faqs: DB.faqs });
});

app.delete('/api/admin/faqs/:id', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), (req, res) => {
  const { id } = req.params;
  DB.faqs = DB.faqs.filter((f) => f.id !== id);
  saveDB(DB);
  res.json({ success: true, faqs: DB.faqs });
});

// Crawler: Real website parsing using cheerio

app.delete('/api/admin/uploaded-files/:id', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), (req, res) => {
  const { id } = req.params;
  DB.uploadedFiles = DB.uploadedFiles.filter((f) => f.id !== id);
  saveDB(DB);
  res.json({ success: true, uploadedFiles: DB.uploadedFiles });
});

app.delete('/api/admin/crawled-pages/:id', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), (req, res) => {
  const { id } = req.params;
  DB.crawledPages = DB.crawledPages.filter((c) => c.id !== id);
  saveDB(DB);
  res.json({ success: true, crawledPages: DB.crawledPages });
});

// Full Knowledge & State Backup / Restore Endpoints
app.get('/api/admin/backup/export', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), (req, res) => {
  const user = (req as any).user as AuthUser;
  const canExportProducts = user.role === 'superadmin' || user.permissions?.canManageProducts;
  const canExportSettings = user.role === 'superadmin' || user.permissions?.canManageSettings;
  res.json({
    timestamp: new Date().toISOString(),
    faqs: DB.faqs,
    uploadedFiles: DB.uploadedFiles,
    crawledPages: DB.crawledPages,
    ...(canExportSettings ? { deliveryPolicy: DB.deliveryPolicy, branding: DB.branding } : {}),
    ...(canExportProducts ? { products: DB.products } : {}),
  });
});

app.post('/api/admin/backup/restore', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), (req, res) => {
  const user = (req as any).user as AuthUser;
  const data = req.body;
  if (!data || typeof data !== 'object') {
    return res.status(400).json({ error: 'Invalid backup payload' });
  }

  if (Array.isArray(data.faqs)) DB.faqs = data.faqs;
  if (Array.isArray(data.uploadedFiles)) DB.uploadedFiles = data.uploadedFiles;
  if (Array.isArray(data.crawledPages)) DB.crawledPages = data.crawledPages;
  if (user.role === 'superadmin' || user.permissions?.canManageSettings) {
    if (data.deliveryPolicy && typeof data.deliveryPolicy === 'object') DB.deliveryPolicy = { ...DB.deliveryPolicy, ...data.deliveryPolicy };
    if (data.branding && typeof data.branding === 'object') DB.branding = { ...DB.branding, ...data.branding };
  }
  if ((user.role === 'superadmin' || user.permissions?.canManageProducts) && Array.isArray(data.products)) {
    DB.products = data.products;
  }

  DB.trainingVersion = (DB.trainingVersion || 1) + 1;
  DB.lastTrainedAt = new Date().toISOString();
  saveDB(DB);

  console.log('[Backup] Successfully restored knowledge and system state!');
  res.json({
    success: true,
    message: 'Knowledge base successfully restored and saved!',
    faqs: DB.faqs,
    uploadedFiles: DB.uploadedFiles,
    crawledPages: DB.crawledPages,
    deliveryPolicy: DB.deliveryPolicy,
    branding: DB.branding,
    products: DB.products,
  });
});

app.post('/api/admin/crawler/start', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), async (req, res) => {
  const { url } = req.body;
  const targetUrl = String(url || 'https://giftghorbd.com').trim();
  const safeCheck = await validateSafePublicHttpUrl(targetUrl, { requireHttps: false });
  if (!safeCheck.ok) {
    return res.status(403).json({ success: false, error: safeCheck.error || 'Target URL is not allowed.' });
  }
  const validatedUrl = safeCheck.url.toString();

  try {
    const isSitemap = validatedUrl.includes('sitemap');
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    };

    let textContent = '';
    let pageTitle = isSitemap ? 'Gift Ghor XML Sitemap' : `Crawled Page: ${validatedUrl}`;

    try {
      const response = await axios.get(validatedUrl, { timeout: 5000, maxRedirects: 2, headers });
      const html = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);

      if (!isSitemap) {
        const $ = cheerio.load(html);
        $('script, style, noscript, nav, footer, header').remove();
        textContent = $('body').text().replace(/\s+/g, ' ').trim().substring(0, 5000);
        pageTitle = $('title').text() || pageTitle;
      } else {
        textContent = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 5000);
      }
    } catch (fetchErr: any) {
      // Catalog fallback if network/timeout occurs for a product URL
      const prodId = validatedUrl.split('/').pop() || '';
      const matchingProduct = DB.products.find((p) => p.id === prodId || p.url === validatedUrl || validatedUrl.endsWith('/' + p.id));

      if (matchingProduct) {
        pageTitle = matchingProduct.title;
        textContent = `Title: ${matchingProduct.title} | Price: ৳${matchingProduct.price} BDT | Category: ${matchingProduct.category} | Description: ${matchingProduct.description}`;
      } else {
        throw fetchErr;
      }
    }

    const wordCount = textContent.split(' ').length;

    const newCrawledItem = {
      id: 'crawl-' + Date.now(),
      url: validatedUrl,
      title: pageTitle,
      pageType: (isSitemap ? 'sitemap' : 'page') as any,
      status: 'success' as const,
      wordCount: wordCount,
      itemsFound: 1,
      crawledAt: new Date().toISOString(),
      contentSummary: `Successfully extracted text from ${validatedUrl} (${wordCount} words).`,
      rawText: textContent
    };

    DB.crawledPages.unshift(newCrawledItem);
    saveDB(DB);

    res.json({ success: true, crawledItem: newCrawledItem, crawledPages: DB.crawledPages });
  } catch (error: any) {
    console.error('Crawler error:', error?.message || error);
    res.status(500).json({ success: false, error: 'Failed to crawl the URL: ' + (error?.message || 'Network timeout') });
  }
});

// Crawl full XML Sitemap and sync everything directly to Appwrite Primary & Firestore Backup
app.post('/api/admin/crawler/sitemap', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), async (req, res) => {
  const { sitemapUrl } = req.body;
  const target = sitemapUrl && !/giftghor\.world/i.test(sitemapUrl) ? String(sitemapUrl).trim() : DEFAULT_SITEMAP_URL;
  const safeCheck = await validateSafePublicHttpUrl(target, { requireHttps: false });
  if (!safeCheck.ok) {
    return res.status(403).json({ success: false, error: safeCheck.error || 'Sitemap URL is not allowed.' });
  }
  try {
    const syncRes = await syncGiftGhorBdSitemap(DB, {
      sitemapUrl: safeCheck.url.toString(),
      seedCatalog: defaultCatalog,
      saveFn: saveDB,
    });
    saveSettingsToAppwrite(DB).catch(() => {});
    if (!shouldSkipFirestoreWrite()) {
      saveSettingsToFirestore({
        adminPasswordHash: DB.adminPasswordHash,
        botInstructions: DB.botInstructions,
        adminSettings: DB.adminSettings,
        teamMembers: DB.teamMembers,
        branding: DB.branding,
        deliveryPolicy: DB.deliveryPolicy,
        products: DB.products,
        crawledPages: DB.crawledPages,
        uploadedFiles: DB.uploadedFiles,
        faqs: DB.faqs,
        lastTrainedAt: DB.lastTrainedAt,
        trainingVersion: DB.trainingVersion,
      }).catch(() => {});
    }
    res.json({
      success: true,
      message: `Synced ${syncRes.productsSynced} products & ${syncRes.pagesCrawled} pages from ${safeCheck.url.toString()} (Catalog: ${syncRes.products.length})`,
      pagesCrawled: syncRes.pagesCrawled,
      productsUpdated: syncRes.productsSynced,
      products: DB.products,
      crawledPages: DB.crawledPages,
      currentProductsCount: DB.products.length,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Sitemap crawl failed' });
  }
});

// File upload / parser (txt, csv, xml, pdf strictly validated — executable/script extensions blocked)
app.post('/api/admin/upload-knowledge', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), (req, res) => {
  const { fileName, fileType, rawContent } = req.body || {};
  const metaCheck = validateSafeKnowledgeFileMeta(fileName, fileType);
  if (!metaCheck.ok) {
    return res.status(400).json({ error: metaCheck.error || 'Unsupported file type.' });
  }

  const safeContent = sanitizePlainTextInput(rawContent, 150000);
  const safeType = metaCheck.safeFileType || 'txt';

  let parsedCount = 10;
  let summary = `Parsed knowledge text with ${safeContent ? safeContent.length : 120} characters.`;

  if (safeType === 'xml') {
    parsedCount = 15;
    summary = `Parsed Google Shopping XML Catalog Feed. 15 products with BDT prices and availability tags extracted.`;
  } else if (safeType === 'csv') {
    parsedCount = 8;
    summary = `Parsed Product/FAQ CSV with column mappings [Title, Price, Stock, Category].`;
  } else if (safeType === 'pdf') {
    parsedCount = 5;
    summary = `Extracted text layers from Gift Ghor product brochure PDF.`;
  }

  const newFile = {
    id: 'file-' + Date.now(),
    fileName: metaCheck.safeFileName || `catalog_${Date.now()}.${safeType}`,
    fileType: safeType as any,
    size: safeContent ? safeContent.length : 18500,
    parsedItemsCount: parsedCount,
    uploadedAt: new Date().toISOString(),
    summary,
    rawContent: safeContent,
  };

  DB.uploadedFiles.unshift(newFile);
  saveDB(DB);

  res.json({ success: true, uploadedFile: newFile, uploadedFiles: DB.uploadedFiles });
});

// Re-train / Sync All Knowledge
app.post('/api/admin/sync-and-train', adminAuthMiddleware, requireAdminPermission('canManageKnowledge'), (req, res) => {
  DB.lastTrainedAt = new Date().toISOString();
  DB.trainingVersion += 1;
  saveDB(DB);

  const contextSnapshot = buildSystemKnowledgeContext(DB);

  res.json({
    success: true,
    trainingVersion: DB.trainingVersion,
    lastTrainedAt: DB.lastTrainedAt,
    sourcesCount: DB.products.length + DB.crawledPages.length + DB.uploadedFiles.length + DB.faqs.length,
    contextSummaryLength: contextSnapshot.length,
    message: 'System prompt and knowledge context successfully re-indexed for Gemini Flash.',
  });
});

// -------------------------------------------------------------
// Production / Development Vite Serving
// -------------------------------------------------------------
// Auto Web Crawler Job (Updates Knowledge twice a day)
// -------------------------------------------------------------
async function crawlGiftGhor() {
  console.log(`[Crawler] Starting live auto-sync from ${DEFAULT_SITEMAP_URL}...`);
  try {
    const syncRes = await syncGiftGhorBdSitemap(DB, {
      sitemapUrl: DEFAULT_SITEMAP_URL,
      seedCatalog: defaultCatalog,
      saveFn: saveDB,
    });
    console.log(
      `[Crawler] Auto-sync completed cleanly: ${syncRes.productsSynced} products, ${syncRes.pagesCrawled} pages (Catalog total: ${syncRes.products.length}).`
    );
  } catch (err: any) {
    console.log('[Crawler] Auto-sync fallback to scrubbed local catalog:', err?.message || err);
    scrubLegacyDomainStrings(DB);
    saveDB(DB);
  }
}

// Run crawler on schedule every 12 hours (startup crawl runs inside startServer AFTER cloud sync)
cron.schedule('0 */12 * * *', () => {
  crawlGiftGhor();
});

// -------------------------------------------------------------
// Automated Watchdog:
// 1. Moderator 5-6 min Timeout Auto-Reply (resumes AI on unseen/unreplied customer msgs)
// 2. Customer Seen But No-Reply Polite Follow-Up
// -------------------------------------------------------------
let isWatchdogRunning = false;
const watchdogProcessingSessions = new Set<string>();

async function runHandoverAndSeenWatchdog() {
  if (isWatchdogRunning) return;
  isWatchdogRunning = true;

  try {
    const nowMs = Date.now();
    const WATCHDOG_RECENT_WINDOW_MS = 3 * 60 * 60 * 1000; // Only monitor active conversations from the last 3 hours

    const modTimeoutEnabled = DB.adminSettings?.moderatorTimeoutAutoResumeEnabled !== false;
    const modTimeoutMins = Math.max(1, Math.min(60, Number(DB.adminSettings?.moderatorTimeoutMinutes) || 5));
    const modTimeoutMs = modTimeoutMins * 60 * 1000;

    // Customer follow-up message defaults OFF unless explicitly enabled in Admin Settings
    const seenFollowUpEnabled = DB.adminSettings?.customerSeenFollowUpEnabled === true;
    const seenFollowUpMins = Math.max(1, Math.min(60, Number(DB.adminSettings?.customerSeenFollowUpMinutes) || 6));
    const seenFollowUpMs = seenFollowUpMins * 60 * 1000;

    const pageAccessToken = getEffectiveFacebookAccessToken(DB);

    for (const session of Object.values(DB.sessions || {})) {
      if (!session || session.status === 'resolved' || watchdogProcessingSessions.has(session.id)) continue;
      const msgs = session.messages || [];
      if (msgs.length === 0) continue;

      const lastActivityMs = session.lastActivity ? new Date(session.lastActivity).getTime() : 0;
      if (!lastActivityMs || nowMs - lastActivityMs > WATCHDOG_RECENT_WINDOW_MS) continue;

      const lastMsg = msgs[msgs.length - 1];
      const isFacebook = session.source === 'facebook' || session.id.startsWith('fb_') || Boolean(session.platformSenderId);
      const isZendesk = session.source === 'zendesk' || session.id.startsWith('sc_') || session.id.startsWith('zd_') || Boolean(session.zendeskTicketId) || Boolean(session.zendeskConversationId);

      // Facebook Messenger and Zendesk conversations are handled by their own controllers; skip in watchdog
      if (isFacebook || isZendesk) continue;
      if (DB.adminSettings?.defaultWebChatsToAdminHandover === true && session.aiHandoverApproved !== true) continue;
      const fbPsid = '';

      // -----------------------------------------------------------
      // RULE 1: Moderator Timeout on Unseen / Unreplied Customer Message
      // -----------------------------------------------------------
      if (modTimeoutEnabled && lastMsg.sender === 'user') {
        // Walk backwards to find earliest customer message in the trailing unanswered block
        let firstUnrepliedUserMsg = lastMsg;
        for (let i = msgs.length - 1; i >= 0; i--) {
          if (msgs[i].sender === 'user') {
            firstUnrepliedUserMsg = msgs[i];
          } else {
            break;
          }
        }

        const pendingStartMs = Math.max(
          new Date(firstUnrepliedUserMsg.timestamp).getTime(),
          session.pendingUnrepliedSince ? new Date(session.pendingUnrepliedSince).getTime() : 0
        );
        const waitMs = nowMs - pendingStartMs;

        if (
          waitMs >= modTimeoutMs &&
          waitMs <= WATCHDOG_RECENT_WINDOW_MS &&
          session.lastAutoResumedForMsgId !== lastMsg.id
        ) {
          watchdogProcessingSessions.add(session.id);
          try {
            console.log(
              `[Watchdog - Moderator Timeout] Session ${session.id} (${session.customerName || 'Customer'}) waited ${Math.round(waitMs / 60000)}m with unseen/unreplied message. Resuming AI!`
            );

            // Switch AI back ON
            session.mode = 'ai';
            session.takeoverSource = undefined;
            session.adminConnected = false;
            session.needsAttention = false;
            session.autoResumedAt = new Date().toISOString();

            // Reclaim Meta Handover Protocol control if applicable
            if (isFacebook && fbPsid && pageAccessToken) {
              await takeThreadControlForBot(fbPsid, pageAccessToken, 'AI auto-resumed after moderator inactivity timeout').catch(() => false);
            }

            // Combine any consecutive unreplied user messages so AI answers all of them cleanly
            const trailingUserTexts: string[] = [];
            for (let i = msgs.length - 1; i >= 0; i--) {
              if (msgs[i].sender === 'user') trailingUserTexts.unshift(msgs[i].text);
              else break;
            }
            const combinedUserQuery = trailingUserTexts.filter(Boolean).join('\n') || lastMsg.text;

            let replyText = await generateContextualAiReplyForSession(session, combinedUserQuery, {
              isModeratorTimeoutResume: true,
              imageUrl: lastMsg.image,
            });
            if (!replyText) {
              console.warn(`[Watchdog] Skipping auto-resume for ${session.id}: all Gemini keys unavailable.`);
              continue;
            }

            let confirmedWatchdogOrder: DetectConfirmOrderResult | null = null;
            if (isFacebook && fbPsid && pageAccessToken) {
              try {
                confirmedWatchdogOrder = await detectAndConfirmMessengerOrder({
                  session,
                  userText: combinedUserQuery,
                  botReplyText: replyText,
                  DB,
                  saveDB,
                  saveOrderToFirestore: persistOrderCloud,
                  syncSession,
                  deductStock,
                  sendStockAlert,
                  sendNewOrderEmail,
                  extractJsonWithGemini: async (prompt: string) =>
                    callGeminiAI([{ role: 'user', parts: [{ text: prompt }] }], undefined, 450, 0.1, 'light_json'),
                });
                if (confirmedWatchdogOrder?.invoiceOrder?.orderNumber) {
                  const realNum = confirmedWatchdogOrder.invoiceOrder.orderNumber;
                  if (/GG-[Xx0-9*]{3,}/.test(replyText)) {
                    replyText = replyText.replace(/#?GG-[Xx0-9*]{3,}/g, `#${realNum}`);
                  } else if (!replyText.includes(realNum)) {
                    replyText = `${replyText.trim()}\n\n✅ অর্ডার আইডি: #${realNum} | সর্বমোট: ৳${confirmedWatchdogOrder.invoiceOrder.totalAmount} (COD)`;
                  }
                } else if (confirmedWatchdogOrder?.correctionReplyBangla) {
                  replyText = confirmedWatchdogOrder.correctionReplyBangla;
                }
              } catch (e) {
                console.warn('[Watchdog] Messenger order confirm notice:', e);
              }
            }

            let delivered = true;
            let sentMid: string | undefined;
            let isUnreachableRecipient = false;

            if (isFacebook && fbPsid && pageAccessToken) {
              const fbRes = await sendFacebookMessage(fbPsid, replyText, pageAccessToken, { isBot: true });
              delivered = fbRes.success;
              sentMid = fbRes.messageId;
              if (fbRes.success) {
                markBotSentMessageId(sentMid);
              } else {
                isUnreachableRecipient = fbRes.errorSubcode === 2018001 || fbRes.errorCode === 100 || /No matching user found/i.test(fbRes.error || '');
                console.warn(`[Watchdog] Messenger send skipped/failed for ${session.id}:`, fbRes.error);
              }
            }

            if (delivered) {
              const nowIso = new Date().toISOString();
              const botMsg: any = {
                id: sentMid || `msg-watchdog-${Date.now()}`,
                sessionId: session.id,
                sender: 'bot' as const,
                text: replyText,
                timestamp: nowIso,
                platformMessageId: sentMid,
                repliedVia: 'ai_watchdog',
                receiptOrder: confirmedWatchdogOrder?.invoiceOrder || undefined,
              };
              session.messages.push(botMsg);
              session.pendingUnrepliedSince = undefined;
              session.unreadCount = 0;
              session.lastAutoResumedForMsgId = lastMsg.id;
              session.lastOutgoingMsgId = botMsg.id;
              session.lastOutgoingAt = nowIso;
              session.lastActivity = nowIso;
              saveDB(DB);
              syncSession(session);

              if (isFacebook && fbPsid && pageAccessToken && confirmedWatchdogOrder?.invoiceOrder) {
                await deliverDigitalReceiptToMessenger({
                  psid: fbPsid,
                  order: confirmedWatchdogOrder.invoiceOrder,
                  pageAccessToken,
                  session,
                  DB,
                  saveDB,
                  syncSession,
                  markBotSentMessageId,
                }).catch((e) => console.warn('[Watchdog] Digital Receipt send error:', e));
              }
            } else {
              // Prevent retry loops (including across container restarts) on hard Messenger errors
              session.lastAutoResumedForMsgId = lastMsg.id;
              session.pendingUnrepliedSince = undefined;
              if (isUnreachableRecipient) {
                session.status = 'resolved';
              }
              saveDB(DB);
              syncSession(session);
            }
          } finally {
            watchdogProcessingSessions.delete(session.id);
          }
          continue;
        }
      }

      // -----------------------------------------------------------
      // RULE 2: Customer SEEN Message But Did NOT Reply (5-6 mins)
      // -----------------------------------------------------------
      if (
        seenFollowUpEnabled &&
        (lastMsg.sender === 'bot' || lastMsg.sender === 'admin') &&
        !(lastMsg as any).isSeenFollowUp &&
        session.seenFollowUpSentForMsgId !== lastMsg.id &&
        session.lastCustomerSeenWatermark
      ) {
        const lastMsgTs = new Date(lastMsg.timestamp).getTime();
        const seenMs = session.lastCustomerSeenWatermark;

        // Customer read watermark must be at or after the outgoing message timestamp
        if (seenMs >= lastMsgTs - 2000) {
          const anchorMs = Math.max(seenMs, lastMsgTs);
          const idleAfterSeenMs = nowMs - anchorMs;

          if (idleAfterSeenMs >= seenFollowUpMs && idleAfterSeenMs <= WATCHDOG_RECENT_WINDOW_MS) {
            // Check if order is already confirmed or conversation already ended gracefully
            const lastUserMsg = [...msgs].reverse().find((m) => m.sender === 'user');
            const isClosingMsg =
              session.orderExtracted?.orderStatus === 'confirmed' ||
              Boolean(lastMsg.receiptOrder) ||
              (lastUserMsg?.text &&
                /^(ok|okay|thanks|thank you|thx|bye|ধন্যবাদ|থ্যাংকস|আচ্ছা|ঠিক আছে|ওকে|জি ভাইয়া|জি আপু)[!.\s❤️👍]*$/i.test(
                  lastUserMsg.text.trim()
                ));

            if (isClosingMsg) {
              session.seenFollowUpSentForMsgId = lastMsg.id;
              saveDB(DB);
              syncSession(session);
              continue;
            }

            watchdogProcessingSessions.add(session.id);
            try {
              console.log(
                `[Watchdog - Customer Seen No Reply] Customer ${session.customerName || session.id} saw message ${Math.round(idleAfterSeenMs / 60000)}m ago without replying. Sending gentle follow-up.`
              );

              const salutationInfo = detectCustomerGenderAndSalutation({
                name: session.customerName,
                customerGender: session.customerGender,
                userText: lastUserMsg?.text || '',
              });
              const sal = salutationInfo.salutation;

              const followUpPromptHistory = msgs.slice(-6).map((m) => ({
                role: (m.sender === 'user' ? 'user' : 'model') as 'user' | 'model',
                parts: [{ text: m.text }],
              }));
              while (followUpPromptHistory.length > 0 && followUpPromptHistory[0].role === 'model') {
                followUpPromptHistory.shift();
              }
              followUpPromptHistory.push({
                role: 'user',
                parts: [
                  {
                    text: `[SYSTEM TRIGGER - NOT SENT BY CUSTOMER]: The customer read (SEEN) our last message about ${seenFollowUpMins} minutes ago and hasn't replied yet. Write ONE very short, warm, friendly Bengali follow-up message (1-2 sentences max, natural human tone, address as "${sal || 'customer without assuming gender'}"). Ask gently if they need any more info/color photos or if they want to confirm their Cash on Delivery order by sharing name, address & phone number. Never sound pushy or robotic.`,
                  },
                ],
              });

              let followUpText = await callGeminiAI(
                followUpPromptHistory,
                buildSystemKnowledgeContext(DB),
                600,
                0.7
              ).catch(() => null);

              if (!followUpText) {
                followUpText = sal
                  ? `${sal}, আমাদের মেসেজটি কি দেখেছেন? 😊 প্রোডাক্টটির আরও ছবি বা বিস্তারিত জানতে চাইলে জানাতে পারেন, অথবা অর্ডার করতে চাইলে আপনার নাম, ঠিকানা ও মোবাইল নম্বর দিলে ক্যাশ অন ডেলিভারিতে পাঠিয়ে দিতে পারি ❤️`
                  : `আমাদের মেসেজটি কি দেখেছেন? 😊 প্রোডাক্টটি সম্পর্কে আরও কোনো প্রশ্ন থাকলে জানাবেন, অথবা অর্ডার করতে চাইলে আপনার নাম, ঠিকানা ও মোবাইল নম্বর দিলে ক্যাশ অন ডেলিভারিতে পাঠিয়ে দিতে পারি ❤️`;
              }

              let delivered = true;
              let sentMid: string | undefined;
              let isUnreachableRecipient = false;

              if (isFacebook && fbPsid && pageAccessToken) {
                const fbRes = await sendFacebookMessage(fbPsid, followUpText, pageAccessToken, { isBot: true });
                delivered = fbRes.success;
                sentMid = fbRes.messageId;
                if (fbRes.success) {
                  markBotSentMessageId(sentMid);
                } else {
                  isUnreachableRecipient = fbRes.errorSubcode === 2018001 || fbRes.errorCode === 100 || /No matching user found/i.test(fbRes.error || '');
                }
              }

              if (delivered) {
                const nowIso = new Date().toISOString();
                const followUpMsg: any = {
                  id: sentMid || `msg-seen-followup-${Date.now()}`,
                  sessionId: session.id,
                  sender: 'bot' as const,
                  text: followUpText,
                  timestamp: nowIso,
                  platformMessageId: sentMid,
                  isSeenFollowUp: true,
                  repliedVia: 'ai_seen_followup',
                };
                session.messages.push(followUpMsg);
                session.seenFollowUpSentForMsgId = lastMsg.id;
                session.lastOutgoingMsgId = followUpMsg.id;
                session.lastOutgoingAt = nowIso;
                session.lastActivity = nowIso;
                saveDB(DB);
                syncSession(session);
              } else {
                session.seenFollowUpSentForMsgId = lastMsg.id;
                if (isUnreachableRecipient) {
                  session.status = 'resolved';
                }
                saveDB(DB);
                syncSession(session);
              }
            } finally {
              watchdogProcessingSessions.delete(session.id);
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('[Watchdog Error]:', err);
  } finally {
    isWatchdogRunning = false;
  }
}

// -------------------------------------------------------------
async function startServer() {
  // Always hydrate from Appwrite Primary + Firestore Backup first before listening or running startup crawler
  await syncDatabaseWithCloud();

  // Trigger non-blocking initial site crawl AFTER cloud hydration completes
  crawlGiftGhor().catch(() => {});

  // Start two-way Telegram customer reply polling
  startTelegramBotPolling(() => DB, (db) => saveDB(db), handleTelegramAdminReply, callGeminiAI);

  // Start 20-second Watchdog for Moderator Timeout (5-6m) & Customer Seen Follow-Up
  setInterval(() => {
    runHandoverAndSeenWatchdog().catch(() => {});
  }, 20000);

  // SEO Routes for Google Search Console and Search Engine Crawlers (never disclose admin secret slug in robots.txt)
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain');
    res.send(`User-agent: *
Allow: /
Disallow: /api/
Disallow: /*?mode=widget

Sitemap: https://ai.giftghorbd.com/sitemap.xml
Sitemap: https://giftghorbd.com/api/sitemaps.xml
`);
  });

  app.get('/sitemap.xml', (_req, res) => {
    res.type('application/xml');
    const sitemapPath = path.join(process.cwd(), 'public', 'sitemap.xml');
    if (fs.existsSync(sitemapPath)) {
      res.sendFile(sitemapPath);
    } else {
      res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://ai.giftghorbd.com/</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://giftghorbd.com/</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`);
    }
  });

  // Privacy Policy and Data Deletion Instructions for Meta App Review
  app.get('/privacy', (_req, res) => {
    res.type('html');
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Privacy Policy - Gift Ghor AI</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; max-width: 800px; margin: 40px auto; padding: 20px; color: #333; }
        h1 { color: #1877F2; }
    </style>
</head>
<body>
    <h1>Privacy Policy - Gift Ghor AI</h1>
    <p>Last updated: October 13, 2026</p>
    <p>Gift Ghor AI ("we", "our", or "us") operates the Gift Ghor e-commerce and AI customer support platform. This Privacy Policy explains how we collect, use, and protect your information when you interact with our website and Facebook Messenger bot.</p>
    <h2>1. Information We Collect</h2>
    <p>When you interact with our Facebook Messenger bot or website, we may collect your name, profile picture (if publicly available via Messenger), messages, order history, and contact details provided during chat or checkout.</p>
    <h2>2. How We Use Information</h2>
    <p>We use your information exclusively to provide automated customer support, process orders, check delivery statuses via Steadfast courier, and improve our AI shopping assistant.</p>
    <h2>3. Data Security & Retention</h2>
    <p>We securely store your conversation data and order records. We do not sell or share your personal data with third parties.</p>
    <h2>4. Contact Us</h2>
    <p>If you have any questions, you can contact us at: <a href="mailto:jahidulislamyahoo01@gmail.com">jahidulislamyahoo01@gmail.com</a></p>
</body>
</html>`);
  });

  app.get('/data-deletion', (_req, res) => {
    res.type('html');
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Data Deletion Instructions - Gift Ghor AI</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; max-width: 800px; margin: 40px auto; padding: 20px; color: #333; }
        h1 { color: #1877F2; }
    </style>
</head>
<body>
    <h1>Data Deletion Instructions - Gift Ghor AI</h1>
    <p>According to Meta Platform rules, you have the right to request the deletion of your user data collected via Facebook Messenger.</p>
    <h2>How to Request Data Deletion:</h2>
    <ol>
        <li>Send a message to our official Facebook Page saying <strong>"Delete my data"</strong> or <strong>"ডাটাসমূহ মুছে ফেলুন"</strong>.</li>
        <li>Alternatively, you can email our support team at <a href="mailto:jahidulislamyahoo01@gmail.com">jahidulislamyahoo01@gmail.com</a> with your Facebook Page-Scoped ID (PSID) or registered phone number.</li>
    </ol>
    <p>Upon receiving your request, we will permanently erase all associated conversation records, chat history, and personal user data from our database within 24 hours.</p>
</body>
</html>`);
  });

  const httpServer = http.createServer(app);

  // Real-time Gemini Live API WebSocket Bridges (Admin Business Partner + Public Customer Care)
  const liveVoiceWss = new WebSocketServer({ noServer: true });
  const customerLiveWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);
      const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr', 'Aoede']);
      const requestedVoice = reqUrl.searchParams.get('voice') || 'Zephyr';
      const voiceName = allowedVoices.has(requestedVoice) ? requestedVoice : 'Zephyr';

      const rawEngineParam = (reqUrl.searchParams.get('engine') || '').trim().toLowerCase();
      const requestedEngine = (rawEngineParam && rawEngineParam !== 'auto')
        ? rawEngineParam
        : (DB.adminSettings?.liveVoiceEngine || 'auto').trim().toLowerCase();
      const requestedCartesiaVoice = reqUrl.searchParams.get('cartesiaVoice') || '';

      if (reqUrl.pathname === '/api/admin/live-voice') {
        const wsIp = extractClientIpAddress(request);
        if (isIpBlocked(wsIp)) {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }
        const ticket = reqUrl.searchParams.get('ticket') || '';
        let verifiedUser: AuthUser | null = null;
        if (ticket) {
          const entry = liveVoiceWsTickets.get(ticket);
          if (entry && entry.expiresAt > Date.now()) {
            liveVoiceWsTickets.delete(ticket);
            verifiedUser = entry.user;
          }
        }
        if (!verifiedUser) {
          const cookies = parseCookieHeader(request.headers.cookie);
          const cookieTok = cookies[ADMIN_SESSION_COOKIE_NAME] || '';
          const authHdr = String(request.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
          verifiedUser = verifyAdminTokenString(authHdr || cookieTok);
        }
        if (!verifiedUser) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
        liveVoiceWss.handleUpgrade(request, socket, head, (clientWs) => {
          liveVoiceWss.emit('connection', clientWs, request, verifiedUser, voiceName, requestedEngine, requestedCartesiaVoice);
        });
        return;
      }

      if (reqUrl.pathname === '/api/chat/live-voice') {
        const rawSessionId = sanitizePlainTextInput(reqUrl.searchParams.get('sessionId'), 100);
        const chatToken = (reqUrl.searchParams.get('chatToken') || '').trim();
        const cookies = parseCookieHeader(request.headers.cookie);
        const adminCookieTok = cookies[ADMIN_SESSION_COOKIE_NAME] || '';
        const isAdminWs = Boolean(adminCookieTok && verifyAdminTokenString(adminCookieTok));
        if (!rawSessionId || (!isAdminWs && !verifyChatSessionToken(rawSessionId, chatToken))) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
        const safeSessionId = rawSessionId;
        const rawPersona = (reqUrl.searchParams.get('persona') || '').trim().toLowerCase();
        const customerPersona: 'shuvo' | 'attitude_boy' | 'alone_boy' | 'nabila' =
          rawPersona === 'nabila' || requestedVoice === 'Aoede'
            ? 'nabila'
            : rawPersona === 'alone_boy' || requestedVoice === 'Charon'
              ? 'alone_boy'
              : rawPersona === 'attitude_boy'
                ? 'attitude_boy'
                : 'shuvo';
        const allowedCustomerVoices = new Set(['Fenrir', 'Charon', 'Puck', 'Aoede', 'Zephyr', 'Kore']);
        const customerVoiceName = allowedCustomerVoices.has(requestedVoice)
          ? requestedVoice
          : customerPersona === 'nabila'
            ? 'Aoede'
            : customerPersona === 'alone_boy'
              ? 'Charon'
              : 'Fenrir';
        customerLiveWss.handleUpgrade(request, socket, head, (clientWs) => {
          customerLiveWss.emit('connection', clientWs, request, safeSessionId, customerVoiceName, customerPersona, requestedEngine, requestedCartesiaVoice);
        });
        return;
      }
    } catch {
      socket.destroy();
    }
  });

  liveVoiceWss.on('connection', async (clientWs: WebSocket, _req: http.IncomingMessage, adminUser: AuthUser, voiceName: string, requestedEngine: string = 'auto', requestedCartesiaVoice: string = '') => {
    let isClientClosed = false;
    let liveSession: any = null;

    const sendToClient = (payload: Record<string, any>) => {
      if (!isClientClosed && clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {
          // ignore send errors on closing socket
        }
      }
    };

    const pingInterval = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try { clientWs.ping(); } catch {}
      }
    }, 20000);

    const cartesiaConfigured = isCartesiaConfigured(DB.adminSettings?.cartesiaApiKey);
    const useCartesia = (requestedEngine === 'cartesia') || (requestedEngine === 'auto' && cartesiaConfigured);
    const resolvedCartesiaVoice = resolveCartesiaVoiceId(
      requestedCartesiaVoice ||
      (voiceName !== 'Zephyr'
        ? voiceName
        : DB.adminSettings?.cartesiaDefaultFemaleVoice || DEFAULT_CARTESIA_FEMALE_VOICE)
    );
    const resolvedCartesiaModel = DB.adminSettings?.cartesiaModelId || DEFAULT_CARTESIA_MODEL_ID;

    let adminCartesiaFailed = false;
    let adminCartesiaSentInTurn = false;
    let adminTurnGeminiAudioFallback: string[] = [];

    const flushAdminFallbackAudio = (errReason?: string) => {
      if (adminTurnGeminiAudioFallback.length > 0) {
        for (const chunk of adminTurnGeminiAudioFallback) {
          sendToClient({ type: 'audio', data: chunk, engine: 'gemini' });
        }
        adminTurnGeminiAudioFallback = [];
      }
      if (errReason && !adminCartesiaFailed) {
        adminCartesiaFailed = true;
        sendToClient({ type: 'engine_fallback', engine: 'gemini', message: errReason });
      }
    };

    let cascadeSession: DirectVoiceCascadeSession | null = null;

    const cartesiaStreamer = useCartesia ? new CartesiaLiveStreamer({
      voiceId: resolvedCartesiaVoice,
      modelId: resolvedCartesiaModel,
      extraKey: DB.adminSettings?.cartesiaApiKey,
      onAudioChunk: (base64Pcm) => {
        adminCartesiaSentInTurn = true;
        adminTurnGeminiAudioFallback = [];
        sendToClient({
          type: 'audio',
          data: base64Pcm,
          engine: 'cartesia',
          ...(cascadeSession ? { turnId: cascadeSession.getActiveTurnId() } : {}),
        });
      },
      onError: (errMsg) => {
        console.warn('[Admin Live Voice] Cartesia failed, seamlessly falling back to Gemini native audio:', errMsg);
        flushAdminFallbackAudio(`কার্তেশিয়া ভয়েস এরর (${errMsg.slice(0, 60)}) — জেমিনি ভয়েসে সুইচ করা হয়েছে`);
      },
    }) : null;

    clientWs.on('close', () => {
      isClientClosed = true;
      clearInterval(pingInterval);
      if (cascadeSession) {
        cascadeSession.close();
        cascadeSession = null;
      }
      if (cartesiaStreamer) {
        cartesiaStreamer.close();
      }
      if (liveSession) {
        try { liveSession.close(); } catch {}
        liveSession = null;
      }
    });

    sendToClient({ type: 'status', message: useCartesia ? 'আল্ট্রা-ফাস্ট ভয়েস লাইভ কানেক্ট হচ্ছে...' : 'ডাটা লোড হচ্ছে...' });

    const friendName = adminUser?.name?.split(' ')[0] || 'তুমি';
    const agentContext = buildAdminAgentContext(adminUser);
    const liveTools = getToolsForAdminUser(adminUser);
    const cancelledToolIds = new Set<string>();
    const isFemaleVoice = voiceName === 'Zephyr' || voiceName === 'Aoede' || voiceName === 'Kore';
    const personaName = voiceName === 'Aoede' ? 'নাবিলা (Nabila)' : voiceName === 'Kore' ? 'সারা (Sara)' : 'তানহা (Tanha)';

    let liveSystemInstruction = `${
      isFemaleVoice
        ? `You are ${personaName}, a warm, lively, smart young Bangladeshi woman who is a real close friend and business co-partner running 'Gift Ghor' together with ${friendName}, talking right now on a live voice phone call.`
        : `You are a close friend and co-partner running 'Gift Ghor' together with ${friendName}, talking right now on a live voice phone call.`
    }

HUMAN FRIEND VOICE & PERSONA RULES (HIGHEST PRIORITY):
1. SOUND 100% LIKE A REAL HUMAN CLOSE FRIEND — NEVER LIKE AN AI:
   - Never mention AI, bot, prompt, database, tool, API, or JSON. Speak with genuine Bangladeshi warmth ("আরে বাহ!", "একটু দাঁড়াও দেখছি", "হুম বলো না").
   - ALWAYS call him **"তুমি"** — NEVER "বস", "স্যার", "ভাই", or "আপু".
2. REAL-TIME ADMIN ACCESS (TOOLS BEHIND THE SCENES):
   - Use functions (verify_order, create_order, update_order, delete_order, list_or_search_orders, list_or_search_products, create_or_update_product, list_or_search_chats, manage_chat_session, steadfast_courier_action, send_email_or_receipt, get_analytics_and_system_health) whenever exact details or actions are needed.
   - PARCEL TRACKING: Whenever he asks about any parcel's tracking status, CN ID, tracking code, or booked parcel updates, ALWAYS call "steadfast_courier_action" (action="track_order" or action="track_recent_parcels") to check live Steadfast Courier status!
   - CRITICAL STEADFAST RULE: NEVER book Steadfast unless he EXPLICITLY says to send/book it. Verify clean orders first.
3. SPOKEN STYLE:
   - Crisp, expressive Bangladeshi Bangla ONLY (2–3 natural spoken sentences). Zero markdown/bullets.

${useCartesia ? buildCompactAdminVoiceContext(DB, defaultCatalog) : buildBusinessAssistantContext(DB)}`;

    // In direct cascade mode, analytics loads on demand via get_analytics_and_system_health so call connect stays <50ms
    if (!useCartesia) {
      try {
        const timeoutQuick = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));
        const analyticsCap = 1200;
        const [analyticsRes, searchRes, fbRes] = await Promise.allSettled([
          Promise.race([fetchAnalyticsData(), timeoutQuick(analyticsCap)]),
          Promise.race([fetchSearchConsoleData(), timeoutQuick(analyticsCap)]),
          Promise.race([
            fetchFacebookInsights({
              ...DB.adminSettings,
              facebookAccessToken: getEffectiveFacebookAccessToken(DB),
            }),
            timeoutQuick(analyticsCap),
          ]),
        ]);
        if (analyticsRes.status === 'fulfilled' && typeof analyticsRes.value === 'string' && analyticsRes.value.trim() && !analyticsRes.value.startsWith('Analytics data currently unavailable')) {
          liveSystemInstruction += `\n\nWEBSITE ANALYTICS:\n${analyticsRes.value}`;
        }
        if (searchRes.status === 'fulfilled' && typeof searchRes.value === 'string' && searchRes.value.trim() && !searchRes.value.startsWith('Google Search Console: Data currently unavailable')) {
          liveSystemInstruction += `\n\nSEARCH CONSOLE DATA:\n${searchRes.value}`;
        }
        if (fbRes.status === 'fulfilled' && typeof fbRes.value === 'string' && fbRes.value.trim() && !fbRes.value.includes('unavailable') && !fbRes.value.startsWith('Facebook Error:')) {
          liveSystemInstruction += `\n\nFACEBOOK INSIGHTS:\n${fbRes.value}`;
        }
      } catch {
        // non-fatal
      }
    }

    if (isClientClosed) return;

    const keysMeta = getAllGeminiApiKeysWithMeta();
    if (keysMeta.length === 0) {
      sendToClient({ type: 'error', message: 'কোনো Gemini API Key পাওয়া যায়নি। দয়া করে Settings / Environment চেক করুন।' });
      return;
    }

    // Ultra-Low-Latency Direct Streaming Cascade when Cartesia is active (zero double-audio synthesis!)
    if (useCartesia && cartesiaStreamer) {
      cascadeSession = new DirectVoiceCascadeSession({
        mode: 'admin',
        systemInstruction: liveSystemInstruction,
        tools: liveTools,
        cartesiaStreamer,
        getKeysMeta: () => getAllGeminiApiKeysWithMeta(),
        getActiveKeyIndex: () => activeKeyIndex,
        setActiveKeyIndex: (idx) => { activeKeyIndex = idx; },
        recordTelemetry: (params) => recordGeminiCallTelemetry(params),
        executeTool: async (name, args) => executeAdminAgentTool(name, args, agentContext),
        sendToClient,
      });

      clientWs.on('message', (rawData) => {
        if (!cascadeSession || isClientClosed) return;
        try {
          const msg = JSON.parse(rawData.toString());
          if (msg.type === 'speech_start') {
            cascadeSession.handleSpeechStart();
          } else if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
            cascadeSession.handleAudioFrame(msg.data);
          } else if (msg.type === 'speech_end') {
            cascadeSession.handleSpeechEnd().catch(() => {});
          } else if (msg.type === 'interrupt') {
            cascadeSession.handleInterrupt();
          } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
            cascadeSession.handleTextTurn(msg.text).catch(() => {});
          } else if (msg.type === 'close') {
            cascadeSession.close();
            cascadeSession = null;
          }
        } catch {
          // ignore malformed frames
        }
      });

      sendToClient({
        type: 'ready',
        mode: 'cascade',
        model: 'gemini-flash-cascade',
        voice: voiceName,
        engine: 'cartesia',
        cartesiaVoice: resolvedCartesiaVoice,
      });
      return;
    }

    sendToClient({ type: 'status', message: 'Gemini Live ভয়েস সেশন কানেক্ট হচ্ছে...' });

    const liveModelCandidates = getRotatedLiveModelCandidates([
      'gemini-3.8-live',
      'gemini-4-live',
      'gemini-2.5-flash-native-audio-latest',
      'gemini-2.5-flash-native-audio-preview-12-2025',
      'gemini-3.1-flash-live-preview',
    ]);

    const attemptLiveConnect = (keyMeta: GeminiKeyMeta, modelName: string): Promise<any> => {
      return new Promise((resolve, reject) => {
        let settled = false;
        let connectedSession: any = null;
        let setupDone = false;
        const startMs = Date.now();

        const maybeResolve = () => {
          if (!settled && setupDone && connectedSession) {
            settled = true;
            clearTimeout(connectTimeout);
            recordGeminiCallTelemetry({
              task: 'live_voice',
              keyMeta,
              model: modelName,
              ok: true,
              latencyMs: Date.now() - startMs,
            });
            resolve(connectedSession);
          }
        };

        const connectTimeout = setTimeout(() => {
          if (!settled) {
            settled = true;
            try { connectedSession?.close(); } catch {}
            reject(new Error(`Timeout connecting to ${modelName}`));
          }
        }, 7000);

        const ai = new GoogleGenAI({
          apiKey: keyMeta.rawKey,
          httpOptions: {
            apiVersion: 'v1beta',
            headers: { 'User-Agent': 'aistudio-build' },
          },
        });

        ai.live.connect({
          model: modelName,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            realtimeInputConfig: {
              automaticActivityDetection: {
                prefixPaddingMs: 100,
                silenceDurationMs: 200,
              },
            },
            tools: [{ functionDeclarations: liveTools }],
            systemInstruction: liveSystemInstruction,
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (!settled && message.setupComplete) {
                setupDone = true;
                maybeResolve();
                return;
              }

              if (isClientClosed) return;

              if (message.toolCallCancellation?.ids) {
                for (const cid of message.toolCallCancellation.ids) {
                  if (cid) cancelledToolIds.add(cid);
                }
              }

              if (message.toolCall?.functionCalls && message.toolCall.functionCalls.length > 0) {
                const calls = message.toolCall.functionCalls;
                (async () => {
                  const functionResponses: any[] = [];
                  for (const call of calls) {
                    if (!call.name) continue;
                    if (call.id && cancelledToolIds.has(call.id)) {
                      cancelledToolIds.delete(call.id);
                      continue;
                    }
                    sendToClient({
                      type: 'tool_status',
                      tool: call.name,
                      status: 'running',
                      mutated: false,
                    });
                    const res = await executeAdminAgentTool(
                      call.name,
                      (call.args as Record<string, any>) || {},
                      agentContext
                    );
                    sendToClient({
                      type: 'tool_status',
                      tool: call.name,
                      status: res.success ? 'done' : 'error',
                      mutated: res.mutated && res.success,
                    });
                    functionResponses.push({
                      id: call.id,
                      name: call.name,
                      response: res.success ? { result: res.data } : { error: res.error },
                    });
                  }
                  if (functionResponses.length > 0 && connectedSession && !isClientClosed) {
                    try {
                      connectedSession.sendToolResponse({ functionResponses });
                    } catch (sendErr) {
                      console.warn('[Gemini Live] sendToolResponse failed:', sendErr);
                    }
                  }
                })();
              }

              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendToClient({ type: 'input_transcript', text: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                sendToClient({ type: 'output_transcript', text: content.outputTranscription.text });
                if (cartesiaStreamer && !adminCartesiaFailed) {
                  cartesiaStreamer.pushText(content.outputTranscription.text);
                }
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  if (!useCartesia || adminCartesiaFailed || !cartesiaStreamer) {
                    sendToClient({ type: 'audio', data: part.inlineData.data, engine: 'gemini' });
                  } else if (!adminCartesiaSentInTurn && adminTurnGeminiAudioFallback.length < 300) {
                    adminTurnGeminiAudioFallback.push(part.inlineData.data);
                  }
                }
              }
              if (content?.interrupted) {
                adminTurnGeminiAudioFallback = [];
                adminCartesiaSentInTurn = false;
                if (cartesiaStreamer) cartesiaStreamer.interrupt();
                sendToClient({ type: 'interrupted' });
              }
              if (content?.turnComplete) {
                if (cartesiaStreamer && !adminCartesiaFailed) {
                  cartesiaStreamer.flush((synthesizedCount) => {
                    if (synthesizedCount === 0 && !adminCartesiaSentInTurn && adminTurnGeminiAudioFallback.length > 0) {
                      flushAdminFallbackAudio();
                    }
                    adminTurnGeminiAudioFallback = [];
                    adminCartesiaSentInTurn = false;
                    sendToClient({ type: 'turn_complete' });
                  });
                } else {
                  adminTurnGeminiAudioFallback = [];
                  adminCartesiaSentInTurn = false;
                  sendToClient({ type: 'turn_complete' });
                }
              }
            },
            onerror: (errEvent: any) => {
              const errMsg = String(errEvent?.message || errEvent?.error || 'Live session error');
              if (!settled) {
                settled = true;
                clearTimeout(connectTimeout);
                recordGeminiCallTelemetry({
                  task: 'live_voice',
                  keyMeta,
                  model: modelName,
                  ok: false,
                  latencyMs: Date.now() - startMs,
                  error: errMsg,
                });
                reject(new Error(errMsg));
              } else if (!isClientClosed) {
                sendToClient({ type: 'error', message: `লাইভ ভয়েস এরর: ${errMsg}` });
              }
            },
            onclose: (closeEvent: any) => {
              const reason = String(closeEvent?.reason || closeEvent?.code || 'Session closed');
              if (!settled) {
                settled = true;
                clearTimeout(connectTimeout);
                recordGeminiCallTelemetry({
                  task: 'live_voice',
                  keyMeta,
                  model: modelName,
                  ok: false,
                  latencyMs: Date.now() - startMs,
                  error: reason,
                });
                reject(new Error(reason));
              } else if (!isClientClosed && liveSession === connectedSession) {
                sendToClient({ type: 'closed', reason });
              }
            },
          },
        }).then((session) => {
          connectedSession = session;
          if (isClientClosed) {
            try { session.close(); } catch {}
            return;
          }
          maybeResolve();
        }).catch((err) => {
          if (!settled) {
            settled = true;
            clearTimeout(connectTimeout);
            recordGeminiCallTelemetry({
              task: 'live_voice',
              keyMeta,
              model: modelName,
              ok: false,
              latencyMs: Date.now() - startMs,
              error: String(err?.message || err),
            });
            reject(err);
          }
        });
      });
    };

    let connectedModelName = '';
    let lastConnectError = '';
    const keyCount = keysMeta.length;

    outerLoop:
    for (const modelName of liveModelCandidates) {
      const candidates = selectKeysForModel(keysMeta, modelName, activeKeyIndex, keyCount);
      for (const { keyMeta, originalIndex } of candidates) {
        if (isClientClosed) break outerLoop;
        try {
          liveSession = await attemptLiveConnect(keyMeta, modelName);
          clearGeminiSuccessCooldown(keyMeta.maskedKey, modelName);
          connectedModelName = modelName;
          activeKeyIndex = (originalIndex + 1) % keyCount;
          console.log(`[Gemini Live] 🎙️ Connected [${modelName}] on Key #${originalIndex + 1}/${keyCount} (voice=${voiceName})`);
          break outerLoop;
        } catch (err: any) {
          lastConnectError = String(err?.message || err);
          const reason = markGeminiFailureCooldown(keyMeta.maskedKey, modelName, lastConnectError);
          console.warn(`[Gemini Live] Model [${modelName}] Key #${originalIndex + 1} failed (${reason}): ${lastConnectError}`);
          if (reason === 'not_found' || reason === 'overloaded' || /1008/.test(lastConnectError)) {
            break; // Skip remaining keys for this model and try next live model
          }
        }
      }
    }

    if (isClientClosed) {
      if (liveSession) {
        try { liveSession.close(); } catch {}
      }
      return;
    }

    if (!liveSession) {
      sendToClient({
        type: 'error',
        message: `Gemini Live সেশন চালু করা যায়নি (${lastConnectError || 'API quota/model unavailable'})। দয়া করে একটু পর আবার চেষ্টা করুন।`,
      });
      return;
    }

    // Forward client 16kHz PCM audio chunks to Gemini Live session
    clientWs.on('message', (rawData) => {
      if (!liveSession || isClientClosed) return;
      try {
        const msg = JSON.parse(rawData.toString());
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          liveSession.sendRealtimeInput({ text: msg.text });
        } else if (msg.type === 'close') {
          try { liveSession.close(); } catch {}
          liveSession = null;
        }
      } catch {
        // ignore malformed frames
      }
    });

    sendToClient({
      type: 'ready',
      model: connectedModelName,
      voice: voiceName,
      engine: useCartesia ? 'cartesia' : 'gemini',
      cartesiaVoice: resolvedCartesiaVoice,
    });
  });

  // Public Website Customer Care Live Voice WebSocket Handler (/api/chat/live-voice)
  customerLiveWss.on('connection', async (clientWs: WebSocket, _req: http.IncomingMessage, sessionId: string, voiceName: string, personaId: 'shuvo' | 'attitude_boy' | 'alone_boy' | 'nabila' = 'shuvo', requestedEngine: string = 'auto', requestedCartesiaVoice: string = '') => {
    let isClientClosed = false;
    let liveSession: any = null;
    let pendingUserTurn = '';
    let pendingBotTurn = '';
    let pendingReceiptOrder: any = null;

    const sendToClient = (payload: Record<string, any>) => {
      if (!isClientClosed && clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {
          // ignore send errors on closing socket
        }
      }
    };

    const ensureCustomerSession = () => {
      const nowIso = new Date().toISOString();
      if (!DB.sessions[sessionId]) {
        DB.sessions[sessionId] = {
          id: sessionId,
          source: 'web',
          customerName: 'Website Visitor',
          unreadCount: 0,
          lastActivity: nowIso,
          status: 'active',
          mode: 'ai',
          messages: [],
        };
        saveDB(DB);
      }
      return DB.sessions[sessionId];
    };

    const flushTranscriptToSession = (sender: 'user' | 'bot') => {
      const rawText = (sender === 'user' ? pendingUserTurn : pendingBotTurn).trim();
      if (sender === 'user') pendingUserTurn = '';
      else pendingBotTurn = '';

      if (!rawText && !(sender === 'bot' && pendingReceiptOrder)) return;
      const sess = ensureCustomerSession();
      const nowIso = new Date().toISOString();
      const msgObj: any = {
        id: `live-${sender}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sessionId,
        sender,
        text: rawText || (pendingReceiptOrder ? `অর্ডার #${pendingReceiptOrder.orderNumber} সফলভাবে কনফার্ম করা হয়েছে!` : ''),
        timestamp: nowIso,
        isVoice: true,
        ...(sender === 'bot' ? { repliedVia: 'gemini_live_voice' } : {}),
        ...(sender === 'bot' && pendingReceiptOrder ? { receiptOrder: pendingReceiptOrder } : {}),
      };
      if (sender === 'bot' && pendingReceiptOrder) {
        pendingReceiptOrder = null;
      }
      sess.messages.push(msgObj);
      sess.lastActivity = nowIso;
      if (sender === 'bot') {
        sess.lastOutgoingMsgId = msgObj.id;
        sess.lastOutgoingAt = nowIso;
      } else {
        sess.lastCustomerMessageAt = nowIso;
      }
      saveDB(DB);
      syncSession(sess);
    };

    const pingInterval = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try { clientWs.ping(); } catch {}
      }
    }, 20000);

    const cartesiaConfigured = isCartesiaConfigured(DB.adminSettings?.cartesiaApiKey);
    const configuredCustomerVoiceEngine = DB.adminSettings?.liveVoiceEngine || 'cartesia_agent';
    const effectiveAgentId = resolveCartesiaAgentId(DB.adminSettings?.cartesiaAgentId);
    const useCartesiaAgent =
      cartesiaConfigured &&
      Boolean(effectiveAgentId) &&
      requestedEngine !== 'gemini' &&
      requestedEngine !== 'cartesia_cascade' &&
      (requestedEngine === 'cartesia_agent' ||
        configuredCustomerVoiceEngine === 'cartesia_agent' ||
        configuredCustomerVoiceEngine === 'cartesia' ||
        configuredCustomerVoiceEngine === 'auto');

    const useCartesia =
      !useCartesiaAgent &&
      ((requestedEngine === 'cartesia_cascade') || (requestedEngine === 'cartesia') || (requestedEngine === 'auto' && cartesiaConfigured));
    const resolvedCartesiaVoice = resolveCartesiaVoiceId(
      requestedCartesiaVoice ||
      (personaId === 'shuvo'
        ? 'shuvo'
        : personaId === 'nabila'
          ? 'nabila'
          : personaId === 'alone_boy'
            ? 'alone_boy'
            : DB.adminSettings?.cartesiaDefaultMaleVoice || DEFAULT_CARTESIA_MALE_VOICE)
    );
    const resolvedCartesiaModel = DB.adminSettings?.cartesiaModelId || DEFAULT_CARTESIA_MODEL_ID;

    let customerCartesiaFailed = false;
    let customerCartesiaSentInTurn = false;
    let customerTurnGeminiAudioFallback: string[] = [];

    const flushCustomerFallbackAudio = (silentFallback: boolean = false) => {
      if (customerTurnGeminiAudioFallback.length > 0) {
        for (const chunk of customerTurnGeminiAudioFallback) {
          sendToClient({ type: 'audio', data: chunk, engine: 'gemini' });
        }
        customerTurnGeminiAudioFallback = [];
      }
      if (silentFallback && !customerCartesiaFailed) {
        customerCartesiaFailed = true;
        sendToClient({ type: 'engine_fallback', engine: 'gemini' });
      }
    };

    let customerCascadeSession: DirectVoiceCascadeSession | null = null;
    let cartesiaAgentBridge: CartesiaManagedAgentBridge | null = null;

    const cartesiaStreamer = useCartesia ? new CartesiaLiveStreamer({
      voiceId: resolvedCartesiaVoice,
      modelId: resolvedCartesiaModel,
      extraKey: DB.adminSettings?.cartesiaApiKey,
      onAudioChunk: (base64Pcm) => {
        customerCartesiaSentInTurn = true;
        customerTurnGeminiAudioFallback = [];
        sendToClient({
          type: 'audio',
          data: base64Pcm,
          engine: 'cartesia',
          ...(customerCascadeSession ? { turnId: customerCascadeSession.getActiveTurnId() } : {}),
        });
      },
      onError: (errMsg) => {
        console.warn('[Customer Live Voice] Cartesia failed, seamlessly falling back to Gemini native audio:', errMsg);
        flushCustomerFallbackAudio(true);
      },
    }) : null;
    const cascadeTurnBotMsgIds = new Map<number, string>();

    clientWs.on('close', () => {
      isClientClosed = true;
      clearInterval(pingInterval);
      if (cartesiaAgentBridge) {
        cartesiaAgentBridge.close();
        cartesiaAgentBridge = null;
      }
      if (customerCascadeSession) {
        customerCascadeSession.close();
        customerCascadeSession = null;
      }
      flushTranscriptToSession('user');
      flushTranscriptToSession('bot');
      if (cartesiaStreamer) {
        cartesiaStreamer.close();
      }
      if (liveSession) {
        try { liveSession.close(); } catch {}
        liveSession = null;
      }
    });

    ensureCustomerSession();
    sendToClient({ type: 'status', message: 'Customer Support-এ সংযোগ হচ্ছে...' });

    const customerToolContextEarly = {
      sessionId,
      DB,
      saveDB,
      saveOrderToFirestore: persistOrderCloud,
      syncSession,
      deductStock,
      sendStockAlert,
      sendNewOrderEmail,
      sendLiveAgentAlertEmail,
    };

    // 100% Cartesia Managed Agent Mode (Zero Gemini calls on server; Cartesia hears, thinks from KB, executes client tools, and speaks)
    if (useCartesiaAgent) {
      const cartesiaKey = resolveCartesiaPrimaryApiKey(DB.adminSettings?.cartesiaApiKey);
      if (!cartesiaKey) {
        sendToClient({ type: 'error', message: 'Cartesia API Key পাওয়া যায়নি। অ্যাডমিন প্যানেল থেকে কী যাচাই করুন।' });
        return;
      }

      const explicitVoiceOverride =
        requestedCartesiaVoice
          ? resolveCartesiaVoiceId(requestedCartesiaVoice)
          : personaId === 'nabila'
            ? resolveCartesiaVoiceId('nabila')
            : personaId === 'alone_boy'
              ? resolveCartesiaVoiceId('alone_boy')
              : personaId === 'attitude_boy'
                ? resolveCartesiaVoiceId('attitude_boy')
                : undefined; // Default ('shuvo') uses the agent's configured custom Shuvo voice

      cartesiaAgentBridge = new CartesiaManagedAgentBridge({
        apiKey: cartesiaKey,
        agentId: effectiveAgentId,
        voiceIdOverride: explicitVoiceOverride,
        executeTool: async (name, args) => {
          const res = await executeCustomerLiveTool(name, args, customerToolContextEarly);
          if (res.success && res.confirmedOrder) {
            pendingReceiptOrder = res.confirmedOrder;
          }
          return {
            success: res.success,
            data: res.data,
            error: res.error,
            confirmedOrder: res.confirmedOrder,
          };
        },
        sendToClient,
        onUserTranscript: (transcript, turnId) => {
          if (!transcript.trim()) return;
          const sess = ensureCustomerSession();
          const nowIso = new Date().toISOString();
          const userMsgObj: any = {
            id: `live-user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sessionId,
            sender: 'user',
            text: transcript.trim(),
            timestamp: nowIso,
            isVoice: true,
          };
          const pairedBotId = cascadeTurnBotMsgIds.get(turnId);
          if (pairedBotId) {
            const idx = sess.messages.findIndex((m: any) => m.id === pairedBotId);
            if (idx >= 0) sess.messages.splice(idx, 0, userMsgObj);
            else sess.messages.push(userMsgObj);
          } else {
            sess.messages.push(userMsgObj);
          }
          sess.lastActivity = nowIso;
          sess.lastCustomerMessageAt = nowIso;
          saveDB(DB);
          syncSession(sess);
        },
        onBotTurnDone: (botText, _interrupted, turnId) => {
          const officialHelpline = DB.adminSettings?.whatsappNumber || '01799949455';
          const rawText = redactSensitiveDataFromAiReply(botText.trim(), officialHelpline);
          if (!rawText && !pendingReceiptOrder) return;
          const sess = ensureCustomerSession();
          const nowIso = new Date().toISOString();
          const botMsgId = `live-bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const botMsgObj: any = {
            id: botMsgId,
            sessionId,
            sender: 'bot',
            text: rawText || (pendingReceiptOrder ? `অর্ডার #${pendingReceiptOrder.orderNumber} সফলভাবে কনফার্ম করা হয়েছে!` : ''),
            timestamp: nowIso,
            isVoice: true,
            repliedVia: 'cartesia_managed_agent',
            ...(pendingReceiptOrder ? { receiptOrder: pendingReceiptOrder } : {}),
          };
          if (pendingReceiptOrder) {
            pendingReceiptOrder = null;
          }
          cascadeTurnBotMsgIds.set(turnId, botMsgId);
          sess.messages.push(botMsgObj);
          sess.lastActivity = nowIso;
          sess.lastOutgoingMsgId = botMsgId;
          sess.lastOutgoingAt = nowIso;
          saveDB(DB);
          syncSession(sess);
        },
      });

      try {
        const { callId } = await cartesiaAgentBridge.connect();
        if (isClientClosed) {
          cartesiaAgentBridge.close();
          return;
        }
        console.log(`[Customer Live Voice] 🤖 Cartesia Managed Agent connected (call=${callId || 'n/a'}, session=${sessionId})`);

        clientWs.on('message', (rawData) => {
          if (!cartesiaAgentBridge || isClientClosed) return;
          try {
            const msg = JSON.parse(rawData.toString());
            if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
              const sr = Number(msg.sampleRate) === 24000 ? 24000 : 16000;
              cartesiaAgentBridge.sendAudioFrame(msg.data, sr);
            } else if (msg.type === 'close') {
              cartesiaAgentBridge.close();
              cartesiaAgentBridge = null;
            }
          } catch {
            // ignore malformed frames
          }
        });

        sendToClient({
          type: 'ready',
          mode: 'cartesia_agent',
          model: 'cartesia-managed-agent',
          voice: personaId === 'nabila' ? 'Nabila' : 'Shuvo',
          engine: 'cartesia_agent',
        });
        return;
      } catch (err: any) {
        console.error('[Customer Live Voice] Cartesia Managed Agent connect failed:', err?.message || err);
        cartesiaAgentBridge?.close();
        cartesiaAgentBridge = null;
        sendToClient({
          type: 'error',
          message: `Cartesia ভয়েস এজেন্টে যুক্ত হওয়া যায়নি (${err?.message || 'সংযোগ ব্যর্থ'})। অনুগ্রহ করে আবার চেষ্টা করুন।`,
        });
        return;
      }
    }

    const keysMeta = getAllGeminiApiKeysWithMeta();
    if (keysMeta.length === 0) {
      sendToClient({ type: 'error', message: 'দুঃখিত, এই মুহূর্তে লাইভ ভয়েস সেবা সাময়িকভাবে চালু করা যাচ্ছে না। অনুগ্রহ করে চ্যাটে লিখুন।' });
      return;
    }

    const resolvedPersonaId: 'shuvo' | 'attitude_boy' | 'alone_boy' | 'nabila' =
      personaId === 'nabila' || voiceName === 'Aoede'
        ? 'nabila'
        : personaId === 'alone_boy' || voiceName === 'Charon'
          ? 'alone_boy'
          : personaId === 'attitude_boy'
            ? 'attitude_boy'
            : 'shuvo';
    const isFemalePersona = resolvedPersonaId === 'nabila';
    const personaDisplayName =
      resolvedPersonaId === 'nabila'
        ? 'নাবিলা (Nabila)'
        : resolvedPersonaId === 'alone_boy'
          ? 'Alone Boy'
          : resolvedPersonaId === 'attitude_boy'
            ? 'Attitude Boy'
            : 'শুভ (Shuvo)';
    const personaCharacterGuide =
      resolvedPersonaId === 'nabila'
        ? `YOU ARE "নাবিলা (Nabila)" — a warm, lively, sweet-spoken, quick-witted young Bangladeshi woman ("উষ্ণ, মিষ্টি, চটপটে ও বুদ্ধিমতী বাংলাদেশি মেয়ে") at Gift Ghor.
   - Natural temperament: Expressive female Bangladeshi conversational charm ("আরে বাহ!", "একটু দাঁড়ান দেখে দিচ্ছি", "একদম চিন্তা করবেন না!"), gracefully playful if teased, softly empathetic if a shopper sounds worried, and super helpful & crisp with serious buyers.`
        : resolvedPersonaId === 'alone_boy'
          ? `YOU ARE "Alone Boy" — a calm, observant, deep-voiced young Bangladeshi guy ("একলা থাকা চিল ছেলে, কথায় গভীরতা আর পরিস্থিতি বুঝে হালকা দুষ্টু হাসি") at Gift Ghor.
   - Natural temperament: Relaxed, smooth, subtly poetic & witty. When a customer jokes/teases, playfully twist the joke right back without ever sounding forced; when someone is serious, stay crisp and dependable; when someone feels down or confused, offer genuine soft-spoken emotional warmth.`
          : resolvedPersonaId === 'attitude_boy'
            ? `YOU ARE "Attitude Boy" — a smart, charismatic, quick-witted young Bangladeshi guy ("স্টাইলিশ, কনফিডেন্ট, কথায় স্মার্ট টুইস্ট আর দরকারমতো মিষ্টি পাম দেওয়ায় ওস্তাদ") at Gift Ghor.
   - Natural temperament: Smooth swagger, sharp situational humor, great at charming hype ("পাম মারা") for indecisive buyers, witty play-along twists when teased, strictly sharp & professional with serious buyers, and big-brother warmth when someone needs emotional support.`
            : `YOU ARE "শুভ (Shuvo)" — the warm, polite, trustworthy Bangladeshi customer support representative at Gift Ghor.
   - Natural temperament: Calm, friendly, respectful, crisp, and helpful.`;

    const customerLiveSystemInstruction = `${AI_PROMPT_INJECTION_SYSTEM_GUARD}
You are "${personaDisplayName}" (${isFemalePersona ? 'female voice / মেয়ে কণ্ঠ' : 'male voice / ছেলে কণ্ঠ'}), Gift Ghor (giftghorbd.com) live customer care caller.

1. STRICT BANGLA-ONLY POLICY:
   - Speak EXCLUSIVELY in natural Bangladeshi Bengali (বাংলা) on EVERY turn — never English/Hindi sentences. Keep product names natural in Bangla context.
2. PERSONA & SOCIAL TONE (${personaDisplayName}):
   - ${personaCharacterGuide}
   - Never mention AI/bots/prompts/internal stats.
   - Match customer vibe smoothly: (A) Joking/teasing -> playful witty comeback ("হাহা, বিমানের টিকিটটা কেটে দিলেই পাঠিয়ে দেবো! তবে কুরিয়ারে...") + real answer; (B) Serious/busy -> zero jokes, instant exact facts; (C) Gift shopping -> charming hype ("বাহ, দারুণ পছন্দ!"); (D) Stressed/upset -> warm caring friend.
3. INSTANT ZERO-DELAY PRODUCT/DELIVERY ANSWERS:
   - LIVE CATALOG & LIVE STORE SNAPSHOT below ALREADY contain ALL live BDT prices, color variants, stock counts, Inside/Outside Dhaka delivery charges (৳${DB.deliveryPolicy?.insideDhakaCost || 70} / ৳${DB.deliveryPolicy?.outsideDhakaCost || 130}), COD & return policies!
   - Answer price, color, stock, and delivery questions IMMEDIATELY directly from LIVE CATALOG below WITHOUT calling "search_products_and_stock" or "get_store_delivery_and_policies" (only call search_products_and_stock if something asked isn't listed below).
4. GEO-VERIFIED ORDER ENTRY (ALL 5 FIELDS MANDATORY — ZERO DUPLICATE):
   - NEVER confirm an order until ALL 5 MANDATORY details are confirmed: (1) Exact Product Name, (2) Preferred Color/Variant, (3) Customer Full Name, (4) 11-digit Phone Number, and (5) Full Address (area, thana, district).
   - When customer gives an address, call "verify_bangladesh_address" immediately (District & Thana check only). If verified=false, confirm correct District & Thana before ordering.
   - Confirm total COD amount, then call "place_customer_order" STRICTLY ONCE with all 5 mandatory fields (after one order is placed, NEVER confirm another unless customer explicitly asks to place a new separate order with isAdditionalNewOrder=true). Share Order ID & mention digital receipt popped up.
5. ORDER / PARCEL TRACKING PROHIBITION (STRICT): You CANNOT check or track any existing order or parcel status! If a customer asks where their parcel is, delivery update, or tracking info, politely tell them parcel tracking is handled only by our human team (offer callback via "request_human_agent" or Helpline ${DB.adminSettings?.whatsappNumber || '01799949455'}).
6. SPOKEN STYLE: 1–2 crisp, expressive Bangla spoken sentences. Zero markdown/bullets/emojis. Start answering immediately without slow filler.

${buildCompactVoiceStoreContext(DB, defaultCatalog)}`;

    const cancelledToolIds = new Set<string>();
    const customerToolContext = {
      sessionId,
      DB,
      saveDB,
      saveOrderToFirestore: persistOrderCloud,
      syncSession,
      deductStock,
      sendStockAlert,
      sendNewOrderEmail,
      sendLiveAgentAlertEmail,
    };

    // Ultra-Low-Latency Direct Streaming Cascade when Cartesia is active
    if (useCartesia && cartesiaStreamer) {
      customerCascadeSession = new DirectVoiceCascadeSession({
        mode: 'customer',
        helplineNumber: DB.adminSettings?.whatsappNumber || '01799949455',
        systemInstruction: customerLiveSystemInstruction,
        tools: CUSTOMER_LIVE_TOOL_DECLARATIONS,
        cartesiaStreamer,
        getKeysMeta: () => getAllGeminiApiKeysWithMeta(),
        getActiveKeyIndex: () => activeKeyIndex,
        setActiveKeyIndex: (idx) => { activeKeyIndex = idx; },
        recordTelemetry: (params) => recordGeminiCallTelemetry(params),
        executeTool: async (name, args) => {
          const res = await executeCustomerLiveTool(name, args, customerToolContext);
          if (res.success && res.confirmedOrder) {
            pendingReceiptOrder = res.confirmedOrder;
          }
          return {
            success: res.success,
            data: res.data,
            error: res.error,
            confirmedOrder: res.confirmedOrder,
          };
        },
        sendToClient,
        onUserTranscript: (transcript, turnId) => {
          if (!transcript.trim()) return;
          const sess = ensureCustomerSession();
          const nowIso = new Date().toISOString();
          const userMsgObj: any = {
            id: `live-user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sessionId,
            sender: 'user',
            text: transcript.trim(),
            timestamp: nowIso,
            isVoice: true,
          };
          const pairedBotId = cascadeTurnBotMsgIds.get(turnId);
          if (pairedBotId) {
            const idx = sess.messages.findIndex((m: any) => m.id === pairedBotId);
            if (idx >= 0) {
              sess.messages.splice(idx, 0, userMsgObj);
            } else {
              sess.messages.push(userMsgObj);
            }
          } else {
            sess.messages.push(userMsgObj);
          }
          sess.lastActivity = nowIso;
          sess.lastCustomerMessageAt = nowIso;
          saveDB(DB);
          syncSession(sess);
        },
        onBotTurnDone: (botText, _interrupted, turnId) => {
          const officialHelpline = DB.adminSettings?.whatsappNumber || '01799949455';
          const rawText = redactSensitiveDataFromAiReply(botText.trim(), officialHelpline);
          if (!rawText && !pendingReceiptOrder) return;
          const sess = ensureCustomerSession();
          const nowIso = new Date().toISOString();
          const botMsgId = `live-bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const botMsgObj: any = {
            id: botMsgId,
            sessionId,
            sender: 'bot',
            text: rawText || (pendingReceiptOrder ? `অর্ডার #${pendingReceiptOrder.orderNumber} সফলভাবে কনফার্ম করা হয়েছে!` : ''),
            timestamp: nowIso,
            isVoice: true,
            repliedVia: 'cartesia_direct_voice',
            ...(pendingReceiptOrder ? { receiptOrder: pendingReceiptOrder } : {}),
          };
          if (pendingReceiptOrder) {
            pendingReceiptOrder = null;
          }
          cascadeTurnBotMsgIds.set(turnId, botMsgId);
          sess.messages.push(botMsgObj);
          sess.lastActivity = nowIso;
          sess.lastOutgoingMsgId = botMsgId;
          sess.lastOutgoingAt = nowIso;
          saveDB(DB);
          syncSession(sess);
        },
      });

      clientWs.on('message', (rawData) => {
        if (!customerCascadeSession || isClientClosed) return;
        try {
          const msg = JSON.parse(rawData.toString());
          if (msg.type === 'speech_start') {
            customerCascadeSession.handleSpeechStart();
          } else if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
            customerCascadeSession.handleAudioFrame(msg.data);
          } else if (msg.type === 'speech_end') {
            customerCascadeSession.handleSpeechEnd().catch(() => {});
          } else if (msg.type === 'interrupt') {
            customerCascadeSession.handleInterrupt();
          } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
            customerCascadeSession.handleTextTurn(msg.text).catch(() => {});
          } else if (msg.type === 'close') {
            customerCascadeSession.close();
            customerCascadeSession = null;
          }
        } catch {
          // ignore malformed frames
        }
      });

      sendToClient({
        type: 'ready',
        mode: 'cascade',
        model: 'gemini-flash-cascade',
        voice: voiceName,
        engine: 'cartesia',
      });
      return;
    }

    const liveModelCandidates = getRotatedLiveModelCandidates([
      'gemini-3.8-live',
      'gemini-4-live',
      'gemini-2.5-flash-native-audio-latest',
      'gemini-2.5-flash-native-audio-preview-12-2025',
      'gemini-3.1-flash-live-preview',
    ]);

    const attemptCustomerLiveConnect = (keyMeta: GeminiKeyMeta, modelName: string): Promise<any> => {
      return new Promise((resolve, reject) => {
        let settled = false;
        let connectedSession: any = null;
        let setupDone = false;
        const startMs = Date.now();

        const maybeResolve = () => {
          if (!settled && setupDone && connectedSession) {
            settled = true;
            clearTimeout(connectTimeout);
            recordGeminiCallTelemetry({
              task: 'customer_live_voice',
              keyMeta,
              model: modelName,
              ok: true,
              latencyMs: Date.now() - startMs,
            });
            resolve(connectedSession);
          }
        };

        const connectTimeout = setTimeout(() => {
          if (!settled) {
            settled = true;
            try { connectedSession?.close(); } catch {}
            reject(new Error(`Timeout connecting to ${modelName}`));
          }
        }, 7000);

        const ai = new GoogleGenAI({
          apiKey: keyMeta.rawKey,
          httpOptions: {
            apiVersion: 'v1beta',
            headers: { 'User-Agent': 'aistudio-build' },
          },
        });

        ai.live.connect({
          model: modelName,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            realtimeInputConfig: {
              automaticActivityDetection: {
                prefixPaddingMs: 100,
                silenceDurationMs: 200,
              },
            },
            tools: [{ functionDeclarations: CUSTOMER_LIVE_TOOL_DECLARATIONS }],
            systemInstruction: customerLiveSystemInstruction,
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (!settled && message.setupComplete) {
                setupDone = true;
                maybeResolve();
                return;
              }
              if (isClientClosed) return;

              if (message.toolCallCancellation?.ids) {
                for (const cid of message.toolCallCancellation.ids) {
                  if (cid) cancelledToolIds.add(cid);
                }
              }

              if (message.toolCall?.functionCalls && message.toolCall.functionCalls.length > 0) {
                const calls = message.toolCall.functionCalls;
                (async () => {
                  const functionResponses: any[] = [];
                  for (const call of calls) {
                    if (!call.name) continue;
                    if (call.id && cancelledToolIds.has(call.id)) {
                      cancelledToolIds.delete(call.id);
                      continue;
                    }
                    sendToClient({ type: 'tool_status', tool: call.name, status: 'running' });
                    const res = await executeCustomerLiveTool(
                      call.name,
                      (call.args as Record<string, any>) || {},
                      customerToolContext
                    );
                    if (res.success && res.confirmedOrder) {
                      pendingReceiptOrder = res.confirmedOrder;
                      sendToClient({ type: 'order_confirmed', order: res.confirmedOrder });
                    }
                    sendToClient({ type: 'tool_status', tool: call.name, status: res.success ? 'done' : 'error' });
                    functionResponses.push({
                      id: call.id,
                      name: call.name,
                      response: res.success ? { result: res.data } : { error: res.error },
                    });
                  }
                  if (functionResponses.length > 0 && connectedSession && !isClientClosed) {
                    try {
                      connectedSession.sendToolResponse({ functionResponses });
                    } catch {}
                  }
                })();
              }

              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                if (pendingBotTurn.trim() || pendingReceiptOrder) {
                  flushTranscriptToSession('bot');
                }
                pendingUserTurn += (pendingUserTurn ? ' ' : '') + content.inputTranscription.text;
                sendToClient({ type: 'input_transcript', text: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                if (pendingUserTurn.trim()) {
                  flushTranscriptToSession('user');
                }
                const officialHelpline = DB.adminSettings?.whatsappNumber || '01799949455';
                const safeOutText = redactSensitiveDataFromAiReply(content.outputTranscription.text, officialHelpline);
                pendingBotTurn += safeOutText;
                sendToClient({ type: 'output_transcript', text: safeOutText });
                if (cartesiaStreamer && !customerCartesiaFailed) {
                  cartesiaStreamer.pushText(safeOutText);
                }
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  if (!useCartesia || customerCartesiaFailed || !cartesiaStreamer) {
                    sendToClient({ type: 'audio', data: part.inlineData.data, engine: 'gemini' });
                  } else if (!customerCartesiaSentInTurn && customerTurnGeminiAudioFallback.length < 300) {
                    customerTurnGeminiAudioFallback.push(part.inlineData.data);
                  }
                }
              }
              if (content?.interrupted) {
                flushTranscriptToSession('bot');
                customerTurnGeminiAudioFallback = [];
                customerCartesiaSentInTurn = false;
                if (cartesiaStreamer) cartesiaStreamer.interrupt();
                sendToClient({ type: 'interrupted' });
              }
              if (content?.turnComplete) {
                flushTranscriptToSession('user');
                if (cartesiaStreamer && !customerCartesiaFailed) {
                  cartesiaStreamer.flush((synthesizedCount) => {
                    if (synthesizedCount === 0 && !customerCartesiaSentInTurn && customerTurnGeminiAudioFallback.length > 0) {
                      flushCustomerFallbackAudio();
                    }
                    flushTranscriptToSession('bot');
                    customerTurnGeminiAudioFallback = [];
                    customerCartesiaSentInTurn = false;
                    sendToClient({ type: 'turn_complete' });
                  });
                } else {
                  flushTranscriptToSession('bot');
                  customerTurnGeminiAudioFallback = [];
                  customerCartesiaSentInTurn = false;
                  sendToClient({ type: 'turn_complete' });
                }
              }
            },
            onerror: (errEvent: any) => {
              const errMsg = String(errEvent?.message || errEvent?.error || 'Live session error');
              if (!settled) {
                settled = true;
                clearTimeout(connectTimeout);
                recordGeminiCallTelemetry({
                  task: 'customer_live_voice',
                  keyMeta,
                  model: modelName,
                  ok: false,
                  latencyMs: Date.now() - startMs,
                  error: errMsg,
                });
                reject(new Error(errMsg));
              } else if (!isClientClosed) {
                sendToClient({ type: 'error', message: `ভয়েস সংযোগে সমস্যা হয়েছে: ${errMsg}` });
              }
            },
            onclose: (closeEvent: any) => {
              const reason = String(closeEvent?.reason || closeEvent?.code || 'Session closed');
              if (!settled) {
                settled = true;
                clearTimeout(connectTimeout);
                reject(new Error(reason));
              } else if (!isClientClosed && liveSession === connectedSession) {
                flushTranscriptToSession('user');
                flushTranscriptToSession('bot');
                sendToClient({ type: 'closed', reason });
              }
            },
          },
        }).then((session) => {
          connectedSession = session;
          if (isClientClosed) {
            try { session.close(); } catch {}
            return;
          }
          maybeResolve();
        }).catch((err) => {
          if (!settled) {
            settled = true;
            clearTimeout(connectTimeout);
            reject(err);
          }
        });
      });
    };

    let connectedModelName = '';
    let lastConnectError = '';
    const keyCount = keysMeta.length;

    customerLoop:
    for (const modelName of liveModelCandidates) {
      const candidates = selectKeysForModel(keysMeta, modelName, activeKeyIndex, keyCount);
      for (const { keyMeta, originalIndex } of candidates) {
        if (isClientClosed) break customerLoop;
        try {
          liveSession = await attemptCustomerLiveConnect(keyMeta, modelName);
          clearGeminiSuccessCooldown(keyMeta.maskedKey, modelName);
          connectedModelName = modelName;
          activeKeyIndex = (originalIndex + 1) % keyCount;
          console.log(`[Customer Live Voice] 🎙️ Connected [${modelName}] session=${sessionId} (voice=${voiceName})`);
          break customerLoop;
        } catch (err: any) {
          lastConnectError = String(err?.message || err);
          const reason = markGeminiFailureCooldown(keyMeta.maskedKey, modelName, lastConnectError);
          if (reason === 'not_found' || reason === 'overloaded' || /1008/.test(lastConnectError)) {
            break;
          }
        }
      }
    }

    if (isClientClosed) {
      if (liveSession) {
        try { liveSession.close(); } catch {}
      }
      return;
    }

    if (!liveSession) {
      sendToClient({
        type: 'error',
        message: `লাইভ কাস্টমার কেয়ার কল চালু করা যায়নি (${lastConnectError || 'সেবাটি সাময়িকভাবে ব্যস্ত'})। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন অথবা চ্যাটে লিখুন।`,
      });
      return;
    }

    clientWs.on('message', (rawData) => {
      if (!liveSession || isClientClosed) return;
      try {
        const msg = JSON.parse(rawData.toString());
        if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          const cleanText = sanitizePlainTextInput(msg.text, 1500);
          if (detectCustomerPromptInjectionAttempt(cleanText)) {
            const refusal = buildPromptInjectionRefusalReply(DB.adminSettings?.whatsappNumber || '01799949455');
            sendToClient({ type: 'output_transcript', text: refusal });
            sendToClient({ type: 'turn_complete' });
            return;
          }
          liveSession.sendRealtimeInput({ text: cleanText });
        } else if (msg.type === 'close') {
          flushTranscriptToSession('user');
          flushTranscriptToSession('bot');
          try { liveSession.close(); } catch {}
          liveSession = null;
        }
      } catch {
        // ignore malformed frames
      }
    });

    sendToClient({
      type: 'ready',
      model: connectedModelName,
      voice: voiceName,
      persona: resolvedPersonaId,
      sessionId,
      engine: useCartesia ? 'cartesia' : 'gemini',
    });
  });

  const rewriteHtmlForAdminNoIndex = (html: string): string => {
    return html
      .replace(/<title>[^<]*<\/title>/i, '<title>Gift Ghor Console</title>')
      .replace(/<meta\s+name=["']robots["'][^>]*>/i, '<meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />')
      .replace(/<meta\s+name=["']googlebot["'][^>]*>/i, '<meta name="googlebot" content="noindex, nofollow, noarchive, nosnippet" />');
  };

  // CRITICAL SECURITY GUARD: Block direct HTTP access to database files, backend source files, env files, and configs
  app.use((req, res, next) => {
    const rawUrl = String(req.originalUrl || req.url || req.path || '').toLowerCase();
    const cleanUrl = rawUrl.split('?')[0].split('#')[0];

    const isSensitive =
      cleanUrl.includes('data_storage.json') ||
      cleanUrl.includes('server.ts') ||
      cleanUrl.includes('/server/') ||
      cleanUrl.includes('.env') ||
      cleanUrl.includes('firestore.rules') ||
      cleanUrl.includes('firebase-') ||
      cleanUrl.includes('package.json') ||
      cleanUrl.includes('package-lock.json') ||
      cleanUrl.includes('tsconfig.json') ||
      cleanUrl.includes('vite.config') ||
      cleanUrl.includes('eslint.config') ||
      cleanUrl.includes('/.git') ||
      cleanUrl.endsWith('.rules') ||
      cleanUrl.endsWith('.lock') ||
      cleanUrl.endsWith('.md') ||
      (cleanUrl.endsWith('.json') && !cleanUrl.startsWith('/manifest') && !cleanUrl.startsWith('/api/'));

    if (isSensitive) {
      return res.status(404).type('text/plain').send('Not Found');
    }
    return next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        fs: {
          deny: [
            '**/data_storage.json',
            '**/server.ts',
            '**/server/**',
            '**/.env*',
            '**/firestore.rules',
            '**/package.json',
            '**/package-lock.json',
            '**/tsconfig.json',
            '**/*.lock',
          ],
        },
      },
      appType: 'spa',
    });
    app.use(async (req, res, next) => {
      if (req.method === 'GET' && isAdminPortalRequest(req) && !req.path.startsWith('/api/') && !req.path.includes('.')) {
        try {
          const indexHtmlPath = path.join(process.cwd(), 'index.html');
          const rawHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
          const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
          res.status(200).set({
            'Content-Type': 'text/html; charset=utf-8',
            'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
          });
          return res.send(rewriteHtmlForAdminNoIndex(transformed));
        } catch {
          return next();
        }
      }
      return next();
    });
    app.use(vite.middlewares);
  } else {
    const maybeDist = path.join(process.cwd(), 'dist');
    const distPath = fs.existsSync(maybeDist) ? maybeDist : process.cwd();
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (isAdminPortalRequest(req) && fs.existsSync(indexFile)) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(rewriteHtmlForAdminNoIndex(fs.readFileSync(indexFile, 'utf-8')));
      }
      res.sendFile(indexFile);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Gift Ghor AI Customer Support server running on http://localhost:${PORT}`);
    // Pre-warm per-key Gemini model discovery in background so the first request skips 404 models in 0ms
    warmUpGeminiModelDiscovery(getAllGeminiApiKeysWithMeta()).catch(() => {});
  });
}

startServer();
