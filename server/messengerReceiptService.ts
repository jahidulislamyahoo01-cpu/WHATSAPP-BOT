import fs from 'fs';
import { Resvg } from '@resvg/resvg-js';
import {
  sendFacebookImageBuffer,
  sendFacebookMessage,
  sendFacebookReceiptTemplate,
} from './facebookService.js';
import {
  sendSunCoImageMessage,
  sendSunCoMessage,
  SunCoCredentials,
  uploadSunCoAttachment,
} from './zendeskService.js';
import {
  detectIsInsideDhaka,
  extractCatalogProductVariants,
  isValidRealCustomerName,
  matchProductInCatalog,
  normalizeBdPhone,
  validateProductAndVariantSelection,
} from './customerLiveTools.js';
import { verifyOrderIntegrity } from './bdGeoVerification.js';
import { signReceiptToken } from './securityUtils.js';

export interface DetectConfirmOrderResult {
  invoiceOrder?: ReceiptOrderData;
  orderRecord?: any;
  blockedReason?: string;
  missingFields?: string[];
  correctionReplyBangla?: string;
}

export interface ReceiptOrderData {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  productName: string;
  productPrice: number;
  quantity: number;
  variant?: string;
  imageUrl?: string;
  deliveryLocation: 'inside_dhaka' | 'outside_dhaka';
  deliveryCharge: number;
  totalAmount: number;
  createdAt?: string;
  status?: string;
  source?: string;
  advancedPay?: number;
  steadfastConsignmentId?: string;
  steadfastTrackingCode?: string;
  receiptSig?: string;
}

export const GIFT_GHOR_LOGO_URL =
  'https://assets.zatiqeasy.com/easy/uploads/166014/shops/17/1d/image-picker-ed22f09b-1f63-434f-a7be-20b2a18f6ae5-2923-0000007d81815f81-6520398227541206/original.png';

let cachedLogoDataUri: string | null = null;

async function getBrandLogoDataUri(): Promise<string | null> {
  if (cachedLogoDataUri) return cachedLogoDataUri;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(GIFT_GHOR_LOGO_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    const contentType = res.headers.get('content-type') || 'image/png';
    cachedLogoDataUri = `data:${contentType};base64,${Buffer.from(arr).toString('base64')}`;
    return cachedLogoDataUri;
  } catch {
    return null;
  }
}

function getAvailableFontFiles(): string[] {
  const candidates = [
    '/usr/share/fonts/truetype/noto/NotoSansBengali-Regular.ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
    '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-SemiBold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  ];
  return candidates.filter((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

function escapeXml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(4, maxChars - 3)) + '...';
  }
  return lines;
}

function convertBengaliDigitsLocal(str: string): string {
  const map: Record<string, string> = {
    '০': '0',
    '১': '1',
    '২': '2',
    '৩': '3',
    '৪': '4',
    '৫': '5',
    '৬': '6',
    '৭': '7',
    '৮': '8',
    '৯': '9',
  };
  return String(str || '').replace(/[০-৯]/g, (ch) => map[ch] ?? ch);
}

/**
 * Cleanly separates base product title & variant/colour so receipts match the clean 2-line format
 * (e.g. Title on line 1, "Colour: yellow" on line 2 — without duplicating "(yellow)" in the title).
 */
export function splitProductTitleAndVariant(
  rawProductName: string,
  explicitVariant?: string
): { title: string; variant?: string } {
  const cleanTitle = String(rawProductName || 'Gift Ghor Product').trim();
  let variant = String(explicitVariant || '').trim();

  const parenMatch = cleanTitle.match(/\(([^()]{1,40})\)\s*$/);
  if (parenMatch) {
    const inside = parenMatch[1].trim();
    if (variant && inside.toLowerCase() === variant.toLowerCase()) {
      return {
        title: cleanTitle.slice(0, parenMatch.index).trim(),
        variant,
      };
    }
    if (
      !variant &&
      /^(?:black|white|red|blue|yellow|pink|green|purple|lavender|brown|maroon|coffee|chocolate|cream|peach|mint|sky|grey|gray|navy|gold|silver|rose|beige|orange|magenta|olive|teal|khaki|ash|off[- ]?white|light\s+\w+|dark\s+\w+|কালো|সাদা|লাল|নীল|হলুদ|গোলাপি|সবুজ|বেগুনি|খয়েরি|কফি|মেরুন)$/i.test(
        inside
      )
    ) {
      variant = inside;
      return {
        title: cleanTitle.slice(0, parenMatch.index).trim(),
        variant,
      };
    }
  }

  return {
    title: cleanTitle,
    variant: variant || undefined,
  };
}

/**
 * Deterministic 21x21 QR matrix rects (3 standard finder corners + deterministic data modules)
 */
export function buildQrSvgModules(seedInput: string): string {
  const seedStr = String(seedInput || '314511546');
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const nextBit = () => {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    return (hash >>> 0) % 2 === 0;
  };

  const inFinderZone = (r: number, c: number) => {
    if (r <= 7 && c <= 7) return true;
    if (r <= 7 && c >= 13) return true;
    if (r >= 13 && c <= 7) return true;
    return false;
  };

  const parts: string[] = [
    '<rect width="21" height="21" fill="white"/>',
    // Top-left finder
    '<rect x="0" y="0" width="7" height="7" fill="black"/>',
    '<rect x="1" y="1" width="5" height="5" fill="white"/>',
    '<rect x="2" y="2" width="3" height="3" fill="black"/>',
    // Top-right finder
    '<rect x="14" y="0" width="7" height="7" fill="black"/>',
    '<rect x="15" y="1" width="5" height="5" fill="white"/>',
    '<rect x="16" y="2" width="3" height="3" fill="black"/>',
    // Bottom-left finder
    '<rect x="0" y="14" width="7" height="7" fill="black"/>',
    '<rect x="1" y="15" width="5" height="5" fill="white"/>',
    '<rect x="2" y="16" width="3" height="3" fill="black"/>',
  ];

  // Timing patterns
  for (let i = 8; i <= 12; i++) {
    if (i % 2 === 0) {
      parts.push(`<rect x="${i}" y="6" width="1" height="1" fill="black"/>`);
      parts.push(`<rect x="6" y="${i}" width="1" height="1" fill="black"/>`);
    }
  }

  for (let r = 0; r < 21; r++) {
    for (let c = 0; c < 21; c++) {
      if (inFinderZone(r, c) || r === 6 || c === 6) continue;
      if (nextBit()) {
        parts.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="black"/>`);
      }
    }
  }
  return parts.join('');
}

/**
 * Resolve public HTTPS base URL cleanly for external webhooks (SunCo, Messenger, Customer Invoice Links)
 */
export function resolvePublicReceiptBaseUrl(fallbackHost?: string): string {
  const customDomain = 'https://ai.giftghorbd.com';
  const candidates = [
    process.env.PUBLIC_BASE_URL,
    customDomain,
    process.env.APP_URL,
    process.env.RENDER_EXTERNAL_URL,
    fallbackHost,
  ];
  for (const raw of candidates) {
    const val = String(raw || '').trim().replace(/\/+$/, '');
    if (!val) continue;
    if (/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(val)) continue;
    if (/google\.com/i.test(val)) continue;
    // CRITICAL: Filter out any Render default subdomains (*.onrender.com) so customer receipts
    // ALWAYS use the verified custom domain https://ai.giftghorbd.com
    if (/onrender\.com/i.test(val)) continue;
    if (/^https?:\/\//i.test(val)) return val;
  }
  return customDomain;
}

/**
 * Render exact 1:1 Branded Digital Receipt PNG matching the official Gift Ghor Receipt PDF format
 */
export async function renderDigitalReceiptPng(order: ReceiptOrderData): Promise<Buffer> {
  const orderDate = order.createdAt ? new Date(order.createdAt) : new Date();
  const dd = String(orderDate.getDate()).padStart(2, '0');
  const mm = String(orderDate.getMonth() + 1).padStart(2, '0');
  const yyyy = orderDate.getFullYear();
  const formattedDate = `${dd}-${mm}-${yyyy}`;

  const unitPrice = Number(order.productPrice || 0);
  const qty = Math.max(1, Number(order.quantity || 1));
  const subtotal = unitPrice * qty;
  const isInside = order.deliveryLocation === 'inside_dhaka';
  const deliveryCharge =
    order.deliveryCharge !== undefined ? Number(order.deliveryCharge) : isInside ? 70 : 130;
  const grandTotal = Number(order.totalAmount || subtotal + deliveryCharge);
  const advancedPay = Number(order.advancedPay || 0);
  const duePay = Math.max(0, grandTotal - advancedPay);

  const numericInvoice = order.orderNumber
    ? order.orderNumber.replace(/\D/g, '') || '3178967'
    : '3178967';
  const trackingNumber =
    (order.steadfastTrackingCode && String(order.steadfastTrackingCode).trim()) ||
    (order.steadfastConsignmentId && String(order.steadfastConsignmentId).replace(/\D/g, '')) ||
    '30' + numericInvoice.padStart(7, '0');

  const logoDataUri = await getBrandLogoDataUri();
  const { title: cleanProdTitle, variant: resolvedVariant } = splitProductTitleAndVariant(
    order.productName || 'Gift Ghor Item',
    order.variant
  );

  const rawCustName = String(order.customerName || (order as any).name || 'Customer').trim() || 'Customer';
  const rawCustPhone = String(order.customerPhone || (order as any).phone || '').trim() || 'N/A';
  const rawCustAddr = String(order.customerAddress || (order as any).address || '').trim() || 'N/A';

  const custNameLines = wrapLines(rawCustName, 32, 2);
  const custAddrLines = wrapLines(rawCustAddr, 36, 4);
  const productTitleLines = wrapLines(cleanProdTitle, 44, 3);
  const variantLine = resolvedVariant ? wrapLines(`Colour: ${resolvedVariant}`, 44, 1)[0] : '';

  const billBodyHeight =
    20 + custNameLines.length * 18 + 20 + custAddrLines.length * 18 + 14;
  const fromBodyHeight = 20 + 20 + 20 + 20 + 14;
  const billBoxHeight = Math.max(106, 34 + Math.max(billBodyHeight, fromBodyHeight));
  const productRowHeight = Math.max(58, 22 + productTitleLines.length * 19 + (variantLine ? 18 : 0));

  const W = 794;
  const pad = 42;
  const contentW = W - pad * 2; // 710

  const headerTop = 36;
  const divider1Y = headerTop + 108;
  const boxesY = divider1Y + 20;
  const boxGap = 18;
  const boxW = (contentW - boxGap) / 2;
  const rightBoxX = pad + boxW + boxGap;

  const tableY = boxesY + billBoxHeight + 22;
  const tableHeaderH = 34;
  const tableEndY = tableY + tableHeaderH + productRowHeight;

  const totalsY = tableEndY + 28;
  const totalsRowGap = 24;
  const divider2Y = totalsY + totalsRowGap * 5 + 14;
  const footerY = divider2Y + 28;
  const H = footerY + 64;

  // Bill To dynamic text lines
  let billTextY = boxesY + 56;
  const billNameSvg = custNameLines
    .map((line, i) => {
      const y = billTextY + i * 18;
      return `<text x="${rightBoxX + 12}" y="${y}" font-size="12.5" font-weight="500" fill="#111827" font-family="Noto Sans Bengali, Noto Sans, DejaVu Sans, sans-serif">${escapeXml(line)}</text>`;
    })
    .join('');
  billTextY += custNameLines.length * 18 + 3;
  const billPhoneSvg = `<text x="${rightBoxX + 12}" y="${billTextY}" font-size="12.5" fill="#111827" font-family="Noto Sans, DejaVu Sans, sans-serif">${escapeXml(rawCustPhone)}</text>`;
  billTextY += 20;
  const billAddrSvg = custAddrLines
    .map((line, i) => {
      const y = billTextY + i * 18;
      return `<text x="${rightBoxX + 12}" y="${y}" font-size="12" fill="#111827" font-family="Noto Sans Bengali, Noto Sans, DejaVu Sans, sans-serif">${escapeXml(line)}</text>`;
    })
    .join('');

  // Table columns: No. (46) | Description (360) | QTY (58) | Unit Price (123) | Amount (123) = 710
  const col1 = pad;
  const col2 = col1 + 46;
  const col3 = col2 + 360;
  const col4 = col3 + 58;
  const col5 = col4 + 123;
  const col6 = W - pad;

  const prodStartY = tableY + tableHeaderH + 22;
  const prodLinesSvg = productTitleLines
    .map((line, i) => {
      const y = prodStartY + i * 19;
      return `<text x="${col2 + 10}" y="${y}" font-size="12.5" font-weight="500" fill="#111827" font-family="Noto Sans Bengali, Noto Sans, DejaVu Sans, sans-serif">${escapeXml(line)}</text>`;
    })
    .join('');
  const variantSvg = variantLine
    ? `<text x="${col2 + 10}" y="${prodStartY + productTitleLines.length * 19 + 1}" font-size="11" fill="#374151" font-family="Noto Sans Bengali, Noto Sans, DejaVu Sans, sans-serif">${escapeXml(variantLine)}</text>`
    : '';

  const qrBoxSize = 84;
  const qrX = W - pad - qrBoxSize;
  const qrY = headerTop - 2;
  const qrModules = buildQrSvgModules(`${numericInvoice}-${trackingNumber}`);

  const totalsLabelX = W - pad - 245;
  const totalsValX = W - pad;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>

  ${
    logoDataUri
      ? `<image href="${logoDataUri}" x="${pad}" y="${headerTop}" width="46" height="46" preserveAspectRatio="xMidYMid meet"/>`
      : `<rect x="${pad}" y="${headerTop}" width="46" height="46" rx="8" fill="#B91C1C"/>
         <text x="${pad + 23}" y="${headerTop + 29}" text-anchor="middle" font-size="18" font-weight="800" fill="#FFFFFF" font-family="Noto Sans, sans-serif">GG</text>`
  }
  <text x="${pad}" y="${headerTop + 88}" font-size="13" fill="#111827" font-family="Noto Sans, DejaVu Sans, sans-serif">Date: ${escapeXml(formattedDate)}</text>

  <text x="${W / 2}" y="${headerTop + 14}" text-anchor="middle" font-size="13" fill="#111827" font-family="Noto Sans, sans-serif">Invoice Number:</text>
  <text x="${W / 2}" y="${headerTop + 44}" text-anchor="middle" font-size="22" font-weight="500" fill="#000000" font-family="Noto Sans, DejaVu Sans, sans-serif">${escapeXml(numericInvoice)}</text>

  <g transform="translate(${qrX}, ${qrY})">
    <rect x="0" y="0" width="${qrBoxSize}" height="${qrBoxSize}" fill="#FFFFFF" stroke="#000000" stroke-width="1.2"/>
    <g transform="translate(6, 6) scale(3.4285)">
      ${qrModules}
    </g>
    <text x="${qrBoxSize / 2}" y="${qrBoxSize + 19}" text-anchor="middle" font-size="13" font-weight="400" fill="#111827" font-family="Noto Sans, DejaVu Sans, sans-serif">${escapeXml(trackingNumber)}</text>
  </g>

  <line x1="${pad}" y1="${divider1Y}" x2="${W - pad}" y2="${divider1Y}" stroke="#d1d5db" stroke-width="1"/>

  <rect x="${pad}" y="${boxesY}" width="${boxW}" height="${billBoxHeight}" fill="#FFFFFF" stroke="#374151" stroke-width="1"/>
  <line x1="${pad}" y1="${boxesY + 34}" x2="${pad + boxW}" y2="${boxesY + 34}" stroke="#374151" stroke-width="1"/>
  <text x="${pad + 12}" y="${boxesY + 22}" font-size="13" font-weight="700" fill="#111827" font-family="Noto Sans, sans-serif">From</text>
  <text x="${pad + 12}" y="${boxesY + 56}" font-size="12.5" font-weight="500" fill="#111827" font-family="Noto Sans, sans-serif">GIFT GHOR</text>
  <text x="${pad + 12}" y="${boxesY + 76}" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">MogBazar,Dhaka</text>
  <text x="${pad + 12}" y="${boxesY + 96}" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">+8801522126525</text>

  <rect x="${rightBoxX}" y="${boxesY}" width="${boxW}" height="${billBoxHeight}" fill="#FFFFFF" stroke="#374151" stroke-width="1"/>
  <line x1="${rightBoxX}" y1="${boxesY + 34}" x2="${rightBoxX + boxW}" y2="${boxesY + 34}" stroke="#374151" stroke-width="1"/>
  <text x="${rightBoxX + 12}" y="${boxesY + 22}" font-size="13" font-weight="700" fill="#111827" font-family="Noto Sans, sans-serif">Bill To</text>
  ${billNameSvg}
  ${billPhoneSvg}
  ${billAddrSvg}

  <rect x="${pad}" y="${tableY}" width="${contentW}" height="${tableHeaderH}" fill="#FFFFFF" stroke="#1f2937" stroke-width="1"/>
  <rect x="${pad}" y="${tableY + tableHeaderH}" width="${contentW}" height="${productRowHeight}" fill="#FFFFFF" stroke="#1f2937" stroke-width="1"/>
  <line x1="${col2}" y1="${tableY}" x2="${col2}" y2="${tableEndY}" stroke="#1f2937" stroke-width="1"/>
  <line x1="${col3}" y1="${tableY}" x2="${col3}" y2="${tableEndY}" stroke="#1f2937" stroke-width="1"/>
  <line x1="${col4}" y1="${tableY}" x2="${col4}" y2="${tableEndY}" stroke="#1f2937" stroke-width="1"/>
  <line x1="${col5}" y1="${tableY}" x2="${col5}" y2="${tableEndY}" stroke="#1f2937" stroke-width="1"/>

  <text x="${(col1 + col2) / 2}" y="${tableY + 22}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#111827" font-family="Noto Sans, sans-serif">No.</text>
  <text x="${(col2 + col3) / 2}" y="${tableY + 22}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#111827" font-family="Noto Sans, sans-serif">Product Description</text>
  <text x="${(col3 + col4) / 2}" y="${tableY + 22}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#111827" font-family="Noto Sans, sans-serif">QTY</text>
  <text x="${(col4 + col5) / 2}" y="${tableY + 22}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#111827" font-family="Noto Sans, sans-serif">Unit Price</text>
  <text x="${(col5 + col6) / 2}" y="${tableY + 22}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#111827" font-family="Noto Sans, sans-serif">Amount</text>

  <text x="${(col1 + col2) / 2}" y="${prodStartY + 4}" text-anchor="middle" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">1</text>
  ${prodLinesSvg}
  ${variantSvg}
  <text x="${(col3 + col4) / 2}" y="${prodStartY + 4}" text-anchor="middle" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">${qty}</text>
  <text x="${col4 + 10}" y="${prodStartY + 4}" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">BDT</text>
  <text x="${col5 - 10}" y="${prodStartY + 4}" text-anchor="end" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">${unitPrice.toFixed(2)}</text>
  <text x="${col5 + 10}" y="${prodStartY + 4}" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">BDT</text>
  <text x="${col6 - 10}" y="${prodStartY + 4}" text-anchor="end" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">${subtotal.toFixed(2)}</text>

  <text x="${totalsLabelX}" y="${totalsY}" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">Sub Total</text>
  <text x="${totalsValX}" y="${totalsY}" text-anchor="end" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">BDT ${subtotal.toFixed(2)}</text>

  <text x="${totalsLabelX}" y="${totalsY + totalsRowGap}" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">Delivery Charge</text>
  <text x="${totalsValX}" y="${totalsY + totalsRowGap}" text-anchor="end" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">BDT ${deliveryCharge.toFixed(2)}</text>

  <text x="${totalsLabelX}" y="${totalsY + totalsRowGap * 2}" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">Grand Total</text>
  <text x="${totalsValX}" y="${totalsY + totalsRowGap * 2}" text-anchor="end" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">BDT ${grandTotal.toFixed(2)}</text>

  <text x="${totalsLabelX}" y="${totalsY + totalsRowGap * 3}" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">Advanced Pay</text>
  <text x="${totalsValX}" y="${totalsY + totalsRowGap * 3}" text-anchor="end" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">BDT ${advancedPay.toFixed(2)}</text>

  <text x="${totalsLabelX}" y="${totalsY + totalsRowGap * 4}" font-size="12.5" font-weight="500" fill="#111827" font-family="Noto Sans, sans-serif">Due Pay</text>
  <text x="${totalsValX}" y="${totalsY + totalsRowGap * 4}" text-anchor="end" font-size="12.5" font-weight="500" fill="#111827" font-family="Noto Sans, sans-serif">BDT ${duePay.toFixed(2)}</text>

  <line x1="${pad}" y1="${divider2Y}" x2="${W - pad}" y2="${divider2Y}" stroke="#d1d5db" stroke-width="1"/>

  <text x="${W / 2}" y="${footerY}" text-anchor="middle" font-size="12.5" fill="#111827" font-family="Noto Sans, sans-serif">Thank you!</text>
  <text x="${W / 2}" y="${footerY + 24}" text-anchor="middle" font-size="12" fill="#111827" font-family="Noto Sans, sans-serif">+8801522126525 | support@giftghorbd.com</text>
</svg>`;

  const fontFiles = getAvailableFontFiles();
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1080 },
    font: {
      fontFiles,
      loadSystemFonts: true,
      defaultFontFamily: 'Noto Sans Bengali',
    },
  });
  return resvg.render().asPng();
}

/**
 * Send Digital Receipt directly to Facebook Messenger (PNG Image primary + Native Receipt Template & Text fallback)
 */
export async function deliverDigitalReceiptToMessenger(params: {
  psid: string;
  order: ReceiptOrderData;
  pageAccessToken: string;
  session?: any;
  saveDB?: (db: any) => void;
  DB?: any;
  syncSession?: (session: any) => void;
  markBotSentMessageId?: (mid?: string) => void;
  publicBaseUrl?: string;
}): Promise<{ success: boolean; method: 'image' | 'receipt_template' | 'text' | 'skipped' | 'failed'; messageId?: string; error?: string }> {
  const { psid, order, pageAccessToken, session, saveDB, DB, syncSession, markBotSentMessageId, publicBaseUrl } = params;
  if (!psid || !pageAccessToken || !order?.orderNumber) {
    return { success: false, method: 'failed', error: 'Missing psid, token, or orderNumber' };
  }

  if (session) {
    if (!Array.isArray(session.sentReceiptOrderNumbers)) {
      session.sentReceiptOrderNumbers = [];
    }
    if (session.sentReceiptOrderNumbers.includes(order.orderNumber)) {
      return { success: true, method: 'skipped' };
    }
  }

  const recordReceiptSent = (method: string, messageId?: string, textNote?: string) => {
    if (messageId) markBotSentMessageId?.(messageId);
    if (session) {
      if (!Array.isArray(session.sentReceiptOrderNumbers)) session.sentReceiptOrderNumbers = [];
      if (!session.sentReceiptOrderNumbers.includes(order.orderNumber)) {
        session.sentReceiptOrderNumbers.push(order.orderNumber);
      }
      const nowIso = new Date().toISOString();
      const receiptMsg = {
        id: messageId || `msg-receipt-fb-${Date.now()}`,
        sessionId: session.id,
        sender: 'bot' as const,
        text:
          textNote ||
          `🧾 আপনার অফিসিয়াল ডিজিটাল রিসিট (#${order.orderNumber}) — মোট: ৳${order.totalAmount} (COD)`,
        timestamp: nowIso,
        platformMessageId: messageId,
        receiptOrder: order,
        repliedVia: `messenger_receipt_${method}`,
      };
      session.messages.push(receiptMsg);
      session.lastOutgoingMsgId = receiptMsg.id;
      session.lastOutgoingAt = nowIso;
      session.lastActivity = nowIso;
      if (DB && saveDB) saveDB(DB);
      if (syncSession) syncSession(session);
    }
  };

  try {
    const pngBuffer = await renderDigitalReceiptPng(order);
    const imgRes = await sendFacebookImageBuffer(psid, pngBuffer, pageAccessToken, {
      filename: `GiftGhor_Receipt_${order.orderNumber}.png`,
      mimeType: 'image/png',
      metadata: 'GIFTGHOR_DIGITAL_RECEIPT',
    });
    if (imgRes.success) {
      console.log(`[Messenger Digital Receipt] ✅ Sent PNG Receipt for #${order.orderNumber} to PSID ${psid}`);
      recordReceiptSent('image', imgRes.messageId);
      return { success: true, method: 'image', messageId: imgRes.messageId };
    }
    console.warn('[Messenger Digital Receipt] Image upload returned error, trying Receipt Template:', imgRes.error);
  } catch (err: any) {
    console.warn('[Messenger Digital Receipt] PNG render/upload exception, falling back:', err?.message || err);
  }

  try {
    const unitPrice = Number(order.productPrice || 0);
    const qty = Math.max(1, Number(order.quantity || 1));
    const subtotal = unitPrice * qty;
    const isInside = order.deliveryLocation === 'inside_dhaka';
    const numericInvoice = order.orderNumber.replace(/\D/g, '') || order.orderNumber;
    const base = resolvePublicReceiptBaseUrl(publicBaseUrl);
    const sig = encodeURIComponent(signReceiptToken(numericInvoice));
    const orderUrl = `${base}/api/invoice/view/${encodeURIComponent(numericInvoice)}?sig=${sig}`;

    const tplRes = await sendFacebookReceiptTemplate(psid, pageAccessToken, {
      recipientName: order.customerName || 'Valued Customer',
      orderNumber: order.orderNumber,
      paymentMethod: 'Cash on Delivery (COD)',
      orderUrl,
      addressLine: order.customerAddress || 'Dhaka',
      city: isInside ? 'Dhaka' : 'Bangladesh',
      subtotal,
      shippingCost: Number(order.deliveryCharge || (isInside ? 70 : 130)),
      totalCost: Number(order.totalAmount || subtotal + (isInside ? 70 : 130)),
      items: [
        {
          title: order.productName,
          subtitle: order.variant ? `Colour: ${order.variant}` : 'Gift Ghor Official Product',
          quantity: qty,
          price: unitPrice,
          imageUrl: order.imageUrl,
        },
      ],
    });
    if (tplRes.success) {
      console.log(`[Messenger Digital Receipt] ✅ Sent Native Receipt Template for #${order.orderNumber} to PSID ${psid}`);
      recordReceiptSent('receipt_template', tplRes.messageId);
      return { success: true, method: 'receipt_template', messageId: tplRes.messageId };
    }
    console.warn('[Messenger Digital Receipt] Receipt Template error, using formatted text fallback:', tplRes.error);
  } catch (err: any) {
    console.warn('[Messenger Digital Receipt] Receipt Template exception:', err?.message || err);
  }

  const unitPrice = Number(order.productPrice || 0);
  const qty = Math.max(1, Number(order.quantity || 1));
  const subtotal = unitPrice * qty;
  const formattedTextReceipt =
    `🧾 GIFT GHOR — অফিসিয়াল ডিজিটাল রিসিট\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `ইনভয়েস নং: #${order.orderNumber}\n` +
    `কাস্টমার: ${order.customerName}\n` +
    `মোবাইল: ${order.customerPhone}\n` +
    `ঠিকানা: ${order.customerAddress}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `পণ্য: ${order.productName} (x${qty})\n` +
    `পণ্যের মূল্য: ৳${subtotal}\n` +
    `ডেলিভারি চার্জ: ৳${order.deliveryCharge}\n` +
    `সর্বমোট (COD): ৳${order.totalAmount}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `হেল্পলাইন: +8801522126525 | support@giftghorbd.com`;

  const txtRes = await sendFacebookMessage(psid, formattedTextReceipt, pageAccessToken, {
    isBot: true,
    metadata: 'GIFTGHOR_DIGITAL_RECEIPT',
  });
  if (txtRes.success) {
    recordReceiptSent('text', txtRes.messageId, formattedTextReceipt);
    return { success: true, method: 'text', messageId: txtRes.messageId };
  }
  return { success: false, method: 'failed', error: txtRes.error };
}

/**
 * Send exact-design Digital Receipt PNG directly via Zendesk Sunshine Conversations
 * (Messenger / Instagram / WhatsApp / Web Messaging connected through Zendesk)
 */
export async function deliverDigitalReceiptToSunCo(params: {
  creds: SunCoCredentials;
  conversationId: string;
  order: ReceiptOrderData;
  session?: any;
  saveDB?: (db: any) => void;
  DB?: any;
  syncSession?: (session: any) => void;
  markBotSentMessageId?: (mid?: string) => void;
  recordSentEchoText?: (text: string) => void;
  publicBaseUrl?: string;
}): Promise<{ success: boolean; method: 'image_upload' | 'image_url' | 'text' | 'skipped' | 'failed'; messageId?: string; error?: string }> {
  const {
    creds,
    conversationId,
    order,
    session,
    saveDB,
    DB,
    syncSession,
    markBotSentMessageId,
    recordSentEchoText,
    publicBaseUrl,
  } = params;

  const cleanConvId = String(conversationId || '').trim();
  if (!cleanConvId || !order?.orderNumber) {
    return { success: false, method: 'failed', error: 'Missing conversationId or orderNumber' };
  }

  if (session) {
    if (!Array.isArray(session.sentReceiptOrderNumbers)) {
      session.sentReceiptOrderNumbers = [];
    }
    if (session.sentReceiptOrderNumbers.includes(order.orderNumber)) {
      return { success: true, method: 'skipped' };
    }
  }

  const base = resolvePublicReceiptBaseUrl(publicBaseUrl);
  const numericInvoice = order.orderNumber.replace(/\D/g, '') || order.orderNumber;
  const sig = encodeURIComponent(signReceiptToken(numericInvoice));
  const viewUrl = `${base}/api/invoice/view/${encodeURIComponent(numericInvoice)}?sig=${sig}`;
  const publicPngUrl = `${base}/api/orders/${encodeURIComponent(order.orderNumber)}/receipt.png?sig=${sig}`;
  const altText = `Gift Ghor Official Receipt #${numericInvoice}`;

  const recordReceiptSent = (method: string, messageId?: string, textNote?: string) => {
    if (messageId) markBotSentMessageId?.(messageId);
    if (session) {
      if (!Array.isArray(session.sentReceiptOrderNumbers)) session.sentReceiptOrderNumbers = [];
      if (!session.sentReceiptOrderNumbers.includes(order.orderNumber)) {
        session.sentReceiptOrderNumbers.push(order.orderNumber);
      }
      const nowIso = new Date().toISOString();
      const receiptMsg = {
        id: `sc-receipt-${messageId || Date.now()}`,
        sessionId: session.id,
        sender: 'bot' as const,
        text:
          textNote ||
          `🧾 আপনার অফিসিয়াল ডিজিটাল রিসিট (#${order.orderNumber}) — মোট: BDT ${Number(order.totalAmount || 0).toFixed(2)}\nইনভয়েস লিংক: ${viewUrl}`,
        timestamp: nowIso,
        platformMessageId: messageId,
        receiptOrder: order,
        repliedVia: `zendesk_sunco_receipt_${method}`,
      };
      session.messages.push(receiptMsg);
      session.lastOutgoingMsgId = receiptMsg.id;
      session.lastOutgoingAt = nowIso;
      session.lastActivity = nowIso;
      if (DB && saveDB) saveDB(DB);
      if (syncSession) syncSession(session);
    }
  };

  // 1. Primary: Render PNG & upload directly via SunCo Attachments API (fastest CDN delivery to Messenger/IG/WA)
  try {
    const pngBuffer = await renderDigitalReceiptPng(order);
    const uploadRes = await uploadSunCoAttachment(
      creds,
      pngBuffer,
      `GiftGhor_Receipt_${numericInvoice}.png`,
      'image/png'
    );
    if (uploadRes.success && uploadRes.mediaUrl) {
      recordSentEchoText?.(altText);
      const imgRes = await sendSunCoImageMessage(
        creds,
        cleanConvId,
        uploadRes.mediaUrl,
        altText,
        'Gift Ghor'
      );
      if (imgRes.success) {
        console.log(`[SunCo Digital Receipt] ✅ Sent uploaded PNG Receipt #${order.orderNumber} to ${cleanConvId}`);
        recordReceiptSent('image_upload', imgRes.messageId);
        return { success: true, method: 'image_upload', messageId: imgRes.messageId };
      }
      console.warn('[SunCo Digital Receipt] Uploaded attachment send error:', imgRes.error);
    } else {
      console.warn('[SunCo Digital Receipt] SunCo attachment upload failed, trying public PNG URL:', uploadRes.error);
    }
  } catch (err: any) {
    console.warn('[SunCo Digital Receipt] PNG upload exception, trying public PNG URL:', err?.message || err);
  }

  // 2. Secondary: Send public HTTPS receipt PNG URL directly via SunCo image message
  try {
    recordSentEchoText?.(altText);
    const urlImgRes = await sendSunCoImageMessage(creds, cleanConvId, publicPngUrl, altText, 'Gift Ghor');
    if (urlImgRes.success) {
      console.log(`[SunCo Digital Receipt] ✅ Sent public PNG Receipt URL #${order.orderNumber} to ${cleanConvId}`);
      recordReceiptSent('image_url', urlImgRes.messageId);
      return { success: true, method: 'image_url', messageId: urlImgRes.messageId };
    }
    console.warn('[SunCo Digital Receipt] Public image URL send error, falling back to text receipt:', urlImgRes.error);
  } catch (err: any) {
    console.warn('[SunCo Digital Receipt] Public image URL exception:', err?.message || err);
  }

  // 3. Fallback: Formatted text receipt + direct invoice link
  const unitPrice = Number(order.productPrice || 0);
  const qty = Math.max(1, Number(order.quantity || 1));
  const subtotal = unitPrice * qty;
  const { title: cleanProdTitle, variant: resolvedVariant } = splitProductTitleAndVariant(
    order.productName,
    order.variant
  );
  const formattedTextReceipt =
    `🧾 GIFT GHOR — Official Invoice\n` +
    `Invoice Number: ${numericInvoice}\n` +
    `Customer: ${order.customerName}\n` +
    `Phone: ${order.customerPhone}\n` +
    `Address: ${order.customerAddress}\n` +
    `Product: ${cleanProdTitle}${resolvedVariant ? ` (Colour: ${resolvedVariant})` : ''} x ${qty}\n` +
    `Sub Total: BDT ${subtotal.toFixed(2)}\n` +
    `Delivery Charge: BDT ${Number(order.deliveryCharge || 0).toFixed(2)}\n` +
    `Grand Total: BDT ${Number(order.totalAmount || 0).toFixed(2)}\n` +
    `Due Pay: BDT ${Math.max(0, Number(order.totalAmount || 0) - Number(order.advancedPay || 0)).toFixed(2)}\n` +
    `📄 রিসিট/পিডিএফ দেখুন: ${viewUrl}`;

  recordSentEchoText?.(formattedTextReceipt);
  const txtRes = await sendSunCoMessage(creds, cleanConvId, formattedTextReceipt, 'Gift Ghor');
  if (txtRes.success) {
    recordReceiptSent('text', txtRes.messageId, formattedTextReceipt);
    return { success: true, method: 'text', messageId: txtRes.messageId };
  }
  return { success: false, method: 'failed', error: txtRes.error };
}

function hasExplicitNewOrderOrAddIntent(text: string): boolean {
  const clean = convertBengaliDigitsLocal(String(text || '')).trim();
  if (!clean) return false;
  return /(?:আরেকটা\s*(?:অর্ডার|নিব|নিবো|নেব|নেবো|দিন|দেন|দাও|অ্যাড|যোগ|প্যাকেজ|পিস)|আরো\s*(?:একটা|১টা|একটি|দুটো|২টা|কিছু)?\s*(?:অর্ডার|নিব|নিবো|নেব|নেবো|অ্যাড|দিন|দেন|দাও)|আরও\s*(?:একটা|১টা|একটি|দুটো|২টা|কিছু)?\s*(?:অর্ডার|নিব|নিবো|অ্যাড|দিন|দেন|দাও)|নতুন\s*(?:একটা\s*|আরেকটা\s*)?(?:অর্ডার|করে\s*অর্ডার)|অন্য\s*(?:একটা\s*)?(?:অর্ডার|প্রোডাক্ট\s*অর্ডার|আইটেম\s*অর্ডার)|(?:এইটাও|এটাও|ওটাও|সেটাও)\s*(?:অর্ডার|নিব|নিবো|নেব|নেবো|দিন|দেন|দাও|অ্যাড)|সাথে\s*(?:এইটাও|এটাও|আরেকটা|আরও)|অ্যাড\s*কর(?:ে|েন|তে|ুন)|যোগ\s*কর(?:ে|েন|ুন)|add\s*(?:another|one\s*more|more|this\s*(?:too|also))|place\s*(?:a\s*)?(?:new|another)\s*order|order\s*(?:another|more|this\s*(?:too|also))|new\s*order|another\s*order|notun\s*order|arekta\s*(?:order|nibo|nebo|den|dao|din)|etaw\s*(?:nibo|nebo|order)|aro\s*ekta\s*(?:order|nibo|nebo|den|dao))/i.test(
    clean
  );
}

function hasExistingOrderStatusQuery(text: string): boolean {
  const clean = convertBengaliDigitsLocal(String(text || '')).trim();
  if (!clean) return false;
  return /(?:কবে\s*(?:পাব|পাবো|আসবে|পাঠাবেন|ডেলিভারি)|কোথায়\s*আছে|কোন\s*অবস্থায়|এখনো\s*(?:পাইনি|আসেনি|হয়নি)|পাইনি|আসেনি|কেন\s*দেরি|অর্ডার\s*(?:স্ট্যাটাস|অবস্থা|কোথায়|কবে|ডিটেইলস|বিস্তারিত|আপডেট|হয়েছে\s*কিনা|হইছে\s*কিনা|কনফার্ম\s*(?:হয়েছে|হইছে)|ক্যান্সেল|বাতিল|চেঞ্জ)|পার্সেল\s*(?:কোথায়|কবে|অবস্থা)|ইনভয়েস|রিসিট\s*(?:পাইনি|দেননি|কোথায়)|where\s*is\s*my|when\s*will.*(?:arrive|deliver|get)|my\s*order\s*(?:status|details|update)|order\s*(?:kothay|confirm\s*(?:hoise|hoyeche)|details|status)|kobe\s*(?:pabo|asbe|ashbe)|akhono\s*(?:paini|aseni)|cancel\s*(?:my\s*)?order)/i.test(
    clean
  );
}

/**
 * Inspect recent conversation turn (Messenger / Zendesk SunCo / Web Chat) and automatically confirm + persist order
 * when customer has provided Name + 11-digit BD Mobile + Full Address + Product (or AI confirmed order).
 * Strictly prevents re-confirming or creating duplicate orders in an already-ordered chat unless customer EXPLICITLY asks to place a new/additional order.
 */
export async function detectAndConfirmMessengerOrder(params: {
  session: any;
  userText: string;
  botReplyText: string;
  DB: any;
  saveDB: (db: any) => void;
  saveOrderToFirestore: (order: any) => Promise<any>;
  syncSession: (session: any) => void;
  deductStock: (
    productName: string,
    qty: number,
    db: any,
    saveFn: (d: any) => void,
    meta?: any
  ) => { success: boolean; alertText?: string };
  sendStockAlert: (alertText: string, settings?: any) => Promise<any>;
  sendNewOrderEmail: (order: any, settings?: any) => Promise<any>;
  sendOrderTelegramAlert?: (order: any) => void;
  extractJsonWithGemini: (prompt: string) => Promise<string | null>;
  channelSource?: string;
}): Promise<DetectConfirmOrderResult | null> {
  const {
    session,
    userText,
    botReplyText,
    DB,
    saveDB,
    saveOrderToFirestore,
    syncSession,
    deductStock,
    sendStockAlert,
    sendNewOrderEmail,
    extractJsonWithGemini,
    channelSource,
  } = params;

  const sentOrderNums = new Set<string>(
    Array.isArray(session?.sentReceiptOrderNumbers) ? session.sentReceiptOrderNumbers.map(String) : []
  );
  const existingSessionOrders = Object.values(DB.orders || {})
    .filter((o: any) => {
      if (!o || o.status === 'cancelled') return false;
      if (session?.id && o.sessionId === session.id) return true;
      if (o.orderNumber && sentOrderNums.has(String(o.orderNumber))) return true;
      return false;
    })
    .sort(
      (a: any, b: any) =>
        new Date(b.createdAt || b.updatedAt || 0).getTime() - new Date(a.createdAt || a.updatedAt || 0).getTime()
    ) as any[];

  const hasPriorSessionOrder =
    existingSessionOrders.length > 0 ||
    sentOrderNums.size > 0 ||
    session?.orderExtracted?.orderStatus === 'confirmed';

  const latestExistingOrder = existingSessionOrders[0] || null;
  const lastOrderAnchorMs = latestExistingOrder
    ? new Date(latestExistingOrder.createdAt || latestExistingOrder.updatedAt || 0).getTime()
    : session?.orderExtracted?.collectedAt
    ? new Date(session.orderExtracted.collectedAt).getTime()
    : 0;

  const currentUserNormalized = convertBengaliDigitsLocal(String(userText || '')).trim();
  const explicitNewOrderIntent = hasExplicitNewOrderOrAddIntent(currentUserNormalized);
  const askingExistingOrderStatus = hasExistingOrderStatusQuery(currentUserNormalized);

  // Never trigger order confirmation if customer is asking about an already-placed order's status/delivery
  if (askingExistingOrderStatus && !explicitNewOrderIntent) {
    return null;
  }

  const userTextCompact = currentUserNormalized.replace(/(?<=\d)[\s-]+(?=\d)/g, '');
  const currentTurnHasPhone = /(?:\+?88)?01[3-9]\d{8}/.test(userTextCompact);
  const currentTurnHasAddressCue =
    /(?:ঠিকানা|address|জেলা|থানা|উপজেলা|রোড|বাসা|বাড়ি|সেক্টর|মিরপুর|উত্তরা|ধানমন্ডি|গুলশান|বনানী|ঢাকা|চট্টগ্রাম|সিলেট|রাজশাহী|খুলনা|বরিশাল|রংপুর|গাজীপুর|নারায়ণগঞ্জ|কুমিল্লা)/i.test(
      currentUserNormalized
    ) && currentUserNormalized.length >= 8;
  const currentTurnHasBuyPhrase =
    /(?:অর্ডার\s*(?:করব|করবো|করতে\s*চাই|দিতে\s*চাই|কনফার্ম|নিন|নিব|নিবো)|নিতে\s*চাই|কিনব|order\s*(?:korbo|korte\s*chai|confirm|place)|buy\s*now)/i.test(
      currentUserNormalized
    );

  // CRITICAL ANTI-DUPLICATE GATE:
  // If an order was ALREADY placed in this chat, NEVER auto-confirm or create another order on follow-up questions,
  // product inquiries, greetings, thanks, or AI re-confirmations unless the customer EXPLICITLY requests a new/additional order!
  if (hasPriorSessionOrder) {
    const sentFullFreshOrderPayload =
      currentTurnHasPhone &&
      currentTurnHasAddressCue &&
      (currentTurnHasBuyPhrase || explicitNewOrderIntent);
    if (!explicitNewOrderIntent && !sentFullFreshOrderPayload) {
      return null;
    }
  }

  const recentMsgsAll = Array.isArray(session?.messages) ? session.messages : [];
  // When a prior order already exists in this chat, inspect ONLY messages AFTER that order was created
  // so old name/phone/address/order messages never get re-parsed as a duplicate order!
  let recentMsgs = recentMsgsAll.slice(-14);
  if (hasPriorSessionOrder && lastOrderAnchorMs > 0) {
    const afterOrderMsgs = recentMsgsAll.filter((m: any) => {
      if (m?.receiptOrder) return false;
      const mTs = m?.timestamp ? new Date(m.timestamp).getTime() : 0;
      return mTs > lastOrderAnchorMs;
    });
    recentMsgs = afterOrderMsgs.slice(-10);
  }

  const userCombined = [
    ...recentMsgs.filter((m: any) => m.sender === 'user').map((m: any) => String(m.text || '')),
    userText,
  ]
    .filter(Boolean)
    .join('\n');

  const normalizedCombined = convertBengaliDigitsLocal(userCombined);
  const compactPhoneSearch = normalizedCombined.replace(/(?<=\d)[\s-]+(?=\d)/g, '');
  const phoneMatches = compactPhoneSearch.match(/(?:\+?88)?01[3-9]\d{8}/g) || [];
  const latestPhoneRaw =
    phoneMatches.length > 0
      ? phoneMatches[phoneMatches.length - 1]
      : session?.customerPhone || latestExistingOrder?.customerPhone || '';
  const latestPhone = normalizeBdPhone(convertBengaliDigitsLocal(String(latestPhoneRaw)));

  const botLower = String(botReplyText || '').toLowerCase();
  const botExplicitlyConfirmed =
    /(?:ডিজিটাল রিসিট|রিসিট.*পাঠা|অর্ডার.*(?:কনফার্ম|নিশ্চিত|গ্রহণ|সম্পন্ন|সফল|নোট|রেকর্ড|নিয়ে\s*নি)|কনফার্ম করা হলো|কনফার্ম করেছি|কনফার্ম হয়ে গেছে|কনফার্মড|অর্ডার আইডি|সফলভাবে অর্ডার|order.*confirmed|confirmed your order|#?gg-\d{3,})/i.test(
      botLower
    ) &&
    !/(?:অর্ডার করতে চাইলে.*দিন|নাম.*নম্বর.*ঠিকানা.*দিন|অনুগ্রহ করে আপনার ঠিকানা|অনুগ্রহ করে আপনার মোবাইল|আপনার মোবাইল নম্বরটি দিন|ঠিকানাটি দিন|ঠিকানা ও মোবাইল নম্বর দিন|আগের অর্ডার|ইতিমধ্যে.*কনফার্ম)/i.test(
      botLower
    );

  if (!latestPhone && !botExplicitlyConfirmed) return null;

  const currentTurnHasOrderSignal = hasPriorSessionOrder
    ? explicitNewOrderIntent || (currentTurnHasPhone && currentTurnHasAddressCue)
    : currentTurnHasPhone || currentTurnHasAddressCue || botExplicitlyConfirmed;

  if (!currentTurnHasOrderSignal) return null;

  // Skip LLM extraction completely on pure price/availability/color questions when current turn gave no phone/address
  const isPureProductQuestion =
    !currentTurnHasPhone &&
    !currentTurnHasAddressCue &&
    !botExplicitlyConfirmed &&
    /(?:দাম\s*কত|price|dam\s*koto|আছে\s*কি|available|কালার|রং|color|ছবি|photo|pic|details|বিস্তারিত)/i.test(
      currentUserNormalized
    );
  if (isPureProductQuestion) return null;

  const products: any[] = Array.isArray(DB.products) ? DB.products : [];
  const catalogListText = products
    .slice(0, 35)
    .map((p) => {
      const varNames = extractCatalogProductVariants(p)
        .map((v) => v.name)
        .filter(Boolean)
        .join(', ');
      return `- ${p.title} (Price: ৳${p.price}${varNames ? ` | Variants/Colors: ${varNames}` : ''})`;
    })
    .join('\n');

  const transcript = recentMsgs
    .map((m: any) => `${m.sender === 'user' ? 'Customer' : 'Bot'}: ${String(m.text || '')}`)
    .concat([`Customer (latest message): ${userText}`, `Bot (latest reply): ${botReplyText}`])
    .join('\n');

  const alreadyConfirmedSummary =
    existingSessionOrders.length > 0
      ? existingSessionOrders
          .slice(0, 5)
          .map((o: any) => `- #${o.orderNumber}: ${o.productName} (৳${o.totalAmount})`)
          .join('\n')
      : hasPriorSessionOrder
      ? `- Previous order already confirmed for ${session?.orderExtracted?.productDetails || 'product'}`
      : 'None yet';

  const extractionPrompt = `You are a strict e-commerce order verification parser for Gift Ghor Bangladesh.
Analyze ONLY the latest conversation context below and decide if a GENUINELY NEW, UNRECORDED Customer Order has ALL 5 MANDATORY fields explicitly provided by the customer.

ALREADY CONFIRMED ORDERS IN THIS CHAT:
${alreadyConfirmedSummary}

CATALOG PRODUCTS:
${catalogListText}

RECENT CONVERSATION TRANSCRIPT:
${transcript}

STRICT 5-FIELD MANDATORY & ANTI-DUPLICATE RULES:
- Set "isOrderConfirmed": true ONLY IF ALL 5 MANDATORY ITEMS ARE EXPLICITLY KNOWN FROM THE CUSTOMER:
  1) Real Customer Name ("customerName" — actual person name, NOT empty or generic like "Customer" / "Website Visitor")
  2) Valid 11-digit BD phone number ("customerPhone")
  3) Complete delivery address ("customerAddress" — area/road/thana/district)
  4) Exact specific catalog product ("productTitle" — MUST match a specific item in CATALOG PRODUCTS; NEVER guess from generic words like "bag", "wallet", "ব্যাগ", "ওয়ালেট", or "Gift Ghor Product"!)
  5) Chosen variant / color ("variantOrColor" — e.g. Black, Pink, Brown, Chocolate, Sky-Blue; if the matched product has multiple colors in Variants/Colors and the customer has NOT specified which color/variant they want, YOU MUST SET "isOrderConfirmed": false and leave "variantOrColor": ""!)
  6) If ALREADY CONFIRMED ORDERS exist above: Customer MUST explicitly ask in the latest messages for a BRAND-NEW / ADDITIONAL order (follow-up questions or thanks MUST be "isOrderConfirmed": false!).
- Even if "isOrderConfirmed" is false, still extract whatever partial fields are present (especially customerName, customerPhone, customerAddress, productTitle, variantOrColor) so we know what is missing.
- NEVER invent a name, phone, address, product, or color not explicitly stated by the customer.
- Return ONLY valid JSON (no markdown fences):
{
  "isOrderConfirmed": boolean,
  "customerName": string,
  "customerPhone": string,
  "customerAddress": string,
  "productTitle": string,
  "variantOrColor": string,
  "quantity": number
}`;

  let parsed: any = null;
  try {
    const rawJson = await extractJsonWithGemini(extractionPrompt);
    if (rawJson) {
      const cleaned = rawJson.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (match) parsed = JSON.parse(match[0]);
    }
  } catch (err) {
    console.warn('[Order Parser] Gemini JSON extraction failed:', err);
  }

  // Strictly resolve ALL 5 mandatory fields — NEVER silently confirm incomplete orders!
  const candidateNameRaw = String(
    parsed?.customerName ||
      (!hasPriorSessionOrder ? session?.orderExtracted?.customerName : '') ||
      latestExistingOrder?.customerName ||
      session?.customerName ||
      ''
  ).trim();
  const hasRealName = isValidRealCustomerName(candidateNameRaw);
  const finalName = hasRealName ? candidateNameRaw : '';

  const finalPhone =
    normalizeBdPhone(convertBengaliDigitsLocal(String(parsed?.customerPhone || latestPhone || ''))) || latestPhone;

  const finalAddress = String(
    parsed?.customerAddress ||
      (!hasPriorSessionOrder ? session?.orderExtracted?.customerAddress : '') ||
      latestExistingOrder?.customerAddress ||
      ''
  ).trim();
  const hasRealAddress = finalAddress.length >= 4 && !/^address\s*pending/i.test(finalAddress);

  // Match exact catalog product (NO generic "bag"/"wallet"/"Gift Ghor Product" fallbacks!)
  let matchedProduct = matchProductInCatalog(products, String(parsed?.productTitle || ''));
  if (!matchedProduct && !hasPriorSessionOrder && session?.orderExtracted?.productDetails) {
    matchedProduct = matchProductInCatalog(products, String(session.orderExtracted.productDetails));
  }
  if (!matchedProduct) {
    for (const p of products) {
      const pTitleLower = String(p.title || '').toLowerCase();
      if (pTitleLower && (!hasPriorSessionOrder ? userCombined : userText).toLowerCase().includes(pTitleLower)) {
        matchedProduct = p;
        break;
      }
    }
  }
  if (!matchedProduct && products.length > 0 && !hasPriorSessionOrder) {
    matchedProduct = matchProductInCatalog(products, userCombined) || null;
  }

  const rawVariantCandidate = String(
    parsed?.variantOrColor || (!hasPriorSessionOrder ? session?.orderExtracted?.variant : '') || ''
  ).trim();
  const variantValidation = validateProductAndVariantSelection(
    matchedProduct,
    rawVariantCandidate,
    !hasPriorSessionOrder ? userCombined : userText
  );

  const missingFields: string[] = [];
  if (!hasRealName) missingFields.push('name');
  if (!finalPhone) missingFields.push('phone');
  if (!hasRealAddress) missingFields.push('address');
  if (!matchedProduct) missingFields.push('product');
  if (matchedProduct && !variantValidation.ok) {
    missingFields.push(variantValidation.reason || 'variant');
  }

  if (missingFields.length > 0 || !parsed || parsed.isOrderConfirmed !== true) {
    // If the AI reply prematurely claimed the order is confirmed while mandatory fields are missing,
    // return a polite Bengali correction prompt so the caller overrides the false confirmation!
    if (botExplicitlyConfirmed && missingFields.length > 0) {
      const missingLabels: string[] = [];
      if (missingFields.includes('name')) missingLabels.push('আপনার পূর্ণ নাম');
      if (missingFields.includes('phone')) missingLabels.push('১১ ডিজিটের সচল মোবাইল নম্বর');
      if (missingFields.includes('address')) missingLabels.push('সম্পূর্ণ ডেলিভারি ঠিকানা (থানা ও জেলাসহ)');
      if (missingFields.includes('product')) missingLabels.push('কোন নির্দিষ্ট প্রোডাক্টটি নিতে চাচ্ছেন তার নাম');
      if (
        missingFields.includes('missing_variant') ||
        missingFields.includes('invalid_variant') ||
        missingFields.includes('variant')
      ) {
        missingLabels.push(
          variantValidation.availableColorsText
            ? `পছন্দের কালার/ভ্যারিয়েন্ট (স্টকে আছে: ${variantValidation.availableColorsText})`
            : 'পছন্দের কালার/ভ্যারিয়েন্ট'
        );
      }
      if (missingFields.includes('out_of_stock_variant') && variantValidation.errorBangla) {
        return {
          blockedReason: 'out_of_stock_variant',
          missingFields,
          correctionReplyBangla: variantValidation.errorBangla,
        };
      }

      const correctionReplyBangla =
        missingFields.length === 1 &&
        (missingFields[0] === 'missing_variant' || missingFields[0] === 'invalid_variant') &&
        matchedProduct
          ? `অর্ডারটি কনফার্ম করার আগে একটু জানাবেন—"${matchedProduct.title}"-এর কোন কালার/ভ্যারিয়েন্টটি নিবেন?${
              variantValidation.availableColorsText
                ? ` আমাদের স্টকে এখন ${variantValidation.availableColorsText} কালার রয়েছে।`
                : ''
            }`
          : `অর্ডারটি কনফার্ম করার জন্য অনুগ্রহ করে ${missingLabels.join(', ')} একটু জানিয়ে দিন — সব তথ্য পেলেই এখনই অর্ডারটি কনফার্ম করে দিচ্ছি!`;

      console.warn(
        `[Order Guard] Blocked premature confirmation in session ${session?.id}. Missing mandatory fields: ${missingFields.join(', ')}`
      );
      return {
        blockedReason: 'missing_mandatory_fields',
        missingFields,
        correctionReplyBangla,
      };
    }
    return null;
  }

  const qty = Math.max(1, Math.min(20, Math.floor(Number(parsed.quantity) || 1)));
  const variant = String(variantValidation.resolvedVariant || '').trim();
  const baseTitle = matchedProduct.title;
  const finalProductName =
    variant && !baseTitle.toLowerCase().includes(variant.toLowerCase())
      ? `${baseTitle} (${variant})`
      : baseTitle;

  const matchedVariantObj =
    variant && Array.isArray(matchedProduct?.variants)
      ? matchedProduct.variants.find(
          (v: any) =>
            String(v?.color || v?.name || '').toLowerCase() === variant.toLowerCase() ||
            String(v?.color || v?.name || '').toLowerCase().includes(variant.toLowerCase())
        )
      : null;
  const resolvedUnitPrice = Number(matchedVariantObj?.price || matchedProduct?.price || 0) || 790;
  const subtotal = resolvedUnitPrice * qty;
  const isInside = detectIsInsideDhaka(finalAddress);
  const deliveryLocation: 'inside_dhaka' | 'outside_dhaka' = isInside ? 'inside_dhaka' : 'outside_dhaka';
  const deliveryCharge = isInside
    ? Number(DB.deliveryPolicy?.insideDhakaCost || 70)
    : Number(DB.deliveryPolicy?.outsideDhakaCost || 130);
  const totalAmount = subtotal + deliveryCharge;

  const resolvedSource = channelSource || (session?.source === 'zendesk' ? `zendesk_${session?.zendeskChannelType || 'messaging'}` : 'facebook_messenger');

  const nowMs = Date.now();
  const dupWindowMs = explicitNewOrderIntent ? 90 * 1000 : 24 * 60 * 60 * 1000;
  const existingRecentOrder = Object.values(DB.orders || {}).find((o: any) => {
    if (!o || o.status === 'cancelled') return false;
    const sameSession = o.sessionId === session.id;
    const samePhone = normalizeBdPhone(convertBengaliDigitsLocal(String(o.customerPhone || ''))) === finalPhone;
    const prodLower = String(o.productName || '').toLowerCase();
    const isGenericLead = !prodLower || prodLower === 'gift ghor item' || prodLower === 'gift ghor product';
    const sameProd =
      isGenericLead ||
      prodLower.includes(baseTitle.toLowerCase()) ||
      baseTitle.toLowerCase().includes(prodLower);
    const ageMs = nowMs - new Date(o.createdAt || 0).getTime();
    return (sameSession || samePhone) && sameProd && ageMs >= 0 && ageMs < dupWindowMs;
  }) as any;

  if (existingRecentOrder) {
    // If receipt for this order was ALREADY sent in this session, do not re-trigger receipt/confirmation!
    if (sentOrderNums.has(String(existingRecentOrder.orderNumber))) {
      return null;
    }

    // Enrich any incomplete lead fields with confirmed values cleanly (first-time receipt only)
    if (!existingRecentOrder.customerName || existingRecentOrder.customerName === 'Customer' || existingRecentOrder.customerName === 'সম্মানিত ক্রেতা') {
      existingRecentOrder.customerName = finalName;
    }
    if (!existingRecentOrder.customerPhone) existingRecentOrder.customerPhone = finalPhone;
    if (!existingRecentOrder.customerAddress || existingRecentOrder.customerAddress === 'Address pending in chat') {
      existingRecentOrder.customerAddress = finalAddress;
    }
    const existingProdLower = String(existingRecentOrder.productName || '').toLowerCase();
    if (!existingProdLower || existingProdLower === 'gift ghor item' || existingProdLower === 'gift ghor product') {
      existingRecentOrder.productName = finalProductName;
      existingRecentOrder.productPrice = resolvedUnitPrice;
      existingRecentOrder.quantity = qty;
      existingRecentOrder.deliveryLocation = deliveryLocation;
      existingRecentOrder.deliveryCharge = deliveryCharge;
      existingRecentOrder.totalAmount = totalAmount;
      existingRecentOrder.codAmount = totalAmount;
    }
    if (!existingRecentOrder.variant && variant) existingRecentOrder.variant = variant;

    const existingQty = Math.max(1, Number(existingRecentOrder.quantity || qty));
    const existingDel = Number(existingRecentOrder.deliveryCharge ?? deliveryCharge);
    const existingUnitPrice =
      Number(existingRecentOrder.productPrice || 0) > 0
        ? Number(existingRecentOrder.productPrice)
        : resolvedUnitPrice;
    if (!existingRecentOrder.productPrice && existingUnitPrice > 0) existingRecentOrder.productPrice = existingUnitPrice;

    const invoiceOrder: ReceiptOrderData = {
      orderNumber: existingRecentOrder.orderNumber,
      customerName: existingRecentOrder.customerName || finalName,
      customerPhone: existingRecentOrder.customerPhone || finalPhone,
      customerAddress: existingRecentOrder.customerAddress || finalAddress,
      productName: existingRecentOrder.productName || finalProductName,
      productPrice: existingUnitPrice,
      quantity: existingQty,
      variant: existingRecentOrder.variant || variant || undefined,
      imageUrl: matchedVariantObj?.imageUrl || matchedProduct?.imageUrl,
      deliveryLocation: existingRecentOrder.deliveryLocation || deliveryLocation,
      deliveryCharge: existingDel,
      totalAmount: Number(existingRecentOrder.totalAmount || existingUnitPrice * existingQty + existingDel),
      createdAt: existingRecentOrder.createdAt,
      status: existingRecentOrder.status || 'confirmed',
      source: resolvedSource,
      steadfastConsignmentId: existingRecentOrder.steadfastConsignmentId,
      steadfastTrackingCode: existingRecentOrder.steadfastTrackingCode,
      receiptSig: signReceiptToken(existingRecentOrder.orderNumber),
    };
    saveDB(DB);
    return { invoiceOrder, orderRecord: existingRecentOrder };
  }

  const unitPrice = resolvedUnitPrice;

  const orderNumber = 'GG-' + Math.floor(10000 + Math.random() * 90000);
  const orderId = 'ord-' + Date.now();
  const nowIso = new Date().toISOString();

  const newOrder: any = {
    id: orderId,
    orderNumber,
    sessionId: session.id,
    customerName: finalName,
    customerPhone: finalPhone,
    customerAddress: finalAddress,
    productName: finalProductName,
    productPrice: unitPrice,
    variant: variant || undefined,
    quantity: qty,
    codAmount: totalAmount,
    deliveryLocation,
    deliveryCharge,
    totalAmount,
    status: 'pending' as const,
    source: 'chat' as const,
    notes: variant
      ? `Variant: ${variant} (${resolvedSource} Auto-Confirmed Order)`
      : `${resolvedSource} Auto-Confirmed Order`,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // Admin Panel AI Auto-Verification (BD Zila/Thana, phone, name, fraud checks; NEVER books Steadfast)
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

  if (!DB.orders) DB.orders = {};
  DB.orders[orderId] = newOrder;

  const stockRes = deductStock(matchedProduct?.id || newOrder.productName, qty, DB, saveDB, {
    variantColor: variant || undefined,
    source: 'chatbot',
    customerName: finalName,
    customerPhone: finalPhone,
    customerAddress: finalAddress,
  });
  if (stockRes.alertText) {
    sendStockAlert(stockRes.alertText, DB.adminSettings).catch(() => {});
  }

  session.customerName = finalName;
  session.customerPhone = finalPhone;
  session.customerAddress = finalAddress;
  session.orderExtracted = {
    customerName: finalName,
    customerPhone: finalPhone,
    customerAddress: finalAddress,
    productDetails: finalProductName,
    productPrice: unitPrice,
    variant: variant || undefined,
    quantity: qty,
    orderStatus: integrity.recommendedStatus,
    collectedAt: nowIso,
  };
  saveDB(DB);
  syncSession(session);

  await saveOrderToFirestore(newOrder).catch(() => {});
  sendNewOrderEmail(newOrder, DB.adminSettings).catch(() => {});
  // NOTE: Do NOT push pre-Steadfast order messages to Telegram!

  const invoiceOrder: ReceiptOrderData = {
    orderNumber,
    customerName: finalName,
    customerPhone: finalPhone,
    customerAddress: finalAddress,
    productName: finalProductName,
    productPrice: unitPrice,
    quantity: qty,
    variant: variant || undefined,
    imageUrl: matchedProduct?.imageUrl,
    deliveryLocation,
    deliveryCharge,
    totalAmount,
    createdAt: nowIso,
    status: integrity.recommendedStatus,
    source: resolvedSource,
    receiptSig: signReceiptToken(orderNumber),
  };

  return { invoiceOrder, orderRecord: newOrder };
}

