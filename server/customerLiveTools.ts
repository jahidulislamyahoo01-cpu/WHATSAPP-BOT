import { FunctionDeclaration, Type } from '@google/genai';
import { verifyBdDistrictAndThana, verifyOrderIntegrity } from './bdGeoVerification.js';
import {
  buildPromptInjectionRefusalReply,
  detectCustomerPromptInjectionAttempt,
  sanitizePlainTextInput,
  signReceiptToken,
} from './securityUtils.js';

const activeLiveOrderLocks = new Set<string>();

export interface CustomerLiveToolContext {
  sessionId: string;
  DB: any;
  saveDB: (db: any) => void;
  saveOrderToFirestore: (order: any) => Promise<any>;
  syncSession: (session: any) => void;
  deductStock: (
    productName: string,
    qty: number,
    db: any,
    saveFn: (d: any) => void,
    meta?: {
      variantColor?: string;
      source?: 'telegram_group' | 'website' | 'chatbot' | 'admin_manual';
      customerName?: string;
      customerPhone?: string;
      customerAddress?: string;
    }
  ) => { success: boolean; alertText?: string };
  sendStockAlert: (alertText: string, settings?: any) => Promise<any>;
  sendNewOrderEmail: (order: any, settings?: any) => Promise<any>;
  sendLiveAgentAlertEmail: (data: any, settings?: any) => Promise<any>;
  sendOrderTelegramAlert?: (order: any) => void;
}

export const CUSTOMER_LIVE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'search_products_and_stock',
    description:
      'Search Gift Ghor product catalog to check live prices, discount prices, stock availability, per-color variant stock, and product details.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            'Search keyword in English or Bengali (e.g., "bucket bag", "daisy wallet", "elephant", "gucci", "pearl", "vanity", or "all" for full catalog)',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_store_delivery_and_policies',
    description:
      'Get official Gift Ghor delivery charges (Inside/Outside Dhaka), estimated delivery time, Cash on Delivery & PayStation payment methods, return/exchange policy, and helpline.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'verify_bangladesh_address',
    description:
      'ALWAYS call this immediately when the customer speaks their delivery address on voice call. Verifies ONLY whether the District (জেলা) and Thana/Upazila (থানা/উপজেলা) exist in Bangladesh and match each other (detailed house/road/village names do NOT need verification).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        address: {
          type: Type.STRING,
          description: 'Customer spoken delivery address (full or partial)',
        },
        district: {
          type: Type.STRING,
          description: 'Detected District (জেলা) name in English or Bengali, if mentioned',
        },
        thana: {
          type: Type.STRING,
          description: 'Detected Thana/Upazila (থানা/উপজেলা) name in English or Bengali, if mentioned',
        },
      },
      required: ['address'],
    },
  },
  {
    name: 'place_customer_order',
    description:
      'Place and confirm a Cash on Delivery (COD) customer order ONLY ONCE after collecting ALL 5 MANDATORY fields: (1) real customer full name, (2) 11-digit Bangladesh mobile number, (3) verified Bangladesh District + Thana address, (4) exact specific product name from catalog, and (5) chosen color/variant (variantOrColor). NEVER call if product or color/variant is missing, and NEVER call twice for the same order.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerName: {
          type: Type.STRING,
          description: 'Customer real full name (mandatory, never empty or generic placeholder)',
        },
        customerPhone: {
          type: Type.STRING,
          description: 'Valid 11-digit Bangladesh mobile number (e.g. 017XXXXXXXX)',
        },
        customerAddress: {
          type: Type.STRING,
          description: 'Complete delivery address including house/road/area, thana, and district',
        },
        district: {
          type: Type.STRING,
          description: 'Verified Bangladesh District (জেলা) name',
        },
        thana: {
          type: Type.STRING,
          description: 'Verified Bangladesh Thana/Upazila (থানা/উপজেলা) name',
        },
        productName: {
          type: Type.STRING,
          description: 'Exact specific product title or ID from the Gift Ghor catalog (mandatory)',
        },
        variantOrColor: {
          type: Type.STRING,
          description: 'Chosen color or variant (e.g., Black, Brown, Pink, Chocolate, Standard for single-edition gift boxes) — MANDATORY',
        },
        quantity: {
          type: Type.INTEGER,
          description: 'Order quantity (defaults to 1)',
        },
        deliveryLocation: {
          type: Type.STRING,
          enum: ['inside_dhaka', 'outside_dhaka'],
          description: 'inside_dhaka or outside_dhaka; auto-detected from verified district/thana if omitted',
        },
        notes: {
          type: Type.STRING,
          description: 'Optional customer delivery notes',
        },
        isAdditionalNewOrder: {
          type: Type.BOOLEAN,
          description:
            'Set to true ONLY if this call ALREADY confirmed an order earlier AND the customer EXPLICITLY asked to place a brand-new separate order or add another product. Must be false/omitted for normal single orders or follow-up questions.',
        },
      },
      required: ['customerName', 'customerPhone', 'customerAddress', 'productName', 'variantOrColor'],
    },
  },
  {
    name: 'request_human_agent',
    description:
      'Flag this conversation for an urgent callback/follow-up by a human representative when the customer asks for special support or a complaint.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: {
          type: Type.STRING,
          description: 'Short summary of why the customer wants human assistance',
        },
        customerPhone: {
          type: Type.STRING,
          description: 'Customer phone number for callback if provided',
        },
      },
      required: ['reason'],
    },
  },
];

export function normalizeBdPhone(raw: string): string | null {
  const digits = String(raw || '')
    .replace(/[০-৯]/g, (d) => '0123456789'['০১২৩৪৫৬৭৮৯'.indexOf(d)] || d)
    .replace(/\D/g, '');
  if (digits.length === 11 && /^01[3-9]\d{8}$/.test(digits)) return digits;
  if (digits.length === 13 && digits.startsWith('8801')) {
    const local = '0' + digits.slice(3);
    if (/^01[3-9]\d{8}$/.test(local)) return local;
  }
  return null;
}

export function detectIsInsideDhaka(address: string, explicit?: string): boolean {
  if (explicit === 'inside_dhaka') return true;
  if (explicit === 'outside_dhaka') return false;
  const addrLower = String(address || '').toLowerCase();
  const outsideMatch =
    /chittagong|chattogram|চট্টগ্রাম|চট্রগ্রাম|sylhet|সিলেট|rajshahi|রাজশাহী|khulna|খুলনা|barisal|barishal|বরিশাল|rangpur|রংপুর|mymensingh|ময়মনসিংহ|comilla|cumilla|কুমিল্লা|gazipur|গাজীপুর|narayanganj|নারায়ণগঞ্জ|bogra|বগুড়া|noakhali|নোয়াখালী|feni|ফেনী|cox|কক্সবাজার|tangail|টাঙ্গাইল|jessore|যশোর|kushtia|কুষ্টিয়া|পাবনা|দিনাজপুর|মানিকগঞ্জ|ফরিদপুর|ব্রাহ্মণবাড়িয়া|চাঁদপুর/i.test(
      addrLower
    );
  if (outsideMatch) return false;
  return /dhaka|ঢাকা|mirpur|মিরপুর|dhanmondi|ধানমন্ডি|uttara|উত্তরা|gulshan|গুলশান|banani|বনানী|mohammadpur|মোহাম্মদপুর|motijheel|মতিঝিল|badda|বাড্ডা|malibagh|মালিবাগ|jatrabari|যাত্রাবাড়ী|bashundhara|বসুন্ধরা|paltan|পল্টন|rampura|রামপুরা|khilgaon|খিলগাঁও|savar|সাভার|keraniganj|কেরানীগঞ্জ|shyamoli|শ্যামলী|mohakhali|মহাখালী/i.test(
    addrLower
  );
}

const GENERIC_PRODUCT_TOKENS = new Set([
  'bag', 'bags', 'wallet', 'wallets', 'purse', 'purses', 'handbag', 'ladies', 'women', 'womens', 'girls',
  'mini', 'leather', 'pu', 'cute', 'gift', 'ghor', 'item', 'product', 'set', 'box', 'for', 'and', 'with',
  'ব্যাগ', 'ওয়ালেট', 'পার্স', 'গিফট', 'লেডিস', 'মেয়েদের', 'সুন্দর', 'নিব', 'নিবো', 'নেব', 'অর্ডার', 'করব', 'করবো',
]);

const PLACEHOLDER_CUSTOMER_NAMES = new Set([
  'customer', 'valued customer', 'website visitor', 'web visitor', 'visitor', 'guest',
  'facebook customer', 'facebook user', 'zendesk customer', 'zendesk user', 'unknown',
  'n/a', 'na', 'none', 'test', 'সম্মানিত ক্রেতা', 'সম্মানিত গ্রাহক', 'প্রিয় গ্রাহক', 'কাস্টমার', 'গ্রাহক',
]);

export function isValidRealCustomerName(name?: string | null): boolean {
  const clean = String(name || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 2) return false;
  if (/^\d+$/.test(clean)) return false;
  const lower = clean.toLowerCase();
  if (PLACEHOLDER_CUSTOMER_NAMES.has(lower)) return false;
  if (/^(?:facebook|zendesk|web|guest|user|visitor|customer)\s*(?:customer|user|visitor)?[\s#\d-]*$/i.test(clean)) {
    return false;
  }
  return true;
}

const COLOR_VARIANT_ALIASES: Array<{ canonical: string; patterns: RegExp }> = [
  { canonical: 'Sky-Blue', patterns: /(?:sky[- ]?blue|আকাশি|আকাশী|স্কাই\s*ব্লু|স্কাই)/i },
  { canonical: 'Rose Gold', patterns: /(?:rose[- ]?gold|রোজ\s*গোল্ড)/i },
  { canonical: 'Off-White', patterns: /(?:off[- ]?white|অফ\s*হোয়াইট|অফ\s*হোয়াইট)/i },
  { canonical: 'Chocolate', patterns: /(?:chocolate|choco|চকলেট|চকোলেট)/i },
  { canonical: 'Coffee', patterns: /(?:coffee|কফি)/i },
  { canonical: 'Brown', patterns: /(?:brown|ব্রাউন|খয়েরি|খয়েরি|বাদামী|বাদামি)/i },
  { canonical: 'Black', patterns: /(?:black|ব্ল্যাক|কালো|কাল)/i },
  { canonical: 'White', patterns: /(?:white|হোয়াইট|হোয়াইট|সাদা)/i },
  { canonical: 'Pink', patterns: /(?:pink|পিংক|পিঙ্ক|গোলাপি|গোলাপী)/i },
  { canonical: 'Purple', patterns: /(?:purple|lavender|পার্পল|বেগুনি|বেগুনী)/i },
  { canonical: 'Lemon', patterns: /(?:lemon|লেমন)/i },
  { canonical: 'Yellow', patterns: /(?:yellow|ইয়েলো|হলুদ)/i },
  { canonical: 'Green', patterns: /(?:green|গ্রিন|সবুজ)/i },
  { canonical: 'Blue', patterns: /(?:blue|ব্লু|নীল)/i },
  { canonical: 'Beige', patterns: /(?:beige|বেজ|বেইজ)/i },
  { canonical: 'Khaki', patterns: /(?:khaki|খাকি)/i },
  { canonical: 'Maroon', patterns: /(?:maroon|মেরুন)/i },
  { canonical: 'Red', patterns: /(?:red|রেড|লাল)/i },
  { canonical: 'Cream', patterns: /(?:cream|ক্রিম)/i },
  { canonical: 'Standard', patterns: /(?:standard|স্ট্যান্ডার্ড|রেগুলার|regular|default)/i },
];

function normalizeVariantComparable(val: string): string {
  const lower = String(val || '').trim().toLowerCase();
  if (!lower) return '';
  for (const entry of COLOR_VARIANT_ALIASES) {
    if (entry.patterns.test(lower)) {
      return entry.canonical.toLowerCase();
    }
  }
  return lower.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export interface NormalizedProductVariant {
  name: string;
  label: string;
  stock?: number;
  active: boolean;
  imageUrl?: string;
}

export function extractCatalogProductVariants(product: any): NormalizedProductVariant[] {
  if (!product) return [];
  const list: NormalizedProductVariant[] = [];
  const seen = new Set<string>();

  if (Array.isArray(product.variants)) {
    for (const v of product.variants) {
      const name = String(v?.name || v?.label || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        name,
        label: String(v?.label || name).trim(),
        stock: typeof v?.stock === 'number' ? v.stock : undefined,
        active: v?.active !== false,
        imageUrl: v?.imageUrl || undefined,
      });
    }
  }

  if (product.colorVariants && typeof product.colorVariants === 'object') {
    for (const [col, qty] of Object.entries(product.colorVariants)) {
      const name = String(col || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        name,
        label: name,
        stock: typeof qty === 'number' ? qty : Number(qty) || 0,
        active: true,
      });
    }
  }

  return list;
}

export function extractVariantFromText(text: string, product?: any): string | undefined {
  const clean = String(text || '').trim();
  if (!clean) return undefined;

  const variants = product ? extractCatalogProductVariants(product) : [];
  if (variants.length > 0) {
    const cleanLower = clean.toLowerCase();
    for (const v of variants) {
      if (v.name && cleanLower.includes(v.name.toLowerCase())) {
        return v.name;
      }
      if (v.label && cleanLower.includes(v.label.toLowerCase())) {
        return v.name;
      }
    }
    for (const entry of COLOR_VARIANT_ALIASES) {
      if (entry.patterns.test(clean)) {
        const matchedVar = variants.find(
          (v) => normalizeVariantComparable(v.name) === entry.canonical.toLowerCase()
        );
        if (matchedVar) return matchedVar.name;
      }
    }
  }

  for (const entry of COLOR_VARIANT_ALIASES) {
    if (entry.canonical === 'Standard') continue;
    if (entry.patterns.test(clean)) {
      return entry.canonical;
    }
  }
  return undefined;
}

export function validateProductAndVariantSelection(
  matchedProduct: any,
  rawVariant?: string | null,
  fallbackText?: string
): {
  ok: boolean;
  resolvedVariant?: string;
  variantImageUrl?: string;
  reason?: 'missing_product' | 'missing_variant' | 'invalid_variant' | 'out_of_stock_variant';
  availableColorsText?: string;
  errorBangla?: string;
} {
  if (!matchedProduct) {
    return {
      ok: false,
      reason: 'missing_product',
      errorBangla: 'কোন নির্দিষ্ট প্রোডাক্টটি নিতে চাচ্ছেন তা ক্যাটালগ থেকে নির্দিষ্ট করুন।',
    };
  }

  const allVariants = extractCatalogProductVariants(matchedProduct);
  const nonStandardVariants = allVariants.filter(
    (v) => !/^(?:standard|default|regular|one\s*size)$/i.test(v.name)
  );
  const isSingleStandardOnly = allVariants.length === 1 && nonStandardVariants.length === 0;

  let candidate = String(rawVariant || '').trim();
  if (!candidate && fallbackText) {
    candidate = extractVariantFromText(fallbackText, matchedProduct) || '';
  }

  // Case 1: Product has explicit color/variant options (never silently auto-pick!)
  if (nonStandardVariants.length > 0) {
    const inStockList = nonStandardVariants.filter((v) => v.active && (typeof v.stock !== 'number' || v.stock > 0));
    const availableColorsText = (inStockList.length > 0 ? inStockList : nonStandardVariants)
      .map((v) => v.label || v.name)
      .join(', ');

    if (!candidate || /^(?:standard|default|any|যেকোনো|যেকোন)$/i.test(candidate)) {
      return {
        ok: false,
        reason: 'missing_variant',
        availableColorsText,
        errorBangla: `"${matchedProduct.title}" অর্ডার করার জন্য পছন্দের কালার/ভ্যারিয়েন্টটি বেছে নেওয়া বাধ্যতামূলক। স্টকে থাকা কালারগুলো হলো: ${availableColorsText}।`,
      };
    }

    const candNorm = normalizeVariantComparable(candidate);
    const matchedVar =
      nonStandardVariants.find((v) => {
        const vNameNorm = normalizeVariantComparable(v.name);
        const vLabelNorm = normalizeVariantComparable(v.label);
        return (
          v.name.toLowerCase() === candidate.toLowerCase() ||
          vNameNorm === candNorm ||
          vLabelNorm === candNorm ||
          v.name.toLowerCase().includes(candidate.toLowerCase()) ||
          candidate.toLowerCase().includes(v.name.toLowerCase())
        );
      }) || null;

    if (!matchedVar) {
      return {
        ok: false,
        reason: 'invalid_variant',
        availableColorsText,
        errorBangla: `"${matchedProduct.title}"-এ "${candidate}" কালারটি পাওয়া যায়নি। অ্যাভেইলেবল কালারগুলো হলো: ${availableColorsText}।`,
      };
    }

    if (typeof matchedVar.stock === 'number' && matchedVar.stock <= 0) {
      const availColors = inStockList.map((v) => `${v.label || v.name} (${v.stock} pcs)`).join(', ');
      return {
        ok: false,
        reason: 'out_of_stock_variant',
        availableColorsText: availColors || availableColorsText,
        errorBangla: availColors
          ? `দুঃখিত, এই প্রোডাক্টের "${matchedVar.name}" কালারটি বর্তমানে স্টক শেষ। স্টকে থাকা কালারগুলো হলো: ${availColors}।`
          : `দুঃখিত, "${matchedProduct.title}"-এর "${matchedVar.name}" কালারটি বর্তমানে স্টক আউট রয়েছে।`,
      };
    }

    return {
      ok: true,
      resolvedVariant: matchedVar.label || matchedVar.name,
      variantImageUrl: matchedVar.imageUrl || matchedProduct.imageUrl || '',
    };
  }

  // Case 2: Product genuinely has only 'Standard' edition (e.g. Wish Pearl Gift Box)
  if (isSingleStandardOnly) {
    return {
      ok: true,
      resolvedVariant: allVariants[0].label || allVariants[0].name || 'Standard',
      variantImageUrl: allVariants[0].imageUrl || matchedProduct.imageUrl || '',
    };
  }

  // Case 3: Legacy/single-SKU product without variant array — accept explicit color, title suffix color, or Standard
  const titleSuffixColor = String(matchedProduct.title || '').match(/[–-]\s*([A-Za-z]+)\s*$/)?.[1];
  const resolved = candidate || titleSuffixColor || 'Standard';
  return {
    ok: true,
    resolvedVariant: resolved,
    variantImageUrl: matchedProduct.imageUrl || '',
  };
}

export function matchProductInCatalog(products: any[], queryName: string): any | null {
  const q = String(queryName || '').trim().toLowerCase();
  if (!q) return null;

  // Reject generic-only strings ("bag", "wallet", "ব্যাগ", "ওয়ালেট", "Gift Ghor Product")
  if (
    /^(?:bag|bags|wallet|wallets|purse|purses|gift\s*ghor\s*(?:item|product)|item|product|ব্যাগ|ওয়ালেট|পার্স|একটা\s*(?:ব্যাগ|ওয়ালেট|পার্স))$/i.test(
      q
    )
  ) {
    return null;
  }

  // Exact ID or exact title
  const exact = products.find(
    (p) => String(p.id) === q || String(p.title || '').toLowerCase() === q
  );
  if (exact) return exact;

  // Bangla / phonetic alias expansion
  const expandedTokens: string[] = q.split(/[\s,–-]+/).filter((w) => w.length >= 2);
  const aliasMap: Record<string, string[]> = {
    'ডেইজি': ['daisy'],
    'বাকেট': ['bucket'],
    'হোবো': ['bucket'],
    'ভ্যানিটি': ['vanity'],
    'কার্ভড': ['curved'],
    'পার্টি': ['vanity', 'pearl'],
    'পার্ল': ['pearl'],
    'মুক্তা': ['pearl'],
    'এলিফ্যান্ট': ['elephant'],
    'হাতি': ['elephant'],
    'গুচি': ['gucci'],
    'গোল্ডেন': ['golden', 'bow'],
    'বো': ['bow'],
    'ক্যাট': ['cat'],
    'বিড়াল': ['cat'],
    'বিড়াল': ['cat'],
    'সানফ্লাওয়ার': ['sunflower'],
    'সূর্যমুখী': ['sunflower'],
    'বিয়ার': ['bear'],
    'ভাল্লুক': ['bear'],
    'ফ্লাওয়ার': ['flower', 'floral', 'daisy'],
    'ফ্লোরাল': ['floral'],
    'লং': ['long'],
    'চূড়': ['chur'],
    'চুড়': ['chur'],
    'চুড়ি': ['chur'],
    'ট্রাইফোল্ড': ['trifold'],
    'লোগো': ['logo', 'gucci'],
  };

  for (const [bn, enList] of Object.entries(aliasMap)) {
    const escapedBn = bn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const bnRegex =
      bn.length <= 3
        ? new RegExp(`(?:^|[\\s,।?!-])${escapedBn}(?:$|[\\s,।?!-]|টা|টি|টার|টির|গুলো|ের|ে)`, 'i')
        : new RegExp(`(?:^|[\\s,।?!-])${escapedBn}`, 'i');
    if (bnRegex.test(q)) {
      expandedTokens.push(...enList);
    }
  }

  let best: any = null;
  let bestScore = 0;

  for (const p of products) {
    const title = String(p.title || '').toLowerCase();
    const cat = String(p.category || '').toLowerCase();
    let score = 0;
    if (title.includes(q) && q.length >= 6 && !GENERIC_PRODUCT_TOKENS.has(q)) {
      score += 60;
    }
    const uniqueTokens = Array.from(new Set(expandedTokens));
    for (const tok of uniqueTokens) {
      if (tok.length < 2) continue;
      const isGeneric = GENERIC_PRODUCT_TOKENS.has(tok);
      if (title.includes(tok)) score += isGeneric ? 2 : 18;
      else if (cat.includes(tok)) score += isGeneric ? 1 : 6;
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return bestScore >= 14 ? best : null;
}

export async function executeCustomerLiveTool(
  toolName: string,
  args: Record<string, any>,
  ctx: CustomerLiveToolContext
): Promise<{
  success: boolean;
  data?: any;
  error?: string;
  confirmedOrder?: any;
}> {
  const { DB, sessionId } = ctx;
  const products: any[] = Array.isArray(DB.products) ? DB.products : [];

  try {
    switch (toolName) {
      case 'search_products_and_stock': {
        const rawQuery = String(args?.query || 'all').trim();
        const lower = rawQuery.toLowerCase();
        const isListAll = !lower || ['all', 'catalog', 'list', 'sob', 'সব', 'ব্যাগ', 'bag', 'wallet', 'ওয়ালেট'].includes(lower);

        let matched = products;
        if (!isListAll) {
          const tokens = lower.split(/\s+/).filter((t) => t.length >= 2);
          matched = products
            .map((p) => {
              const title = String(p.title || '').toLowerCase();
              const desc = String(p.description || '').toLowerCase();
              const cat = String(p.category || '').toLowerCase();
              let score = 0;
              if (title.includes(lower)) score += 50;
              for (const tok of tokens) {
                if (title.includes(tok)) score += 15;
                if (cat.includes(tok)) score += 8;
                if (desc.includes(tok)) score += 4;
              }
              return { p, score };
            })
            .filter((x) => x.score > 0)
            .sort((a, b) => b.score - a.score)
            .map((x) => x.p);

          if (matched.length === 0) {
            const single = matchProductInCatalog(products, rawQuery);
            if (single) matched = [single];
          }
        } else if (lower === 'ব্যাগ' || lower === 'bag') {
          matched = products.filter((p) => /bag/i.test(`${p.title} ${p.category}`));
        } else if (lower === 'wallet' || lower === 'ওয়ালেট') {
          matched = products.filter((p) => /wallet|purse/i.test(`${p.title} ${p.category}`));
        }

        const formatted = matched.slice(0, 12).map((p) => {
          const qty = typeof p.stockQuantity === 'number' ? p.stockQuantity : 25;
          const colors =
            p.colorVariants && typeof p.colorVariants === 'object'
              ? Object.entries(p.colorVariants).map(([color, cQty]) => ({
                  color,
                  stock: Number(cQty) || 0,
                  inStock: Number(cQty) > 0,
                }))
              : Array.isArray(p.variants)
              ? p.variants.map((v: any) => ({
                  color: v.name || v.label,
                  stock: typeof v.stock === 'number' ? v.stock : qty,
                  inStock: v.active !== false && (typeof v.stock === 'number' ? v.stock > 0 : qty > 0),
                }))
              : [];

          return {
            id: p.id,
            title: p.title,
            priceBdt: p.price,
            originalPriceBdt: p.originalPrice || null,
            category: p.category,
            stockQuantity: qty,
            stockStatus: qty <= 0 || p.stockStatus === 'out_of_stock' ? 'out_of_stock' : qty <= 3 ? 'low_stock' : 'in_stock',
            availableColors: colors,
            url: p.url || `https://giftghorbd.com/products/${p.id}`,
          };
        });

        return {
          success: true,
          data: {
            totalMatched: matched.length,
            products: formatted,
            deliveryCharges: {
              insideDhakaBdt: DB.deliveryPolicy?.insideDhakaCost || 70,
              outsideDhakaBdt: DB.deliveryPolicy?.outsideDhakaCost || 130,
            },
          },
        };
      }

      case 'get_store_delivery_and_policies': {
        return {
          success: true,
          data: {
            storeName: DB.branding?.storeName || 'Gift Ghor',
            website: 'https://giftghorbd.com',
            insideDhakaCostBdt: DB.deliveryPolicy?.insideDhakaCost || 70,
            outsideDhakaCostBdt: DB.deliveryPolicy?.outsideDhakaCost || 130,
            deliveryTimeDhaka: DB.deliveryPolicy?.deliveryTimeDhaka || '২৪ থেকে ৪৮ ঘণ্টা',
            deliveryTimeOutside: DB.deliveryPolicy?.deliveryTimeOutside || '২ থেকে ৪ দিন',
            cashOnDelivery: true,
            onlinePayment: 'PayStation (bKash, Nagad, Rocket, Upay, Bank Cards)',
            returnPolicy: DB.deliveryPolicy?.returnPolicyText || 'প্রোডাক্টে কোনো সমস্যা থাকলে ৭ দিনের মধ্যে সহজ রিটার্ন/রিপ্লেসমেন্ট সুবিধা রয়েছে।',
            helpline: DB.adminSettings?.whatsappNumber || '01799949455',
          },
        };
      }

      case 'verify_bangladesh_address': {
        const address = String(args?.address || '').trim();
        const district = args?.district ? String(args.district).trim() : undefined;
        const thana = args?.thana ? String(args.thana).trim() : undefined;
        const geo = verifyBdDistrictAndThana(address, district, thana);

        if (!geo.isValid) {
          return {
            success: true,
            data: {
              verified: false,
              reasonCode: geo.reasonCode,
              detectedDistrict: geo.detectedDistrictBn || geo.detectedDistrict,
              detectedThana: geo.detectedThanaBn || geo.detectedThana,
              guidanceBangla: geo.messageBangla,
            },
          };
        }

        const isInside =
          geo.detectedDistrict === 'Dhaka'
            ? geo.isInsideDhakaMetro || detectIsInsideDhaka(address)
            : false;
        const deliveryChargeBdt = isInside
          ? (DB.deliveryPolicy?.insideDhakaCost || 70)
          : (DB.deliveryPolicy?.outsideDhakaCost || 130);

        return {
          success: true,
          data: {
            verified: true,
            detectedDistrict: geo.detectedDistrict,
            detectedDistrictBn: geo.detectedDistrictBn,
            detectedThana: geo.detectedThana,
            detectedThanaBn: geo.detectedThanaBn,
            normalizedLocation: geo.normalizedLocationLabel,
            deliveryZone: isInside ? 'ঢাকার ভিতরে' : 'ঢাকার বাইরে',
            deliveryChargeBdt,
            guidanceBangla: `ঠিকানা ভেরিফাইড (${geo.detectedThanaBn}, ${geo.detectedDistrictBn})। বিস্তারিত বাড়ি/রাস্তা আলাদাভাবে যাচাই করার দরকার নেই — কাস্টমারকে জেলা ও থানা নিশ্চিত হয়ে অর্ডার কনফার্ম করতে পারেন।`,
          },
        };
      }

      case 'place_customer_order': {
        const customerName = sanitizePlainTextInput(args?.customerName, 100);
        const customerAddress = sanitizePlainTextInput(args?.customerAddress, 350);
        const cleanNotesArg = sanitizePlainTextInput(args?.notes, 200);
        if (
          detectCustomerPromptInjectionAttempt(customerName) ||
          detectCustomerPromptInjectionAttempt(customerAddress) ||
          detectCustomerPromptInjectionAttempt(cleanNotesArg)
        ) {
          return {
            success: false,
            error: buildPromptInjectionRefusalReply(DB.adminSettings?.whatsappNumber || '01799949455'),
          };
        }
        if (!isValidRealCustomerName(customerName)) {
          return {
            success: false,
            error: 'কাস্টমারের পূর্ণ নাম (Customer Name) বাধ্যতামূলক। অনুগ্রহ করে কাস্টমারের আসল নাম জেনে তারপর অর্ডার কনফার্ম করুন।',
          };
        }
        const phoneNormalized = normalizeBdPhone(sanitizePlainTextInput(args?.customerPhone, 30));
        if (!phoneNormalized) {
          return {
            success: false,
            error: 'সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর প্রয়োজন (যেমন 017XXXXXXXX)। কাস্টমারের কাছ থেকে ১১ ডিজিটের নম্বরটি আবার জেনে নিন।',
          };
        }
        if (customerAddress.length < 4 || /^address\s*pending/i.test(customerAddress)) {
          return {
            success: false,
            error: 'সম্পূর্ণ ডেলিভারি ঠিকানা (থানা ও জেলা সহ) বাধ্যতামূলক।',
          };
        }

        // Verify ONLY District (জেলা) & Thana/Upazila (থানা) against Bangladesh geo database
        const geoCheck = verifyBdDistrictAndThana(
          customerAddress,
          args?.district ? String(args.district).trim() : undefined,
          args?.thana ? String(args.thana).trim() : undefined
        );
        if (!geoCheck.isValid) {
          return {
            success: false,
            error: geoCheck.messageBangla,
          };
        }

        const matchedProduct = matchProductInCatalog(products, String(args?.productName || ''));
        if (!matchedProduct) {
          return {
            success: false,
            error: 'নির্দিষ্ট প্রোডাক্টের নাম বাধ্যতামূলক — এই নামের প্রোডাক্টটি ক্যাটালগে পাওয়া যায়নি। search_products_and_stock দিয়ে সঠিক প্রোডাক্ট জেনে কাস্টমারের সাথে নিশ্চিত করুন।',
          };
        }

        const preVariantCheck = validateProductAndVariantSelection(
          matchedProduct,
          args?.variantOrColor
        );
        if (!preVariantCheck.ok) {
          return {
            success: false,
            error:
              preVariantCheck.errorBangla ||
              'প্রোডাক্টের পছন্দের কালার/ভ্যারিয়েন্টটি কাস্টমারের কাছ থেকে জেনে নেওয়া বাধ্যতামূলক।',
          };
        }

        const lockKey = `${sessionId || 'voice'}_${phoneNormalized}_${String(matchedProduct.id || matchedProduct.title).toLowerCase()}`;
        if (activeLiveOrderLocks.has(lockKey)) {
          return {
            success: false,
            error: 'এই অর্ডারটি ইতিমধ্যে প্রসেস হচ্ছে — অনুগ্রহ করে এক মুহূর্ত অপেক্ষা করুন, দ্বিতীয়বার এন্ট্রি করার দরকার নেই।',
          };
        }
        activeLiveOrderLocks.add(lockKey);

        try {
          if (!DB.orders) DB.orders = {};
          const nowMs = Date.now();
          const twoMinutesAgo = nowMs - 2 * 60 * 1000;

          // Strict Session Order Guard: if this voice session ALREADY has a confirmed/active order,
          // block creating another order unless the customer explicitly requested an additional new order!
          const sessionExistingOrders = sessionId
            ? (Object.values(DB.orders).filter(
                (ord: any) => ord && ord.status !== 'cancelled' && ord.sessionId === sessionId
              ) as any[])
            : [];

          if (sessionExistingOrders.length > 0 && args?.isAdditionalNewOrder !== true) {
            const latestOrd = sessionExistingOrders[sessionExistingOrders.length - 1];
            return {
              success: false,
              error: `এই সেশনে ইতিমধ্যে অর্ডার #${latestOrd.orderNumber} (${latestOrd.productName}) কনফার্ম করা আছে! কাস্টমার নিজে স্পষ্টভাবে নতুন আরেকটি অর্ডার নিতে না বলে থাকলে নতুন অর্ডার এন্ট্রি বা কনফার্ম করবেন না — শুধু কাস্টমারের প্রশ্নের উত্তর দিন।`,
            };
          }

          // Strict Duplicate Prevention (prevents Live Voice double entry)
          const existingDuplicate = Object.values(DB.orders).find((ord: any) => {
            if (!ord || ord.status === 'cancelled') return false;
            const createdMs = new Date(ord.createdAt || 0).getTime();
            if (!Number.isFinite(createdMs) || createdMs < nowMs - 24 * 60 * 60 * 1000) return false;

            const ordPhone = normalizeBdPhone(String(ord.customerPhone || ''));
            const ordTitle = String(ord.productName || '').toLowerCase();
            const curTitle = String(matchedProduct.title || '').toLowerCase();
            const sameProd =
              ordTitle === curTitle || ordTitle.includes(curTitle) || curTitle.includes(ordTitle);

            if (sessionId && ord.sessionId === sessionId) {
              if (sameProd || createdMs >= twoMinutesAgo) return true;
            }
            if (ordPhone && ordPhone === phoneNormalized && sameProd) {
              return true;
            }
            return false;
          }) as any;

          if (existingDuplicate) {
            const unitPrice = Number(matchedProduct.price) || Number(existingDuplicate.codAmount) || 0;
            const dCharge = Number(existingDuplicate.deliveryCharge || 70);
            const existingInvoiceOrder = {
              orderNumber: existingDuplicate.orderNumber,
              customerName: existingDuplicate.customerName,
              customerPhone: existingDuplicate.customerPhone,
              customerAddress: existingDuplicate.customerAddress,
              productName: existingDuplicate.productName,
              productPrice: unitPrice,
              quantity: Number(existingDuplicate.quantity || 1),
              variant: args?.variantOrColor || undefined,
              imageUrl: matchedProduct.imageUrl || '',
              deliveryLocation: existingDuplicate.deliveryLocation || 'inside_dhaka',
              deliveryCharge: dCharge,
              totalAmount: Number(existingDuplicate.totalAmount || 0),
              createdAt: existingDuplicate.createdAt,
              status: existingDuplicate.status || 'confirmed',
              source: 'gemini_live_voice',
            };

            return {
              success: true,
              confirmedOrder: existingInvoiceOrder,
              data: {
                duplicatePrevented: true,
                message: `Order #${existingDuplicate.orderNumber} already confirmed — duplicate entry prevented!`,
                orderNumber: existingDuplicate.orderNumber,
                productTitle: matchedProduct.title,
                quantity: existingDuplicate.quantity,
                totalCodAmountBdt: existingDuplicate.totalAmount,
                customerName: existingDuplicate.customerName,
                customerPhone: existingDuplicate.customerPhone,
                customerAddress: existingDuplicate.customerAddress,
              },
            };
          }

          const qty = Math.max(1, Math.min(20, Math.floor(Number(args?.quantity) || 1)));
          const prodStock = typeof matchedProduct.stockQuantity === 'number' ? matchedProduct.stockQuantity : 25;
          if (prodStock <= 0 || matchedProduct.stockStatus === 'out_of_stock') {
            return {
              success: false,
              error: `দুঃখিত, "${matchedProduct.title}" বর্তমানে স্টক আউট রয়েছে। কাস্টমারকে বিনয়ের সাথে জানিয়ে অন্য স্টকে থাকা প্রোডাক্ট সাজেস্ট করুন।`,
            };
          }
          if (qty > prodStock) {
            return {
              success: false,
              error: `দুঃখিত, "${matchedProduct.title}" মাত্র ${prodStock} পিস স্টকে আছে।`,
            };
          }

          const variantValidation = validateProductAndVariantSelection(
            matchedProduct,
            args?.variantOrColor
          );
          if (!variantValidation.ok) {
            return {
              success: false,
              error:
                variantValidation.errorBangla ||
                'পছন্দের কালার/ভ্যারিয়েন্ট নির্বাচন করা বাধ্যতামূলক।',
            };
          }
          const resolvedVariantLabel = variantValidation.resolvedVariant || '';
          const variantImageUrl = variantValidation.variantImageUrl || matchedProduct.imageUrl || '';

          let isInside: boolean;
          if (args?.deliveryLocation === 'inside_dhaka' || args?.deliveryLocation === 'outside_dhaka') {
            isInside = args.deliveryLocation === 'inside_dhaka';
          } else if (geoCheck.detectedDistrict === 'Dhaka') {
            isInside = geoCheck.isInsideDhakaMetro || detectIsInsideDhaka(customerAddress);
          } else if (geoCheck.detectedDistrict) {
            isInside = false;
          } else {
            isInside = detectIsInsideDhaka(customerAddress);
          }

          const deliveryLocation: 'inside_dhaka' | 'outside_dhaka' = isInside ? 'inside_dhaka' : 'outside_dhaka';
          const deliveryCharge = isInside
            ? (DB.deliveryPolicy?.insideDhakaCost || 70)
            : (DB.deliveryPolicy?.outsideDhakaCost || 130);

          const unitPrice = Number(matchedProduct.price) || 0;
          const subtotal = unitPrice * qty;
          const totalAmount = subtotal + deliveryCharge;
          const finalProductName = resolvedVariantLabel
            ? `${matchedProduct.title} (${resolvedVariantLabel})`
            : matchedProduct.title;

          const orderNumber = 'GG-' + Math.floor(10000 + Math.random() * 90000);
          const orderId = 'ord-' + Date.now();
          const nowIso = new Date().toISOString();

          const draftOrder: any = {
            id: orderId,
            orderNumber,
            sessionId: sessionId || undefined,
            customerName,
            customerPhone: phoneNormalized,
            customerAddress,
            district: geoCheck.detectedDistrict || undefined,
            thana: geoCheck.detectedThana || undefined,
            productName: finalProductName,
            quantity: qty,
            codAmount: totalAmount,
            deliveryLocation,
            deliveryCharge,
            totalAmount,
            status: 'pending' as const,
            source: 'chat' as const,
            notes: cleanNotesArg
              ? `${cleanNotesArg} (Gemini Live Voice Order)`
              : resolvedVariantLabel
              ? `Variant: ${resolvedVariantLabel} (Gemini Live Voice Order)`
              : 'Gemini Live Voice Order',
            createdAt: nowIso,
            updatedAt: nowIso,
          };

          // Admin Panel AI Auto-Verification: checks BD address, name, phone & fraud flags -> confirms if clean, NEVER books Steadfast
          const integrity = verifyOrderIntegrity(draftOrder, DB.orders);
          draftOrder.status = integrity.recommendedStatus;
          draftOrder.adminVerified = integrity.verified;
          draftOrder.verifiedBy = 'Admin Panel AI Verifier';
          draftOrder.verifiedAt = nowIso;
          draftOrder.verificationDetails = {
            verified: integrity.verified,
            riskLevel: integrity.riskLevel,
            flags: integrity.flags,
            detectedDistrict: integrity.geo.detectedDistrict,
            detectedDistrictBn: integrity.geo.detectedDistrictBn,
            detectedThana: integrity.geo.detectedThana,
            detectedThanaBn: integrity.geo.detectedThanaBn,
            normalizedLocation: integrity.geo.normalizedLocationLabel,
          };
          draftOrder.notes = `${draftOrder.notes} | ${integrity.summaryBangla}`;

          DB.orders[orderId] = draftOrder;

          const stockRes = ctx.deductStock(matchedProduct.id || draftOrder.productName, qty, DB, ctx.saveDB, {
            variantColor: resolvedVariantLabel || undefined,
            source: 'chatbot',
            customerName,
            customerPhone: phoneNormalized,
            customerAddress,
          });
          if (stockRes.alertText) {
            ctx.sendStockAlert(stockRes.alertText, DB.adminSettings).catch(() => {});
          }

          const invoiceOrder = {
            orderNumber,
            customerName,
            customerPhone: phoneNormalized,
            customerAddress,
            productName: finalProductName,
            productPrice: unitPrice,
            quantity: qty,
            variant: resolvedVariantLabel || undefined,
            imageUrl: variantImageUrl,
            deliveryLocation,
            deliveryCharge,
            totalAmount,
            createdAt: nowIso,
            status: integrity.recommendedStatus,
            source: 'gemini_live_voice',
            receiptSig: signReceiptToken(orderNumber),
          };

          if (sessionId && DB.sessions?.[sessionId]) {
            const sess = DB.sessions[sessionId];
            sess.customerName = customerName;
            sess.customerPhone = phoneNormalized;
            sess.customerAddress = customerAddress;
            sess.orderExtracted = {
              customerName,
              customerPhone: phoneNormalized,
              customerAddress,
              productDetails: finalProductName,
              productPrice: unitPrice,
              variant: resolvedVariantLabel || undefined,
              quantity: qty,
              orderStatus: integrity.recommendedStatus,
              collectedAt: nowIso,
            };
            if (!Array.isArray(sess.sentReceiptOrderNumbers)) {
              sess.sentReceiptOrderNumbers = [];
            }
            if (!sess.sentReceiptOrderNumbers.includes(orderNumber)) {
              sess.sentReceiptOrderNumbers.push(orderNumber);
              sess.messages = Array.isArray(sess.messages) ? sess.messages : [];
              sess.messages.push({
                id: `msg-voice-receipt-${Date.now()}`,
                sessionId: sess.id,
                sender: 'bot',
                text: `✅ ভয়েস অর্ডার কনফার্মড! আপনার অফিসিয়াল ইনভয়েস (#${orderNumber}) — মোট: BDT ${totalAmount.toFixed(2)} (COD)`,
                timestamp: nowIso,
                receiptOrder: invoiceOrder,
                repliedVia: 'gemini_live_voice',
              });
            }
            ctx.syncSession(sess);
          }

          ctx.saveDB(DB);
          await ctx.saveOrderToFirestore(draftOrder).catch(() => {});
          ctx.sendNewOrderEmail(draftOrder, DB.adminSettings).catch(() => {});
          // NOTE: Do NOT send Telegram alert before explicit Steadfast booking!

          return {
            success: true,
            confirmedOrder: invoiceOrder,
            data: {
              message: 'Order successfully verified & confirmed!',
              orderNumber,
              orderStatus: integrity.recommendedStatus,
              verifiedLocation: geoCheck.normalizedLocationLabel,
              productTitle: matchedProduct.title,
              variant: resolvedVariantLabel || 'Standard',
              quantity: qty,
              productSubtotalBdt: subtotal,
              deliveryChargeBdt: deliveryCharge,
              deliveryZone: isInside ? 'ঢাকার ভিতরে' : 'ঢাকার বাইরে',
              totalCodAmountBdt: totalAmount,
              customerName,
              customerPhone: phoneNormalized,
              customerAddress,
            },
          };
        } finally {
          activeLiveOrderLocks.delete(lockKey);
        }
      }

      case 'check_customer_order_status': {
        return {
          success: false,
          error:
            'Order and parcel tracking is strictly disabled for Customer Support AI (restricted exclusively to Admin AI). Politely tell the customer our human support team will check and update them, or offer a callback via request_human_agent.',
        };
      }

      case 'request_human_agent': {
        const reason = sanitizePlainTextInput(args?.reason, 300) || 'Customer requested human representative via Live Voice';
        if (detectCustomerPromptInjectionAttempt(reason)) {
          return {
            success: false,
            error: buildPromptInjectionRefusalReply(DB.adminSettings?.whatsappNumber || '01799949455'),
          };
        }
        const rawPhone = sanitizePlainTextInput(args?.customerPhone, 30);
        const phone = rawPhone ? normalizeBdPhone(rawPhone) || rawPhone : undefined;
        const sess = DB.sessions?.[sessionId];
        const nowIso = new Date().toISOString();
        if (sess) {
          sess.requestedHuman = true;
          sess.humanRequestedAt = nowIso;
          sess.needsAttention = true;
          if (phone) sess.customerPhone = phone;
          ctx.syncSession(sess);
          ctx.saveDB(DB);
        }
        ctx.sendLiveAgentAlertEmail(
          {
            sessionId,
            customerName: sess?.customerName || 'Website Live Caller',
            customerPhone: phone || sess?.customerPhone,
            lastMessage: `[Voice Call Request] ${reason}`,
            timestamp: nowIso,
          },
          DB.adminSettings
        ).catch(() => {});

        return {
          success: true,
          data: {
            notified: true,
            helpline: DB.adminSettings?.whatsappNumber || '01799949455',
            message: 'Human customer support team has been alerted for priority callback.',
          },
        };
      }

      default:
        return { success: false, error: `Unknown tool: ${toolName}` };
    }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Tool execution failed' };
  }
}
