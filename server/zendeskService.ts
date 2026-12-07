import crypto from 'crypto';

export interface ZendeskCredentials {
  subdomain: string;
  email: string;
  apiToken: string;
  oauthToken?: string;
}

export interface ZendeskWebhookVerifyResult {
  valid: boolean;
  reason?: string;
  method?: 'hmac_sha256' | 'bearer_token' | 'hmac_and_bearer';
}

export interface ParsedZendeskWebhookEvent {
  isPing: boolean;
  eventType: string;
  ticketId: string;
  subject: string;
  commentBody: string;
  commentId?: string;
  isPublic: boolean;
  requesterName?: string;
  requesterEmail?: string;
  requesterId?: string;
  authorId?: string;
  authorName?: string;
  authorIsStaff?: boolean;
  viaChannel?: string;
  status?: string;
  priority?: string;
  tags: string[];
}

export function extractZendeskSubdomain(raw: string | undefined): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/\.zendesk\.com$/, '');
  return cleaned.replace(/[^a-z0-9-]/g, '');
}

export function getZendeskBaseUrl(subdomain: string): string {
  const clean = extractZendeskSubdomain(subdomain);
  return `https://${clean}.zendesk.com`;
}

export function generateSecureWebhookSecret(byteLength = 24): string {
  return crypto.randomBytes(byteLength).toString('hex');
}

function buildZendeskAuthHeader(creds: ZendeskCredentials): string | null {
  if (creds.oauthToken && creds.oauthToken.trim()) {
    return `Bearer ${creds.oauthToken.trim()}`;
  }
  const email = (creds.email || '').trim();
  const apiToken = (creds.apiToken || '').trim();
  if (!email || !apiToken) return null;
  const encoded = Buffer.from(`${email}/token:${apiToken}`, 'utf8').toString('base64');
  return `Basic ${encoded}`;
}

async function zendeskRequest<T = any>(
  creds: ZendeskCredentials,
  apiPath: string,
  options: { method?: string; body?: any; timeoutMs?: number } = {}
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const subdomain = extractZendeskSubdomain(creds.subdomain);
  const authHeader = buildZendeskAuthHeader(creds);
  if (!subdomain) {
    return { ok: false, status: 400, error: 'Zendesk Subdomain is required (e.g. giftghor).' };
  }
  if (!authHeader) {
    return { ok: false, status: 400, error: 'Zendesk Agent Email and API Token are required.' };
  }

  const url = `${getZendeskBaseUrl(subdomain)}${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}`;
  const method = options.method || 'GET';
  const timeoutMs = options.timeoutMs || 12000;

  const execAttempt = async (): Promise<{ ok: boolean; status: number; data?: T; error?: string; retryAfterSec?: number }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
          ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timer);

      const text = await res.text();
      let parsed: any = undefined;
      try {
        parsed = text ? JSON.parse(text) : undefined;
      } catch {
        parsed = text;
      }

      if (res.status === 429) {
        const retryAfterHeader = res.headers.get('retry-after');
        const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) || 2 : 2;
        return {
          ok: false,
          status: 429,
          error: `Zendesk API rate limit hit (429). Retry after ${retryAfterSec}s.`,
          retryAfterSec,
        };
      }

      if (!res.ok) {
        const errMsg =
          parsed?.description ||
          parsed?.error?.message ||
          (typeof parsed?.error === 'string' ? parsed.error : '') ||
          (Array.isArray(parsed?.details?.base) ? parsed.details.base.map((d: any) => d?.description).join('; ') : '') ||
          `Zendesk API responded with HTTP ${res.status}`;
        return { ok: false, status: res.status, data: parsed, error: errMsg };
      }

      return { ok: true, status: res.status, data: parsed };
    } catch (err: any) {
      clearTimeout(timer);
      return {
        ok: false,
        status: 500,
        error: err?.name === 'AbortError' ? 'Zendesk API request timed out.' : err?.message || 'Zendesk network error',
      };
    }
  };

  const first = await execAttempt();
  if (first.status === 429 && first.retryAfterSec && first.retryAfterSec <= 5) {
    await new Promise((r) => setTimeout(r, first.retryAfterSec! * 1000));
    return execAttempt();
  }
  return first;
}

/**
 * Verify Zendesk API v2 connection (`GET /api/v2/users/me.json`)
 * Returns authenticated user ID so our webhook handler can ignore its own replies (loop prevention).
 */
export async function testZendeskConnection(creds: ZendeskCredentials): Promise<{
  success: boolean;
  subdomain: string;
  user?: { id: string; name: string; email: string; role: string };
  recentTicketCount?: number;
  error?: string;
}> {
  const subdomain = extractZendeskSubdomain(creds.subdomain);
  const meRes = await zendeskRequest<any>(creds, '/api/v2/users/me.json');
  if (!meRes.ok || !meRes.data?.user) {
    return {
      success: false,
      subdomain,
      error: meRes.error || 'Failed to authenticate with Zendesk API v2.',
    };
  }

  const u = meRes.data.user;
  if (!u.id || u.role === 'end-user') {
    return {
      success: false,
      subdomain,
      error: 'Authentication returned an end-user or invalid session. Please use an Agent/Admin API token.',
    };
  }

  let recentTicketCount = 0;
  try {
    const tkRes = await zendeskRequest<any>(creds, '/api/v2/tickets.json?per_page=1');
    if (tkRes.ok) {
      recentTicketCount = Number(tkRes.data?.count ?? (Array.isArray(tkRes.data?.tickets) ? tkRes.data.tickets.length : 0));
    }
  } catch {
    // non-fatal
  }

  return {
    success: true,
    subdomain,
    user: {
      id: String(u.id),
      name: String(u.name || creds.email),
      email: String(u.email || creds.email),
      role: String(u.role || 'agent'),
    },
    recentTicketCount,
  };
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Enforce Zendesk's Official Webhook Security Policy:
 * 1. HMAC-SHA256 Signing Secret verification (`X-Zendesk-Webhook-Signature` + `X-Zendesk-Webhook-Signature-Timestamp`):
 *    Expected signature = Base64(HMAC-SHA256(signingSecret, `${timestamp}${rawBody}`))
 *    Plus timestamp replay-attack window check (±5 minutes = 300,000ms).
 * 2. Optional Bearer Token / Basic / Header Secret verification (`Authorization: Bearer <token>` or `X-Zendesk-Webhook-Secret`).
 */
export function verifyZendeskWebhookRequest(params: {
  rawBody: Buffer | string | undefined;
  headers: Record<string, string | string[] | undefined>;
  signingSecret?: string;
  bearerToken?: string;
}): ZendeskWebhookVerifyResult {
  const { rawBody, headers, signingSecret, bearerToken } = params;
  const cleanSigningSecret = (signingSecret || '').trim();
  const cleanBearer = (bearerToken || '').trim();

  if (!cleanSigningSecret && !cleanBearer) {
    return {
      valid: false,
      reason: 'Webhook authentication is not configured. Set a Zendesk Signing Secret or Bearer Token first.',
    };
  }

  const getHeader = (name: string): string => {
    const val = headers[name.toLowerCase()];
    if (Array.isArray(val)) return String(val[0] || '').trim();
    return String(val || '').trim();
  };

  let verifiedHmac = false;
  let verifiedBearer = false;

  // 1. Check Bearer / Custom Token if configured
  if (cleanBearer) {
    const authHeader = getHeader('authorization');
    const customSecretHeader = getHeader('x-zendesk-webhook-secret') || getHeader('x-webhook-secret');
    let providedBearer = '';
    if (/^bearer\s+/i.test(authHeader)) {
      providedBearer = authHeader.replace(/^bearer\s+/i, '').trim();
    } else if (/^basic\s+/i.test(authHeader)) {
      try {
        const decoded = Buffer.from(authHeader.replace(/^basic\s+/i, '').trim(), 'base64').toString('utf8');
        providedBearer = decoded.includes(':') ? decoded.split(':').slice(1).join(':') : decoded;
      } catch {
        providedBearer = '';
      }
    }
    const candidate = providedBearer || customSecretHeader;
    if (candidate && safeTimingEqual(candidate, cleanBearer)) {
      verifiedBearer = true;
    } else if (!cleanSigningSecret) {
      return {
        valid: false,
        reason: 'Invalid or missing Zendesk Webhook Bearer authentication token.',
      };
    }
  }

  // 2. Check Official Zendesk HMAC-SHA256 Signature if Signing Secret is configured
  const sigHeader = getHeader('x-zendesk-webhook-signature');
  const tsHeader = getHeader('x-zendesk-webhook-signature-timestamp');

  if (cleanSigningSecret) {
    // Allow fallback to verified Bearer ONLY if Zendesk didn't send HMAC headers (e.g., Trigger HTTP target with Bearer auth)
    if (!sigHeader || !tsHeader) {
      if (verifiedBearer) {
        return { valid: true, method: 'bearer_token' };
      }
      return {
        valid: false,
        reason: 'Missing X-Zendesk-Webhook-Signature or X-Zendesk-Webhook-Signature-Timestamp header.',
      };
    }

    // Replay protection (±5 minutes)
    const parsedTs = /^\d+$/.test(tsHeader)
      ? (tsHeader.length <= 10 ? Number(tsHeader) * 1000 : Number(tsHeader))
      : Date.parse(tsHeader);
    if (!Number.isFinite(parsedTs)) {
      return { valid: false, reason: 'Invalid X-Zendesk-Webhook-Signature-Timestamp format.' };
    }
    const skewMs = Math.abs(Date.now() - parsedTs);
    if (skewMs > 5 * 60 * 1000) {
      return { valid: false, reason: 'Zendesk webhook timestamp outside ±5 minute replay window.' };
    }

    const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '');
    const expectedB64 = crypto
      .createHmac('sha256', cleanSigningSecret)
      .update(`${tsHeader}${bodyStr}`, 'utf8')
      .digest('base64');

    const expectedBuf = Buffer.from(expectedB64, 'base64');
    let providedBuf: Buffer;
    try {
      providedBuf = Buffer.from(sigHeader, 'base64');
    } catch {
      return { valid: false, reason: 'Malformed Base64 signature in X-Zendesk-Webhook-Signature.' };
    }

    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      return { valid: false, reason: 'Zendesk HMAC-SHA256 signature verification failed.' };
    }
    verifiedHmac = true;
  }

  if (verifiedHmac && verifiedBearer) return { valid: true, method: 'hmac_and_bearer' };
  if (verifiedHmac) return { valid: true, method: 'hmac_sha256' };
  if (verifiedBearer) return { valid: true, method: 'bearer_token' };
  return { valid: false, reason: 'Unauthorized Zendesk webhook request.' };
}

/**
 * Parse both Official Zendesk Event Webhooks (`zen:event-type:...`)
 * AND Zendesk Trigger/Automation JSON Payloads.
 */
export function parseZendeskWebhookPayload(body: any): ParsedZendeskWebhookEvent {
  if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
    return {
      isPing: true,
      eventType: 'ping',
      ticketId: '',
      subject: '',
      commentBody: '',
      isPublic: true,
      tags: [],
    };
  }

  const eventType = String(body.type || body.event_type || 'trigger_webhook');
  if (eventType === 'zen:event-type:test' || body.test === true) {
    return {
      isPing: true,
      eventType,
      ticketId: '',
      subject: '',
      commentBody: '',
      isPublic: true,
      tags: [],
    };
  }

  // Format A: Zendesk Native Ticket Event Webhook (`detail` + `event`)
  if (body.detail && (body.detail.id || body.event)) {
    const detail = body.detail || {};
    const ev = body.event || {};
    const comment = ev.comment || {};
    const author = comment.author || ev.author || {};
    const rawTags = Array.isArray(detail.tags)
      ? detail.tags
      : typeof detail.tags === 'string'
      ? detail.tags.split(/\s+/).filter(Boolean)
      : [];

    return {
      isPing: false,
      eventType,
      ticketId: String(detail.id || ev.ticket_id || '').trim(),
      subject: String(detail.subject || '').trim(),
      commentBody: String(comment.body || detail.description || '').trim(),
      commentId: comment.id ? String(comment.id) : undefined,
      isPublic: comment.is_public !== undefined ? Boolean(comment.is_public) : true,
      requesterId: detail.requester_id ? String(detail.requester_id) : undefined,
      requesterName: detail.requester_name ? String(detail.requester_name) : undefined,
      requesterEmail: detail.requester_email ? String(detail.requester_email) : undefined,
      authorId: author.id ? String(author.id) : undefined,
      authorName: author.name ? String(author.name) : undefined,
      authorIsStaff: typeof author.is_staff === 'boolean' ? author.is_staff : undefined,
      viaChannel: detail.via?.channel ? String(detail.via.channel) : undefined,
      status: detail.status ? String(detail.status) : undefined,
      priority: detail.priority ? String(detail.priority) : undefined,
      tags: rawTags.map((t: any) => String(t).trim()).filter(Boolean),
    };
  }

  // Format B: Zendesk Trigger / Automation Custom JSON Payload
  const ticketObj = body.ticket && typeof body.ticket === 'object' ? body.ticket : body;
  const rawTags = Array.isArray(ticketObj.tags)
    ? ticketObj.tags
    : typeof ticketObj.tags === 'string'
    ? ticketObj.tags.split(/[\s,]+/).filter(Boolean)
    : [];

  const commentText =
    ticketObj.latest_comment ||
    ticketObj.latest_public_comment ||
    ticketObj.comment?.body ||
    (typeof ticketObj.comment === 'string' ? ticketObj.comment : '') ||
    ticketObj.description ||
    body.message ||
    '';

  return {
    isPing: false,
    eventType,
    ticketId: String(ticketObj.ticket_id || ticketObj.id || body.ticketId || '').trim(),
    subject: String(ticketObj.subject || ticketObj.title || '').trim(),
    commentBody: String(commentText).trim(),
    commentId: ticketObj.comment_id ? String(ticketObj.comment_id) : undefined,
    isPublic: ticketObj.is_public !== undefined ? Boolean(ticketObj.is_public) : true,
    requesterName: ticketObj.requester_name || ticketObj.requester?.name || body.customerName,
    requesterEmail: ticketObj.requester_email || ticketObj.requester?.email || body.customerEmail,
    requesterId: ticketObj.requester_id ? String(ticketObj.requester_id) : undefined,
    authorId: ticketObj.author_id || ticketObj.comment?.author_id ? String(ticketObj.author_id || ticketObj.comment?.author_id) : undefined,
    authorName: ticketObj.author_name || ticketObj.comment?.author_name,
    authorIsStaff:
      typeof ticketObj.author_is_staff === 'boolean'
        ? ticketObj.author_is_staff
        : ticketObj.author_role
        ? ['agent', 'admin'].includes(String(ticketObj.author_role).toLowerCase())
        : undefined,
    viaChannel: ticketObj.via || ticketObj.via_channel,
    status: ticketObj.status,
    priority: ticketObj.priority,
    tags: rawTags.map((t: any) => String(t).trim()).filter(Boolean),
  };
}

/**
 * Create a new Zendesk Support Ticket via REST API v2
 */
export async function createZendeskTicket(
  creds: ZendeskCredentials,
  params: {
    subject: string;
    comment: string;
    requesterName?: string;
    requesterEmail?: string;
    priority?: 'low' | 'normal' | 'high' | 'urgent';
    tags?: string[];
    isPublic?: boolean;
  }
): Promise<{ success: boolean; ticketId?: string; ticketUrl?: string; error?: string }> {
  const cleanSubdomain = extractZendeskSubdomain(creds.subdomain);
  const ticketPayload: any = {
    ticket: {
      subject: params.subject || 'Gift Ghor Customer Support Inquiry',
      comment: {
        body: params.comment,
        public: params.isPublic !== false,
      },
      priority: params.priority || 'normal',
      tags: Array.from(new Set(['giftghor_ai', ...(params.tags || [])])),
    },
  };

  if (params.requesterEmail || params.requesterName) {
    ticketPayload.ticket.requester = {
      name: params.requesterName || 'Gift Ghor Customer',
      ...(params.requesterEmail ? { email: params.requesterEmail } : {}),
    };
  }

  const res = await zendeskRequest<any>(creds, '/api/v2/tickets.json', {
    method: 'POST',
    body: ticketPayload,
  });

  if (!res.ok || !res.data?.ticket?.id) {
    return { success: false, error: res.error || 'Failed to create Zendesk ticket.' };
  }

  const ticketId = String(res.data.ticket.id);
  return {
    success: true,
    ticketId,
    ticketUrl: `${getZendeskBaseUrl(cleanSubdomain)}/agent/tickets/${ticketId}`,
  };
}

/**
 * Post a Public Reply or Internal Note back to a Zendesk Ticket
 */
export async function replyToZendeskTicket(
  creds: ZendeskCredentials,
  ticketId: string,
  params: {
    body: string;
    isPublic: boolean;
    additionalTags?: string[];
  }
): Promise<{ success: boolean; error?: string }> {
  const cleanTicketId = String(ticketId || '').replace(/[^0-9]/g, '');
  if (!cleanTicketId) {
    return { success: false, error: 'Invalid Zendesk Ticket ID.' };
  }

  const updatePayload: any = {
    ticket: {
      comment: {
        body: params.body,
        public: params.isPublic,
      },
    },
  };

  if (params.additionalTags && params.additionalTags.length > 0) {
    updatePayload.ticket.additional_tags = params.additionalTags;
  }

  const res = await zendeskRequest<any>(creds, `/api/v2/tickets/${cleanTicketId}.json`, {
    method: 'PUT',
    body: updatePayload,
  });

  if (!res.ok) {
    return { success: false, error: res.error || 'Failed to update Zendesk ticket.' };
  }
  return { success: true };
}

/**
 * Fetch a single Zendesk Ticket + requester info (helpful when Event Webhook lacks email/name)
 */
export async function getZendeskTicketDetails(
  creds: ZendeskCredentials,
  ticketId: string
): Promise<{
  success: boolean;
  ticket?: {
    id: string;
    subject: string;
    description: string;
    status: string;
    tags: string[];
    requesterId?: string;
    requesterName?: string;
    requesterEmail?: string;
  };
  error?: string;
}> {
  const cleanTicketId = String(ticketId || '').replace(/[^0-9]/g, '');
  if (!cleanTicketId) return { success: false, error: 'Invalid Ticket ID' };

  const res = await zendeskRequest<any>(creds, `/api/v2/tickets/${cleanTicketId}.json?include=users`);
  if (!res.ok || !res.data?.ticket) {
    return { success: false, error: res.error || 'Ticket not found.' };
  }

  const tk = res.data.ticket;
  const users: any[] = Array.isArray(res.data.users) ? res.data.users : [];
  const requester = users.find((u) => String(u.id) === String(tk.requester_id));

  return {
    success: true,
    ticket: {
      id: String(tk.id),
      subject: String(tk.subject || ''),
      description: String(tk.description || ''),
      status: String(tk.status || 'open'),
      tags: Array.isArray(tk.tags) ? tk.tags : [],
      requesterId: tk.requester_id ? String(tk.requester_id) : undefined,
      requesterName: requester?.name ? String(requester.name) : undefined,
      requesterEmail: requester?.email ? String(requester.email) : undefined,
    },
  };
}

/**
 * List recent Zendesk tickets for Admin Center visibility
 */
export async function listZendeskTickets(
  creds: ZendeskCredentials,
  perPage = 15
): Promise<{
  success: boolean;
  tickets?: Array<{
    id: string;
    subject: string;
    status: string;
    priority: string;
    updatedAt: string;
    url: string;
    tags: string[];
  }>;
  error?: string;
}> {
  const cleanSubdomain = extractZendeskSubdomain(creds.subdomain);
  const limit = Math.max(1, Math.min(50, perPage));
  const res = await zendeskRequest<any>(
    creds,
    `/api/v2/tickets.json?per_page=${limit}&sort_by=updated_at&sort_order=desc`
  );

  if (!res.ok) {
    return { success: false, error: res.error || 'Failed to fetch Zendesk tickets.' };
  }

  const tickets = (Array.isArray(res.data?.tickets) ? res.data.tickets : []).map((t: any) => ({
    id: String(t.id),
    subject: String(t.subject || '(No Subject)'),
    status: String(t.status || 'open'),
    priority: String(t.priority || 'normal'),
    updatedAt: String(t.updated_at || t.created_at || ''),
    url: `${getZendeskBaseUrl(cleanSubdomain)}/agent/tickets/${t.id}`,
    tags: Array.isArray(t.tags) ? t.tags : [],
  }));

  return { success: true, tickets };
}

/**
 * Official Zendesk Webhooks API v2 Provisioning:
 * Creates (or updates) an active Zendesk Webhook pointing to Gift Ghor's `/api/zendesk/webhook`
 * subscribed to `conditional_ticket_events` and retrieves Zendesk's generated HMAC-SHA256 Signing Secret!
 */
export async function autoProvisionZendeskWebhook(
  creds: ZendeskCredentials,
  params: {
    name?: string;
    endpointUrl: string;
    bearerToken?: string;
  }
): Promise<{
  success: boolean;
  webhookId?: string;
  signingSecret?: string;
  created?: boolean;
  error?: string;
}> {
  const webhookName = params.name || 'Gift Ghor AI Support Webhook';
  const endpointUrl = params.endpointUrl.trim();

  // Check if a webhook with the same endpoint or name already exists
  const existingRes = await zendeskRequest<any>(creds, '/api/v2/webhooks');
  let existingWebhook: any = null;
  if (existingRes.ok && Array.isArray(existingRes.data?.webhooks)) {
    existingWebhook = existingRes.data.webhooks.find(
      (w: any) => w.endpoint === endpointUrl || w.name === webhookName
    );
  }

  const payload: any = {
    webhook: {
      name: webhookName,
      description: 'Official Gift Ghor AI Support & Ticket Sync Webhook',
      endpoint: endpointUrl,
      status: 'active',
      http_method: 'POST',
      request_format: 'json',
      subscriptions: ['conditional_ticket_events'],
      ...(params.bearerToken
        ? {
            authentication: {
              type: 'bearer_token',
              data: { token: params.bearerToken },
              add_position: 'header',
            },
          }
        : {}),
    },
  };

  let webhookId = existingWebhook?.id ? String(existingWebhook.id) : '';
  let created = false;

  if (webhookId) {
    const updateRes = await zendeskRequest<any>(creds, `/api/v2/webhooks/${encodeURIComponent(webhookId)}`, {
      method: 'PUT',
      body: payload,
    });
    if (!updateRes.ok) {
      return { success: false, error: updateRes.error || 'Failed to update existing Zendesk webhook.' };
    }
  } else {
    const createRes = await zendeskRequest<any>(creds, '/api/v2/webhooks', {
      method: 'POST',
      body: payload,
    });
    if (!createRes.ok || !createRes.data?.webhook?.id) {
      return {
        success: false,
        error:
          createRes.error ||
          'Failed to create Zendesk webhook. Ensure your Zendesk account has Admin API permissions & Webhooks enabled.',
      };
    }
    webhookId = String(createRes.data.webhook.id);
    created = true;
  }

  // Retrieve Zendesk's generated HMAC-SHA256 Signing Secret
  let signingSecret: string | undefined;
  try {
    const secretRes = await zendeskRequest<any>(
      creds,
      `/api/v2/webhooks/${encodeURIComponent(webhookId)}/signing_secret`
    );
    if (secretRes.ok && secretRes.data?.signing_secret?.secret) {
      signingSecret = String(secretRes.data.signing_secret.secret);
    }
  } catch {
    // Non-fatal if Zendesk plan restricts signing secret endpoint
  }

  return {
    success: true,
    webhookId,
    signingSecret,
    created,
  };
}

// =========================================================================
// ZENDESK SUNSHINE CONVERSATIONS (MESSAGING / CONVERSATIONS API v2)
// Handles App ID + Key ID (`app_...`) + Secret authentication,
// X-API-Key webhook verification, Custom Integration Webhook provisioning,
// Two-way Messaging (Messenger, Instagram, Web Widget), and Switchboard PassControl
// =========================================================================

export interface SunCoCredentials {
  appId: string;
  keyId: string;
  secret: string;
  subdomain?: string;
}

export interface SunCoIntegrationSummary {
  id: string;
  type: string;
  displayName: string;
  status: string;
  pageName?: string;
  businessUsername?: string;
}

export interface SunCoSwitchboardIntegrationSummary {
  id: string;
  name: string;
  integrationId: string;
  integrationType: string;
}

export interface ParsedSunCoEvent {
  eventId: string;
  eventType: string;
  createdAt?: string;
  conversationId: string;
  messageId?: string;
  authorType?: 'user' | 'business' | string;
  authorUserId?: string;
  authorName?: string;
  authorEmail?: string;
  authorAvatarUrl?: string;
  sourceType?: string; // 'messenger' | 'instagram' | 'web' | 'whatsapp' | 'api'
  text: string;
  contentType?: string;
  mediaType?: string;
  imageUrl?: string;
  audioUrl?: string;
  ambiguousMediaUrl?: string;
  switchboardIntegrationName?: string;
  switchboardIntegrationType?: string;
}

function getSunCoBaseUrls(creds: SunCoCredentials): string[] {
  const cleanSubdomain = extractZendeskSubdomain(creds.subdomain);
  const urls: string[] = [];
  if (cleanSubdomain) {
    urls.push(`https://${cleanSubdomain}.zendesk.com/sc/v2/apps/${encodeURIComponent(creds.appId.trim())}`);
  }
  urls.push(`https://api.smooch.io/v2/apps/${encodeURIComponent(creds.appId.trim())}`);
  urls.push(`https://api.eu-1.smooch.io/v2/apps/${encodeURIComponent(creds.appId.trim())}`);
  return urls;
}

async function suncoRequest<T = any>(
  creds: SunCoCredentials,
  subPath: string,
  options: { method?: string; body?: any; timeoutMs?: number } = {}
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const appId = (creds.appId || '').trim();
  const keyId = (creds.keyId || '').trim();
  const secret = (creds.secret || '').trim();
  if (!appId || !keyId || !secret) {
    return {
      ok: false,
      status: 400,
      error: 'Zendesk Sunshine Conversations App ID, Key ID, and Secret are required.',
    };
  }

  const authHeader = `Basic ${Buffer.from(`${keyId}:${secret}`, 'utf8').toString('base64')}`;
  const method = options.method || 'GET';
  const timeoutMs = options.timeoutMs || 12000;
  const suffix = subPath ? (subPath.startsWith('/') ? subPath : `/${subPath}`) : '';
  const bases = getSunCoBaseUrls(creds);

  const attemptUrl = async (baseUrl: string): Promise<{ ok: boolean; status: number; data?: T; error?: string; retryAfterSec?: number }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${baseUrl}${suffix}`, {
        method,
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
          ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timer);

      const text = await res.text();
      let parsed: any = undefined;
      try {
        parsed = text ? JSON.parse(text) : undefined;
      } catch {
        parsed = text;
      }

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after')) || 2;
        return {
          ok: false,
          status: 429,
          error: `Zendesk Conversations API rate limit (429). Retry after ${retryAfter}s.`,
          retryAfterSec: retryAfter,
        };
      }

      if (!res.ok) {
        const errDetail =
          (Array.isArray(parsed?.errors) && parsed.errors[0]?.title) ||
          parsed?.errors?.[0]?.detail ||
          parsed?.description ||
          parsed?.message ||
          `Zendesk Conversations API responded with HTTP ${res.status}`;
        return { ok: false, status: res.status, data: parsed, error: errDetail };
      }

      return { ok: true, status: res.status, data: parsed };
    } catch (err: any) {
      clearTimeout(timer);
      return {
        ok: false,
        status: 500,
        error: err?.name === 'AbortError' ? 'Zendesk Conversations API request timed out.' : err?.message || 'Network error',
      };
    }
  };

  let lastRes: { ok: boolean; status: number; data?: T; error?: string; retryAfterSec?: number } = {
    ok: false,
    status: 500,
    error: 'Request failed',
  };

  for (const baseUrl of bases) {
    lastRes = await attemptUrl(baseUrl);
    if (lastRes.status === 429 && lastRes.retryAfterSec && lastRes.retryAfterSec <= 5) {
      await new Promise((r) => setTimeout(r, lastRes.retryAfterSec! * 1000));
      lastRes = await attemptUrl(baseUrl);
    }
    if (lastRes.ok || lastRes.status === 401 || lastRes.status === 403 || lastRes.status === 400 || lastRes.status === 422) {
      return lastRes;
    }
  }

  return lastRes;
}

/**
 * Verify Sunshine Conversations App ID + Key ID + Secret (`GET /v2/apps/{appId}`)
 * Also detects subdomain, active integrations (Web, Instagram, Messenger), and switchboards.
 */
export async function testSunCoConnection(creds: SunCoCredentials): Promise<{
  success: boolean;
  appId: string;
  subdomain?: string;
  displayName?: string;
  integrations?: SunCoIntegrationSummary[];
  switchboards?: Array<{ id: string; enabled: boolean; integrations: SunCoSwitchboardIntegrationSummary[] }>;
  error?: string;
}> {
  const appRes = await suncoRequest<any>(creds, '');
  if (!appRes.ok || !appRes.data?.app) {
    return {
      success: false,
      appId: creds.appId,
      error: appRes.error || 'Failed to authenticate with Zendesk Conversations API.',
    };
  }

  const app = appRes.data.app;
  const detectedSubdomain = extractZendeskSubdomain(app.subdomain || creds.subdomain);
  const refinedCreds: SunCoCredentials = { ...creds, subdomain: detectedSubdomain };

  const integrations: SunCoIntegrationSummary[] = [];
  const intRes = await suncoRequest<any>(refinedCreds, '/integrations');
  if (intRes.ok && Array.isArray(intRes.data?.integrations)) {
    for (const i of intRes.data.integrations) {
      integrations.push({
        id: String(i.id),
        type: String(i.type || 'unknown'),
        displayName: String(i.displayName || i.pageName || i.businessUsername || i.type || 'Channel'),
        status: String(i.status || 'active'),
        pageName: i.pageName ? String(i.pageName) : undefined,
        businessUsername: i.businessUsername ? String(i.businessUsername) : undefined,
      });
    }
  }

  const switchboards: Array<{ id: string; enabled: boolean; integrations: SunCoSwitchboardIntegrationSummary[] }> = [];
  const sbRes = await suncoRequest<any>(refinedCreds, '/switchboards');
  if (sbRes.ok && Array.isArray(sbRes.data?.switchboards)) {
    for (const sb of sbRes.data.switchboards) {
      const sbIntsRes = await suncoRequest<any>(refinedCreds, `/switchboards/${encodeURIComponent(sb.id)}/switchboardIntegrations`);
      const sbInts: SunCoSwitchboardIntegrationSummary[] = Array.isArray(sbIntsRes.data?.switchboardIntegrations)
        ? sbIntsRes.data.switchboardIntegrations.map((si: any) => ({
            id: String(si.id),
            name: String(si.name || ''),
            integrationId: String(si.integrationId || ''),
            integrationType: String(si.integrationType || ''),
          }))
        : [];
      switchboards.push({
        id: String(sb.id),
        enabled: Boolean(sb.enabled),
        integrations: sbInts,
      });
    }
  }

  return {
    success: true,
    appId: String(app.id || creds.appId),
    subdomain: detectedSubdomain,
    displayName: String(app.displayName || ''),
    integrations,
    switchboards,
  };
}

/**
 * Provision or update a Custom Integration Webhook in Zendesk Sunshine Conversations v2
 * Returns the custom `integrationId`, `webhookId`, and Zendesk's generated `X-API-Key` `secret`.
 */
export async function autoProvisionSunCoWebhook(
  creds: SunCoCredentials,
  params: { targetUrl: string; displayName?: string }
): Promise<{
  success: boolean;
  integrationId?: string;
  webhookId?: string;
  webhookSecret?: string;
  created?: boolean;
  error?: string;
}> {
  const targetUrl = params.targetUrl.trim();
  const displayName = params.displayName || 'Gift Ghor AI Conversations Webhook';
  const desiredTriggers = [
    'conversation:message',
    'conversation:create',
    'switchboard:passControl',
    'switchboard:offerControl',
    'switchboard:releaseControl',
  ];

  // Ensure we know the subdomain if omitted
  let workingCreds = { ...creds };
  if (!workingCreds.subdomain) {
    const appCheck = await suncoRequest<any>(workingCreds, '');
    if (appCheck.ok && appCheck.data?.app?.subdomain) {
      workingCreds.subdomain = extractZendeskSubdomain(appCheck.data.app.subdomain);
    }
  }

  // 1. Check existing custom integrations
  const listIntRes = await suncoRequest<any>(workingCreds, '/integrations');
  if (!listIntRes.ok) {
    return { success: false, error: listIntRes.error || 'Unable to list Sunshine Conversations integrations.' };
  }

  const allIntegrations: any[] = Array.isArray(listIntRes.data?.integrations) ? listIntRes.data.integrations : [];
  const existingCustom = allIntegrations.find(
    (i) => i.type === 'custom' && (i.displayName === displayName || String(i.displayName || '').includes('Gift Ghor'))
  );

  let integrationId = existingCustom?.id ? String(existingCustom.id) : '';
  let created = false;

  if (!integrationId) {
    // Try creating custom integration with webhook in a single call first
    const createIntRes = await suncoRequest<any>(workingCreds, '/integrations', {
      method: 'POST',
      body: {
        type: 'custom',
        displayName,
        webhooks: [
          {
            target: targetUrl,
            triggers: desiredTriggers,
            includeFullUser: true,
            includeFullSource: true,
          },
        ],
      },
    });

    if (!createIntRes.ok || !createIntRes.data?.integration?.id) {
      return {
        success: false,
        error: createIntRes.error || 'Failed to create Sunshine Conversations custom webhook integration.',
      };
    }

    const createdInt = createIntRes.data.integration;
    integrationId = String(createdInt.id);
    const createdWh = Array.isArray(createdInt.webhooks) ? createdInt.webhooks[0] : null;
    if (createdWh?.id && createdWh?.secret) {
      return {
        success: true,
        integrationId,
        webhookId: String(createdWh.id),
        webhookSecret: String(createdWh.secret),
        created: true,
      };
    }
    created = true;
  }

  // 2. Check existing webhooks under this custom integration
  const listWhRes = await suncoRequest<any>(workingCreds, `/integrations/${encodeURIComponent(integrationId)}/webhooks`);
  const existingWebhooks: any[] = Array.isArray(listWhRes.data?.webhooks) ? listWhRes.data.webhooks : [];
  const matchWh = existingWebhooks.find((w) => w.target === targetUrl) || existingWebhooks[0];

  if (matchWh?.id) {
    const patchWhRes = await suncoRequest<any>(
      workingCreds,
      `/integrations/${encodeURIComponent(integrationId)}/webhooks/${encodeURIComponent(matchWh.id)}`,
      {
        method: 'PATCH',
        body: {
          target: targetUrl,
          triggers: desiredTriggers,
          includeFullUser: true,
          includeFullSource: true,
        },
      }
    );
    const updatedWh = patchWhRes.data?.webhook || matchWh;
    if (!patchWhRes.ok) {
      return { success: false, error: patchWhRes.error || 'Failed to update Sunshine Conversations webhook.' };
    }
    return {
      success: true,
      integrationId,
      webhookId: String(updatedWh.id),
      webhookSecret: updatedWh.secret ? String(updatedWh.secret) : undefined,
      created,
    };
  }

  // 3. Create webhook under custom integration
  const createWhRes = await suncoRequest<any>(
    workingCreds,
    `/integrations/${encodeURIComponent(integrationId)}/webhooks`,
    {
      method: 'POST',
      body: {
        target: targetUrl,
        triggers: desiredTriggers,
        includeFullUser: true,
        includeFullSource: true,
      },
    }
  );
  if (!createWhRes.ok || !createWhRes.data?.webhook?.id) {
    return { success: false, error: createWhRes.error || 'Failed to create Sunshine Conversations webhook.' };
  }

  return {
    success: true,
    integrationId,
    webhookId: String(createWhRes.data.webhook.id),
    webhookSecret: createWhRes.data.webhook.secret ? String(createWhRes.data.webhook.secret) : undefined,
    created: true,
  };
}

/**
 * Verify Sunshine Conversations Webhook security (`X-API-Key` + App ID validation)
 */
export function verifySunCoWebhookRequest(params: {
  headers: Record<string, string | string[] | undefined>;
  webhookSecret?: string;
  expectedAppId?: string;
  body: any;
}): { valid: boolean; reason?: string } {
  const cleanSecret = (params.webhookSecret || '').trim();
  if (!cleanSecret) {
    return {
      valid: false,
      reason: 'Sunshine Conversations Webhook X-API-Key secret is not configured yet.',
    };
  }

  const rawHeader = params.headers['x-api-key'];
  const providedKey = Array.isArray(rawHeader) ? String(rawHeader[0] || '').trim() : String(rawHeader || '').trim();
  if (!providedKey) {
    return { valid: false, reason: 'Missing X-API-Key header on Zendesk Conversations webhook.' };
  }

  if (!safeTimingEqual(providedKey, cleanSecret)) {
    return { valid: false, reason: 'Invalid X-API-Key on Zendesk Conversations webhook.' };
  }

  const incomingAppId = String(params.body?.app?.id || params.body?.app?.appId || '').trim();
  if (params.expectedAppId && incomingAppId && incomingAppId !== params.expectedAppId.trim()) {
    return { valid: false, reason: 'Zendesk Conversations App ID mismatch.' };
  }

  return { valid: true };
}

/**
 * Parse Zendesk Sunshine Conversations v2 webhook payload (`{ app, webhook, events: [...] }`)
 */
export function parseSunCoWebhookEvents(body: any): ParsedSunCoEvent[] {
  if (!body || !Array.isArray(body.events)) return [];
  const results: ParsedSunCoEvent[] = [];

  for (const ev of body.events) {
    if (!ev || typeof ev !== 'object') continue;
    const eventType = String(ev.type || '');
    const payload = ev.payload || {};
    const conv = payload.conversation || {};
    const msg = payload.message || {};
    const user = payload.user || payload.appUser || {};
    const profile = user.profile || {};
    const author = msg.author || {};
    const content = msg.content || {};
    const source = msg.source || payload.source || conv.source || {};

    const conversationId = String(conv.id || payload.conversationId || '').trim();
    if (!conversationId) continue;

    const fullName = [profile.givenName, profile.surname].filter(Boolean).join(' ').trim();
    const authorName = String(
      author.displayName || fullName || user.externalId || ''
    ).trim();

    const rawMediaUrl =
      content.mediaUrl ||
      content.url ||
      content.attachment?.url ||
      (Array.isArray(content.items) && content.items[0]?.mediaUrl) ||
      (Array.isArray(msg.attachments) && msg.attachments[0]?.mediaUrl) ||
      '';
    const mediaUrlStr = rawMediaUrl ? String(rawMediaUrl).trim() : '';
    const contentTypeStr = String(content.type || '').trim().toLowerCase();
    const rawMediaType = String(
      content.mediaType ||
      content.mimeType ||
      content.attachment?.mediaType ||
      (Array.isArray(content.items) && content.items[0]?.mediaType) ||
      ''
    ).trim().toLowerCase();
    const altOrName = String(content.altText || content.name || content.fileName || '').trim();

    const looksLikeAudioExt = /\.(?:mp3|m4a|aac|ogg|opus|wav|webm|amr|3gp)(?:$|[?#])/i.test(mediaUrlStr + ' ' + altOrName);
    const looksLikeAudioClip = /(?:audioclip|voice[_-]?(?:note|msg|message)|ptt)/i.test(mediaUrlStr + ' ' + altOrName);
    const looksLikeImageExt = /\.(?:jpg|jpeg|png|webp|gif|bmp|heic|svg)(?:$|[?#])/i.test(mediaUrlStr + ' ' + altOrName);

    const isAudioAttachment = Boolean(
      mediaUrlStr && (
        contentTypeStr === 'audio' ||
        rawMediaType.startsWith('audio/') ||
        looksLikeAudioExt ||
        ((rawMediaType === 'video/mp4' || contentTypeStr === 'video') && looksLikeAudioClip)
      )
    );
    const isImageAttachment = Boolean(
      mediaUrlStr && !isAudioAttachment && (
        contentTypeStr === 'image' ||
        rawMediaType.startsWith('image/') ||
        looksLikeImageExt
      )
    );
    const isAmbiguousFile = Boolean(mediaUrlStr && !isAudioAttachment && !isImageAttachment);

    results.push({
      eventId: String(ev.id || msg.id || `${conversationId}_${Date.now()}`),
      eventType,
      createdAt: ev.createdAt ? String(ev.createdAt) : undefined,
      conversationId,
      messageId: msg.id ? String(msg.id) : undefined,
      authorType: author.type ? String(author.type) : undefined,
      authorUserId: author.userId || user.id ? String(author.userId || user.id) : undefined,
      authorName: authorName || undefined,
      authorEmail: profile.email ? String(profile.email) : undefined,
      authorAvatarUrl: author.avatarUrl || profile.avatarUrl ? String(author.avatarUrl || profile.avatarUrl) : undefined,
      sourceType: source.type ? String(source.type) : undefined,
      text: String(content.text || (isImageAttachment ? content.altText : '') || '').trim(),
      contentType: contentTypeStr || undefined,
      mediaType: rawMediaType || undefined,
      imageUrl: isImageAttachment ? mediaUrlStr : undefined,
      audioUrl: isAudioAttachment ? mediaUrlStr : undefined,
      ambiguousMediaUrl: isAmbiguousFile ? mediaUrlStr : undefined,
      switchboardIntegrationName: payload.switchboardIntegration?.name
        ? String(payload.switchboardIntegration.name)
        : undefined,
      switchboardIntegrationType: payload.switchboardIntegration?.integrationType
        ? String(payload.switchboardIntegration.integrationType)
        : undefined,
    });
  }

  return results;
}

/**
 * Post a business/agent/bot message into a Sunshine Conversations thread (`POST /v2/apps/{appId}/conversations/{id}/messages`)
 */
export async function sendSunCoMessage(
  creds: SunCoCredentials,
  conversationId: string,
  text: string,
  authorDisplayName = 'Gift Ghor'
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const cleanConvId = String(conversationId || '').trim();
  if (!cleanConvId) return { success: false, error: 'Missing Sunshine conversationId.' };

  const res = await suncoRequest<any>(creds, `/conversations/${encodeURIComponent(cleanConvId)}/messages`, {
    method: 'POST',
    body: {
      author: {
        type: 'business',
        displayName: authorDisplayName,
      },
      content: {
        type: 'text',
        text,
      },
    },
  });

  if (!res.ok) {
    return { success: false, error: res.error || 'Failed to send Zendesk conversation reply.' };
  }

  const msgId = Array.isArray(res.data?.messages) && res.data.messages[0]?.id ? String(res.data.messages[0].id) : undefined;
  return { success: true, messageId: msgId };
}

/**
 * Upload an image/file attachment to Sunshine Conversations (`POST /v2/apps/{appId}/attachments?access=public&for=message`)
 */
export async function uploadSunCoAttachment(
  creds: SunCoCredentials,
  buffer: Buffer,
  filename = 'receipt.png',
  mimeType = 'image/png'
): Promise<{ success: boolean; mediaUrl?: string; mediaType?: string; error?: string }> {
  const appId = (creds.appId || '').trim();
  const keyId = (creds.keyId || '').trim();
  const secret = (creds.secret || '').trim();
  if (!appId || !keyId || !secret) {
    return { success: false, error: 'Missing SunCo credentials.' };
  }
  const authHeader = `Basic ${Buffer.from(`${keyId}:${secret}`, 'utf8').toString('base64')}`;
  const bases = getSunCoBaseUrls(creds);
  let lastError = 'Attachment upload failed';

  for (const baseUrl of bases) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const form = new FormData();
      form.append('source', new Blob([buffer], { type: mimeType }), filename);
      const res = await fetch(`${baseUrl}/attachments?access=public&for=message`, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          Accept: 'application/json',
        },
        body: form,
        signal: controller.signal,
      });
      clearTimeout(timer);
      const text = await res.text();
      let parsed: any = undefined;
      try {
        parsed = text ? JSON.parse(text) : undefined;
      } catch {
        parsed = undefined;
      }
      if (res.ok && parsed?.attachment?.mediaUrl) {
        return {
          success: true,
          mediaUrl: String(parsed.attachment.mediaUrl),
          mediaType: parsed.attachment.mediaType ? String(parsed.attachment.mediaType) : mimeType,
        };
      }
      lastError =
        parsed?.errors?.[0]?.title ||
        parsed?.errors?.[0]?.detail ||
        parsed?.message ||
        `HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403 || res.status === 400) break;
    } catch (err: any) {
      clearTimeout(timer);
      lastError = err?.message || 'Network error uploading attachment';
    }
  }
  return { success: false, error: lastError };
}

/**
 * Post an image message into a Sunshine Conversations thread (`POST /v2/apps/{appId}/conversations/{id}/messages`)
 */
export async function sendSunCoImageMessage(
  creds: SunCoCredentials,
  conversationId: string,
  mediaUrl: string,
  altText = 'Gift Ghor Official Digital Receipt',
  authorDisplayName = 'Gift Ghor'
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const cleanConvId = String(conversationId || '').trim();
  const cleanUrl = String(mediaUrl || '').trim();
  if (!cleanConvId || !cleanUrl) {
    return { success: false, error: 'Missing conversationId or mediaUrl.' };
  }

  const res = await suncoRequest<any>(creds, `/conversations/${encodeURIComponent(cleanConvId)}/messages`, {
    method: 'POST',
    body: {
      author: {
        type: 'business',
        displayName: authorDisplayName,
      },
      content: {
        type: 'image',
        mediaUrl: cleanUrl,
        altText,
      },
    },
  });

  if (!res.ok) {
    return { success: false, error: res.error || 'Failed to send Zendesk image message.' };
  }

  const msgId = Array.isArray(res.data?.messages) && res.data.messages[0]?.id ? String(res.data.messages[0].id) : undefined;
  return { success: true, messageId: msgId };
}

/**
 * Pass Switchboard control to Zendesk Agent Workspace (human escalation)
 */
export async function passSunCoSwitchboardControl(
  creds: SunCoCredentials,
  conversationId: string,
  switchboardIntegration: string = 'next',
  metadata?: Record<string, string | number | boolean>
): Promise<{ success: boolean; error?: string }> {
  const cleanConvId = String(conversationId || '').trim();
  if (!cleanConvId) return { success: false, error: 'Missing conversationId.' };

  const res = await suncoRequest<any>(creds, `/conversations/${encodeURIComponent(cleanConvId)}/passControl`, {
    method: 'POST',
    body: {
      switchboardIntegration,
      ...(metadata ? { metadata } : {}),
    },
  });

  if (!res.ok) {
    return { success: false, error: res.error || 'Failed to pass switchboard control.' };
  }
  return { success: true };
}
