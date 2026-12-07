import crypto from 'crypto';

export interface FacebookPageInfo {
  id: string;
  name: string;
  category?: string;
  about?: string;
  fanCount?: number;
  followersCount?: number;
  isPublished?: boolean;
  link?: string;
  pictureUrl?: string;
}

export interface FacebookSendResult {
  success: boolean;
  messageId?: string;
  recipientId?: string;
  error?: string;
  errorCode?: number;
  errorSubcode?: number;
}

/**
 * Send typing_on or mark_seen action to Messenger (shows typing bubbles instantly)
 */
export async function sendFacebookTypingIndicator(
  recipientPsid: string,
  accessToken: string,
  action: 'typing_on' | 'typing_off' | 'mark_seen' = 'typing_on'
): Promise<void> {
  if (!recipientPsid || !accessToken) return;
  try {
    const url = `https://graph.facebook.com/v22.0/me/messages?access_token=${encodeURIComponent(accessToken)}`;
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: recipientPsid },
        sender_action: action,
      }),
    });
  } catch {
    // Non-blocking fire-and-forget
  }
}

/**
 * Send a message to a customer via Facebook Messenger Graph API
 */
export async function sendFacebookMessage(
  recipientPsid: string,
  text: string,
  accessToken: string,
  options?: { isBot?: boolean; metadata?: string }
): Promise<FacebookSendResult> {
  if (!recipientPsid || !text || !accessToken) {
    return { success: false, error: 'Recipient PSID, text and Access Token are required' };
  }

  const msgMetadata =
    options?.metadata || (options?.isBot === false ? 'GIFTGHOR_ADMIN_PANEL' : 'GIFTGHOR_AI_BOT');

  // Split text into chunks if it exceeds 1600 characters to prevent Messenger truncation
  const chunks: string[] = [];
  if (text.length > 1600) {
    let remaining = text;
    while (remaining.length > 1600) {
      let splitIdx = remaining.lastIndexOf('\n\n', 1600);
      if (splitIdx === -1 || splitIdx < 500) {
        splitIdx = remaining.lastIndexOf('\n', 1600);
      }
      if (splitIdx === -1 || splitIdx < 500) {
        splitIdx = remaining.lastIndexOf('। ', 1600);
      }
      if (splitIdx === -1 || splitIdx < 500) {
        splitIdx = remaining.lastIndexOf('. ', 1600);
      }
      if (splitIdx === -1) splitIdx = 1600;

      chunks.push(remaining.substring(0, splitIdx).trim());
      remaining = remaining.substring(splitIdx).trim();
    }
    if (remaining.length > 0) chunks.push(remaining);
  } else {
    chunks.push(text.trim());
  }

  let lastResult: FacebookSendResult = { success: true };

  for (const chunk of chunks) {
    if (!chunk) continue;
    try {
      const url = `https://graph.facebook.com/v22.0/me/messages?access_token=${encodeURIComponent(accessToken)}`;
      const payload = {
        recipient: { id: recipientPsid },
        message: { text: chunk, metadata: msgMetadata },
        messaging_type: 'RESPONSE',
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json() as any;

      if (data.error) {
        if (data.error.error_subcode === 2018001) {
          console.warn('[Facebook Send API Notice]: Recipient PSID not found on Meta (2018001):', recipientPsid);
        } else {
          console.error('[Facebook Send API Error]:', data.error);
        }
        return {
          success: false,
          error: data.error.message || 'Failed to send message via Facebook API',
          errorCode: data.error.code,
          errorSubcode: data.error.error_subcode,
        };
      }

      lastResult = {
        success: true,
        messageId: data.message_id,
        recipientId: data.recipient_id,
      };
    } catch (err: any) {
      console.error('[Facebook Send Exception]:', err?.message || err);
      return {
        success: false,
        error: err?.message || 'Network error communicating with Facebook Graph API',
      };
    }
  }

  return lastResult;
}

/**
 * Send a raw image buffer (e.g. branded Digital Receipt PNG) directly into Messenger via Graph API multipart upload
 */
export async function sendFacebookImageBuffer(
  recipientPsid: string,
  imageBuffer: Buffer,
  accessToken: string,
  options?: { filename?: string; mimeType?: string; metadata?: string }
): Promise<FacebookSendResult> {
  if (!recipientPsid || !imageBuffer || imageBuffer.length === 0 || !accessToken) {
    return { success: false, error: 'Recipient PSID, imageBuffer, and Access Token are required' };
  }

  try {
    const url = `https://graph.facebook.com/v22.0/me/messages?access_token=${encodeURIComponent(accessToken)}`;
    const form = new FormData();
    form.append('recipient', JSON.stringify({ id: recipientPsid }));
    form.append('messaging_type', 'RESPONSE');
    form.append(
      'message',
      JSON.stringify({
        attachment: {
          type: 'image',
          payload: { is_reusable: true },
        },
        metadata: options?.metadata || 'GIFTGHOR_DIGITAL_RECEIPT',
      })
    );
    const mimeType = options?.mimeType || 'image/png';
    const filename = options?.filename || 'giftghor-digital-receipt.png';
    form.append('filedata', new Blob([new Uint8Array(imageBuffer)], { type: mimeType }), filename);

    const response = await fetch(url, {
      method: 'POST',
      body: form,
    });
    const data = (await response.json()) as any;
    if (data?.error) {
      console.error('[Facebook Image Upload Error]:', data.error);
      return {
        success: false,
        error: data.error.message || 'Failed to upload image to Facebook Messenger',
        errorCode: data.error.code,
        errorSubcode: data.error.error_subcode,
      };
    }
    return {
      success: true,
      messageId: data?.message_id,
      recipientId: data?.recipient_id,
    };
  } catch (err: any) {
    console.error('[Facebook Image Upload Exception]:', err?.message || err);
    return {
      success: false,
      error: err?.message || 'Network error uploading image to Facebook Graph API',
    };
  }
}

/**
 * Fallback Meta Messenger Native Receipt Template
 */
export async function sendFacebookReceiptTemplate(
  recipientPsid: string,
  accessToken: string,
  payload: {
    recipientName: string;
    orderNumber: string;
    paymentMethod: string;
    orderUrl?: string;
    timestampSeconds?: number;
    addressLine: string;
    city: string;
    subtotal: number;
    shippingCost: number;
    totalCost: number;
    items: Array<{
      title: string;
      subtitle?: string;
      quantity: number;
      price: number;
      imageUrl?: string;
    }>;
  }
): Promise<FacebookSendResult> {
  if (!recipientPsid || !accessToken) {
    return { success: false, error: 'Recipient PSID and Access Token are required' };
  }
  try {
    const url = `https://graph.facebook.com/v22.0/me/messages?access_token=${encodeURIComponent(accessToken)}`;
    const bodyPayload: any = {
      recipient: { id: recipientPsid },
      messaging_type: 'RESPONSE',
      message: {
        metadata: 'GIFTGHOR_DIGITAL_RECEIPT',
        attachment: {
          type: 'template',
          payload: {
            template_type: 'receipt',
            recipient_name: payload.recipientName || 'Valued Customer',
            order_number: payload.orderNumber,
            currency: 'BDT',
            payment_method: payload.paymentMethod || 'Cash on Delivery',
            timestamp: String(payload.timestampSeconds || Math.floor(Date.now() / 1000)),
            ...(payload.orderUrl ? { order_url: payload.orderUrl } : {}),
            address: {
              street_1: (payload.addressLine || 'Dhaka').slice(0, 80),
              city: payload.city || 'Dhaka',
              postal_code: '1217',
              state: 'BD',
              country: 'BD',
            },
            summary: {
              subtotal: Number(payload.subtotal || 0),
              shipping_cost: Number(payload.shippingCost || 0),
              total_tax: 0,
              total_cost: Number(payload.totalCost || 0),
            },
            elements: payload.items.map((item) => ({
              title: item.title.slice(0, 80),
              subtitle: (item.subtitle || 'Gift Ghor Official Order').slice(0, 80),
              quantity: Math.max(1, Number(item.quantity || 1)),
              price: Number(item.price || 0),
              currency: 'BDT',
              ...(item.imageUrl && item.imageUrl.startsWith('https://') ? { image_url: item.imageUrl } : {}),
            })),
          },
        },
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
    });
    const data = (await res.json()) as any;
    if (data?.error) {
      return {
        success: false,
        error: data.error.message || 'Receipt template failed',
        errorCode: data.error.code,
        errorSubcode: data.error.error_subcode,
      };
    }
    return {
      success: true,
      messageId: data?.message_id,
      recipientId: data?.recipient_id,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error sending receipt template' };
  }
}

/**
 * Fetch Facebook Page profile, verification status, and live stats
 */
export async function getFacebookPageDetails(
  pageId: string,
  accessToken: string,
  appId?: string,
  appSecret?: string
): Promise<{ success: boolean; data?: FacebookPageInfo; error?: string }> {
  if (!pageId || !accessToken) {
    return { success: false, error: 'Page ID and Access Token are required' };
  }

  try {
    // 1. Try to fetch picture
    let pictureUrl: string | undefined;
    try {
      const picRes = await fetch(
        `https://graph.facebook.com/v22.0/${encodeURIComponent(pageId)}/picture?redirect=false&access_token=${encodeURIComponent(accessToken)}`
      );
      const picData = (await picRes.json()) as any;
      if (picData?.data?.url) {
        pictureUrl = picData.data.url;
      }
    } catch {
      // non-fatal
    }

    // 2. Try Graph API fields (if pages_read_engagement granted)
    try {
      const fields = 'id,name,category,about,fan_count,followers_count,is_published,link';
      const url = `https://graph.facebook.com/v22.0/${encodeURIComponent(pageId)}?fields=${fields}&access_token=${encodeURIComponent(accessToken)}`;
      const res = await fetch(url);
      const json = (await res.json()) as any;

      if (!json.error) {
        return {
          success: true,
          data: {
            id: json.id,
            name: json.name || 'Daily daz',
            category: json.category || 'Product/service',
            about: json.about,
            fanCount: json.fan_count || 0,
            followersCount: json.followers_count || 0,
            isPublished: json.is_published !== false,
            link: json.link,
            pictureUrl,
          },
        };
      }
    } catch {
      // proceed to debug_token fallback
    }

    // 3. Verification & validation via debug_token
    const appToken = appId && appSecret ? `${appId}|${appSecret}` : null;
    let isValid = true;
    let tokenError: string | null = null;
    let expiresAt: number | null = null;

    if (appToken) {
      try {
        const debugRes = await fetch(
          `https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`
        );
        const debugJson = (await debugRes.json()) as any;
        if (debugJson?.data?.is_valid !== undefined) {
          isValid = Boolean(debugJson.data.is_valid);
        }
        if (debugJson?.data?.error) {
          tokenError = debugJson.data.error.message || 'Token session error';
        }
        if (debugJson?.data?.expires_at) {
          expiresAt = debugJson.data.expires_at;
        }
      } catch {
        // non-fatal
      }
    }

    if (!isValid || tokenError) {
      return {
        success: false,
        error: tokenError || 'Facebook Page Access Token expired. Please enter a fresh token or use the Permanent Token generator.',
      };
    }

    return {
      success: true,
      data: {
        id: pageId,
        name: 'Daily daz',
        category: 'Product/service',
        isPublished: true,
        fanCount: 0,
        followersCount: 0,
        pictureUrl,
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error fetching Facebook Page info' };
  }
}

/**
 * Exchange a short-lived user token for a never-expiring permanent Page Access Token
 */
export async function exchangeForPermanentPageToken(
  inputToken: string,
  appId: string,
  appSecret: string,
  targetPageId?: string
): Promise<{ success: boolean; permanentToken?: string; pageName?: string; pageId?: string; error?: string }> {
  if (!inputToken || !appId || !appSecret) {
    return { success: false, error: 'Token, App ID, and App Secret are required' };
  }

  try {
    // Step 1: Exchange inputToken for 60-day Long-Lived User Token via fb_exchange_token
    const exchangeUrl = `https://graph.facebook.com/v22.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&fb_exchange_token=${encodeURIComponent(inputToken)}`;
    const exchangeRes = await fetch(exchangeUrl);
    const exchangeData = (await exchangeRes.json()) as any;

    if (exchangeData.error) {
      return {
        success: false,
        error: exchangeData.error.message || 'Failed to exchange token with Meta Graph API',
      };
    }

    const longLivedUserToken = exchangeData.access_token;
    if (!longLivedUserToken) {
      return { success: false, error: 'No long-lived access token returned by Meta' };
    }

    // Step 2: Fetch the user's managed pages using the long-lived token to get never-expiring Page Access Tokens
    const accountsUrl = `https://graph.facebook.com/v22.0/me/accounts?fields=id,name,access_token,category&access_token=${encodeURIComponent(longLivedUserToken)}`;
    const accountsRes = await fetch(accountsUrl);
    const accountsData = (await accountsRes.json()) as any;

    if (accountsData.data && Array.isArray(accountsData.data) && accountsData.data.length > 0) {
      const matchedPage = targetPageId
        ? accountsData.data.find((p: any) => p.id === targetPageId) || accountsData.data[0]
        : accountsData.data[0];

      if (matchedPage && matchedPage.access_token) {
        return {
          success: true,
          permanentToken: matchedPage.access_token,
          pageId: matchedPage.id,
          pageName: matchedPage.name,
        };
      }
    }

    // Direct page access query fallback
    if (targetPageId) {
      const pageUrl = `https://graph.facebook.com/v22.0/${encodeURIComponent(targetPageId)}?fields=access_token,name&access_token=${encodeURIComponent(longLivedUserToken)}`;
      const pageRes = await fetch(pageUrl);
      const pageData = (await pageRes.json()) as any;
      if (pageData.access_token) {
        return {
          success: true,
          permanentToken: pageData.access_token,
          pageId: pageData.id || targetPageId,
          pageName: pageData.name || 'Facebook Page',
        };
      }
    }

    return {
      success: true,
      permanentToken: longLivedUserToken,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error executing Meta token exchange' };
  }
}

export interface FacebookDiscoveredPage {
  id: string;
  name: string;
  category?: string;
  pictureUrl?: string;
  accessToken: string;
  tasks?: string[];
}

/**
 * Given a Facebook Login User Access Token, optionally upgrade to a Long-Lived token
 * (when App ID & App Secret match) and fetch all Facebook Pages the user manages.
 */
export async function listFacebookPagesFromUserToken(
  userAccessToken: string,
  appId?: string,
  appSecret?: string
): Promise<{
  success: boolean;
  fbUser?: { id: string; name: string };
  pages: FacebookDiscoveredPage[];
  upgradedToLongLived?: boolean;
  error?: string;
}> {
  const cleanToken = String(userAccessToken || '').trim();
  if (!cleanToken) {
    return { success: false, pages: [], error: 'Facebook User Access Token is required.' };
  }

  try {
    let tokenToUse = cleanToken;
    let upgradedToLongLived = false;

    // Best-effort long-lived upgrade when Meta App ID + Secret are available and match the token's app
    if (appId && appSecret) {
      try {
        const exchangeUrl = `https://graph.facebook.com/v22.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId.trim())}&client_secret=${encodeURIComponent(appSecret.trim())}&fb_exchange_token=${encodeURIComponent(cleanToken)}`;
        const exRes = await fetch(exchangeUrl);
        const exJson = (await exRes.json()) as any;
        if (!exJson?.error && exJson?.access_token) {
          tokenToUse = String(exJson.access_token).trim();
          upgradedToLongLived = true;
        }
      } catch {
        // Fallback silently to the original userAccessToken
      }
    }

    // Fetch Facebook User profile
    let fbUser: { id: string; name: string } | undefined;
    try {
      const meRes = await fetch(
        `https://graph.facebook.com/v22.0/me?fields=id,name&access_token=${encodeURIComponent(tokenToUse)}`
      );
      const meJson = (await meRes.json()) as any;
      if (meJson && !meJson.error && meJson.id) {
        fbUser = { id: String(meJson.id), name: String(meJson.name || 'Facebook User') };
      }
    } catch {
      // Optional
    }

    // Fetch all Pages managed by this Facebook User (/me/accounts returns never-expiring Page tokens when user token is long-lived)
    const accountsUrl = `https://graph.facebook.com/v22.0/me/accounts?fields=id,name,category,access_token,picture{url},tasks&limit=100&access_token=${encodeURIComponent(tokenToUse)}`;
    const accRes = await fetch(accountsUrl);
    const accJson = (await accRes.json()) as any;

    if (accJson?.error) {
      return {
        success: false,
        fbUser,
        pages: [],
        error: accJson.error.message || 'Failed to fetch Facebook Pages from Meta Graph API.',
      };
    }

    const rawPages = Array.isArray(accJson?.data) ? accJson.data : [];
    const pages: FacebookDiscoveredPage[] = rawPages
      .filter((p: any) => p && p.id && p.access_token)
      .map((p: any) => ({
        id: String(p.id),
        name: String(p.name || 'Facebook Page'),
        category: p.category ? String(p.category) : undefined,
        pictureUrl: p.picture?.data?.url ? String(p.picture.data.url) : undefined,
        accessToken: String(p.access_token),
        tasks: Array.isArray(p.tasks) ? p.tasks.map((t: any) => String(t)) : undefined,
      }));

    return {
      success: true,
      fbUser,
      pages,
      upgradedToLongLived,
    };
  } catch (err: any) {
    return {
      success: false,
      pages: [],
      error: err?.message || 'Network error while fetching Facebook Pages.',
    };
  }
}

/**
 * Fetch customer name/profile by PSID (Page-Scoped ID)
 */
export async function getFacebookUserProfile(
  psid: string,
  accessToken: string
): Promise<{ name?: string; firstName?: string; lastName?: string; profilePic?: string; gender?: string; locale?: string }> {
  try {
    const url = `https://graph.facebook.com/v22.0/${encodeURIComponent(psid)}?fields=first_name,last_name,name,profile_pic,gender,locale&access_token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(url);
    const data = await res.json() as any;

    if (data && !data.error) {
      const fullName = data.name || `${data.first_name || ''} ${data.last_name || ''}`.trim();
      return {
        name: fullName || undefined,
        firstName: data.first_name || undefined,
        lastName: data.last_name || undefined,
        profilePic: data.profile_pic || undefined,
        gender: data.gender || undefined,
        locale: data.locale || undefined,
      };
    }
  } catch (e) {
    console.warn('[Facebook User Profile] Fetch warning:', e);
  }
  return {};
}

/**
 * Subscribe the Page to the App's Webhooks
 */
export async function subscribePageToWebhook(
  pageId: string,
  accessToken: string
): Promise<{ success: boolean; subscribedFields?: string[]; error?: string }> {
  const fullFields = [
    'messages',
    'messaging_postbacks',
    'message_echoes',
    'message_reads',
    'message_deliveries',
    'messaging_handovers',
  ];
  const coreFields = [
    'messages',
    'messaging_postbacks',
    'message_echoes',
    'message_reads',
    'message_deliveries',
  ];

  try {
    const url = `https://graph.facebook.com/v22.0/${encodeURIComponent(pageId)}/subscribed_apps?subscribed_fields=${fullFields.join(',')}&access_token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(url, { method: 'POST' });
    const json = await res.json() as any;

    if (!json.error && (json.success === true || json.success === 'true')) {
      return { success: true, subscribedFields: fullFields };
    }

    // Fallback without messaging_handovers if app doesn't have handover protocol permission enabled
    const fallbackUrl = `https://graph.facebook.com/v22.0/${encodeURIComponent(pageId)}/subscribed_apps?subscribed_fields=${coreFields.join(',')}&access_token=${encodeURIComponent(accessToken)}`;
    const fallbackRes = await fetch(fallbackUrl, { method: 'POST' });
    const fallbackJson = await fallbackRes.json() as any;

    if (fallbackJson.error) {
      return { success: false, error: fallbackJson.error.message || json.error?.message };
    }

    return {
      success: fallbackJson.success === true || fallbackJson.success === 'true',
      subscribedFields: coreFields,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error subscribing page to webhook' };
  }
}

/**
 * Unsubscribe the Page from Meta Messenger Webhooks while preserving Facebook Page API access
 */
export async function unsubscribePageFromMessengerWebhook(
  pageId: string,
  accessToken: string
): Promise<{ success: boolean; error?: string }> {
  if (!pageId || !accessToken) {
    return { success: false, error: 'Page ID and Access Token are required' };
  }
  try {
    const url = `https://graph.facebook.com/v22.0/${encodeURIComponent(pageId)}/subscribed_apps?access_token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(url, { method: 'DELETE' });
    const json = (await res.json()) as any;
    if (json?.error) {
      return { success: false, error: json.error.message || 'Failed to unsubscribe page webhook' };
    }
    return { success: json?.success === true || json?.success === 'true' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error unsubscribing page webhook' };
  }
}

/**
 * Pass thread control to Meta Business Suite Inbox (Page Inbox App ID: 263902037430900)
 */
export async function passThreadControlToMetaInbox(
  recipientPsid: string,
  accessToken: string,
  metadata = 'Handed over to human moderator'
): Promise<boolean> {
  if (!recipientPsid || !accessToken) return false;
  try {
    const url = `https://graph.facebook.com/v22.0/me/pass_thread_control?access_token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: recipientPsid },
        target_app_id: 263902037430900, // Official Facebook Page Inbox / Meta Business Suite App ID
        metadata,
      }),
    });
    const json = (await res.json()) as any;
    return json?.success === true;
  } catch {
    return false;
  }
}

/**
 * Take back thread control for Gift Ghor AI Bot (e.g. when moderator times out after 5-6 mins)
 */
export async function takeThreadControlForBot(
  recipientPsid: string,
  accessToken: string,
  metadata = 'AI auto-resumed after moderator inactivity'
): Promise<boolean> {
  if (!recipientPsid || !accessToken) return false;
  try {
    const url = `https://graph.facebook.com/v22.0/me/take_thread_control?access_token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipient: { id: recipientPsid },
        metadata,
      }),
    });
    const json = (await res.json()) as any;
    return json?.success === true;
  } catch {
    return false;
  }
}

/**
 * Verify Meta Webhook HMAC SHA-256 Signature
 */
export function verifyFacebookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!appSecret) return true; // Only allow if no appSecret is configured yet
  if (!signatureHeader) return false;
  try {
    const parts = signatureHeader.split('=');
    if (parts.length !== 2 || parts[0] !== 'sha256') return false;

    const expectedSignature = crypto
      .createHmac('sha256', appSecret)
      .update(typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8'))
      .digest('hex');

    const providedBuf = Buffer.from(parts[1], 'hex');
    const expectedBuf = Buffer.from(expectedSignature, 'hex');
    if (providedBuf.length === 0 || providedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  } catch (err) {
    console.error('[Facebook Signature Error]:', err);
    return false;
  }
}

export interface FacebookHistoricalMessage {
  id: string;
  sender: 'user' | 'admin';
  text: string;
  image?: string;
  timestamp: string;
  platformMessageId: string;
}

/**
 * Fetch prior Messenger conversation messages for a specific PSID from Meta Graph API
 * Used when our DB has no existing chat history for a returning Messenger user.
 */
export async function fetchFacebookConversationHistoryByPsid(
  pageId: string,
  customerPsid: string,
  accessToken: string,
  limit = 35
): Promise<{
  success: boolean;
  messages: FacebookHistoricalMessage[];
  conversationId?: string;
  customerNameFromThread?: string;
  error?: string;
}> {
  if (!customerPsid || !accessToken) {
    return { success: false, messages: [], error: 'PSID and Access Token required' };
  }

  const targetPageId = (pageId || 'me').trim();
  const safeLimit = Math.min(Math.max(limit, 10), 50);
  const fields = `id,updated_time,participants,messages.limit(${safeLimit}){id,message,from,created_time,attachments}`;
  const candidateUrls = [
    `https://graph.facebook.com/v22.0/${encodeURIComponent(targetPageId)}/conversations?platform=messenger&user_id=${encodeURIComponent(customerPsid)}&fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(accessToken)}`,
    `https://graph.facebook.com/v22.0/me/conversations?platform=messenger&user_id=${encodeURIComponent(customerPsid)}&fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(accessToken)}`,
    `https://graph.facebook.com/v22.0/${encodeURIComponent(targetPageId)}/conversations?user_id=${encodeURIComponent(customerPsid)}&fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(accessToken)}`,
    `https://graph.facebook.com/v22.0/me/conversations?user_id=${encodeURIComponent(customerPsid)}&fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(accessToken)}`,
  ];

  const mapRawConversation = (conv: any): {
    messages: FacebookHistoricalMessage[];
    conversationId?: string;
    customerNameFromThread?: string;
  } => {
    const participants = Array.isArray(conv?.participants?.data) ? conv.participants.data : [];
    const customerParticipant = participants.find(
      (p: any) => p?.id === customerPsid || (p?.id && p.id !== targetPageId && p.id !== pageId)
    );

    const rawMsgs = Array.isArray(conv?.messages?.data) ? conv.messages.data : [];
    const mapped: FacebookHistoricalMessage[] = [];

    for (const m of rawMsgs) {
      const fromId = m?.from?.id ? String(m.from.id) : '';
      // If sender's ID matches customerPsid it's the customer; otherwise any known non-customer ID on this 1-on-1 thread is our Page/Admin/Bot
      const sender: 'user' | 'admin' =
        fromId === customerPsid ? 'user' : fromId ? 'admin' : 'user';

      const atts = Array.isArray(m?.attachments?.data) ? m.attachments.data : [];
      const imgAtt = atts.find((a: any) => a?.image_data?.url || a?.mime_type?.startsWith('image'));
      const imageUrl = imgAtt?.image_data?.url || imgAtt?.file_url || undefined;
      const msgText = String(m?.message || (imageUrl ? '[Image Attachment]' : '')).trim();
      if (!msgText && !imageUrl) continue;

      mapped.push({
        id: m.id || `fb-hist-${Date.now()}-${mapped.length}`,
        sender,
        text: msgText,
        image: imageUrl,
        timestamp: m.created_time ? new Date(m.created_time).toISOString() : new Date().toISOString(),
        platformMessageId: m.id,
      });
    }

    mapped.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    return {
      messages: mapped,
      conversationId: conv?.id,
      customerNameFromThread: customerParticipant?.name || undefined,
    };
  };

  let lastError: string | undefined;

  for (const url of candidateUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(url, { signal: controller.signal });
      const json = (await res.json()) as any;
      clearTimeout(timer);

      if (json?.error) {
        lastError = json.error.message || JSON.stringify(json.error);
        console.warn(`[Facebook History API Notice] ${lastError}`);
        continue;
      }

      const conv = Array.isArray(json?.data) && json.data.length > 0 ? json.data[0] : null;
      if (conv) {
        const result = mapRawConversation(conv);
        return {
          success: true,
          ...result,
        };
      }
    } catch (err: any) {
      clearTimeout(timer);
      lastError = err?.message || String(err);
      console.warn('[Facebook History Fetch Notice]:', lastError);
    }
  }

  // Fallback strategy: List recent Messenger conversations and locate the thread by participant PSID, then fetch /{convId}/messages
  const listUrls = [
    `https://graph.facebook.com/v22.0/${encodeURIComponent(targetPageId)}/conversations?platform=messenger&fields=id,updated_time,participants&limit=50&access_token=${encodeURIComponent(accessToken)}`,
    `https://graph.facebook.com/v22.0/me/conversations?fields=id,updated_time,participants&limit=50&access_token=${encodeURIComponent(accessToken)}`,
  ];

  for (const listUrl of listUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(listUrl, { signal: controller.signal });
      const json = (await res.json()) as any;
      clearTimeout(timer);

      if (json?.error) {
        lastError = json.error.message || lastError;
        continue;
      }

      const convs = Array.isArray(json?.data) ? json.data : [];
      const matchedConv = convs.find((c: any) =>
        Array.isArray(c?.participants?.data) &&
        c.participants.data.some((p: any) => String(p?.id) === String(customerPsid))
      );

      if (!matchedConv?.id) {
        // Conversations listed cleanly and customer has no thread yet
        return { success: true, messages: [] };
      }

      const msgController = new AbortController();
      const msgTimer = setTimeout(() => msgController.abort(), 6500);
      const msgUrl = `https://graph.facebook.com/v22.0/${encodeURIComponent(matchedConv.id)}/messages?fields=id,message,from,created_time,attachments&limit=${safeLimit}&access_token=${encodeURIComponent(accessToken)}`;
      const msgRes = await fetch(msgUrl, { signal: msgController.signal });
      const msgJson = (await msgRes.json()) as any;
      clearTimeout(msgTimer);

      if (!msgJson?.error) {
        const result = mapRawConversation({
          id: matchedConv.id,
          participants: matchedConv.participants,
          messages: { data: msgJson?.data || [] },
        });
        return {
          success: true,
          ...result,
        };
      }
      lastError = msgJson.error.message || lastError;
    } catch (err: any) {
      clearTimeout(timer);
      lastError = err?.message || lastError;
    }
  }

  return { success: false, messages: [], error: lastError };
}

