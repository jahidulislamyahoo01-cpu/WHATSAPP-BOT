import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import axios from 'axios';
import { saveNotificationToFirestore } from './firebaseService.js';

export const NOTIFICATION_RECIPIENTS = [
  'giftghor6525@gmail.com',
  'jahidulislammozumder@outlook.com',
];

export interface EmailConfig {
  gmailUser?: string;
  gmailAppPassword?: string;
  resendApiKey?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  telegramBotToken?: string;
  telegramChatId?: string;
  telegramOrderChatId?: string;
  telegramLogisticsChatId?: string;
  whatsappNumber?: string;
}

export type NotificationConfig = EmailConfig;

/**
 * Helper to escape HTML characters for Telegram parse_mode: 'HTML'
 */
function escapeTelegramHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface TelegramDeliveryResult {
  success: boolean;
  deliveredChatIds: string[];
  autoCorrectedChatIds: Record<string, string>; // original -> corrected (e.g. 5487582348 -> -5487582348)
  errors: string[];
  rawErrors?: any[];
}

/**
 * Auto-detect recent chats and groups from Telegram bot updates
 */
export async function detectTelegramChats(botToken: string) {
  try {
    const res = await axios.get(`https://api.telegram.org/bot${botToken}/getUpdates`, { timeout: 8000 });
    const updates = res.data?.result || [];
    const chatsMap = new Map<string, { id: string; title: string; type: 'group' | 'supergroup' | 'channel' | 'private'; isBotAdmin?: boolean; date?: number }>();

    for (const u of updates) {
      // Check message chats
      const chat = u.message?.chat || u.my_chat_member?.chat || u.channel_post?.chat;
      if (chat && chat.id) {
        const idStr = String(chat.id);
        const title = chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || 'Unnamed Chat';
        const type = chat.type || 'group';
        const isBotAdmin = u.my_chat_member?.new_chat_member?.status === 'administrator';

        chatsMap.set(idStr, {
          id: idStr,
          title,
          type,
          isBotAdmin,
          date: u.message?.date || u.my_chat_member?.date,
        });
      }
    }

    return Array.from(chatsMap.values());
  } catch (err: any) {
    console.error('[detectTelegramChats] Error fetching updates:', err.response?.data || err.message);
    return [];
  }
}

/**
 * Send an instant Telegram notification with detailed error diagnostics and smart auto-correction
 */
export async function sendTelegramNotificationDetailed(text: string, config?: NotificationConfig): Promise<TelegramDeliveryResult> {
  const token = config?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN;
  const rawChatId = config?.telegramChatId || process.env.TELEGRAM_CHAT_ID;

  const result: TelegramDeliveryResult = {
    success: false,
    deliveredChatIds: [],
    autoCorrectedChatIds: {},
    errors: [],
    rawErrors: [],
  };

  if (!token || !rawChatId) {
    const msg = `Missing credentials. Bot Token present: ${!!token}, Chat ID present: ${!!rawChatId}`;
    console.warn('[Telegram Alert]', msg);
    result.errors.push(msg);
    return result;
  }

  // Support multiple chat IDs separated by comma, space, semicolon, or newline
  const chatIds = String(rawChatId)
    .split(/[\s,;\n\r]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (chatIds.length === 0) {
    result.errors.push(`No valid chat IDs found in config: "${rawChatId}"`);
    return result;
  }

  const sendSingle = async (targetId: string, msgText: string, parseMode: 'HTML' | undefined) => {
    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    const payload: any = {
      chat_id: targetId,
      text: msgText,
      disable_web_page_preview: true,
    };
    if (parseMode) payload.parse_mode = parseMode;
    return await axios.post(url, payload, { timeout: 8000 });
  };

  for (const originalChatId of chatIds) {
    let currentId = originalChatId;
    let delivered = false;

    // 1. Try sending with HTML formatting to provided ID
    try {
      await sendSingle(currentId, text, 'HTML');
      result.deliveredChatIds.push(currentId);
      delivered = true;
      console.log(`[Telegram Alert] Delivered successfully to chatId ${currentId}`);
    } catch (err: any) {
      const errData = err.response?.data || {};
      const desc = errData.description || err.message || '';
      console.warn(`[Telegram Alert] Initial send failed for ${currentId}: ${desc}`);

      // Case A: Group was migrated to Supergroup
      const migrateTo = errData.parameters?.migrate_to_chat_id;
      if (migrateTo) {
        try {
          const migStr = String(migrateTo);
          await sendSingle(migStr, text, 'HTML');
          result.deliveredChatIds.push(migStr);
          result.autoCorrectedChatIds[originalChatId] = migStr;
          delivered = true;
          console.log(`[Telegram Alert] Delivered to migrated Supergroup ID ${migStr}`);
        } catch (migErr: any) {
          console.error(`[Telegram Alert] Migrated send also failed:`, migErr.message);
        }
      }

      // Case B: Chat not found and missing minus sign (-) or -100 for supergroup
      if (!delivered && (desc.includes('chat not found') || desc.includes('chat_id is empty'))) {
        if (!currentId.startsWith('-')) {
          // 1. Try supergroup prefix -100 first
          const altSuperGroup = `-100${currentId}`;
          try {
            await sendSingle(altSuperGroup, text, 'HTML');
            result.deliveredChatIds.push(altSuperGroup);
            result.autoCorrectedChatIds[originalChatId] = altSuperGroup;
            delivered = true;
            console.log(`[Telegram Alert] Delivered successfully using auto-corrected Supergroup ID: ${altSuperGroup}`);
          } catch {
            // 2. Try basic group prefix -
            const altGroupWithMinus = `-${currentId}`;
            try {
              await sendSingle(altGroupWithMinus, text, 'HTML');
              result.deliveredChatIds.push(altGroupWithMinus);
              result.autoCorrectedChatIds[originalChatId] = altGroupWithMinus;
              delivered = true;
              console.log(`[Telegram Alert] Delivered successfully using auto-corrected ID: ${altGroupWithMinus}`);
            } catch (altErr: any) {
              console.warn(`[Telegram Alert] Auto-fix for chatId ${originalChatId} failed. Note: User must first send /start to the bot or use group ID with '-' or '-100'.`);
            }
          }
        } else if (currentId.startsWith('-100')) {
          // If -100 prefix was prematurely added to normal group
          const altBasicGroup = `-${currentId.replace(/^-100/, '')}`;
          try {
            await sendSingle(altBasicGroup, text, 'HTML');
            result.deliveredChatIds.push(altBasicGroup);
            result.autoCorrectedChatIds[originalChatId] = altBasicGroup;
            delivered = true;
            console.log(`[Telegram Alert] Delivered successfully using auto-corrected basic group ID: ${altBasicGroup}`);
          } catch {
            // ignore
          }
        }
      }

      // Case C: HTML parse error fallback to plain text
      if (!delivered && (desc.includes('can\'t parse entities') || desc.includes('unsupported start tag'))) {
        try {
          const plainText = text.replace(/<[^>]+>/g, '');
          await sendSingle(currentId, plainText, undefined);
          result.deliveredChatIds.push(currentId);
          delivered = true;
          console.log(`[Telegram Alert] Delivered fallback plain text to chatId ${currentId}`);
        } catch (plainErr: any) {
          console.error(`[Telegram Alert] Plain text fallback failed:`, plainErr.message);
        }
      }

      if (!delivered) {
        result.rawErrors?.push(errData);
        // Translate error into human-friendly explanation
        if (desc.includes('chat not found')) {
          result.errors.push(`Chat not found for "${originalChatId}". যদি এটি টেলিগ্রাম গ্রুপ হয়, তবে আইডির শুরুতে মাইনাস (-) চিহ্ন দিতে হবে (যেমন: -5487582348)।`);
        } else if (desc.includes('bot is not a member') || desc.includes('bot was kicked')) {
          result.errors.push(`বট এই গ্রুপে নেই বা কিক করা হয়েছে। অনুগ্রহ করে বটকে গ্রুপে অ্যাড করে আবার চেষ্টা করুন।`);
        } else if (desc.includes('bot was blocked by the user')) {
          result.errors.push(`টেলিগ্রামে বটকে ব্লক করা রয়েছে। টেলিগ্রামে বটটি ওপেন করে /start চাপুন।`);
        } else if (desc.includes('Unauthorized')) {
          result.errors.push(`Invalid Telegram Bot Token. @BotFather থেকে সঠিক টোকেন নিশ্চিত করুন।`);
        } else {
          result.errors.push(`Telegram Error for ${originalChatId}: ${desc || err.message}`);
        }
      }
    }
  }

  result.success = result.deliveredChatIds.length > 0;
  return result;
}

/**
 * Send an instant Telegram notification to admin's mobile phone or multiple team members / group
 */
export async function sendTelegramNotification(text: string, config?: NotificationConfig): Promise<boolean> {
  const result = await sendTelegramNotificationDetailed(text, config);
  return result.success;
}

import { renderDigitalReceiptPng, ReceiptOrderData } from './messengerReceiptService.js';

/**
 * Push a full Steadfast-booked order summary + official Digital Receipt PNG (with Steadfast CN ID) to Telegram.
 * ONLY called after the admin explicitly books an order with Steadfast Courier.
 */
export async function sendTelegramSteadfastReceipt(
  order: {
    orderNumber: string;
    customerName?: string;
    customerPhone?: string;
    customerAddress?: string;
    productName?: string;
    quantity?: number;
    deliveryLocation?: 'inside_dhaka' | 'outside_dhaka';
    deliveryCharge?: number;
    codAmount?: number;
    totalAmount?: number;
    steadfastConsignmentId?: string;
    steadfastTrackingCode?: string;
    createdAt?: string;
    status?: string;
    notes?: string;
  },
  config?: NotificationConfig
): Promise<{ success: boolean; method: 'photo' | 'text' | 'skipped'; error?: string }> {
  const token = config?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN;
  const rawChatId = config?.telegramOrderChatId || config?.telegramChatId || process.env.TELEGRAM_ORDER_CHAT_ID || process.env.TELEGRAM_CHAT_ID;

  if (!token || !rawChatId) {
    console.warn('[Telegram Steadfast Slip] Missing Telegram Bot Token or Chat ID.');
    return { success: false, method: 'skipped', error: 'Missing Telegram credentials' };
  }

  const qty = Math.max(1, Number(order.quantity || 1));
  const isInside = order.deliveryLocation === 'inside_dhaka';
  const dCharge =
    order.deliveryCharge !== undefined ? Number(order.deliveryCharge) : isInside ? 70 : 130;
  const totalAmount = Number(order.totalAmount || order.codAmount || 0);
  const unitPrice = Math.max(0, Math.round((totalAmount - dCharge) / qty));

  const receiptPayload: ReceiptOrderData = {
    orderNumber: order.orderNumber || 'GG-ORDER',
    customerName: order.customerName || 'Valued Customer',
    customerPhone: order.customerPhone || 'N/A',
    customerAddress: order.customerAddress || 'Bangladesh',
    productName: order.productName || 'Gift Ghor Product',
    productPrice: unitPrice > 0 ? unitPrice : totalAmount,
    quantity: qty,
    deliveryLocation: isInside ? 'inside_dhaka' : 'outside_dhaka',
    deliveryCharge: dCharge,
    totalAmount,
    createdAt: order.createdAt,
    status: 'steadfast_booked',
    steadfastConsignmentId: order.steadfastConsignmentId,
    steadfastTrackingCode: order.steadfastTrackingCode,
  };

  const cleanName = escapeTelegramHtml(receiptPayload.customerName);
  const cleanPhone = escapeTelegramHtml(receiptPayload.customerPhone);
  const cleanAddr = escapeTelegramHtml(receiptPayload.customerAddress);
  const cleanProd = escapeTelegramHtml(receiptPayload.productName);
  const trackingTarget = order.steadfastTrackingCode || order.steadfastConsignmentId || '';
  const trackingLink = trackingTarget
    ? `https://steadfast.com.bd/tracking?q=${encodeURIComponent(trackingTarget)}`
    : '';

  const caption =
    `🚚 <b>STEADFAST BOOKED — DIGITAL RECEIPT</b>\n\n` +
    `🆔 <b>Order:</b> <code>#${escapeTelegramHtml(receiptPayload.orderNumber)}</code>\n` +
    `📦 <b>Steadfast CN ID:</b> <code>${escapeTelegramHtml(order.steadfastConsignmentId || 'N/A')}</code>\n` +
    (order.steadfastTrackingCode
      ? `🏷️ <b>Tracking Code:</b> <code>${escapeTelegramHtml(order.steadfastTrackingCode)}</code>\n`
      : '') +
    `\n👤 <b>Customer:</b> ${cleanName}\n` +
    `📞 <b>Phone:</b> <code>${cleanPhone}</code>\n` +
    `📍 <b>Address:</b> ${cleanAddr}\n` +
    `🛍️ <b>Product:</b> ${cleanProd} (x${qty})\n` +
    `💵 <b>Total COD:</b> ৳${totalAmount} BDT\n` +
    (trackingLink ? `🔗 <b>Track:</b> ${trackingLink}\n` : '') +
    `\n🧾 <i>Steadfast CN ID সহ অফিসিয়াল ডিজিটাল রিসিট সংযুক্ত করা হলো।</i>`;

  let pngBuffer: Buffer | null = null;
  try {
    pngBuffer = await renderDigitalReceiptPng(receiptPayload);
  } catch (err: any) {
    console.warn('[Telegram Steadfast Slip] PNG render failed, falling back to text:', err?.message || err);
  }

  const tgConfig: NotificationConfig = {
    ...config,
    telegramChatId: rawChatId,
  };

  if (pngBuffer) {
    const chatIds = String(rawChatId)
      .split(/[\s,;\n\r]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const trySendPhoto = async (targetChatId: string): Promise<{ ok: boolean; errData?: any }> => {
      const form = new FormData();
      form.append('chat_id', targetChatId);
      form.append('caption', caption);
      form.append('parse_mode', 'HTML');
      form.append(
        'photo',
        new Blob([new Uint8Array(pngBuffer!)], { type: 'image/png' }),
        `GiftGhor_Steadfast_Receipt_${receiptPayload.orderNumber}.png`
      );
      const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form,
      });
      const json: any = await res.json().catch(() => ({}));
      return { ok: Boolean(res.ok && json?.ok), errData: json };
    };

    let anyPhotoDelivered = false;
    for (const origId of chatIds) {
      let sent = await trySendPhoto(origId);
      if (!sent.ok && sent.errData?.parameters?.migrate_to_chat_id) {
        sent = await trySendPhoto(String(sent.errData.parameters.migrate_to_chat_id));
      }
      if (!sent.ok && !origId.startsWith('-')) {
        sent = await trySendPhoto(`-100${origId}`);
        if (!sent.ok) sent = await trySendPhoto(`-${origId}`);
      }
      if (sent.ok) anyPhotoDelivered = true;
    }

    if (anyPhotoDelivered) {
      console.log(`[Telegram Steadfast Slip] ✅ Pushed Digital Receipt PNG + CN ID (${order.steadfastConsignmentId}) for #${receiptPayload.orderNumber}`);
      return { success: true, method: 'photo' };
    }
  }

  // Fallback to formatted HTML text message if photo upload failed
  const textRes = await sendTelegramNotificationDetailed(caption, tgConfig);
  return {
    success: textRes.success,
    method: 'text',
    error: textRes.errors.join('; ') || undefined,
  };
}

export const STORE_LOGO_URL =
  'https://assets.zatiqeasy.com/easy/uploads/166014/shops/17/1d/image-picker-ed22f09b-1f63-434f-a7be-20b2a18f6ae5-2923-0000007d81815f81-6520398227541206/original.png';

export interface EmailAttachment {
  filename: string;
  content: Buffer | string;
  contentType?: string;
  cid?: string;
}

/**
 * Unified email sender supporting Resend API, Custom SMTP, and Gmail,
 * sending from custom business domain (support@giftghorbd.com).
 */
export async function sendSystemEmail(
  options: {
    to: string | string[];
    subject: string;
    html: string;
    from?: string;
    attachments?: EmailAttachment[];
  },
  config?: EmailConfig
): Promise<{ success: boolean; method: string; error?: string }> {
  const resendApiKey = (config?.resendApiKey || process.env.RESEND_API_KEY || '').trim();
  const smtpHost = (config?.smtpHost || process.env.SMTP_HOST || '').trim();
  const smtpPort = Number(config?.smtpPort || process.env.SMTP_PORT || 587);
  const smtpUser = (config?.smtpUser || process.env.SMTP_USER || '').trim();
  const smtpPass = (config?.smtpPass || process.env.SMTP_PASS || '').trim();
  const defaultFrom = config?.smtpFrom || process.env.SMTP_FROM || 'Gift Ghor <support@giftghorbd.com>';
  const fromAddress = options.from || defaultFrom;
  const recipients = Array.isArray(options.to) ? options.to : [options.to];
  let lastError: string | undefined;

  // 1. Try Resend API if Resend API key is provided
  if (resendApiKey) {
    try {
      const resend = new Resend(resendApiKey);
      const resendAttachments = options.attachments?.map((att) => ({
        filename: att.filename,
        content: Buffer.isBuffer(att.content) ? att.content : Buffer.from(att.content),
        contentType: att.contentType,
      }));

      const res = await resend.emails.send({
        from: fromAddress,
        to: recipients,
        subject: options.subject,
        html: options.html,
        attachments: resendAttachments,
      });

      if (res.error) {
        lastError = `Resend API Error: ${res.error.message || JSON.stringify(res.error)}`;
        console.warn('[Resend API] Notice:', res.error);
      } else {
        console.log(`[Resend API] Email successfully sent to ${recipients.join(', ')}`);
        return { success: true, method: 'resend' };
      }
    } catch (err: any) {
      lastError = `Resend Exception: ${err?.message || err}`;
      console.warn('[Resend API] Send exception:', err?.message || err);
    }
  }

  // 2. Try Custom SMTP or Gmail SMTP via Nodemailer
  const gmailUser = (config?.gmailUser || process.env.GMAIL_USER || '').trim();
  const gmailPass = (config?.gmailAppPassword || process.env.GMAIL_APP_PASSWORD || '').trim().replace(/\s+/g, '');

  let transporter: any = null;
  let method = 'smtp';

  if (smtpHost && smtpUser && smtpPass) {
    transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
  } else if (gmailUser && gmailPass) {
    method = 'gmail';
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });
  }

  if (transporter) {
    try {
      await transporter.sendMail({
        from: fromAddress,
        to: recipients,
        subject: options.subject,
        html: options.html,
        attachments: options.attachments?.map((att) => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
          cid: att.cid,
        })),
      });
      console.log(`[${method.toUpperCase()} SMTP] Email successfully sent to ${recipients.join(', ')}`);
      return { success: true, method };
    } catch (err: any) {
      lastError = `${method.toUpperCase()} SMTP Error: ${err?.message || err}`;
      console.warn(`[${method.toUpperCase()} SMTP] Send error:`, err?.message || err);
      return { success: false, method, error: err?.message || String(err) };
    }
  }

  const errorReason = lastError || 'No email transport configured. Please configure Resend API Key or Gmail App Password in Admin Settings -> Integrations.';
  console.log(`[Email Notification] Email not sent: ${errorReason}`);
  return { success: false, method: 'none', error: errorReason };
}

/**
 * Send official Gift Ghor digital order receipt PNG via Email
 */
export async function sendOrderReceiptEmail(
  order: any,
  targetEmail: string,
  options?: {
    customSubject?: string;
    customNote?: string;
    senderName?: string;
  },
  config?: EmailConfig
): Promise<{ success: boolean; method: string; error?: string }> {
  try {
    const isInside = order.deliveryLocation === 'inside_dhaka';
    const deliveryCharge = Number(
      order.deliveryCharge !== undefined ? order.deliveryCharge : (isInside ? 70 : 130)
    );
    const subtotal = Number(order.productPrice || order.codAmount || 0);
    const grandTotal = Number(order.totalAmount || (subtotal + deliveryCharge));

    const orderData: ReceiptOrderData = {
      orderNumber: order.orderNumber || order.id || 'GG-Order',
      customerName: order.customerName || 'Customer',
      customerPhone: order.customerPhone || '',
      customerAddress: order.customerAddress || 'Bangladesh',
      productName: order.productName || 'Gift Item',
      productPrice: subtotal,
      quantity: Number(order.quantity || 1),
      deliveryLocation: isInside ? 'inside_dhaka' : 'outside_dhaka',
      deliveryCharge,
      totalAmount: grandTotal,
      createdAt: order.createdAt || new Date().toISOString(),
      status: order.status || 'confirmed',
    };

    let receiptPngBuffer: Buffer | null = null;
    try {
      receiptPngBuffer = await renderDigitalReceiptPng(orderData);
    } catch (e: any) {
      console.warn('[sendOrderReceiptEmail] Failed to render PNG receipt:', e?.message || e);
    }

    const subject = options?.customSubject || `🧾 Gift Ghor Digital Receipt - Order #${orderData.orderNumber}`;
    const formattedDate = new Date(orderData.createdAt || Date.now()).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Dhaka',
    });

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px 20px; background-color: #000000; border: 1px solid rgba(236, 165, 72, 0.35); border-radius: 14px; color: #FFFFFF;">
        <!-- Header with official store logo in corner -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; border-bottom: 1px solid rgba(236, 165, 72, 0.35); padding-bottom: 14px;">
          <tr>
            <td style="vertical-align: middle; width: 56px;">
              <img src="${STORE_LOGO_URL}" alt="Gift Ghor Logo" style="width: 48px; height: 48px; border-radius: 8px; object-fit: contain; display: block;" />
            </td>
            <td style="vertical-align: middle; padding-left: 12px;">
              <div style="color: #FFFFFF; font-size: 20px; font-weight: 800; letter-spacing: 0.5px; line-height: 1.2;">GIFT GHOR</div>
              <div style="color: #ECA548; font-size: 11px; font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; margin-top: 2px;">Official Digital Customer Receipt</div>
            </td>
            <td style="text-align: right; vertical-align: middle;">
              <span style="display: inline-block; border: 1px solid #ECA548; color: #FFFFFF; font-weight: 700; padding: 4px 10px; border-radius: 6px; font-size: 11px; letter-spacing: 0.5px; text-transform: uppercase;">
                ${String(orderData.status || 'CONFIRMED').toUpperCase()}
              </span>
            </td>
          </tr>
        </table>

        <!-- Order number and date -->
        <div style="margin-bottom: 18px;">
          <div style="color: #FFFFFF; font-size: 17px; font-weight: 800; letter-spacing: 0.5px;">Order #${orderData.orderNumber}</div>
          <div style="color: #9CA3AF; font-size: 12px; margin-top: 3px;">Date: ${formattedDate}</div>
        </div>

        ${options?.customNote ? `
          <div style="background-color: #0B0F17; border: 1px solid rgba(236, 165, 72, 0.35); border-radius: 8px; padding: 12px 14px; margin-bottom: 18px; font-size: 13px; color: #FFFFFF; line-height: 1.5;">
            <strong style="color: #ECA548;">Note:</strong> ${options.customNote}
          </div>
        ` : ''}

        <!-- Order details table with black background, subtle brand border, and 100% white text -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13.5px; background-color: #000000; border: 1px solid rgba(236, 165, 72, 0.35); border-radius: 8px; overflow: hidden;">
          <tr>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF; width: 140px;">Customer Name:</td>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); font-weight: 700; color: #FFFFFF;">${orderData.customerName}</td>
          </tr>
          <tr>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF;">Phone Number:</td>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); font-weight: 700; color: #FFFFFF;">${orderData.customerPhone}</td>
          </tr>
          <tr>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF;">Delivery Address:</td>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #FFFFFF;">${orderData.customerAddress}</td>
          </tr>
          <tr>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF;">Product:</td>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); font-weight: 700; color: #FFFFFF;">${orderData.productName} (Qty: ${orderData.quantity})</td>
          </tr>
          <tr>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF;">Delivery Charge:</td>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #FFFFFF;">৳${orderData.deliveryCharge} BDT (${isInside ? 'Inside Dhaka' : 'Outside Dhaka'})</td>
          </tr>
          <tr style="background-color: #0B0F17;">
            <td style="padding: 13px 14px; font-weight: 800; color: #FFFFFF; font-size: 14px;">Total COD Due:</td>
            <td style="padding: 13px 14px; font-size: 17px; font-weight: 900; color: #FFFFFF;">৳${orderData.totalAmount} BDT</td>
          </tr>
        </table>

        <!-- Receipt attachment notice box -->
        <div style="background-color: #000000; border: 1px solid rgba(236, 165, 72, 0.35); border-radius: 8px; padding: 13px 16px; text-align: center; margin-bottom: 22px;">
          <div style="color: #FFFFFF; font-size: 13px; font-weight: 700;">
            📎 Official Digital Order Receipt Attached (PNG)
          </div>
          <div style="color: #9CA3AF; font-size: 11px; margin-top: 3px;">
            Invoice #${orderData.orderNumber} &bull; Attached to this email
          </div>
        </div>

        <!-- Clean footer with white email address and team name only -->
        <div style="border-top: 1px solid rgba(236, 165, 72, 0.35); padding-top: 16px; text-align: center;">
          <div style="color: #FFFFFF; font-size: 13px; font-weight: 600; letter-spacing: 0.3px;">
            support@giftghorbd.com &bull; Gift Ghor Team
          </div>
          <div style="color: #9CA3AF; font-size: 11px; margin-top: 4px;">
            <a href="https://giftghorbd.com" style="color: #ECA548; text-decoration: none; font-weight: 600;">giftghorbd.com</a>
          </div>
        </div>
      </div>
    `;

    const attachments: EmailAttachment[] = [];
    if (receiptPngBuffer) {
      attachments.push({
        filename: `GiftGhor-Receipt-${orderData.orderNumber}.png`,
        content: receiptPngBuffer,
        contentType: 'image/png',
      });
    }

    return await sendSystemEmail(
      {
        to: targetEmail,
        subject,
        html,
        from: 'Gift Ghor <support@giftghorbd.com>',
        attachments,
      },
      config
    );
  } catch (err: any) {
    console.error('[sendOrderReceiptEmail] Error:', err);
    return { success: false, method: 'none', error: err?.message || String(err) };
  }
}

export interface EmailTestResult {
  success: boolean;
  message: string;
  recipients: string[];
  diagnostic?: string;
  error?: string;
}

function filterOutOrderChatId(rawChatId?: string, orderChatId?: string): string | undefined {
  if (!rawChatId) return undefined;
  if (!orderChatId) return rawChatId;

  const chatIds = rawChatId.split(/[,\s]+/).map(s => s.trim()).filter(Boolean);
  const filtered = chatIds.filter(id => {
    const s1 = id.replace(/['"]/g, '');
    const s2 = orderChatId.replace(/['"]/g, '');
    if (s1 === s2) return false;
    return s1.replace(/^-100/, '-') !== s2.replace(/^-100/, '-');
  });
  return filtered.length > 0 ? filtered.join(', ') : rawChatId;
}

/**
 * Send Low Stock / Inventory Alert directly to the order group
 */
export async function sendStockAlert(text: string, config?: NotificationConfig): Promise<boolean> {
  const stockTgConfig: NotificationConfig = {
    ...config,
    telegramChatId: config?.telegramOrderChatId || config?.telegramChatId,
  };
  return sendTelegramNotification(text, stockTgConfig);
}

/**
 * Send Steadfast Courier & Logistics Confirmation directly to the dedicated Logistics Group
 */
export async function sendTelegramLogisticsAlert(text: string, config?: NotificationConfig): Promise<boolean> {
  const logisticsTgConfig: NotificationConfig = {
    ...config,
    telegramChatId: config?.telegramLogisticsChatId || config?.telegramOrderChatId || config?.telegramChatId,
  };
  return sendTelegramNotification(text, logisticsTgConfig);
}

/**
 * Diagnostic test for Resend API, Custom SMTP, or Gmail credentials
 */
export async function testEmailNotification(config?: EmailConfig, targetEmail?: string): Promise<EmailTestResult> {
  const resendApiKey = (config?.resendApiKey || process.env.RESEND_API_KEY || '').trim();
  const smtpHost = (config?.smtpHost || process.env.SMTP_HOST || '').trim();
  const finalGmailUser = (config?.gmailUser || process.env.GMAIL_USER || '').trim();
  const rawPass = config?.gmailAppPassword || process.env.GMAIL_APP_PASSWORD || '';
  const finalGmailPass = rawPass.trim().replace(/\s+/g, '');

  if (!resendApiKey && !smtpHost && (!finalGmailUser || !finalGmailPass)) {
    return {
      success: false,
      message: 'Resend API Key, SMTP Host, অথবা Gmail credentials প্রদান করা হয়নি।',
      recipients: [],
      error: 'Missing email credentials',
      diagnostic: 'Integrations ট্যাবে আপনার Resend API Key, Custom SMTP সেটিংস অথবা Gmail App Password প্রদান করুন।',
    };
  }

  const targets = Array.from(new Set([
    ...(targetEmail ? [targetEmail.trim()] : []),
    ...NOTIFICATION_RECIPIENTS,
    ...(finalGmailUser ? [finalGmailUser] : []),
  ]));

  try {
    const subject = '🔔 Gift Ghor: Business Email System Verified (support@giftghorbd.com)';
    const htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px 20px; background-color: #000000; border: 1px solid rgba(236, 165, 72, 0.35); border-radius: 14px; color: #FFFFFF;">
        <!-- Header with official store logo in corner -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; border-bottom: 1px solid rgba(236, 165, 72, 0.35); padding-bottom: 14px;">
          <tr>
            <td style="vertical-align: middle; width: 56px;">
              <img src="${STORE_LOGO_URL}" alt="Gift Ghor Logo" style="width: 48px; height: 48px; border-radius: 8px; object-fit: contain; display: block;" />
            </td>
            <td style="vertical-align: middle; padding-left: 12px;">
              <div style="color: #FFFFFF; font-size: 20px; font-weight: 800; letter-spacing: 0.5px; line-height: 1.2;">GIFT GHOR</div>
              <div style="color: #ECA548; font-size: 11px; font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; margin-top: 2px;">Business Email Notification System</div>
            </td>
            <td style="text-align: right; vertical-align: middle;">
              <span style="display: inline-block; border: 1px solid #ECA548; color: #FFFFFF; font-weight: 700; padding: 4px 10px; border-radius: 6px; font-size: 11px; letter-spacing: 0.5px; text-transform: uppercase;">
                ONLINE
              </span>
            </td>
          </tr>
        </table>

        <!-- Body text -->
        <div style="margin-bottom: 20px;">
          <h2 style="color: #FFFFFF; font-size: 17px; font-weight: 800; margin-top: 0; margin-bottom: 10px;">
            Email System Verified Successfully
          </h2>
          <p style="color: #D1D5DB; font-size: 13.5px; line-height: 1.6; margin: 0;">
            Your Gift Ghor store email integration is active and operating. Instant order confirmations, digital receipts, and customer alerts will be dispatched from this channel.
          </p>
        </div>

        <!-- Connection details table -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 22px; font-size: 13px; background-color: #000000; border: 1px solid rgba(236, 165, 72, 0.35); border-radius: 8px; overflow: hidden;">
          <tr>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF; width: 130px;">Sender:</td>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); font-weight: 700; color: #FFFFFF;">support@giftghorbd.com</td>
          </tr>
          <tr>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF;">Recipients:</td>
            <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); font-weight: 700; color: #FFFFFF;">${targets.join(', ')}</td>
          </tr>
          <tr>
            <td style="padding: 11px 14px; color: #9CA3AF;">Timestamp:</td>
            <td style="padding: 11px 14px; color: #FFFFFF;">${new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })} BST</td>
          </tr>
        </table>

        <!-- Clean footer -->
        <div style="border-top: 1px solid rgba(236, 165, 72, 0.35); padding-top: 16px; text-align: center;">
          <div style="color: #FFFFFF; font-size: 13px; font-weight: 600; letter-spacing: 0.3px;">
            support@giftghorbd.com &bull; Gift Ghor Team
          </div>
          <div style="color: #9CA3AF; font-size: 11px; margin-top: 4px;">
            <a href="https://giftghorbd.com" style="color: #ECA548; text-decoration: none; font-weight: 600;">giftghorbd.com</a>
          </div>
        </div>
      </div>
    `;

    const sendRes = await sendSystemEmail(
      {
        to: targets,
        subject,
        html: htmlContent,
        from: 'Gift Ghor <support@giftghorbd.com>',
      },
      config
    );

    if (!sendRes.success) {
      throw new Error(sendRes.error || 'Failed to send test email');
    }

    console.log(`[testEmailNotification] Successfully sent test email to ${targets.join(', ')} via ${sendRes.method}`);

    return {
      success: true,
      message: `✅ Test email sent successfully to ${targets.join(', ')} via ${sendRes.method}!`,
      recipients: targets,
    };
  } catch (err: any) {
    const errMsg = String(err.message || err);
    console.error('[testEmailNotification] Error:', err);
    return {
      success: false,
      message: errMsg,
      recipients: targets,
      error: errMsg,
      diagnostic: `ইমেইল পাঠানোর ত্রুটি: ${errMsg}. Resend API Key অথবা SMTP কনফিগারেশন চেক করুন।`,
    };
  }
}

/**
 * Send New Order Captured Email
 */
export async function sendNewOrderEmail(order: {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  productName: string;
  quantity: number;
  codAmount: number;
  deliveryLocation: string;
  deliveryCharge: number;
  totalAmount: number;
  createdAt: string;
  notes?: string;
}, config?: EmailConfig) {
  const subject = `🛒 New Order Captured #${order.orderNumber} - Gift Ghor [${order.productName}]`;
  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px 20px; background-color: #000000; border: 1px solid rgba(236, 165, 72, 0.35); border-radius: 14px; color: #FFFFFF;">
      <!-- Header with official store logo in corner -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; border-bottom: 1px solid rgba(236, 165, 72, 0.35); padding-bottom: 14px;">
        <tr>
          <td style="vertical-align: middle; width: 56px;">
            <img src="${STORE_LOGO_URL}" alt="Gift Ghor Logo" style="width: 48px; height: 48px; border-radius: 8px; object-fit: contain; display: block;" />
          </td>
          <td style="vertical-align: middle; padding-left: 12px;">
            <div style="color: #FFFFFF; font-size: 20px; font-weight: 800; letter-spacing: 0.5px; line-height: 1.2;">GIFT GHOR</div>
            <div style="color: #ECA548; font-size: 11px; font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; margin-top: 2px;">New Order Captured &bull; Cash On Delivery</div>
          </td>
          <td style="text-align: right; vertical-align: middle;">
            <span style="display: inline-block; border: 1px solid #ECA548; color: #FFFFFF; font-weight: 700; padding: 4px 10px; border-radius: 6px; font-size: 11px; letter-spacing: 0.5px; text-transform: uppercase;">
              COD ORDER
            </span>
          </td>
        </tr>
      </table>

      <!-- Order number and date -->
      <div style="margin-bottom: 18px;">
        <div style="color: #FFFFFF; font-size: 17px; font-weight: 800; letter-spacing: 0.5px;">Order #${order.orderNumber}</div>
        <div style="color: #9CA3AF; font-size: 12px; margin-top: 3px;">
          Captured at: ${new Date(order.createdAt).toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })} BST
        </div>
      </div>

      <!-- Order details table with black background, subtle brand border, and 100% white text -->
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13.5px; background-color: #000000; border: 1px solid rgba(236, 165, 72, 0.35); border-radius: 8px; overflow: hidden;">
        <tr>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF; width: 140px;">Customer Name:</td>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); font-weight: 700; color: #FFFFFF;">${order.customerName || 'Customer'}</td>
        </tr>
        <tr>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF;">Phone Number:</td>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); font-weight: 700; color: #FFFFFF;">
            <a href="tel:${order.customerPhone}" style="color: #FFFFFF; text-decoration: none;">${order.customerPhone}</a>
          </td>
        </tr>
        <tr>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF;">Delivery Address:</td>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #FFFFFF;">${order.customerAddress}</td>
        </tr>
        <tr>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF;">Product Details:</td>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); font-weight: 700; color: #FFFFFF;">${order.productName} (Qty: ${order.quantity})</td>
        </tr>
        <tr>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #9CA3AF;">Delivery Zone:</td>
          <td style="padding: 11px 14px; border-bottom: 1px solid rgba(236, 165, 72, 0.2); color: #FFFFFF;">
            ${order.deliveryLocation === 'inside_dhaka' ? 'Inside Dhaka (৳70)' : 'Outside Dhaka (৳130)'}
          </td>
        </tr>
        <tr style="background-color: #0B0F17;">
          <td style="padding: 13px 14px; font-weight: 800; color: #FFFFFF; font-size: 14px;">Total COD Amount:</td>
          <td style="padding: 13px 14px; font-size: 17px; font-weight: 900; color: #FFFFFF;">৳${order.totalAmount} BDT</td>
        </tr>
        ${order.notes ? `
        <tr>
          <td style="padding: 11px 14px; color: #9CA3AF;">Order Notes:</td>
          <td style="padding: 11px 14px; color: #FFFFFF;">${order.notes}</td>
        </tr>` : ''}
      </table>

      <!-- Clean footer -->
      <div style="border-top: 1px solid rgba(236, 165, 72, 0.35); padding-top: 16px; text-align: center;">
        <div style="color: #FFFFFF; font-size: 13px; font-weight: 600; letter-spacing: 0.3px;">
          support@giftghorbd.com &bull; Gift Ghor Team
        </div>
        <div style="color: #9CA3AF; font-size: 11px; margin-top: 4px;">
          <a href="https://giftghorbd.com" style="color: #ECA548; text-decoration: none; font-weight: 600;">giftghorbd.com</a>
        </div>
      </div>
    </div>
  `;

  console.log(`[Email Notification] New order #${order.orderNumber} email notification to: ${NOTIFICATION_RECIPIENTS.join(', ')}`);

  // NOTE: Never send Telegram notification for orders before explicit Steadfast booking!

  let status = 'logged';
  const emailRes = await sendSystemEmail(
    {
      to: NOTIFICATION_RECIPIENTS,
      subject,
      html: htmlContent,
      from: 'Gift Ghor Orders <support@giftghorbd.com>',
    },
    config
  );
  if (emailRes.success) {
    status = 'sent';
    console.log(`[Email Notification] Order email sent successfully via ${emailRes.method}!`);
  } else {
    status = 'failed';
    console.warn(`[Email Notification] Email send notice:`, emailRes.error);
  }

  // Save to Firestore notifications
  await saveNotificationToFirestore({
    id: `notif-order-${Date.now()}`,
    type: 'order',
    recipients: NOTIFICATION_RECIPIENTS,
    subject,
    details: order,
    sentAt: new Date().toISOString(),
    status,
  });

  return { success: true, status };
}

/**
 * Send Live Agent / Human Request Alert (Telegram only — no email for message notifications)
 */
export async function sendLiveAgentAlertEmail(data: {
  sessionId: string;
  customerName?: string;
  customerPhone?: string;
  lastMessage: string;
  timestamp: string;
}, config?: EmailConfig) {
  // Send instant Telegram notification to phone (Message alerts use Telegram only, no email)
  const cleanAgentCustomer = escapeTelegramHtml(data.customerName || 'Store Visitor');
  const cleanAgentPhone = escapeTelegramHtml(data.customerPhone || '');
  const cleanAgentMessage = escapeTelegramHtml(data.lastMessage || '');
  const cleanAgentSession = escapeTelegramHtml(data.sessionId || '');

  const tgAgentText = `🚨 <b>CUSTOMER WANTS LIVE SUPPORT / HUMAN!</b>\n\n` +
    `👤 <b>Customer:</b> ${cleanAgentCustomer}\n` +
    (cleanAgentPhone ? `📞 <b>Phone:</b> ${cleanAgentPhone}\n` : '') +
    `💬 <b>Last Message:</b> "${cleanAgentMessage}"\n` +
    `🆔 <b>Session:</b> <code>${cleanAgentSession}</code>\n\n` +
    `👉 <i>Customer is waiting for your live response! Open Admin Panel to chat.</i>`;
  const supportTgConfig: NotificationConfig = {
    ...config,
    telegramChatId: filterOutOrderChatId(config?.telegramChatId, config?.telegramOrderChatId),
  };
  const tgOk = await sendTelegramNotification(tgAgentText, supportTgConfig).catch((e) => {
    console.warn('[Live Agent Telegram Alert] Failed:', e);
    return false;
  });

  await saveNotificationToFirestore({
    id: `notif-agent-${Date.now()}`,
    type: 'live_agent',
    recipients: ['telegram'],
    subject: `Live Support Request: ${data.customerName || 'Store Visitor'}`,
    details: data,
    sentAt: new Date().toISOString(),
    status: tgOk ? 'sent' : 'logged',
  });

  return { success: true, status: tgOk ? 'sent' : 'logged' };
}

/**
 * Send 2-Step Verification OTP Code Email via Resend API
 */
export async function sendOtpEmail(
  otp: string,
  targetEmail: string = 'giftghor6525@gmail.com',
  targetName: string = 'অ্যাডমিন',
  config?: EmailConfig
) {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const senderEmail = (process.env.RESEND_SENDER_EMAIL || 'no-reply@giftghorbd.com').trim();

  const subject = `🔑 [${otp}] আপনার GIFT GHOR Admin 2FA ওটিপি কোড`;
  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #E5E7EB; border-radius: 16px; background-color: #FFFFFF;">
      <div style="background-color: #111827; padding: 20px; border-radius: 12px; text-align: center;">
        <h1 style="color: #ECA548; margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 1px;">GIFT GHOR ADMIN</h1>
        <p style="color: #9CA3AF; margin: 4px 0 0 0; font-size: 13px;">Two-Factor Authentication Security</p>
      </div>

      <div style="padding: 28px 8px; text-align: center;">
        <p style="color: #1F2937; font-size: 16px; margin-bottom: 8px; font-weight: 700;">
          প্রিয় ${targetName || 'অ্যাডমিন'},
        </p>
        <p style="color: #4B5563; font-size: 13.5px; margin-bottom: 24px; line-height: 1.5;">
          Gift Ghor এডমিন প্যানেলে সিকিউর লগইন করার জন্য আপনার ৬-ডিজিটের গোপন সিকিউরিটি কোড (OTP) নিচে দেওয়া হলো:
        </p>

        <div style="display: inline-block; background-color: #FDF7EE; border: 2px dashed #ECA548; padding: 14px 36px; border-radius: 14px; font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #111827;">
          ${otp}
        </div>

        <p style="color: #6B7280; font-size: 12px; margin-top: 24px; line-height: 1.5;">
          ⏱️ এই কোডটির মেয়াদ ৫ মিনিট। এটি কারো সাথে শেয়ার করবেন না। আপনি ছাড়া অন্য কেউ চেষ্টা করে থাকলে আপনার এডমিন অ্যাকাউন্ট পাসওয়ার্ড পরিবর্তন করুন।
        </p>
      </div>

      <div style="border-top: 1px solid #F3F4F6; padding-top: 16px; text-align: center; font-size: 11px; color: #9CA3AF;">
        GIFT GHOR Official Admin Security • ${senderEmail}
      </div>
    </div>
  `;

  console.log(`[Email OTP] Dispatching 2FA OTP [${otp}] to ${targetName} <${targetEmail}> via Resend API (sender: ${senderEmail})`);

  let status = 'logged';
  const emailRes = await sendSystemEmail(
    {
      to: [targetEmail],
      subject,
      html: htmlContent,
      from: `GIFT GHOR Admin Security <${senderEmail}>`,
    },
    config
  );
  if (emailRes.success) {
    status = 'sent';
    console.log(`[Email OTP] OTP email sent successfully via ${emailRes.method} to ${targetEmail}`);
  } else {
    status = 'failed';
    console.warn(`[Email OTP] OTP email send notice:`, emailRes.error);
  }

  // Send Telegram instant alert
  const tgText = `🔐 <b>GIFT GHOR ADMIN 2FA OTP GENERATED</b>\n\n` +
    `👤 <b>Admin Name:</b> ${targetName}\n` +
    `📧 <b>Email:</b> ${targetEmail}\n` +
    `🔑 <b>OTP Code:</b> <code>${otp}</code>\n\n` +
    `⏰ <i>Valid for 5 minutes.</i>`;
  sendTelegramNotification(tgText).catch(() => {});

  // Save to Firestore notifications log
  await saveNotificationToFirestore({
    id: `notif-otp-${Date.now()}`,
    type: 'otp',
    recipients: [targetEmail],
    subject,
    details: { otp, targetName, targetEmail },
    sentAt: new Date().toISOString(),
    status,
  }).catch(() => {});

  return { success: true, status, otp };
}

/**
 * Customer chat message alert (Telegram/Email suppressed — Telegram is strictly reserved for explicit Live Agent support requests & Steadfast receipts)
 */
export async function sendCustomerMessageAlert(data: {
  sessionId: string;
  customerName?: string;
  customerPhone?: string;
  customerMessage: string;
  botReply?: string;
  needsAttention?: boolean;
  isNewChat?: boolean;
}, _config?: NotificationConfig) {
  console.log(`[sendCustomerMessageAlert] Suppressed Telegram/Email for routine message on session ${data.sessionId}`);
}

function escapeAlertHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Send instant Email + Telegram security alert on unauthorized admin login attempts
 * (1st attempt = warning alert; 2nd+ attempt = IP auto-blocked alert)
 */
export async function sendUnauthorizedLoginSecurityAlert(
  data: {
    attemptedEmail: string;
    ipAddress: string;
    location: string;
    isp?: string;
    method: string;
    reason: string;
    userAgent?: string;
    attemptNumber: number;
    blocked: boolean;
    timestamp: string;
    extraRecipients?: string[];
  },
  config?: EmailConfig
): Promise<{ emailSent: boolean; telegramSent: boolean }> {
  const bdtTime = new Date(data.timestamp).toLocaleString('en-BD', {
    timeZone: 'Asia/Dhaka',
    dateStyle: 'medium',
    timeStyle: 'medium',
  });

  const recipients = Array.from(
    new Set(
      [...NOTIFICATION_RECIPIENTS, ...(data.extraRecipients || [])]
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e.includes('@'))
    )
  );

  const statusHeading = data.blocked
    ? `🚫 IP BLOCKED — Unauthorized Admin Login Attempt #${data.attemptNumber}`
    : `⚠️ Security Warning — Unauthorized Admin Login Attempt #${data.attemptNumber}`;

  const subject = data.blocked
    ? `🚫 [IP BLOCKED] Gift Ghor Admin-এ ২য় বার অননুমোদিত লগইন চেষ্টা (${data.ipAddress})`
    : `⚠️ [Security Alert] Gift Ghor Admin-এ অননুমোদিত লগইন চেষ্টা (${data.attemptedEmail || data.ipAddress})`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #FECACA; border-radius: 14px; background-color: #FFFFFF;">
      <div style="background-color: ${data.blocked ? '#991B1B' : '#B45309'}; padding: 18px 20px; border-radius: 10px; color: #FFFFFF;">
        <h2 style="margin: 0; font-size: 17px; font-weight: 700;">${escapeAlertHtml(statusHeading)}</h2>
        <p style="margin: 4px 0 0 0; font-size: 12px; opacity: 0.9;">Gift Ghor Studio — Intrusion Detection & IP Firewall</p>
      </div>
      <div style="padding: 18px 4px; font-size: 13px; color: #1F2937; line-height: 1.6;">
        <p style="margin-top: 0;">
          ${data.blocked
            ? 'একই IP এড্রেস থেকে পরপর ২ বার অননুমোদিতভাবে অ্যাডমিন প্যানেলে প্রবেশের চেষ্টা করায় সিস্টেম স্বয়ংক্রিয়ভাবে IP-টি <strong>ব্লক</strong> করে দিয়েছে।'
            : 'অ্যাডমিন প্যানেলে একটি অননুমোদিত লগইনের চেষ্টা শনাক্ত করা হয়েছে। আরেকবার চেষ্টা করলে এই IP স্বয়ংক্রিয়ভাবে ব্লক হয়ে যাবে।'}
        </p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12.5px;">
          <tr><td style="padding: 7px 10px; border: 1px solid #E5E7EB; background: #F9FAFB; font-weight: 600;">Attempted Email</td><td style="padding: 7px 10px; border: 1px solid #E5E7EB; font-family: monospace;">${escapeAlertHtml(data.attemptedEmail || 'Unknown')}</td></tr>
          <tr><td style="padding: 7px 10px; border: 1px solid #E5E7EB; background: #F9FAFB; font-weight: 600;">IP Address</td><td style="padding: 7px 10px; border: 1px solid #E5E7EB; font-family: monospace; font-weight: 700; color: #DC2626;">${escapeAlertHtml(data.ipAddress)}</td></tr>
          <tr><td style="padding: 7px 10px; border: 1px solid #E5E7EB; background: #F9FAFB; font-weight: 600;">Location</td><td style="padding: 7px 10px; border: 1px solid #E5E7EB;">${escapeAlertHtml(data.location || 'Unknown Location')}</td></tr>
          ${data.isp ? `<tr><td style="padding: 7px 10px; border: 1px solid #E5E7EB; background: #F9FAFB; font-weight: 600;">ISP / Network</td><td style="padding: 7px 10px; border: 1px solid #E5E7EB;">${escapeAlertHtml(data.isp)}</td></tr>` : ''}
          <tr><td style="padding: 7px 10px; border: 1px solid #E5E7EB; background: #F9FAFB; font-weight: 600;">Method / Reason</td><td style="padding: 7px 10px; border: 1px solid #E5E7EB;">${escapeAlertHtml(data.method.toUpperCase())} — ${escapeAlertHtml(data.reason)}</td></tr>
          <tr><td style="padding: 7px 10px; border: 1px solid #E5E7EB; background: #F9FAFB; font-weight: 600;">Action Taken</td><td style="padding: 7px 10px; border: 1px solid #E5E7EB; font-weight: 700; color: ${data.blocked ? '#DC2626' : '#D97706'};">${data.blocked ? 'IP AUTO-BLOCKED (2nd Strike)' : '1st Attempt Logged & Alerted'}</td></tr>
          <tr><td style="padding: 7px 10px; border: 1px solid #E5E7EB; background: #F9FAFB; font-weight: 600;">Device / Browser</td><td style="padding: 7px 10px; border: 1px solid #E5E7EB; font-size: 11px; color: #4B5563;">${escapeAlertHtml(data.userAgent || 'Unknown')}</td></tr>
          <tr><td style="padding: 7px 10px; border: 1px solid #E5E7EB; background: #F9FAFB; font-weight: 600;">Time (BST)</td><td style="padding: 7px 10px; border: 1px solid #E5E7EB;">${escapeAlertHtml(bdtTime)}</td></tr>
        </table>
      </div>
      <div style="border-top: 1px solid #F3F4F6; padding-top: 12px; font-size: 11px; color: #6B7280;">
        Admin Panel → Login History → Unauthorised Logins ট্যাব থেকে চাইলে এই IP আনব্লক করতে পারবেন।
      </div>
    </div>
  `;

  const tgText =
    `${data.blocked ? '🚫 <b>IP AUTO-BLOCKED! (২য় বার অননুমোদিত লগইন চেষ্টা)</b>' : '⚠️ <b>SECURITY ALERT: অননুমোদিত অ্যাডমিন লগইন চেষ্টা!</b>'}\n\n` +
    `📧 <b>Attempted Email:</b> <code>${escapeTelegramHtml(data.attemptedEmail || 'Unknown')}</code>\n` +
    `🌐 <b>IP Address:</b> <code>${escapeTelegramHtml(data.ipAddress)}</code>\n` +
    `📍 <b>Location:</b> ${escapeTelegramHtml(data.location || 'Unknown')}\n` +
    (data.isp ? `🏢 <b>ISP:</b> ${escapeTelegramHtml(data.isp)}\n` : '') +
    `🔐 <b>Method:</b> ${escapeTelegramHtml(data.method.toUpperCase())}\n` +
    `❗ <b>Reason:</b> ${escapeTelegramHtml(data.reason)}\n` +
    `🛡️ <b>Status:</b> ${data.blocked ? '<b>IP BLOCKED IMMEDIATELY (Strike #2)</b>' : 'Warning #1 (Next unauthorized attempt will auto-block IP)'}\n` +
    `🕒 <b>Time:</b> ${escapeTelegramHtml(bdtTime)} BST`;

  const tgConfig: NotificationConfig = {
    ...config,
    telegramChatId: config?.telegramChatId || config?.telegramOrderChatId,
  };

  const [emailRes, tgOk] = await Promise.all([
    recipients.length > 0
      ? sendSystemEmail(
          {
            to: recipients,
            subject,
            html: htmlContent,
            from: 'Gift Ghor Security <support@giftghorbd.com>',
          },
          config
        ).catch((err) => {
          console.warn('[Security Alert Email] Failed:', err?.message || err);
          return { success: false };
        })
      : Promise.resolve({ success: false }),
    sendTelegramNotification(tgText, tgConfig).catch((err) => {
      console.warn('[Security Alert Telegram] Failed:', err?.message || err);
      return false;
    }),
  ]);

  return {
    emailSent: Boolean(emailRes?.success),
    telegramSent: Boolean(tgOk),
  };
}


