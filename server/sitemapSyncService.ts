import axios from 'axios';
import * as cheerio from 'cheerio';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_STORE_DOMAIN = 'https://giftghorbd.com';
export const DEFAULT_SITEMAP_URL = 'https://giftghorbd.com/api/sitemaps.xml';
export const OFFICIAL_STORE_LOGO =
  'https://assets.zatiqeasy.com/easy/uploads/166014/shops/17/1d/image-picker-ed22f09b-1f63-434f-a7be-20b2a18f6ae5-2923-0000007d81815f81-6520398227541206/original.png';

export interface ParsedVariant {
  name: string;
  label: string;
  colorCode?: string;
  imageUrl: string;
  stock?: number;
  active?: boolean;
}

export interface SyncedProduct {
  id: string;
  title: string;
  price: number;
  originalPrice?: number;
  category: string;
  customizable: boolean;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  stockQuantity: number;
  lowStockThreshold?: number;
  colorVariants?: Record<string, number>;
  imageUrl: string;
  url: string;
  description: string;
  variants: ParsedVariant[];
  soldCount?: number;
}

const COLOR_HEX_MAP: Array<[RegExp, { hex: string; bn: string }]> = [
  [/black|জেট/i, { hex: '#171717', bn: 'কালো' }],
  [/chocolate|চকলেট/i, { hex: '#5C3A21', bn: 'চকলেট' }],
  [/coffee|কফি/i, { hex: '#6F4E37', bn: 'কফি' }],
  [/brown|tan|ব্রাউন/i, { hex: '#78350F', bn: 'ব্রাউন' }],
  [/off[\s_-]?white|cream/i, { hex: '#F5F5DC', bn: 'অফ-হোয়াইট' }],
  [/white|সাদা/i, { hex: '#F3F4F6', bn: 'সাদা' }],
  [/rose[\s_-]?gold/i, { hex: '#E11D48', bn: 'রোজ গোল্ড' }],
  [/pink|পিঙ্ক|গোলাপি/i, { hex: '#F472B6', bn: 'পিঙ্ক' }],
  [/sky[\s_-]?blue/i, { hex: '#60A5FA', bn: 'স্কাই ব্লু' }],
  [/blue|নীল/i, { hex: '#3B82F6', bn: 'ব্লু' }],
  [/purple|lavender|পার্পল/i, { hex: '#A855F7', bn: 'পার্পল' }],
  [/green|সবুজ/i, { hex: '#16A34A', bn: 'সবুজ' }],
  [/lemon|yellow|হলুদ/i, { hex: '#FACC15', bn: 'ইয়েলো' }],
  [/beige|বেইজ/i, { hex: '#E5D0B1', bn: 'বেইজ' }],
  [/khaki|খাকি/i, { hex: '#BDB76B', bn: 'খাকি' }],
  [/red|maroon|লাল/i, { hex: '#DC2626', bn: 'লাল' }],
  [/grey|gray/i, { hex: '#6B7280', bn: 'গ্রে' }],
];

export function resolveColorMeta(name: string): { hex: string; label: string } {
  const clean = name.trim();
  for (const [pattern, meta] of COLOR_HEX_MAP) {
    if (pattern.test(clean)) {
      return { hex: meta.hex, label: `${meta.bn} (${clean})` };
    }
  }
  return { hex: '#ECA548', label: clean };
}

export function inferCategory(title: string): string {
  const lower = title.toLowerCase();
  if (/pearl|necklace|jewelry|jewellery|rose|gift\s*box/i.test(lower)) {
    return 'Jewelry & Gift Box';
  }
  if (/bag|handbag|shoulder|crossbody|vanity|bucket|sling|backpack/i.test(lower)) {
    return 'Ladies Bags';
  }
  if (/wallet|purse|card\s*holder|clutch/i.test(lower)) {
    return 'Ladies Wallets';
  }
  return 'Accessories';
}

/**
 * Pure non-eval extraction of ZatiqEasy's SSR hydration `detail:$R[..]={...}` block.
 * Resolves `$R[n]=` back-references and converts JS literal syntax to valid JSON.
 */
function extractBalancedObjectLiteral(source: string, openBraceIndex: number): string | null {
  let depth = 0;
  let inString = false;
  let quoteChar = '';
  let escaped = false;
  const limit = Math.min(source.length, openBraceIndex + 80000);

  for (let i = openBraceIndex; i < limit; i++) {
    const ch = source[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (inString) {
      if (ch === quoteChar) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quoteChar = ch;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(openBraceIndex, i + 1);
      }
    }
  }
  return null;
}

function parseZatiqLiteralToJson(rawObjLiteral: string): any | null {
  try {
    // Strip `$R[123]=` inline assignments outside strings and convert JS tokens (!0, !1, void 0, unquoted keys)
    let out = '';
    let i = 0;
    const n = rawObjLiteral.length;
    while (i < n) {
      const ch = rawObjLiteral[i];

      // Preserve double-quoted strings safely (fix hex escapes like \x3C -> \u003C)
      if (ch === '"') {
        let j = i + 1;
        let strContent = '';
        while (j < n) {
          const c = rawObjLiteral[j];
          if (c === '\\' && j + 1 < n) {
            const next = rawObjLiteral[j + 1];
            if (next === 'x' && j + 3 < n) {
              const hex = rawObjLiteral.slice(j + 2, j + 4);
              strContent += '\\u00' + hex;
              j += 4;
              continue;
            }
            strContent += c + next;
            j += 2;
            continue;
          }
          if (c === '"') {
            j++;
            break;
          }
          if (c === '\n') strContent += '\\n';
          else if (c === '\r') strContent += '\\r';
          else strContent += c;
          j++;
        }
        out += `"${strContent}"`;
        i = j;
        continue;
      }

      // Convert single-quoted strings to double-quoted JSON strings
      if (ch === "'") {
        let j = i + 1;
        let strContent = '';
        while (j < n) {
          const c = rawObjLiteral[j];
          if (c === '\\' && j + 1 < n) {
            const next = rawObjLiteral[j + 1];
            if (next === "'") strContent += "'";
            else if (next === 'x' && j + 3 < n) {
              strContent += '\\u00' + rawObjLiteral.slice(j + 2, j + 4);
              j += 4;
              continue;
            } else {
              strContent += c + next;
            }
            j += 2;
            continue;
          }
          if (c === "'") {
            j++;
            break;
          }
          if (c === '"') strContent += '\\"';
          else if (c === '\n') strContent += '\\n';
          else if (c === '\r') strContent += '\\r';
          else strContent += c;
          j++;
        }
        out += `"${strContent}"`;
        i = j;
        continue;
      }

      // Strip `$R[123]=`
      if (ch === '$' && rawObjLiteral.slice(i).match(/^\$R\[\d+\]=/)) {
        const match = rawObjLiteral.slice(i).match(/^\$R\[\d+\]=/)!;
        i += match[0].length;
        continue;
      }

      // `!0` -> `true`, `!1` -> `false`
      if (ch === '!' && (rawObjLiteral[i + 1] === '0' || rawObjLiteral[i + 1] === '1')) {
        out += rawObjLiteral[i + 1] === '0' ? 'true' : 'false';
        i += 2;
        continue;
      }

      // `void 0` -> `null`
      if (rawObjLiteral.startsWith('void 0', i)) {
        out += 'null';
        i += 6;
        continue;
      }

      // `undefined` -> `null`
      if (
        rawObjLiteral.startsWith('undefined', i) &&
        !/[a-zA-Z0-9_$]/.test(rawObjLiteral[i - 1] || '') &&
        !/[a-zA-Z0-9_$]/.test(rawObjLiteral[i + 9] || '')
      ) {
        out += 'null';
        i += 9;
        continue;
      }

      // Unquoted object key (`key:` where prev non-ws is `{` or `,`)
      if (/[a-zA-Z_$]/.test(ch)) {
        const identMatch = rawObjLiteral.slice(i).match(/^[a-zA-Z_$][a-zA-Z0-9_$]*/);
        if (identMatch) {
          const ident = identMatch[0];
          let k = i + ident.length;
          while (k < n && (rawObjLiteral[k] === ' ' || rawObjLiteral[k] === '\t')) k++;
          if (rawObjLiteral[k] === ':') {
            out += `"${ident}"`;
            i += ident.length;
            continue;
          }
        }
      }

      out += ch;
      i++;
    }

    return JSON.parse(out);
  } catch {
    return null;
  }
}

export function extractZatiqProductDetail(html: string): any | null {
  const bindingsIdx = html.indexOf('bindings:');
  const searchStart = bindingsIdx >= 0 ? bindingsIdx : 0;
  let dIdx = html.indexOf('detail:$R[', searchStart);
  if (dIdx < 0) dIdx = html.indexOf('detail:{', searchStart);
  if (dIdx < 0) return null;
  const braceStart = html.indexOf('{', dIdx);
  if (braceStart < 0) return null;
  const rawLiteral = extractBalancedObjectLiteral(html, braceStart);
  if (!rawLiteral) return null;
  return parseZatiqLiteralToJson(rawLiteral);
}

function cleanText(val: string): string {
  return String(val || '')
    .replace(/\u200B/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseGiftGhorBdProductPage(
  html: string,
  pageUrl: string,
  existingProduct?: any
): SyncedProduct | null {
  const $ = cheerio.load(html);
  const detail = extractZatiqProductDetail(html);

  const urlSlugId = pageUrl.split('/').pop()?.split('-').pop()?.split('?')[0] || '';
  const id = String(detail?.id || (/^\d+$/.test(urlSlugId) ? urlSlugId : existingProduct?.id || urlSlugId)).trim();

  let ldTitle = '';
  let ldImages: string[] = [];
  let ldDesc = '';
  let ldPrice = 0;

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).html() || '{}');
      if (parsed?.['@type'] === 'Product' || (parsed?.name && !parsed?.['@type']?.includes('WebSite'))) {
        if (parsed.name) ldTitle = cleanText(parsed.name);
        if (Array.isArray(parsed.image)) ldImages = parsed.image.filter(Boolean);
        else if (typeof parsed.image === 'string') ldImages = [parsed.image];
        if (parsed.description) ldDesc = cleanText(parsed.description);
        if (parsed.offers?.price) ldPrice = Number(parsed.offers.price) || 0;
      }
    } catch {
      // ignore invalid ld+json
    }
  });

  const rawTitle =
    cleanText(detail?.title || '') ||
    ldTitle ||
    cleanText($('h1').first().text()) ||
    cleanText($('title').text().replace(/\s*[-|]\s*GIFT\s*GHOR.*$/i, '')) ||
    existingProduct?.title ||
    `Product ${id}`;

  const price =
    Number(detail?.price?.amount) ||
    ldPrice ||
    Number(existingProduct?.price) ||
    0;

  const originalPrice = Number(detail?.compareAtPrice?.amount) || existingProduct?.originalPrice || undefined;

  const quantity =
    typeof detail?.quantity === 'number'
      ? Math.max(0, detail.quantity)
      : typeof existingProduct?.stockQuantity === 'number'
      ? existingProduct.stockQuantity
      : 10;

  const available = detail ? detail.available !== false && quantity > 0 : quantity > 0;
  const threshold = Number(existingProduct?.lowStockThreshold) || 3;
  const stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock' =
    !available || quantity <= 0
      ? 'out_of_stock'
      : quantity <= threshold
      ? 'low_stock'
      : 'in_stock';

  const ogImage = $('meta[property="og:image"]').attr('content') || '';
  const detailImages: string[] = Array.isArray(detail?.images)
    ? detail.images.map((im: any) => im?.url).filter(Boolean)
    : [];

  const imageUrl =
    detail?.image?.url ||
    detailImages[0] ||
    ldImages[0] ||
    ogImage ||
    existingProduct?.imageUrl ||
    OFFICIAL_STORE_LOGO;

  const description = cleanText(
    detail?.description ||
      ldDesc ||
      $('meta[name="description"]').attr('content') ||
      existingProduct?.description ||
      rawTitle
  );

  // Build colorVariants + rich variants preserving any existing swatch images
  const existingVariants: ParsedVariant[] = Array.isArray(existingProduct?.variants) ? existingProduct.variants : [];
  const rawVariantDefs: any[] = Array.isArray(detail?.variantTypes)
    ? detail.variantTypes.flatMap((vt: any) => (Array.isArray(vt?.variants) ? vt.variants : []))
    : [];
  const variantStocks: any[] = Array.isArray(detail?.variantStocks) ? detail.variantStocks : [];

  const colorVariants: Record<string, number> = {};
  const variants: ParsedVariant[] = [];

  if (rawVariantDefs.length > 0) {
    rawVariantDefs.forEach((v: any, idx: number) => {
      const vName = cleanText(v?.name || '');
      if (!vName) return;
      const vId = String(v?.id || '');
      const stockRow = variantStocks.find(
        (s: any) => Array.isArray(s?.combination) && s.combination.map(String).includes(vId)
      );
      const vQty = stockRow && typeof stockRow.quantity === 'number' ? Math.max(0, stockRow.quantity) : quantity;
      const vActive = stockRow ? stockRow.active !== false : true;
      colorVariants[vName] = vQty;

      // Match existing variant image/label by name if we already had high-res color photo
      const matchedExisting = existingVariants.find(
        (ev) =>
          ev.name?.toLowerCase() === vName.toLowerCase() ||
          ev.label?.toLowerCase().includes(vName.toLowerCase())
      );
      const colorMeta = resolveColorMeta(vName);
      const variantImg =
        (typeof v?.image === 'string' && v.image) ||
        v?.image?.url ||
        matchedExisting?.imageUrl ||
        detailImages[idx] ||
        ldImages[idx] ||
        imageUrl;

      variants.push({
        name: vName,
        label: matchedExisting?.label || colorMeta.label,
        colorCode: matchedExisting?.colorCode || colorMeta.hex,
        imageUrl: variantImg,
        stock: vQty,
        active: vActive && vQty > 0,
      });
    });
  } else if (existingVariants.length > 0) {
    for (const ev of existingVariants) {
      variants.push({ ...ev });
    }
  }

  return {
    id,
    title: rawTitle,
    price,
    ...(originalPrice && originalPrice > price ? { originalPrice } : {}),
    category: existingProduct?.category && existingProduct.category !== 'Accessories'
      ? existingProduct.category
      : inferCategory(rawTitle),
    customizable: Boolean(existingProduct?.customizable),
    stockStatus,
    stockQuantity: quantity,
    lowStockThreshold: threshold,
    ...(Object.keys(colorVariants).length > 0 ? { colorVariants } : {}),
    imageUrl,
    url: pageUrl,
    description,
    variants,
    soldCount: typeof detail?.soldCount === 'number' ? detail.soldCount : undefined,
  };
}

export async function fetchSitemapUrls(sitemapUrl: string = DEFAULT_SITEMAP_URL): Promise<string[]> {
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    Accept: 'application/xml,text/xml,text/html,*/*;q=0.8',
  };

  let xmlData = '';
  try {
    const res = await axios.get(sitemapUrl, { timeout: 12000, headers });
    xmlData = typeof res.data === 'string' ? res.data : String(res.data || '');
  } catch (err) {
    if (sitemapUrl !== DEFAULT_SITEMAP_URL) {
      const fallbackRes = await axios.get(DEFAULT_SITEMAP_URL, { timeout: 12000, headers });
      xmlData = typeof fallbackRes.data === 'string' ? fallbackRes.data : String(fallbackRes.data || '');
    } else {
      throw err;
    }
  }

  const $ = cheerio.load(xmlData, { xmlMode: true });
  const urls: string[] = [];
  $('loc').each((_, el) => {
    const u = $(el).text().trim();
    if (u && !urls.includes(u)) urls.push(u);
  });
  return urls;
}

export function scrubLegacyDomainStrings(db: any): number {
  let fixedCount = 0;
  const replaceUrl = (u?: string) => {
    if (typeof u !== 'string') return u;
    if (/giftghor\.world/i.test(u)) {
      fixedCount++;
      return u
        .replace(/https?:\/\/ai\.giftghor\.world/gi, 'https://ai.giftghorbd.com')
        .replace(/https?:\/\/(www\.)?giftghor\.world/gi, 'https://giftghorbd.com')
        .replace(/ai\.giftghor\.world/gi, 'ai.giftghorbd.com')
        .replace(/giftghor\.world/gi, 'giftghorbd.com');
    }
    return u;
  };

  if (Array.isArray(db.crawledPages)) {
    db.crawledPages = db.crawledPages
      .filter((c: any) => !/giftghor\.world/i.test(String(c?.url || '')))
      .map((c: any) => ({
        ...c,
        url: replaceUrl(c.url),
        contentSummary: replaceUrl(c.contentSummary),
        rawText: replaceUrl(c.rawText),
      }));
  }

  if (Array.isArray(db.products)) {
    db.products = db.products.map((p: any) => {
      const updated = {
        ...p,
        url: replaceUrl(p.url),
        imageUrl: p.imageUrl && /giftghor\.world/i.test(p.imageUrl) ? OFFICIAL_STORE_LOGO : p.imageUrl,
        description: replaceUrl(p.description),
      };
      return updated;
    });
  }

  if (Array.isArray(db.faqs)) {
    db.faqs = db.faqs.map((f: any) => ({
      ...f,
      question: replaceUrl(f.question),
      answer: replaceUrl(f.answer),
    }));
  }

  if (db.branding) {
    const currLogo = String(db.branding.logoUrl || '').trim();
    if (
      /giftghor\.world/i.test(currLogo) ||
      /flaticon\.com\/512\/3063\/3063822/i.test(currLogo) ||
      (!currLogo && !(db.branding as any).logoExplicitlyCleared)
    ) {
      db.branding.logoUrl = OFFICIAL_STORE_LOGO;
      fixedCount++;
    }
  }

  return fixedCount;
}

export async function syncGiftGhorBdSitemap(
  db: any,
  options?: {
    sitemapUrl?: string;
    seedCatalog?: any[];
    saveFn?: (db: any) => void;
    writeScrapedCatalogFile?: boolean;
  }
): Promise<{
  success: boolean;
  sitemapUrl: string;
  totalUrls: number;
  pagesCrawled: number;
  productsSynced: number;
  outOfStockCount: number;
  lowStockCount: number;
  products: SyncedProduct[];
  crawledPages: any[];
}> {
  const targetSitemap =
    options?.sitemapUrl && !/giftghor\.world/i.test(options.sitemapUrl)
      ? options.sitemapUrl
      : DEFAULT_SITEMAP_URL;

  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  };

  // First remove stale giftghor.world entries from DB
  scrubLegacyDomainStrings(db);

  const urls = await fetchSitemapUrls(targetSitemap);
  const existingProducts: any[] = Array.isArray(db.products) ? db.products : [];
  const seedList: any[] = Array.isArray(options?.seedCatalog) ? options.seedCatalog : [];

  const mergedProductsMap = new Map<string, any>();
  for (const ep of existingProducts) {
    if (ep?.id) mergedProductsMap.set(String(ep.id), ep);
  }

  const crawledPagesMap = new Map<string, any>();
  if (Array.isArray(db.crawledPages)) {
    for (const cp of db.crawledPages) {
      if (cp?.url && !/giftghor\.world/i.test(cp.url)) {
        crawledPagesMap.set(cp.url, cp);
      }
    }
  }

  let pagesCrawled = 0;
  let productsSynced = 0;
  const BATCH_SIZE = 5;

  const processSingleUrl = async (pageUrl: string) => {
    try {
      const res = await axios.get(pageUrl, { timeout: 12000, headers });
      const html = typeof res.data === 'string' ? res.data : '';
      if (!html) return;

      const $ = cheerio.load(html);
      const rawTitle = cleanText($('title').text() || $('h1').first().text() || 'Gift Ghor');
      const metaDesc = cleanText($('meta[name="description"]').attr('content') || '');

      if (pageUrl.includes('/products/')) {
        const slugId = pageUrl.split('/').pop()?.split('-').pop()?.split('?')[0] || '';
        const existingMatch =
          mergedProductsMap.get(slugId) ||
          seedList.find((s) => String(s.id) === slugId);

        const parsed = parseGiftGhorBdProductPage(html, pageUrl, existingMatch);
        if (parsed) {
          mergedProductsMap.set(String(parsed.id), parsed);
          productsSynced++;

          const colorStockText = parsed.colorVariants
            ? Object.entries(parsed.colorVariants)
                .map(([c, q]) => `${c}: ${q} pcs`)
                .join(', ')
            : '';

          const pageId = `prod-${parsed.id}`;
          const summary = `Title: ${parsed.title} | Price: ৳${parsed.price} BDT | Stock: ${parsed.stockQuantity} pcs (${parsed.stockStatus})${colorStockText ? ` | Variants: ${colorStockText}` : ''} | URL: ${pageUrl} | ${parsed.description.slice(0, 600)}`;

          crawledPagesMap.set(pageUrl, {
            id: pageId,
            url: pageUrl,
            title: parsed.title,
            pageType: 'product',
            status: 'success',
            wordCount: summary.split(/\s+/).length,
            itemsFound: 1,
            crawledAt: new Date().toISOString(),
            contentSummary: summary,
          });
          pagesCrawled++;
        }
      } else {
        const $clean = cheerio.load(html);
        $clean('script, style, noscript, svg, nav, footer, header').remove();
        const bodyText = cleanText($clean('main, body').text()).slice(0, 2200);
        const slug = pageUrl.replace(/^https?:\/\/[^/]+/, '').replace(/^\/+|\/+$/g, '') || 'homepage';
        const pageType = pageUrl.includes('/collections') ? 'collection' : 'page';
        const summary = `${rawTitle}${metaDesc ? ` — ${metaDesc}` : ''} | URL: ${pageUrl}\n${bodyText}`.slice(0, 2500);

        crawledPagesMap.set(pageUrl, {
          id: slug.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40) || 'homepage',
          url: pageUrl,
          title: rawTitle,
          pageType,
          status: 'success',
          wordCount: summary.split(/\s+/).length,
          itemsFound: 1,
          crawledAt: new Date().toISOString(),
          contentSummary: summary,
        });
        pagesCrawled++;
      }
    } catch (err: any) {
      console.warn(`[SitemapSync] Skipped ${pageUrl}:`, err?.message || err);
    }
  };

  for (let i = 0; i < urls.length; i += BATCH_SIZE) {
    const batch = urls.slice(i, i + BATCH_SIZE);
    await Promise.allSettled(batch.map((u) => processSingleUrl(u)));
  }

  // Order synced products matching sitemap first, then any custom manually added DB items
  const sitemapProdUrls = urls.filter((u) => u.includes('/products/'));
  const orderedIds = sitemapProdUrls
    .map((u) => u.split('/').pop()?.split('-').pop()?.split('?')[0] || '')
    .filter(Boolean);

  const finalProducts: SyncedProduct[] = [];
  const seenIds = new Set<string>();

  for (const id of orderedIds) {
    const p = mergedProductsMap.get(id);
    if (p && !seenIds.has(id)) {
      finalProducts.push(p);
      seenIds.add(id);
    }
  }
  for (const [id, p] of mergedProductsMap.entries()) {
    if (!seenIds.has(id) && p?.isManualCustom) {
      if (p.url && /giftghor\.world/i.test(p.url)) {
        p.url = p.url.replace(/https?:\/\/(www\.)?giftghor\.world/gi, DEFAULT_STORE_DOMAIN);
      }
      finalProducts.push(p);
      seenIds.add(id);
    }
  }

  db.products = finalProducts;
  db.crawledPages = Array.from(crawledPagesMap.values());
  db.lastTrainedAt = new Date().toISOString();
  db.trainingVersion = (Number(db.trainingVersion) || 1) + 1;

  if (options?.saveFn) {
    options.saveFn(db);
  }

  if (options?.writeScrapedCatalogFile) {
    const targetPath = path.join(process.cwd(), 'src', 'db', 'scraped_products.ts');
    const serialized = JSON.stringify(finalProducts, null, 2);
    const fileContent = `// Auto-synced live from ${targetSitemap}\nexport const products = ${serialized};\n`;
    fs.writeFileSync(targetPath, fileContent, 'utf-8');
  }

  const outOfStockCount = finalProducts.filter((p) => p.stockStatus === 'out_of_stock' || p.stockQuantity <= 0).length;
  const lowStockCount = finalProducts.filter((p) => p.stockStatus === 'low_stock').length;

  return {
    success: true,
    sitemapUrl: targetSitemap,
    totalUrls: urls.length,
    pagesCrawled,
    productsSynced,
    outOfStockCount,
    lowStockCount,
    products: finalProducts,
    crawledPages: db.crawledPages,
  };
}
