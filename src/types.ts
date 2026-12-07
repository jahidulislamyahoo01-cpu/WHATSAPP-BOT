export interface ProductItem {
  id: string;
  title: string;
  price: number; // in BDT
  originalPrice?: number;
  category: string;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  stockQuantity?: number;
  stock?: number;
  lowStockThreshold?: number;
  colors?: string[];
  colorVariants?: Record<string, number>; // e.g. { "Black": 15, "Pink": 10 }
  description: string;
  imageUrl: string;
  url?: string;
  customizable?: boolean;
}

export interface CrawledPage {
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
}

export interface UploadedFile {
  id: string;
  fileName: string;
  fileType: 'txt' | 'csv' | 'xml' | 'pdf';
  size: number; // bytes
  parsedItemsCount: number;
  uploadedAt: string;
  summary: string;
}

export interface KnowledgeFAQ {
  id: string;
  question: string;
  answer: string;
  category: 'delivery' | 'order' | 'payment' | 'customization' | 'general';
  updatedAt: string;
}

export interface DeliveryPolicy {
  insideDhakaCost: number; // 80 BDT
  outsideDhakaCost: number; // 130 BDT
  codAvailable: boolean; // Cash on Delivery
  deliveryTimeDhaka: string; // 24-48 hours
  deliveryTimeOutside: string; // 2-4 days
  advancePaymentRequired: boolean; // e.g. 100-200 Tk confirmation for outside Dhaka or none
  advancePaymentNote: string;
  returnPolicyText: string;
  specialNotice: string;
}

export interface BrandingSettings {
  storeName: string;
  widgetTitle: string;
  widgetSubtitle: string;
  logoUrl: string;
  primaryColor: string; // #ECA548
  headerTextColor: string; // #262626
  welcomeMessage: string;
  quickReplies: string[];
  showOnlineStatus: boolean;
  fontFamily?: string;
}

export interface OrderDetails {
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  productDetails?: string;
  productPrice?: number;
  variant?: string;
  quantity?: number;
  notes?: string;
  orderStatus: 'lead' | 'confirmed' | 'pending_call';
  collectedAt: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  sender: 'user' | 'bot' | 'admin';
  text: string;
  image?: string;
  audio?: string;
  audioMimeType?: string;
  timestamp: string;
  orderData?: OrderDetails;
  receiptOrder?: any;
  platformMessageId?: string;
  rating?: 'up' | 'down' | number;
  feedback?: string;
  sentiment?: 'frustrated' | 'anxious' | 'happy' | 'inquiry' | 'neutral';
  isVoice?: boolean;
  repliedVia?:
    | 'admin_panel'
    | 'telegram'
    | 'meta_business_suite'
    | 'ai_watchdog'
    | 'ai_seen_followup'
    | 'zendesk_agent'
    | 'zendesk_public_ai'
    | 'zendesk_internal_note_ai'
    | 'zendesk_sunco_ai'
    | 'zendesk_sunco_admin'
    | string;
  isSeenFollowUp?: boolean;
}

export interface ChatSession {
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
  unreadCount: number;
  lastActivity: string;
  status: 'active' | 'resolved';
  mode: 'ai' | 'admin_takeover';
  aiHandoverApproved?: boolean;
  takeoverSource?: 'admin_panel' | 'telegram' | 'meta_business_suite' | 'customer_request' | 'zendesk_agent' | 'order_inquiry';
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
  autoResumedAt?: string;
  messages: ChatMessage[];
  messagesTruncated?: boolean;
  totalMessageCount?: number;
  orderExtracted?: OrderDetails;
  pageContext?: any;
  locationInfo?: any;
}

export interface CapturedOrder {
  id: string;
  orderNumber: string;
  sessionId?: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  productName: string;
  quantity: number;
  codAmount: number;
  deliveryLocation: 'inside_dhaka' | 'outside_dhaka';
  deliveryCharge: number;
  totalAmount: number;
  status: 'pending' | 'confirmed' | 'steadfast_booked' | 'delivered' | 'cancelled';
  steadfastConsignmentId?: string;
  steadfastTrackingCode?: string;
  source: 'chat' | 'manual';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSecuritySettings {
  twoFactorEnabled: boolean;
  twoFactorEmail: string;
  smtpConfigured: boolean;
  lastPasswordChangedAt?: string;
}

export interface AdminOverviewStats {
  totalSessions: number;
  unreadSessions: number;
  ordersCaptured: number;
  totalProducts: number;
  knowledgeSourcesCount: number;
  lastTrainedAt: string;
  trainingVersion?: number;
  aiMode?: string;
  twoFactorEnabled?: boolean;
}

export type UserRole = 'superadmin' | 'moderator' | 'support';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  authProvider?: 'google' | 'password';
  isOwner?: boolean;
  photoUrl?: string;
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
}

export interface WhatsAppSettings {
  whatsappNumber: string;
  connected: boolean;
  connectedAt?: string;
  accountName?: string;
  autoReplyEnabled: boolean;
  replyDelaySeconds: number;
  connectionMethod?: 'qr' | 'pairing_code';
  pairingCode?: string;
  qrCodeUrl?: string;
  sessionStatus: 'disconnected' | 'connecting' | 'connected' | 'pairing_ready';
  lastSyncedAt?: string;
}

export interface WhatsAppMessageLog {
  id: string;
  fromNumber: string;
  contactName: string;
  messageText: string;
  replyText?: string;
  timestamp: string;
  status: 'received' | 'auto_replied' | 'admin_replied';
}

