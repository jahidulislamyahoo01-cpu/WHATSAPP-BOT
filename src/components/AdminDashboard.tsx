import { AdminInsightsView } from "./AdminInsightsView";
import { AdminLoginHistoryView } from "./AdminLoginHistoryView";
import { SupportRequestTrendsChart } from "./SupportRequestTrendsChart";
import React, { useState, useEffect, useRef } from 'react';
import {
  auth,
  googleProvider,
  fbConnectAuth,
  facebookPageConnectProvider,
  FacebookAuthProvider,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  getMultiFactorResolver,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
} from '../firebase';
import {
  Shield,
  Lock,
  MessageSquare,
  BookOpen,
  Palette,
  TrendingUp,
  Package,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Calendar,
  Clock,
  Send,
  User,
  Users,
  Phone,
  Smartphone,
  MessageCircle,
  MapPin,
  Globe,
  UploadCloud,
  FileText,
  Plus,
  Trash2,
  Edit2,
  ExternalLink,
  ChevronRight,
  LogOut,
  Key,
  Database,
  Sparkles,
  ShoppingBag,
  Sliders, Settings, CreditCard,
  Check,
  Download,
  Copy,
  X,
  History,
  Mail,
  Eye,
  EyeOff,
  Activity,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  PanelRightClose,
  Volume2,
} from 'lucide-react';
import {
  AdminOverviewStats,
  BrandingSettings,
  DeliveryPolicy,
  ProductItem,
  CrawledPage,
  UploadedFile,
  KnowledgeFAQ,
  ChatSession,
  TeamMember,
} from '../types';
import { AdminOrdersView } from './AdminOrdersView';
import { AdminAIAssistant } from './AdminAIAssistant';
import { AdminTeamView } from './AdminTeamView';
import { AdminApiHealthView } from './AdminApiHealthView';

interface AdminDashboardProps {
  onGoToStorefront: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onGoToStorefront }) => {
  // Authentication State (strictly held in React memory + HttpOnly session cookie; never localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [needsInitialPasswordClaim, setNeedsInitialPasswordClaim] = useState(false);
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirmPassword, setClaimConfirmPassword] = useState('');
  const [isClaimingPassword, setIsClaimingPassword] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [claimSuccess, setClaimSuccess] = useState('');
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState('');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [showPasswordFallback, setShowPasswordFallback] = useState(false);

  // Password Reset (Firebase Auth) State
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [isSendingResetEmail, setIsSendingResetEmail] = useState(false);
  const [resetEmailSuccess, setResetEmailSuccess] = useState('');
  const [resetEmailError, setResetEmailError] = useState('');

  // 2-Step OTP Verification State
  const [requiresOtp, setRequiresOtp] = useState(false);
  const [tempToken, setTempToken] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpTargetEmail, setOtpTargetEmail] = useState('');
  const [otpTargetMobile, setOtpTargetMobile] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isResendingOtp, setIsResendingOtp] = useState(false);
  const [otpError, setOtpError] = useState('');

  // Firebase Multi-Factor (MFA / SMS) State
  const [isFirebaseMfa, setIsFirebaseMfa] = useState(false);
  const [firebaseMfaResolver, setFirebaseMfaResolver] = useState<any>(null);
  const [firebaseVerificationId, setFirebaseVerificationId] = useState<string | null>(null);
  const recaptchaVerifierRef = useRef<any>(null);

  // 2FA Admin Settings state for Security tab
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [twoFactorEmail, setTwoFactorEmail] = useState('');
  const [adminMobileNumber, setAdminMobileNumber] = useState('');
  const [adminIpWhitelist, setAdminIpWhitelist] = useState('');
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [isUpdatingSecurity, setIsUpdatingSecurity] = useState(false);


  // Integrations state
  const [hasSteadfastSecretKey, setHasSteadfastSecretKey] = useState(false);
  const [steadfastApiKey, setSteadfastApiKey] = useState('');
  const [steadfastSecretKeyInput, setSteadfastSecretKeyInput] = useState('');
  const [resendApiKeyInput, setResendApiKeyInput] = useState('');
  const [hasResendApiKey, setHasResendApiKey] = useState(false);
  const [showResendApiKey, setShowResendApiKey] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [paystationMerchantIdInput, setPaystationMerchantIdInput] = useState('');
  const [paystationPasswordInput, setPaystationPasswordInput] = useState('');
  const [hasPaystationPassword, setHasPaystationPassword] = useState(false);
  const [facebookPageIdInput, setFacebookPageIdInput] = useState('');
  const [facebookPageNameInput, setFacebookPageNameInput] = useState('');
  const [facebookAppIdInput, setFacebookAppIdInput] = useState('');
  const [facebookAppSecretInput, setFacebookAppSecretInput] = useState('');
  const [hasFacebookAppSecret, setHasFacebookAppSecret] = useState(false);
  const [facebookAccessTokenInput, setFacebookAccessTokenInput] = useState('');
  const [hasFacebookAccessToken, setHasFacebookAccessToken] = useState(false);
  const [facebookTokenUpdatedAt, setFacebookTokenUpdatedAt] = useState<string | null>(null);
  const [facebookLiveStats, setFacebookLiveStats] = useState<any>(null);
  const [facebookTokenError, setFacebookTokenError] = useState<string | null>(null);
  const [isCheckingFacebookLive, setIsCheckingFacebookLive] = useState(false);
  const [isDisconnectingMessenger, setIsDisconnectingMessenger] = useState(false);
  const [isExchangingFacebookToken, setIsExchangingFacebookToken] = useState(false);
  const [facebookMessengerEnabled, setFacebookMessengerEnabled] = useState(false);
  const [facebookAutoReplyEnabled, setFacebookAutoReplyEnabled] = useState(false);
  const [facebookConnectedUserName, setFacebookConnectedUserName] = useState('');
  const [facebookConnectedPages, setFacebookConnectedPages] = useState<
    Array<{
      id: string;
      name: string;
      category?: string;
      pictureUrl?: string;
      enabled: boolean;
      webhookSubscribed?: boolean;
      connectedAt?: string;
      hasToken?: boolean;
    }>
  >([]);
  const [facebookWebhookVerifyToken, setFacebookWebhookVerifyToken] = useState('');
  const [facebookWebhookUrl, setFacebookWebhookUrl] = useState('');
  const [isConnectingFacebookPages, setIsConnectingFacebookPages] = useState(false);
  const [isTogglingFacebookMessenger, setIsTogglingFacebookMessenger] = useState(false);
  const [togglingFbPageId, setTogglingFbPageId] = useState<string | null>(null);
  const [isTogglingZendesk, setIsTogglingZendesk] = useState(false);
  const [hasTelegramBotToken, setHasTelegramBotToken] = useState(false);
  const [telegramBotTokenInput, setTelegramBotTokenInput] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [telegramOrderChatId, setTelegramOrderChatId] = useState('');
  const [telegramLogisticsChatId, setTelegramLogisticsChatId] = useState('');
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [isTestingOrderTelegram, setIsTestingOrderTelegram] = useState(false);
  const [isTestingLogisticsTelegram, setIsTestingLogisticsTelegram] = useState(false);
  const [isDetectingTelegram, setIsDetectingTelegram] = useState(false);
  const [detectedChats, setDetectedChats] = useState<Array<{ id: string; title: string; type: string; isBotAdmin?: boolean }>>([]);
  const [isUpdatingIntegrations, setIsUpdatingIntegrations] = useState(false);

  // Zendesk Support REST API v2 & Webhook Policy State
  const [zendeskEnabled, setZendeskEnabled] = useState(false);
  const [zendeskSubdomain, setZendeskSubdomain] = useState('');
  const [zendeskEmail, setZendeskEmail] = useState('');
  const [zendeskApiTokenInput, setZendeskApiTokenInput] = useState('');
  const [hasZendeskApiToken, setHasZendeskApiToken] = useState(false);
  const [showZendeskApiToken, setShowZendeskApiToken] = useState(false);
  const [zendeskAutoReplyEnabled, setZendeskAutoReplyEnabled] = useState(false);
  const [zendeskReplyVisibility, setZendeskReplyVisibility] = useState<'internal' | 'public'>('internal');
  const [zendeskSyncHumanHandoverToTicket, setZendeskSyncHumanHandoverToTicket] = useState(true);
  const [zendeskWebhookId, setZendeskWebhookId] = useState('');
  const [zendeskWebhookSigningSecretInput, setZendeskWebhookSigningSecretInput] = useState('');
  const [hasZendeskWebhookSigningSecret, setHasZendeskWebhookSigningSecret] = useState(false);
  const [showZendeskSigningSecret, setShowZendeskSigningSecret] = useState(false);
  const [zendeskWebhookBearerToken, setZendeskWebhookBearerToken] = useState('');
  const [zendeskBotUserId, setZendeskBotUserId] = useState('');
  const [zendeskConnectedAt, setZendeskConnectedAt] = useState<string | null>(null);
  const [zendeskWebhookUrl, setZendeskWebhookUrl] = useState('');
  const [isTestingZendesk, setIsTestingZendesk] = useState(false);
  const [isProvisioningZendeskWebhook, setIsProvisioningZendeskWebhook] = useState(false);
  const [isCreatingZendeskTestTicket, setIsCreatingZendeskTestTicket] = useState(false);
  const [zendeskTestBanner, setZendeskTestBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [zendeskTickets, setZendeskTickets] = useState<Array<{ id: string; subject: string; status: string; priority: string; updatedAt: string; url: string }>>([]);
  const [isLoadingZendeskTickets, setIsLoadingZendeskTickets] = useState(false);
  const [aiTestModeOnly, setAiTestModeOnly] = useState(false);
  const [aiTestWhitelistSenders, setAiTestWhitelistSenders] = useState('');
  const [defaultWebChatsToAdminHandover, setDefaultWebChatsToAdminHandover] = useState(false);

  // Zendesk Sunshine Conversations (Messaging API v2) State
  const [zendeskSunCoAppId, setZendeskSunCoAppId] = useState('');
  const [zendeskSunCoKeyId, setZendeskSunCoKeyId] = useState('');
  const [zendeskSunCoSecretInput, setZendeskSunCoSecretInput] = useState('');
  const [hasZendeskSunCoSecret, setHasZendeskSunCoSecret] = useState(false);
  const [showZendeskSunCoSecret, setShowZendeskSunCoSecret] = useState(false);
  const [zendeskSunCoIntegrationId, setZendeskSunCoIntegrationId] = useState('');
  const [zendeskSunCoWebhookId, setZendeskSunCoWebhookId] = useState('');
  const [hasZendeskSunCoWebhookSecret, setHasZendeskSunCoWebhookSecret] = useState(false);
  const [zendeskSunCoWebhookSecretInput, setZendeskSunCoWebhookSecretInput] = useState('');
  const [showZendeskSunCoWebhookSecret, setShowZendeskSunCoWebhookSecret] = useState(false);
  const [zendeskSunCoConnectedAt, setZendeskSunCoConnectedAt] = useState<string | null>(null);
  const [zendeskSunCoChannels, setZendeskSunCoChannels] = useState<Array<{ id: string; type: string; displayName: string; status: string }>>([]);
  const [isTestingSunCo, setIsTestingSunCo] = useState(false);
  const [isProvisioningSunCoWebhook, setIsProvisioningSunCoWebhook] = useState(false);
  const [sunCoTestBanner, setSunCoTestBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Appwrite Cloud Database & Sync Status State
  const [appwriteEndpointInput, setAppwriteEndpointInput] = useState('');
  const [appwriteProjectIdInput, setAppwriteProjectIdInput] = useState('');
  const [appwriteDatabaseIdInput, setAppwriteDatabaseIdInput] = useState('');
  const [appwriteApiKeyInput, setAppwriteApiKeyInput] = useState('');
  const [hasAppwriteApiKey, setHasAppwriteApiKey] = useState(false);
  const [cloudSyncStatusState, setCloudSyncStatusState] = useState<{
    appwriteConfigured?: boolean;
    ordersCount?: number;
    sessionsCount?: number;
  } | null>(null);
  const [isRunningCloudSync, setIsRunningCloudSync] = useState(false);
  const [cloudSyncResultBanner, setCloudSyncResultBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Cartesia AI Voice Engine (Startup Grant) State
  const [cartesiaApiKeyInput, setCartesiaApiKeyInput] = useState('');
  const [hasCartesiaApiKey, setHasCartesiaApiKey] = useState(false);
  const [showCartesiaApiKey, setShowCartesiaApiKey] = useState(false);
  const [liveVoiceEngine, setLiveVoiceEngine] = useState<'cartesia_agent' | 'auto' | 'cartesia_cascade' | 'gemini'>('cartesia_agent');
  const [cartesiaModelId, setCartesiaModelId] = useState('sonic-3.5');
  const [cartesiaAgentId, setCartesiaAgentId] = useState('');
  const [isSyncingCartesiaAgent, setIsSyncingCartesiaAgent] = useState(false);
  const [cartesiaModelsList, setCartesiaModelsList] = useState<Array<{ id: string; name: string; supportsBangla: boolean; description: string }>>([]);
  const [cartesiaFemaleVoice, setCartesiaFemaleVoice] = useState('');
  const [cartesiaMaleVoice, setCartesiaMaleVoice] = useState('');
  const [cartesiaVoicesList, setCartesiaVoicesList] = useState<Array<{ id: string; name: string; gender: 'female' | 'male'; personaMatch: string; description: string }>>([]);
  const [isLoadingCartesiaVoices, setIsLoadingCartesiaVoices] = useState(false);
  const [isTestingCartesia, setIsTestingCartesia] = useState(false);
  const [cartesiaTestBanner, setCartesiaTestBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Datadog Observability & Security Telemetry State
  const [datadogEnabled, setDatadogEnabled] = useState(false);
  const [datadogApiKeyInput, setDatadogApiKeyInput] = useState('');
  const [hasDatadogApiKey, setHasDatadogApiKey] = useState(false);
  const [showDatadogApiKey, setShowDatadogApiKey] = useState(false);
  const [datadogSite, setDatadogSite] = useState('datadoghq.com');
  const [datadogServiceName, setDatadogServiceName] = useState('giftghor-ai');
  const [datadogEnv, setDatadogEnv] = useState('production');
  const [isTestingDatadog, setIsTestingDatadog] = useState(false);
  const [datadogTestBanner, setDatadogTestBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Monthly Stock Management State
  const [showMonthlyStockModal, setShowMonthlyStockModal] = useState(false);
  const [showCustomerDetailModal, setShowCustomerDetailModal] = useState(false);
  const [monthlyStockDraft, setMonthlyStockDraft] = useState<
    Record<string, { stockQuantity: number; lowStockThreshold: number; colorVariants?: Record<string, number> }>
  >({});
  const [isSavingBulkStock, setIsSavingBulkStock] = useState(false);
  const [inlineStockInputs, setInlineStockInputs] = useState<Record<string, number>>({});

  // Bot Tone & Reply Length Settings State
  const [botToneInput, setBotToneInput] = useState(
    "খুব বন্ধুত্বপূর্ণ, ঘরোয়া ও মিষ্টি সুরে কথা বলুন। যেমন 'আপু', 'ভাইয়া' সম্বোধন করুন। বেশি ফরমাল বা রোবটিক না হয়ে নিজের বোনের মতো বা ফ্রেন্ডলি শপ অ্যাসিস্ট্যান্টের মতো কথা বলুন।"
  );
  const [replyWordLimitPreset, setReplyWordLimitPreset] = useState<
    'ultra_short' | 'short' | 'medium' | 'detailed' | 'auto'
  >('short');
  const [isSavingBotSettings, setIsSavingBotSettings] = useState(false);
  const [botTestQuery, setBotTestQuery] = useState('উইশ পার্ল নেকলেস দাম কত আর ঢাকার বাইরে ডেলিভারি চার্জ কত?');
  const [isTestingBotSettings, setIsTestingBotSettings] = useState(false);
  const [botTestResult, setBotTestResult] = useState<{ reply: string; wordCount: number; presetLabel: string } | null>(null);
  const [confirmDeleteCrawledId, setConfirmDeleteCrawledId] = useState<string | null>(null);
  const [confirmDeleteFileId, setConfirmDeleteFileId] = useState<string | null>(null);
  const [confirmDeleteFaqId, setConfirmDeleteFaqId] = useState<string | null>(null);
  const [pendingBackupRestore, setPendingBackupRestore] = useState<any | null>(null);

  useEffect(() => {
    if (!confirmDeleteCrawledId && !confirmDeleteFileId && !confirmDeleteFaqId) return;
    const t = setTimeout(() => {
      setConfirmDeleteCrawledId(null);
      setConfirmDeleteFileId(null);
      setConfirmDeleteFaqId(null);
    }, 4000);
    return () => clearTimeout(t);
  }, [confirmDeleteCrawledId, confirmDeleteFileId, confirmDeleteFaqId]);

  // Active Tab - Defaulting to 'orders' so admin can see customer orders immediately
  const [activeTab, setActiveTab] = useState<
    'orders' | 'inbox' | 'ai-assistant' | 'knowledge' | 'bot-settings' | 'products' | 'branding' | 'delivery' | 'integrations' | 'api-health' | 'security' | 'insights' | 'team' | 'history'
  >('orders');

  // Pure UI Layout & Inbox Filter States (YouTube Studio + Zendesk Workspace)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [showInboxInspector, setShowInboxInspector] = useState(true);
  const [inboxFilter, setInboxFilter] = useState<'all' | 'ai_active' | 'unreplied' | 'attention' | 'zendesk' | 'leads'>('all');
  const [inboxSearchQuery, setInboxSearchQuery] = useState('');

  // Multi-user & Team State
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    name: string;
    email: string;
    role: string;
    isOwner?: boolean;
    permissions?: any;
  } | null>(null);

  // Strict check: ONLY superadmin has admin rights (staff never have isSuperAdmin=true)
  const isSuperAdmin = currentUser?.role === 'superadmin';

  // Auto-redirect staff members away from restricted superadmin-only tabs
  useEffect(() => {
    if (currentUser && currentUser.role !== 'superadmin') {
      const restrictedTabs = ['team', 'security', 'integrations', 'api-health', 'branding', 'embed', 'delivery'];
      if (restrictedTabs.includes(activeTab)) {
        if (currentUser.permissions?.canManageOrders) {
          setActiveTab('orders');
        } else if (currentUser.permissions?.canChat) {
          setActiveTab('inbox');
        } else if (currentUser.permissions?.canManageProducts) {
          setActiveTab('products');
        } else {
          setActiveTab('orders');
        }
      }
    }
  }, [currentUser, activeTab]);

  // Dashboard Data State
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [branding, setBranding] = useState<BrandingSettings | null>(null);
  const [deliveryPolicy, setDeliveryPolicy] = useState<DeliveryPolicy | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [crawledPages, setCrawledPages] = useState<CrawledPage[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [faqs, setFaqs] = useState<KnowledgeFAQ[]>([]);
  const [sessions, setSessions] = useState<Record<string, ChatSession>>({});
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [adminReplyText, setAdminReplyText] = useState('');
  const [codAmount, setCodAmount] = useState<string>('');
  const [isSendingSteadfast, setIsSendingSteadfast] = useState(false);
  const [isSendingReply, setIsSendingReply] = useState(false);

  // Admin Live Chat Feed Ref & Modals
  const adminChatFeedRef = useRef<HTMLDivElement>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [failedMediaUrls, setFailedMediaUrls] = useState<Record<string, boolean>>({});

  const getProxiedCustomerMediaUrl = (rawUrl?: string | null): string | null => {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    if (
      /^https?:\/\//i.test(trimmed) &&
      /(?:zendesk\.com\/(?:sc\/)?attachments|smooch\.io|lookaside\.fbsbx\.com|fbcdn\.net|cdninstagram\.com|whatsapp\.net)/i.test(trimmed)
    ) {
      return `/api/admin/media-proxy?url=${encodeURIComponent(trimmed)}`;
    }
    return trimmed;
  };
  const [steadfastModalSessionId, setSteadfastModalSessionId] = useState<string | null>(null);
  const [steadfastModalCod, setSteadfastModalCod] = useState<string>('790');
  const [showTrendsModal, setShowTrendsModal] = useState(false);

  // Crawler form state
  const [crawlUrl, setCrawlUrl] = useState('https://giftghorbd.com/api/sitemaps.xml');
  const [isCrawling, setIsCrawling] = useState(false);

  // File upload state
  const [uploadFileType, setUploadFileType] = useState<'xml' | 'csv' | 'txt' | 'pdf'>('xml');
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadRawText, setUploadRawText] = useState('');
  
  // New FAQ form state
  const [newFaqQuestion, setNewFaqQuestion] = useState('');
  const [newFaqAnswer, setNewFaqAnswer] = useState('');
  const [newFaqCategory, setNewFaqCategory] = useState<'general' | 'delivery' | 'order' | 'payment' | 'customization'>('general');
  const [isAddingFaq, setIsAddingFaq] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Sync & retrain state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Password change state
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passFeedback, setPassFeedback] = useState<{ success?: string; error?: string } | null>(null);

  // Notification Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Browser localStorage persistence removed for security; keep no-op stub for knowledge handlers
  const saveLocalKnowledgeBackup = (_partial: {
    faqs?: KnowledgeFAQ[];
    uploadedFiles?: UploadedFile[];
    crawledPages?: CrawledPage[];
    deliveryPolicy?: DeliveryPolicy;
  }) => {};

  const [localBackupAvailable, setLocalBackupAvailable] = useState<{
    faqs?: KnowledgeFAQ[];
    uploadedFiles?: UploadedFile[];
    crawledPages?: CrawledPage[];
    deliveryPolicy?: DeliveryPolicy;
    timestamp?: string;
  } | null>(null);

  // Restore HttpOnly cookie session & check first-run setup status on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const meRes = await fetch('/api/admin/auth/me', {
          credentials: 'include',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (meRes.ok) {
          const meData = await meRes.json();
          if (active && meData?.success && meData?.user && meData?.token) {
            setCurrentUser(meData.user);
            setAuthToken(meData.token);
            setSessionExpiredNotice('');
            setSessionExpiresAt(typeof meData.sessionExpiresAt === 'number' ? meData.sessionExpiresAt : Date.now() + 30 * 60 * 1000);
            setIsCheckingSession(false);
            return;
          }
        }
      } catch {}
      try {
        const setupRes = await fetch('/api/admin/auth/setup-status');
        if (setupRes.ok) {
          const setupData = await setupRes.json();
          if (active) {
            setNeedsInitialPasswordClaim(Boolean(setupData?.needsInitialPasswordClaim));
          }
        }
      } catch {}
      if (active) setIsCheckingSession(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Auto-logout admin session after 30 minutes for security compliance
  useEffect(() => {
    if (!authToken || !sessionExpiresAt) return;
    const remainingMs = sessionExpiresAt - Date.now();
    const expireNow = () => {
      handleLogout();
      setSessionExpiredNotice('নিরাপত্তার স্বার্থে ৩০ মিনিট পর আপনার অ্যাডমিন সেশন স্বয়ংক্রিয়ভাবে লগআউট হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।');
    };
    if (remainingMs <= 0) {
      expireNow();
      return;
    }
    const timer = setTimeout(expireNow, remainingMs);
    return () => clearTimeout(timer);
  }, [authToken, sessionExpiresAt]);

  const adminStateSeqRef = useRef<number>(0);
  const selectedSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedSessionIdRef.current = selectedSessionId;
  }, [selectedSessionId]);

  // Lazy-load full history for older conversations when clicked
  const loadFullChatSession = async (sessionId: string, token = authToken) => {
    if (!token || !sessionId) return;
    try {
      const res = await fetch(`/api/admin/chats/${encodeURIComponent(sessionId)}`, {
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && data?.session) {
        setSessions((prev) => ({
          ...prev,
          [sessionId]: data.session,
        }));
      }
    } catch {}
  };

  // Fetch admin state (initial full load vs tiny incremental poll)
  const loadAdminState = async (token = authToken, isInitial = false, isPolling = false) => {
    if (!token) return;
    try {
      const selectedParam = selectedSessionIdRef.current
        ? `&selectedSessionId=${encodeURIComponent(selectedSessionIdRef.current)}`
        : '';
      const url = isPolling
        ? `/api/admin/state?mode=poll&seq=${adminStateSeqRef.current}${selectedParam}`
        : `/api/admin/state?mode=full${selectedParam}`;

      const res = await fetch(url, {
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      if (res.status === 401 || res.status === 403) {
        setAuthToken(null);
        setCurrentUser(null);
        return;
      }
      const data = await res.json();

      if (typeof data.seq === 'number') {
        adminStateSeqRef.current = data.seq;
      }

      if (isPolling) {
        if (data.unchanged) return;
        if (data.stats) setStats(data.stats);
        const deltaSessions = data.deltaSessions && typeof data.deltaSessions === 'object' ? data.deltaSessions : {};
        const removedIds: string[] = Array.isArray(data.removedSessionIds) ? data.removedSessionIds : [];
        if (Object.keys(deltaSessions).length > 0 || removedIds.length > 0) {
          setSessions((prev) => {
            const next = { ...prev, ...deltaSessions };
            for (const rid of removedIds) {
              delete next[rid];
            }
            return next;
          });
        }
        return;
      }

      setStats(data.stats);
      setSessions(data.sessions || {});
      if (data.teamMembers) setTeamMembers(data.teamMembers);
      if (data.currentUser) {
        setCurrentUser(data.currentUser);
      }

      const userIsSuper = data.currentUser?.role === 'superadmin';

      // Update live product stock and catalog on full sync
      if (data.products) setProducts(data.products);

      // Do not overwrite form draft input fields during background polling
      if (!isPolling) {
        setBranding(data.branding);
        setDeliveryPolicy(data.deliveryPolicy);
        setCrawledPages(data.crawledPages || []);
        setUploadedFiles(data.uploadedFiles || []);
        setFaqs(data.faqs || []);

        if (userIsSuper) {
          // Fetch 2FA security settings - Super Admin only
          fetch('/api/admin/security', {
            headers: { Authorization: `Bearer ${token}` },
          })
            .then((r) => r.json())
            .then((secData) => {
              if (secData && !secData.error) {
                setTwoFactorEnabled(!!secData.twoFactorEnabled);
                if (secData.twoFactorEmail) setTwoFactorEmail(secData.twoFactorEmail);
                if (secData.adminMobileNumber) setAdminMobileNumber(secData.adminMobileNumber);
                if (typeof secData.adminIpWhitelist === 'string') setAdminIpWhitelist(secData.adminIpWhitelist);
                setSmtpConfigured(!!secData.smtpConfigured);
              }
            })
            .catch(() => {});

          // Fetch Integrations - Super Admin only
          fetch('/api/admin/integrations', {
            headers: { Authorization: `Bearer ${token}` },
          })
            .then((r) => r.json())
            .then((intData) => {
              if (intData && !intData.error) {
                setHasSteadfastSecretKey(intData.hasSteadfastSecretKey);
                setSteadfastApiKey(intData.steadfastApiKey);
                if (intData.paystationMerchantId !== undefined) setPaystationMerchantIdInput(intData.paystationMerchantId || '');
                setHasPaystationPassword(!!intData.hasPaystationPassword);
                if (intData.resendApiKey && intData.resendApiKey !== '••••••••••••') {
                  setResendApiKeyInput(intData.resendApiKey);
                }
                setHasResendApiKey(!!intData.hasResendApiKey);
                setHasTelegramBotToken(!!intData.hasTelegramBotToken);
                setTelegramChatId(intData.telegramChatId || '');
                setTelegramOrderChatId(intData.telegramOrderChatId || '');
                setTelegramLogisticsChatId(intData.telegramLogisticsChatId || '');
                if (intData.facebookPageId) setFacebookPageIdInput(intData.facebookPageId);
                if (intData.facebookPageName) setFacebookPageNameInput(intData.facebookPageName);
                if (intData.facebookAppId) setFacebookAppIdInput(intData.facebookAppId);
                setHasFacebookAppSecret(!!intData.hasFacebookAppSecret);
                setHasFacebookAccessToken(!!intData.hasFacebookAccessToken);
                if (intData.facebookTokenUpdatedAt) setFacebookTokenUpdatedAt(intData.facebookTokenUpdatedAt);
                setFacebookMessengerEnabled(!!intData.facebookMessengerEnabled);
                setFacebookAutoReplyEnabled(!!intData.facebookAutoReplyEnabled);
                if (intData.facebookConnectedUserName !== undefined) setFacebookConnectedUserName(intData.facebookConnectedUserName);
                if (Array.isArray(intData.facebookConnectedPages)) setFacebookConnectedPages(intData.facebookConnectedPages);
                if (intData.facebookWebhookVerifyToken) setFacebookWebhookVerifyToken(intData.facebookWebhookVerifyToken);
                if (intData.facebookWebhookUrl) setFacebookWebhookUrl(intData.facebookWebhookUrl);
                setZendeskEnabled(!!intData.zendeskEnabled);
                if (intData.zendeskSubdomain !== undefined) setZendeskSubdomain(intData.zendeskSubdomain);
                if (intData.zendeskEmail !== undefined) setZendeskEmail(intData.zendeskEmail);
                setHasZendeskApiToken(!!intData.hasZendeskApiToken);
                setZendeskAutoReplyEnabled(!!intData.zendeskAutoReplyEnabled);
                setZendeskReplyVisibility(intData.zendeskReplyVisibility === 'public' ? 'public' : 'internal');
                setZendeskSyncHumanHandoverToTicket(intData.zendeskSyncHumanHandoverToTicket !== false);
                setZendeskWebhookId(intData.zendeskWebhookId || '');
                setHasZendeskWebhookSigningSecret(!!intData.hasZendeskWebhookSigningSecret);
                if (intData.zendeskWebhookBearerToken) setZendeskWebhookBearerToken(intData.zendeskWebhookBearerToken);
                if (intData.zendeskBotUserId) setZendeskBotUserId(intData.zendeskBotUserId);
                if (intData.zendeskConnectedAt) setZendeskConnectedAt(intData.zendeskConnectedAt);
                if (intData.zendeskWebhookUrl) setZendeskWebhookUrl(intData.zendeskWebhookUrl);
                if (intData.zendeskSunCoAppId !== undefined) setZendeskSunCoAppId(intData.zendeskSunCoAppId);
                if (intData.zendeskSunCoKeyId !== undefined) setZendeskSunCoKeyId(intData.zendeskSunCoKeyId);
                setHasZendeskSunCoSecret(!!intData.hasZendeskSunCoSecret);
                setZendeskSunCoIntegrationId(intData.zendeskSunCoIntegrationId || '');
                setZendeskSunCoWebhookId(intData.zendeskSunCoWebhookId || '');
                setHasZendeskSunCoWebhookSecret(!!intData.hasZendeskSunCoWebhookSecret);
                if (intData.zendeskSunCoConnectedAt) setZendeskSunCoConnectedAt(intData.zendeskSunCoConnectedAt);
                if (Array.isArray(intData.zendeskSunCoChannels)) setZendeskSunCoChannels(intData.zendeskSunCoChannels);
                setAiTestModeOnly(!!intData.aiTestModeOnly);
                setAiTestWhitelistSenders(intData.aiTestWhitelistSenders || '');
                setDefaultWebChatsToAdminHandover(!!intData.defaultWebChatsToAdminHandover);
                if (intData.appwriteEndpoint) setAppwriteEndpointInput(intData.appwriteEndpoint);
                if (intData.appwriteProjectId !== undefined) setAppwriteProjectIdInput(intData.appwriteProjectId);
                if (intData.appwriteDatabaseId !== undefined) setAppwriteDatabaseIdInput(intData.appwriteDatabaseId);
                setHasAppwriteApiKey(!!intData.hasAppwriteApiKey);
                if (intData.cloudSyncStatus) setCloudSyncStatusState(intData.cloudSyncStatus);
                setHasCartesiaApiKey(!!intData.hasCartesiaApiKey);
                if (intData.liveVoiceEngine) {
                  setLiveVoiceEngine(intData.liveVoiceEngine === 'cartesia' ? 'cartesia_agent' : intData.liveVoiceEngine);
                }
                if (intData.cartesiaModelId) setCartesiaModelId(intData.cartesiaModelId);
                if (intData.cartesiaAgentId) setCartesiaAgentId(intData.cartesiaAgentId);
                if (Array.isArray(intData.cartesiaModels)) setCartesiaModelsList(intData.cartesiaModels);
                if (intData.cartesiaDefaultFemaleVoice) setCartesiaFemaleVoice(intData.cartesiaDefaultFemaleVoice);
                if (intData.cartesiaDefaultMaleVoice) setCartesiaMaleVoice(intData.cartesiaDefaultMaleVoice);
                if (Array.isArray(intData.cartesiaVoices)) setCartesiaVoicesList(intData.cartesiaVoices);
                setDatadogEnabled(!!intData.datadogEnabled);
                setHasDatadogApiKey(!!intData.hasDatadogApiKey);
                if (intData.datadogSite) setDatadogSite(intData.datadogSite);
                if (intData.datadogServiceName) setDatadogServiceName(intData.datadogServiceName);
                if (intData.datadogEnv) setDatadogEnv(intData.datadogEnv);
              }
            })
            .catch(() => {});
        }

        if (userIsSuper || data.currentUser?.permissions?.canManageKnowledge) {
          fetch('/api/admin/bot-instructions', {
            headers: { Authorization: `Bearer ${token}` },
          })
            .then((r) => r.json())
            .then((botData) => {
              if (botData && botData.success) {
                if (typeof botData.botInstructions === 'string') {
                  setBotToneInput(botData.botInstructions);
                }
                if (botData.replyWordLimitPreset) {
                  setReplyWordLimitPreset(botData.replyWordLimitPreset);
                }
              }
            })
            .catch(() => {});
        }

        // Auto-backup to browser localStorage when data is populated
        if (data.faqs && data.faqs.length > 0) {
          saveLocalKnowledgeBackup({
            faqs: data.faqs,
            uploadedFiles: data.uploadedFiles,
            crawledPages: data.crawledPages,
            deliveryPolicy: data.deliveryPolicy,
          });
        }
      }

      if (isInitial) {
        const sessionKeys = Object.keys(data.sessions || {});
        if (sessionKeys.length > 0) {
          setSelectedSessionId(sessionKeys[0]);
        }
      }
    } catch (err) {
      console.error('Failed to load admin state', err);
    }
  };

  // Initial full state load once per login
  useEffect(() => {
    if (authToken) {
      adminStateSeqRef.current = 0;
      loadAdminState(authToken, true, false);
    }
  }, [authToken]);

  // Visibility-aware incremental delta polling (6s on Inbox, 15s on other tabs, paused when hidden)
  useEffect(() => {
    if (!authToken) return;
    const pollDelayMs = activeTab === 'inbox' ? 6000 : 15000;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadAdminState(authToken, false, true);
    }, pollDelayMs);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadAdminState(authToken, false, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authToken, activeTab]);

  // Handle Google OAuth Sign-In (Cryptographically verified via Firebase ID token)
  const handleGoogleSignIn = async () => {
    setLoginError('');
    setIsGoogleSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken();

      const res = await fetch('/api/admin/auth/google', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ idToken }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        await signOut(auth);
        setLoginError(data.error || 'এক্সেস অস্বীকৃত! এই গুগল অ্যাকাউন্টটি অনুমোদিত নয়।');
        setIsGoogleSigningIn(false);
        return;
      }

      if (data.user) {
        setCurrentUser(data.user);
      }
      setSessionExpiredNotice('');
      setSessionExpiresAt(typeof data.sessionExpiresAt === 'number' ? data.sessionExpiresAt : Date.now() + 30 * 60 * 1000);
      setAuthToken(data.token);
      showToast(data.message || 'স্বাগতম! Google দিয়ে সফলভাবে প্রবেশ করেছেন।');
      setIsGoogleSigningIn(false);
    } catch (err: any) {
      console.error('Google Sign-In Error:', err);
      if (err.code === 'auth/unauthorized-domain' || err.message?.includes('unauthorized-domain')) {
        const domain = window.location.hostname;
        setLoginError(
          `Render ডোমেইন (${domain}) Firebase Authorized Domains-এ যুক্ত করা নেই। নিচের বিকল্প পাসওয়ার্ড দিয়ে এখনই লগইন করতে পারবেন, অথবা Firebase Console-এ ডোমেইনটি যুক্ত করুন।`
        );
        setShowPasswordFallback(true);
      } else if (err.code === 'auth/popup-closed-by-user') {
        setLoginError('লগইন উইন্ডো বন্ধ করা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      } else if (err.code === 'auth/popup-blocked') {
        setLoginError('ব্রাউজার গুগল পপআপ ব্লক করেছে! ব্রাউজার সেটিংসে পপআপ Allow করুন।');
      } else {
        setLoginError(err.message || 'গুগল দিয়ে লগইন করতে সমস্যা হয়েছে।');
      }
      setIsGoogleSigningIn(false);
    }
  };

  // First-run owner password setup/claim handler
  const handleClaimInitialPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError('');
    setClaimSuccess('');
    if (claimPassword.trim().length < 10) {
      setClaimError('পাসওয়ার্ড কমপক্ষে ১০ অক্ষরের হতে হবে।');
      return;
    }
    if (claimPassword.trim() !== claimConfirmPassword.trim()) {
      setClaimError('দুইবার লেখা পাসওয়ার্ড মিলছে না।');
      return;
    }
    setIsClaimingPassword(true);
    try {
      const res = await fetch('/api/admin/auth/claim-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: claimEmail.trim(),
          newPassword: claimPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setClaimError(data.error || 'পাসওয়ার্ড সেট করা যায়নি।');
        return;
      }
      setClaimSuccess(data.message || 'পাসওয়ার্ড সফলভাবে সেট হয়েছে! এখন লগইন করুন।');
      setNeedsInitialPasswordClaim(false);
      setShowClaimForm(false);
      setShowPasswordFallback(true);
      setLoginUsername(claimEmail.trim());
      setLoginPassword('');
      setClaimPassword('');
      setClaimConfirmPassword('');
    } catch {
      setClaimError('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।');
    } finally {
      setIsClaimingPassword(false);
    }
  };

  // Handle Login (Supports Firebase Email/Password + Firebase Multi-Factor SMS OTP, with secure fallback)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setOtpError('');
    setIsLoggingIn(true);
    setIsFirebaseMfa(false);
    setFirebaseMfaResolver(null);
    setFirebaseVerificationId(null);

    const emailOrUser = loginUsername.trim();
    const cleanPassword = loginPassword.trim();

    // 1. If username looks like an email, attempt Firebase Authentication first (triggers Multi-Factor SMS if configured)
    if (emailOrUser.includes('@')) {
      try {
        const fbCred = await signInWithEmailAndPassword(auth, emailOrUser, cleanPassword);
        const idToken = await fbCred.user.getIdToken();
        const res = await fetch('/api/admin/auth/google', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ idToken }),
        });
        const data = await res.json();
        if (res.ok && data.success && data.token) {
          setSessionExpiredNotice('');
          setSessionExpiresAt(typeof data.sessionExpiresAt === 'number' ? data.sessionExpiresAt : Date.now() + 30 * 60 * 1000);
          setAuthToken(data.token);
          if (data.user) {
            setCurrentUser(data.user);
          }
          showToast(data.message || 'Firebase দিয়ে সফলভাবে অ্যাডমিনে প্রবেশ করেছেন!');
          loadAdminState(data.token);
          setIsLoggingIn(false);
          return;
        } else {
          setLoginError(data.error || 'এই অ্যাকাউন্টটি অ্যাডমিন প্যানেলে অনুমোদিত নয়।');
          setIsLoggingIn(false);
          return;
        }
      } catch (fbErr: any) {
        console.log('[Firebase Auth]', fbErr?.code, fbErr?.message);
        // Case: Firebase Multi-Factor Authentication Required!
        if (fbErr?.code === 'auth/multi-factor-auth-required') {
          try {
            const resolver = getMultiFactorResolver(auth, fbErr);
            setFirebaseMfaResolver(resolver);
            setIsFirebaseMfa(true);

            // Initialize Invisible reCAPTCHA for Phone Auth
            if (!recaptchaVerifierRef.current) {
              recaptchaVerifierRef.current = new RecaptchaVerifier(auth, 'firebase-recaptcha-container', {
                size: 'invisible',
              });
            }
            await recaptchaVerifierRef.current.verify();

            const phoneInfoOptions = {
              multiFactorHint: resolver.hints[0],
              session: resolver.session,
            };
            const phoneAuthProvider = new PhoneAuthProvider(auth);
            const verId = await phoneAuthProvider.verifyPhoneNumber(
              phoneInfoOptions,
              recaptchaVerifierRef.current
            );
            setFirebaseVerificationId(verId);
            setRequiresOtp(true);
            const targetPhone = (resolver.hints[0] as any)?.phoneNumber || (resolver.hints[0] as any)?.displayName || 'Registered Mobile';
            setOtpTargetMobile(targetPhone);
            setOtpTargetEmail(emailOrUser);
            showToast('📱 Firebase SMS কোড আপনার মোবাইলে পাঠানো হয়েছে!');
            setIsLoggingIn(false);
            return;
          } catch (mfaInitErr: any) {
            console.error('Failed to initiate Firebase MFA SMS:', mfaInitErr);
            setLoginError(`Firebase SMS পাঠাতে সমস্যা হয়েছে: ${mfaInitErr.message || 'Phone verification failed'}`);
            setIsLoggingIn(false);
            return;
          }
        }
        // If wrong password, unauthorized-domain, or user-not-found in Firebase, continue to server fallback
      }
    }

    // 2. Server Authentication Fallback
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ username: emailOrUser, password: cleanPassword }),
      });
      const data = await res.json();

      if (res.ok) {
        if (data.requiresOtp) {
          setRequiresOtp(true);
          setTempToken(data.tempToken);
          setOtpTargetEmail(data.targetEmail || '');
          setOtpTargetMobile(data.targetMobile || 'Registered Mobile');
          showToast(data.message || 'নিবন্ধিত মোবাইলে সিকিউরিটি কোড পাঠানো হয়েছে');
        } else if (data.success && data.token) {
          setSessionExpiredNotice('');
          setSessionExpiresAt(typeof data.sessionExpiresAt === 'number' ? data.sessionExpiresAt : Date.now() + 30 * 60 * 1000);
          setAuthToken(data.token);
          if (data.user) {
            setCurrentUser(data.user);
          }
          showToast(data.message || (data.user ? `Welcome back, ${data.user.name}!` : 'Welcome back, Admin!'));
          loadAdminState(data.token);
        } else {
          setLoginError(data.error || 'Invalid credentials');
        }
      } else {
        if (data.needsInitialPasswordClaim) {
          setNeedsInitialPasswordClaim(true);
          setShowClaimForm(true);
        }
        setLoginError(data.error || 'Invalid username or password');
      }
    } catch (err) {
      setLoginError('Server connection failed');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Handle Firebase Auth Password Reset Email
  const handleSendPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetEmailError('');
    setResetEmailSuccess('');

    const emailToReset = (resetEmail || loginUsername).trim();
    if (!emailToReset || !emailToReset.includes('@')) {
      setResetEmailError('❌ অনুগ্রহ করে একটি সঠিক অনুমোদিত ইমেইল এড্রেস লিখুন (যেমন: admin@giftghorbd.com)');
      return;
    }

    setIsSendingResetEmail(true);
    try {
      // 1. Notify server and verify authorized team member status
      const res = await fetch('/api/admin/auth/notify-password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailToReset }),
      });
      const data = await res.json();

      if (data.isAuthorized) {
        // 2. Dispatch official Firebase password reset email to authorized address
        await sendPasswordResetEmail(auth, emailToReset);
      }

      // Display clean security notice (NO credentials or reset tokens are shown on screen)
      setResetEmailSuccess(
        data.message || `✅ আপনার অনুমোদিত ইমেইল [${emailToReset}]-এ পাসওয়ার্ড রিসেট করার নির্দেশনাবলী পাঠানো হয়েছে। নিরাপত্তার স্বার্থে এখানে কোনো পাসওয়ার্ড বা রিসেট লিঙ্ক দেখানো হবে না। আপনার ইমেইলের ইনবক্স বা স্প্যাম ফোল্ডার চেক করুন।`
      );
    } catch (err: any) {
      console.error('Firebase password reset error:', err);
      if (err.code === 'auth/user-not-found') {
        setResetEmailSuccess('✅ যদি এই ইমেইলটি সিস্টেমে অনুমোদিত হয়ে থাকে, তবে আপনার ইনবক্সে নির্দেশনাবলী পাঠানো হয়েছে। নিরাপত্তার জন্য কোনো লিংক বা তথ্য এখানে দেখানো হবে না।');
      } else if (err.code === 'auth/invalid-email') {
        setResetEmailError('❌ ইমেইল এড্রেসটি সঠিক ফরম্যাটে নেই।');
      } else {
        setResetEmailError(
          `❌ পাসওয়ার্ড রিসেট প্রক্রিয়া সম্পন্ন করতে ব্যর্থ হয়েছে: ${err.message || 'Firebase Auth Connection Error'}`
        );
      }
    } finally {
      setIsSendingResetEmail(false);
    }
  };

  // Verify OTP for 2-Step Verification (Supports Firebase MFA SMS and Server OTP)
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError('');
    setIsVerifyingOtp(true);

    // 1. Firebase Multi-Factor (MFA / SMS) Verification Flow
    if (isFirebaseMfa && firebaseMfaResolver && firebaseVerificationId) {
      try {
        const cred = PhoneAuthProvider.credential(firebaseVerificationId, otpInput.trim());
        const assertion = PhoneMultiFactorGenerator.assertion(cred);
        const userCred = await firebaseMfaResolver.resolveSignIn(assertion);
        const idToken = await userCred.user.getIdToken();

        const res = await fetch('/api/admin/auth/google', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ idToken }),
        });
        const data = await res.json();

        if (res.ok && data.success && data.token) {
          setSessionExpiredNotice('');
          setSessionExpiresAt(typeof data.sessionExpiresAt === 'number' ? data.sessionExpiresAt : Date.now() + 30 * 60 * 1000);
          setAuthToken(data.token);
          if (data.user) {
            setCurrentUser(data.user);
          }
          showToast('✅ Firebase Multi-Layer SMS ভেরিফিকেশন সফল! স্বাগতম অ্যাডমিন।');
          setRequiresOtp(false);
          setIsFirebaseMfa(false);
          setOtpInput('');
          loadAdminState(data.token);
        } else {
          setOtpError(data.error || '❌ এই অ্যাকাউন্টটি অ্যাডমিন প্যানেলে অনুমোদিত নয়।');
        }
      } catch (mfaVerifyErr: any) {
        console.error('Firebase MFA verification error:', mfaVerifyErr);
        if (mfaVerifyErr.code === 'auth/invalid-verification-code') {
          setOtpError('❌ ভুল SMS ভেরিফিকেশন কোড। দয়া করে মোবাইলের ৬-ডিজিট কোডটি পুনরায় দেখে লিখুন।');
        } else if (mfaVerifyErr.code === 'auth/code-expired') {
          setOtpError('❌ ওটিপি কোডের মেয়াদ শেষ হয়ে গেছে। নিচে ক্লিক করে নতুন কোড পাঠান।');
        } else {
          setOtpError(`❌ ওটিপি যাচাই করতে ব্যর্থ হয়েছে: ${mfaVerifyErr.message || 'Invalid code'}`);
        }
      } finally {
        setIsVerifyingOtp(false);
      }
      return;
    }

    // 2. Server OTP Verification Flow
    try {
      const res = await fetch('/api/admin/verify-otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ tempToken, otp: otpInput.trim() }),
      });
      const data = await res.json();

      if (res.ok && data.success && data.token) {
        setSessionExpiredNotice('');
        setSessionExpiresAt(typeof data.sessionExpiresAt === 'number' ? data.sessionExpiresAt : Date.now() + 30 * 60 * 1000);
        setAuthToken(data.token);
        if (data.user) {
          setCurrentUser(data.user);
        }
        showToast('2-Step Verification confirmed! Welcome Admin!');
        setRequiresOtp(false);
        setOtpInput('');
        loadAdminState(data.token);
      } else {
        setOtpError(data.error || 'Invalid or expired verification code');
      }
    } catch (err) {
      setOtpError('Verification connection failed');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Resend OTP Code to Admin Mobile
  const handleResendOtp = async () => {
    if (isResendingOtp) return;
    setIsResendingOtp(true);
    setOtpError('');

    // Firebase MFA SMS Resend
    if (isFirebaseMfa && firebaseMfaResolver) {
      try {
        if (!recaptchaVerifierRef.current) {
          recaptchaVerifierRef.current = new RecaptchaVerifier(auth, 'firebase-recaptcha-container', {
            size: 'invisible',
          });
        }
        await recaptchaVerifierRef.current.verify();

        const phoneInfoOptions = {
          multiFactorHint: firebaseMfaResolver.hints[0],
          session: firebaseMfaResolver.session,
        };
        const phoneAuthProvider = new PhoneAuthProvider(auth);
        const verId = await phoneAuthProvider.verifyPhoneNumber(
          phoneInfoOptions,
          recaptchaVerifierRef.current
        );
        setFirebaseVerificationId(verId);
        showToast('📱 Firebase SMS কোডটি পুনরায় আপনার মোবাইলে পাঠানো হয়েছে!');
      } catch (err: any) {
        setOtpError(`এসএমএস পাঠাতে ব্যর্থ হয়েছে: ${err.message || 'Failed to resend SMS'}`);
      } finally {
        setIsResendingOtp(false);
      }
      return;
    }

    // Server OTP Resend
    if (!tempToken) {
      setIsResendingOtp(false);
      return;
    }
    try {
      const res = await fetch('/api/admin/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tempToken }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.targetMobile) setOtpTargetMobile(data.targetMobile);
        showToast(data.message || 'আপনার মোবাইলে নতুন ওটিপি কোড পাঠানো হয়েছে!');
      } else {
        setOtpError(data.error || 'ওটিপি পুনরায় পাঠাতে সমস্যা হয়েছে।');
      }
    } catch {
      setOtpError('সার্ভার সংযোগে ত্রুটি হয়েছে।');
    } finally {
      setIsResendingOtp(false);
    }
  };

  // Toggle 2FA in Security settings
  const handleToggle2FA = async (enabled: boolean) => {
    setIsUpdatingSecurity(true);
    try {
      const res = await fetch('/api/admin/security', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ twoFactorEnabled: enabled, twoFactorEmail, adminMobileNumber, adminIpWhitelist }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTwoFactorEnabled(enabled);
        showToast(data.message || (enabled ? '2-Step Mobile Verification enabled!' : '2-Step Verification disabled!'));
      } else {
        showToast(data.error || 'Failed to update 2-Step Verification');
      }
    } catch (e) {
      showToast('Failed to update security settings');
    } finally {
      setIsUpdatingSecurity(false);
    }
  };

  // Save 2FA Mobile Number in Security settings
  const handleSaveMobileNumber = async () => {
    setIsUpdatingSecurity(true);
    try {
      const res = await fetch('/api/admin/security', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ twoFactorEnabled, twoFactorEmail, adminMobileNumber, adminIpWhitelist }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('নিবন্ধিত মোবাইল নম্বর সফলভাবে আপডেট হয়েছে!');
      } else {
        showToast(data.error || 'মোবাইল নম্বর সংরক্ষণ ব্যর্থ হয়েছে');
      }
    } catch {
      showToast('সার্ভার সংযোগে ত্রুটি হয়েছে');
    } finally {
      setIsUpdatingSecurity(false);
    }
  };

  const handleSaveIpWhitelist = async () => {
    setIsUpdatingSecurity(true);
    try {
      const res = await fetch('/api/admin/security', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ twoFactorEnabled, twoFactorEmail, adminMobileNumber, adminIpWhitelist }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('✅ Admin IP Whitelist সংরক্ষণ করা হয়েছে!');
      } else {
        showToast(data.error || 'IP Whitelist সংরক্ষণ ব্যর্থ হয়েছে');
      }
    } catch {
      showToast('সার্ভার সংযোগে ত্রুটি হয়েছে');
    } finally {
      setIsUpdatingSecurity(false);
    }
  };


  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdatingIntegrations(true);
    try {
      const payload: any = {
        steadfastApiKey: steadfastApiKey.trim() || undefined,
        telegramChatId: telegramChatId.trim() || undefined,
        telegramOrderChatId: telegramOrderChatId.trim() || undefined,
        telegramLogisticsChatId: telegramLogisticsChatId.trim() || undefined,
        facebookPageId: facebookPageIdInput.trim() || undefined,
        facebookPageName: facebookPageNameInput.trim() || undefined,
        facebookAppId: facebookAppIdInput.trim() || undefined,
        facebookMessengerEnabled,
        facebookAutoReplyEnabled,
        facebookWebhookVerifyToken: facebookWebhookVerifyToken.trim() || undefined,
        resendApiKey: resendApiKeyInput.trim() || undefined,
        zendeskEnabled,
        zendeskSubdomain: zendeskSubdomain.trim() || undefined,
        zendeskEmail: zendeskEmail.trim() || undefined,
        zendeskAutoReplyEnabled,
        zendeskReplyVisibility,
        zendeskSyncHumanHandoverToTicket,
        zendeskWebhookBearerToken: zendeskWebhookBearerToken.trim() || undefined,
        zendeskSunCoAppId: zendeskSunCoAppId.trim() || undefined,
        zendeskSunCoKeyId: zendeskSunCoKeyId.trim() || undefined,
        aiTestModeOnly,
        aiTestWhitelistSenders: aiTestWhitelistSenders.trim(),
        defaultWebChatsToAdminHandover,
        paystationMerchantId: paystationMerchantIdInput.trim() || undefined,
      };
      if (steadfastSecretKeyInput) payload.steadfastSecretKey = steadfastSecretKeyInput;
      if (paystationPasswordInput) payload.paystationPassword = paystationPasswordInput;
      if (telegramBotTokenInput) payload.telegramBotToken = telegramBotTokenInput;
      if (facebookAppSecretInput) payload.facebookAppSecret = facebookAppSecretInput;
      if (facebookAccessTokenInput) payload.facebookAccessToken = facebookAccessTokenInput;
      if (zendeskApiTokenInput.trim()) payload.zendeskApiToken = zendeskApiTokenInput.trim();
      if (zendeskWebhookSigningSecretInput.trim()) payload.zendeskWebhookSigningSecret = zendeskWebhookSigningSecretInput.trim();
      if (zendeskSunCoSecretInput.trim()) payload.zendeskSunCoSecret = zendeskSunCoSecretInput.trim();
      if (zendeskSunCoWebhookSecretInput.trim()) payload.zendeskSunCoWebhookSecret = zendeskSunCoWebhookSecretInput.trim();
      if (appwriteEndpointInput.trim()) payload.appwriteEndpoint = appwriteEndpointInput.trim();
      if (appwriteProjectIdInput.trim()) payload.appwriteProjectId = appwriteProjectIdInput.trim();
      if (appwriteDatabaseIdInput.trim()) payload.appwriteDatabaseId = appwriteDatabaseIdInput.trim();
      if (appwriteApiKeyInput.trim()) payload.appwriteApiKey = appwriteApiKeyInput.trim();
      if (cartesiaApiKeyInput.trim()) payload.cartesiaApiKey = cartesiaApiKeyInput.trim();
      if (cartesiaModelId.trim()) payload.cartesiaModelId = cartesiaModelId.trim();
      if (cartesiaAgentId.trim()) payload.cartesiaAgentId = cartesiaAgentId.trim();
      payload.liveVoiceEngine = liveVoiceEngine;
      payload.cartesiaDefaultFemaleVoice = cartesiaFemaleVoice;
      payload.cartesiaDefaultMaleVoice = cartesiaMaleVoice;
      payload.datadogEnabled = datadogEnabled;
      payload.datadogSite = datadogSite;
      if (datadogApiKeyInput.trim()) payload.datadogApiKey = datadogApiKeyInput.trim();
      if (datadogServiceName.trim()) payload.datadogServiceName = datadogServiceName.trim();
      if (datadogEnv.trim()) payload.datadogEnv = datadogEnv.trim();

      const res = await fetch('/api/admin/integrations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('Integrations updated and synced to Appwrite (Primary) & Firestore (Backup) successfully!');
        if (resendApiKeyInput.trim()) {
          setHasResendApiKey(true);
        }
        if (steadfastSecretKeyInput) {
          setHasSteadfastSecretKey(true);
          setSteadfastSecretKeyInput('');
        }
        if (telegramBotTokenInput) {
          setHasTelegramBotToken(true);
          setTelegramBotTokenInput('');
        }
        if (paystationPasswordInput) {
          setHasPaystationPassword(true);
          setPaystationPasswordInput('');
        }
        if (facebookAppSecretInput) {
          setHasFacebookAppSecret(true);
          setFacebookAppSecretInput('');
        }
        if (facebookAccessTokenInput) {
          setHasFacebookAccessToken(true);
          setFacebookAccessTokenInput('');
        }
        if (zendeskApiTokenInput.trim()) {
          setHasZendeskApiToken(true);
          setZendeskApiTokenInput('');
        }
        if (zendeskWebhookSigningSecretInput.trim()) {
          setHasZendeskWebhookSigningSecret(true);
          setZendeskWebhookSigningSecretInput('');
        }
        if (zendeskSunCoSecretInput.trim()) {
          setHasZendeskSunCoSecret(true);
          setZendeskSunCoSecretInput('');
        }
        if (zendeskSunCoWebhookSecretInput.trim()) {
          setHasZendeskSunCoWebhookSecret(true);
          setZendeskSunCoWebhookSecretInput('');
        }
        if (appwriteApiKeyInput.trim()) {
          setHasAppwriteApiKey(true);
          setAppwriteApiKeyInput('');
        }
        if (cartesiaApiKeyInput.trim()) {
          setHasCartesiaApiKey(true);
          setCartesiaApiKeyInput('');
        }
        if (datadogApiKeyInput.trim()) {
          setHasDatadogApiKey(true);
          setDatadogApiKeyInput('');
        }
        if (data.appwriteEndpoint) setAppwriteEndpointInput(data.appwriteEndpoint);
        if (data.appwriteProjectId) setAppwriteProjectIdInput(data.appwriteProjectId);
        if (data.appwriteDatabaseId) setAppwriteDatabaseIdInput(data.appwriteDatabaseId);
        if (typeof data.hasAppwriteApiKey === 'boolean') setHasAppwriteApiKey(data.hasAppwriteApiKey);
        if (data.cloudSyncStatus) setCloudSyncStatusState(data.cloudSyncStatus);
        if (data.integrations?.facebookTokenUpdatedAt) {
          setFacebookTokenUpdatedAt(data.integrations.facebookTokenUpdatedAt);
        }
      } else {
        showToast(data.error || 'Failed to update integrations');
      }
    } catch (e) {
      showToast('Network error while saving integrations');
    } finally {
      setIsUpdatingIntegrations(false);
    }
  };

  const handleManualCloudSync = async () => {
    setIsRunningCloudSync(true);
    setCloudSyncResultBanner(null);
    try {
      const res = await fetch('/api/admin/cloud-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCloudSyncStatusState({
          appwriteConfigured: data.appwriteConfigured,
          ordersCount: data.ordersCount,
          sessionsCount: data.sessionsCount,
        });
        if (data.appwriteConfigured && data.appwriteSync?.ok) {
          const msg = `✅ Appwrite Sync সফল! ${data.appwriteSync.ordersSynced} Orders, ${data.appwriteSync.sessionsSynced} Sessions এবং Settings আপডেট হয়েছে।`;
          setCloudSyncResultBanner({ ok: true, text: msg });
          showToast(msg);
        } else if (!data.appwriteConfigured) {
          const msg = '⚠️ Appwrite কনফিগার করা নেই। নিচের Appwrite বক্সে Project ID, Database ID ও API Key দিয়ে Save করে আবার Sync চাপুন।';
          setCloudSyncResultBanner({ ok: false, text: msg });
          showToast(msg);
        } else {
          const msg = `⚠️ Sync আংশিক সম্পন্ন (${data.appwriteSync?.ordersSynced || 0} orders, ${data.appwriteSync?.sessionsSynced || 0} sessions)।`;
          setCloudSyncResultBanner({ ok: false, text: msg });
          showToast(msg);
        }
      } else {
        const msg = data.error || 'Cloud sync failed';
        setCloudSyncResultBanner({ ok: false, text: msg });
        showToast(msg);
      }
    } catch (err: any) {
      const msg = err?.message || 'Network error during cloud sync';
      setCloudSyncResultBanner({ ok: false, text: msg });
      showToast(msg);
    } finally {
      setIsRunningCloudSync(false);
    }
  };

  const handleTestEmail = async () => {
    setIsTestingEmail(true);
    try {
      const res = await fetch('/api/admin/email/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          resendApiKey: resendApiKeyInput.trim() || undefined,
          targetEmail: currentUser?.email || twoFactorEmail || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('✅ টেস্ট ইমেইল অনুমোদিত অ্যাডমিন ঠিকানায় পাঠানো হয়েছে!');
        setHasResendApiKey(true);
      } else {
        showToast(`❌ ইমেইল পাঠানোর ত্রুটি: ${data.error || data.message || 'Failed'}`);
      }
    } catch (err: any) {
      showToast(`❌ নেটওয়ার্ক ত্রুটি: ${err?.message || err}`);
    } finally {
      setIsTestingEmail(false);
    }
  };

  const handleSaveBotSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingBotSettings(true);
    try {
      const res = await fetch('/api/admin/bot-instructions', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          botInstructions: botToneInput,
          replyWordLimitPreset,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('✅ বটের কথা বলার টোন ও শব্দ-সীমা সফলভাবে ক্লাউডে সেভ হয়েছে!');
      } else {
        showToast(data.error || 'বট সেটিংস সেভ করতে সমস্যা হয়েছে');
      }
    } catch {
      showToast('নেটওয়ার্ক এরর: সেটিংস সেভ করা যায়নি');
    } finally {
      setIsSavingBotSettings(false);
    }
  };

  const handleTestBotSettings = async () => {
    if (!botTestQuery.trim()) return;
    setIsTestingBotSettings(true);
    setBotTestResult(null);
    try {
      const res = await fetch('/api/admin/bot-instructions/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          sampleQuery: botTestQuery.trim(),
          botInstructions: botToneInput,
          replyWordLimitPreset,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setBotTestResult({
          reply: data.reply,
          wordCount: data.wordCount,
          presetLabel: data.presetLabel,
        });
      } else {
        showToast(data.error || 'প্রিভিউ তৈরি করা যায়নি');
      }
    } catch {
      showToast('প্রিভিউ টেস্ট করতে নেটওয়ার্ক সমস্যা হয়েছে');
    } finally {
      setIsTestingBotSettings(false);
    }
  };

  const handleFetchFacebookLiveDetails = async () => {
    setIsCheckingFacebookLive(true);
    try {
      const res = await fetch('/api/admin/facebook/page-info', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFacebookLiveStats(data.page);
        setFacebookTokenError(null);
        showToast(`✅ ফেসবুক পেজ কানেকশন সক্রিয়! পেজ: ${data.page.name || 'Facebook Page'}`);
      } else {
        setFacebookTokenError(data.error || 'Connection failed');
        setFacebookLiveStats(null);
        showToast(`⚠️ ফেসবুক পেজ এরর: ${data.error || 'Connection failed'}`);
      }
    } catch (e) {
      showToast('ফেসবুক এপিআই টেস্ট ব্যর্থ হয়েছে।');
    } finally {
      setIsCheckingFacebookLive(false);
    }
  };

  const handleExchangeFacebookToken = async () => {
    setIsExchangingFacebookToken(true);
    try {
      const res = await fetch('/api/admin/facebook/exchange-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ inputToken: facebookAccessTokenInput }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setHasFacebookAccessToken(true);
        setFacebookAccessTokenInput('');
        setFacebookTokenError(null);
        if (data.facebookTokenUpdatedAt) setFacebookTokenUpdatedAt(data.facebookTokenUpdatedAt);
        showToast(`🎉 ${data.message || 'Permanent Token সফলভাবে কনভার্ট ও সেভ হয়েছে!'}`);
        handleFetchFacebookLiveDetails();
      } else {
        showToast(`⚠️ টোকেন কনভার্ট ব্যর্থ: ${data.error || 'Failed'}`);
      }
    } catch (e) {
      showToast('টোকেন কনভার্ট রিকোয়েস্টে সমস্যা হয়েছে।');
    } finally {
      setIsExchangingFacebookToken(false);
    }
  };

  const handleDisconnectMessengerWebhook = async () => {
    setIsDisconnectingMessenger(true);
    try {
      const res = await fetch('/api/admin/facebook/unsubscribe-webhook', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFacebookMessengerEnabled(false);
        showToast('✅ Messenger Webhook Meta থেকে আনসাবস্ক্রাইব করা হয়েছে');
      } else {
        showToast(`⚠️ আনসাবস্ক্রাইব করতে পারেনি: ${data.error || 'Failed'}`);
      }
    } catch {
      showToast('নেটওয়ার্ক এরর');
    } finally {
      setIsDisconnectingMessenger(false);
    }
  };

  const handleConnectFacebookPagesWithLogin = async () => {
    setIsConnectingFacebookPages(true);
    try {
      let fbUserAccessToken = '';
      try {
        const result = await signInWithPopup(fbConnectAuth, facebookPageConnectProvider);
        const credential = FacebookAuthProvider.credentialFromResult(result);
        fbUserAccessToken = credential?.accessToken || '';
      } catch (err: any) {
        if (err?.code === 'auth/account-exists-with-different-credential') {
          const pendingCred = FacebookAuthProvider.credentialFromError(err);
          fbUserAccessToken = (pendingCred as any)?.accessToken || '';
        } else if (err?.code === 'auth/popup-closed-by-user') {
          showToast('Facebook লগইন পপআপ বন্ধ করা হয়েছে।');
          return;
        } else if (err?.code === 'auth/popup-blocked') {
          showToast('ব্রাউজার পপআপ ব্লক করেছে! ব্রাউজার সেটিংসে পপআপ Allow করুন।');
          return;
        } else {
          showToast(`⚠️ Facebook লগইন এরর: ${err?.message || 'Failed'}`);
          return;
        }
      }

      if (!fbUserAccessToken) {
        showToast('⚠️ Facebook থেকে Access Token পাওয়া যায়নি।');
        return;
      }

      const res = await fetch('/api/admin/facebook/oauth-pages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ userAccessToken: fbUserAccessToken }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.fbUser?.name) setFacebookConnectedUserName(data.fbUser.name);
        if (Array.isArray(data.pages)) {
          setFacebookConnectedPages(data.pages);
          const primary = data.pages.find((p: any) => p.enabled) || data.pages[0];
          if (primary) {
            setFacebookPageIdInput(primary.id);
            setFacebookPageNameInput(primary.name);
            setHasFacebookAccessToken(true);
          }
        }
        showToast(`✅ ${data.message || 'Facebook পেজগুলো সফলভাবে সংযুক্ত হয়েছে!'}`);
      } else {
        showToast(`⚠️ পেজ কানেক্ট ব্যর্থ: ${data.error || 'Failed'}`);
      }
    } catch (e: any) {
      showToast(`Facebook পেজ কানেক্ট করতে সমস্যা হয়েছে: ${e?.message || 'Network error'}`);
    } finally {
      setIsConnectingFacebookPages(false);
    }
  };

  const handleToggleFacebookMessenger = async (nextEnabled: boolean, nextAutoReply?: boolean) => {
    setIsTogglingFacebookMessenger(true);
    try {
      const res = await fetch('/api/admin/facebook/toggle-messenger', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          enabled: nextEnabled,
          ...(nextAutoReply !== undefined ? { autoReplyEnabled: nextAutoReply } : {}),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFacebookMessengerEnabled(Boolean(data.facebookMessengerEnabled));
        setFacebookAutoReplyEnabled(Boolean(data.facebookAutoReplyEnabled));
        if (Array.isArray(data.pages)) setFacebookConnectedPages(data.pages);
        showToast(data.message || (nextEnabled ? '✅ Facebook মেসেজ সার্ভারে আসা চালু!' : '⏸️ Facebook মেসেজ আসা বন্ধ করা হয়েছে'));
      } else {
        showToast(`⚠️ আপডেট ব্যর্থ: ${data.error || 'Failed'}`);
      }
    } catch {
      showToast('নেটওয়ার্ক এরর');
    } finally {
      setIsTogglingFacebookMessenger(false);
    }
  };

  const handleToggleSingleFacebookPage = async (pageId: string, nextEnabled: boolean) => {
    setTogglingFbPageId(pageId);
    try {
      const res = await fetch(`/api/admin/facebook/pages/${encodeURIComponent(pageId)}/toggle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.page) {
        setFacebookConnectedPages((prev) =>
          prev.map((p) => (p.id === pageId ? { ...p, ...data.page } : p))
        );
        showToast(
          nextEnabled
            ? `✅ ${data.page.name} পেজ থেকে মেসেজ আসা চালু!`
            : `⏸️ ${data.page.name} পেজ থেকে মেসেজ আসা বন্ধ!`
        );
      } else {
        showToast(`⚠️ পেজ টগল ব্যর্থ: ${data.error || 'Failed'}`);
      }
    } catch {
      showToast('নেটওয়ার্ক এরর');
    } finally {
      setTogglingFbPageId(null);
    }
  };

  const handleToggleZendeskEnabled = async (nextEnabled: boolean) => {
    setIsTogglingZendesk(true);
    try {
      const res = await fetch('/api/admin/zendesk/toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setZendeskEnabled(Boolean(data.zendeskEnabled));
        showToast(
          data.message ||
            (nextEnabled
              ? '✅ Zendesk থেকে মেসেজ সার্ভারে আসা চালু করা হয়েছে!'
              : '⏸️ Zendesk থেকে মেসেজ সার্ভারে আসা বন্ধ করা হয়েছে!')
        );
      } else {
        showToast(`⚠️ Zendesk টগল ব্যর্থ: ${data.error || 'Failed'}`);
      }
    } catch {
      showToast('নেটওয়ার্ক এরর');
    } finally {
      setIsTogglingZendesk(false);
    }
  };

  const handleTestZendeskConnection = async () => {
    setIsTestingZendesk(true);
    setZendeskTestBanner(null);
    try {
      const res = await fetch('/api/admin/zendesk/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          zendeskSubdomain: zendeskSubdomain.trim(),
          zendeskEmail: zendeskEmail.trim(),
          zendeskApiToken: zendeskApiTokenInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setZendeskEnabled(true);
        setHasZendeskApiToken(true);
        if (zendeskApiTokenInput.trim()) setZendeskApiTokenInput('');
        if (data.user?.id) setZendeskBotUserId(String(data.user.id));
        setZendeskConnectedAt(new Date().toISOString());
        setZendeskTestBanner({ ok: true, text: data.message });
        showToast(`✅ ${data.message}`);
      } else {
        setZendeskTestBanner({ ok: false, text: data.error || 'Zendesk connection failed' });
        showToast(`❌ Zendesk Error: ${data.error || 'Failed'}`);
      }
    } catch (err: any) {
      setZendeskTestBanner({ ok: false, text: err?.message || 'Network error' });
      showToast('Zendesk কানেকশন টেস্ট ব্যর্থ হয়েছে');
    } finally {
      setIsTestingZendesk(false);
    }
  };

  const handleAutoProvisionZendeskWebhook = async () => {
    setIsProvisioningZendeskWebhook(true);
    setZendeskTestBanner(null);
    try {
      const res = await fetch('/api/admin/zendesk/create-webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          zendeskSubdomain: zendeskSubdomain.trim(),
          zendeskEmail: zendeskEmail.trim(),
          zendeskApiToken: zendeskApiTokenInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setZendeskEnabled(true);
        if (data.webhookId) setZendeskWebhookId(data.webhookId);
        if (data.hasSigningSecret) setHasZendeskWebhookSigningSecret(true);
        if (data.endpointUrl) setZendeskWebhookUrl(data.endpointUrl);
        setZendeskTestBanner({ ok: true, text: data.message });
        showToast(`🎉 ${data.message}`);
      } else {
        setZendeskTestBanner({ ok: false, text: data.error || 'Webhook provisioning failed' });
        showToast(`⚠️ ${data.error || 'Webhook তৈরি ব্যর্থ হয়েছে'}`);
      }
    } catch (err: any) {
      setZendeskTestBanner({ ok: false, text: err?.message || 'Network error' });
      showToast('Webhook তৈরি করতে নেটওয়ার্ক সমস্যা হয়েছে');
    } finally {
      setIsProvisioningZendeskWebhook(false);
    }
  };

  const handleCreateZendeskTestTicket = async () => {
    setIsCreatingZendeskTestTicket(true);
    try {
      const res = await fetch('/api/admin/zendesk/test-ticket', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setZendeskTestBanner({ ok: true, text: data.message });
        showToast(`🎫 ${data.message}`);
        handleFetchZendeskTickets();
      } else {
        setZendeskTestBanner({ ok: false, text: data.error || 'Test ticket failed' });
        showToast(`❌ ${data.error || 'Test ticket failed'}`);
      }
    } catch {
      showToast('Test ticket তৈরিতে নেটওয়ার্ক ত্রুটি');
    } finally {
      setIsCreatingZendeskTestTicket(false);
    }
  };

  const handleFetchZendeskTickets = async () => {
    setIsLoadingZendeskTickets(true);
    try {
      const res = await fetch('/api/admin/zendesk/tickets', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setZendeskTickets(data.tickets || []);
      } else {
        showToast(`⚠️ ${data.error || 'Failed to load Zendesk tickets'}`);
      }
    } catch {
      showToast('Zendesk টিকেট লোড করতে সমস্যা হয়েছে');
    } finally {
      setIsLoadingZendeskTickets(false);
    }
  };

  const handleTestSunCoConnection = async () => {
    setIsTestingSunCo(true);
    setSunCoTestBanner(null);
    try {
      const res = await fetch('/api/admin/zendesk/sunco/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          zendeskSunCoAppId: zendeskSunCoAppId.trim(),
          zendeskSunCoKeyId: zendeskSunCoKeyId.trim(),
          zendeskSunCoSecret: zendeskSunCoSecretInput.trim() || undefined,
          zendeskSubdomain: zendeskSubdomain.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setZendeskEnabled(true);
        setHasZendeskSunCoSecret(true);
        if (zendeskSunCoSecretInput.trim()) setZendeskSunCoSecretInput('');
        if (data.subdomain) setZendeskSubdomain(data.subdomain);
        if (Array.isArray(data.integrations)) setZendeskSunCoChannels(data.integrations);
        setZendeskSunCoConnectedAt(new Date().toISOString());
        setSunCoTestBanner({ ok: true, text: data.message });
        showToast(`✅ ${data.message}`);
      } else {
        setSunCoTestBanner({ ok: false, text: data.error || 'Zendesk Conversations test failed' });
        showToast(`❌ ${data.error || 'Connection failed'}`);
      }
    } catch (err: any) {
      setSunCoTestBanner({ ok: false, text: err?.message || 'Network error' });
      showToast('Zendesk Conversations টেস্ট ব্যর্থ হয়েছে');
    } finally {
      setIsTestingSunCo(false);
    }
  };

  const handleAutoProvisionSunCoWebhook = async () => {
    setIsProvisioningSunCoWebhook(true);
    setSunCoTestBanner(null);
    try {
      const res = await fetch('/api/admin/zendesk/sunco/create-webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          zendeskSunCoAppId: zendeskSunCoAppId.trim(),
          zendeskSunCoKeyId: zendeskSunCoKeyId.trim(),
          zendeskSunCoSecret: zendeskSunCoSecretInput.trim() || undefined,
          zendeskSubdomain: zendeskSubdomain.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setZendeskEnabled(true);
        if (data.integrationId) setZendeskSunCoIntegrationId(data.integrationId);
        if (data.webhookId) setZendeskSunCoWebhookId(data.webhookId);
        if (data.hasWebhookSecret) setHasZendeskSunCoWebhookSecret(true);
        if (data.targetUrl) setZendeskWebhookUrl(data.targetUrl);
        setSunCoTestBanner({ ok: true, text: data.message });
        showToast(`🎉 ${data.message}`);
      } else {
        setSunCoTestBanner({ ok: false, text: data.error || 'Webhook creation failed' });
        showToast(`⚠️ ${data.error || 'Webhook তৈরি ব্যর্থ হয়েছে'}`);
      }
    } catch (err: any) {
      setSunCoTestBanner({ ok: false, text: err?.message || 'Network error' });
      showToast('Conversations Webhook তৈরি করতে নেটওয়ার্ক ত্রুটি হয়েছে');
    } finally {
      setIsProvisioningSunCoWebhook(false);
    }
  };

  const generateClientBearerSecret = () => {
    const arr = new Uint8Array(24);
    crypto.getRandomValues(arr);
    const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    setZendeskWebhookBearerToken(hex);
    showToast('নতুন Webhook Bearer Token জেনারেট হয়েছে — Save বাটন চাপুন!');
  };

  const handleDetectTelegramChats = async () => {
    setIsDetectingTelegram(true);
    try {
      const res = await fetch('/api/admin/telegram/detect-chats', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          botToken: telegramBotTokenInput || undefined,
        }),
      });
      const data = await res.json();
      if (data.success && data.chats && data.chats.length > 0) {
        setDetectedChats(data.chats);
        showToast(`✅ ${data.chats.length}টি চ্যাট / গ্রুপ পাওয়া গেছে! নিচে ক্লিক করে চয়েস করুন।`);
      } else {
        showToast(data.error || 'কোনো চ্যাট পাওয়া যায়নি। টেলিগ্রাম গ্রুপে বা বটে যেকোনো একটি মেসেজ পাঠিয়ে আবার ক্লিক করুন।');
      }
    } catch (e) {
      showToast('টেলিগ্রাম চ্যাট ডিটেক্ট করতে সমস্যা হয়েছে');
    } finally {
      setIsDetectingTelegram(false);
    }
  };

  const handleTestTelegram = async () => {
    setIsTestingTelegram(true);
    try {
      const res = await fetch('/api/admin/telegram/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          botToken: telegramBotTokenInput || undefined,
          chatId: telegramChatId || undefined,
          groupType: 'support',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.savedChatId && data.savedChatId !== telegramChatId) {
          setTelegramChatId(data.savedChatId);
        }
        showToast(data.message || '✅ Test notification sent! Check your Telegram on your phone.');
      } else {
        showToast(data.error || 'Failed to send Telegram test message');
      }
    } catch (e) {
      showToast('Connection error sending test alert');
    } finally {
      setIsTestingTelegram(false);
    }
  };

  const handleTestOrderTelegram = async () => {
    setIsTestingOrderTelegram(true);
    try {
      const res = await fetch('/api/admin/telegram/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          botToken: telegramBotTokenInput || undefined,
          chatId: telegramOrderChatId || undefined,
          groupType: 'order',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('✅ Order & Stock group test alert sent to Telegram!');
      } else {
        showToast(data.error || 'Failed to send Order group test alert');
      }
    } catch (e) {
      showToast('Connection error sending test alert');
    } finally {
      setIsTestingOrderTelegram(false);
    }
  };

  const handleTestLogisticsTelegram = async () => {
    setIsTestingLogisticsTelegram(true);
    try {
      const res = await fetch('/api/admin/telegram/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          botToken: telegramBotTokenInput || undefined,
          chatId: telegramLogisticsChatId || undefined,
          groupType: 'logistics',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('✅ Logistics & Courier group test alert sent to Telegram!');
      } else {
        showToast(data.error || 'Failed to send Logistics group test alert');
      }
    } catch (e) {
      showToast('Connection error sending test alert');
    } finally {
      setIsTestingLogisticsTelegram(false);
    }
  };

  const handleOpenMonthlyStockModal = () => {
    const draft: Record<string, { stockQuantity: number; lowStockThreshold: number; colorVariants?: Record<string, number> }> = {};
    for (const p of products) {
      const vars = p.colorVariants ? { ...p.colorVariants } : undefined;
      const actualQty = typeof p.stockQuantity === 'number' ? p.stockQuantity : (typeof p.stock === 'number' ? p.stock : 0);
      draft[p.id] = {
        stockQuantity: actualQty,
        lowStockThreshold: typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 3,
        colorVariants: vars,
      };
    }
    setMonthlyStockDraft(draft);
    setShowMonthlyStockModal(true);
  };

  const handleSaveBulkStock = async () => {
    setIsSavingBulkStock(true);
    try {
      const updates = Object.entries(monthlyStockDraft).map(([id, val]) => {
        let total = 0;
        if (val.colorVariants) {
          for (const vQty of Object.values(val.colorVariants)) {
            total += Number(vQty) || 0;
          }
        } else {
          total = Number(val.stockQuantity);
        }
        return {
          id,
          stockQuantity: total,
          lowStockThreshold: Number(val.lowStockThreshold),
          colorVariants: val.colorVariants,
        };
      });

      const res = await fetch('/api/admin/products/bulk-stock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ updates }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setProducts(data.products);
        setShowMonthlyStockModal(false);
        showToast('✅ মাসিক স্টক ও কালার ভ্যারিয়েন্ট সফলভাবে সেভ হয়েছে!');
      } else {
        showToast(data.error || 'স্টক আপডেট ব্যর্থ হয়েছে');
      }
    } catch (e) {
      showToast('নেটওয়ার্ক সমস্যার কারণে স্টক আপডেট করা যায়নি');
    } finally {
      setIsSavingBulkStock(false);
    }
  };

  const handleQuickUpdateSingleStock = async (productId: string, quantity: number) => {
    try {
      const res = await fetch(`/api/admin/products/${productId}/stock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ stockQuantity: quantity }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setProducts(data.products);
        showToast('✅ প্রোডাক্ট স্টক আপডেট সম্পন্ন!');
      } else {
        showToast(data.error || 'স্টক আপডেট ব্যর্থ হয়েছে');
      }
    } catch (e) {
      showToast('নেটওয়ার্ক সমস্যা');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
    } catch {}
    try {
      await signOut(auth);
    } catch {}
    setAuthToken(null);
    setSessionExpiresAt(null);
    setCurrentUser(null);
    setSelectedSessionId(null);
    setRequiresOtp(false);
    setOtpInput('');
  };

  // Password Change
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassFeedback(null);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ currentPassword: currentPass, newPassword: newPass }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.token) setAuthToken(data.token);
        if (typeof data.sessionExpiresAt === 'number') setSessionExpiresAt(data.sessionExpiresAt);
        setPassFeedback({ success: 'Admin password changed successfully!' });
        setCurrentPass('');
        setNewPass('');
      } else {
        setPassFeedback({ error: data.error || 'Password update failed' });
      }
    } catch (err) {
      setPassFeedback({ error: 'Connection error' });
    }
  };

  // Scroll helper for Admin Chat Feed
  const scrollToAdminChatBottom = (smooth = true) => {
    if (adminChatFeedRef.current) {
      adminChatFeedRef.current.scrollTo({
        top: adminChatFeedRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
  };

  useEffect(() => {
    if (selectedSessionId && activeTab === 'inbox') {
      scrollToAdminChatBottom(true);
      const timer = setTimeout(() => scrollToAdminChatBottom(true), 200);
      return () => clearTimeout(timer);
    }
  }, [selectedSessionId, sessions[selectedSessionId || '']?.messages?.length, activeTab]);

  // Steadfast booking from custom modal
  const handleConfirmSteadfastBooking = async () => {
    if (!steadfastModalSessionId) return;
    setIsSendingSteadfast(true);
    try {
      const res = await fetch('/api/admin/steadfast/send-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          sessionId: steadfastModalSessionId,
          codAmount: steadfastModalCod || '790',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('✅ Order successfully booked in Steadfast Courier!');
        setSteadfastModalSessionId(null);
        loadAdminState(authToken, false, true);
      } else {
        showToast(data.error || 'Failed to send to Steadfast');
      }
    } catch (err) {
      showToast('Network Error sending to Steadfast');
    } finally {
      setIsSendingSteadfast(false);
    }
  };

  // Admin Reply to Customer in Real-time
  const handleSendAdminReply = async () => {
    if (!selectedSessionId || !adminReplyText.trim() || isSendingReply) return;
    setIsSendingReply(true);

    try {
      const res = await fetch(`/api/admin/chats/${selectedSessionId}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ text: adminReplyText }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAdminReplyText('');
        loadAdminState();
        showToast('Admin reply sent directly to customer widget!');
        setTimeout(() => scrollToAdminChatBottom(true), 150);
      }
    } catch (err) {
      showToast('Failed to send reply');
    } finally {
      setIsSendingReply(false);
    }
  };

  // Toggle AI vs Admin Takeover
  const handleToggleTakeover = async (sessionId: string, newMode: 'ai' | 'admin_takeover') => {
    try {
      const res = await fetch(`/api/admin/chats/${sessionId}/mode`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ mode: newMode }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.session) {
          setSessions((prev) => ({ ...prev, [sessionId]: data.session }));
        }
        loadAdminState();
        showToast(
          newMode === 'admin_takeover'
            ? '🛡️ AI Mode OFF (Admin Handover)'
            : '🤖 AI Mode ON for this chat only!'
        );
      }
    } catch (err) {
      showToast('Failed to change chat mode');
    }
  };

  const handleAssignSession = async (sessionId: string, member: TeamMember | null) => {
    try {
      const res = await fetch(`/api/admin/sessions/${sessionId}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          assignedAdminEmail: member?.email || '',
          assignedAdminName: member?.name || '',
        }),
      });
      const data = await res.json();
      if (data.success) {
        loadAdminState();
        showToast(`✅ Chat assigned to ${member?.name || 'Unassigned'}`);
      } else {
        showToast('❌ Failed to assign chat');
      }
    } catch (err) {
      showToast('❌ Failed to assign chat');
    }
  };

  // Trigger Crawler
  const handleStartCrawl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crawlUrl.trim() || isCrawling) return;
    setIsCrawling(true);

    try {
      const isSitemap = crawlUrl.toLowerCase().includes('sitemap');
      const endpoint = isSitemap ? '/api/admin/crawler/sitemap' : '/api/admin/crawler/start';
      const body = isSitemap ? JSON.stringify({ sitemapUrl: crawlUrl }) : JSON.stringify({ url: crawlUrl });

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.crawledPages) setCrawledPages(data.crawledPages);
        if (Array.isArray(data.products) && data.products.length > 0) setProducts(data.products);
        showToast(data.message || `Indexed and synced to database successfully!`);
        if (data.crawledPages) saveLocalKnowledgeBackup({ crawledPages: data.crawledPages });
        setCrawlUrl('https://giftghorbd.com/api/sitemaps.xml');
      } else {
        showToast(data.error || 'Crawling failed');
      }
    } catch (err) {
      showToast('Crawling failed');
    } finally {
      setIsCrawling(false);
    }
  };

  // Delete Crawled Page
  const handleDeleteCrawledPage = async (id: string) => {
    setConfirmDeleteCrawledId(null);
    try {
      const res = await fetch(`/api/admin/crawled-pages/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCrawledPages(data.crawledPages);
        showToast('Indexed page removed');
        saveLocalKnowledgeBackup({ crawledPages: data.crawledPages });
      } else {
        showToast('Failed to delete crawled page');
      }
    } catch (e) {
      showToast('Error deleting crawled page');
    }
  };

  // Trigger File Upload Knowledge
  const handleDeleteUploadedFile = async (id: string) => {
    setConfirmDeleteFileId(null);
    try {
      const res = await fetch(`/api/admin/uploaded-files/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUploadedFiles(data.uploadedFiles);
        showToast('File deleted successfully');
        saveLocalKnowledgeBackup({ uploadedFiles: data.uploadedFiles });
      } else {
        showToast('Error deleting file');
      }
    } catch (e) {
      showToast('Error deleting file');
    }
  };

  const handleAddFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFaqQuestion.trim() || !newFaqAnswer.trim()) return;
    setIsAddingFaq(true);
    try {
      const res = await fetch('/api/admin/faqs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ question: newFaqQuestion, answer: newFaqAnswer, category: newFaqCategory }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFaqs(data.faqs);
        showToast('FAQ added and saved successfully!');
        setNewFaqQuestion('');
        setNewFaqAnswer('');
        saveLocalKnowledgeBackup({ faqs: data.faqs });
      } else {
        showToast('Failed to save FAQ');
      }
    } catch (e) {
      showToast('Error adding FAQ');
    } finally {
      setIsAddingFaq(false);
    }
  };

  const handleDeleteFaq = async (id: string) => {
    setConfirmDeleteFaqId(null);
    try {
      const res = await fetch(`/api/admin/faqs/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFaqs(data.faqs);
        showToast('FAQ deleted successfully');
        saveLocalKnowledgeBackup({ faqs: data.faqs });
      } else {
        showToast('Error deleting FAQ');
      }
    } catch (e) {
      showToast('Error deleting FAQ');
    }
  };

  const handleUploadKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading) return;
    if (!uploadRawText.trim() && !uploadFileName.trim()) {
      showToast('Please select a file or provide text content');
      return;
    }
    setIsUploading(true);

    const name = uploadFileName.trim() || `giftghor_source_${Date.now()}.${uploadFileType}`;
    try {
      const res = await fetch('/api/admin/upload-knowledge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          fileName: name,
          fileType: uploadFileType,
          rawContent: uploadRawText,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUploadedFiles(data.uploadedFiles);
        setUploadFileName('');
        setUploadRawText('');
        showToast(`Knowledge source added: ${name}`);
        saveLocalKnowledgeBackup({ uploadedFiles: data.uploadedFiles });
      } else {
        showToast('Upload failed');
      }
    } catch (err) {
      showToast('Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  // Export Knowledge & System Backup to downloadable JSON
  const handleExportBackup = async () => {
    try {
      const res = await fetch('/api/admin/backup/export', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `giftghor_knowledge_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Knowledge backup file downloaded successfully!');
    } catch (e) {
      showToast('Failed to export backup');
    }
  };

  // Import / Restore Backup JSON File to Server
  const handleImportBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        setPendingBackupRestore(parsed);
      } catch {
        showToast('Invalid backup file format');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImportBackup = async () => {
    if (!pendingBackupRestore) return;
    const parsed = pendingBackupRestore;
    setPendingBackupRestore(null);
    try {
      const res = await fetch('/api/admin/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFaqs(data.faqs || []);
        setUploadedFiles(data.uploadedFiles || []);
        setCrawledPages(data.crawledPages || []);
        if (data.deliveryPolicy) setDeliveryPolicy(data.deliveryPolicy);
        if (data.branding) setBranding(data.branding);
        setLocalBackupAvailable(null);
        showToast('Knowledge base successfully restored and saved to server!');
        saveLocalKnowledgeBackup({
          faqs: data.faqs,
          uploadedFiles: data.uploadedFiles,
          crawledPages: data.crawledPages,
          deliveryPolicy: data.deliveryPolicy,
        });
      } else {
        showToast('Failed to restore backup');
      }
    } catch {
      showToast('Failed to restore backup');
    }
  };

  // Restore local browser backup to server
  const handleRestoreLocalBackup = async () => {
    if (!localBackupAvailable) return;
    try {
      const res = await fetch('/api/admin/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify(localBackupAvailable),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFaqs(data.faqs || []);
        setUploadedFiles(data.uploadedFiles || []);
        setCrawledPages(data.crawledPages || []);
        if (data.deliveryPolicy) setDeliveryPolicy(data.deliveryPolicy);
        setLocalBackupAvailable(null);
        showToast('Browser backup successfully restored to server!');
      } else {
        showToast('Failed to restore local backup');
      }
    } catch (e) {
      showToast('Error restoring local backup');
    }
  };

  // Sync & Re-train Context for Gemini
  const handleSyncAndRetrain = async () => {
    setIsSyncing(true);
    setSyncFeedback(null);
    try {
      const res = await fetch('/api/admin/sync-and-train', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSyncFeedback(
          `Successfully compiled ${data.sourcesCount} knowledge sources into Gemini System Context (v${data.trainingVersion})`
        );
        showToast('Gemini Knowledge Synced & Re-trained!');
        loadAdminState();
      }
    } catch (err) {
      setSyncFeedback('Sync failed. Please check network connection.');
    } finally {
      setIsSyncing(false);
    }
  };

  // Save Delivery Policy
  const handleSaveDeliveryPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryPolicy) return;
    try {
      const res = await fetch('/api/admin/delivery-policy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(deliveryPolicy),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDeliveryPolicy(data.deliveryPolicy);
        showToast('Delivery rules & notices updated!');
        saveLocalKnowledgeBackup({ deliveryPolicy: data.deliveryPolicy });
      } else {
        showToast('Failed to update delivery policy');
      }
    } catch (err) {
      showToast('Failed to update delivery policy');
    }
  };

  // Save Branding
  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branding) return;
    try {
      const res = await fetch('/api/admin/branding', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(branding),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setBranding(data.branding);
        showToast('Branding settings saved!');
      } else {
        showToast('Failed to save branding');
      }
    } catch (err) {
      showToast('Failed to save branding');
    }
  };

  // -------------------------------------------------------------
  // VIEW: Protected Login Screen (with 2-Step Verification OTP)
  // -------------------------------------------------------------
  if (!authToken) {
    if (isCheckingSession) {
      return (
        <div className="min-h-screen bg-[#F9FAFB] flex flex-col justify-center items-center p-4 console-shell text-[#111827]">
          <div className="w-full max-w-sm bg-white rounded-xl border border-[#E5E7EB] p-8 flex flex-col items-center gap-3">
            <RefreshCw className="w-5 h-5 animate-spin text-[#0F0F10]" />
            <p className="text-xs text-[#6B7280]">Verifying secure session...</p>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-[#F9FAFB] flex flex-col justify-center items-center p-4 console-shell text-[#111827]">
        <div className="w-full max-w-md bg-white rounded-xl border border-[#E5E7EB] p-8">
          <div className="flex flex-col items-center text-center mb-8">
            <div className="flex items-center justify-center gap-[3px] mb-4" aria-hidden="true">
              <span className="w-[4px] h-6 bg-[#0F0F10] inline-block" />
              <span className="w-[4px] h-6 bg-[#0F0F10] inline-block" />
            </div>
            <h1 className="text-[20px] font-semibold text-[#0F0F10] tracking-[-0.02em]">
              Gift Ghor Studio
            </h1>
          </div>

          {requiresOtp ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center text-center">
                <div className="w-10 h-10 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-[#0F0F10] flex items-center justify-center mb-3">
                  <Smartphone className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold text-[#0F0F10] tracking-tight">
                  মোবাইল সিকিউরিটি ভেরিফিকেশন
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  2-Step Mobile Verification
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#374151] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[#6B7280] font-medium">Status</span>
                  <span className="inline-flex items-center gap-1.5 text-[#10B981] font-medium text-[11px]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                    2FA Active
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB]">
                  <span className="text-[#6B7280] font-medium">Mobile</span>
                  <span className="font-mono font-semibold text-[#111827] text-xs tabular-nums">
                    {otpTargetMobile || 'Registered Mobile'}
                  </span>
                </div>
                {otpTargetEmail && (
                  <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                    <span>Backup Email</span>
                    <span className="font-mono text-[#111827]">{otpTargetEmail}</span>
                  </div>
                )}
              </div>

              <p className="text-xs text-[#6B7280] leading-relaxed text-center">
                আপনার মোবাইলে পাঠানো ৬-সংখ্যার কোডটি লিখুন:
              </p>

              {otpError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{otpError}</span>
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <input
                    type="text"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                    required
                    autoFocus
                    placeholder="••••••"
                    className="w-full text-center text-2xl font-mono tracking-[0.35em] font-semibold bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-4 py-3 focus:outline-none focus:border-[#0F0F10] focus:bg-white text-[#0F0F10] transition-colors"
                  />
                  <div id="firebase-recaptcha-container" />
                </div>

                <button
                  type="submit"
                  disabled={isVerifyingOtp || otpInput.length < 6}
                  className="w-full py-2.5 rounded-lg font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer text-xs"
                >
                  {isVerifyingOtp ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>যাচাই করে প্রবেশ করুন</span>
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    disabled={isResendingOtp}
                    onClick={handleResendOtp}
                    className="text-[#111827] hover:underline font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {isResendingOtp ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Smartphone className="w-3 h-3" />}
                    <span>কোড পুনরায় পাঠান</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRequiresOtp(false);
                      setOtpInput('');
                      setOtpError('');
                    }}
                    className="text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  >
                    অন্য অ্যাকাউন্ট
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <>
              {sessionExpiredNotice && !loginError && (
                <div className="mb-5 p-3.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-xs flex items-start gap-2 leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="font-medium">{sessionExpiredNotice}</span>
                </div>
              )}

              {loginError && (
                <div className="mb-5 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs flex flex-col gap-2 leading-relaxed">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-medium">{loginError}</span>
                  </div>
                  {loginError.includes('Authorized Domains') && (
                    <div className="mt-1 pt-2 border-t border-[#FECACA] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px]">
                      <a
                        href="https://console.firebase.google.com/project/watchful-balm-dtgzl/authentication/settings"
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#2563EB] hover:underline font-medium inline-flex items-center gap-1"
                      >
                        Firebase Console Domains <ExternalLink className="w-3 h-3" />
                      </a>
                      <span className="text-[#6B7280] font-mono text-[10px]">({window.location.hostname})</span>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-4">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isGoogleSigningIn}
                  className="w-full py-2.5 px-4 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#111827] text-xs font-medium transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                >
                  {isGoogleSigningIn ? (
                    <RefreshCw className="w-4 h-4 animate-spin text-[#111827]" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                  )}
                  <span>Sign in with Google</span>
                </button>

                {claimSuccess && (
                  <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] text-xs">
                    {claimSuccess}
                  </div>
                )}

                {needsInitialPasswordClaim && (
                  <div className="p-3.5 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#111827]">
                        First-time password setup required for password login
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowClaimForm(!showClaimForm)}
                        className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                      >
                        {showClaimForm ? 'Close' : 'Set Password'}
                      </button>
                    </div>
                    {showClaimForm && (
                      <form onSubmit={handleClaimInitialPassword} className="space-y-2.5 pt-2 border-t border-[#E5E7EB]">
                        {claimError && (
                          <p className="text-xs text-[#DC2626]">{claimError}</p>
                        )}
                        <input
                          type="email"
                          value={claimEmail}
                          onChange={(e) => setClaimEmail(e.target.value)}
                          required
                          placeholder="Master owner email"
                          className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 focus:outline-none focus:border-[#0F0F10]"
                        />
                        <input
                          type="password"
                          value={claimPassword}
                          onChange={(e) => setClaimPassword(e.target.value)}
                          required
                          minLength={10}
                          placeholder="New strong password (min 10 chars)"
                          className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 focus:outline-none focus:border-[#0F0F10]"
                        />
                        <input
                          type="password"
                          value={claimConfirmPassword}
                          onChange={(e) => setClaimConfirmPassword(e.target.value)}
                          required
                          minLength={10}
                          placeholder="Confirm password"
                          className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 focus:outline-none focus:border-[#0F0F10]"
                        />
                        <button
                          type="submit"
                          disabled={isClaimingPassword}
                          className="w-full py-2 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] disabled:opacity-50 cursor-pointer"
                        >
                          {isClaimingPassword ? 'Saving...' : 'Claim Owner Password'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => setShowPasswordFallback(!showPasswordFallback)}
                    className="text-xs text-[#6B7280] hover:text-[#111827] transition-colors cursor-pointer font-medium"
                  >
                    {showPasswordFallback ? 'Hide password login' : 'Sign in with password'}
                  </button>
                </div>

                {showPasswordFallback && (
                  <form onSubmit={handleLogin} className="space-y-3.5 pt-3 border-t border-[#E5E7EB]">
                    <div>
                      <label className="block text-xs font-medium text-[#374151] mb-1">
                        Username or Email
                      </label>
                      <input
                        type="text"
                        value={loginUsername}
                        onChange={(e) => setLoginUsername(e.target.value)}
                        required
                        className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#0F0F10] focus:bg-white text-[#111827]"
                        placeholder="admin@giftghorbd.com"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#374151] mb-1">
                        Password
                      </label>
                      <input
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                        className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#0F0F10] focus:bg-white text-[#111827]"
                        placeholder="Enter password"
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(loginUsername.includes('@') ? loginUsername : '');
                          setResetEmailSuccess('');
                          setResetEmailError('');
                          setShowForgotPasswordModal(true);
                        }}
                        className="text-[#6B7280] hover:text-[#111827] font-medium cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoggingIn}
                      className="w-full py-2.5 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      {isLoggingIn ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      <span>Sign in</span>
                    </button>
                  </form>
                )}
              </div>
            </>
          )}

          {showForgotPasswordModal && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 animate-fade-in">
              <div className="bg-white rounded-xl max-w-md w-full p-6 border border-[#E5E7EB] space-y-4">
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <span className="font-semibold text-sm text-[#0F0F10]">Reset Password</span>
                  <button
                    onClick={() => setShowForgotPasswordModal(false)}
                    className="text-[#6B7280] hover:text-[#111827] p-1 rounded-lg cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs text-[#6B7280] leading-relaxed">
                  আপনার অনুমোদিত ইমেইল লিখুন। পাসওয়ার্ড রিসেট লিংক পাঠানো হবে।
                </p>

                {resetEmailSuccess && (
                  <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] text-xs leading-relaxed">
                    {resetEmailSuccess}
                  </div>
                )}

                {resetEmailError && (
                  <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{resetEmailError}</span>
                  </div>
                )}

                <form onSubmit={handleSendPasswordReset} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="admin@giftghorbd.com"
                      required
                      autoFocus
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#0F0F10] focus:bg-white text-[#111827]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowForgotPasswordModal(false)}
                      className="px-4 py-2 rounded-lg text-xs font-medium text-[#6B7280] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSendingResetEmail}
                      className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isSendingResetEmail ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Send Link</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          <div className="mt-6 pt-5 border-t border-[#E5E7EB] flex items-center justify-between text-xs text-[#6B7280]">
            <span className="font-mono text-[11px]">giftghorbd.com</span>
            <button
              onClick={onGoToStorefront}
              className="text-[#111827] hover:underline font-medium flex items-center gap-1 cursor-pointer"
            >
              Storefront <ExternalLink className="w-3 h-3 text-[#6B7280]" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW: Authenticated Admin Dashboard
  // -------------------------------------------------------------
  const sessionList = (Object.values(sessions) as ChatSession[]).sort(
    (a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime()
  );
  const filteredSessionList = sessionList.filter((sess) => {
    const lastMsg = sess.messages[sess.messages.length - 1];
    const hasOrder = Boolean(sess.orderExtracted && sess.orderExtracted.customerPhone);
    const isZendesk = Boolean(sess.source === 'zendesk' || sess.id.startsWith('zd_') || sess.id.startsWith('sc_'));

    if (inboxFilter === 'ai_active' && sess.mode !== 'ai') return false;
    if (inboxFilter === 'unreplied' && !(lastMsg?.sender === 'user' && sess.pendingUnrepliedSince)) return false;
    if (inboxFilter === 'attention' && !sess.needsAttention) return false;
    if (inboxFilter === 'zendesk' && !isZendesk) return false;
    if (inboxFilter === 'leads' && !hasOrder) return false;

    if (inboxSearchQuery.trim()) {
      const q = inboxSearchQuery.toLowerCase();
      const matchName = (sess.customerName || '').toLowerCase().includes(q);
      const matchPhone = (sess.customerPhone || sess.orderExtracted?.customerPhone || '').toLowerCase().includes(q);
      const matchId = sess.id.toLowerCase().includes(q);
      const matchLastMsg = (lastMsg?.text || '').toLowerCase().includes(q);
      if (!matchName && !matchPhone && !matchId && !matchLastMsg) return false;
    }
    return true;
  });
  const currentSession = selectedSessionId ? sessions[selectedSessionId] : null;

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full bg-white flex flex-col console-shell text-[#111827] overflow-hidden">
      {/* Console Global Header */}
      <header className={`bg-white border-b border-[#E5E7EB] shrink-0 z-30 h-auto md:h-14 px-3.5 md:px-5 py-2.5 md:py-0 ${activeTab === "inbox" && selectedSessionId ? "hidden md:flex" : "flex"} flex-col md:flex-row items-start md:items-center justify-between gap-2.5 md:gap-6`}>
        <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed((prev) => !prev)}
              title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden md:flex w-8 h-8 rounded-lg items-center justify-center text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
            >
              {isSidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
            <div className="flex items-center gap-[3px] shrink-0" aria-hidden="true">
              <span className="w-[3px] h-4 bg-[#0F0F10] inline-block" />
              <span className="w-[3px] h-4 bg-[#0F0F10] inline-block" />
            </div>
            <div className="min-w-0">
              <h1 className="font-semibold text-[15px] text-[#0F0F10] tracking-[-0.02em] whitespace-nowrap">
                Gift Ghor Studio
              </h1>
            </div>
          </div>

          <button
            onClick={handleLogout}
            title="Logout"
            className="md:hidden p-2 rounded-lg text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* Center Global Search */}
        <div className="hidden md:flex flex-1 max-w-md relative">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={inboxSearchQuery}
            onChange={(e) => {
              setInboxSearchQuery(e.target.value);
              if (e.target.value.trim() && activeTab !== 'inbox') {
                setActiveTab('inbox');
              }
            }}
            placeholder="Search customer, phone, or session..."
            className="w-full h-9 pl-9 pr-8 text-xs bg-[#F9FAFB] border border-[#E5E7EB] focus:bg-white focus:border-[#0F0F10] rounded-lg text-[#111827] placeholder-[#6B7280] focus:outline-none transition-colors"
          />
          {inboxSearchQuery && (
            <button
              type="button"
              onClick={() => setInboxSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right Global Actions */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end shrink-0">
          {(isSuperAdmin || currentUser?.permissions?.canManageKnowledge) && (
            <button
              onClick={handleSyncAndRetrain}
              disabled={isSyncing}
              className="h-8 px-3 rounded-lg text-xs font-medium border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F3F4F6] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#6B7280] ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync AI'}</span>
            </button>
          )}

          <button
            onClick={onGoToStorefront}
            className="h-8 px-3 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>Store Chat</span>
            <ExternalLink className="w-3.5 h-3.5 text-white" />
          </button>

          {currentUser && (
            <div className="hidden lg:flex items-center gap-2 pl-2 border-l border-[#E5E7EB] text-xs text-[#6B7280] whitespace-nowrap">
              <span className="font-medium text-[#111827] max-w-[120px] truncate">{currentUser.name}</span>
              <span className="text-[#E5E7EB]" aria-hidden="true">·</span>
              <span className="text-[11px] text-[#6B7280] capitalize">{currentUser.role}</span>
            </div>
          )}

          <button
            onClick={handleLogout}
            title="Logout"
            className="hidden md:flex w-8 h-8 rounded-lg items-center justify-center text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0 w-full">
        {/* Console Collapsible Sidebar */}
        <aside className={`w-full ${isSidebarCollapsed ? 'md:w-[68px]' : 'md:w-60'} bg-[#F9FAFB] border-b md:border-b-0 md:border-r border-[#E5E7EB] p-2.5 ${activeTab === "inbox" && selectedSessionId ? "hidden md:flex" : "flex"} flex-row md:flex-col overflow-x-auto md:overflow-y-auto shrink-0 justify-start md:justify-between gap-2 md:gap-0 scrollbar-hide transition-all duration-200`}>
          <div className="flex flex-row md:flex-col space-x-1 md:space-x-0 md:space-y-0.5 w-full shrink-0">
            {!isSidebarCollapsed && (
              <div className="hidden md:block text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] px-3 pt-1 pb-1.5">
                Operations
              </div>
            )}

            {(isSuperAdmin || currentUser?.permissions?.canChat || !currentUser) && (
              <button
                onClick={() => setActiveTab('inbox')}
                title="Live Inbox"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'justify-between px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'inbox'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  {!isSidebarCollapsed && <span>Live Inbox</span>}
                </div>
                {!isSidebarCollapsed && stats && stats.unreadSessions > 0 && (
                  <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-medium tabular-nums ${
                    activeTab === 'inbox' ? 'bg-white text-[#0F0F10]' : 'bg-white text-[#111827] border border-[#E5E7EB]'
                  }`}>
                    {stats.unreadSessions}
                  </span>
                )}
              </button>
            )}

            {(isSuperAdmin || currentUser?.permissions?.canManageOrders || !currentUser) && (
              <button
                onClick={() => setActiveTab('orders')}
                title="Orders & Leads"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'justify-between px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'orders'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  {!isSidebarCollapsed && <span>Orders & Leads</span>}
                </div>
              </button>
            )}

            {!isSidebarCollapsed && (
              <div className="hidden md:block text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] px-3 pt-4 pb-1.5">
                Store & AI
              </div>
            )}

            {(isSuperAdmin || currentUser?.permissions?.canManageProducts) && (
              <button
                onClick={() => setActiveTab('products')}
                title={`Products (${products.length})`}
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'justify-between px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'products'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Package className="w-4 h-4 shrink-0" />
                  {!isSidebarCollapsed && <span>Products</span>}
                </div>
                {!isSidebarCollapsed && (
                  <span className={`text-[11px] font-mono tabular-nums ${activeTab === 'products' ? 'text-[#D1D5DB]' : 'text-[#6B7280]'}`}>
                    {products.length}
                  </span>
                )}
              </button>
            )}

            {(isSuperAdmin || currentUser?.permissions?.canManageKnowledge) && (
              <button
                onClick={() => setActiveTab('ai-assistant')}
                title="AI Partner"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'ai-assistant'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>AI Partner</span>}
              </button>
            )}

            {(isSuperAdmin || currentUser?.permissions?.canManageKnowledge) && (
              <button
                onClick={() => setActiveTab('knowledge')}
                title="Knowledge Base"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'knowledge'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>Knowledge Base</span>}
              </button>
            )}

            {(isSuperAdmin || currentUser?.permissions?.canManageKnowledge) && (
              <button
                onClick={() => setActiveTab('bot-settings')}
                title="Bot Tone & Length"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'bot-settings'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <Sliders className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>Bot Tone & Length</span>}
              </button>
            )}

            {!isSidebarCollapsed && (
              <div className="hidden md:block text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] px-3 pt-4 pb-1.5">
                Growth & Brand
              </div>
            )}

            {(isSuperAdmin || currentUser?.permissions?.canManageOrders) && (
              <button
                onClick={() => setActiveTab('insights')}
                title="Insights & Analytics"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'insights'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <TrendingUp className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>Insights & Analytics</span>}
              </button>
            )}

            {isSuperAdmin && (
              <button
                onClick={() => setActiveTab('delivery')}
                title="Delivery & Policies"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'delivery'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <Sliders className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>Delivery & Policies</span>}
              </button>
            )}

            {isSuperAdmin && (
              <button
                onClick={() => setActiveTab('branding')}
                title="Widget Branding"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'branding'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <Palette className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>Widget Branding</span>}
              </button>
            )}

            {isSuperAdmin && !isSidebarCollapsed && (
              <div className="hidden md:block text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] px-3 pt-4 pb-1.5">
                System
              </div>
            )}

            {isSuperAdmin && (
              <button
                onClick={() => setActiveTab('team')}
                title="Team & Access"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'justify-between px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'team'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 shrink-0" />
                  {!isSidebarCollapsed && <span>Team & Access</span>}
                </div>
                {!isSidebarCollapsed && teamMembers.length > 0 && (
                  <span className={`text-[11px] font-mono tabular-nums ${activeTab === 'team' ? 'text-[#D1D5DB]' : 'text-[#6B7280]'}`}>
                    {teamMembers.length}
                  </span>
                )}
              </button>
            )}

            {isSuperAdmin && (
              <button
                onClick={() => setActiveTab('integrations')}
                title="Integrations"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'integrations'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <Settings className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>Integrations</span>}
              </button>
            )}

            {isSuperAdmin && (
              <button
                onClick={() => setActiveTab('api-health')}
                title="API Health"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'api-health'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <Activity className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>API Health</span>}
              </button>
            )}

            {isSuperAdmin && (
              <button
                onClick={() => setActiveTab('security')}
                title="Security"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'security'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <Lock className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>Security</span>}
              </button>
            )}

            {(currentUser?.isOwner || currentUser?.role === 'superadmin') && (
              <button
                onClick={() => setActiveTab('history')}
                title="Login History"
                className={`w-auto md:w-full flex items-center ${isSidebarCollapsed ? 'md:justify-center md:px-0' : 'gap-2.5 px-3'} py-2 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'history'
                    ? 'bg-[#0F0F10] text-white font-medium'
                    : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827] font-medium'
                }`}
              >
                <History className="w-4 h-4 shrink-0" />
                {!isSidebarCollapsed && <span>Login History</span>}
              </button>
            )}
          </div>

          {stats && !isSidebarCollapsed && (
            <div className="hidden md:block bg-white rounded-xl p-3 border border-[#E5E7EB] space-y-1.5 mt-4">
              <div className="flex items-center justify-between text-xs text-[#6B7280]">
                <span>Sessions</span>
                <span className="font-mono font-semibold text-[#111827] tabular-nums">{stats.totalSessions}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#6B7280]">
                <span>Orders</span>
                <span className="font-mono font-semibold text-[#10B981] tabular-nums">{stats.ordersCaptured}</span>
              </div>
            </div>
          )}
        </aside>

        {/* Dynamic Tab Body */}
        <main className={`flex-1 min-h-0 w-full bg-white ${activeTab === 'inbox' ? 'p-0 overflow-hidden flex flex-col' : 'overflow-y-auto p-5 md:p-8'}`}>
          {toastMessage && (
            <div className="fixed top-16 right-6 z-50 bg-[#0F0F10] text-white text-xs px-4 py-2.5 rounded-lg flex items-center gap-2 animate-fadeIn border border-[#1F2937]">
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              <span>{toastMessage}</span>
            </div>
          )}

          {/* ----------------- TAB 0: ORDERS & CAPTURED LEADS ----------------- */}
          {activeTab === 'orders' && (
            <AdminOrdersView authToken={authToken} showToast={showToast} />
          )}

          {/* ----------------- TAB 1: ZENDESK 3-PANE LIVE CHAT WORKSPACE ----------------- */}
          {activeTab === 'inbox' && (
            <div className="flex-1 flex flex-col md:flex-row gap-0 h-full min-h-0 w-full overflow-hidden relative bg-white">
              {/* PANE 1: Ticket Queue */}
              <div className={`w-full md:w-80 h-full min-h-0 bg-[#F9FAFB] border-r border-[#E5E7EB] flex flex-col overflow-hidden shrink-0 ${selectedSessionId ? 'hidden md:flex' : 'flex'}`}>
                <div className="px-4 py-3 border-b border-[#E5E7EB] bg-white flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-[#111827]">Queue</span>
                    <span className="text-xs font-mono text-[#6B7280] tabular-nums">
                      ({filteredSessionList.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setShowTrendsModal(true)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium text-[#111827] bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] flex items-center gap-1 cursor-pointer transition-colors"
                      title="Trends"
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-[#6B7280]" />
                      <span>Trends</span>
                    </button>
                    <button
                      onClick={() => loadAdminState()}
                      className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] cursor-pointer transition-colors"
                      title="Refresh"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Queue Filter Chips & Mobile Search */}
                <div className="px-3 py-2 border-b border-[#E5E7EB] bg-white space-y-2 shrink-0">
                  <div className="relative md:hidden">
                    <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={inboxSearchQuery}
                      onChange={(e) => setInboxSearchQuery(e.target.value)}
                      placeholder="Search name, phone, message..."
                      className="w-full h-8 pl-8 pr-3 text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#0F0F10]"
                    />
                  </div>
                  <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'ai_active', label: 'AI On' },
                      { id: 'unreplied', label: 'Unreplied' },
                      { id: 'attention', label: 'Alert' },
                      { id: 'zendesk', label: 'Zendesk' },
                      { id: 'leads', label: 'Leads' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setInboxFilter(f.id as any)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                          inboxFilter === f.id
                            ? 'bg-[#0F0F10] text-white'
                            : 'bg-[#F3F4F6] text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#E5E7EB]">
                  {filteredSessionList.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#6B7280]">
                      No conversations found.
                    </div>
                  ) : (
                    filteredSessionList.map((sess) => {
                      const isSelected = sess.id === selectedSessionId;
                      const hasOrder = Boolean(sess.orderExtracted && sess.orderExtracted.customerPhone);
                      const lastMsg = sess.messages[sess.messages.length - 1];
                      const isZendesk = Boolean(sess.source === 'zendesk' || sess.id.startsWith('zd_') || sess.id.startsWith('sc_'));
                      const isFacebook = Boolean(sess.source === 'facebook' || sess.id.startsWith('fb_'));
                      const isUnreplied = Boolean(lastMsg?.sender === 'user' && sess.pendingUnrepliedSince);

                      return (
                        <div
                          key={sess.id}
                          onClick={() => {
                            setSelectedSessionId(sess.id);
                            if (sess.messagesTruncated) {
                              loadFullChatSession(sess.id);
                            }
                            fetch(`/api/admin/chats/${sess.id}/read`, {
                              method: 'POST',
                              credentials: 'include',
                              headers: {
                                Authorization: `Bearer ${authToken}`,
                                'X-Requested-With': 'XMLHttpRequest',
                              },
                            });
                          }}
                          className={`px-4 py-3 cursor-pointer transition-colors ${
                            isSelected ? 'bg-white border-l-2 border-l-[#0F0F10]' : 'hover:bg-[#F3F4F6]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  sess.needsAttention
                                    ? 'bg-[#DC2626]'
                                    : isUnreplied
                                    ? 'bg-[#D97706]'
                                    : isSelected
                                    ? 'bg-[#0F0F10]'
                                    : 'bg-[#D1D5DB]'
                                }`}
                              />
                              <span className="font-semibold text-[13px] text-[#111827] truncate">
                                {sess.customerName || 'Anonymous Visitor'}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-[#6B7280] tabular-nums shrink-0">
                              {new Date(sess.lastActivity).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>

                          <p className="text-xs text-[#6B7280] line-clamp-1 pl-3.5">
                            {lastMsg ? lastMsg.text : 'No messages'}
                          </p>

                          <div className="mt-1.5 pl-3.5 flex items-center justify-between text-[11px] text-[#6B7280]">
                            <span className="truncate font-mono text-[10.5px]">
                              {isZendesk
                                ? `Zendesk ${sess.zendeskTicketId ? `#${sess.zendeskTicketId}` : (sess.zendeskChannelType || 'Chat')}`
                                : isFacebook
                                ? `Messenger${sess.facebookPageName ? ` (${sess.facebookPageName})` : ''}`
                                : `#${sess.id.substring(0, 8)}`}
                              {sess.mode === 'ai' ? ' · AI On' : ' · Admin'}
                            </span>
                            {hasOrder ? (
                              <span className="text-[#10B981] font-medium shrink-0">Lead</span>
                            ) : isUnreplied ? (
                              <span className="text-[#D97706] font-medium shrink-0">Awaiting</span>
                            ) : sess.sentiment === 'frustrated' ? (
                              <span className="text-[#DC2626] font-medium shrink-0">Frustrated</span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* PANE 2: Active Conversation Thread */}
              {currentSession ? (
                <div className={`flex-1 bg-white flex flex-col h-full min-h-0 overflow-hidden relative ${!selectedSessionId ? 'hidden md:flex' : 'flex'}`}>
                  <div className="h-14 px-4 sm:px-5 border-b border-[#E5E7EB] flex items-center justify-between bg-white shrink-0 z-10 gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        onClick={() => setSelectedSessionId(null)}
                        className="md:hidden p-1.5 text-[#111827] hover:bg-[#F3F4F6] rounded-lg shrink-0 cursor-pointer"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                      </button>

                      {currentSession.customerAvatar && !failedMediaUrls[currentSession.customerAvatar] ? (
                        <img
                          src={getProxiedCustomerMediaUrl(currentSession.customerAvatar) || currentSession.customerAvatar}
                          alt="Avatar"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedMediaUrls((prev) => ({
                              ...prev,
                              [currentSession.customerAvatar!]: true,
                            }))
                          }
                          className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#E5E7EB]"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center font-semibold text-xs text-[#111827] shrink-0">
                          {(currentSession.customerName || 'V').charAt(0).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-[14px] text-[#111827] truncate">
                            {currentSession.customerName || 'Store Visitor'}
                          </h3>
                          {(currentSession.source === 'zendesk' || currentSession.id.startsWith('zd_') || currentSession.id.startsWith('sc_')) && (
                            <span className="text-[11px] font-medium text-[#2563EB] shrink-0">· Zendesk</span>
                          )}
                          {(currentSession.source === 'facebook' || currentSession.id.startsWith('fb_')) && (
                            <span className="text-[11px] font-medium text-[#2563EB] shrink-0">
                              · Messenger{currentSession.facebookPageName ? ` (${currentSession.facebookPageName})` : ''}
                            </span>
                          )}
                          {currentSession.mode === 'admin_takeover' ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB] shrink-0">
                              {currentSession.takeoverSource === 'zendesk_agent'
                                ? 'Zendesk Agent'
                                : currentSession.takeoverSource === 'telegram'
                                ? 'Telegram Handover'
                                : 'Admin Handover'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0] shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                              AI Active
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#6B7280] truncate">
                          <span className="font-mono tabular-nums">
                            {currentSession.customerPhone || currentSession.zendeskRequesterEmail || `#${currentSession.id.substring(0, 8)}`}
                          </span>
                          {currentSession.sentiment && currentSession.sentiment !== 'neutral' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={`font-medium capitalize ${
                                currentSession.sentiment === 'frustrated'
                                  ? 'text-[#DC2626]'
                                  : currentSession.sentiment === 'anxious'
                                  ? 'text-[#D97706]'
                                  : 'text-[#10B981]'
                              }`}>
                                {currentSession.sentiment}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {currentSession.mode === 'admin_takeover' ? (
                        <button
                          onClick={() => handleToggleTakeover(currentSession.id, 'ai')}
                          className="h-8 px-3 rounded-lg text-xs font-medium bg-[#0F0F10] text-white hover:bg-[#1F2937] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Turn AI ON</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleTakeover(currentSession.id, 'admin_takeover')}
                          className="h-8 px-3 rounded-lg text-xs font-medium bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[#111827] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <User className="w-3.5 h-3.5 text-[#6B7280]" />
                          <span>Pause AI</span>
                        </button>
                      )}

                      <div className="hidden sm:flex items-center shrink-0">
                        <select
                          value={currentSession.assignedAdminEmail || ''}
                          onChange={(e) => {
                            const email = e.target.value;
                            const member = teamMembers.find(m => m.email === email) || null;
                            handleAssignSession(currentSession.id, member);
                          }}
                          className="h-8 text-xs px-2.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] font-medium focus:outline-none focus:border-[#0F0F10] cursor-pointer"
                          title="Assign chat"
                        >
                          <option value="">Unassigned</option>
                          {teamMembers.map(m => (
                            <option key={m.email} value={m.email}>
                              {m.name} ({m.role})
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowCustomerDetailModal(true)}
                        className="xl:hidden h-8 px-2.5 rounded-lg bg-[#F9FAFB] hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[#111827] text-xs font-medium flex items-center gap-1 cursor-pointer"
                        title="Customer Details"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#6B7280]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowInboxInspector((prev) => !prev)}
                        title={showInboxInspector ? 'Hide panel' : 'Show panel'}
                        className="hidden xl:flex w-8 h-8 rounded-lg items-center justify-center bg-[#F9FAFB] hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[#6B7280] hover:text-[#111827] transition-colors cursor-pointer"
                      >
                        {showInboxInspector ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {currentSession.needsAttention && (
                    <div className="bg-[#FFFBEB] px-4 py-2 border-b border-[#FDE68A] flex items-center justify-between text-xs text-[#92400E] shrink-0">
                      <span className="truncate font-medium">
                        Customer requested live support.
                      </span>
                      {currentSession.mode !== 'admin_takeover' && (
                        <button
                          onClick={() => handleToggleTakeover(currentSession.id, 'admin_takeover')}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#0F0F10] text-white shrink-0 ml-2 cursor-pointer"
                        >
                          Reply Live
                        </button>
                      )}
                    </div>
                  )}

                  {/* Message stream */}
                  <div ref={adminChatFeedRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 bg-white overscroll-contain touch-pan-y scroll-smooth">
                    {currentSession.messages.map((m) => {
                      const isUser = m.sender === 'user';
                      const isAdmin = m.sender === 'admin';
                      const isInternalNote = m.repliedVia === 'zendesk_internal_note_ai';

                      let rawImageSrc = m.image || (m.text && /^data:image\//i.test(m.text) ? m.text : null);
                      if (rawImageSrc && typeof rawImageSrc === 'string' && !rawImageSrc.startsWith('http') && !rawImageSrc.startsWith('data:image/')) {
                        rawImageSrc = `data:image/jpeg;base64,${rawImageSrc}`;
                      }
                      const imageSrc = getProxiedCustomerMediaUrl(rawImageSrc);

                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}
                        >
                          <div className="flex items-end gap-2 max-w-[90%] sm:max-w-[78%]">
                            <div
                              className={`rounded-xl px-4 py-3 text-[13.5px] leading-[1.6] ${
                                isUser
                                  ? 'bg-[#F9FAFB] text-[#111827] border border-[#E5E7EB]'
                                  : isInternalNote
                                  ? 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]'
                                  : isAdmin
                                  ? 'bg-[#0F0F10] text-white'
                                  : 'bg-[#F9FAFB] text-[#111827] border border-[#E5E7EB]'
                              }`}
                            >
                              <div className={`text-[11px] font-medium mb-1 flex items-center justify-between gap-3 ${
                                isAdmin ? 'text-[#9CA3AF]' : 'text-[#6B7280]'
                              }`}>
                                <span>
                                  {isUser
                                    ? 'Customer'
                                    : isAdmin
                                    ? m.repliedVia === 'zendesk_agent'
                                      ? 'Zendesk Agent'
                                      : m.repliedVia === 'telegram'
                                      ? 'Admin · Telegram'
                                      : 'Admin'
                                    : m.repliedVia === 'zendesk_internal_note_ai'
                                    ? 'Gift Ghor AI · Internal Note'
                                    : m.repliedVia === 'zendesk_public_ai'
                                    ? 'Gift Ghor AI · Zendesk'
                                    : m.isSeenFollowUp || m.repliedVia === 'ai_seen_followup'
                                    ? 'AI Follow-Up'
                                    : m.repliedVia === 'ai_watchdog'
                                    ? 'AI Auto-Resume'
                                    : 'Gift Ghor AI'}
                                  {isUser && (m as any).isVoice ? ' · Voice' : ''}
                                </span>
                                {isUser && m.sentiment && m.sentiment !== 'neutral' && (
                                  <span className={`capitalize font-medium ${
                                    m.sentiment === 'frustrated'
                                      ? 'text-[#DC2626]'
                                      : m.sentiment === 'anxious'
                                      ? 'text-[#D97706]'
                                      : m.sentiment === 'happy'
                                      ? 'text-[#10B981]'
                                      : 'text-[#6B7280]'
                                  }`}>
                                    {m.sentiment}
                                  </span>
                                )}
                              </div>

                              {imageSrc && (
                                <div className="mt-1 mb-2 rounded-lg overflow-hidden border border-[#E5E7EB] bg-white max-w-[240px]">
                                  {failedMediaUrls[imageSrc] ? (
                                    <div className="px-3 py-2.5 text-xs text-[#6B7280] bg-[#F9FAFB] flex flex-col gap-1">
                                      <span>ছবিটি লোড করা যায়নি</span>
                                      {rawImageSrc && /^https?:\/\//i.test(rawImageSrc) && (
                                        <a
                                          href={imageSrc}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="text-xs text-[#2563EB] underline"
                                        >
                                          নতুন ট্যাবে খুলুন
                                        </a>
                                      )}
                                    </div>
                                  ) : (
                                    <img
                                      src={imageSrc}
                                      alt="Customer uploaded"
                                      referrerPolicy="no-referrer"
                                      onClick={() => setLightboxImageUrl(imageSrc)}
                                      className="w-full max-h-56 object-contain rounded-lg hover:opacity-90 transition-opacity cursor-zoom-in"
                                      onError={() => {
                                        setFailedMediaUrls((prev) => ({ ...prev, [imageSrc]: true }));
                                      }}
                                    />
                                  )}
                                </div>
                              )}

                              {(m as any).audio && (() => {
                                const rawAudio = String((m as any).audio);
                                const audioSrc = getProxiedCustomerMediaUrl(rawAudio) || rawAudio;
                                return (
                                  <div className="mt-1 mb-2">
                                    <audio
                                      controls
                                      preload="metadata"
                                      src={audioSrc}
                                      className="h-8 max-w-[240px] rounded-lg"
                                    />
                                  </div>
                                );
                              })()}

                              {!/^data:image\//i.test(m.text) && (
                                <div className="whitespace-pre-line font-normal">{m.text}</div>
                              )}

                              {!isUser && (m.rating || m.feedback) && (
                                <div className="mt-2 pt-1.5 border-t border-[#E5E7EB] flex flex-col gap-0.5 text-[11px] text-[#6B7280]">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-medium">Rating:</span>
                                    {m.rating === 'up' && <span className="text-[#10B981] font-medium">Helpful</span>}
                                    {m.rating === 'down' && <span className="text-[#DC2626] font-medium">Needs work</span>}
                                    {typeof m.rating === 'number' && <span className="text-[#111827] font-mono font-medium tabular-nums">{m.rating}/5</span>}
                                  </div>
                                  {m.feedback && (
                                    <p className="text-[11px] text-[#4B5563] italic">"{m.feedback}"</p>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] font-mono text-[#6B7280] mt-1 px-1 tabular-nums">
                            {new Date(m.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Reply Chips */}
                  <div className="px-3 py-2 bg-white border-t border-[#E5E7EB] flex items-center gap-1.5 overflow-x-auto shrink-0 scrollbar-hide">
                    <span className="text-[11px] font-medium text-[#6B7280] shrink-0 mr-1">Quick:</span>
                    {[
                      { label: "অর্ডার কনফার্মড", text: "ধন্যবাদ! আপনার অর্ডারটি সফলভাবে কনফার্ম করা হয়েছে। আমরা ডেলিভারির আপডেট লিংক পাঠাচ্ছি।" },
                      { label: "ট্র্যাকিং আপডেট", text: "আপনার অর্ডারটি পার্সেল কুরিয়ারে বুকিং দেওয়া হয়েছে। শীঘ্রই ট্র্যাকিং ডিটেইলস পাবেন।" },
                      { label: "স্টক এভেলেবল", text: "হ্যাঁ, প্রোডাক্টটি আমাদের স্টকে আছে! আপনার পূর্ণাঙ্গ নাম, ঠিকানা ও ফোন নম্বর প্রদান করুন।" },
                      { label: "কল সাপোর্ট", text: "জরুরী সহায়তার জন্য আমাদের অফিসিয়াল নম্বরে সরাসরি কল দিন: 01700000000" },
                    ].map((chip, idx) => (
                      <button
                        key={idx}
                        onClick={() => setAdminReplyText(chip.text)}
                        className="px-2.5 py-1 rounded-lg bg-[#F9FAFB] hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[#111827] text-[11px] font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  {(currentSession.source === 'facebook' || currentSession.id.startsWith('fb_')) && (
                    <div className="px-4 py-1.5 bg-[#F9FAFB] border-t border-[#E5E7EB] flex items-center justify-between text-[11px] text-[#111827] shrink-0">
                      <span className="font-medium truncate">
                        Messenger Direct Sync {currentSession.facebookPageName ? `· ${currentSession.facebookPageName}` : ''}
                      </span>
                      <span className={`font-mono text-[11px] shrink-0 ${facebookMessengerEnabled ? 'text-[#10B981]' : 'text-[#DC2626]'}`}>
                        {facebookMessengerEnabled ? 'Live' : 'Paused'}
                      </span>
                    </div>
                  )}

                  {(currentSession.source === 'zendesk' || currentSession.id.startsWith('zd_') || currentSession.id.startsWith('sc_') || currentSession.zendeskTicketId || currentSession.zendeskConversationId) && (
                    <div className="px-4 py-1.5 bg-[#F9FAFB] border-t border-[#E5E7EB] flex items-center justify-between text-[11px] text-[#2563EB] shrink-0">
                      <span className="font-medium truncate">
                        {currentSession.zendeskConversationId || currentSession.id.startsWith('sc_')
                          ? `Zendesk Messaging (${(currentSession.zendeskChannelType || 'chat').toUpperCase()})`
                          : `Zendesk Ticket #${currentSession.zendeskTicketId || currentSession.id.replace(/^zd_/, '')}`}
                      </span>
                      {zendeskSubdomain && (
                        <span className="font-mono text-[11px] text-[#6B7280] shrink-0">
                          {zendeskSubdomain}.zendesk.com
                        </span>
                      )}
                    </div>
                  )}

                  {/* Reply Composer */}
                  <div className="p-3 bg-white border-t border-[#E5E7EB] flex items-center gap-2 shrink-0 z-20">
                    <input
                      type="text"
                      value={adminReplyText}
                      onChange={(e) => setAdminReplyText(e.target.value)}
                      onFocus={() => setTimeout(() => scrollToAdminChatBottom(true), 150)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendAdminReply();
                      }}
                      placeholder={
                        currentSession.source === 'zendesk' || currentSession.id.startsWith('zd_') || currentSession.id.startsWith('sc_')
                          ? 'Zendesk কাস্টমারকে রিপ্লাই লিখুন...'
                          : currentSession.source === 'facebook' || currentSession.id.startsWith('fb_')
                          ? 'Messenger কাস্টমারকে রিপ্লাই লিখুন...'
                          : currentSession.mode === 'admin_takeover'
                          ? 'Type response...'
                          : 'Type reply (switches to manual)...'
                      }
                      className="flex-1 h-10 text-base sm:text-[13px] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 focus:outline-none focus:border-[#0F0F10] focus:bg-white text-[#111827] placeholder-[#6B7280] transition-colors"
                    />
                    <button
                      onClick={handleSendAdminReply}
                      disabled={!adminReplyText.trim() || isSendingReply}
                      className="h-10 px-4 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5 text-white" />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 bg-white flex flex-col h-full min-h-0 overflow-y-auto p-5 sm:p-8">
                  <div className="mb-4">
                    <h4 className="text-sm font-semibold text-[#0F0F10]">Support Queue</h4>
                    <p className="text-xs text-[#6B7280] mt-0.5">Select a conversation on the left.</p>
                  </div>
                  <SupportRequestTrendsChart authToken={authToken} sessions={sessions} />
                </div>
              )}

              {/* PANE 3: Customer Context Inspector */}
              {currentSession && showInboxInspector && (
                <aside className="hidden xl:flex w-80 bg-white border-l border-[#E5E7EB] flex-col h-full min-h-0 overflow-y-auto shrink-0 divide-y divide-[#E5E7EB]">
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em]">Customer Profile</span>
                      <span className="font-mono text-[11px] text-[#6B7280]">#{currentSession.id.substring(0, 8)}</span>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div>
                        <span className="text-[#6B7280] text-[11px] block">Name</span>
                        <span className="font-semibold text-[#111827] text-[13px]">{currentSession.customerName || 'Store Visitor'}</span>
                      </div>
                      <div>
                        <span className="text-[#6B7280] text-[11px] block">Phone</span>
                        <span className="font-mono font-medium text-[#111827] tabular-nums">
                          {currentSession.customerPhone || currentSession.orderExtracted?.customerPhone || 'Not provided'}
                        </span>
                      </div>
                      {(currentSession.customerAddress || currentSession.orderExtracted?.customerAddress) && (
                        <div>
                          <span className="text-[#6B7280] text-[11px] block">Address</span>
                          <span className="text-[#374151] leading-snug block">
                            {currentSession.customerAddress || currentSession.orderExtracted?.customerAddress}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-4 space-y-3">
                    <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] block">Order & Courier</span>
                    {currentSession.orderExtracted && currentSession.orderExtracted.customerPhone ? (
                      <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl p-3 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#111827]">Captured Lead</span>
                          {(currentSession.orderExtracted as any).status === 'Sent' ? (
                            <span className="text-[#10B981] font-medium text-[11px]">Steadfast Booked</span>
                          ) : (
                            <span className="text-[#D97706] font-medium text-[11px]">Ready to Book</span>
                          )}
                        </div>
                        <p className="text-[12px] text-[#374151] leading-relaxed">
                          {currentSession.orderExtracted.productDetails || 'Gift Ghor Order'}
                        </p>
                        {(currentSession.orderExtracted as any).codAmount && (
                          <p className="font-mono font-semibold text-[#111827] tabular-nums">
                            COD: ৳{(currentSession.orderExtracted as any).codAmount}
                          </p>
                        )}
                        {(currentSession.orderExtracted as any).status !== 'Sent' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSteadfastModalSessionId(currentSession.id);
                              setSteadfastModalCod((currentSession.orderExtracted as any)?.codAmount ? String((currentSession.orderExtracted as any).codAmount) : '790');
                            }}
                            disabled={isSendingSteadfast}
                            className="w-full py-2 px-3 rounded-lg bg-[#0F0F10] hover:bg-[#1F2937] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <img src="https://steadfast.com.bd/favicon.ico" alt="Steadfast" className="w-3.5 h-3.5 object-contain" />
                            <span>Book Steadfast Courier</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#6B7280]">No order captured yet.</p>
                    )}
                  </div>

                  <div className="p-4 space-y-3">
                    <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.06em] block">Context & Location</span>
                    {currentSession.pageContext && (
                      <div className="bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl p-3 space-y-1 text-xs">
                        <span className="text-[11px] text-[#6B7280] block">Active Page</span>
                        <p className="font-medium text-[#111827] line-clamp-2">{currentSession.pageContext.title || 'Gift Ghor Store'}</p>
                        <p className="font-mono text-[11px] text-[#2563EB] truncate">{currentSession.pageContext.url}</p>
                      </div>
                    )}
                    {currentSession.locationInfo ? (
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#6B7280]">Location</span>
                          <span className="font-medium text-[#111827]">
                            {currentSession.locationInfo.city || 'Dhaka'}, {currentSession.locationInfo.region || 'BD'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#6B7280]">Device</span>
                          <span className="text-[#374151]">{currentSession.locationInfo.device || 'Mobile'} · {currentSession.locationInfo.browser || 'Browser'}</span>
                        </div>
                        {currentSession.locationInfo.latitude && currentSession.locationInfo.longitude && (
                          <a
                            href={`https://www.google.com/maps?q=${currentSession.locationInfo.latitude},${currentSession.locationInfo.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2 px-3 rounded-lg bg-[#F9FAFB] hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[#111827] font-medium text-xs transition-colors flex items-center justify-center gap-1.5"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#6B7280]" />
                            <span>Open in Maps</span>
                          </a>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#6B7280]">Location pending.</p>
                    )}
                  </div>
                </aside>
              )}
            </div>
          )}

          {/* ----------------- TAB: AI ASSISTANT ----------------- */}
          {activeTab === 'ai-assistant' && (
            <AdminAIAssistant
              authToken={authToken}
              onDataMutated={() => {
                loadAdminState(authToken, false, false);
                window.dispatchEvent(new CustomEvent('giftghor:admin-data-updated'));
              }}
            />
          )}

          {/* ----------------- TAB 2: KNOWLEDGE BASE & TRAINING ----------------- */}
          {activeTab === 'knowledge' && (
            <div className="space-y-6 max-w-5xl">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-[#E5E7EB] pb-5">
                <div>
                  <h2 className="font-semibold text-[20px] tracking-[-0.02em] text-[#0F0F10]">
                    Knowledge Base
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Website URLs, catalog feeds, and FAQs indexed for the AI assistant.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="px-3 py-2 rounded-lg font-medium text-xs bg-white text-[#111827] border border-[#E5E7EB] hover:bg-[#F3F4F6] transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#6B7280]" />
                    <span>Export Backup</span>
                  </button>
                  <label className="cursor-pointer px-3 py-2 rounded-lg font-medium text-xs bg-white text-[#111827] border border-[#E5E7EB] hover:bg-[#F3F4F6] transition-colors flex items-center gap-1.5">
                    <UploadCloud className="w-3.5 h-3.5 text-[#6B7280]" />
                    <span>Restore Backup</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleImportBackupFile}
                      className="hidden"
                    />
                  </label>
                  <button
                    onClick={handleSyncAndRetrain}
                    disabled={isSyncing}
                    className="px-4 py-2 rounded-lg font-medium text-xs bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Syncing...' : 'Sync & Re-train AI'}</span>
                  </button>
                </div>
              </div>

              {pendingBackupRestore && (
                <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-[#111827] text-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <UploadCloud className="w-4 h-4 text-[#0F0F10] shrink-0" />
                    <div>
                      <p className="font-semibold">
                        Confirm Restore ({pendingBackupRestore.faqs?.length || 0} FAQs, {pendingBackupRestore.uploadedFiles?.length || 0} files)
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        Overwrites current knowledge with the uploaded JSON backup.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleConfirmImportBackup}
                      className="px-3 py-1.5 bg-[#0F0F10] hover:bg-[#1F2937] text-white font-medium rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirm Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingBackupRestore(null)}
                      className="px-3 py-1.5 bg-white hover:bg-[#F3F4F6] text-[#111827] font-medium rounded-lg text-xs border border-[#E5E7EB] transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {localBackupAvailable && (
                <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-[#111827] text-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Database className="w-4 h-4 text-[#0F0F10] shrink-0" />
                    <div>
                      <p className="font-semibold">
                        Browser Backup Available ({localBackupAvailable.faqs?.length || 0} FAQs, {localBackupAvailable.uploadedFiles?.length || 0} files)
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        Restore locally cached knowledge to the server.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={handleRestoreLocalBackup}
                      className="px-3 py-1.5 bg-[#0F0F10] hover:bg-[#1F2937] text-white font-medium rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Restore to Server</span>
                    </button>
                    <button
                      onClick={() => setLocalBackupAvailable(null)}
                      className="px-3 py-1.5 bg-white hover:bg-[#F3F4F6] text-[#6B7280] font-medium rounded-lg text-xs border border-[#E5E7EB] transition-colors cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {syncFeedback && (
                <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{syncFeedback}</span>
                </div>
              )}

              {/* Sub-section 1: Website Crawler */}
              <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#0F0F10]" />
                    <h3 className="font-semibold text-sm text-[#111827]">
                      Website URL & Sitemap Crawler
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-[#6B7280] tabular-nums">
                    {crawledPages.length} indexed
                  </span>
                </div>

                <form onSubmit={handleStartCrawl} className="flex flex-col md:flex-row gap-2">
                  <input
                    type="url"
                    value={crawlUrl}
                    onChange={(e) => setCrawlUrl(e.target.value)}
                    required
                    placeholder="https://giftghorbd.com/api/sitemaps.xml"
                    className="flex-1 text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#0F0F10] focus:bg-white text-[#111827] font-mono"
                  />
                  <button
                    type="submit"
                    disabled={isCrawling}
                    className="px-4 py-2.5 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {isCrawling ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    <span>{isCrawling ? 'Crawling...' : 'Start Crawl'}</span>
                  </button>
                </form>

                <div className="border border-[#E5E7EB] rounded-xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F9FAFB] text-[#6B7280] font-semibold border-b border-[#E5E7EB] text-[11px] uppercase tracking-[0.04em]">
                      <tr>
                        <th className="px-4 py-2.5">Source URL</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Items</th>
                        <th className="px-4 py-2.5">Summary</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {crawledPages.map((c) => (
                        <tr key={c.id} className="hover:bg-[#F9FAFB]">
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#111827] truncate max-w-[200px]">
                            {c.url}
                          </td>
                          <td className="px-4 py-2.5 uppercase text-[10px] font-mono font-semibold text-[#6B7280]">
                            {c.pageType}
                          </td>
                          <td className="px-4 py-2.5 font-mono font-medium text-[#111827] tabular-nums">
                            {c.itemsFound}
                          </td>
                          <td className="px-4 py-2.5 text-[#6B7280] max-w-xs truncate">
                            {c.contentSummary}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#10B981]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                              {c.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {confirmDeleteCrawledId === c.id ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteCrawledPage(c.id)}
                                className="px-2 py-1 rounded bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[10px] font-medium cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCrawledId(c.id)}
                                title="Delete crawled page"
                                className="p-1.5 text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {crawledPages.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center text-[#6B7280] text-xs">
                            No crawled pages indexed yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Sub-section 2: File & XML Feed Upload */}
              <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <UploadCloud className="w-4 h-4 text-[#0F0F10]" />
                    <h3 className="font-semibold text-sm text-[#111827]">
                      File & XML Product Feed Upload
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-[#6B7280] tabular-nums">
                    {uploadedFiles.length} file(s)
                  </span>
                </div>

                <form onSubmit={handleUploadKnowledge} className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#374151] mb-1">
                        Feed Type
                      </label>
                      <select
                        value={uploadFileType}
                        onChange={(e) => setUploadFileType(e.target.value as any)}
                        className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10]"
                      >
                        <option value="xml">XML Product Catalog Feed</option>
                        <option value="csv">CSV (Price, Title, Stock)</option>
                        <option value="txt">Text Knowledge File</option>
                        <option value="pdf">PDF Document / Brochure</option>
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-[#374151] mb-1">
                        File Name
                      </label>
                      <input
                        type="text"
                        value={uploadFileName}
                        onChange={(e) => setUploadFileName(e.target.value)}
                        placeholder="e.g. giftghor_google_merchant_feed.xml"
                        className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div className="p-3 border border-dashed border-[#E5E7EB] hover:border-[#0F0F10] rounded-lg bg-[#F9FAFB] flex flex-col sm:flex-row items-center justify-between gap-2 transition-colors">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#6B7280]" />
                      <span className="text-xs text-[#6B7280]">Select file (.txt, .csv, .xml, .pdf)</span>
                    </div>
                    <input
                      type="file"
                      accept=".txt,.csv,.xml,.pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const ext = file.name.split('.').pop()?.toLowerCase() || '';
                          if (!['txt', 'csv', 'xml', 'pdf'].includes(ext)) {
                            showToast('⚠️ শুধুমাত্র .txt, .csv, .xml অথবা .pdf ফাইল আপলোড করা যাবে।');
                            e.target.value = '';
                            return;
                          }
                          setUploadFileName(file.name);
                          if (ext === 'xml') setUploadFileType('xml');
                          else if (ext === 'csv') setUploadFileType('csv');
                          else if (ext === 'pdf') setUploadFileType('pdf');
                          else setUploadFileType('txt');

                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            setUploadRawText((ev.target?.result as string) || '');
                          };
                          reader.readAsText(file);
                        }
                      }}
                      className="text-xs text-[#6B7280] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#E5E7EB] file:text-xs file:font-medium file:bg-white file:text-[#111827] hover:file:bg-[#F3F4F6] cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#374151] mb-1">
                      Raw Content / Snippet
                    </label>
                    <textarea
                      rows={3}
                      value={uploadRawText}
                      onChange={(e) => setUploadRawText(e.target.value)}
                      placeholder="Paste text notes, policies, or XML/CSV snippet here..."
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg p-3 font-mono text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isUploading}
                    className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>{isUploading ? 'Uploading...' : 'Upload & Parse Source'}</span>
                  </button>
                </form>

                <div className="space-y-2">
                  {uploadedFiles.map((f) => (
                    <div
                      key={f.id}
                      className="p-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-[#6B7280] shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-xs text-[#111827] truncate">{f.fileName}</p>
                          <p className="text-[11px] text-[#6B7280] truncate">{f.summary}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase bg-white border border-[#E5E7EB] text-[#6B7280]">
                          {f.fileType}
                        </span>
                        {confirmDeleteFileId === f.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteUploadedFile(f.id)}
                            className="px-2 py-1 rounded bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[10px] font-medium cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFileId(f.id)}
                            title="Delete file"
                            className="p-1.5 text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {uploadedFiles.length === 0 && (
                    <p className="text-xs text-[#6B7280] text-center py-3">No uploaded files yet.</p>
                  )}
                </div>
              </div>

              {/* Sub-section 3: FAQs & Quick Q&A Knowledge */}
              <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#0F0F10]" />
                    <h3 className="font-semibold text-sm text-[#111827]">
                      FAQs & Text Data
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-[#6B7280] tabular-nums">
                    {faqs.length} saved
                  </span>
                </div>

                <form onSubmit={handleAddFaq} className="p-4 bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl space-y-3">
                  <h4 className="text-xs font-semibold text-[#111827]">Add FAQ / Note</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Question / Title (e.g. ডেলিভারি চার্জ কত?)"
                      value={newFaqQuestion}
                      onChange={(e) => setNewFaqQuestion(e.target.value)}
                      className="text-xs border border-[#E5E7EB] rounded-lg px-3 py-2 bg-white text-[#111827] focus:outline-none focus:border-[#0F0F10]"
                    />
                    <select
                      value={newFaqCategory}
                      onChange={(e) => setNewFaqCategory(e.target.value as any)}
                      className="text-xs border border-[#E5E7EB] rounded-lg px-3 py-2 bg-white text-[#111827] focus:outline-none focus:border-[#0F0F10]"
                    >
                      <option value="general">General</option>
                      <option value="delivery">Delivery</option>
                      <option value="order">Order Info</option>
                      <option value="payment">Payment</option>
                      <option value="customization">Customization</option>
                    </select>
                  </div>
                  <textarea
                    placeholder="Answer / Content..."
                    rows={3}
                    value={newFaqAnswer}
                    onChange={(e) => setNewFaqAnswer(e.target.value)}
                    className="w-full text-xs border border-[#E5E7EB] rounded-lg px-3 py-2 bg-white text-[#111827] focus:outline-none focus:border-[#0F0F10]"
                  />
                  <button
                    type="submit"
                    disabled={isAddingFaq}
                    className="bg-[#0F0F10] hover:bg-[#1F2937] text-white px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isAddingFaq ? 'Saving...' : 'Save FAQ'}</span>
                  </button>
                </form>

                <div className="space-y-2.5">
                  {faqs.map((faq) => (
                    <div
                      key={faq.id}
                      className="p-4 rounded-xl border border-[#E5E7EB] bg-white hover:border-[#D1D5DB] transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-xs text-[#111827] mb-1">Q: {faq.question}</p>
                        {confirmDeleteFaqId === faq.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteFaq(faq.id)}
                            className="px-2 py-1 rounded bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[10px] font-medium shrink-0 cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFaqId(faq.id)}
                            title="Delete FAQ"
                            className="p-1 text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#4B5563] leading-relaxed whitespace-pre-line">A: {faq.answer}</p>
                      <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#6B7280]">
                        <span className="uppercase font-medium">{faq.category}</span>
                        <span>{new Date(faq.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  ))}
                  {faqs.length === 0 && (
                    <p className="text-xs text-[#6B7280] text-center py-4">No FAQs added yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ----------------- TAB 2B: BOT TONE & REPLY WORD LIMIT SETTINGS ----------------- */}
          {activeTab === 'bot-settings' && (
            <div className="space-y-6 max-w-4xl">
              <div className="border-b border-[#E5E7EB] pb-4">
                <h2 className="font-semibold text-[20px] tracking-[-0.02em] text-[#0F0F10]">
                  Bot Tone & Reply Length
                </h2>
                <p className="text-xs text-[#6B7280] mt-1">
                  ওয়েবসাইট ও ফেসবুক মেসেঞ্জারে বটের কথা বলার ধরন ও শব্দ-সীমা নির্ধারণ করুন।
                </p>
              </div>

              <form onSubmit={handleSaveBotSettings} className="space-y-6">
                <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
                  <div>
                    <h3 className="font-semibold text-sm text-[#111827]">
                      ১. টোন ও নির্দেশনা (Tone & Instruction)
                    </h3>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[11px] font-medium text-[#6B7280] block">
                      Presets
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {[
                        {
                          label: 'আন্তরিক ও ঘরোয়া (আপু/ভাইয়া)',
                          text: "খুব বন্ধুত্বপূর্ণ, ঘরোয়া ও মিষ্টি সুরে কথা বলুন। কাস্টমারের নাম বা ধরন বুঝে 'আপু' বা 'ভাইয়া' সম্বোধন করুন (তবে অজানা হলে শুধু সালাম দিয়ে ভদ্রভাবে কথা বলুন)। বেশি ফরমাল না হয়ে আন্তরিক শপ অ্যাসিস্ট্যান্টের মতো কথা বলুন।",
                        },
                        {
                          label: 'ভদ্র ও প্রফেশনাল',
                          text: 'সবসময় অত্যন্ত মার্জিত, ভদ্র ও প্রফেশনাল ভাষায় কথা বলুন। সালাম দিয়ে শুরু করুন, অযথা ইমোজি কম ব্যবহার করুন এবং তথ্যগুলো পরিষ্কার ও গোছানোভাবে উপস্থাপন করুন।',
                        },
                        {
                          label: 'সেলস-ফোকাসড ও উৎসাহী',
                          text: 'উৎসাহী, প্রাণবন্ত ও পজিটিভ সুরে কথা বলুন। প্রোডাক্টের গুণাগুণ সুন্দরভাবে তুলে ধরে ভদ্রভাবে ক্যাশ অন ডেলিভারিতে অর্ডার কনফার্ম করতে উৎসাহিত করুন।',
                        },
                        {
                          label: 'পয়েন্ট-টু-পয়েন্ট ও সরাসরি',
                          text: 'একদম সহজ, সাবলীল ও পয়েন্ট-টু-পয়েন্ট উত্তর দিন। বাড়তি ভূমিকা না করে কাস্টমার যে তথ্য চেয়েছেন (দাম, স্টক বা ডেলিভারি) সেটি পরিষ্কারভাবে আগে বলুন।',
                        },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setBotToneInput(preset.text)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-medium bg-[#F9FAFB] hover:bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB] transition-colors cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={4}
                    value={botToneInput}
                    onChange={(e) => setBotToneInput(e.target.value)}
                    placeholder="যেমন: খুব বন্ধুত্বপূর্ণ ও ভদ্রভাবে কথা বলুন, দাম ও ডেলিভারি চার্জ পরিষ্কারভাবে উল্লেখ করুন..."
                    className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] focus:border-[#0F0F10] focus:bg-white rounded-lg p-3.5 text-[#111827] leading-relaxed outline-none transition-colors"
                  />
                </div>

                <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-4">
                  <div>
                    <h3 className="font-semibold text-sm text-[#111827]">
                      ২. রিপ্লাইয়ের শব্দ-সীমা (Reply Word Limit)
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[
                      {
                        id: 'ultra_short' as const,
                        title: 'খুবই সংক্ষিপ্ত',
                        words: '২৫–৩৫ শব্দ',
                        desc: '১–৩ লাইনে সরাসরি মূল উত্তর।',
                      },
                      {
                        id: 'short' as const,
                        title: 'সংক্ষিপ্ত ও স্পষ্ট',
                        words: '৪৫–৬০ শব্দ',
                        desc: '২–৪ বাক্যে পূর্ণাঙ্গ রিপ্লাই।',
                      },
                      {
                        id: 'medium' as const,
                        title: 'মাঝারি ও সাবলীল',
                        words: '৮০–১১০ শব্দ',
                        desc: 'দাম, কালার ও ডেলিভারিসহ উত্তর।',
                      },
                      {
                        id: 'detailed' as const,
                        title: 'বিস্তারিত ও পূর্ণাঙ্গ',
                        words: '১৩০–১৭০ শব্দ',
                        desc: 'বিবরণ ও অর্ডার প্রক্রিয়াসহ বিস্তারিত।',
                      },
                      {
                        id: 'auto' as const,
                        title: 'স্মার্ট অটো',
                        words: 'প্রশ্ন অনুযায়ী স্বয়ংক্রিয়',
                        desc: 'প্রশ্নের ধরন অনুযায়ী স্বয়ংক্রিয় দৈর্ঘ্য।',
                      },
                    ].map((opt) => {
                      const isSelected = replyWordLimitPreset === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setReplyWordLimitPreset(opt.id)}
                          className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                            isSelected
                              ? 'border-[#0F0F10] bg-[#F9FAFB]'
                              : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-xs text-[#111827]">{opt.title}</span>
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                                isSelected ? 'border-[#0F0F10] bg-[#0F0F10] text-white' : 'border-[#D1D5DB] bg-white'
                              }`}
                            >
                              {isSelected && <Check className="w-2.5 h-2.5" />}
                            </span>
                          </div>
                          <div>
                            <span className="inline-block font-mono text-[10.5px] font-medium px-2 py-0.5 rounded bg-[#F3F4F6] text-[#111827] mb-1.5">
                              {opt.words}
                            </span>
                            <p className="text-[11px] text-[#6B7280] leading-snug">{opt.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={isSavingBotSettings}
                    className="px-5 py-2.5 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] flex items-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isSavingBotSettings ? 'সেভ হচ্ছে...' : 'সেভ করুন'}</span>
                  </button>
                </div>
              </form>

              <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3">
                <div>
                  <h3 className="font-semibold text-sm text-[#111827]">
                    লাইভ প্রিভিউ টেস্ট
                  </h3>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={botTestQuery}
                    onChange={(e) => setBotTestQuery(e.target.value)}
                    placeholder="কাস্টমারের নমুনা প্রশ্ন লিখুন..."
                    className="flex-1 text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleTestBotSettings}
                    disabled={isTestingBotSettings || !botTestQuery.trim()}
                    className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isTestingBotSettings ? 'animate-spin' : ''}`} />
                    <span>{isTestingBotSettings ? 'জেনারেট হচ্ছে...' : 'প্রিভিউ দেখুন'}</span>
                  </button>
                </div>

                {botTestResult && (
                  <div className="p-4 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-[11px] font-semibold text-[#111827]">নমুনা রিপ্লাই</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10.5px] font-mono font-medium px-2 py-0.5 rounded bg-white text-[#111827] border border-[#E5E7EB] tabular-nums">
                          {botTestResult.wordCount} words
                        </span>
                        <span className="text-[11px] text-[#6B7280]">{botTestResult.presetLabel}</span>
                      </div>
                    </div>
                    <p className="text-xs text-[#111827] whitespace-pre-line leading-relaxed bg-white p-3 rounded-lg border border-[#E5E7EB]">
                      {botTestResult.reply}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ----------------- TAB 3: PRODUCT CATALOG & INVENTORY ----------------- */}
          {activeTab === 'products' && (
            <div className="space-y-6 max-w-5xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E7EB] pb-5">
                <div>
                  <h2 className="font-semibold text-[20px] tracking-[-0.02em] text-[#0F0F10]">
                    Products & Inventory
                  </h2>
                  <p className="text-xs text-[#6B7280] mt-1">
                    লাইভ স্টক ও প্রোডাক্ট ক্যাটালগ ম্যানেজমেন্ট।
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenMonthlyStockModal}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Monthly Stock Entry</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                <div className="bg-white p-4 rounded-xl border border-[#E5E7EB]">
                  <span className="text-[11px] font-medium text-[#6B7280] uppercase tracking-[0.04em]">Total Products</span>
                  <p className="text-xl font-mono font-semibold text-[#0F0F10] mt-1">{products.length}</p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-[#E5E7EB]">
                  <span className="text-[11px] font-medium text-[#10B981] uppercase tracking-[0.04em]">In Stock</span>
                  <p className="text-xl font-mono font-semibold text-[#111827] mt-1">
                    {products.filter((p) => (p.stockQuantity ?? p.stock ?? 0) > (p.lowStockThreshold ?? 3)).length}
                  </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-[#E5E7EB]">
                  <span className="text-[11px] font-medium text-[#D97706] uppercase tracking-[0.04em]">Low Stock</span>
                  <p className="text-xl font-mono font-semibold text-[#D97706] mt-1">
                    {products.filter((p) => (p.stockQuantity ?? p.stock ?? 0) > 0 && (p.stockQuantity ?? p.stock ?? 0) <= (p.lowStockThreshold ?? 3)).length}
                  </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-[#E5E7EB]">
                  <span className="text-[11px] font-medium text-[#DC2626] uppercase tracking-[0.04em]">Out of Stock</span>
                  <p className="text-xl font-mono font-semibold text-[#DC2626] mt-1">
                    {products.filter((p) => (p.stockQuantity ?? p.stock ?? 0) === 0).length}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {products.map((p) => {
                  const currentStock = typeof p.stockQuantity === 'number' ? p.stockQuantity : (typeof p.stock === 'number' ? p.stock : 0);
                  const threshold = typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 3;
                  const isOut = currentStock === 0;
                  const isLow = currentStock > 0 && currentStock <= threshold;

                  const inputValue = inlineStockInputs[p.id] !== undefined ? inlineStockInputs[p.id] : currentStock;

                  return (
                    <div
                      key={p.id}
                      className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden hover:border-[#D1D5DB] transition-colors flex flex-col justify-between"
                    >
                      <div>
                        <div className="h-44 bg-[#F9FAFB] relative overflow-hidden border-b border-[#E5E7EB]">
                          <img
                            src={p.imageUrl}
                            alt={p.title}
                            className="w-full h-full object-cover"
                          />

                          <div className="absolute top-2.5 right-2.5 font-mono tabular-nums">
                            {isOut ? (
                              <span className="px-2 py-0.5 rounded text-[10.5px] font-medium bg-[#DC2626] text-white">
                                Out (0)
                              </span>
                            ) : isLow ? (
                              <span className="px-2 py-0.5 rounded text-[10.5px] font-medium bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                                {currentStock} left
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10.5px] font-medium bg-[#0F0F10] text-white">
                                {currentStock} pcs
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10.5px] font-semibold text-[#6B7280] uppercase tracking-[0.04em]">
                              {p.category}
                            </span>
                            <span className="text-[10.5px] font-mono text-[#6B7280]">#{p.id}</span>
                          </div>

                          <h4 className="font-semibold text-xs text-[#111827] line-clamp-2" title={p.title}>
                            {p.title}
                          </h4>

                          {p.colorVariants && Object.keys(p.colorVariants).length > 0 && (
                            <div className="pt-1 flex flex-wrap gap-1.5">
                              {Object.entries(p.colorVariants).map(([col, cQty]) => (
                                <span
                                  key={col}
                                  className={`px-2 py-0.5 rounded text-[10.5px] font-mono font-medium border ${
                                    cQty === 0
                                      ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                                      : cQty <= 2
                                      ? 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]'
                                      : 'bg-[#F9FAFB] text-[#111827] border-[#E5E7EB]'
                                  }`}
                                >
                                  {col}: {cQty}
                                </span>
                              ))}
                            </div>
                          )}

                          <p className="text-[11px] text-[#6B7280] line-clamp-2 leading-relaxed">
                            {p.description}
                          </p>

                          <div className="pt-2 flex items-center justify-between font-mono tabular-nums">
                            <span className="font-semibold text-sm text-[#0F0F10]">
                              ৳{p.price}
                            </span>
                            <span className="text-[10.5px] text-[#6B7280] bg-[#F9FAFB] px-2 py-0.5 rounded border border-[#E5E7EB]">
                              Alert ≤ {threshold}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="p-3 bg-[#F9FAFB] border-t border-[#E5E7EB] flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#6B7280]">Stock</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setInlineStockInputs((prev) => ({
                                ...prev,
                                [p.id]: Math.max(0, inputValue - 1),
                              }))
                            }
                            className="w-6 h-6 rounded bg-white border border-[#E5E7EB] text-[#111827] font-medium text-xs flex items-center justify-center hover:bg-[#F3F4F6] cursor-pointer"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min="0"
                            value={inputValue}
                            onChange={(e) =>
                              setInlineStockInputs((prev) => ({
                                ...prev,
                                [p.id]: Math.max(0, parseInt(e.target.value, 10) || 0),
                              }))
                            }
                            className="w-14 text-center font-mono font-semibold text-xs bg-white border border-[#E5E7EB] rounded py-1 text-[#111827] tabular-nums focus:outline-none focus:border-[#0F0F10]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setInlineStockInputs((prev) => ({
                                ...prev,
                                [p.id]: inputValue + 1,
                              }))
                            }
                            className="w-6 h-6 rounded bg-white border border-[#E5E7EB] text-[#111827] font-medium text-xs flex items-center justify-center hover:bg-[#F3F4F6] cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuickUpdateSingleStock(p.id, inputValue)}
                          className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Monthly Stock Bulk Update Modal */}
              {showMonthlyStockModal && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                  <div className="bg-white rounded-xl border border-[#E5E7EB] max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
                    <div className="p-5 border-b border-[#E5E7EB] flex items-center justify-between bg-white">
                      <div>
                        <h3 className="font-semibold text-base text-[#0F0F10]">
                          Monthly Stock Entry
                        </h3>
                        <p className="text-xs text-[#6B7280] mt-0.5">
                          সব প্রোডাক্টের স্টক ও অ্যালার্ট সীমা একসাথে আপডেট করুন।
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowMonthlyStockModal(false)}
                        className="text-[#6B7280] hover:text-[#111827] p-1 rounded-lg cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-5 overflow-y-auto space-y-3 divide-y divide-[#E5E7EB] flex-1">
                      {products.map((p) => {
                        const val = monthlyStockDraft[p.id] || { stockQuantity: 25, lowStockThreshold: 3 };
                        const variants = val.colorVariants || p.colorVariants || {};
                        const hasVariants = Object.keys(variants).length > 0;

                        return (
                          <div key={p.id} className="pt-3 first:pt-0 space-y-2">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <img
                                  src={p.imageUrl}
                                  alt={p.title}
                                  className="w-11 h-11 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                                />
                                <div className="min-w-0">
                                  <h5 className="font-semibold text-xs text-[#111827] truncate">{p.title}</h5>
                                  <span className="text-[11px] font-mono text-[#6B7280]">৳{p.price}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <div>
                                  <label className="block text-[10px] font-medium text-[#6B7280] mb-0.5">
                                    {hasVariants ? 'Total' : 'Stock'}
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    disabled={hasVariants}
                                    value={
                                      hasVariants
                                        ? Object.values(variants).reduce((a, b) => a + (Number(b) || 0), 0)
                                        : val.stockQuantity
                                    }
                                    onChange={(e) =>
                                      setMonthlyStockDraft((prev) => ({
                                        ...prev,
                                        [p.id]: {
                                          ...val,
                                          stockQuantity: Math.max(0, parseInt(e.target.value, 10) || 0),
                                        },
                                      }))
                                    }
                                    className={`w-20 text-center font-mono font-semibold text-xs border rounded-lg py-1.5 tabular-nums ${
                                      hasVariants
                                        ? 'bg-[#F3F4F6] text-[#6B7280] border-[#E5E7EB] cursor-not-allowed'
                                        : 'bg-white text-[#111827] border-[#E5E7EB] focus:outline-none focus:border-[#0F0F10]'
                                    }`}
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-medium text-[#6B7280] mb-0.5">
                                    Alert
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    value={val.lowStockThreshold}
                                    onChange={(e) =>
                                      setMonthlyStockDraft((prev) => ({
                                        ...prev,
                                        [p.id]: {
                                          ...val,
                                          lowStockThreshold: Math.max(1, parseInt(e.target.value, 10) || 1),
                                        },
                                      }))
                                    }
                                    className="w-16 text-center font-mono font-semibold text-xs bg-white border border-[#E5E7EB] rounded-lg py-1.5 text-[#111827] tabular-nums focus:outline-none focus:border-[#0F0F10]"
                                  />
                                </div>
                              </div>
                            </div>

                            {hasVariants && (
                              <div className="pl-14 pt-1 flex flex-wrap items-center gap-2 bg-[#F9FAFB] p-2.5 rounded-lg border border-[#E5E7EB]">
                                <span className="text-[10.5px] font-medium text-[#6B7280] mr-1">Variants:</span>
                                {Object.entries(variants).map(([col, cQty]) => (
                                  <div key={col} className="flex items-center gap-1.5 bg-white px-2 py-1 rounded border border-[#E5E7EB]">
                                    <span className="text-[11px] font-medium text-[#111827]">{col}:</span>
                                    <input
                                      type="number"
                                      min="0"
                                      value={cQty}
                                      onChange={(e) => {
                                        const newQty = Math.max(0, parseInt(e.target.value, 10) || 0);
                                        const updatedVariants = { ...variants, [col]: newQty };
                                        const total = Object.values(updatedVariants).reduce((a, b) => a + (Number(b) || 0), 0);
                                        setMonthlyStockDraft((prev) => ({
                                          ...prev,
                                          [p.id]: {
                                            ...val,
                                            stockQuantity: total,
                                            colorVariants: updatedVariants,
                                          },
                                        }));
                                      }}
                                      className="w-12 text-center font-mono font-semibold text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded py-0.5 tabular-nums focus:outline-none focus:border-[#0F0F10]"
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="p-4 border-t border-[#E5E7EB] bg-[#F9FAFB] flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowMonthlyStockModal(false)}
                        className="px-4 py-2 rounded-lg text-xs font-medium text-[#6B7280] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSavingBulkStock}
                        onClick={handleSaveBulkStock}
                        className="px-4 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 bg-[#0F0F10] hover:bg-[#1F2937] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isSavingBulkStock ? 'Saving...' : 'Save All Stocks'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ----------------- TAB 4: DELIVERY & POLICIES ----------------- */}
          {activeTab === 'delivery' && deliveryPolicy && (
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-6 max-w-3xl">
              <h2 className="font-semibold text-[20px] tracking-[-0.02em] text-[#0F0F10] mb-1">
                Delivery & Policies
              </h2>
              <p className="text-xs text-[#6B7280] mb-6">
                ডেলিভারি চার্জ, সময়সীমা ও রিটার্ন পলিসি সেটিংস।
              </p>

              <form onSubmit={handleSaveDeliveryPolicy} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Inside Dhaka Cost (BDT)
                    </label>
                    <input
                      type="number"
                      value={deliveryPolicy.insideDhakaCost}
                      onChange={(e) =>
                        setDeliveryPolicy({
                          ...deliveryPolicy,
                          insideDhakaCost: Number(e.target.value),
                        })
                      }
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 font-mono font-semibold text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Outside Dhaka Cost (BDT)
                    </label>
                    <input
                      type="number"
                      value={deliveryPolicy.outsideDhakaCost}
                      onChange={(e) =>
                        setDeliveryPolicy({
                          ...deliveryPolicy,
                          outsideDhakaCost: Number(e.target.value),
                        })
                      }
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 font-mono font-semibold text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Dhaka Timeframe
                    </label>
                    <input
                      type="text"
                      value={deliveryPolicy.deliveryTimeDhaka}
                      onChange={(e) =>
                        setDeliveryPolicy({
                          ...deliveryPolicy,
                          deliveryTimeDhaka: e.target.value,
                        })
                      }
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Outside Dhaka Timeframe
                    </label>
                    <input
                      type="text"
                      value={deliveryPolicy.deliveryTimeOutside}
                      onChange={(e) =>
                        setDeliveryPolicy({
                          ...deliveryPolicy,
                          deliveryTimeOutside: e.target.value,
                        })
                      }
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Cash on Delivery & Advance Payment Rule
                  </label>
                  <textarea
                    rows={2}
                    value={deliveryPolicy.advancePaymentNote}
                    onChange={(e) =>
                      setDeliveryPolicy({
                        ...deliveryPolicy,
                        advancePaymentNote: e.target.value,
                      })
                    }
                    className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg p-3 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Return & Replacement Policy
                  </label>
                  <textarea
                    rows={2}
                    value={deliveryPolicy.returnPolicyText}
                    onChange={(e) =>
                      setDeliveryPolicy({
                        ...deliveryPolicy,
                        returnPolicyText: e.target.value,
                      })
                    }
                    className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg p-3 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Active Notice
                  </label>
                  <input
                    type="text"
                    value={deliveryPolicy.specialNotice}
                    onChange={(e) =>
                      setDeliveryPolicy({
                        ...deliveryPolicy,
                        specialNotice: e.target.value,
                      })
                    }
                    className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Policy</span>
                </button>
              </form>
            </div>
          )}

          {/* ----------------- TAB: INSIGHTS & ANALYTICS ----------------- */}
          {activeTab === 'insights' && (
            <AdminInsightsView authToken={authToken} sessions={sessions} />
          )}

          {/* ----------------- TAB: LOGIN HISTORY ----------------- */}
          {activeTab === 'history' &&
            (currentUser?.isOwner || currentUser?.role === 'superadmin') && (
              <AdminLoginHistoryView authToken={authToken || ''} showToast={showToast} />
            )}

          {/* ----------------- TAB 5: BRANDING CUSTOMIZER ----------------- */}
          {activeTab === 'branding' && branding && (
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-6 max-w-3xl">
              <h2 className="font-semibold text-[20px] tracking-[-0.02em] text-[#0F0F10] mb-1">
                Widget Branding
              </h2>
              <p className="text-xs text-[#6B7280] mb-6">
                স্টোরফ্রন্ট চ্যাট উইজেটের লোগো, রঙ ও ওয়েলকাম মেসেজ।
              </p>

              <form onSubmit={handleSaveBranding} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Store Brand Name
                    </label>
                    <input
                      type="text"
                      value={branding.storeName}
                      onChange={(e) => setBranding({ ...branding, storeName: e.target.value })}
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Widget Header Title
                    </label>
                    <input
                      type="text"
                      value={branding.widgetTitle}
                      onChange={(e) =>
                        setBranding({ ...branding, widgetTitle: e.target.value })
                      }
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="bg-[#F9FAFB] p-4 rounded-xl border border-[#E5E7EB]">
                  <div className="flex items-center justify-between mb-3">
                    <label className="block text-xs font-semibold text-[#111827]">
                      Store Logo
                    </label>
                    {branding.logoUrl && (
                      <button
                        type="button"
                        onClick={async () => {
                          setBranding({ ...branding, logoUrl: '' });
                          try {
                            await fetch('/api/admin/branding/logo', {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${authToken}`,
                              },
                              body: JSON.stringify({ logoUrl: '' }),
                            });
                            showToast('লোগো মুছে ফেলা হয়েছে');
                          } catch (err) {}
                        }}
                        className="text-[11px] text-[#DC2626] hover:underline font-medium cursor-pointer"
                      >
                        Remove Logo
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    {branding.logoUrl ? (
                      <div className="w-16 h-16 rounded-xl border border-[#E5E7EB] bg-white overflow-hidden shrink-0 flex items-center justify-center p-1">
                        <img src={branding.logoUrl} alt="Logo Preview" className="w-full h-full object-contain" />
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-xl border border-dashed border-[#D1D5DB] bg-white shrink-0 flex flex-col items-center justify-center text-[#6B7280] gap-1">
                        <Package className="w-4 h-4" />
                        <span className="text-[10px]">No logo</span>
                      </div>
                    )}

                    <div className="flex-1 w-full space-y-2">
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const ext = file.name.split('.').pop()?.toLowerCase() || '';
                            const allowedExts = new Set(['jpg', 'jpeg', 'png', 'webp']);
                            const allowedMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
                            if (!allowedExts.has(ext) || !allowedMimes.has(String(file.type || '').toLowerCase())) {
                              showToast('⚠️ শুধুমাত্র JPG, PNG অথবা WEBP লোগো আপলোড করা যাবে।');
                              e.target.value = '';
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              const img = new Image();
                              img.onload = async () => {
                                const canvas = document.createElement('canvas');
                                const maxDim = 300;
                                let width = img.width;
                                let height = img.height;
                                if (width > height) {
                                  if (width > maxDim) {
                                    height = Math.round((height * maxDim) / width);
                                    width = maxDim;
                                  }
                                } else {
                                  if (height > maxDim) {
                                    width = Math.round((width * maxDim) / height);
                                    height = maxDim;
                                  }
                                }
                                canvas.width = width;
                                canvas.height = height;
                                const ctx = canvas.getContext('2d');
                                if (ctx) {
                                  ctx.drawImage(img, 0, 0, width, height);
                                  const compressedDataUrl = canvas.toDataURL('image/png', 0.9);
                                  setBranding((prev: any) => ({ ...prev, logoUrl: compressedDataUrl }));

                                  try {
                                    const res = await fetch('/api/admin/branding/logo', {
                                      method: 'POST',
                                      headers: {
                                        'Content-Type': 'application/json',
                                        Authorization: `Bearer ${authToken}`,
                                      },
                                      body: JSON.stringify({ logoUrl: compressedDataUrl }),
                                    });
                                    if (res.ok) {
                                      showToast('লোগো সফলভাবে আপলোড ও সেভ হয়েছে!');
                                    }
                                  } catch (err) {
                                    showToast('লোগো লোকাল প্রিভিউতে সেট হয়েছে');
                                  }
                                }
                              };
                              img.src = event.target?.result as string;
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] file:mr-3 file:py-1 file:px-3 file:rounded file:border file:border-[#E5E7EB] file:text-[11px] file:font-medium file:bg-[#F9FAFB] file:text-[#111827] hover:file:bg-[#F3F4F6] cursor-pointer"
                      />

                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          placeholder="অথবা লোগো URL (https://...)"
                          value={branding.logoUrl?.startsWith('data:') ? '' : (branding.logoUrl || '')}
                          onChange={(e) => setBranding({ ...branding, logoUrl: e.target.value })}
                          className="flex-1 text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-1.5 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10]"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!branding.logoUrl) return;
                            try {
                              const res = await fetch('/api/admin/branding/logo', {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  Authorization: `Bearer ${authToken}`,
                                },
                                body: JSON.stringify({ logoUrl: branding.logoUrl }),
                              });
                              if (res.ok) {
                                showToast('লোগো লিংক সেভ হয়েছে!');
                              }
                            } catch (err) {
                              showToast('লোগো লিংক সেট হয়েছে');
                            }
                          }}
                          className="px-3 py-1.5 bg-[#0F0F10] hover:bg-[#1F2937] text-white font-medium text-xs rounded-lg transition-colors shrink-0 cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Primary Theme Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={branding.primaryColor || '#ECA548'}
                        onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                        className="w-9 h-9 rounded-lg cursor-pointer border border-[#E5E7EB] p-0.5 bg-white"
                      />
                      <input
                        type="text"
                        value={branding.primaryColor || '#ECA548'}
                        onChange={(e) => setBranding({ ...branding, primaryColor: e.target.value })}
                        className="w-full text-xs font-mono bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Header Text Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={branding.headerTextColor || '#262626'}
                        onChange={(e) => setBranding({ ...branding, headerTextColor: e.target.value })}
                        className="w-9 h-9 rounded-lg cursor-pointer border border-[#E5E7EB] p-0.5 bg-white"
                      />
                      <input
                        type="text"
                        value={branding.headerTextColor || '#262626'}
                        onChange={(e) => setBranding({ ...branding, headerTextColor: e.target.value })}
                        className="w-full text-xs font-mono bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Widget Font Family
                  </label>
                  <select
                    value={branding.fontFamily || 'sans-serif'}
                    onChange={(e) => setBranding({ ...branding, fontFamily: e.target.value })}
                    className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10]"
                  >
                    <option value="sans-serif">System Default (Sans-serif)</option>
                    <option value="'Inter', sans-serif">Inter</option>
                    <option value="'Roboto', sans-serif">Roboto</option>
                    <option value="'Poppins', sans-serif">Poppins</option>
                    <option value="'Noto Sans Bengali', sans-serif">Noto Sans Bengali</option>
                    <option value="'Playfair Display', serif">Playfair Display (Serif)</option>
                    <option value="monospace">Monospace</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Welcome Greeting
                  </label>
                  <textarea
                    rows={3}
                    value={branding.welcomeMessage}
                    onChange={(e) =>
                      setBranding({ ...branding, welcomeMessage: e.target.value })
                    }
                    className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg p-3 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">
                    Quick-Reply Buttons (Comma separated)
                  </label>
                  <input
                    type="text"
                    value={branding.quickReplies.join(', ')}
                    onChange={(e) =>
                      setBranding({
                        ...branding,
                        quickReplies: e.target.value.split(',').map((s) => s.trim()),
                      })
                    }
                    className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Branding</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ----------------- TAB 8: INTEGRATIONS ----------------- */}
          {activeTab === 'integrations' && (
            <div className="space-y-6 max-w-4xl">
              <div className="border-b border-[#E5E7EB] pb-4">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#0F0F10]">
                  Integrations
                </h2>
                <p className="text-xs text-[#6B7280] mt-1">
                  Configure messaging channels, courier fulfillment, payment gateway, cloud sync, and live voice engines.
                </p>
              </div>

              <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 md:p-6">
                <form onSubmit={handleSaveIntegrations} className="space-y-5">
                  {/* Telegram Instant Mobile Notifications */}
                  <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#0F0F10] text-white flex items-center justify-center font-mono font-semibold text-xs shrink-0">
                          TG
                        </div>
                        <div>
                          <h3 className="font-semibold text-sm text-[#111827]">
                            Telegram Mobile Alerts
                          </h3>
                          <p className="text-xs text-[#6B7280]">
                            ওয়েবসাইটে কাস্টমার মেসেজ বা অর্ডার এলে তাৎক্ষণিক অ্যালার্ট পান।
                          </p>
                        </div>
                      </div>
                      {(hasTelegramBotToken || telegramBotTokenInput) && telegramChatId && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-[#F9FAFB] text-[#065F46] border border-[#E5E7EB] shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                          Active
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Telegram Bot Token
                        </label>
                        <input
                          type="password"
                          value={telegramBotTokenInput}
                          onChange={(e) => setTelegramBotTokenInput(e.target.value)}
                          placeholder={hasTelegramBotToken ? '•••••••••••• (Leave blank to keep current)' : '7123456789:AAH...'}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Support Group / Chat ID
                        </label>
                        <input
                          type="text"
                          value={telegramChatId}
                          onChange={(e) => setTelegramChatId(e.target.value)}
                          placeholder="-5487582348, 8032148453"
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDetectTelegramChats}
                        disabled={isDetectingTelegram}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB] transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Search className="w-3.5 h-3.5 text-[#6B7280]" />
                        <span>{isDetectingTelegram ? 'Detecting...' : 'Auto-Detect Group ID'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleTestTelegram}
                        disabled={isTestingTelegram}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isTestingTelegram ? 'Sending...' : 'Send Test Alert'}</span>
                      </button>
                      <span className="text-[11px] text-[#6B7280]">
                        গ্রুপ আইডিতে মাইনাস (-) থাকে; একাধিক আইডি কমা দিয়ে দিন।
                      </span>
                    </div>

                    {detectedChats.length > 0 && (
                      <div className="p-3 bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg text-xs space-y-2">
                        <span className="font-medium text-[#111827] text-xs block">
                          Detected Telegram Chats
                        </span>
                        <div className="space-y-1.5">
                          {detectedChats.map((c) => (
                            <div key={c.id} className="flex items-center justify-between bg-white p-2 rounded-lg border border-[#E5E7EB]">
                              <span className="font-medium text-[#111827] text-xs truncate max-w-xs">
                                {c.type === 'group' || c.type === 'supergroup' ? 'Group: ' : 'Private: '}
                                {c.title} <code className="text-[#6B7280] font-mono text-[11px]">({c.id})</code>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setTelegramChatId(c.id);
                                  showToast(`সাপোর্ট গ্রুপ আইডি সেট করা হয়েছে: ${c.id}`);
                                }}
                                className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white cursor-pointer shrink-0"
                              >
                                Use Chat ID
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Facebook Pages & Direct Messenger Sync */}
                  <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                          </svg>
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-sm text-[#111827]">
                              Facebook Pages & Messenger
                            </h3>
                            {facebookMessengerEnabled ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F9FAFB] text-[#065F46] border border-[#E5E7EB]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                                Messages ON
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F9FAFB] text-[#DC2626] border border-[#E5E7EB]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
                                Messages OFF
                              </span>
                            )}
                            {facebookConnectedPages.length > 0 && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-medium bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB]">
                                {facebookConnectedPages.filter((p) => p.enabled).length}/{facebookConnectedPages.length} Pages Active
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            Facebook লগইনের মাধ্যমে পেজের মেসেজ ও ছবি সরাসরি সার্ভারে সিঙ্ক করুন।
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <div
                          onClick={() => !isTogglingFacebookMessenger && handleToggleFacebookMessenger(!facebookMessengerEnabled)}
                          className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-2 cursor-pointer transition-colors select-none ${
                            facebookMessengerEnabled
                              ? 'bg-[#F9FAFB] border-[#E5E7EB] text-[#111827]'
                              : 'bg-[#F3F4F6] border-[#E5E7EB] text-[#6B7280]'
                          } ${isTogglingFacebookMessenger ? 'opacity-60 pointer-events-none' : ''}`}
                          title="Facebook পেজ থেকে মেসেজ সার্ভারে আসা ON/OFF করুন"
                        >
                          <span className="text-[11px] font-medium">
                            {isTogglingFacebookMessenger
                              ? 'Updating...'
                              : facebookMessengerEnabled
                              ? 'Messages ON'
                              : 'Messages OFF'}
                          </span>
                          <div className={`relative w-8 h-4.5 rounded-full transition-colors ${facebookMessengerEnabled ? 'bg-[#0F0F10]' : 'bg-[#D1D5DB]'}`}>
                            <span
                              className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                                facebookMessengerEnabled ? 'translate-x-3.5' : 'translate-x-0'
                              }`}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleConnectFacebookPagesWithLogin}
                          disabled={isConnectingFacebookPages}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          {isConnectingFacebookPages ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24">
                              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                            </svg>
                          )}
                          <span>
                            {isConnectingFacebookPages
                              ? 'Connecting...'
                              : facebookConnectedUserName
                              ? 'Re-Sync Pages'
                              : 'Connect with Facebook'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={handleFetchFacebookLiveDetails}
                          disabled={isCheckingFacebookLive}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isCheckingFacebookLive ? 'animate-spin' : ''}`} />
                          <span>{isCheckingFacebookLive ? 'Checking...' : 'Test API'}</span>
                        </button>
                      </div>
                    </div>

                    {(facebookConnectedUserName || facebookConnectedPages.length > 0) && (
                      <div className="p-3.5 bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg space-y-2.5">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-xs font-medium text-[#111827]">
                            Connected Account: {facebookConnectedUserName || 'Facebook Admin'}
                          </span>
                          <span className="text-[11px] text-[#6B7280]">
                            প্রতিটি পেজ আলাদাভাবে ON/OFF করা যাবে
                          </span>
                        </div>
                        {facebookConnectedPages.length > 0 ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {facebookConnectedPages.map((pg) => (
                              <div
                                key={pg.id}
                                className={`p-2.5 rounded-lg border flex items-center justify-between gap-2.5 ${
                                  pg.enabled ? 'bg-white border-[#E5E7EB]' : 'bg-[#F3F4F6] border-[#E5E7EB] opacity-75'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {pg.pictureUrl ? (
                                    <img
                                      src={pg.pictureUrl}
                                      alt={pg.name}
                                      className="w-8 h-8 rounded-full border border-[#E5E7EB] object-cover shrink-0"
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-xs font-semibold shrink-0">
                                      FB
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium text-[#111827] truncate">{pg.name}</p>
                                    <p className="text-[10px] text-[#6B7280] font-mono tabular-nums truncate">
                                      ID: {pg.id} {pg.webhookSubscribed ? '• Subscribed' : ''}
                                    </p>
                                  </div>
                                </div>
                                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                                  <input
                                    type="checkbox"
                                    checked={pg.enabled}
                                    disabled={togglingFbPageId === pg.id}
                                    onChange={(e) => handleToggleSingleFacebookPage(pg.id, e.target.checked)}
                                    className="sr-only peer"
                                  />
                                  <div className="w-9 h-5 bg-[#E5E7EB] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D1D5DB] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0F0F10]"></div>
                                </label>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-2.5">
                            এই Facebook অ্যাকাউন্টে কোনো Page পাওয়া যায়নি বা <code>pages_show_list</code> পারমিশন দেওয়া হয়নি।
                          </p>
                        )}
                      </div>
                    )}

                    <div className="p-3.5 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB] space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <span className="font-medium text-xs text-[#111827] block">
                            Messenger AI Auto-Reply
                          </span>
                          <span className="text-[11px] text-[#6B7280]">
                            চালু রাখলে মেসেজ আসার সাথে সাথে AI উত্তর দেবে; বন্ধ রাখলে ইনবক্স থেকে ম্যানুয়ালি রিপ্লাই দেওয়া যাবে।
                          </span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={facebookAutoReplyEnabled}
                            disabled={isTogglingFacebookMessenger}
                            onChange={(e) =>
                              handleToggleFacebookMessenger(facebookMessengerEnabled, e.target.checked)
                            }
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-[#E5E7EB] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D1D5DB] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0F0F10]"></div>
                        </label>
                      </div>

                      <div className="pt-2.5 border-t border-[#E5E7EB] grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-[#374151] mb-1">
                            Meta Webhook Callback URL
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              readOnly
                              value={
                                facebookWebhookUrl ||
                                (typeof window !== 'undefined'
                                  ? `${window.location.origin}/api/facebook/webhook`
                                  : '/api/facebook/webhook')
                              }
                              className="w-full text-[11px] bg-white border border-[#E5E7EB] rounded-lg px-2.5 py-1.5 text-[#374151] font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const url =
                                  facebookWebhookUrl || `${window.location.origin}/api/facebook/webhook`;
                                navigator.clipboard.writeText(url);
                                showToast('Facebook Webhook URL কপি হয়েছে!');
                              }}
                              className="px-2.5 py-1.5 bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] rounded-lg text-[11px] font-medium text-[#374151] cursor-pointer shrink-0"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-[#374151] mb-1">
                            Webhook Verify Token
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={facebookWebhookVerifyToken}
                              onChange={(e) => setFacebookWebhookVerifyToken(e.target.value)}
                              className="w-full text-[11px] bg-white border border-[#E5E7EB] rounded-lg px-2.5 py-1.5 text-[#374151] font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(facebookWebhookVerifyToken);
                                showToast('Verify Token কপি হয়েছে!');
                              }}
                              className="px-2.5 py-1.5 bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] rounded-lg text-[11px] font-medium text-[#374151] cursor-pointer shrink-0"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {facebookTokenError && (
                      <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E] flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-semibold text-[#78350F]">ফেসবুক টোকেনের মেয়াদ শেষ বা অবৈধ:</p>
                          <p className="text-[11px] font-mono break-all">{facebookTokenError}</p>
                        </div>
                      </div>
                    )}

                    {facebookLiveStats && (
                      <div className="p-3 bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg text-xs flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          {facebookLiveStats.pictureUrl ? (
                            <img src={facebookLiveStats.pictureUrl} alt="Page avatar" className="w-8 h-8 rounded-full border border-[#E5E7EB] object-cover" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#2563EB] text-white flex items-center justify-center font-semibold text-xs">FB</div>
                          )}
                          <div>
                            <p className="font-semibold text-[#111827] text-xs">
                              {facebookLiveStats.name} <span className="text-[10px] text-[#6B7280] font-normal">({facebookLiveStats.category || 'Page'})</span>
                            </p>
                            <p className="text-[10px] text-[#6B7280] font-mono">
                              Page ID: {facebookLiveStats.id}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-medium text-[#111827]">
                          <span className="bg-white px-2.5 py-1 rounded-md border border-[#E5E7EB] font-mono tabular-nums">
                            Followers: {facebookLiveStats.followersCount || 0}
                          </span>
                          <span className="bg-white px-2.5 py-1 rounded-md border border-[#E5E7EB] font-mono tabular-nums">
                            Likes: {facebookLiveStats.fanCount || 0}
                          </span>
                          <span className="bg-white text-[#065F46] px-2.5 py-1 rounded-md border border-[#E5E7EB] flex items-center gap-1">
                            <Check className="w-3 h-3 text-[#10B981]" /> Graph API Active
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Primary Facebook Page ID
                        </label>
                        <input
                          type="text"
                          value={facebookPageIdInput}
                          onChange={(e) => setFacebookPageIdInput(e.target.value)}
                          placeholder="Enter Facebook Page ID"
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Primary Facebook Page Name
                        </label>
                        <input
                          type="text"
                          value={facebookPageNameInput}
                          onChange={(e) => setFacebookPageNameInput(e.target.value)}
                          placeholder="Gift Ghor"
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Meta App ID
                        </label>
                        <input
                          type="text"
                          value={facebookAppIdInput}
                          onChange={(e) => setFacebookAppIdInput(e.target.value)}
                          placeholder="Enter Meta App ID"
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Meta App Secret
                        </label>
                        <input
                          type="password"
                          value={facebookAppSecretInput}
                          onChange={(e) => setFacebookAppSecretInput(e.target.value)}
                          placeholder={hasFacebookAppSecret ? '•••••••••••• (Configured)' : 'Enter App Secret'}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div className="md:col-span-2 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-medium text-[#374151]">
                            Page Access Token (Manual Fallback)
                          </label>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {facebookTokenError ? (
                              <span className="text-[10px] font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 rounded-md">
                                Token Expired
                              </span>
                            ) : hasFacebookAccessToken ? (
                              <>
                                <span className="text-[10px] font-medium text-[#065F46] bg-[#F9FAFB] border border-[#E5E7EB] px-2 py-0.5 rounded-md">
                                  Synced & Locked
                                </span>
                                {facebookTokenUpdatedAt && (
                                  <span className="text-[10px] text-[#6B7280] font-mono tabular-nums">
                                    Updated: {new Date(facebookTokenUpdatedAt).toLocaleDateString()}
                                  </span>
                                )}
                              </>
                            ) : null}
                          </div>
                        </div>
                        <input
                          type="password"
                          value={facebookAccessTokenInput}
                          onChange={(e) => setFacebookAccessTokenInput(e.target.value)}
                          placeholder={hasFacebookAccessToken ? '•••••••••••• (Page Token Saved)' : 'Enter Page Access Token'}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleExchangeFacebookToken}
                            disabled={isExchangingFacebookToken || (!facebookAccessTokenInput && !hasFacebookAccessToken)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{isExchangingFacebookToken ? 'Converting...' : 'Convert to Permanent Token'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleDisconnectMessengerWebhook}
                            disabled={isDisconnectingMessenger}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <span>{isDisconnectingMessenger ? 'Unsubscribing...' : 'Unsubscribe Webhook'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Steadfast Courier Section */}
                  <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white space-y-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] text-[#111827] flex items-center justify-center shrink-0">
                        <Package className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-sm text-[#111827]">Steadfast Courier API</h3>
                        <p className="text-xs text-[#6B7280]">Automated order booking and parcel tracking.</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Steadfast API Key
                        </label>
                        <input
                          type="text"
                          value={steadfastApiKey}
                          onChange={(e) => setSteadfastApiKey(e.target.value)}
                          placeholder="Enter API Key"
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Steadfast Secret Key
                        </label>
                        <input
                          type="password"
                          value={steadfastSecretKeyInput}
                          onChange={(e) => setSteadfastSecretKeyInput(e.target.value)}
                          placeholder={hasSteadfastSecretKey ? '•••••••••••• (Leave blank to keep current)' : 'Enter Secret Key'}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* PayStation Payment Gateway Section */}
                  <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#0F0F10] text-white flex items-center justify-center shrink-0">
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-sm text-[#111827]">PayStation Payment Gateway</h3>
                          <p className="text-xs text-[#6B7280]">bKash, Nagad, Rocket এবং কার্ড পেমেন্ট লিংক জেনারেট করুন।</p>
                        </div>
                      </div>
                      {paystationMerchantIdInput && hasPaystationPassword && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-[#F9FAFB] text-[#065F46] border border-[#E5E7EB] shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                          Configured
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Merchant ID
                        </label>
                        <input
                          type="text"
                          value={paystationMerchantIdInput}
                          onChange={(e) => setPaystationMerchantIdInput(e.target.value)}
                          placeholder="e.g. 101-..."
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Merchant Password
                        </label>
                        <input
                          type="password"
                          value={paystationPasswordInput}
                          onChange={(e) => setPaystationPasswordInput(e.target.value)}
                          placeholder={hasPaystationPassword ? '•••••••••••• (Leave blank to keep current)' : 'Enter PayStation Password'}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Resend API & Business Domain Email */}
                  <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#0F0F10] text-white flex items-center justify-center shrink-0">
                          <Mail className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-sm text-[#111827]">
                              Resend API (support@giftghorbd.com)
                            </h3>
                            {hasResendApiKey ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F9FAFB] text-[#065F46] border border-[#E5E7EB]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                                Connected
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                                Pending Key
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            ডিজিটাল অর্ডার রসিদ ও অটোমেটেড ইমেইল নোটিফিকেশনের জন্য ব্যবহৃত হয়।
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-medium text-[#374151]">
                          Resend API Key (re_...)
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowResendApiKey(!showResendApiKey)}
                          className="text-[11px] text-[#374151] hover:text-[#0F0F10] flex items-center gap-1 cursor-pointer font-medium"
                        >
                          {showResendApiKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          <span>{showResendApiKey ? 'Hide' : 'Show'}</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type={showResendApiKey ? 'text' : 'password'}
                          value={resendApiKeyInput}
                          onChange={(e) => setResendApiKeyInput(e.target.value)}
                          placeholder={hasResendApiKey ? '•••••••••••• (Active or saved)' : 're_123456789_abcdef...'}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                        <button
                          type="button"
                          disabled={isTestingEmail}
                          onClick={handleTestEmail}
                          className="px-3.5 py-2 bg-[#0F0F10] hover:bg-[#1F2937] disabled:opacity-50 text-white font-medium rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                        >
                          {isTestingEmail ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>Send Test Email</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Zendesk Support REST API v2 & Webhook Integration */}
                  <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#0F0F10] text-white flex items-center justify-center font-mono font-semibold text-xs shrink-0">
                          ZD
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-sm text-[#111827]">
                              Zendesk Support & Conversations API
                            </h3>
                            {zendeskEnabled ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F9FAFB] text-[#065F46] border border-[#E5E7EB]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                                ON ({zendeskSubdomain || 'Zendesk'})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F9FAFB] text-[#DC2626] border border-[#E5E7EB]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
                                OFF
                              </span>
                            )}
                            {hasZendeskWebhookSigningSecret && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-[#F9FAFB] text-[#111827] border border-[#E5E7EB]">
                                HMAC-SHA256 Verified
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            REST API v2 এবং Conversations ওয়েবহুকের মাধ্যমে টিকেট ও মেসেজ সিঙ্ক।
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <div
                          onClick={() => !isTogglingZendesk && handleToggleZendeskEnabled(!zendeskEnabled)}
                          className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-2 cursor-pointer transition-colors select-none ${
                            zendeskEnabled
                              ? 'bg-[#F9FAFB] border-[#E5E7EB] text-[#111827]'
                              : 'bg-[#F3F4F6] border-[#E5E7EB] text-[#6B7280]'
                          } ${isTogglingZendesk ? 'opacity-60 pointer-events-none' : ''}`}
                          title="Zendesk থেকে মেসেজ সার্ভারে আসা ON/OFF করুন"
                        >
                          <span className="text-[11px] font-medium">
                            {isTogglingZendesk
                              ? 'Updating...'
                              : zendeskEnabled
                              ? 'Messages ON'
                              : 'Messages OFF'}
                          </span>
                          <div className={`relative w-8 h-4.5 rounded-full transition-colors ${zendeskEnabled ? 'bg-[#0F0F10]' : 'bg-[#D1D5DB]'}`}>
                            <span
                              className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                                zendeskEnabled ? 'translate-x-3.5' : 'translate-x-0'
                              }`}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleTestZendeskConnection}
                          disabled={isTestingZendesk || !zendeskSubdomain.trim() || !zendeskEmail.trim()}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isTestingZendesk ? 'animate-spin' : ''}`} />
                          <span>{isTestingZendesk ? 'Testing...' : 'Test API'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleAutoProvisionZendeskWebhook}
                          disabled={isProvisioningZendeskWebhook || !zendeskSubdomain.trim() || !zendeskEmail.trim()}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{isProvisioningZendeskWebhook ? 'Provisioning...' : 'Auto-Create Webhook'}</span>
                        </button>
                      </div>
                    </div>

                    {zendeskTestBanner && (
                      <div
                        className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                          zendeskTestBanner.ok
                            ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                            : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                        }`}
                      >
                        {zendeskTestBanner.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                        )}
                        <span>{zendeskTestBanner.text}</span>
                      </div>
                    )}

                    {/* Zendesk Conversations API v2 */}
                    <div className="p-4 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB] space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-xs text-[#111827]">
                              Zendesk Conversations API v2
                            </span>
                            {hasZendeskSunCoSecret && zendeskSunCoAppId ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-white text-[#065F46] border border-[#E5E7EB]">
                                Credentials Active
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-white text-[#6B7280] border border-[#E5E7EB]">
                                Optional
                              </span>
                            )}
                            {hasZendeskSunCoWebhookSecret && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-white text-[#111827] border border-[#E5E7EB]">
                                X-API-Key Active
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#6B7280] mt-0.5">
                            App ID, Key ID (<code className="font-mono">app_...</code>) ও Secret দিয়ে মেসেজিং ও চ্যানেল সিঙ্ক করুন।
                          </p>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          <button
                            type="button"
                            onClick={handleTestSunCoConnection}
                            disabled={isTestingSunCo || !zendeskSunCoAppId.trim() || !zendeskSunCoKeyId.trim()}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white hover:bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB] transition-colors flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${isTestingSunCo ? 'animate-spin' : ''}`} />
                            <span>{isTestingSunCo ? 'Testing...' : 'Test Conversations API'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAutoProvisionSunCoWebhook}
                            disabled={isProvisioningSunCoWebhook || !zendeskSunCoAppId.trim() || !zendeskSunCoKeyId.trim()}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{isProvisioningSunCoWebhook ? 'Provisioning...' : 'Auto-Create Conversations Webhook'}</span>
                          </button>
                        </div>
                      </div>

                      {sunCoTestBanner && (
                        <div
                          className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                            sunCoTestBanner.ok
                              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                          }`}
                        >
                          {sunCoTestBanner.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0 mt-0.5" />
                          )}
                          <span>{sunCoTestBanner.text}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-[#374151] mb-1">
                            Zendesk App ID
                          </label>
                          <input
                            type="text"
                            value={zendeskSunCoAppId}
                            onChange={(e) => setZendeskSunCoAppId(e.target.value)}
                            placeholder="6ae64508dbdbece0cebc9998"
                            className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10]"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-[#374151] mb-1">
                            Conversations Key ID
                          </label>
                          <input
                            type="text"
                            value={zendeskSunCoKeyId}
                            onChange={(e) => setZendeskSunCoKeyId(e.target.value)}
                            placeholder="app_..."
                            className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10]"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] font-medium text-[#374151]">
                              Conversations API Secret Key
                            </label>
                            <div className="flex items-center gap-2">
                              {hasZendeskSunCoSecret && (
                                <span className="text-[10px] font-medium text-[#065F46] bg-white border border-[#E5E7EB] px-2 py-0.5 rounded-md">
                                  Secret Saved
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setShowZendeskSunCoSecret(!showZendeskSunCoSecret)}
                                className="text-[11px] text-[#374151] hover:text-[#0F0F10] flex items-center gap-1 cursor-pointer font-medium"
                              >
                                {showZendeskSunCoSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                <span>{showZendeskSunCoSecret ? 'Hide' : 'Show'}</span>
                              </button>
                            </div>
                          </div>
                          <input
                            type={showZendeskSunCoSecret ? 'text' : 'password'}
                            value={zendeskSunCoSecretInput}
                            onChange={(e) => setZendeskSunCoSecretInput(e.target.value)}
                            placeholder={
                              hasZendeskSunCoSecret
                                ? '•••••••••••• (Leave blank to keep current)'
                                : 'Enter Zendesk Conversations API Secret'
                            }
                            className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10]"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] font-medium text-[#374151]">
                              Conversations Webhook Shared Secret (<code className="font-mono">X-API-Key</code>)
                            </label>
                            <div className="flex items-center gap-2">
                              {hasZendeskSunCoWebhookSecret && (
                                <span className="text-[10px] font-medium text-[#065F46] bg-white border border-[#E5E7EB] px-2 py-0.5 rounded-md">
                                  X-API-Key Verified
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setShowZendeskSunCoWebhookSecret(!showZendeskSunCoWebhookSecret)}
                                className="text-[11px] text-[#374151] hover:text-[#0F0F10] flex items-center gap-1 cursor-pointer font-medium"
                              >
                                {showZendeskSunCoWebhookSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                <span>{showZendeskSunCoWebhookSecret ? 'Hide' : 'Show'}</span>
                              </button>
                            </div>
                          </div>
                          <input
                            type={showZendeskSunCoWebhookSecret ? 'text' : 'password'}
                            value={zendeskSunCoWebhookSecretInput}
                            onChange={(e) => setZendeskSunCoWebhookSecretInput(e.target.value)}
                            placeholder={
                              hasZendeskSunCoWebhookSecret
                                ? '•••••••••••• (Webhook Secret Saved)'
                                : 'Auto-saved or paste Shared Secret'
                            }
                            className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10]"
                          />
                        </div>
                      </div>

                      {(zendeskSunCoChannels.length > 0 || zendeskSunCoWebhookId || zendeskSunCoConnectedAt) && (
                        <div className="pt-2 border-t border-[#E5E7EB] flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          <span className="font-medium text-[#6B7280] mr-1">Connected Channels:</span>
                          {zendeskSunCoChannels.map((ch) => (
                            <span
                              key={ch.id}
                              className="px-2 py-0.5 rounded-md bg-white text-[#111827] border border-[#E5E7EB] font-medium"
                            >
                              {ch.type.toUpperCase()}: {ch.displayName}
                            </span>
                          ))}
                          {zendeskSunCoWebhookId && (
                            <span className="px-2 py-0.5 rounded-md bg-white text-[#065F46] border border-[#E5E7EB] font-mono">
                              WH: {zendeskSunCoWebhookId}
                            </span>
                          )}
                          {zendeskSunCoIntegrationId && (
                            <span className="px-2 py-0.5 rounded-md bg-white text-[#374151] border border-[#E5E7EB] font-mono">
                              INT: {zendeskSunCoIntegrationId}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Zendesk API v2 Credentials */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Zendesk Subdomain
                        </label>
                        <div className="flex items-center">
                          <input
                            type="text"
                            value={zendeskSubdomain}
                            onChange={(e) => setZendeskSubdomain(e.target.value)}
                            placeholder="giftghor"
                            className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-l-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                          />
                          <span className="px-2.5 py-2 bg-[#F3F4F6] border border-l-0 border-[#E5E7EB] rounded-r-lg text-[11px] text-[#6B7280] font-mono shrink-0">
                            .zendesk.com
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Zendesk Agent / Admin Email
                        </label>
                        <input
                          type="email"
                          value={zendeskEmail}
                          onChange={(e) => setZendeskEmail(e.target.value)}
                          placeholder="support@giftghorbd.com"
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-medium text-[#374151]">
                            Zendesk API Token
                          </label>
                          <div className="flex items-center gap-2">
                            {hasZendeskApiToken && (
                              <span className="text-[10px] font-medium text-[#065F46] bg-[#F9FAFB] border border-[#E5E7EB] px-2 py-0.5 rounded-md">
                                Token Saved
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowZendeskApiToken(!showZendeskApiToken)}
                              className="text-[11px] text-[#374151] hover:text-[#0F0F10] flex items-center gap-1 cursor-pointer font-medium"
                            >
                              {showZendeskApiToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                              <span>{showZendeskApiToken ? 'Hide' : 'Show'}</span>
                            </button>
                          </div>
                        </div>
                        <input
                          type={showZendeskApiToken ? 'text' : 'password'}
                          value={zendeskApiTokenInput}
                          onChange={(e) => setZendeskApiTokenInput(e.target.value)}
                          placeholder={hasZendeskApiToken ? '•••••••••••• (Leave blank to keep)' : 'Enter Zendesk API Token'}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                    </div>

                    {/* Zendesk Policy Toggles */}
                    <div className="p-4 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB] space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-medium text-xs text-[#111827] block">
                            1. Enable Zendesk Integration
                          </span>
                          <span className="text-[11px] text-[#6B7280]">
                            টিকেট সিঙ্ক, ইনবক্স রিপ্লাই এবং এস্কেলেশন টিকেট চালু রাখুন
                          </span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={zendeskEnabled}
                            disabled={isTogglingZendesk}
                            onChange={(e) => handleToggleZendeskEnabled(e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-[#E5E7EB] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D1D5DB] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0F0F10]"></div>
                        </label>
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-[#E5E7EB]">
                        <div>
                          <span className="font-medium text-xs text-[#111827] block">
                            2. AI Auto-Reply on Incoming Zendesk Tickets
                          </span>
                          <span className="text-[11px] text-[#6B7280]">
                            নতুন টিকেট বা কমেন্ট এলে AI স্বয়ংক্রিয়ভাবে উত্তর/ড্রাফট যোগ করবে
                          </span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={zendeskAutoReplyEnabled}
                            onChange={(e) => setZendeskAutoReplyEnabled(e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-[#E5E7EB] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D1D5DB] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0F0F10]"></div>
                        </label>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-[#E5E7EB]">
                        <div>
                          <span className="font-medium text-xs text-[#111827] block">
                            3. AI Reply Visibility Policy
                          </span>
                          <span className="text-[11px] text-[#6B7280]">
                            Internal Note শুধু এজেন্ট দেখবে; Public Reply কাস্টমারের কাছে ইমেইল যাবে
                          </span>
                        </div>
                        <select
                          value={zendeskReplyVisibility}
                          onChange={(e) => setZendeskReplyVisibility(e.target.value === 'public' ? 'public' : 'internal')}
                          className="text-xs font-medium bg-white border border-[#E5E7EB] rounded-lg px-3 py-1.5 text-[#111827] shrink-0 focus:outline-none focus:border-[#0F0F10]"
                        >
                          <option value="internal">Internal Note Draft (Recommended)</option>
                          <option value="public">Public Customer Reply (Direct Send)</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-[#E5E7EB]">
                        <div>
                          <span className="font-medium text-xs text-[#111827] block">
                            4. Default Website Widget Chats to Admin Handover
                          </span>
                          <span className="text-[11px] text-[#6B7280]">
                            চালু করলে নতুন ওয়েবসাইট চ্যাটও শুরুতে Admin Handover মোডে থাকবে
                          </span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={defaultWebChatsToAdminHandover}
                            onChange={(e) => setDefaultWebChatsToAdminHandover(e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-[#E5E7EB] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D1D5DB] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0F0F10]"></div>
                        </label>
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-[#E5E7EB]">
                        <div>
                          <span className="font-medium text-xs text-[#111827] block">
                            5. Escalate Web Live-Agent Requests to Zendesk Ticket
                          </span>
                          <span className="text-[11px] text-[#6B7280]">
                            ওয়েব চ্যাটে লাইভ এজেন্ট চাইলে স্বয়ংক্রিয়ভাবে Zendesk টিকেট তৈরি হবে
                          </span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={zendeskSyncHumanHandoverToTicket}
                            onChange={(e) => setZendeskSyncHumanHandoverToTicket(e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-[#E5E7EB] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#D1D5DB] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0F0F10]"></div>
                        </label>
                      </div>
                    </div>

                    {/* Zendesk Webhook Security & Tickets */}
                    <div className="p-4 bg-[#F9FAFB] rounded-lg border border-[#E5E7EB] space-y-3 text-xs">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="font-semibold text-[#111827] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#374151]" />
                          Webhook Endpoint & Security
                        </span>
                        {zendeskWebhookId && (
                          <span className="text-[10px] font-mono bg-white text-[#111827] border border-[#E5E7EB] px-2 py-0.5 rounded-md">
                            Webhook ID: {zendeskWebhookId}
                          </span>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#374151] mb-1">
                          Webhook Endpoint URL
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value={
                              zendeskWebhookUrl ||
                              (typeof window !== 'undefined' ? `${window.location.origin}/api/zendesk/webhook` : '/api/zendesk/webhook')
                            }
                            className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#374151] font-mono select-all"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const url = zendeskWebhookUrl || `${window.location.origin}/api/zendesk/webhook`;
                              navigator.clipboard.writeText(url);
                              showToast('Zendesk Webhook URL কপি করা হয়েছে!');
                            }}
                            className="px-3 py-2 bg-white hover:bg-[#F3F4F6] text-[#111827] font-medium rounded-lg border border-[#E5E7EB] flex items-center gap-1 shrink-0 cursor-pointer text-xs"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] font-medium text-[#374151]">
                              Webhook HMAC-SHA256 Signing Secret
                            </label>
                            <button
                              type="button"
                              onClick={() => setShowZendeskSigningSecret(!showZendeskSigningSecret)}
                              className="text-[10px] text-[#374151] hover:text-[#0F0F10] flex items-center gap-1 cursor-pointer"
                            >
                              {showZendeskSigningSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                              <span>{showZendeskSigningSecret ? 'Hide' : 'Show'}</span>
                            </button>
                          </div>
                          <input
                            type={showZendeskSigningSecret ? 'text' : 'password'}
                            value={zendeskWebhookSigningSecretInput}
                            onChange={(e) => setZendeskWebhookSigningSecretInput(e.target.value)}
                            placeholder={
                              hasZendeskWebhookSigningSecret
                                ? '•••••••••••• (Signing Secret Active)'
                                : 'Auto-filled or paste Zendesk secret'
                            }
                            className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10]"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-[11px] font-medium text-[#374151]">
                              Webhook Bearer Auth Token
                            </label>
                            <button
                              type="button"
                              onClick={generateClientBearerSecret}
                              className="text-[10px] text-[#2563EB] hover:underline font-medium cursor-pointer"
                            >
                              Generate New
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={zendeskWebhookBearerToken}
                              onChange={(e) => setZendeskWebhookBearerToken(e.target.value)}
                              placeholder="Bearer token"
                              className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(zendeskWebhookBearerToken);
                                showToast('Webhook Bearer Token কপি করা হয়েছে!');
                              }}
                              className="p-2 bg-white hover:bg-[#F3F4F6] rounded-lg border border-[#E5E7EB] text-[#374151] cursor-pointer shrink-0"
                              title="Copy Bearer Token"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={handleCreateZendeskTestTicket}
                            disabled={isCreatingZendeskTestTicket || !hasZendeskApiToken}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>{isCreatingZendeskTestTicket ? 'Creating...' : 'Create Test Ticket'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleFetchZendeskTickets}
                            disabled={isLoadingZendeskTickets || !hasZendeskApiToken}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${isLoadingZendeskTickets ? 'animate-spin' : ''}`} />
                            <span>Load Recent Tickets</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const sample = JSON.stringify(
                                {
                                  ticket_id: '{{ticket.id}}',
                                  subject: '{{ticket.title}}',
                                  status: '{{ticket.status}}',
                                  priority: '{{ticket.priority}}',
                                  requester_name: '{{ticket.requester.name}}',
                                  requester_email: '{{ticket.requester.email}}',
                                  latest_comment: '{{ticket.latest_public_comment}}',
                                  tags: '{{ticket.tags}}',
                                },
                                null,
                                2
                              );
                              navigator.clipboard.writeText(sample);
                              showToast('Zendesk Trigger JSON Payload কপি করা হয়েছে!');
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-[#F3F4F6] text-[#111827] border border-[#E5E7EB] transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>Copy Trigger JSON</span>
                          </button>
                        </div>
                        {zendeskBotUserId && (
                          <span className="text-[10px] text-[#6B7280] font-mono tabular-nums">
                            Bot Agent ID: #{zendeskBotUserId}
                          </span>
                        )}
                      </div>

                      {zendeskTickets.length > 0 && (
                        <div className="mt-2 border border-[#E5E7EB] bg-white rounded-lg overflow-hidden">
                          <div className="bg-[#F9FAFB] px-3 py-1.5 text-[11px] font-medium text-[#374151] border-b border-[#E5E7EB]">
                            Recent Zendesk Tickets ({zendeskTickets.length})
                          </div>
                          <div className="divide-y divide-[#E5E7EB] max-h-44 overflow-y-auto">
                            {zendeskTickets.map((tk) => (
                              <div key={tk.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] hover:bg-[#F9FAFB]">
                                <div className="min-w-0">
                                  <span className="font-mono font-semibold text-[#111827] mr-1.5">#{tk.id}</span>
                                  <span className="text-[#374151] font-medium truncate">{tk.subject}</span>
                                </div>
                                <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-medium bg-[#F3F4F6] text-[#374151] shrink-0">
                                  {tk.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Appwrite Cloud Database & Persistent Sync Section */}
                  <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#0F0F10] text-white flex items-center justify-center shrink-0">
                          <Database className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-sm text-[#111827]">
                              Appwrite Cloud Database
                            </h3>
                            {cloudSyncStatusState?.appwriteConfigured ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-medium bg-[#F9FAFB] text-[#065F46] border border-[#E5E7EB]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                                Connected ({cloudSyncStatusState.ordersCount ?? 0} Orders • {cloudSyncStatusState.sessionsCount ?? 0} Chats)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                                Not Configured
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            সকল অর্ডার, চ্যাট ও ক্রেডেনশিয়াল Appwrite-এ (<code className="font-mono">{appwriteDatabaseIdInput || 'Configured Database'}</code>) সিঙ্ক থাকে।
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleManualCloudSync}
                        disabled={isRunningCloudSync}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRunningCloudSync ? 'animate-spin' : ''}`} />
                        <span>{isRunningCloudSync ? 'Syncing...' : 'Sync All Data'}</span>
                      </button>
                    </div>

                    {cloudSyncResultBanner && (
                      <div
                        className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                          cloudSyncResultBanner.ok
                            ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                            : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                        }`}
                      >
                        {cloudSyncResultBanner.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                        )}
                        <span>{cloudSyncResultBanner.text}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Appwrite Endpoint
                        </label>
                        <input
                          type="text"
                          value={appwriteEndpointInput}
                          onChange={(e) => setAppwriteEndpointInput(e.target.value)}
                          placeholder="https://cloud.appwrite.io/v1"
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Appwrite Project ID
                        </label>
                        <input
                          type="text"
                          value={appwriteProjectIdInput}
                          onChange={(e) => setAppwriteProjectIdInput(e.target.value)}
                          placeholder="Enter Project ID"
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Appwrite Database ID
                        </label>
                        <input
                          type="text"
                          value={appwriteDatabaseIdInput}
                          onChange={(e) => setAppwriteDatabaseIdInput(e.target.value)}
                          placeholder="Enter Database ID"
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Appwrite API Key
                        </label>
                        <input
                          type="password"
                          value={appwriteApiKeyInput}
                          onChange={(e) => setAppwriteApiKeyInput(e.target.value)}
                          placeholder={hasAppwriteApiKey ? '•••••••••••• (Active & Saved)' : 'standard_...'}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Cartesia AI Live Voice Engine Section */}
                  <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#0F0F10] text-white flex items-center justify-center shrink-0">
                          <Volume2 className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-sm text-[#111827]">
                              Cartesia Live Voice ({cartesiaModelId || 'sonic-3.5'})
                            </h3>
                            {hasCartesiaApiKey ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F9FAFB] text-[#065F46] border border-[#E5E7EB]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                                Active
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                                API Key Required
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            কাস্টমার ও অ্যাডমিন লাইভ ভয়েস কলের জন্য বাংলা সাপোর্টেড Sonic ভয়েস ইঞ্জিন।
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isLoadingCartesiaVoices || (!hasCartesiaApiKey && !cartesiaApiKeyInput.trim())}
                          onClick={async () => {
                            setIsLoadingCartesiaVoices(true);
                            try {
                              const res = await fetch('/api/voice/cartesia-voices', {
                                method: 'POST',
                                headers: {
                                  'Content-Type': 'application/json',
                                  Authorization: `Bearer ${authToken}`,
                                },
                                body: JSON.stringify({ apiKey: cartesiaApiKeyInput.trim() || undefined }),
                              });
                              const data = await res.json();
                              if (Array.isArray(data.voices) && data.voices.length > 0) {
                                setCartesiaVoicesList(data.voices);
                                showToast(`Cartesia অ্যাকাউন্ট থেকে ${data.voices.length}টি ভয়েস লোড হয়েছে!`);
                              } else if (data.error) {
                                setCartesiaTestBanner({ ok: false, text: `ভয়েস লোড ব্যর্থ: ${data.error}` });
                              }
                            } catch (err: any) {
                              setCartesiaTestBanner({ ok: false, text: `ভয়েস লোড এরর: ${err?.message || 'Network error'}` });
                            } finally {
                              setIsLoadingCartesiaVoices(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[#111827] transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          title="আপনার Cartesia অ্যাকাউন্টের কাস্টম/ক্লোন করা ভয়েসগুলো লোড করুন"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCartesiaVoices ? 'animate-spin' : ''}`} />
                          <span>ভয়েস লোড</span>
                        </button>

                        <button
                          type="button"
                          disabled={isTestingCartesia || (!hasCartesiaApiKey && !cartesiaApiKeyInput.trim())}
                          onClick={async () => {
                            setIsTestingCartesia(true);
                            setCartesiaTestBanner(null);
                            try {
                              const res = await fetch('/api/voice/cartesia-test', {
                                method: 'POST',
                                credentials: 'include',
                                headers: {
                                  'Content-Type': 'application/json',
                                  Authorization: `Bearer ${authToken}`,
                                  'X-Requested-With': 'XMLHttpRequest',
                                },
                                body: JSON.stringify({
                                  apiKey: cartesiaApiKeyInput.trim() || undefined,
                                  modelId: cartesiaModelId.trim() || undefined,
                                  voiceId: cartesiaFemaleVoice,
                                }),
                              });
                              const data = await res.json();
                              if (data.ok && data.audioBase64) {
                                setCartesiaTestBanner({
                                  ok: true,
                                  text: `Cartesia সংযুক্ত: ${data.modelUsed} • ${data.latencyMs}ms • কণ্ঠ: ${data.voiceUsed}`,
                                });
                                const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
                                audio.play().catch(() => {});
                              } else {
                                setCartesiaTestBanner({
                                  ok: false,
                                  text: `সংযোগ ব্যর্থ: ${data.error || 'অজানা সমস্যা'}`,
                                });
                              }
                            } catch (err: any) {
                              setCartesiaTestBanner({
                                ok: false,
                                text: `টেস্ট এরর: ${err?.message || 'Network error'}`,
                              });
                            } finally {
                              setIsTestingCartesia(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{isTestingCartesia ? 'Testing...' : 'টেস্ট অডিও শুনুন'}</span>
                        </button>
                      </div>
                    </div>

                    {cartesiaTestBanner && (
                      <div
                        className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                          cartesiaTestBanner.ok
                            ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                            : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                        }`}
                      >
                        {cartesiaTestBanner.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                        )}
                        <span>{cartesiaTestBanner.text}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Cartesia API Key (<code className="font-mono text-[10px]">CARTESIA_API_KEY</code>)
                        </label>
                        <div className="relative">
                          <input
                            type={showCartesiaApiKey ? 'text' : 'password'}
                            value={cartesiaApiKeyInput}
                            onChange={(e) => setCartesiaApiKeyInput(e.target.value)}
                            placeholder={hasCartesiaApiKey ? '•••••••••••• (Active & Saved)' : 'sk_car_...'}
                            className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 pr-10 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCartesiaApiKey((v) => !v)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                          >
                            {showCartesiaApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Cartesia Model ID
                        </label>
                        <select
                          value={
                            (cartesiaModelsList.length > 0 ? cartesiaModelsList : [
                              { id: 'sonic-3.5', name: 'sonic-3.5 (Fastest — Bengali)' },
                              { id: 'sonic-3.6', name: 'sonic-3.6 (Latest — Bengali)' },
                              { id: 'sonic-3', name: 'sonic-3 (Standard Sonic 3)' },
                              { id: 'sonic-preview', name: 'sonic-preview (Beta Preview)' },
                              { id: 'sonic-2', name: 'sonic-2 (Legacy)' },
                              { id: 'sonic-turbo', name: 'sonic-turbo (Legacy Low Latency)' },
                            ]).some((m) => m.id === cartesiaModelId)
                              ? cartesiaModelId
                              : '__custom__'
                          }
                          onChange={(e) => {
                            if (e.target.value !== '__custom__') {
                              setCartesiaModelId(e.target.value);
                            }
                          }}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        >
                          {(cartesiaModelsList.length > 0
                            ? cartesiaModelsList
                            : [
                                { id: 'sonic-3.5', name: 'sonic-3.5 (Fastest — Bengali)' },
                                { id: 'sonic-3.6', name: 'sonic-3.6 (Latest — Bengali)' },
                                { id: 'sonic-3', name: 'sonic-3 (Standard Sonic 3)' },
                                { id: 'sonic-preview', name: 'sonic-preview (Beta Preview)' },
                                { id: 'sonic-2', name: 'sonic-2 (Legacy)' },
                                { id: 'sonic-turbo', name: 'sonic-turbo (Legacy Low Latency)' },
                              ]
                          ).map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                          <option value="__custom__">কাস্টম Model ID ব্যবহার করুন...</option>
                        </select>
                        <input
                          type="text"
                          value={cartesiaModelId}
                          onChange={(e) => setCartesiaModelId(e.target.value)}
                          placeholder="sonic-3.5"
                          className="mt-1.5 w-full text-[11px] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-1.5 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          ডিফল্ট লাইভ ভয়েস ইঞ্জিন
                        </label>
                        <select
                          value={liveVoiceEngine}
                          onChange={(e) => setLiveVoiceEngine(e.target.value as 'cartesia_agent' | 'auto' | 'cartesia_cascade' | 'gemini')}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        >
                          <option value="cartesia_agent">Cartesia Managed Agent (100% Cartesia)</option>
                          <option value="auto">Auto (Cartesia Agent / Sonic Cascade)</option>
                          <option value="cartesia_cascade">Cartesia Sonic-3.5 + Gemini Brain</option>
                          <option value="gemini">Gemini Native Audio Only</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2 p-3.5 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="block text-xs font-medium text-[#111827]">
                            Cartesia Managed Agent ID
                          </label>
                          <button
                            type="button"
                            disabled={isSyncingCartesiaAgent || (!hasCartesiaApiKey && !cartesiaApiKeyInput.trim())}
                            onClick={async () => {
                              setIsSyncingCartesiaAgent(true);
                              setCartesiaTestBanner(null);
                              try {
                                const res = await fetch('/api/admin/cartesia-agent/sync', {
                                  method: 'POST',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    Authorization: `Bearer ${authToken}`,
                                  },
                                  body: JSON.stringify({
                                    agentId: cartesiaAgentId.trim() || undefined,
                                    apiKey: cartesiaApiKeyInput.trim() || undefined,
                                    syncKnowledgeBase: true,
                                  }),
                                });
                                const data = await res.json();
                                if (res.ok && data.success) {
                                  setCartesiaTestBanner({
                                    ok: true,
                                    text: `Cartesia Agent সিঙ্ক সম্পন্ন (${data.attachedToolNames?.length || 0}টি টুল ও Knowledge Base আপডেট হয়েছে)।`,
                                  });
                                } else {
                                  setCartesiaTestBanner({
                                    ok: false,
                                    text: `Agent সিঙ্ক ব্যর্থ: ${data.error || 'অজানা সমস্যা'}`,
                                  });
                                }
                              } catch (err: any) {
                                setCartesiaTestBanner({
                                  ok: false,
                                  text: `Agent সিঙ্ক এরর: ${err?.message || 'Network error'}`,
                                });
                              } finally {
                                setIsSyncingCartesiaAgent(false);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${isSyncingCartesiaAgent ? 'animate-spin' : ''}`} />
                            <span>{isSyncingCartesiaAgent ? 'সিঙ্ক হচ্ছে...' : 'Tools ও Knowledge সিঙ্ক করুন'}</span>
                          </button>
                        </div>
                        <input
                          type="text"
                          value={cartesiaAgentId}
                          onChange={(e) => setCartesiaAgentId(e.target.value)}
                          placeholder="agent_..."
                          className="w-full text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-1.5 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          কাস্টমার কেয়ার ডিফল্ট কণ্ঠ (Male)
                        </label>
                        <select
                          value={cartesiaMaleVoice}
                          onChange={(e) => setCartesiaMaleVoice(e.target.value)}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        >
                          {cartesiaVoicesList.filter((v) => v.gender === 'male').length > 0 ? (
                            cartesiaVoicesList
                              .filter((v) => v.gender === 'male')
                              .map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.name}
                                </option>
                              ))
                          ) : cartesiaMaleVoice ? (
                            <option value={cartesiaMaleVoice}>Configured Server Voice (Male)</option>
                          ) : (
                            <option value="">ভয়েস তালিকা আনতে 'ভয়েস লোড' বাটনে চাপুন</option>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          অ্যাডমিন পার্টনার ডিফল্ট কণ্ঠ (Female)
                        </label>
                        <select
                          value={cartesiaFemaleVoice}
                          onChange={(e) => setCartesiaFemaleVoice(e.target.value)}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        >
                          {cartesiaVoicesList.filter((v) => v.gender === 'female').length > 0 ? (
                            cartesiaVoicesList
                              .filter((v) => v.gender === 'female')
                              .map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.name}
                                </option>
                              ))
                          ) : cartesiaFemaleVoice ? (
                            <option value={cartesiaFemaleVoice}>Configured Server Voice (Female)</option>
                          ) : (
                            <option value="">ভয়েস তালিকা আনতে 'ভয়েস লোড' বাটনে চাপুন</option>
                          )}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Datadog Observability & Security Telemetry */}
                  <div className="p-5 rounded-xl border border-[#E5E7EB] bg-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-[#0F0F10] text-white flex items-center justify-center shrink-0">
                          <Activity className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-sm text-[#111827]">
                              Datadog Logs, Metrics &amp; Security Alerts
                            </h3>
                            {datadogEnabled && hasDatadogApiKey ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F9FAFB] text-[#065F46] border border-[#E5E7EB]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                                Active ({datadogSite})
                              </span>
                            ) : hasDatadogApiKey ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                                Key Saved (Paused)
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F3F4F6] text-[#6B7280] border border-[#E5E7EB]">
                                Not Connected
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            সার্ভার API এরর, সিকিউরিটি লগইন/ব্লক অ্যালার্ট ও অর্ডার মেট্রিক্স সরাসরি Datadog-এ পাঠায়।
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setDatadogEnabled((v) => !v)}
                          className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-2 cursor-pointer transition-colors select-none ${
                            datadogEnabled
                              ? 'bg-[#F9FAFB] border-[#E5E7EB] text-[#111827]'
                              : 'bg-[#F3F4F6] border-[#E5E7EB] text-[#6B7280]'
                          }`}
                        >
                          <span className="text-[11px] font-medium">
                            {datadogEnabled ? 'Telemetry ON' : 'Telemetry OFF'}
                          </span>
                          <div className={`relative w-8 h-4.5 rounded-full transition-colors ${datadogEnabled ? 'bg-[#0F0F10]' : 'bg-[#D1D5DB]'}`}>
                            <span
                              className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                                datadogEnabled ? 'translate-x-3.5' : 'translate-x-0'
                              }`}
                            />
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={isTestingDatadog || (!hasDatadogApiKey && !datadogApiKeyInput.trim())}
                          onClick={async () => {
                            setIsTestingDatadog(true);
                            setDatadogTestBanner(null);
                            try {
                              const res = await fetch('/api/admin/datadog/test', {
                                method: 'POST',
                                credentials: 'include',
                                headers: {
                                  'Content-Type': 'application/json',
                                  Authorization: `Bearer ${authToken}`,
                                  'X-Requested-With': 'XMLHttpRequest',
                                },
                                body: JSON.stringify({
                                  apiKey: datadogApiKeyInput.trim() || undefined,
                                  site: datadogSite,
                                  serviceName: datadogServiceName.trim() || undefined,
                                  env: datadogEnv.trim() || undefined,
                                }),
                              });
                              const data = await res.json();
                              setDatadogTestBanner({
                                ok: Boolean(data.ok),
                                text: data.message || (data.ok ? 'Datadog connected!' : 'Connection failed'),
                              });
                            } catch (err: any) {
                              setDatadogTestBanner({
                                ok: false,
                                text: `টেস্ট এরর: ${err?.message || 'Network error'}`,
                              });
                            } finally {
                              setIsTestingDatadog(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isTestingDatadog ? 'animate-spin' : ''}`} />
                          <span>{isTestingDatadog ? 'Testing...' : 'Test Datadog'}</span>
                        </button>
                      </div>
                    </div>

                    {datadogTestBanner && (
                      <div
                        className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                          datadogTestBanner.ok
                            ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                            : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                        }`}
                      >
                        {datadogTestBanner.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                        )}
                        <span>{datadogTestBanner.text}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="md:col-span-2">
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-medium text-[#374151]">
                            Datadog API Key (<code className="font-mono text-[10px]">DD_API_KEY</code>)
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowDatadogApiKey((v) => !v)}
                            className="text-[11px] text-[#374151] hover:text-[#0F0F10] flex items-center gap-1 cursor-pointer font-medium"
                          >
                            {showDatadogApiKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            <span>{showDatadogApiKey ? 'Hide' : 'Show'}</span>
                          </button>
                        </div>
                        <input
                          type={showDatadogApiKey ? 'text' : 'password'}
                          value={datadogApiKeyInput}
                          onChange={(e) => setDatadogApiKeyInput(e.target.value)}
                          placeholder={hasDatadogApiKey ? '•••••••••••• (Active & Saved — leave blank to keep)' : 'Paste Datadog API Key (Organization Settings -> API Keys)'}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#374151] mb-1">
                          Datadog Site / Region (<code className="font-mono text-[10px]">DD_SITE</code>)
                        </label>
                        <select
                          value={datadogSite}
                          onChange={(e) => setDatadogSite(e.target.value)}
                          className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                        >
                          <option value="datadoghq.com">US1 — datadoghq.com (Default)</option>
                          <option value="ap1.datadoghq.com">AP1 — ap1.datadoghq.com (Asia / Tokyo)</option>
                          <option value="datadoghq.eu">EU1 — datadoghq.eu (Europe)</option>
                          <option value="us3.datadoghq.com">US3 — us3.datadoghq.com</option>
                          <option value="us5.datadoghq.com">US5 — us5.datadoghq.com</option>
                          <option value="ddog-gov.com">US1-FED — ddog-gov.com</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-medium text-[#374151] mb-1">
                            Service Name
                          </label>
                          <input
                            type="text"
                            value={datadogServiceName}
                            onChange={(e) => setDatadogServiceName(e.target.value)}
                            placeholder="giftghor-ai"
                            className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#374151] mb-1">
                            Environment
                          </label>
                          <input
                            type="text"
                            value={datadogEnv}
                            onChange={(e) => setDatadogEnv(e.target.value)}
                            placeholder="production"
                            className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] font-mono focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isUpdatingIntegrations}
                    className="w-full py-2.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isUpdatingIntegrations ? 'Saving...' : 'Save Integrations'}</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ----------------- TAB: GEMINI API HEALTH & LIVE USAGE ----------------- */}
          {activeTab === 'api-health' && isSuperAdmin && (
            <AdminApiHealthView authToken={authToken || ''} showToast={showToast} />
          )}

          {/* ----------------- TAB 7: SECURITY & 2FA ----------------- */}
          {activeTab === 'security' && (
            <div className="space-y-6 max-w-3xl">
              <div className="border-b border-[#E5E7EB] pb-4">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#0F0F10]">
                  Security
                </h2>
                <p className="text-xs text-[#6B7280] mt-1">
                  Manage two-factor verification, admin alert channels, and master password credentials.
                </p>
              </div>

              {/* Cloud Persistence Status Bar */}
              <div className="px-4 py-3 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5 text-xs font-medium text-[#111827]">
                  <Shield className="w-4 h-4 text-[#0F0F10] shrink-0" />
                  <span>Appwrite Cloud (Primary) · Firestore (Backup)</span>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-white text-[#065F46] border border-[#E5E7EB]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                  Active Sync
                </span>
              </div>

              {/* 2-Step Mobile Verification Card */}
              <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 md:p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-sm text-[#111827] flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-[#374151]" />
                      <span>২-স্টেপ মোবাইল ভেরিফিকেশন (Mobile 2FA)</span>
                    </h3>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      লগইন করার সময় মোবাইলে ও পুশ নোটিফিকেশনে ৬-সংখ্যার কোড যাচাই বাধ্যতামূলক করুন।
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isUpdatingSecurity}
                    onClick={() => handleToggle2FA(!twoFactorEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      twoFactorEnabled ? 'bg-[#0F0F10]' : 'bg-[#E5E7EB]'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ease-in-out ${
                        twoFactorEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="pt-3 border-t border-[#E5E7EB]">
                  <label className="block text-xs font-medium text-[#374151] mb-1.5 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#6B7280]" />
                    <span>অ্যাডমিন মোবাইল নম্বর (Admin 2FA Mobile)</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={adminMobileNumber}
                      onChange={(e) => setAdminMobileNumber(e.target.value)}
                      placeholder="+8801XXXXXXXXX"
                      className="flex-1 text-xs font-mono tabular-nums bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                    />
                    <button
                      type="button"
                      disabled={isUpdatingSecurity}
                      onClick={handleSaveMobileNumber}
                      className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isUpdatingSecurity ? 'সংরক্ষণ হচ্ছে...' : 'মোবাইল সেভ করুন'}
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E5E7EB]">
                  <label className="block text-xs font-medium text-[#374151] mb-1.5 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[#6B7280]" />
                    <span>ডায়াগনস্টিকস IP Whitelist (কমা দিয়ে একাধিক IP দিন)</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={adminIpWhitelist}
                      onChange={(e) => setAdminIpWhitelist(e.target.value)}
                      placeholder="e.g. 103.xx.xx.xx, 192.168.1.10"
                      className="flex-1 text-xs font-mono tabular-nums bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                    />
                    <button
                      type="button"
                      disabled={isUpdatingSecurity}
                      onClick={handleSaveIpWhitelist}
                      className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isUpdatingSecurity ? 'সংরক্ষণ হচ্ছে...' : 'Whitelist সেভ'}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#6B7280] mt-1">
                    খালি থাকলে কেবল সার্ভার এনভায়রনমেন্টের ADMIN_IP_WHITELIST অথবা লোকালহোস্ট থেকে ডায়াগনস্টিকস অ্যাক্সেস অনুমোদিত থাকবে।
                  </p>
                </div>

                <div className="p-3.5 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-xs space-y-2">
                  <div className="font-medium text-[#111827] flex items-center justify-between">
                    <span>সক্রিয় সিকিউরিটি চ্যানেলসমূহ</span>
                    <span className="text-[11px] bg-white border border-[#E5E7EB] text-[#111827] px-2 py-0.5 rounded-md font-medium">
                      {twoFactorEnabled ? '2FA Active' : '2FA Inactive'}
                    </span>
                  </div>
                  <div className="space-y-1 font-mono tabular-nums text-[11px] text-[#374151]">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                      <span>মোবাইল পুশ ও ওটিপি: {adminMobileNumber || 'সার্ভারে কনফিগার করা'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                      <span>ইমেইল ব্যাকআপ: {twoFactorEmail || 'সার্ভারে কনফিগার করা'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Password Management Card */}
              <div className="bg-white rounded-xl border border-[#E5E7EB] p-5 md:p-6">
                <h3 className="font-semibold text-sm text-[#111827] mb-1 flex items-center gap-2">
                  <Key className="w-4 h-4 text-[#374151]" />
                  <span>Change Master Password</span>
                </h3>
                <p className="text-xs text-[#6B7280] mb-5">
                  Set a custom master password stored in persistent cloud storage.
                </p>

                {passFeedback?.success && (
                  <div className="mb-4 p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span>{passFeedback.success}</span>
                  </div>
                )}

                {passFeedback?.error && (
                  <div className="mb-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
                    <span>{passFeedback.error}</span>
                  </div>
                )}

                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      value={currentPass}
                      onChange={(e) => setCurrentPass(e.target.value)}
                      required
                      placeholder="Enter current password"
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      required
                      placeholder="Enter new password (at least 4 characters)"
                      className="w-full text-xs bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-3.5 py-2.5 text-[#111827] focus:outline-none focus:border-[#0F0F10] focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Key className="w-3.5 h-3.5" />
                    <span>Save New Password</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ----------------- TAB: TEAM & USER ACCESS MANAGEMENT ----------------- */}
          {activeTab === 'team' && isSuperAdmin && (
            <AdminTeamView
              authToken={authToken || ''}
              teamMembers={teamMembers}
              onRefreshTeam={() => loadAdminState(authToken, false, false)}
              showToast={showToast}
              currentUser={currentUser}
            />
          )}
          {activeTab === 'team' && !isSuperAdmin && (
            <div className="bg-white rounded-xl border border-[#E5E7EB] p-8 text-center space-y-4 max-w-xl mx-auto my-12">
              <div className="w-12 h-12 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] text-[#111827] flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-[#111827]">টিম অ্যাক্সেস সংরক্ষিত (Super Admin Only)</h3>
              <p className="text-xs text-[#6B7280] leading-relaxed">
                টিম মেম্বার তৈরি, ডিলিট বা পারমিশন পরিবর্তনের সুবিধা শুধুমাত্র প্রধান Super Admin-এর জন্য সংরক্ষিত।
              </p>
              <button
                onClick={() => setActiveTab('orders')}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-[#0F0F10] hover:bg-[#1F2937] text-white transition-colors cursor-pointer"
              >
                অর্ডার্স পেজে ফিরে যান
              </button>
            </div>
          )}

          {/* Customer Details & Live Location Modal Popup */}
          {showCustomerDetailModal && currentSession && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
              <div className="bg-white w-full max-w-lg rounded-xl overflow-hidden border border-[#E5E7EB] flex flex-col my-auto max-h-[90vh]">
                <div className="bg-[#F9FAFB] px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-[#0F0F10] text-white flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="font-semibold text-sm text-[#111827]">
                        কাস্টমার ও লোকেশন ডিটেইলস
                      </h3>
                      <p className="text-[11px] text-[#6B7280] font-mono tabular-nums">
                        Session ID: {currentSession.id}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowCustomerDetailModal(false)}
                    className="w-8 h-8 rounded-lg bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[#6B7280] hover:text-[#111827] flex items-center justify-center transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-4 text-xs text-[#111827]">
                  {/* Customer Profile Card */}
                  <div className="bg-[#F9FAFB] p-3.5 rounded-xl border border-[#E5E7EB] space-y-2">
                    <span className="text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider block">
                      Customer Profile
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[#6B7280] text-[11px]">নাম</span>
                        <p className="font-semibold text-sm text-[#111827]">
                          {currentSession.customerName || 'Store Visitor'}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#6B7280] text-[11px]">মোবাইল নম্বর</span>
                        <p className="font-semibold text-[#111827] font-mono tabular-nums">
                          {currentSession.customerPhone || 'দেওয়া হয়নি'}
                        </p>
                      </div>
                    </div>
                    {currentSession.customerAddress && (
                      <div className="pt-2 border-t border-[#E5E7EB]">
                        <span className="text-[#6B7280] text-[11px]">ডেলিভারি ঠিকানা</span>
                        <p className="font-medium text-[#111827] leading-snug mt-0.5">
                          {currentSession.customerAddress}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Live Browsing Page Context Card */}
                  {currentSession.pageContext && (
                    <div className="bg-[#F9FAFB] p-3.5 rounded-xl border border-[#E5E7EB] space-y-2">
                      <span className="text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider block">
                        Live Browsing Context
                      </span>
                      <div className="bg-white p-2.5 rounded-lg border border-[#E5E7EB] space-y-1.5 text-[11.5px]">
                        <div>
                          <span className="text-[#6B7280] text-[10.5px]">পেজের শিরোনাম</span>
                          <p className="font-semibold text-[#111827]">
                            {currentSession.pageContext.title || 'Gift Ghor Store'}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#6B7280] text-[10.5px]">পেজ URL</span>
                          <p className="font-mono text-[#2563EB] break-all text-[11px]">
                            {currentSession.pageContext.url}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Live Network & Location Card */}
                  <div className="bg-[#F9FAFB] p-3.5 rounded-xl border border-[#E5E7EB] space-y-2">
                    <span className="text-[10px] font-semibold text-[#6B7280] uppercase tracking-wider block">
                      Network & Location
                    </span>

                    {currentSession.locationInfo ? (
                      <div className="space-y-1.5 text-[11.5px]">
                        <div className="flex justify-between items-center bg-white p-2 rounded-lg border border-[#E5E7EB]">
                          <span className="text-[#6B7280]">শহর ও বিভাগ</span>
                          <span className="font-semibold text-[#111827]">
                            {currentSession.locationInfo.city || 'Dhaka'}, {currentSession.locationInfo.region || 'Dhaka Division'}
                          </span>
                        </div>

                        <div className="flex justify-between items-center bg-white p-2 rounded-lg border border-[#E5E7EB]">
                          <span className="text-[#6B7280]">IP এড্রেস</span>
                          <span className="font-mono tabular-nums font-medium text-[#111827]">
                            {currentSession.locationInfo.ip || '103.145.74.12'}
                          </span>
                        </div>

                        <div className="flex justify-between items-center bg-white p-2 rounded-lg border border-[#E5E7EB]">
                          <span className="text-[#6B7280]">ইন্টারনেট প্রোভাইডার (ISP)</span>
                          <span className="font-medium text-[#111827]">
                            {currentSession.locationInfo.isp || 'Broadband Network'}
                          </span>
                        </div>

                        <div className="flex justify-between items-center bg-white p-2 rounded-lg border border-[#E5E7EB]">
                          <span className="text-[#6B7280]">অটো ডেলিভারি জোন</span>
                          <span className={`font-medium px-2 py-0.5 rounded-md text-[10.5px] border ${
                            currentSession.locationInfo.isInsideDhaka
                              ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                              : 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                          }`}>
                            {currentSession.locationInfo.isInsideDhaka ? 'ঢাকার ভেতরে (৳৭০)' : 'ঢাকার বাইরে (৳১৩০)'}
                          </span>
                        </div>

                        <div className="flex justify-between items-center bg-white p-2 rounded-lg border border-[#E5E7EB]">
                          <span className="text-[#6B7280]">ডিভাইস ও ব্রাউজার</span>
                          <span className="font-medium text-[#111827]">
                            {currentSession.locationInfo.device || 'Mobile'} ({currentSession.locationInfo.browser || 'Chrome'})
                          </span>
                        </div>

                        {currentSession.locationInfo.updatedAt && (
                          <div className="flex justify-between items-center text-[10.5px] text-[#6B7280] pt-1 font-mono tabular-nums">
                            <span>ডিটেকশনের সময়</span>
                            <span>{new Date(currentSession.locationInfo.updatedAt).toLocaleString('en-US')}</span>
                          </div>
                        )}

                        {currentSession.locationInfo.latitude && currentSession.locationInfo.longitude && (
                          <div className="pt-2">
                            <a
                              href={`https://www.google.com/maps?q=${currentSession.locationInfo.latitude},${currentSession.locationInfo.longitude}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full py-2 px-3 rounded-lg bg-[#0F0F10] hover:bg-[#1F2937] text-white font-medium text-xs transition flex items-center justify-center gap-1.5"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>Google Maps-এ লোকেশন দেখুন</span>
                            </a>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 text-center text-[#6B7280] bg-white rounded-lg border border-[#E5E7EB]">
                        কাস্টমার চ্যাটে মেসেজ দিলেই রিয়েল-টাইম IP লোকেশন ও নেটওয়ার্ক ডিটেক্ট হবে।
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-[#F9FAFB] px-5 py-3 border-t border-[#E5E7EB] flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowCustomerDetailModal(false)}
                    className="px-4 py-2 rounded-lg bg-[#0F0F10] hover:bg-[#1F2937] text-white font-medium text-xs transition cursor-pointer"
                  >
                    বন্ধ করুন
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Lightbox Customer Photo Viewer Modal */}
          {lightboxImageUrl && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn" onClick={() => setLightboxImageUrl(null)}>
              <div className="relative max-w-3xl max-h-[90vh] bg-transparent flex flex-col items-center justify-center" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => setLightboxImageUrl(null)}
                  className="absolute -top-10 right-0 text-white hover:text-[#E5E7EB] p-2 rounded-lg bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
                <img
                  src={getProxiedCustomerMediaUrl(lightboxImageUrl) || lightboxImageUrl}
                  alt="Full customer photo"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[80vh] object-contain rounded-xl border border-white/10"
                />
                <a
                  href={getProxiedCustomerMediaUrl(lightboxImageUrl) || lightboxImageUrl}
                  download="customer_uploaded_photo.jpg"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 px-4 py-2 rounded-lg bg-white text-[#111827] text-xs font-medium hover:bg-[#F3F4F6] flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Download Photo
                </a>
              </div>
            </div>
          )}

          {/* Steadfast Booking Custom Modal */}
          {steadfastModalSessionId && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
              <div className="bg-white w-full max-w-sm rounded-xl p-5 border border-[#E5E7EB] flex flex-col space-y-4">
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <div className="flex items-center gap-2">
                    <img src="https://steadfast.com.bd/favicon.ico" alt="Steadfast" className="w-5 h-5 object-contain" />
                    <h3 className="font-semibold text-sm text-[#111827]">Book Steadfast Courier</h3>
                  </div>
                  <button onClick={() => setSteadfastModalSessionId(null)} className="text-[#6B7280] hover:text-[#111827] p-1 rounded-lg cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-medium text-[#374151] block">
                    Cash On Delivery (COD) Amount (৳ BDT)
                  </label>
                  <input
                    type="number"
                    value={steadfastModalCod}
                    onChange={(e) => setSteadfastModalCod(e.target.value)}
                    placeholder="790"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] text-base sm:text-xs font-mono font-semibold focus:outline-none focus:border-[#0F0F10] focus:bg-white text-[#111827] tabular-nums"
                  />
                  <p className="text-[11px] text-[#6B7280]">
                    This amount will be collected by Steadfast delivery agent upon delivery.
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSteadfastModalSessionId(null)}
                    className="flex-1 py-2.5 rounded-lg border border-[#E5E7EB] text-xs font-medium text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmSteadfastBooking}
                    disabled={isSendingSteadfast}
                    className="flex-1 py-2.5 rounded-lg bg-[#0F0F10] hover:bg-[#1F2937] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isSendingSteadfast ? 'Booking...' : 'Confirm Order'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Customer Support Trends Modal */}
          {showTrendsModal && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-fadeIn">
              <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-xl overflow-y-auto border border-[#E5E7EB] flex flex-col">
                <div className="p-4 border-b border-[#E5E7EB] flex items-center justify-between sticky top-0 bg-white z-10">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#0F0F10]" />
                    <h3 className="font-semibold text-sm text-[#111827]">Support Request Volume & Analytics</h3>
                  </div>
                  <button
                    onClick={() => setShowTrendsModal(false)}
                    className="text-[#6B7280] hover:text-[#111827] p-1.5 rounded-lg hover:bg-[#F3F4F6] cursor-pointer transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4 sm:p-6">
                  <SupportRequestTrendsChart authToken={authToken} sessions={sessions} />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
