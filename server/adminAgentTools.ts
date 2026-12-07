import axios from 'axios';
import { FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import { verifyOrderIntegrity } from './bdGeoVerification.js';
import {
  ADMIN_AGENT_CANDIDATE_MODELS,
  buildFastModelRequestConfig,
  clearGeminiSuccessCooldown,
  estimateRequestTokens,
  getPrioritizedCandidateModels,
  markGeminiFailureCooldown,
  recordKeyModelUsage,
  selectKeysForModel,
  warmUpGeminiModelDiscovery,
} from './geminiFailover.js';
import { callOpenRouterChatFallback } from './openRouterFallback.js';
import { lookupSteadfastParcelDirect } from './steadfastService.js';

export interface AdminAgentContext {
  DB: any;
  saveDB: (db: any) => void;
  saveOrderToFirestore: (order: any) => Promise<any>;
  deleteOrderFromFirestore: (id: string) => Promise<any>;
  saveSettingsToFirestore: (settings: any) => Promise<any>;
  syncSession: (session: any) => void;
  deductStock: (
    productName: string,
    quantity: number,
    db: any,
    saveFn: (db: any) => void,
    meta?: any
  ) => any;
  sendStockAlert: (alertText: string, settings: any) => Promise<any>;
  sendNewOrderEmail: (order: any, settings: any) => Promise<any>;
  sendTelegramSteadfastReceipt?: (order: any, settings?: any) => Promise<any>;
  sendSystemEmail?: (
    options: {
      to: string | string[];
      subject: string;
      html: string;
      from?: string;
      attachments?: any[];
    },
    config?: any
  ) => Promise<{ success: boolean; method: string; error?: string }>;
  sendOrderReceiptEmail?: (
    order: any,
    targetEmail: string,
    options?: {
      customSubject?: string;
      customNote?: string;
      senderName?: string;
    },
    config?: any
  ) => Promise<{ success: boolean; method: string; error?: string }>;
  sendFacebookMessage: (psid: string, text: string, token: string, opts?: any) => Promise<any>;
  getEffectiveFacebookAccessToken: (db: any) => string;
  takeThreadControlForBot: (psid: string, token: string) => Promise<any>;
  passThreadControlToMetaInbox: (psid: string, token: string) => Promise<any>;
  getSteadfastCredentials: (settings: any) => any;
  querySteadfastTracking: (identifiers: any, creds: any) => Promise<any>;
  syncAllBookedOrdersWithSteadfast: (orders: any, creds: any, onUpdate?: any) => Promise<any>;
  getSteadfastBalance: (creds: any) => Promise<any>;
  fetchAnalyticsData: () => Promise<string>;
  fetchSearchConsoleData: () => Promise<string>;
  fetchFacebookInsights: (settings: any) => Promise<string>;
  buildGeminiHealthPayload: () => any;
  getLoginLogs: (limit?: number) => Promise<any[]>;
  getAllGeminiApiKeysWithMeta: () => Array<{
    keyIndex: number;
    keyLabel: string;
    source: string;
    maskedKey: string;
    rawKey: string;
  }>;
  recordGeminiCallTelemetry: (params: any) => void;
  getActiveKeyIndex: () => number;
  setActiveKeyIndex: (idx: number) => void;
  defaultCatalog: any[];
  adminUser?: {
    id: string;
    name: string;
    email: string;
    role: 'superadmin' | 'moderator' | 'support';
    isOwner?: boolean;
    permissions?: {
      canManageOrders?: boolean;
      canChat?: boolean;
      canManageProducts?: boolean;
      canManageKnowledge?: boolean;
      canManageSettings?: boolean;
      canManageTeam?: boolean;
    };
  };
}

export const ADMIN_AGENT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'get_admin_dashboard_overview',
    description:
      'Returns complete Admin Panel overview: order counts by status, revenue, products & low-stock alerts, chat sessions summary, team members, delivery policy, branding, bot instructions, and knowledge base counts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        includeTeamAndKnowledge: {
          type: Type.BOOLEAN,
          description: 'Set true to include team members list, crawled pages, and uploaded files summary.',
        },
      },
    },
  },
  {
    name: 'list_or_search_orders',
    description:
      'List or search orders in the Admin Panel by status, order number (e.g. GG-1015), customer name, phone number, address, or product name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          description:
            'Filter by status: all, pending, confirmed, steadfast_booked, delivered, or cancelled. Defaults to all.',
        },
        query: {
          type: Type.STRING,
          description: 'Search text matching orderNumber, customerName, customerPhone, customerAddress, or productName.',
        },
        limit: {
          type: Type.INTEGER,
          description: 'Maximum number of orders to return (default 15, max 50).',
        },
      },
    },
  },
  {
    name: 'create_order',
    description:
      'Create / enter a new manual order into the Admin Panel database & Firestore, and auto-deduct product stock.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        customerName: { type: Type.STRING, description: 'Full name of customer.' },
        customerPhone: { type: Type.STRING, description: 'Customer mobile phone number (required).' },
        customerAddress: { type: Type.STRING, description: 'Full delivery address.' },
        productName: { type: Type.STRING, description: 'Product name & optional color/variant (required).' },
        quantity: { type: Type.INTEGER, description: 'Order quantity (default 1).' },
        codAmount: { type: Type.NUMBER, description: 'Product price / COD subtotal in BDT (excluding delivery charge).' },
        deliveryLocation: {
          type: Type.STRING,
          description: 'inside_dhaka or outside_dhaka (default inside_dhaka).',
        },
        deliveryCharge: {
          type: Type.NUMBER,
          description: 'Optional custom delivery charge in BDT.',
        },
        notes: { type: Type.STRING, description: 'Optional order notes.' },
      },
      required: ['customerPhone', 'productName'],
    },
  },
  {
    name: 'verify_order',
    description:
      'Verify an incoming order in the Admin Panel: validates whether the address exists in Bangladesh (District & Thana), checks customer name, BD mobile number, COD amount, and duplicate entries for any suspicious/fake patterns. If clean, marks status as "confirmed". If suspicious, keeps "pending" with warning flags. NEVER books Steadfast.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        identifier: {
          type: Type.STRING,
          description: 'Order ID (ord-...), orderNumber (GG-...), or customerPhone. Omit or pass "latest_pending" to verify pending orders.',
        },
      },
    },
  },
  {
    name: 'update_order',
    description:
      'Edit an existing order in the Admin Panel by orderId, orderNumber (e.g. GG-1015), or customerPhone. Can change status, address, phone, name, product, quantity, price, deliveryCharge, or notes.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        identifier: {
          type: Type.STRING,
          description: 'Order ID (ord-...), orderNumber (GG-...), or customerPhone of the order to edit.',
        },
        status: {
          type: Type.STRING,
          description: 'New status: pending, confirmed, steadfast_booked, delivered, or cancelled.',
        },
        customerName: { type: Type.STRING },
        customerPhone: { type: Type.STRING },
        customerAddress: { type: Type.STRING },
        productName: { type: Type.STRING },
        quantity: { type: Type.INTEGER },
        codAmount: { type: Type.NUMBER },
        deliveryLocation: { type: Type.STRING, description: 'inside_dhaka or outside_dhaka' },
        deliveryCharge: { type: Type.NUMBER },
        totalAmount: { type: Type.NUMBER },
        notes: { type: Type.STRING },
      },
      required: ['identifier'],
    },
  },
  {
    name: 'delete_order',
    description: 'Permanently delete an order from the Admin Panel by orderId or orderNumber when explicitly requested.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        identifier: {
          type: Type.STRING,
          description: 'Order ID (ord-...) or orderNumber (GG-...) to delete.',
        },
      },
      required: ['identifier'],
    },
  },
  {
    name: 'list_or_search_products',
    description: 'View or search all products, prices, categories, variants, and inventory stock levels in the store.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Optional product title, category, or ID search filter.' },
        stockFilter: {
          type: Type.STRING,
          description: 'Filter: all, in_stock, low_stock, or out_of_stock.',
        },
        limit: { type: Type.INTEGER, description: 'Max products to return (default 25).' },
      },
    },
  },
  {
    name: 'create_or_update_product',
    description:
      'Add a new product OR update an existing product (matched by productId or exact/partial title), including price, stockQuantity, colorVariants, category, description, imageUrl.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        productId: { type: Type.STRING, description: 'Existing product ID when editing (optional).' },
        matchTitle: {
          type: Type.STRING,
          description: 'Existing product title to match when editing without productId.',
        },
        title: { type: Type.STRING, description: 'Product title / name.' },
        price: { type: Type.NUMBER, description: 'Selling price in BDT.' },
        originalPrice: { type: Type.NUMBER, description: 'Optional original/regular price before discount in BDT.' },
        category: { type: Type.STRING, description: 'Product category (e.g. Ladies Wallet, Ladies Bag, Gift Box).' },
        description: { type: Type.STRING, description: 'Product description.' },
        stockQuantity: { type: Type.INTEGER, description: 'Total stock count.' },
        lowStockThreshold: { type: Type.INTEGER, description: 'Low stock alert threshold (default 3).' },
        colorVariantsJson: {
          type: Type.STRING,
          description: 'Optional JSON string mapping color name to stock count, e.g. {"Black": 10, "Pink": 5}.',
        },
        imageUrl: { type: Type.STRING, description: 'Product image URL.' },
        url: { type: Type.STRING, description: 'Product webpage URL.' },
      },
    },
  },
  {
    name: 'delete_product',
    description: 'Delete a product from the catalog by productId or exact title when explicitly instructed.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        identifier: { type: Type.STRING, description: 'Product ID or exact product title.' },
      },
      required: ['identifier'],
    },
  },
  {
    name: 'list_or_search_chats',
    description:
      'View customer chat sessions (Web & Facebook Messenger) or inspect full conversation messages of a specific customer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sessionId: {
          type: Type.STRING,
          description: 'Optional exact sessionId to inspect full message history of that customer.',
        },
        source: { type: Type.STRING, description: 'Filter by platform: all, facebook, or web.' },
        mode: { type: Type.STRING, description: 'Filter by mode: all, ai, or admin_takeover.' },
        query: { type: Type.STRING, description: 'Search by customer name, phone, or message text.' },
        limit: { type: Type.INTEGER, description: 'Max sessions to return (default 15).' },
      },
    },
  },
  {
    name: 'manage_chat_session',
    description:
      'Send an admin reply to a customer (on Web chat or Facebook Messenger), or switch session mode between AI and human takeover, or mark resolved/active.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sessionId: { type: Type.STRING, description: 'Target customer chat session ID (required).' },
        action: {
          type: Type.STRING,
          description: 'Action: send_reply, set_mode_ai, set_mode_human, resolve, or reopen.',
        },
        replyText: { type: Type.STRING, description: 'Message text to send when action is send_reply.' },
      },
      required: ['sessionId', 'action'],
    },
  },
  {
    name: 'manage_faqs',
    description: 'List, create, edit, or delete store FAQs in the Knowledge Base.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING, description: 'Action: list, create, update, or delete.' },
        faqId: { type: Type.STRING, description: 'FAQ ID for update or delete.' },
        question: { type: Type.STRING, description: 'FAQ question text.' },
        answer: { type: Type.STRING, description: 'FAQ answer text.' },
        category: {
          type: Type.STRING,
          description: 'Category: general, delivery, order, payment, or customization.',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'get_or_update_settings',
    description:
      'View or update Admin Panel settings: deliveryPolicy (charges, times, return policy), botInstructions (how customer bot speaks), branding (storeName, welcomeMessage, primaryColor), or bot toggles.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING, description: 'get or update' },
        insideDhakaCost: { type: Type.NUMBER },
        outsideDhakaCost: { type: Type.NUMBER },
        deliveryTimeDhaka: { type: Type.STRING },
        deliveryTimeOutside: { type: Type.STRING },
        returnPolicyText: { type: Type.STRING },
        specialNotice: { type: Type.STRING },
        botInstructions: { type: Type.STRING },
        storeName: { type: Type.STRING },
        widgetTitle: { type: Type.STRING },
        welcomeMessage: { type: Type.STRING },
        primaryColor: { type: Type.STRING },
      },
      required: ['action'],
    },
  },
  {
    name: 'get_analytics_and_system_health',
    description:
      'Fetch live Google Analytics (GA4), Google Search Console (all properties), Facebook Insights, Gemini API Health Matrix, Steadfast Courier Balance, Admin Login Logs, and Knowledge Base pages/files.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        scope: {
          type: Type.STRING,
          description:
            'Which report to fetch: all, analytics, search_console, facebook, api_health, steadfast_balance, login_logs, or knowledge_sources.',
        },
      },
      required: ['scope'],
    },
  },
  {
    name: 'steadfast_courier_action',
    description:
      'ADMIN-ONLY Steadfast Courier tool: check live parcel tracking status (by Order Number GG-..., Steadfast Consignment ID / CN ID, Tracking Code, Customer Phone, or Customer Name — works EVEN for parcels booked directly on Steadfast portal outside local DB!), check recent Steadfast parcels (action="track_recent_parcels"), sync all booked orders, or book an order. CRITICAL RULE: NEVER call action="book_order" unless the Admin explicitly commanded you to send/book that order into Steadfast Courier!',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'track_order, track_recent_parcels, book_order, or sync_all.',
        },
        orderIdentifier: {
          type: Type.STRING,
          description:
            'Order ID (ord-...), Order Number (GG-...), Steadfast Consignment ID (CN ID), Steadfast Tracking Code, Customer Phone, or Customer Name. Omit only for sync_all or track_recent_parcels.',
        },
        consignmentId: {
          type: Type.STRING,
          description: 'Optional Steadfast Consignment ID (CN ID) for direct live tracking.',
        },
        trackingCode: {
          type: Type.STRING,
          description: 'Optional Steadfast Tracking Code for direct live tracking.',
        },
        invoice: {
          type: Type.STRING,
          description: 'Optional Invoice / Order Number (e.g. GG-1015) for direct live tracking.',
        },
        limit: {
          type: Type.INTEGER,
          description: 'Optional max parcels for track_recent_parcels (default 8, max 15).',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'send_email_or_receipt',
    description:
      'Send any corporate, business, partnership, supplier, customer inquiry, or general email, OR send an order confirmation email with the official PNG digital receipt attached. For non-order/corporate emails, omit orderIdentifier and set attachReceipt=false.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        to: {
          type: Type.STRING,
          description: 'Recipient email address (or comma-separated emails, e.g. partner@company.com).',
        },
        subject: {
          type: Type.STRING,
          description: 'Email subject line.',
        },
        message: {
          type: Type.STRING,
          description: 'Full email body message or corporate note.',
        },
        orderIdentifier: {
          type: Type.STRING,
          description:
            'Optional. Order number (e.g. GG-1015), order ID (ord-...), or customer phone ONLY when sending an order receipt email.',
        },
        attachReceipt: {
          type: Type.BOOLEAN,
          description:
            'Set true ONLY when sending an order digital receipt PNG. Set false for all corporate, business, inquiry, or non-order emails.',
        },
      },
      required: ['to'],
    },
  },
];

const WRITE_TOOLS = new Set([
  'create_order',
  'verify_order',
  'update_order',
  'delete_order',
  'create_or_update_product',
  'delete_product',
  'manage_chat_session',
  'manage_faqs',
  'get_or_update_settings',
  'steadfast_courier_action',
  'send_email_or_receipt',
]);

export function isWriteAgentTool(toolName: string, args?: any): boolean {
  if (toolName === 'get_or_update_settings') {
    return args?.action === 'update';
  }
  if (toolName === 'manage_faqs') {
    return args?.action && args.action !== 'list';
  }
  if (toolName === 'steadfast_courier_action') {
    return args?.action !== 'track_order' && args?.action !== 'track_recent_parcels';
  }
  return WRITE_TOOLS.has(toolName);
}

export function isToolAllowedForAdmin(
  toolName: string,
  args: Record<string, any> | undefined,
  adminUser?: AdminAgentContext['adminUser']
): { allowed: boolean; reason?: string } {
  if (!adminUser || adminUser.role === 'superadmin' || adminUser.isOwner) {
    return { allowed: true };
  }
  const perms = adminUser.permissions || {};

  if (toolName === 'create_order' || toolName === 'verify_order' || toolName === 'update_order' || toolName === 'delete_order') {
    if (!perms.canManageOrders) {
      return { allowed: false, reason: 'Order edit permission required (canManageOrders).' };
    }
  }
  if (toolName === 'steadfast_courier_action' && args?.action !== 'track_order' && args?.action !== 'track_recent_parcels') {
    if (!perms.canManageOrders) {
      return { allowed: false, reason: 'Steadfast booking/sync requires order management permission.' };
    }
  }
  if (toolName === 'create_or_update_product' || toolName === 'delete_product') {
    if (!perms.canManageProducts) {
      return { allowed: false, reason: 'Product edit permission required (canManageProducts).' };
    }
  }
  if (toolName === 'manage_chat_session') {
    if (!perms.canChat) {
      return { allowed: false, reason: 'Chat management permission required (canChat).' };
    }
  }
  if (toolName === 'manage_faqs' && args?.action && args.action !== 'list') {
    if (!perms.canManageKnowledge) {
      return { allowed: false, reason: 'Knowledge Base edit permission required (canManageKnowledge).' };
    }
  }
  if (toolName === 'get_or_update_settings' && args?.action === 'update') {
    if (!perms.canManageSettings) {
      return { allowed: false, reason: 'Settings update permission required (canManageSettings).' };
    }
  }
  if (toolName === 'get_analytics_and_system_health' && args?.scope === 'login_logs') {
    if (!perms.canManageTeam) {
      return { allowed: false, reason: 'Login logs are restricted to Master Owner / Super Admin.' };
    }
  }
  return { allowed: true };
}

export function getToolsForAdminUser(adminUser?: AdminAgentContext['adminUser']): FunctionDeclaration[] {
  if (!adminUser || adminUser.role === 'superadmin' || adminUser.isOwner) {
    return ADMIN_AGENT_TOOLS;
  }
  const perms = adminUser.permissions || {};
  return ADMIN_AGENT_TOOLS.filter((tool) => {
    switch (tool.name) {
      case 'create_order':
      case 'verify_order':
      case 'update_order':
      case 'delete_order':
        return !!perms.canManageOrders;
      case 'create_or_update_product':
      case 'delete_product':
        return !!perms.canManageProducts;
      case 'manage_chat_session':
        return !!perms.canChat;
      default:
        return true;
    }
  });
}

function normalizeAdminSearchText(raw: string): string {
  return String(raw || '')
    .replace(/[০-৯]/g, (d) => '0123456789'['০১২৩৪৫৬৭৮৯'.indexOf(d)] || d)
    .trim()
    .replace(/^#/, '');
}

function findOrderByIdentifier(ordersMap: Record<string, any>, identifier: string): any | null {
  if (!ordersMap || !identifier) return null;
  const raw = normalizeAdminSearchText(identifier);
  if (!raw) return null;
  if (ordersMap[raw]) return ordersMap[raw];
  const lower = raw.toLowerCase();
  const digits = raw.replace(/\D/g, '');
  const list = (Object.values(ordersMap) as any[])
    .filter(Boolean)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  return (
    list.find((o) => String(o.orderNumber || '').toLowerCase() === lower) ||
    list.find((o) => o.steadfastConsignmentId && String(o.steadfastConsignmentId).trim().toLowerCase() === lower) ||
    list.find((o) => o.steadfastTrackingCode && String(o.steadfastTrackingCode).trim().toLowerCase() === lower) ||
    list.find(
      (o) =>
        digits.length >= 6 &&
        String(o.customerPhone || '').replace(/\D/g, '').endsWith(digits.slice(-10)) &&
        (o.steadfastConsignmentId || o.steadfastTrackingCode || o.status === 'steadfast_booked')
    ) ||
    list.find((o) => digits.length >= 6 && String(o.customerPhone || '').replace(/\D/g, '').endsWith(digits.slice(-10))) ||
    list.find((o) => lower.length >= 3 && String(o.customerName || '').toLowerCase().includes(lower)) ||
    null
  );
}

function computeStockStatus(qty: number, threshold: number): 'in_stock' | 'low_stock' | 'out_of_stock' {
  if (qty <= 0) return 'out_of_stock';
  if (qty <= threshold) return 'low_stock';
  return 'in_stock';
}

export async function executeAdminAgentTool(
  toolName: string,
  args: Record<string, any> = {},
  ctx: AdminAgentContext
): Promise<{ success: boolean; mutated: boolean; data?: any; error?: string }> {
  const permCheck = isToolAllowedForAdmin(toolName, args, ctx.adminUser);
  if (!permCheck.allowed) {
    return { success: false, mutated: false, error: permCheck.reason || 'Permission denied.' };
  }

  const { DB, saveDB } = ctx;

  try {
    switch (toolName) {
      case 'get_admin_dashboard_overview': {
        if (!DB.orders) DB.orders = {};
        const products: any[] = DB.products || ctx.defaultCatalog;
        const orders = Object.values(DB.orders || {}) as any[];
        const sessions = Object.values(DB.sessions || {}) as any[];

        const statusBreakdown: Record<string, number> = {
          pending: 0,
          confirmed: 0,
          steadfast_booked: 0,
          delivered: 0,
          cancelled: 0,
        };
        let totalRevenue = 0;
        const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
        let todayOrdersCount = 0;
        let todayRevenue = 0;

        for (const o of orders) {
          const st = String(o.status || 'pending');
          statusBreakdown[st] = (statusBreakdown[st] || 0) + 1;
          const amt = Number(o.totalAmount || 0) || 0;
          if (st !== 'cancelled') totalRevenue += amt;
          const oDate = o.createdAt
            ? new Date(o.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
            : '';
          if (oDate === todayStr) {
            todayOrdersCount += 1;
            if (st !== 'cancelled') todayRevenue += amt;
          }
        }

        const lowStock = products
          .filter((p) => {
            const qty = typeof p.stockQuantity === 'number' ? p.stockQuantity : 25;
            const th = typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 3;
            return qty <= th || p.stockStatus === 'out_of_stock' || p.stockStatus === 'low_stock';
          })
          .map((p) => ({
            id: p.id,
            title: p.title,
            stockQuantity: typeof p.stockQuantity === 'number' ? p.stockQuantity : 0,
            stockStatus: p.stockStatus,
          }));

        const unreadSessions = sessions.filter((s) => (s.unreadCount || 0) > 0).length;
        const handoverQueue = sessions.filter((s) => s.requestedHuman || s.mode === 'admin_takeover').length;

        const payload: any = {
          branding: DB.branding,
          deliveryPolicy: DB.deliveryPolicy,
          botInstructions: DB.botInstructions || DB.adminSettings?.botToneInstruction || '',
          replyWordLimitPreset: DB.adminSettings?.replyWordLimitPreset || 'short',
          ordersSummary: {
            totalOrders: orders.length,
            statusBreakdown,
            totalNonCancelledRevenueBDT: totalRevenue,
            todayOrdersCount,
            todayRevenueBDT: todayRevenue,
          },
          inventorySummary: {
            totalProducts: products.length,
            lowOrOutOfStockCount: lowStock.length,
            lowStockItems: lowStock,
          },
          chatSummary: {
            totalSessions: sessions.length,
            unreadSessions,
            handoverQueueCount: handoverQueue,
          },
          knowledgeSummary: {
            faqsCount: (DB.faqs || []).length,
            crawledPagesCount: (DB.crawledPages || []).length,
            uploadedFilesCount: (DB.uploadedFiles || []).length,
            lastTrainedAt: DB.lastTrainedAt,
          },
        };

        if (args.includeTeamAndKnowledge) {
          payload.teamMembers = (DB.teamMembers || []).map((m: any) => ({
            id: m.id,
            name: m.name,
            email: m.email,
            role: m.role,
            status: m.status,
            lastLoginAt: m.lastLoginAt,
          }));
          payload.crawledPages = (DB.crawledPages || []).slice(0, 15).map((p: any) => ({
            title: p.title,
            url: p.url,
            status: p.status,
            itemsFound: p.itemsFound,
          }));
          payload.uploadedFiles = (DB.uploadedFiles || []).map((f: any) => ({
            fileName: f.fileName,
            fileType: f.fileType,
            parsedItemsCount: f.parsedItemsCount,
          }));
        }

        return { success: true, mutated: false, data: payload };
      }

      case 'list_or_search_orders': {
        if (!DB.orders) DB.orders = {};
        const statusFilter = String(args.status || 'all').toLowerCase();
        const query = String(args.query || '').trim().toLowerCase();
        const limit = Math.min(Math.max(Number(args.limit) || 15, 1), 50);

        let orders = Object.values(DB.orders) as any[];
        if (statusFilter !== 'all') {
          orders = orders.filter((o) => String(o.status || '').toLowerCase() === statusFilter);
        }
        if (query) {
          orders = orders.filter((o) =>
            [
              o.id,
              o.orderNumber,
              o.customerName,
              o.customerPhone,
              o.customerAddress,
              o.productName,
              o.notes,
              o.steadfastTrackingCode,
              o.steadfastConsignmentId,
            ]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(query))
          );
        }

        orders.sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );

        return {
          success: true,
          mutated: false,
          data: {
            totalMatched: orders.length,
            orders: orders.slice(0, limit),
          },
        };
      }

      case 'create_order': {
        if (!DB.orders) DB.orders = {};
        const customerPhone = String(args.customerPhone || '').trim();
        const productName = String(args.productName || '').trim();
        if (!customerPhone || !productName) {
          return { success: false, mutated: false, error: 'customerPhone and productName are required.' };
        }

        // Duplicate prevention within 15 mins for same phone + same product
        const cleanDigits = customerPhone.replace(/\D/g, '').slice(-10);
        const fifteenMinsAgo = Date.now() - 15 * 60 * 1000;
        const dupOrder = Object.values(DB.orders).find((o: any) => {
          if (!o || o.status === 'cancelled') return false;
          const oDigits = String(o.customerPhone || '').replace(/\D/g, '').slice(-10);
          const samePhone = cleanDigits.length >= 10 && oDigits === cleanDigits;
          const sameProd =
            String(o.productName || '').toLowerCase().includes(productName.toLowerCase()) ||
            productName.toLowerCase().includes(String(o.productName || '').toLowerCase());
          const ageOk = new Date(o.createdAt || 0).getTime() > fifteenMinsAgo;
          return samePhone && sameProd && ageOk;
        }) as any;
        if (dupOrder) {
          return {
            success: true,
            mutated: false,
            data: {
              duplicatePrevented: true,
              message: `Order ${dupOrder.orderNumber} already exists for this customer & product (duplicate entry prevented).`,
              order: dupOrder,
            },
          };
        }

        const deliveryLocation =
          args.deliveryLocation === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka';
        const defaultCharge =
          deliveryLocation === 'inside_dhaka'
            ? DB.deliveryPolicy?.insideDhakaCost || 70
            : DB.deliveryPolicy?.outsideDhakaCost || 130;
        const dCharge =
          args.deliveryCharge !== undefined ? Number(args.deliveryCharge) : Number(defaultCharge);
        const qty = Math.max(1, Math.floor(Number(args.quantity) || 1));

        // Try matching catalog price if codAmount omitted
        let unitOrSubtotal = Number(args.codAmount);
        if (!unitOrSubtotal || isNaN(unitOrSubtotal)) {
          const matchedProd = (DB.products || []).find((p: any) =>
            String(p.title || '').toLowerCase().includes(productName.toLowerCase()) ||
            productName.toLowerCase().includes(String(p.title || '').toLowerCase())
          );
          unitOrSubtotal = matchedProd ? Number(matchedProd.price || 790) * qty : 790 * qty;
        }

        const orderId = 'ord-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
        const orderNumber = `GG-${1001 + Object.keys(DB.orders).length}`;
        const nowIso = new Date().toISOString();
        const newOrder: any = {
          id: orderId,
          orderNumber,
          customerName: String(args.customerName || 'Customer').trim(),
          customerPhone,
          customerAddress: String(args.customerAddress || '').trim(),
          productName,
          quantity: qty,
          codAmount: unitOrSubtotal,
          deliveryLocation,
          deliveryCharge: dCharge,
          totalAmount: unitOrSubtotal + dCharge,
          status: 'pending' as const,
          source: 'manual' as const,
          notes: String(args.notes || 'Created by AI Admin Agent').trim(),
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
        saveDB(DB);
        await ctx.saveOrderToFirestore(newOrder).catch(() => {});

        const stockRes = ctx.deductStock(newOrder.productName, newOrder.quantity, DB, saveDB, {
          source: 'admin_ai_agent',
          customerName: newOrder.customerName,
          customerPhone: newOrder.customerPhone,
        });
        if (stockRes?.alertText) {
          ctx.sendStockAlert(stockRes.alertText, DB.adminSettings).catch(() => {});
        }
        ctx.sendNewOrderEmail(newOrder, DB.adminSettings).catch(() => {});

        return {
          success: true,
          mutated: true,
          data: {
            message: `Order ${orderNumber} created (${newOrder.status}). ${integrity.summaryBangla}`,
            order: newOrder,
            verification: integrity,
            stockInfo: stockRes,
          },
        };
      }

      case 'verify_order': {
        if (!DB.orders) DB.orders = {};
        const ident = String(args.identifier || '').trim();
        let targets: any[] = [];
        if (!ident || ident.toLowerCase() === 'latest_pending' || ident.toLowerCase() === 'all_pending') {
          targets = Object.values(DB.orders)
            .filter((o: any) => o && (o.status === 'pending' || !o.adminVerified))
            .sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
            .slice(0, ident.toLowerCase() === 'all_pending' ? 10 : 1);
        } else {
          const single = findOrderByIdentifier(DB.orders, ident);
          if (single) targets = [single];
        }

        if (targets.length === 0) {
          return { success: false, mutated: false, error: ident ? `Order "${ident}" not found.` : 'No pending/unverified orders found.' };
        }

        const results: any[] = [];
        const nowIso = new Date().toISOString();
        for (const ord of targets) {
          if (ord.status === 'steadfast_booked' || ord.status === 'delivered' || ord.status === 'cancelled') {
            results.push({ orderNumber: ord.orderNumber, status: ord.status, skipped: true, reason: `Already ${ord.status}` });
            continue;
          }
          const integrity = verifyOrderIntegrity(ord, DB.orders);
          const updatedOrd: any = {
            ...ord,
            status: integrity.recommendedStatus,
            adminVerified: integrity.verified,
            verifiedBy: 'Admin Panel AI Agent',
            verifiedAt: nowIso,
            district: integrity.geo.detectedDistrict || ord.district,
            thana: integrity.geo.detectedThana || ord.thana,
            verificationDetails: {
              verified: integrity.verified,
              riskLevel: integrity.riskLevel,
              flags: integrity.flags,
              detectedDistrict: integrity.geo.detectedDistrict,
              detectedDistrictBn: integrity.geo.detectedDistrictBn,
              detectedThana: integrity.geo.detectedThana,
              detectedThanaBn: integrity.geo.detectedThanaBn,
              normalizedLocation: integrity.geo.normalizedLocationLabel,
            },
            updatedAt: nowIso,
          };
          DB.orders[ord.id] = updatedOrd;
          await ctx.saveOrderToFirestore(updatedOrd).catch(() => {});
          results.push({
            orderNumber: updatedOrd.orderNumber,
            newStatus: updatedOrd.status,
            verified: integrity.verified,
            riskLevel: integrity.riskLevel,
            flags: integrity.flags,
            location: integrity.geo.normalizedLocationLabel,
            summaryBangla: integrity.summaryBangla,
          });
        }
        saveDB(DB);

        return {
          success: true,
          mutated: true,
          data: {
            verifiedCount: results.length,
            results,
            note: 'Orders checked & verified ONLY. Steadfast was NOT booked automatically.',
          },
        };
      }

      case 'update_order': {
        if (!DB.orders) DB.orders = {};
        const target = findOrderByIdentifier(DB.orders, String(args.identifier || ''));
        if (!target) {
          return { success: false, mutated: false, error: `Order matching "${args.identifier}" not found.` };
        }

        const allowedStatuses = new Set(['pending', 'confirmed', 'steadfast_booked', 'delivered', 'cancelled']);
        const updated = { ...target };

        if (args.status && allowedStatuses.has(String(args.status))) updated.status = String(args.status);
        if (args.customerName !== undefined) updated.customerName = String(args.customerName);
        if (args.customerPhone !== undefined) updated.customerPhone = String(args.customerPhone);
        if (args.customerAddress !== undefined) updated.customerAddress = String(args.customerAddress);
        if (args.productName !== undefined) updated.productName = String(args.productName);
        if (args.quantity !== undefined) updated.quantity = Math.max(1, Math.floor(Number(args.quantity)));
        if (args.deliveryLocation === 'inside_dhaka' || args.deliveryLocation === 'outside_dhaka') {
          updated.deliveryLocation = args.deliveryLocation;
        }
        if (args.codAmount !== undefined) updated.codAmount = Number(args.codAmount);
        if (args.deliveryCharge !== undefined) updated.deliveryCharge = Number(args.deliveryCharge);
        if (args.totalAmount !== undefined) {
          updated.totalAmount = Number(args.totalAmount);
        } else if (args.codAmount !== undefined || args.deliveryCharge !== undefined) {
          updated.totalAmount = Number(updated.codAmount || 0) + Number(updated.deliveryCharge || 0);
        }
        if (args.notes !== undefined) updated.notes = String(args.notes);
        updated.updatedAt = new Date().toISOString();

        DB.orders[target.id] = updated;
        saveDB(DB);
        await ctx.saveOrderToFirestore(updated).catch(() => {});

        return {
          success: true,
          mutated: true,
          data: { message: `Order ${updated.orderNumber} updated.`, order: updated },
        };
      }

      case 'delete_order': {
        if (!DB.orders) DB.orders = {};
        const target = findOrderByIdentifier(DB.orders, String(args.identifier || ''));
        if (!target) {
          return { success: false, mutated: false, error: `Order "${args.identifier}" not found.` };
        }
        delete DB.orders[target.id];
        saveDB(DB);
        await ctx.deleteOrderFromFirestore(target.id).catch(() => {});
        return {
          success: true,
          mutated: true,
          data: { message: `Order ${target.orderNumber} (${target.id}) deleted.` },
        };
      }

      case 'list_or_search_products': {
        let products: any[] = DB.products || [];
        const query = String(args.query || '').trim().toLowerCase();
        const stockFilter = String(args.stockFilter || 'all').toLowerCase();
        const limit = Math.min(Math.max(Number(args.limit) || 25, 1), 100);

        if (query) {
          products = products.filter((p) =>
            [p.id, p.title, p.category, p.description]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(query))
          );
        }
        if (stockFilter !== 'all') {
          products = products.filter((p) => {
            const qty = typeof p.stockQuantity === 'number' ? p.stockQuantity : 25;
            const th = typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 3;
            const status = p.stockStatus || computeStockStatus(qty, th);
            return status === stockFilter;
          });
        }

        return {
          success: true,
          mutated: false,
          data: {
            totalMatched: products.length,
            products: products.slice(0, limit).map((p) => ({
              id: p.id,
              title: p.title,
              price: p.price,
              originalPrice: p.originalPrice,
              category: p.category,
              stockQuantity: p.stockQuantity,
              lowStockThreshold: p.lowStockThreshold,
              stockStatus: p.stockStatus,
              colorVariants: p.colorVariants,
              url: p.url,
            })),
          },
        };
      }

      case 'create_or_update_product': {
        if (!Array.isArray(DB.products)) DB.products = [];
        let existingIdx = -1;
        if (args.productId) {
          existingIdx = DB.products.findIndex((p: any) => p.id === args.productId);
        }
        if (existingIdx === -1 && args.matchTitle) {
          const mt = String(args.matchTitle).trim().toLowerCase();
          existingIdx = DB.products.findIndex(
            (p: any) => String(p.title || '').toLowerCase() === mt
          );
          if (existingIdx === -1) {
            existingIdx = DB.products.findIndex((p: any) =>
              String(p.title || '').toLowerCase().includes(mt)
            );
          }
        }

        let parsedVariants: Record<string, number> | undefined;
        if (typeof args.colorVariantsJson === 'string' && args.colorVariantsJson.trim()) {
          try {
            const obj = JSON.parse(args.colorVariantsJson);
            if (obj && typeof obj === 'object') {
              parsedVariants = {};
              for (const [k, v] of Object.entries(obj)) {
                parsedVariants[k] = Math.max(0, Math.floor(Number(v) || 0));
              }
            }
          } catch {
            // ignore invalid JSON
          }
        }

        if (existingIdx !== -1) {
          const prod = { ...DB.products[existingIdx] };
          if (args.title !== undefined) prod.title = String(args.title);
          if (args.price !== undefined) prod.price = Number(args.price);
          if (args.originalPrice !== undefined) prod.originalPrice = Number(args.originalPrice);
          if (args.category !== undefined) prod.category = String(args.category);
          if (args.description !== undefined) prod.description = String(args.description);
          if (args.imageUrl !== undefined) prod.imageUrl = String(args.imageUrl);
          if (args.url !== undefined) prod.url = String(args.url);
          if (args.lowStockThreshold !== undefined) {
            prod.lowStockThreshold = Math.max(1, Math.floor(Number(args.lowStockThreshold)));
          }
          if (parsedVariants) {
            prod.colorVariants = parsedVariants;
            prod.stockQuantity = Object.values(parsedVariants).reduce((a, b) => a + b, 0);
          } else if (args.stockQuantity !== undefined) {
            prod.stockQuantity = Math.max(0, Math.floor(Number(args.stockQuantity)));
          }
          const th = prod.lowStockThreshold || 3;
          const qty = typeof prod.stockQuantity === 'number' ? prod.stockQuantity : 25;
          prod.stockStatus = computeStockStatus(qty, th);

          DB.products[existingIdx] = prod;
          saveDB(DB);
          return {
            success: true,
            mutated: true,
            data: { message: `Product "${prod.title}" updated.`, product: prod },
          };
        }

        if (!args.title) {
          return {
            success: false,
            mutated: false,
            error: 'Could not find matching product to update, and no title provided to create a new one.',
          };
        }

        const totalQty = parsedVariants
          ? Object.values(parsedVariants).reduce((a, b) => a + b, 0)
          : Math.max(0, Math.floor(Number(args.stockQuantity ?? 20)));
        const th = Math.max(1, Math.floor(Number(args.lowStockThreshold ?? 3)));
        const newProduct = {
          id: 'prod-' + Date.now(),
          title: String(args.title).trim(),
          price: Number(args.price) || 790,
          originalPrice: args.originalPrice ? Number(args.originalPrice) : undefined,
          category: String(args.category || 'Accessories'),
          description: String(args.description || ''),
          stockQuantity: totalQty,
          lowStockThreshold: th,
          stockStatus: computeStockStatus(totalQty, th),
          colorVariants: parsedVariants,
          imageUrl: String(args.imageUrl || ''),
          url: String(args.url || ''),
        };

        DB.products.unshift(newProduct);
        saveDB(DB);
        return {
          success: true,
          mutated: true,
          data: { message: `New product "${newProduct.title}" created.`, product: newProduct },
        };
      }

      case 'delete_product': {
        const idOrTitle = String(args.identifier || '').trim().toLowerCase();
        const before = (DB.products || []).length;
        DB.products = (DB.products || []).filter(
          (p: any) =>
            String(p.id || '').toLowerCase() !== idOrTitle &&
            String(p.title || '').toLowerCase() !== idOrTitle
        );
        if (DB.products.length === before) {
          return { success: false, mutated: false, error: `Product "${args.identifier}" not found.` };
        }
        saveDB(DB);
        return { success: true, mutated: true, data: { message: `Product "${args.identifier}" deleted.` } };
      }

      case 'list_or_search_chats': {
        const sessionsMap = DB.sessions || {};
        if (args.sessionId && sessionsMap[args.sessionId]) {
          const s = sessionsMap[args.sessionId];
          return {
            success: true,
            mutated: false,
            data: {
              id: s.id,
              customerName: s.customerName,
              customerPhone: s.customerPhone,
              source: s.source,
              mode: s.mode,
              status: s.status,
              requestedHuman: s.requestedHuman,
              lastActivity: s.lastActivity,
              messages: (s.messages || []).slice(-30),
            },
          };
        }

        let list = Object.values(sessionsMap) as any[];
        const source = String(args.source || 'all').toLowerCase();
        const mode = String(args.mode || 'all').toLowerCase();
        const query = String(args.query || '').trim().toLowerCase();
        const limit = Math.min(Math.max(Number(args.limit) || 15, 1), 40);

        if (source !== 'all') {
          list = list.filter((s) =>
            source === 'facebook'
              ? s.source === 'facebook' || String(s.id || '').startsWith('fb')
              : s.source !== 'facebook' && !String(s.id || '').startsWith('fb')
          );
        }
        if (mode !== 'all') {
          list = list.filter((s) => String(s.mode || 'ai') === mode);
        }
        if (query) {
          list = list.filter(
            (s) =>
              [s.id, s.customerName, s.customerPhone, s.customerAddress]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(query)) ||
              (s.messages || []).some((m: any) => String(m.text || '').toLowerCase().includes(query))
          );
        }

        list.sort(
          (a, b) => new Date(b.lastActivity || 0).getTime() - new Date(a.lastActivity || 0).getTime()
        );

        return {
          success: true,
          mutated: false,
          data: {
            totalMatched: list.length,
            sessions: list.slice(0, limit).map((s) => {
              const lastMsg = (s.messages || [])[s.messages?.length - 1];
              return {
                id: s.id,
                customerName: s.customerName || 'Guest',
                customerPhone: s.customerPhone,
                source: s.source || 'web',
                mode: s.mode,
                status: s.status,
                unreadCount: s.unreadCount || 0,
                requestedHuman: !!s.requestedHuman,
                lastActivity: s.lastActivity,
                lastMessagePreview: lastMsg ? `${lastMsg.sender}: ${String(lastMsg.text || '').slice(0, 120)}` : '',
              };
            }),
          },
        };
      }

      case 'manage_chat_session': {
        const session = (DB.sessions || {})[args.sessionId];
        if (!session) {
          return { success: false, mutated: false, error: `Chat session "${args.sessionId}" not found.` };
        }

        const nowIso = new Date().toISOString();
        const isFacebook =
          session.source === 'facebook' ||
          String(session.id).startsWith('fb_') ||
          Boolean(session.platformSenderId);
        const psid = session.platformSenderId || String(session.id).replace(/^fb_/, '');
        const fbToken = ctx.getEffectiveFacebookAccessToken(DB);

        if (args.action === 'send_reply') {
          const text = String(args.replyText || '').trim();
          if (!text) return { success: false, mutated: false, error: 'replyText is required.' };

          if (isFacebook) {
            return {
              success: false,
              mutated: false,
              error: 'Facebook Messenger integration has been disconnected. Replies are not dispatched to Messenger.',
            };
          }

          const newMsg = {
            id: 'admin-agent-' + Date.now(),
            sessionId: session.id,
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
          session.unreadCount = 0;
          session.needsAttention = false;
          session.requestedHuman = false;
          session.lastActivity = nowIso;
          saveDB(DB);
          ctx.syncSession(session);
          return { success: true, mutated: true, data: { message: 'Reply sent to customer.', sentMessage: newMsg } };
        }

        if (args.action === 'set_mode_ai') {
          session.mode = 'ai';
          session.aiHandoverApproved = true;
          session.takeoverSource = undefined;
          session.requestedHuman = false;
          session.adminConnected = false;
          session.needsAttention = false;
          if (isFacebook && fbToken && psid) {
            ctx.takeThreadControlForBot(psid, fbToken).catch(() => {});
          }
        } else if (args.action === 'set_mode_human') {
          session.mode = 'admin_takeover';
          session.aiHandoverApproved = false;
          session.takeoverSource = 'admin_panel';
          session.adminConnected = true;
          if (isFacebook && fbToken && psid) {
            ctx.passThreadControlToMetaInbox(psid, fbToken).catch(() => {});
          }
        } else if (args.action === 'resolve') {
          session.status = 'resolved';
          session.unreadCount = 0;
        } else if (args.action === 'reopen') {
          session.status = 'active';
        }

        saveDB(DB);
        ctx.syncSession(session);
        return {
          success: true,
          mutated: true,
          data: { message: `Session ${session.id} updated (${args.action}).`, mode: session.mode, status: session.status },
        };
      }

      case 'manage_faqs': {
        if (!Array.isArray(DB.faqs)) DB.faqs = [];
        const action = String(args.action || 'list');
        if (action === 'list') {
          return { success: true, mutated: false, data: { faqs: DB.faqs } };
        }
        if (action === 'create' || action === 'update') {
          if (!args.question || !args.answer) {
            return { success: false, mutated: false, error: 'question and answer are required.' };
          }
          if (args.faqId) {
            const idx = DB.faqs.findIndex((f: any) => f.id === args.faqId);
            if (idx !== -1) {
              DB.faqs[idx] = {
                ...DB.faqs[idx],
                question: String(args.question),
                answer: String(args.answer),
                category: String(args.category || DB.faqs[idx].category || 'general'),
                updatedAt: new Date().toISOString(),
              };
              saveDB(DB);
              return { success: true, mutated: true, data: { message: 'FAQ updated.', faq: DB.faqs[idx] } };
            }
          }
          const newFaq = {
            id: 'faq-' + Date.now(),
            question: String(args.question),
            answer: String(args.answer),
            category: String(args.category || 'general'),
            updatedAt: new Date().toISOString(),
          };
          DB.faqs.unshift(newFaq);
          saveDB(DB);
          return { success: true, mutated: true, data: { message: 'FAQ created.', faq: newFaq } };
        }
        if (action === 'delete') {
          const before = DB.faqs.length;
          DB.faqs = DB.faqs.filter((f: any) => f.id !== args.faqId);
          if (DB.faqs.length === before) {
            return { success: false, mutated: false, error: `FAQ "${args.faqId}" not found.` };
          }
          saveDB(DB);
          return { success: true, mutated: true, data: { message: `FAQ "${args.faqId}" deleted.` } };
        }
        return { success: false, mutated: false, error: `Unknown FAQ action: ${action}` };
      }

      case 'get_or_update_settings': {
        if (args.action === 'get') {
          return {
            success: true,
            mutated: false,
            data: {
              deliveryPolicy: DB.deliveryPolicy,
              branding: DB.branding,
              botInstructions: DB.botInstructions || DB.adminSettings?.botToneInstruction || '',
              replyWordLimitPreset: DB.adminSettings?.replyWordLimitPreset || 'short',
            },
          };
        }

        if (args.insideDhakaCost !== undefined) DB.deliveryPolicy.insideDhakaCost = Number(args.insideDhakaCost);
        if (args.outsideDhakaCost !== undefined) DB.deliveryPolicy.outsideDhakaCost = Number(args.outsideDhakaCost);
        if (args.deliveryTimeDhaka !== undefined) DB.deliveryPolicy.deliveryTimeDhaka = String(args.deliveryTimeDhaka);
        if (args.deliveryTimeOutside !== undefined) DB.deliveryPolicy.deliveryTimeOutside = String(args.deliveryTimeOutside);
        if (args.returnPolicyText !== undefined) DB.deliveryPolicy.returnPolicyText = String(args.returnPolicyText);
        if (args.specialNotice !== undefined) DB.deliveryPolicy.specialNotice = String(args.specialNotice);

        if (args.botInstructions !== undefined) {
          DB.botInstructions = String(args.botInstructions).trim();
          if (!DB.adminSettings) DB.adminSettings = {};
          DB.adminSettings.botToneInstruction = DB.botInstructions;
        }

        if (args.storeName !== undefined) DB.branding.storeName = String(args.storeName);
        if (args.widgetTitle !== undefined) DB.branding.widgetTitle = String(args.widgetTitle);
        if (args.welcomeMessage !== undefined) DB.branding.welcomeMessage = String(args.welcomeMessage);
        if (args.primaryColor !== undefined) DB.branding.primaryColor = String(args.primaryColor);

        saveDB(DB);
        await ctx.saveSettingsToFirestore({
          botInstructions: DB.botInstructions,
          deliveryPolicy: DB.deliveryPolicy,
          branding: DB.branding,
          adminSettings: DB.adminSettings,
        }).catch(() => {});

        return {
          success: true,
          mutated: true,
          data: {
            message: 'Settings updated and synced.',
            deliveryPolicy: DB.deliveryPolicy,
            branding: DB.branding,
            botInstructions: DB.botInstructions || DB.adminSettings?.botToneInstruction || '',
          },
        };
      }

      case 'get_analytics_and_system_health': {
        const scope = String(args.scope || 'all').toLowerCase();
        const result: Record<string, any> = {};
        const timeoutCap = (ms: number) => new Promise<null>((r) => setTimeout(() => r(null), ms));

        if (scope === 'all' || scope === 'analytics') {
          result.googleAnalytics = await Promise.race([ctx.fetchAnalyticsData(), timeoutCap(4500)]) || 'Analytics timeout';
        }
        if (scope === 'all' || scope === 'search_console') {
          result.googleSearchConsole = await Promise.race([ctx.fetchSearchConsoleData(), timeoutCap(4500)]) || 'Search Console timeout';
        }
        if (scope === 'all' || scope === 'facebook') {
          result.facebookInsights =
            (await Promise.race([
              ctx.fetchFacebookInsights({
                ...DB.adminSettings,
                facebookAccessToken: ctx.getEffectiveFacebookAccessToken(DB),
              }),
              timeoutCap(4500),
            ])) || 'Facebook insights timeout';
        }
        if (scope === 'all' || scope === 'api_health') {
          result.geminiApiHealth = ctx.buildGeminiHealthPayload();
        }
        if (scope === 'all' || scope === 'steadfast_balance') {
          const creds = ctx.getSteadfastCredentials(DB.adminSettings);
          result.steadfastBalance = creds
            ? await Promise.race([ctx.getSteadfastBalance(creds), timeoutCap(4000)])
            : { error: 'Steadfast credentials not configured' };
        }
        if (scope === 'all' || scope === 'login_logs') {
          result.recentLoginLogs = await Promise.race([ctx.getLoginLogs(15), timeoutCap(3000)]) || [];
        }
        if (scope === 'all' || scope === 'knowledge_sources') {
          result.crawledPages = (DB.crawledPages || []).map((p: any) => ({
            title: p.title,
            url: p.url,
            status: p.status,
            itemsFound: p.itemsFound,
          }));
          result.uploadedFiles = DB.uploadedFiles || [];
        }

        return { success: true, mutated: false, data: result };
      }

      case 'steadfast_courier_action': {
        const action = String(args.action || 'track_order').trim();
        const creds = ctx.getSteadfastCredentials(DB.adminSettings);

        if (action === 'sync_all') {
          if (!creds) return { success: false, mutated: false, error: 'Steadfast credentials not configured.' };
          const syncRes = await ctx.syncAllBookedOrdersWithSteadfast(DB.orders || {}, creds, (order: any) => {
            DB.orders[order.id] = order;
            saveDB(DB);
            ctx.saveOrderToFirestore(order).catch(() => {});
          });
          return { success: true, mutated: true, data: syncRes };
        }

        const rawIdent = normalizeAdminSearchText(
          String(args.orderIdentifier || args.consignmentId || args.trackingCode || args.invoice || '')
        );

        // Track recent booked Steadfast parcels when requested OR when track_order has no specific identifier
        if (action === 'track_recent_parcels' || (action === 'track_order' && !rawIdent)) {
          if (!creds) return { success: false, mutated: false, error: 'Steadfast API credentials are not configured.' };
          const maxCount = Math.min(Math.max(Number(args.limit) || 8, 1), 15);
          const allOrders = Object.values(DB.orders || {}) as any[];
          const bookedOrders = allOrders
            .filter(
              (o) =>
                o &&
                (o.status === 'steadfast_booked' || o.steadfastConsignmentId || o.steadfastTrackingCode) &&
                o.status !== 'cancelled'
            )
            .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime())
            .slice(0, maxCount);

          if (bookedOrders.length === 0) {
            return {
              success: true,
              mutated: false,
              data: {
                totalBookedParcels: 0,
                parcels: [],
                message: 'এখনো কোনো অর্ডার Steadfast কুরিয়ারে বুক করা হয়নি।',
              },
            };
          }

          let anyUpdated = false;
          const parcels: any[] = [];
          for (let i = 0; i < bookedOrders.length; i += 4) {
            const batch = bookedOrders.slice(i, i + 4);
            const batchRes = await Promise.all(
              batch.map(async (ord) => {
                const tr = await ctx.querySteadfastTracking(
                  {
                    consignmentId: ord.steadfastConsignmentId,
                    trackingCode: ord.steadfastTrackingCode,
                    invoice: ord.orderNumber,
                  },
                  creds
                );
                if (tr.success && tr.deliveryStatus) {
                  const st = tr.deliveryStatus.toLowerCase();
                  if (ord.steadfastDeliveryStatus !== st) {
                    ord.steadfastDeliveryStatus = st;
                    anyUpdated = true;
                  }
                  ord.steadfastLastCheckedAt = new Date().toISOString();
                  if ((st === 'delivered' || st === 'partial_delivered') && ord.status !== 'delivered') {
                    ord.status = 'delivered';
                    ord.updatedAt = new Date().toISOString();
                    anyUpdated = true;
                  } else if (st === 'cancelled' && ord.status !== 'cancelled') {
                    ord.status = 'cancelled';
                    ord.updatedAt = new Date().toISOString();
                    anyUpdated = true;
                  }
                  if (anyUpdated) {
                    ctx.saveOrderToFirestore(ord).catch(() => {});
                  }
                }
                return {
                  orderNumber: ord.orderNumber,
                  customerName: ord.customerName,
                  customerPhone: ord.customerPhone,
                  productName: ord.productName,
                  totalAmountBdt: ord.totalAmount || ord.codAmount,
                  localOrderStatus: ord.status,
                  consignmentId: ord.steadfastConsignmentId || tr.consignmentId || null,
                  trackingCode: ord.steadfastTrackingCode || tr.trackingCode || null,
                  liveSteadfastStatus: tr.success ? tr.deliveryStatus : ord.steadfastDeliveryStatus || 'unknown',
                  statusBangla: tr.statusTextBangla,
                  statusEnglish: tr.statusTextEnglish,
                  trackingUrl: tr.trackingUrl || null,
                };
              })
            );
            parcels.push(...batchRes);
          }

          if (anyUpdated) saveDB(DB);
          return {
            success: true,
            mutated: anyUpdated,
            data: {
              totalMatched: bookedOrders.length,
              parcels,
            },
          };
        }

        const order =
          findOrderByIdentifier(DB.orders || {}, rawIdent) ||
          (args.consignmentId ? findOrderByIdentifier(DB.orders || {}, String(args.consignmentId)) : null) ||
          (args.trackingCode ? findOrderByIdentifier(DB.orders || {}, String(args.trackingCode)) : null) ||
          (args.invoice ? findOrderByIdentifier(DB.orders || {}, String(args.invoice)) : null);

        if (action === 'track_order') {
          if (!creds) return { success: false, mutated: false, error: 'Steadfast credentials not configured.' };

          if (order) {
            let tracking = await ctx.querySteadfastTracking(
              {
                consignmentId: order.steadfastConsignmentId || (args.consignmentId ? String(args.consignmentId) : undefined),
                trackingCode: order.steadfastTrackingCode || (args.trackingCode ? String(args.trackingCode) : undefined),
                invoice: order.orderNumber || (args.invoice ? String(args.invoice) : undefined),
              },
              creds
            );

            if (!tracking.success && rawIdent && rawIdent !== order.orderNumber) {
              const directRetry = await lookupSteadfastParcelDirect(rawIdent, creds);
              if (directRetry.success) tracking = directRetry;
            }

            let mutatedOrder = false;
            if (tracking.success && tracking.deliveryStatus) {
              const rawStatus = tracking.deliveryStatus.toLowerCase();
              order.steadfastDeliveryStatus = rawStatus;
              order.steadfastLastCheckedAt = new Date().toISOString();
              if (!order.steadfastConsignmentId && tracking.consignmentId) {
                order.steadfastConsignmentId = tracking.consignmentId;
              }
              if (!order.steadfastTrackingCode && tracking.trackingCode) {
                order.steadfastTrackingCode = tracking.trackingCode;
              }
              if ((rawStatus === 'delivered' || rawStatus === 'partial_delivered') && order.status !== 'delivered') {
                order.status = 'delivered';
                order.updatedAt = new Date().toISOString();
              } else if (rawStatus === 'cancelled' && order.status !== 'cancelled') {
                order.status = 'cancelled';
                order.updatedAt = new Date().toISOString();
              }
              mutatedOrder = true;
              DB.orders[order.id] = order;
              saveDB(DB);
              ctx.saveOrderToFirestore(order).catch(() => {});
            }

            const hasSteadfastBooking = Boolean(
              order.steadfastConsignmentId || order.steadfastTrackingCode || order.status === 'steadfast_booked' || tracking.success
            );

            return {
              success: true,
              mutated: mutatedOrder,
              data: {
                foundInLocalDb: true,
                bookedInSteadfast: hasSteadfastBooking,
                orderNumber: order.orderNumber,
                customerName: order.customerName,
                customerPhone: order.customerPhone,
                customerAddress: order.customerAddress,
                productName: order.productName,
                quantity: order.quantity,
                totalAmountBdt: order.totalAmount || order.codAmount,
                localOrderStatus: order.status,
                consignmentId: order.steadfastConsignmentId || tracking.consignmentId || null,
                trackingCode: order.steadfastTrackingCode || tracking.trackingCode || null,
                tracking,
                note: !hasSteadfastBooking
                  ? `অর্ডার #${order.orderNumber} এখনো Steadfast কুরিয়ারে বুক করা হয়নি (বর্তমান লোকাল স্ট্যাটাস: ${order.status})।`
                  : undefined,
              },
            };
          }

          // Not in DB.orders -> Query Steadfast Courier API directly (supports parcels booked outside or via Steadfast portal!)
          const directTracking =
            args.consignmentId || args.trackingCode || args.invoice
              ? await ctx.querySteadfastTracking(
                  {
                    consignmentId: args.consignmentId ? String(args.consignmentId) : undefined,
                    trackingCode: args.trackingCode ? String(args.trackingCode) : undefined,
                    invoice: args.invoice ? String(args.invoice) : undefined,
                  },
                  creds
                )
              : await lookupSteadfastParcelDirect(rawIdent, creds);

          if (!directTracking.success) {
            return {
              success: false,
              mutated: false,
              error: `Steadfast বা অর্ডার লিস্টে "${rawIdent}" এর কোনো পার্সেল খুঁজে পাওয়া যায়নি (${directTracking.error || 'Not found'})।`,
            };
          }

          return {
            success: true,
            mutated: false,
            data: {
              foundInLocalDb: false,
              bookedInSteadfast: true,
              searchedIdentifier: rawIdent,
              consignmentId: directTracking.consignmentId || null,
              trackingCode: directTracking.trackingCode || null,
              invoice: directTracking.invoice || null,
              tracking: directTracking,
            },
          };
        }

        if (!order) {
          return { success: false, mutated: false, error: `Order "${args.orderIdentifier}" not found.` };
        }

        if (action === 'book_order') {
          if (order.status === 'steadfast_booked' && order.steadfastConsignmentId) {
            return {
              success: true,
              mutated: false,
              data: {
                alreadyBooked: true,
                message: `Order ${order.orderNumber} is already booked in Steadfast (CN ID: ${order.steadfastConsignmentId}).`,
                consignmentId: order.steadfastConsignmentId,
                trackingCode: order.steadfastTrackingCode,
              },
            };
          }
          if (!creds) {
            return { success: false, mutated: false, error: 'Steadfast API credentials are not configured.' };
          }
          const payload = {
            invoice: order.orderNumber,
            recipient_name: order.customerName || 'Customer',
            recipient_phone: order.customerPhone,
            recipient_address: order.customerAddress || 'Address not specified',
            cod_amount: order.totalAmount || order.codAmount || 0,
            note: `${order.productName} (Qty: ${order.quantity}) - ${order.notes || ''}`,
          };
          const sfRes = await axios.post('https://portal.packzy.com/api/v1/create_order', payload, {
            headers: {
              'Api-Key': creds.apiKey,
              'Secret-Key': creds.secretKey,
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
            DB.orders[order.id] = order;
            saveDB(DB);
            await ctx.saveOrderToFirestore(order).catch(() => {});

            // Push Digital Receipt PNG + CN ID to Telegram immediately after Steadfast booking
            let telegramPushResult: any = null;
            if (ctx.sendTelegramSteadfastReceipt) {
              telegramPushResult = await ctx
                .sendTelegramSteadfastReceipt(order, DB.adminSettings)
                .catch((e) => ({ success: false, error: e?.message || 'Telegram push failed' }));
            }

            return {
              success: true,
              mutated: true,
              data: {
                message: `Order ${order.orderNumber} booked in Steadfast and Digital Receipt (CN ID: ${order.steadfastConsignmentId}) pushed to Telegram!`,
                consignmentId: order.steadfastConsignmentId,
                trackingCode: order.steadfastTrackingCode,
                telegramSlipPushed: Boolean(telegramPushResult?.success),
                telegramMethod: telegramPushResult?.method || null,
              },
            };
          }
          return {
            success: false,
            mutated: false,
            error: sfRes.data?.errors ? JSON.stringify(sfRes.data.errors) : sfRes.data?.message || 'Steadfast booking failed',
          };
        }

        return { success: false, mutated: false, error: `Unknown Steadfast action: ${action}` };
      }

      case 'send_email_or_receipt': {
        const rawTo = String(args.to || '').trim();
        const fallbackEmail = ctx.adminUser?.email || 'jahidulislamyahoo01@gmail.com';
        const recipients = (rawTo || fallbackEmail)
          .split(/[,;]+/)
          .map((e) => e.trim())
          .filter(Boolean);
        if (recipients.length === 0 || recipients.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) {
          return { success: false, mutated: false, error: 'একটি বৈধ ইমেইল ঠিকানা প্রদান করুন।' };
        }

        const identifier = args.orderIdentifier ? String(args.orderIdentifier).trim() : '';
        let order: any = null;
        if (identifier) {
          order = findOrderByIdentifier(DB.orders || {}, identifier);
          if (!order) {
            return {
              success: false,
              mutated: false,
              error: `Order '${identifier}' খুঁজে পাওয়া যায়নি। সঠিক অর্ডার নম্বর দিন।`,
            };
          }
        } else if (args.attachReceipt === true) {
          // Only pick the most recent order if caller explicitly requested a receipt without an identifier
          const ordersList = Object.values(DB.orders || {}) as any[];
          if (ordersList.length > 0) {
            ordersList.sort(
              (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
            );
            order = ordersList[0];
          }
        }

        const attachReceipt = args.attachReceipt !== false && !!order;
        const subject = args.subject ? String(args.subject).trim() : (
          attachReceipt && order
            ? `🧾 Gift Ghor Digital Receipt - Order #${order.orderNumber}`
            : 'Official Communication from Gift Ghor'
        );
        const customMessage = args.message ? String(args.message).trim() : '';

        const escapeHtml = (str: string) =>
          str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');

        let result: { success: boolean; method: string; error?: string };

        if (attachReceipt && order && ctx.sendOrderReceiptEmail) {
          result = await ctx.sendOrderReceiptEmail(
            order,
            recipients[0],
            {
              customSubject: subject,
              customNote: customMessage || undefined,
              senderName: ctx.adminUser?.name || 'Gift Ghor Admin',
            },
            DB.adminSettings
          );
        } else if (ctx.sendSystemEmail) {
          const safeBodyHtml = customMessage
            ? escapeHtml(customMessage).replace(/\r?\n/g, '<br/>')
            : 'Hello from Gift Ghor Team!';
          const formattedHtml = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px 20px; background-color: #000000; border: 1px solid rgba(236, 165, 72, 0.35); border-radius: 14px; color: #FFFFFF;">
              <!-- Header with official store logo in corner -->
              <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; border-bottom: 1px solid rgba(236, 165, 72, 0.35); padding-bottom: 14px;">
                <tr>
                  <td style="vertical-align: middle; width: 56px;">
                    <img src="https://assets.zatiqeasy.com/easy/uploads/166014/shops/17/1d/image-picker-ed22f09b-1f63-434f-a7be-20b2a18f6ae5-2923-0000007d81815f81-6520398227541206/original.png" alt="Gift Ghor Logo" style="width: 48px; height: 48px; border-radius: 8px; object-fit: contain; display: block;" />
                  </td>
                  <td style="vertical-align: middle; padding-left: 12px;">
                    <div style="color: #FFFFFF; font-size: 20px; font-weight: 800; letter-spacing: 0.5px; line-height: 1.2;">GIFT GHOR</div>
                    <div style="color: #ECA548; font-size: 11px; font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; margin-top: 2px;">Official Store Communication</div>
                  </td>
                </tr>
              </table>
              <div style="padding: 10px 0 24px 0; color: #FFFFFF; font-size: 14px; line-height: 1.7;">
                <p style="margin: 0; color: #FFFFFF;">${safeBodyHtml}</p>
              </div>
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
          result = await ctx.sendSystemEmail(
            {
              to: recipients.length === 1 ? recipients[0] : recipients,
              subject,
              html: formattedHtml,
              from: 'Gift Ghor <support@giftghorbd.com>',
            },
            DB.adminSettings
          );
        } else {
          return { success: false, mutated: false, error: 'Email service is not attached to agent context.' };
        }

        if (result.success) {
          return {
            success: true,
            mutated: true,
            data: {
              message: `ইমেইল সফলভাবে পাঠানো হয়েছে!`,
              recipient: recipients.join(', '),
              method: result.method,
              orderNumber: attachReceipt && order ? order.orderNumber : null,
              receiptAttached: attachReceipt,
            },
          };
        } else {
          return {
            success: false,
            mutated: false,
            error: result.error || 'ইমেইল পাঠানো সম্ভব হয়নি। দয়া করে Admin Settings -> Integrations-এ Resend API Key যুক্ত করুন।',
          };
        }
      }

      default:
        return { success: false, mutated: false, error: `Unknown tool: ${toolName}` };
    }
  } catch (err: any) {
    console.error(`[Admin Agent Tool Error] ${toolName}:`, err);
    return { success: false, mutated: false, error: err?.message || 'Tool execution error' };
  }
}

export async function callAdminAgentGeminiAI(
  initialHistory: any[],
  systemInstruction: string,
  maxTokens: number,
  temperature: number,
  ctx: AdminAgentContext
): Promise<{
  reply: string | null;
  actions: Array<{ tool: string; mutated: boolean; ok: boolean }>;
  mutatedAny: boolean;
}> {
  const keysMeta = ctx.getAllGeminiApiKeysWithMeta();
  if (keysMeta.length === 0) {
    return { reply: null, actions: [], mutatedAny: false };
  }

  // Discover exact supported models per key in parallel (30m cached; prevents 404 storms)
  await warmUpGeminiModelDiscovery(keysMeta).catch(() => {});

  const estimatedTokens = estimateRequestTokens([], systemInstruction) + 1200;
  // Warm initial pool score for step 0
  getPrioritizedCandidateModels(keysMeta, ADMIN_AGENT_CANDIDATE_MODELS, 'agent', estimatedTokens);
  const safeMaxOutputTokens = Math.max(maxTokens, 2048);
  const keyCount = keysMeta.length;
  const totalAgentDeadline = Date.now() + 55_000;

  const invokeOnce = async (contents: any[]): Promise<any | null> => {
    const stepDeadline = Math.min(totalAgentDeadline, Date.now() + 24_000);
    const reqEstTokens = estimateRequestTokens(contents, systemInstruction);

    const attemptAgentCall = async (
      modelName: string,
      timeoutMs: number,
      keyMeta: any,
      originalIndex: number,
      externalCtrl?: AbortController,
      waveState?: { won: boolean }
    ): Promise<any | null> => {
      if (waveState?.won) return null;
      const remainingBudget = stepDeadline - Date.now();
      if (remainingBudget < 1500) return null;
      const effectiveTimeout = Math.min(timeoutMs, remainingBudget);
      const startMs = Date.now();
      const controller = externalCtrl || new AbortController();
      let timer: ReturnType<typeof setTimeout> | null = null;
      try {
        recordKeyModelUsage(keyMeta.maskedKey, modelName, reqEstTokens);
        const ai = new GoogleGenAI({
          apiKey: keyMeta.rawKey,
          httpOptions: { apiVersion: 'v1beta', headers: { 'User-Agent': 'aistudio-build' } },
        });
        const reqConfig = buildFastModelRequestConfig(
          modelName,
          {
            systemInstruction,
            maxOutputTokens: safeMaxOutputTokens,
            temperature,
            tools: [{ functionDeclarations: getToolsForAdminUser(ctx.adminUser) }],
          },
          'agent',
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
        if (waveState?.won) return null;

        if (response && (response.text || (response.functionCalls && response.functionCalls.length > 0))) {
          clearGeminiSuccessCooldown(keyMeta.maskedKey, modelName, latencyMs);
          ctx.recordGeminiCallTelemetry({
            task: 'admin_agent',
            keyMeta,
            model: modelName,
            ok: true,
            latencyMs,
            usageMetadata: response?.usageMetadata,
          });
          ctx.setActiveKeyIndex((originalIndex + 1) % keyCount);
          return response;
        }
        markGeminiFailureCooldown(keyMeta.maskedKey, modelName, 'Empty response', latencyMs);
        ctx.setActiveKeyIndex((originalIndex + 1) % keyCount);
        return null;
      } catch (err: any) {
        if (timer) clearTimeout(timer);
        if (waveState?.won) return null;
        const errMsg = String(err?.message || err);
        const latencyMs = Date.now() - startMs;
        markGeminiFailureCooldown(keyMeta.maskedKey, modelName, errMsg, latencyMs);
        ctx.setActiveKeyIndex((originalIndex + 1) % keyCount);
        ctx.recordGeminiCallTelemetry({
          task: 'admin_agent',
          keyMeta,
          model: modelName,
          ok: false,
          latencyMs,
          error: errMsg,
        });
        return null;
      }
    };

    const triedModels = new Set<string>();
    const triedPairs = new Set<string>();

    // Phase 1: single primary fast model (with 2.2s hedge if slow)
    const initialModels = getPrioritizedCandidateModels(keysMeta, ADMIN_AGENT_CANDIDATE_MODELS, 'agent', reqEstTokens);
    if (initialModels.length > 0) {
      const m0 = initialModels[0];
      const k0List = selectKeysForModel(keysMeta, m0.name, ctx.getActiveKeyIndex(), keyCount, reqEstTokens);
      if (k0List.length > 0) {
        const k0 = k0List[0];
        triedModels.add(m0.name);
        triedPairs.add(`${m0.name}::${k0.keyMeta.maskedKey}`);
        const waveState = { won: false };
        const pCtrl = new AbortController();
        const pCall = attemptAgentCall(m0.name, m0.timeoutMs, k0.keyMeta, k0.originalIndex, pCtrl, waveState);

        let hTimer: ReturnType<typeof setTimeout> | null = null;
        const hOutcome = await new Promise<'HEDGE' | { done: true; resp: any }>((resolve) => {
          hTimer = setTimeout(() => resolve('HEDGE'), 2200);
          pCall.then((resp) => {
            if (hTimer) clearTimeout(hTimer);
            resolve({ done: true, resp });
          });
        });

        if (hOutcome !== 'HEDGE') {
          if (hOutcome.resp) return hOutcome.resp;
        } else {
          // Primary slow (>2.2s): race #2 distinct model+key alongside it
          let hPick: { modelName: string; timeoutMs: number; keyMeta: any; originalIndex: number } | null = null;
          for (let mi = 1; mi < initialModels.length; mi++) {
            const hm = initialModels[mi];
            const hkList = selectKeysForModel(keysMeta, hm.name, (k0.originalIndex + 1) % keyCount, keyCount, reqEstTokens);
            const chosen = hkList.find((c) => !c.inCooldown && (keyCount === 1 || c.keyMeta.maskedKey !== k0.keyMeta.maskedKey)) || hkList[0];
            if (chosen) {
              hPick = { modelName: hm.name, timeoutMs: hm.timeoutMs, keyMeta: chosen.keyMeta, originalIndex: chosen.originalIndex };
              break;
            }
          }
          if (hPick) {
            triedModels.add(hPick.modelName);
            triedPairs.add(`${hPick.modelName}::${hPick.keyMeta.maskedKey}`);
            const hCtrl = new AbortController();
            const hCall = attemptAgentCall(hPick.modelName, hPick.timeoutMs, hPick.keyMeta, hPick.originalIndex, hCtrl, waveState);
            const winner = await Promise.race([
              pCall.then((resp) => ({ leg: 'p' as const, resp })),
              hCall.then((resp) => ({ leg: 'h' as const, resp })),
            ]);
            if (winner.resp) {
              waveState.won = true;
              try {
                if (winner.leg === 'p') hCtrl.abort();
                else pCtrl.abort();
              } catch {}
              return winner.resp;
            }
            const otherResp = winner.leg === 'p' ? await hCall : await pCall;
            if (otherResp) {
              waveState.won = true;
              return otherResp;
            }
          } else {
            const waited = await pCall;
            if (waited) return waited;
          }
        }
      }
    }

    // Phase 2: 2-way parallel waves across remaining distinct models & keys
    while (Date.now() < stepDeadline - 1800) {
      const rankedModels = getPrioritizedCandidateModels(keysMeta, ADMIN_AGENT_CANDIDATE_MODELS, 'agent', reqEstTokens);
      const waveItems: Array<{ modelName: string; timeoutMs: number; keyMeta: any; originalIndex: number }> = [];
      const usedKeys = new Set<string>();

      for (const { name: modelName, timeoutMs } of rankedModels) {
        if (waveItems.length >= 2) break;
        if (triedModels.has(modelName)) continue;
        const candidates = selectKeysForModel(
          keysMeta,
          modelName,
          ctx.getActiveKeyIndex() + waveItems.length,
          keyCount,
          reqEstTokens
        );
        if (candidates.length === 0) continue;
        const pick =
          candidates.find((c) => !triedPairs.has(`${modelName}::${c.keyMeta.maskedKey}`) && !usedKeys.has(c.keyMeta.maskedKey)) ||
          candidates.find((c) => !triedPairs.has(`${modelName}::${c.keyMeta.maskedKey}`));
        if (!pick) continue;
        triedModels.add(modelName);
        triedPairs.add(`${modelName}::${pick.keyMeta.maskedKey}`);
        usedKeys.add(pick.keyMeta.maskedKey);
        waveItems.push({ modelName, timeoutMs, keyMeta: pick.keyMeta, originalIndex: pick.originalIndex });
      }

      if (waveItems.length === 0) break;

      const waveState = { won: false };
      const ctrls = waveItems.map(() => new AbortController());
      const winnerResp = await new Promise<any | null>((resolve) => {
        let pending = waveItems.length;
        let settled = false;
        waveItems.forEach((item, idx) => {
          attemptAgentCall(item.modelName, item.timeoutMs, item.keyMeta, item.originalIndex, ctrls[idx], waveState)
            .then((resp) => {
              if (settled) return;
              if (resp) {
                settled = true;
                waveState.won = true;
                ctrls.forEach((c, cIdx) => {
                  if (cIdx !== idx) {
                    try { c.abort(); } catch {}
                  }
                });
                resolve(resp);
                return;
              }
              pending -= 1;
              if (pending <= 0) {
                settled = true;
                resolve(null);
              }
            })
            .catch(() => {
              if (settled) return;
              pending -= 1;
              if (pending <= 0) {
                settled = true;
                resolve(null);
              }
            });
        });
      });

      if (winnerResp) return winnerResp;
    }

    return null;
  };

  const workingContents: any[] = [...initialHistory];
  const actions: Array<{ tool: string; mutated: boolean; ok: boolean }> = [];
  let mutatedAny = false;

  for (let step = 0; step < 6; step++) {
    if (Date.now() >= totalAgentDeadline - 1500) break;
    const response = await invokeOnce(workingContents);
    if (!response) break;

    const functionCalls = response.functionCalls;
    if (functionCalls && functionCalls.length > 0) {
      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) {
        workingContents.push(modelContent);
      }

      const functionResponseParts: any[] = [];
      for (const call of functionCalls) {
        const res = await executeAdminAgentTool(call.name, call.args || {}, ctx);
        actions.push({ tool: call.name, mutated: res.mutated, ok: res.success });
        if (res.mutated && res.success) mutatedAny = true;
        functionResponseParts.push({
          functionResponse: {
            id: call.id,
            name: call.name,
            response: res.success ? { result: res.data } : { error: res.error },
          },
        });
      }

      workingContents.push({
        role: 'user',
        parts: functionResponseParts,
      });
      continue;
    }

    const cleanedText = String(response.text || '')
      .replace(/^(?:developer|model|assistant|system)\s*[:\n]+\s*/i, '')
      .trim();
    if (cleanedText) {
      return { reply: cleanedText, actions, mutatedAny };
    }
  }

  // Fallback synthesis if Gemini tool-calling models are experiencing a 503/timeout outage:
  // Convert any tool results gathered so far into plain text turns and try OpenRouter (and Gemma 4 if compact).
  const plainContents: any[] = [];
  for (const item of workingContents) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'model' ? 'model' : 'user';
    const parts = Array.isArray(item.parts) ? item.parts : [];
    const textParts: any[] = [];
    for (const p of parts) {
      if (typeof p?.text === 'string' && p.text.trim()) {
        textParts.push({ text: p.text });
      } else if (p?.functionCall?.name) {
        textParts.push({ text: `[Called Admin Tool: ${p.functionCall.name}]` });
      } else if (p?.functionResponse?.name) {
        try {
          const serialized = JSON.stringify(p.functionResponse.response || {}).slice(0, 6000);
          textParts.push({ text: `[Admin Tool Result (${p.functionResponse.name})]: ${serialized}` });
        } catch {}
      }
    }
    if (textParts.length > 0) {
      plainContents.push({ role, parts: textParts });
    }
  }

  if (plainContents.length > 0) {
    const orRes = await callOpenRouterChatFallback({
      contents: plainContents,
      systemInstruction,
      maxTokens: safeMaxOutputTokens,
      temperature,
      extraKeys: (ctx.DB?.adminSettings as any)?.openrouterApiKey,
      onTelemetry: ({ keyMeta, model, ok, latencyMs, totalTokens, error }) => {
        ctx.recordGeminiCallTelemetry({
          task: 'admin_agent',
          keyMeta: {
            keyIndex: 90 + keyMeta.keyIndex,
            keyLabel: keyMeta.keyLabel,
            maskedKey: keyMeta.maskedKey,
            source: keyMeta.source,
            rawKey: keyMeta.rawKey,
          },
          model,
          ok,
          latencyMs,
          usageMetadata: totalTokens ? { totalTokenCount: totalTokens } : undefined,
          error,
        });
      },
    }).catch(() => null);
    if (orRes?.text) {
      return { reply: orRes.text, actions, mutatedAny };
    }
  }

  if (actions.some((a) => a.ok)) {
    const doneTools = actions.filter((a) => a.ok).map((a) => a.tool).join(', ');
    return {
      reply: `কাজটি সম্পন্ন হয়েছে (${doneTools})। বিস্তারিত অ্যাডমিন প্যানেলে আপডেট করা হয়েছে।`,
      actions,
      mutatedAny,
    };
  }

  return { reply: null, actions, mutatedAny };
}
