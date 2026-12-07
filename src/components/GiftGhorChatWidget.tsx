import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  X,
  Send,
  Gift,
  ChevronRight,
  Image as ImageIcon,
  RotateCcw,
  Menu,
  Sparkles,
  ChevronDown,
  ExternalLink,
  Search,
  ShoppingBag,
  ArrowLeft,
  Check,
  Mic,
  MicOff,
  Loader2,
  Square,
  Volume2,
  AudioWaveform,
  Building2,
  MapPin,
  Mail,
  Phone,
  FileText,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ChatMessage } from '../types';
import { products as defaultCatalog } from '../db/scraped_products';
import { detectDeliveryLocation } from '../utils/addressDetector';
import { BrandedInvoiceModal, InvoiceOrderData } from './BrandedInvoiceModal';
import { DigitalReceiptCard } from './DigitalReceiptCard';
import { CustomerLiveOverlay } from './CustomerLiveOverlay';

const OFFICIAL_GIFTGHOR_LOGO =
  'https://assets.zatiqeasy.com/easy/uploads/166014/shops/17/1d/image-picker-ed22f09b-1f63-434f-a7be-20b2a18f6ae5-2923-0000007d81815f81-6520398227541206/original.png';

interface InlineProductCardProps {
  product: any;
  onOrderNow: (product: any) => void;
}

const InlineProductCard: React.FC<InlineProductCardProps> = ({ product, onOrderNow }) => {
  return (
    <div className="mt-2 bg-white border border-[#E5E7EB] rounded-2xl p-3 shadow-xs max-w-[310px] text-xs font-sans transition-colors hover:border-[#D1D5DB]">
      <div className="flex gap-3 items-center">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.title}
            referrerPolicy="no-referrer"
            className="w-15 h-15 object-cover rounded-xl border border-[#E5E7EB] shrink-0 bg-[#F6F7F9]"
          />
        ) : (
          <div className="w-15 h-15 rounded-xl bg-[#FEF6EA] border border-[#FDE6C4] flex items-center justify-center text-[#B8731E] shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-[#111827] line-clamp-2 leading-snug text-[13px]">{product.title}</p>
          <div className="flex items-center gap-2 mt-1 text-xs">
            <span className="font-bold text-[#111827] tabular-nums text-[13px]">৳{product.price}</span>
            <span aria-hidden="true" className="text-[#D1D5DB]">·</span>
            <span className="text-[11px] text-[#059669] font-medium">
              স্টকে আছে
            </span>
          </div>
        </div>
      </div>
      <div className="flex gap-2 mt-3">
        <button
          onClick={() => onOrderNow(product)}
          className="flex-1 bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs py-2 px-3 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99] whitespace-nowrap"
        >
          <ShoppingBag className="w-3.5 h-3.5 text-[#ECA548]" />
          <span>১-ক্লিক অর্ডার</span>
        </button>
        {product.url && (
          <a
            href={product.url}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#F6F7F9] hover:bg-[#F1F3F5] text-[#111827] border border-[#E5E7EB] font-medium text-xs py-2 px-3 rounded-xl transition flex items-center justify-center gap-1 shrink-0 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#6B7280]" />
            <span>দেখুন</span>
          </a>
        )}
      </div>
    </div>
  );
};

interface InlineChatCheckoutFormProps {
  product: any;
  catalogProducts?: any[];
  sessionId: string;
  chatToken?: string;
  onOrderSuccess: (orderData: InvoiceOrderData) => void;
  onCancel?: () => void;
}

const InlineChatCheckoutForm: React.FC<InlineChatCheckoutFormProps> = ({
  product,
  catalogProducts = defaultCatalog,
  sessionId,
  chatToken = '',
  onOrderSuccess,
  onCancel,
}) => {
  const [selectedProduct, setSelectedProduct] = useState<any>(product || catalogProducts[0] || defaultCatalog[0]);
  const [selectedVariant, setSelectedVariant] = useState<any>(
    product?.variants && product.variants.length > 0
      ? product.variants[0]
      : selectedProduct?.variants && selectedProduct.variants.length > 0
      ? selectedProduct.variants[0]
      : null
  );

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState<'inside_dhaka' | 'outside_dhaka'>('inside_dhaka');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (product) {
      setSelectedProduct(product);
      if (product.variants && product.variants.length > 0) {
        setSelectedVariant(product.variants[0]);
      } else {
        setSelectedVariant(null);
      }
    }
  }, [product]);

  const deliveryCharge = location === 'inside_dhaka' ? 70 : 130;
  const productPrice = Number(selectedProduct?.price) || 550;
  const totalAmount = productPrice + deliveryCharge;
  const previewImage = selectedVariant?.imageUrl || selectedProduct?.imageUrl || defaultCatalog[0]?.imageUrl;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim() || phone.trim().length < 11) {
      setError('দয়া করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)');
      return;
    }
    if (!address.trim() || address.trim().length < 5) {
      setError('দয়া করে আপনার সম্পূর্ণ জেলা, থানা ও এলাকা সহ ঠিকানা দিন');
      return;
    }

    setLoading(true);
    setError('');

    const chosenVariantLabel = selectedVariant ? (selectedVariant.label || selectedVariant.name) : '';
    const finalProductTitle = chosenVariantLabel
      ? `${selectedProduct?.title || 'Gift Ghor Item'} (${chosenVariantLabel})`
      : (selectedProduct?.title || 'Gift Ghor Item');

    try {
      let activeToken = chatToken || localStorage.getItem('giftghor_chat_token') || '';
      if (!activeToken) {
        const initRes = await fetch('/api/chat/session/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        });
        const initData = await initRes.json().catch(() => null);
        if (initData?.chatToken) {
          activeToken = initData.chatToken;
          localStorage.setItem('giftghor_chat_token', activeToken);
        }
      }

      const res = await fetch('/api/orders/quick-create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeToken ? { 'X-Chat-Token': activeToken } : {}),
        },
        body: JSON.stringify({
          customerName: name.trim() || 'সম্মানিত ক্রেতা',
          customerPhone: phone.trim(),
          customerAddress: address.trim(),
          productName: selectedProduct?.title || 'Gift Ghor Item',
          productPrice,
          deliveryLocation: location,
          quantity: 1,
          variant: chosenVariantLabel,
          sessionId,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        onOrderSuccess(
          data.receiptOrder
            ? { ...data.receiptOrder, imageUrl: previewImage || data.receiptOrder.imageUrl }
            : {
                orderNumber: data.orderNumber,
                customerName: name.trim() || 'সম্মানিত ক্রেতা',
                customerPhone: phone.trim(),
                customerAddress: address.trim(),
                productName: finalProductTitle,
                productPrice,
                quantity: 1,
                variant: chosenVariantLabel,
                imageUrl: previewImage,
                deliveryLocation: location,
                deliveryCharge,
                totalAmount,
                createdAt: new Date().toISOString(),
                status: 'confirmed',
                source: 'chat_inline',
              }
        );
      } else {
        setError(data.error || 'অর্ডার প্রক্রিয়াজাতকরণে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
      }
    } catch {
      setError('নেটওয়ার্ক কানেকশন সমস্যা। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-2.5 bg-white border border-[#E5E7EB] rounded-2xl p-3.5 shadow-sm max-w-[330px] text-xs font-sans relative"
    >
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-2.5 right-2.5 text-[#6B7280] hover:text-[#111827] p-1 cursor-pointer rounded-lg hover:bg-[#F1F3F5]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      <div className="flex items-center gap-2 pb-2 border-b border-[#E5E7EB] mb-2.5">
        <span className="w-6 h-6 rounded-lg bg-[#FEF6EA] border border-[#FDE6C4] flex items-center justify-center text-[#B8731E] shrink-0">
          <ShoppingBag className="w-3.5 h-3.5" />
        </span>
        <div>
          <h4 className="font-semibold text-[#111827] leading-tight">১-ক্লিক চ্যাট অর্ডার</h4>
          <p className="text-[11px] text-[#6B7280]">কালার ও তথ্য দিয়ে সরাসরি অর্ডার কনফার্ম করুন</p>
        </div>
      </div>

      {/* Product Banner & Selector Dropdown */}
      <div className="bg-[#FEF6EA] p-2.5 rounded-xl border border-[#FDE6C4] mb-2.5">
        <div className="flex items-center gap-2.5 mb-2">
          {previewImage && (
            <img src={previewImage} alt="" className="w-12 h-12 object-cover rounded-lg border border-[#E5E7EB] shrink-0 bg-white" />
          )}
          <div className="flex-1 min-w-0">
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => {
                const found = catalogProducts.find((p) => p.id === e.target.value);
                if (found) {
                  setSelectedProduct(found);
                  if (found.variants && found.variants.length > 0) {
                    setSelectedVariant(found.variants[0]);
                  } else {
                    setSelectedVariant(null);
                  }
                }
              }}
              className="w-full bg-white border border-[#E5E7EB] rounded-lg p-1.5 text-[11px] font-semibold text-[#111827] outline-none focus:border-[#18181B]"
            >
              {catalogProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} (৳{p.price})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#B8731E] font-bold mt-1 tabular-nums">মূল্য: ৳{productPrice} BDT</p>
          </div>
        </div>

        {/* Color / Variant Swatches */}
        {selectedProduct?.variants && selectedProduct.variants.length > 0 && (
          <div className="pt-2 border-t border-[#FDE6C4]">
            <label className="block text-[11px] font-semibold text-[#111827] mb-1">
              কালার / ভ্যারিয়েন্ট সিলেক্ট করুন:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {selectedProduct.variants.map((v: any, idx: number) => {
                const isSelected = selectedVariant?.name === v.name || selectedVariant?.label === v.label;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedVariant(v)}
                    className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#18181B] text-white border-[#18181B]'
                        : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#18181B]'
                    }`}
                  >
                    {v.colorCode && (
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: v.colorCode }}
                      />
                    )}
                    <span>{v.label || v.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-2 text-[11px] font-semibold text-rose-700 bg-rose-50 p-2 rounded-lg border border-rose-200">
          {error}
        </div>
      )}

      <div className="space-y-2">
        <div>
          <label className="block text-[11px] font-medium text-[#374151] mb-0.5">আপনার নাম (অপশনাল)</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="আপনার নাম লিখুন"
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] focus:border-[#18181B] outline-none text-[16px] sm:text-xs bg-[#F6F7F9] focus:bg-white transition text-[#111827]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[#374151] mb-0.5">
            মোবাইল নম্বর <span className="text-rose-500">*</span>
          </label>
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="017XXXXXXXX"
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] focus:border-[#18181B] outline-none text-[16px] sm:text-xs bg-[#F6F7F9] focus:bg-white transition font-mono font-medium tabular-nums text-[#111827]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[#374151] mb-0.5">
            সম্পূর্ণ ঠিকানা <span className="text-rose-500">*</span>
          </label>
          <textarea
            required
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="জেলা, থানা ও এলাকার নাম লিখুন"
            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] focus:border-[#18181B] outline-none text-[16px] sm:text-xs bg-[#F6F7F9] focus:bg-white transition text-[#111827]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[#374151] mb-1">ডেলিভারি এরিয়া সিলেক্ট করুন</label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setLocation('inside_dhaka')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition text-center cursor-pointer tabular-nums ${
                location === 'inside_dhaka'
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-[#F6F7F9] border-[#E5E7EB] text-[#374151] hover:bg-[#F1F3F5]'
              }`}
            >
              ঢাকা (৳৭০)
            </button>
            <button
              type="button"
              onClick={() => setLocation('outside_dhaka')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition text-center cursor-pointer tabular-nums ${
                location === 'outside_dhaka'
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-[#F6F7F9] border-[#E5E7EB] text-[#374151] hover:bg-[#F1F3F5]'
              }`}
            >
              ঢাকার বাইরে (৳১৩০)
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-[#E5E7EB] flex items-center justify-between text-xs font-semibold text-[#111827] tabular-nums">
          <span>সর্বমোট (পণ্য + কুরিয়ার):</span>
          <span className="text-sm font-bold text-[#B8731E]">৳{totalAmount} BDT</span>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 px-3 mt-1 bg-[#18181B] hover:bg-[#27272A] text-white font-semibold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-98 tabular-nums"
        >
          {loading ? (
            <span>অর্ডার প্লেস করা হচ্ছে...</span>
          ) : (
            <span>অর্ডার কনফার্ম করুন (৳{totalAmount})</span>
          )}
        </button>
        <p className="text-[11px] text-center text-emerald-700 font-medium mt-1">
          ক্যাশ অন ডেলিভারি (কোনো অগ্রিম পেমেন্ট নেই)
        </p>
      </div>
    </form>
  );
};

interface WidgetProps {
  initialOpen?: boolean;
  standalone?: boolean;
  isIframeEmbed?: boolean;
}

export const GiftGhorChatWidget: React.FC<WidgetProps> = ({
  initialOpen = false,
  standalone = false,
  isIframeEmbed = false,
}) => {
  const [isOpen, setIsOpen] = useState(initialOpen || standalone);

  const [sessionId, setSessionId] = useState<string>('');
  const [chatToken, setChatToken] = useState<string>(() => localStorage.getItem('giftghor_chat_token') || '');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputVal, setInputVal] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showTeaser, setShowTeaser] = useState(false);
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  // Inline Chat Order State
  const [inlineCheckoutMsgId, setInlineCheckoutMsgId] = useState<string | null>(null);
  const [inlineCheckoutProduct, setInlineCheckoutProduct] = useState<any>(null);

  const [sessionMeta, setSessionMeta] = useState<{
    requestedHuman: boolean;
    humanRequestedAt: string | null;
    adminConnected: boolean;
    mode: 'ai' | 'admin_takeover';
  }>({
    requestedHuman: false,
    humanRequestedAt: null,
    adminConnected: false,
    mode: 'ai',
  });

  // Catalog Products & Quick Order Modal State
  const [catalogProducts, setCatalogProducts] = useState<any[]>(defaultCatalog || []);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [isSelectingProduct, setIsSelectingProduct] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [orderQuantity, setOrderQuantity] = useState(1);
  const [orderProduct, setOrderProduct] = useState<{
    id?: string;
    title: string;
    price: number;
    imageUrl?: string;
    variants?: Array<{ name: string; label: string; colorCode?: string; imageUrl: string }>;
  }>({
    id: defaultCatalog[0]?.id || '1333107',
    title: defaultCatalog[0]?.title || 'Cute Daisy Flower 3D Patch Mini Folding Ladies Wallet',
    price: defaultCatalog[0]?.price || 350,
    imageUrl: defaultCatalog[0]?.imageUrl || 'https://assets.zatiqeasy.com/easy/uploads/166014/inventories/be/80/1000015315-5963012600247387/original.jpg',
    variants: defaultCatalog[0]?.variants || [],
  });
  const [selectedVariant, setSelectedVariant] = useState<{
    name: string;
    label: string;
    colorCode?: string;
    imageUrl: string;
  } | null>(
    (defaultCatalog[0]?.variants && defaultCatalog[0]?.variants.length > 0)
      ? defaultCatalog[0].variants[0]
      : null
  );
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custLocation, setCustLocation] = useState<'inside_dhaka' | 'outside_dhaka'>('inside_dhaka');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [autoDetectedReason, setAutoDetectedReason] = useState<string>('');
  const [invoiceModalOrder, setInvoiceModalOrder] = useState<InvoiceOrderData | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showLiveVoice, setShowLiveVoice] = useState(false);
  const [showSiteMenu, setShowSiteMenu] = useState(false);
  const [showCompanyInfoModal, setShowCompanyInfoModal] = useState(false);
  const siteMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showSiteMenu && !showCompanyInfoModal) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (showSiteMenu && siteMenuRef.current && !siteMenuRef.current.contains(e.target as Node)) {
        setShowSiteMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSiteMenu(false);
        setShowCompanyInfoModal(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showSiteMenu, showCompanyInfoModal]);

  // PostMessage for Iframe Embed Resizing & Invoice Modal / Live Voice Handling
  useEffect(() => {
    if (isIframeEmbed && window.parent) {
      if (showInvoiceModal || showLiveVoice) {
        window.parent.postMessage('giftghor-invoice-open', '*');
      } else {
        window.parent.postMessage(isOpen ? 'giftghor-open' : 'giftghor-close', '*');
      }
    }
  }, [isOpen, showInvoiceModal, showLiveVoice, isIframeEmbed]);
  const [locationInfo, setLocationInfo] = useState<any>(null);
  const [livePageContext, setLivePageContext] = useState<any>(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const pUrl = urlParams.get('parentUrl');
      const pTitle = urlParams.get('parentTitle');
      if (pUrl) {
        return {
          url: pUrl,
          pathname: new URL(pUrl).pathname,
          title: pTitle && !/customer support|widget/i.test(pTitle) ? pTitle : 'Gift Ghor Online Store',
          content: '',
          cartData: 'N/A',
        };
      }
    } catch {
      // ignore
    }
    return {
      url: 'https://giftghorbd.com',
      pathname: '/',
      title: 'Gift Ghor Online Store',
      content: '',
      cartData: 'N/A',
    };
  });

  // Listen for parent page context postMessages from widget.js loader
  useEffect(() => {
    const handleParentMsg = (e: MessageEvent) => {
      if (e.data && e.data.type === 'giftghor-parent-context') {
        setLivePageContext({
          url: e.data.url || 'https://giftghorbd.com',
          pathname: e.data.pathname || (e.data.url ? new URL(e.data.url).pathname : '/'),
          pageType: e.data.pageType || 'HOME',
          title: e.data.title && !/customer support|widget/i.test(e.data.title) ? e.data.title : 'Gift Ghor Store',
          heading: e.data.heading || '',
          formInputs: e.data.formInputs || [],
          buttonsVisible: e.data.buttonsVisible || [],
          productNames: e.data.productNames || [],
          prices: e.data.prices || [],
          selectedDelivery: e.data.selectedDelivery || '',
          content: e.data.content || '',
          cartData: e.data.cartData || 'N/A',
        });
      }
    };
    window.addEventListener('message', handleParentMsg);
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage('giftghor-request-context', '*');
      }
    } catch {}
    return () => window.removeEventListener('message', handleParentMsg);
  }, []);

  // Auto detect user live location & IP on mount
  useEffect(() => {
    fetch('https://ipwho.is/')
      .then((r) => r.json())
      .then((data) => {
        if (data && data.success) {
          const isDhaka = /dhaka/i.test(data.city || '') || /dhaka/i.test(data.region || '');
          setLocationInfo({
            ip: data.ip,
            city: data.city || 'Dhaka',
            region: data.region || 'Dhaka Division',
            country: data.country || 'Bangladesh',
            latitude: data.latitude,
            longitude: data.longitude,
            isp: data.connection?.isp || data.org || 'ISP Network',
            isInsideDhaka: isDhaka,
            device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop',
            browser: navigator.userAgent.includes('Chrome') ? 'Chrome' : navigator.userAgent.includes('Safari') ? 'Safari' : 'Browser',
          });
        }
      })
      .catch(() => {
        fetch('https://ipapi.co/json/')
          .then((r) => r.json())
          .then((d) => {
            if (d && d.ip) {
              const isDhaka = /dhaka/i.test(d.city || '') || /dhaka/i.test(d.region || '');
              setLocationInfo({
                ip: d.ip,
                city: d.city || 'Dhaka',
                region: d.region || 'Dhaka Division',
                country: d.country_name || 'Bangladesh',
                latitude: d.latitude,
                longitude: d.longitude,
                isp: d.org || 'ISP Network',
                isInsideDhaka: isDhaka,
                device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop',
                browser: navigator.userAgent.includes('Chrome') ? 'Chrome' : 'Safari',
              });
            }
          })
          .catch(() => {});
      });
  }, []);

  // Smart auto-detect delivery location based on address
  const handleAddressChange = (val: string) => {
    setCustAddress(val);
    if (val.trim()) {
      const detected = detectDeliveryLocation(
        val,
        branding.deliveryRates?.insideDhakaCost || 70,
        branding.deliveryRates?.outsideDhakaCost || 130
      );
      if (detected.confidence !== 'none') {
        setCustLocation(detected.location);
        setAutoDetectedReason(detected.reason);
      } else {
        setAutoDetectedReason('');
      }
    } else {
      setAutoDetectedReason('');
    }
  };

  // Sync real product catalog from server
  useEffect(() => {
    fetch('/api/products')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.products) && data.products.length > 0) {
          setCatalogProducts(data.products);
        }
      })
      .catch(() => {});
  }, []);

  // Quick Menu & Order UI State

  // Original Brand Colors: Warm Amber/Honey #ECA548 & Charcoal #262626
  const [branding, setBranding] = useState<{
    fontFamily: string;
    storeName: string;
    widgetTitle: string;
    widgetSubtitle: string;
    logoUrl: string;
    primaryColor: string;
    welcomeMessage: string;
    quickReplies: string[];
    showOnlineStatus: boolean;
    deliveryRates?: {
      insideDhakaCost: number;
      outsideDhakaCost: number;
      codAvailable: boolean;
    };
    products?: Array<{
      id: string;
      title: string;
      price: number;
      imageUrl?: string;
      category?: string;
      url?: string;
    }>;
  }>({
    fontFamily: 'sans-serif',
    storeName: 'Gift Ghor',
    widgetTitle: 'Gift Ghor Assistant',
    widgetSubtitle: 'Online | Instant replies in বাংলা & English',
    logoUrl: '',
    primaryColor: '#ECA548',
    welcomeMessage: 'হ্যালো! আমি গিফট ঘরের অ্যাসিস্ট্যান্ট। কীভাবে সাহায্য করতে পারি? 😊',
    quickReplies: [
      '🎁 আমার অফার',
      '🛍️ প্রোডাক্ট ক্যাটালগ',
      '🚚 ডেলিভারি চার্জ কত?',
      '⚡ ১-ক্লিক অর্ডার',
    ],
    showOnlineStatus: true,
    deliveryRates: {
      insideDhakaCost: 70,
      outsideDhakaCost: 130,
      codAvailable: true,
    },
    products: [],
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatFeedRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedImageFileName, setSelectedImageFileName] = useState<string>('');
  const [quickOrderError, setQuickOrderError] = useState<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const scrollToBottom = (smooth = true) => {
    if (chatFeedRef.current) {
      chatFeedRef.current.scrollTo({
        top: chatFeedRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }
  };

  const initVisitorSession = async (requestedId?: string): Promise<{ sessionId: string; chatToken: string } | null> => {
    try {
      const res = await fetch('/api/chat/session/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: requestedId }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.success && data?.sessionId && data?.chatToken) {
        localStorage.setItem('giftghor_chat_session_id', data.sessionId);
        localStorage.setItem('giftghor_chat_token', data.chatToken);
        setSessionId(data.sessionId);
        setChatToken(data.chatToken);
        return { sessionId: data.sessionId, chatToken: data.chatToken };
      }
    } catch {}
    return null;
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowedExts = new Set(['jpg', 'jpeg', 'png', 'webp']);
    const allowedMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    if (!allowedExts.has(ext) || !allowedMimes.has(String(file.type || '').toLowerCase())) {
      setVoiceNotice('⚠️ শুধুমাত্র JPG, PNG অথবা WEBP ছবি আপলোড করা যাবে।');
      setTimeout(() => setVoiceNotice(null), 4000);
      e.target.value = '';
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setVoiceNotice('⚠️ ছবির সাইজ সর্বোচ্চ 8MB হতে পারবে।');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(reader.result as string);
      setSelectedImageFileName(file.name);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // -------------------------------------------------------------
  // Voice Recording & Speech-to-Text State and Handlers
  // -------------------------------------------------------------
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [speechText, setSpeechText] = useState('');
  const [speechLang, setSpeechLang] = useState<'bn-BD' | 'en-US'>('bn-BD');
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const speechRecognitionRef = useRef<any>(null);
  const recordingTimerRef = useRef<any>(null);

  // Format recording seconds into mm:ss
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.abort();
        } catch (e) {}
      }
    };
  }, []);

  const startVoiceRecording = async () => {
    try {
      setVoiceNotice(null);
      setSpeechText('');
      setRecordingDuration(0);
      audioChunksRef.current = [];

      if (!navigator?.mediaDevices?.getUserMedia) {
        setVoiceNotice('এই ব্রাউজারে অডিও রেকর্ডিং সাপোর্ট নেই।');
        setTimeout(() => setVoiceNotice(null), 4000);
        return;
      }

      // 1. Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;

      // 2. Setup MediaRecorder with best available supported mime type
      let chosenMime = 'audio/webm';
      if (typeof MediaRecorder !== 'undefined') {
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
          chosenMime = 'audio/webm;codecs=opus';
        } else if (MediaRecorder.isTypeSupported('audio/webm')) {
          chosenMime = 'audio/webm';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          chosenMime = 'audio/mp4';
        } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
          chosenMime = 'audio/ogg';
        }
      }

      const recorder = new MediaRecorder(stream, chosenMime ? { mimeType: chosenMime } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.start(250);

      // 3. Initialize real-time Web Speech recognition for live speech preview if available
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = speechLang;

          recognition.onresult = (event: any) => {
            let fullTranscript = '';
            for (let i = 0; i < event.results.length; i++) {
              fullTranscript += event.results[i][0].transcript;
            }
            if (fullTranscript) {
              setSpeechText(fullTranscript);
            }
          };

          recognition.onerror = (event: any) => {
            console.warn('[Web Speech] Recognition notice:', event.error);
          };

          recognition.start();
          speechRecognitionRef.current = recognition;
        } catch (err) {
          console.warn('[Web Speech] Could not start speech recognition:', err);
        }
      }

      setIsRecording(true);

      // Timer counter (auto-stop at 60s)
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration((prev) => {
          if (prev >= 60) {
            stopVoiceRecording(false);
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err: any) {
      console.error('Microphone access failed:', err);
      setVoiceNotice('মাইক্রোফোন পারমিশন প্রয়োজন। ব্রাউজার সেটিংসে মাইক্রোফোন Allow করুন।');
      setTimeout(() => setVoiceNotice(null), 4000);
    }
  };

  const cancelVoiceRecording = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    setIsRecording(false);
    setIsTranscribing(false);
    setSpeechText('');
    setRecordingDuration(0);

    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.abort();
      } catch (e) {}
      speechRecognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {}
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];

    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }
  };

  const stopVoiceRecording = async (autoSendQuery: boolean = false) => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    setIsRecording(false);

    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch (e) {}
      speechRecognitionRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    setIsTranscribing(true);

    // Stop microphone hardware tracks immediately
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }

    // Promise to wait for final chunks (safe even if recorder already stopped)
    const getRecordedBlob = new Promise<Blob>((resolve) => {
      const finalizeBlob = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mime });
        resolve(blob);
      };
      if (recorder.state === 'inactive') {
        finalizeBlob();
        return;
      }
      recorder.onstop = finalizeBlob;
      try {
        recorder.stop();
      } catch {
        finalizeBlob();
      }
    });

    const blobToDataUrl = (blob: Blob) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

    try {
      const audioBlob = await getRecordedBlob;
      const speechHint = speechText.trim();
      const hasCapturedAudio = audioBlob && audioBlob.size > 400;

      if (autoSendQuery && hasCapturedAudio) {
        const base64Data = await blobToDataUrl(audioBlob);
        setInputVal('');
        setIsTranscribing(false);
        setSpeechText('');
        mediaRecorderRef.current = null;
        audioChunksRef.current = [];
        await handleSendMessage(speechHint, true, {
          audioBase64: base64Data,
          audioMimeType: audioBlob.type || 'audio/webm',
        });
        return;
      }

      let transcribedResult = '';
      if (hasCapturedAudio) {
        const base64Data = await blobToDataUrl(audioBlob);
        let activeToken = chatToken || localStorage.getItem('giftghor_chat_token') || '';
        if (!activeToken) {
          const initialized = await initVisitorSession(sessionId);
          activeToken = initialized?.chatToken || '';
        }
        const res = await fetch('/api/chat/transcribe-audio', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(activeToken ? { 'X-Chat-Token': activeToken } : {}),
          },
          body: JSON.stringify({
            audioBase64: base64Data,
            mimeType: audioBlob.type || 'audio/webm',
            sessionId,
          }),
        });
        const data = await res.json();
        if (data.success && data.text) {
          transcribedResult = data.text.trim();
        }
      }

      if (!transcribedResult && speechHint) {
        transcribedResult = speechHint;
      }

      if (transcribedResult) {
        setVoiceNotice('ভয়েস সফলভাবে টেক্সটে রূপান্তর হয়েছে! ✅');
        setTimeout(() => setVoiceNotice(null), 3000);

        if (autoSendQuery) {
          setInputVal('');
          handleSendMessage(transcribedResult, true);
        } else {
          setInputVal(transcribedResult);
          setTimeout(() => inputRef.current?.focus(), 150);
        }
      } else {
        setVoiceNotice('কোনো কথা বোঝা যায়নি। অনুগ্রহ করে আবার বলুন বা লিখে পাঠান। 🎙️');
        setTimeout(() => setVoiceNotice(null), 3500);
      }
    } catch (err) {
      console.error('Audio transcription processing error:', err);
      setVoiceNotice('ভয়েস টেক্সটে রূপান্তরে সমস্যা হয়েছে। অনুগ্রহ করে লিখে চেষ্টা করুন।');
      setTimeout(() => setVoiceNotice(null), 3500);
    } finally {
      setIsTranscribing(false);
      setSpeechText('');
      mediaRecorderRef.current = null;
      audioChunksRef.current = [];
    }
  };

  // Initialize or restore signed visitor session ID + X-Chat-Token
  useEffect(() => {
    const storedId = localStorage.getItem('giftghor_chat_session_id') || undefined;
    const storedToken = localStorage.getItem('giftghor_chat_token') || '';
    if (storedId && storedToken) {
      setSessionId(storedId);
      setChatToken(storedToken);
    } else {
      initVisitorSession(storedId);
    }

    // Fetch public branding
    fetch('/api/public/branding')
      .then((res) => res.json())
      .then((data) => {
        if (data && data.storeName) {
          const cleanQuickReplies = Array.isArray(data.quickReplies)
            ? data.quickReplies.filter((q: string) => !/ট্র্যাক|track/i.test(String(q || '')))
            : undefined;
          setBranding((prev) => ({
            ...prev,
            ...data,
            ...(cleanQuickReplies ? { quickReplies: cleanQuickReplies } : {}),
          }));
        }
      })
      .catch((err) => console.log('Using default branding', err));

    const teaserTimer = setTimeout(() => {
      setShowTeaser(true);
    }, 3000);

    return () => clearTimeout(teaserTimer);
  }, []);

  // PostMessage for Teaser expanding in widget mode
  useEffect(() => {
    if (isIframeEmbed) {
      if (showTeaser && !isOpen) {
        window.parent.postMessage('giftghor-teaser-show', '*');
      } else if (!isOpen && !showTeaser) {
        window.parent.postMessage('giftghor-teaser-hide', '*');
      }
    }
  }, [showTeaser, isOpen, isIframeEmbed]);

  // Fetch session messages without wiping or hiding cards
  useEffect(() => {
    if (!sessionId || !chatToken) return;

    fetch(`/api/chat/session/${sessionId}`, {
      headers: { 'X-Chat-Token': chatToken },
    })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          await initVisitorSession();
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data) {
          setSessionMeta({
            requestedHuman: !!data.requestedHuman,
            humanRequestedAt: data.humanRequestedAt || null,
            adminConnected: !!data.adminConnected || data.mode === 'admin_takeover',
            mode: data.mode || 'ai',
          });
        }
        if (data && Array.isArray(data.messages) && data.messages.length > 0) {
          setMessages(data.messages);
        }
      })
      .catch((err) => console.log('Session fetch err', err));
  }, [sessionId, chatToken]);

  const lastSeenPingMsgIdRef = useRef<string | null>(null);

  // Auto-scroll to bottom of chat & mark outgoing bot/admin messages as seen by customer
  useEffect(() => {
    if (isOpen || standalone) {
      scrollToBottom(true);
      const lastMsg = messages[messages.length - 1];
      if (
        sessionId &&
        chatToken &&
        lastMsg &&
        lastMsg.sender !== 'user' &&
        lastMsg.id &&
        lastSeenPingMsgIdRef.current !== lastMsg.id
      ) {
        lastSeenPingMsgIdRef.current = lastMsg.id;
        fetch('/api/chat/seen', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Chat-Token': chatToken,
          },
          body: JSON.stringify({ sessionId }),
        }).catch(() => {});
      }
      const timer = setTimeout(() => scrollToBottom(true), 250);
      return () => clearTimeout(timer);
    }
  }, [messages, isTyping, isOpen, standalone, sessionId, chatToken]);

  // Periodic poll for live admin replies
  useEffect(() => {
    if (!isOpen || !sessionId || !chatToken) return;
    const interval = setInterval(() => {
      fetch(`/api/chat/session/${sessionId}`, {
        headers: { 'X-Chat-Token': chatToken },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data) return;
          setSessionMeta({
            requestedHuman: !!data.requestedHuman,
            humanRequestedAt: data.humanRequestedAt || null,
            adminConnected: !!data.adminConnected || data.mode === 'admin_takeover',
            mode: data.mode || 'ai',
          });
          if (Array.isArray(data.messages) && data.messages.length > 0) {
            const currentMessages = messagesRef.current;
            const lastIncoming = data.messages[data.messages.length - 1]?.id;
            const lastCurrent = currentMessages[currentMessages.length - 1]?.id;
            if (data.messages.length !== currentMessages.length || (lastIncoming && lastIncoming !== lastCurrent)) {
              setMessages(data.messages);
            }
          }
        })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(interval);
  }, [isOpen, sessionId, chatToken]);

  const handleSendMessage = async (
    textToSend?: string,
    isVoiceQuery: boolean = false,
    audioPayload?: { audioBase64: string; audioMimeType: string }
  ) => {
    const messageText = (textToSend || inputVal).trim();
    const hasAudio = Boolean(audioPayload?.audioBase64);
    if ((!messageText && !selectedImage && !hasAudio) || isTyping) return;

    const imageToSend = selectedImage;
    const imageFileNameToSend = selectedImageFileName;
    setSelectedImage(null);
    setSelectedImageFileName('');
    setInputVal('');
    setShowTeaser(false);
    setShowQuickMenu(false);

    let activeSessionId = sessionId;
    let activeChatToken = chatToken || localStorage.getItem('giftghor_chat_token') || '';
    if (!activeSessionId || !activeChatToken) {
      const initialized = await initVisitorSession(activeSessionId || undefined);
      if (initialized) {
        activeSessionId = initialized.sessionId;
        activeChatToken = initialized.chatToken;
      }
    }

    const tempUserMsg: ChatMessage = {
      id: 'temp-' + Date.now(),
      sessionId: activeSessionId,
      sender: 'user',
      text: messageText || (hasAudio ? '🎙️ ভয়েস মেসেজ শোনা হচ্ছে...' : 'ছবি সংযুক্ত করা হয়েছে'),
      image: imageToSend || undefined,
      audio: audioPayload?.audioBase64 || undefined,
      audioMimeType: audioPayload?.audioMimeType || undefined,
      timestamp: new Date().toISOString(),
      isVoice: isVoiceQuery || hasAudio,
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    setIsTyping(true);

    try {
      const response = await fetch('/api/chat/message', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeChatToken ? { 'X-Chat-Token': activeChatToken } : {}),
        },
        body: JSON.stringify({
          sessionId: activeSessionId,
          text: messageText,
          imageBase64: imageToSend,
          imageFileName: imageFileNameToSend || undefined,
          audioBase64: audioPayload?.audioBase64,
          audioMimeType: audioPayload?.audioMimeType,
          sender: 'user',
          locationInfo,
          pageContext: livePageContext,
          isVoice: isVoiceQuery || hasAudio,
        }),
      });

      const data = await response.json();
      if (data.session && Array.isArray(data.session.messages)) {
        setMessages(data.session.messages);
      } else if (data.reply) {
        const botMsg: ChatMessage = {
          id: 'bot-' + Date.now(),
          sessionId: activeSessionId,
          sender: 'bot',
          text: data.reply,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => {
          if (prev.some((m) => m.text === data.reply && m.sender === 'bot')) return prev;
          return [...prev, botMsg];
        });
      }
    } catch (err) {
      console.error('Send error', err);
      const errorMsg: ChatMessage = {
        id: 'err-' + Date.now(),
        sessionId: activeSessionId,
        sender: 'bot',
        text: 'সংযোগ জনিত সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন বা সরাসরি আমাদের পেজে মেসেজ দিন।',
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsTyping(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleResetChat = () => {
    localStorage.removeItem('giftghor_chat_session_id');
    localStorage.removeItem('giftghor_chat_token');
    setMessages([]);
    setShowQuickMenu(false);
    initVisitorSession();
  };

  const refreshChatSession = async () => {
    const activeToken = chatToken || localStorage.getItem('giftghor_chat_token') || '';
    if (!sessionId || !activeToken) return;
    try {
      const res = await fetch(`/api/chat/session/${sessionId}`, {
        headers: { 'X-Chat-Token': activeToken },
      });
      const data = await res.json();
      if (data && Array.isArray(data.messages)) {
        setMessages(data.messages);
      }
    } catch {
      // ignore transient refresh failure
    }
  };

  const handleOpenOrderModal = (productTitle = '', price = 0, imageUrl = '', variantName = '') => {
    let chosen = catalogProducts.find(
      (p) =>
        (productTitle && p.title.toLowerCase().includes(productTitle.toLowerCase())) ||
        (productTitle && productTitle.toLowerCase().includes(p.title.toLowerCase()))
    );
    if (!chosen && catalogProducts.length > 0) {
      chosen = catalogProducts[0];
    }
    if (chosen) {
      const vars = chosen.variants || [];
      let defaultVar = vars.length > 0 ? vars[0] : null;
      if (variantName && vars.length > 0) {
        const found = vars.find(
          (v: any) =>
            v.name.toLowerCase() === variantName.toLowerCase() ||
            v.label.toLowerCase().includes(variantName.toLowerCase())
        );
        if (found) defaultVar = found;
      }
      setOrderProduct({
        id: chosen.id,
        title: chosen.title,
        price: price || chosen.price,
        imageUrl: defaultVar?.imageUrl || imageUrl || chosen.imageUrl,
        variants: vars,
      });
      setSelectedVariant(defaultVar);
    } else {
      setOrderProduct({
        title: productTitle || defaultCatalog[0]?.title || 'Cute Daisy Flower 3D Patch Mini Folding Ladies Wallet',
        price: price || defaultCatalog[0]?.price || 350,
        imageUrl: imageUrl || defaultCatalog[0]?.imageUrl,
        variants: defaultCatalog[0]?.variants || [],
      });
      setSelectedVariant(defaultCatalog[0]?.variants?.[0] || null);
    }
    setOrderQuantity(1);
    setQuickOrderError(null);
    setIsSelectingProduct(false);
    setShowOrderModal(true);
    setShowQuickMenu(false);
  };

  const handleSubmitQuickOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custPhone.trim() || !custAddress.trim() || isSubmittingOrder) return;
    setQuickOrderError(null);
    setIsSubmittingOrder(true);

    const qty = Math.max(1, Number(orderQuantity) || 1);
    const deliveryCharge = custLocation === 'inside_dhaka' ? 70 : 130;
    const totalAmount = (orderProduct.price * qty) + deliveryCharge;
    const chosenVariantLabel = selectedVariant ? (selectedVariant.label || selectedVariant.name) : '';

    try {
      let activeSessionId = sessionId;
      let activeToken = chatToken || localStorage.getItem('giftghor_chat_token') || '';
      if (!activeSessionId || !activeToken) {
        const initialized = await initVisitorSession(activeSessionId || undefined);
        if (initialized) {
          activeSessionId = initialized.sessionId;
          activeToken = initialized.chatToken;
        }
      }
      const res = await fetch('/api/orders/quick-create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeToken ? { 'X-Chat-Token': activeToken } : {}),
        },
        body: JSON.stringify({
          customerName: custName.trim() || 'সম্মানিত ক্রেতা',
          customerPhone: custPhone.trim(),
          customerAddress: custAddress.trim(),
          productName: orderProduct.title,
          productPrice: orderProduct.price,
          deliveryLocation: custLocation,
          quantity: qty,
          variant: chosenVariantLabel,
          sessionId: activeSessionId,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setShowOrderModal(false);
        setIsSelectingProduct(false);
        const orderNum = data.orderNumber;

        const currentOrderData: InvoiceOrderData = data.receiptOrder || {
          orderNumber: orderNum,
          customerName: custName.trim() || 'সম্মানিত ক্রেতা',
          customerPhone: custPhone.trim(),
          customerAddress: custAddress.trim(),
          productName: chosenVariantLabel ? `${orderProduct.title} (${chosenVariantLabel})` : orderProduct.title,
          productPrice: orderProduct.price,
          quantity: qty,
          variant: chosenVariantLabel,
          imageUrl: selectedVariant?.imageUrl || orderProduct.imageUrl,
          deliveryLocation: custLocation,
          deliveryCharge,
          totalAmount,
          createdAt: new Date().toISOString(),
          status: 'confirmed',
          source: 'chat_instant',
        };

        // Immediately open branded invoice modal for the customer
        setInvoiceModalOrder(currentOrderData);
        setShowInvoiceModal(true);

        const confirmText = `✅ **অর্ডার সফলভাবে কনফার্ম হয়েছে!**\n\n` +
          `🆔 **অর্ডার আইডি:** #${orderNum}\n` +
          `🛍️ **প্রোডাক্ট:** ${orderProduct.title}\n` +
          (chosenVariantLabel ? `🎨 **কালার / ভ্যারিয়েন্ট:** ${chosenVariantLabel}\n` : '') +
          `🔢 **পরিমাণ:** ${qty}টি\n` +
          `👤 **নাম:** ${custName || 'সম্মানিত ক্রেতা'}\n` +
          `📞 **মোবাইল:** ${custPhone}\n` +
          `📍 **ঠিকানা:** ${custAddress}\n` +
          `💰 **সর্বমোট বিল:** ৳${totalAmount} BDT (ক্যাশ অন ডেলিভারি)\n\n` +
          `আমরা দ্রুত পার্সেলটি প্যাক করে আপনার দেওয়া ঠিকানায় পাঠিয়ে দিচ্ছি। ধন্যবাদ! ❤️`;

        const newMsg: ChatMessage = {
          id: 'ord-msg-' + Date.now(),
          sessionId,
          sender: 'bot',
          text: confirmText,
          timestamp: new Date().toISOString(),
          receiptOrder: currentOrderData,
        };

        setMessages((prev) => [...prev, newMsg]);
        setCustName('');
        setCustPhone('');
        setCustAddress('');
        setAutoDetectedReason('');
        setOrderQuantity(1);
      } else {
        setQuickOrderError(data.error || 'অর্ডার করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
      }
    } catch (err) {
      setQuickOrderError('নেটওয়ার্ক সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // Structured action cards (Reference style from IMG_1503 & IMG_1504)
  const mainActionOptions = [
    {
      id: 'offers',
      emoji: '🎁',
      title: 'আমার অফার ও হট ডিলস',
      action: () => handleSendMessage('আপনাদের বর্তমান স্পেশাল অফার ও হট ডিলগুলো কি কি?'),
    },
    {
      id: 'products',
      emoji: '🛍️',
      title: 'ট্রেন্ডি লেডিস ব্যাগ ও ওয়ালেট',
      action: () => handleSendMessage('আপনাদের ট্রেন্ডি ব্যাগ ও ওয়ালেটের সেরা কালেকশনগুলো দেখান'),
    },
    {
      id: 'delivery',
      emoji: '🚚',
      title: 'ডেলিভারি চার্জ ও সময়',
      action: () => handleSendMessage('ডেলিভারি চার্জ কত এবং ঢাকায় বা ঢাকার বাইরে কত দিনে পৌঁছায়?'),
    },
    {
      id: 'quick-order',
      emoji: '⚡',
      title: '১-ক্লিক ইনস্ট্যান্ট অর্ডার',
      action: () => handleOpenOrderModal(),
    },
  ];

  const extendedActionOptions = [
    {
      id: 'order-status',
      emoji: '📦',
      title: 'অর্ডারের বর্তমান অবস্থা জানতে চাই',
      action: () => handleSendMessage('আমার অর্ডারটির বর্তমান অবস্থা বা কবে নাগাদ পাবো তা জানতে চাই'),
    },
    {
      id: 'live-support',
      emoji: '👩‍💼',
      title: 'লাইভ প্রতিনিধির সাথে কথা বলুন',
      action: () => handleSendMessage('আমি সরাসরি একজন লাইভ প্রতিনিধির সাথে কথা বলতে চাই'),
    },
    {
      id: 'policy',
      emoji: '🛡️',
      title: 'রিটার্ন ও রিপ্লেসমেন্ট পলিসি',
      action: () => handleSendMessage('প্রোডাক্টে কোনো সমস্যা থাকলে রিটার্ন বা রিপ্লেসমেন্ট পলিসি কি?'),
    },
  ];

  return (
    <div
      id="giftghor-support-root"
      className={
        standalone
          ? "w-full h-full flex flex-col min-h-0 relative font-sans text-[#262626]"
          : isIframeEmbed
          ? "w-full h-full font-sans text-[#262626] flex flex-col justify-end items-end p-2 overflow-hidden min-h-0"
          : "relative z-50 font-sans text-[#262626]"
      }
    >
      {/* Floating launcher trigger button (Gift Ghor Amber Brand Color #ECA548) */}
      {!standalone && (
        <div className={isIframeEmbed ? "relative flex flex-col items-end gap-3 z-50" : "fixed flex flex-col items-end gap-3 z-50 bottom-6 right-6"}>
          {/* Teaser notification bubble */}
          <AnimatePresence>
            {!isOpen && showTeaser && (
              <motion.div
                initial={{ opacity: 0, y: 15, scale: 0.92 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                className="bg-white rounded-2xl p-3.5 shadow-xl border border-gray-100 max-w-[280px] relative cursor-pointer group hover:border-[#ECA548] transition-all"
                onClick={() => {
                  setIsOpen(true);
                  setShowTeaser(false);
                }}
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#FDF7EE] text-[#ECA548] flex items-center justify-center shrink-0 font-bold text-sm overflow-hidden border border-[#ECA548]/20">
                    {branding.logoUrl ? (
                      <img src={branding.logoUrl} alt="Logo" className="w-full h-full object-contain p-0.5" />
                    ) : (
                      <span>🎁</span>
                    )}
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[#262626]">Gift Ghor AI</p>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowTeaser(false);
                        }}
                        className="text-gray-400 hover:text-gray-600 p-0.5"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                      হ্যালো! ব্যাগ বা ওয়ালেট দেখতে অথবা অর্ডারের তথ্যের জন্য ট্যাপ করুন।
                    </p>
                  </div>
                </div>
                <div className="absolute -bottom-2 right-6 w-3.5 h-3.5 bg-white border-b border-r border-gray-100 transform rotate-45" />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Launcher Button (Original Brand Color #ECA548) */}
          <motion.button
            id="giftghor-chat-launcher-btn"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              setIsOpen(!isOpen);
              setShowTeaser(false);
            }}
            aria-label="Open Gift Ghor Chat"
            style={{ backgroundColor: branding.primaryColor || '#ECA548' }}
            className="w-14 h-14 rounded-full shadow-2xl flex items-center justify-center text-white transition-shadow hover:shadow-[#ECA548]/40"
          >
            <AnimatePresence mode="wait">
              {isOpen ? (
                <motion.div
                  key="close-icon"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                >
                  <X className="w-6 h-6 text-white" />
                </motion.div>
              ) : (
                <motion.div
                  key="chat-icon"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  className="relative"
                >
                  <MessageSquare className="w-6 h-6 text-white" />
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-400 border-2 border-white rounded-full animate-pulse" />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.button>
        </div>
      )}

      {/* Main Chat Window (Clean, spacious UI inspired by reference) */}
      <AnimatePresence>
        {(isOpen || standalone) && (
          <motion.div
            id="giftghor-chat-window"
            initial={standalone ? false : { opacity: 0, y: 20, scale: 0.96 }}
            animate={standalone ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={standalone ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.96 }}
            style={standalone ? { transform: 'none' } : undefined}
            transition={{ duration: 0.2 }}
            className={`relative flex flex-col bg-[#F6F7F9] overflow-hidden min-h-0 ${
              standalone
                ? 'w-full h-full rounded-none border-0 shadow-none flex-1'
                : isIframeEmbed
                ? 'fixed inset-0 w-full h-full rounded-3xl z-50 flex-1 shadow-2xl border border-[#E5E7EB]'
                : 'fixed bottom-24 right-4 sm:right-6 w-[390px] max-w-[calc(100vw-2rem)] h-[620px] max-h-[calc(100vh-7.5rem)] rounded-3xl z-50 shadow-2xl border border-[#E5E7EB]'
            }`}
          >
            {/* 1. Header: Clean 56px YouTube/Zendesk Minimalist Top Bar */}
            <div className="bg-white h-14 px-4 sm:px-5 border-b border-[#E5E7EB] flex items-center justify-between shrink-0 z-10">
              {/* Brand Logo & Title */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#FEF6EA] flex items-center justify-center text-[#B8731E] shrink-0 border border-[#FDE6C4] overflow-hidden">
                  {branding.logoUrl ? (
                    <img
                      src={branding.logoUrl}
                      alt={branding.storeName || "Logo"}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-0.5"
                    />
                  ) : (
                    <Gift className="w-4 h-4 text-[#ECA548]" />
                  )}
                </div>
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-bold text-[15px] tracking-tight text-[#111827] truncate">
                    {branding.storeName || 'Gift Ghor'}
                  </span>
                  <span className="hidden sm:inline text-[#D1D5DB]" aria-hidden="true">·</span>
                  <span className="text-xs font-medium text-[#6B7280] shrink-0">
                    Shopping Assistant
                  </span>
                </div>
              </div>

              {/* Top-Right Corner: Gemini Live Customer Care, Reset & Close */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowLiveVoice(true)}
                  title="লাইভ ভয়েস কল (Customer Support)"
                  aria-label="Start Customer Support Live Voice Call"
                  className="h-8 px-3 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <AudioWaveform className="w-3.5 h-3.5 text-[#ECA548] shrink-0" />
                  <span>Live Call</span>
                </button>
                <button
                  onClick={handleResetChat}
                  title="নতুন চ্যাট শুরু করুন"
                  className="w-8 h-8 rounded-xl bg-[#F6F7F9] hover:bg-[#F1F3F5] border border-[#E5E7EB] text-[#6B7280] hover:text-[#111827] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                {!standalone ? (
                  <button
                    onClick={() => setIsOpen(false)}
                    aria-label="Close Chat"
                    className="w-8 h-8 rounded-xl bg-[#F6F7F9] hover:bg-[#F1F3F5] border border-[#E5E7EB] text-[#4B5563] hover:text-[#111827] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <div className="relative" ref={siteMenuRef}>
                    <button
                      type="button"
                      onClick={() => setShowSiteMenu((prev) => !prev)}
                      aria-label="Website Menu"
                      aria-haspopup="menu"
                      aria-expanded={showSiteMenu}
                      title="Menu"
                      className="w-8 h-8 rounded-xl bg-[#F6F7F9] hover:bg-[#F1F3F5] border border-[#E5E7EB] text-[#111827] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {showSiteMenu ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                    </button>

                    {showSiteMenu && (
                      <div
                        role="menu"
                        className="absolute right-0 top-full mt-2 w-56 bg-white border border-[#E5E7EB] rounded-2xl shadow-xl py-1.5 z-50"
                      >
                        <a
                          role="menuitem"
                          href="https://giftghorbd.com/about-us"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setShowSiteMenu(false)}
                          className="w-full px-3.5 py-2.5 text-left text-[13px] font-medium text-[#111827] hover:bg-[#F6F7F9] flex items-center justify-between transition-colors whitespace-nowrap"
                        >
                          <span>About Us</span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                        </a>
                        <a
                          role="menuitem"
                          href="https://giftghorbd.com/privacy-policy"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setShowSiteMenu(false)}
                          className="w-full px-3.5 py-2.5 text-left text-[13px] font-medium text-[#111827] hover:bg-[#F6F7F9] flex items-center justify-between transition-colors whitespace-nowrap"
                        >
                          <span>Privacy Policy</span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                        </a>
                        <div className="my-1 border-t border-[#F3F4F6]" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowSiteMenu(false);
                            setShowCompanyInfoModal(true);
                          }}
                          className="w-full px-3.5 py-2.5 text-left text-[13px] font-medium text-[#111827] hover:bg-[#F6F7F9] flex items-center justify-between transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <span>Company Information</span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Admin Connected / Live Notification Banner */}
            {sessionMeta.adminConnected || sessionMeta.mode === 'admin_takeover' ? (
              <div className="bg-[#ECFDF5] border-b border-[#A7F3D0] text-[#065F46] px-4 py-2 flex items-center justify-between text-xs shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#059669]" />
                  <span className="font-semibold text-xs">এডমিন বিশেষজ্ঞ লাইভ যুক্ত আছেন</span>
                </div>
                <span className="text-[11px] font-semibold text-[#059669]">
                  Connected
                </span>
              </div>
            ) : null}

            {/* Body Split: Desktop Left Quick Rail (Standalone only) + Main Conversation Stream */}
            <div className="flex-1 flex min-h-0 overflow-hidden">
              {standalone && (
                <aside className="hidden lg:flex w-68 bg-white border-r border-[#E5E7EB] flex-col justify-between p-4 shrink-0 overflow-y-auto">
                  <div className="space-y-5">
                    <div>
                      <p className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-wider px-2 mb-2">
                        দ্রুত সেবা
                      </p>
                      <div className="space-y-1">
                        {mainActionOptions.map((opt) => (
                          <button
                            key={opt.id}
                            onClick={opt.action}
                            className="w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between text-[13px] font-medium text-[#111827] hover:bg-[#F6F7F9] transition-colors cursor-pointer group"
                          >
                            <span className="flex items-center gap-2.5 truncate">
                              <span className="text-base shrink-0">{opt.emoji}</span>
                              <span className="truncate">{opt.title}</span>
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#9CA3AF] group-hover:text-[#111827] transition-colors shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-[#E5E7EB] pt-4">
                      <p className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-wider px-2 mb-2">
                        আরো অপশন
                      </p>
                      <div className="space-y-1">
                        {extendedActionOptions.map((opt) => (
                          <button
                            key={opt.id}
                            onClick={opt.action}
                            className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2.5 text-[13px] font-medium text-[#4B5563] hover:text-[#111827] hover:bg-[#F6F7F9] transition-colors cursor-pointer"
                          >
                            <span className="text-sm shrink-0">{opt.emoji}</span>
                            <span className="truncate">{opt.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#E5E7EB] space-y-2.5">
                    <div className="bg-[#FEF6EA] border border-[#FDE6C4] rounded-xl p-3 space-y-2">
                      <p className="text-xs font-semibold text-[#111827]">সরাসরি কথা বলতে চান?</p>
                      <p className="text-[11px] text-[#6B7280] leading-relaxed">
                        অর্ডার বা প্রোডাক্ট সম্পর্কে জানতে লাইভ ভয়েস কল শুরু করুন।
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowLiveVoice(true)}
                        className="w-full py-2 px-3 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <AudioWaveform className="w-3.5 h-3.5 text-[#ECA548]" />
                        <span>Live Voice Support</span>
                      </button>
                    </div>
                  </div>
                </aside>
              )}

              {/* 2. Chat Feed Area */}
              <div ref={chatFeedRef} className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 bg-[#F6F7F9] overscroll-contain touch-pan-y">
                <div className={`${standalone ? 'max-w-3xl mx-auto w-full' : 'w-full'} space-y-5`}>
              {/* Permanent Welcome Greeting & Quick Action Cards: ALWAYS PRESENT, NEVER VANISHES */}
              <div className="flex flex-col items-start">
                <div className="flex items-start gap-3 max-w-[92%] sm:max-w-[82%]">
                  {/* Bot Avatar */}
                  <div className="w-7 h-7 rounded-full bg-white border border-[#E5E7EB] flex items-center justify-center shrink-0 mt-0.5 text-[#ECA548] overflow-hidden">
                    {branding.logoUrl ? (
                      <img src={branding.logoUrl} alt="Bot" referrerPolicy="no-referrer" className="w-full h-full object-contain p-0.5" />
                    ) : (
                      <Gift className="w-3.5 h-3.5 text-[#ECA548]" />
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {/* Welcome Message Bubble */}
                    <div className="bg-white text-[#111827] border border-[#E5E7EB] rounded-2xl rounded-tl-sm px-4 py-3.5 text-[14px] leading-[1.65] shadow-2xs">
                      <div className="font-semibold text-[#111827] mb-1">হ্যালো! স্বাগতম গিফট ঘরে</div>
                      <div className="text-[#374151] leading-[1.65] mb-1.5">
                        আমি গিফট ঘর-এর এআই শপিং অ্যাসিস্ট্যান্ট। লেডিস ওয়ালেট, ব্যাগ বা গিফট আইটেম খুঁজে পেতে ও অর্ডার করতে সাহায্য করতে পারি।
                      </div>
                      <div className="text-[#6B7280] text-xs leading-relaxed">
                        সরাসরি দেখতে বা অর্ডার করতে নিচের অপশনগুলোতে ট্যাপ করুন অথবা মেসেজ লিখুন:
                      </div>
                    </div>
                  </div>
                </div>

                {/* Structured Quick Option Cards (Visible on mobile/widget; on desktop standalone they live cleanly in the left rail too) */}
                <div className={`w-full mt-3 pl-10 pr-1 space-y-2 ${standalone ? 'lg:hidden' : ''}`}>
                  <div className="bg-white border border-[#E5E7EB] rounded-2xl p-2 space-y-1">
                    {mainActionOptions.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={opt.action}
                        className="w-full bg-white hover:bg-[#F6F7F9] active:scale-[0.99] rounded-xl px-3 py-2.5 flex items-center justify-between transition-colors text-left group cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-base">{opt.emoji}</span>
                          <span className="text-[13px] font-medium text-[#111827] group-hover:text-[#B8731E] transition-colors">
                            {opt.title}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#111827] group-hover:translate-x-0.5 transition-all shrink-0" />
                      </button>
                    ))}

                    {/* Expandable More Options */}
                    <AnimatePresence>
                      {showMoreOptions && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          className="space-y-1 overflow-hidden pt-1 border-t border-[#F1F3F5]"
                        >
                          {extendedActionOptions.map((opt) => (
                            <button
                              key={opt.id}
                              onClick={opt.action}
                              className="w-full bg-white hover:bg-[#F6F7F9] active:scale-[0.99] rounded-xl px-3 py-2.5 flex items-center justify-between transition-colors text-left group cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5">
                                <span className="text-base">{opt.emoji}</span>
                                <span className="text-[13px] font-medium text-[#111827] group-hover:text-[#B8731E] transition-colors">
                                  {opt.title}
                                </span>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#111827] group-hover:translate-x-0.5 transition-all shrink-0" />
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Toggle "+ আরো অপশন" Button */}
                    <button
                      type="button"
                      onClick={() => setShowMoreOptions(!showMoreOptions)}
                      className="w-full bg-[#F6F7F9] hover:bg-[#F1F3F5] rounded-xl px-3 py-2 flex items-center justify-between transition-colors text-left group cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#4B5563] group-hover:text-[#111827]">
                        <span>{showMoreOptions ? '−' : '+'}</span>
                        <span>{showMoreOptions ? 'কম দেখান' : 'আরো দেখুন'}</span>
                      </div>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-[#6B7280] transition-transform ${
                          showMoreOptions ? 'rotate-180 text-[#111827]' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Dynamic Conversation Messages */}
              {messages.map((msg) => {
                const isUser = msg.sender === 'user';

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-start gap-3 max-w-[90%] sm:max-w-[80%]">
                      {/* Bot Avatar */}
                      {!isUser && (
                        <div className="w-7 h-7 rounded-full bg-white border border-[#E5E7EB] flex items-center justify-center shrink-0 mt-0.5 text-[#ECA548] overflow-hidden">
                          {branding.logoUrl ? (
                            <img src={branding.logoUrl} alt="Bot" referrerPolicy="no-referrer" className="w-full h-full object-contain p-0.5" />
                          ) : (
                            <Gift className="w-3.5 h-3.5 text-[#ECA548]" />
                          )}
                        </div>
                      )}

                      <div className="flex flex-col gap-1.5">
                        {/* Message Bubble */}
                        <div
                          className={`rounded-2xl px-4 py-3 text-[14px] leading-[1.65] ${
                            isUser
                              ? 'bg-[#18181B] text-white rounded-br-sm font-normal shadow-2xs'
                              : 'bg-white text-[#111827] border border-[#E5E7EB] rounded-tl-sm shadow-2xs'
                          }`}
                        >
                          {msg.isVoice && isUser && (
                            <div className="flex items-center gap-1 text-[11px] font-medium text-[#ECA548] mb-1">
                              <Mic className="w-3 h-3" />
                              <span>ভয়েস মেসেজ</span>
                            </div>
                          )}
                          {msg.audio && (
                            <div className="mb-2">
                              <audio
                                controls
                                preload="metadata"
                                src={msg.audio}
                                className="h-8 max-w-[230px] rounded-lg"
                              />
                            </div>
                          )}
                          {msg.image && (
                            <div className="mb-2.5 overflow-hidden rounded-xl border border-gray-100 max-w-[220px]">
                              <img src={msg.image} alt="Uploaded" className="w-full h-auto max-h-48 object-cover rounded-xl" />
                            </div>
                          )}

                          <div className="whitespace-pre-line leading-relaxed">
                            {(() => {
                              if (!msg.text) return '';
                              const urlRegex = /(https?:\/\/[^\s\)\*]+)/g;
                              const parts = msg.text.split(urlRegex);
                              return parts.map((part, i) => {
                                if (part.match(urlRegex)) {
                                  return (
                                    <a
                                      key={i}
                                      href={part}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={`inline-flex items-center gap-1 font-bold underline break-all my-1 px-1.5 py-0.5 rounded transition ${
                                        isUser
                                          ? 'text-white underline hover:opacity-80'
                                          : 'text-sky-600 hover:text-sky-800'
                                      }`}
                                    >
                                      <span>{part}</span>
                                      <ExternalLink className="w-3 h-3 inline-block" />
                                    </a>
                                  );
                                }
                                return part;
                              });
                            })()}
                          </div>
                        </div>

                        {/* Digital Receipt Card for Confirmed Orders */}
                        {(() => {
                          const fallbackPrice = Number(msg.orderData?.productPrice || 790);
                          const fallbackQty = Number(msg.orderData?.quantity || 1);
                          const fallbackInside = msg.orderData?.customerAddress ? /dhaka|ঢাকা/i.test(msg.orderData.customerAddress) : true;
                          const fallbackDel = fallbackInside ? 70 : 130;
                          const orderDataToRender: InvoiceOrderData | null = msg.receiptOrder || (
                            msg.orderData && msg.orderData.customerPhone && msg.orderData.customerAddress && (msg.orderData.orderStatus === 'confirmed' || msg.text?.includes('অর্ডার') || msg.text?.includes('কনফার্ম'))
                              ? {
                                  orderNumber: (msg.text.match(/#?(GG-\d+)/i)?.[1]) || 'GG-' + Math.floor(10000 + Math.random() * 90000),
                                  customerName: msg.orderData.customerName || 'সম্মানিত ক্রেতা',
                                  customerPhone: msg.orderData.customerPhone,
                                  customerAddress: msg.orderData.customerAddress,
                                  productName: msg.orderData.productDetails || 'Gift Ghor Item',
                                  productPrice: fallbackPrice,
                                  quantity: fallbackQty,
                                  variant: msg.orderData.variant,
                                  deliveryLocation: fallbackInside ? 'inside_dhaka' : 'outside_dhaka',
                                  deliveryCharge: fallbackDel,
                                  totalAmount: fallbackPrice * fallbackQty + fallbackDel,
                                  createdAt: msg.timestamp,
                                  status: 'confirmed',
                                  imageUrl: defaultCatalog[0]?.imageUrl,
                                }
                              : null
                          );

                          if (orderDataToRender) {
                            return (
                              <DigitalReceiptCard
                                order={orderDataToRender}
                                onOpenInvoiceModal={(ord) => {
                                  setInvoiceModalOrder(ord);
                                  setShowInvoiceModal(true);
                                }}
                              />
                            );
                          }
                          return null;
                        })()}

                        {/* Interactive Product Showcase Cards for Bot Messages */}
                        {!isUser && msg.text && (
                          (() => {
                            if (!msg.text || !catalogProducts || catalogProducts.length === 0) return null;
                            const text = msg.text.toLowerCase();

                            // Specific aliases & keywords mapping
                            const aliases: { [key: string]: string[] } = {
                              'bucket': ['bucket', 'হোবো', 'বাকেট'],
                              'curved': ['curved', 'ক্যার্ভড', '১৬৫০', '১১৫০'],
                              'daisy': ['daisy', 'ডেইজি', '৩৫০'],
                              'vanity': ['vanity', 'ভ্যানিটি', '৬০০'],
                              'pearl': ['pearl', 'পার্ল', '৫৫০'],
                              'rabbit': ['rabbit', 'র‍্যাবিট'],
                              'bow': ['bow', 'বো'],
                            };

                            const matches: { product: any; score: number }[] = [];

                            for (const p of catalogProducts) {
                              if (!p || !p.title) continue;
                              const titleLower = p.title.toLowerCase();
                              let score = 0;

                              for (const [key, keywords] of Object.entries(aliases)) {
                                if (titleLower.includes(key)) {
                                  for (const kw of keywords) {
                                    if (text.includes(kw)) score += 50;
                                  }
                                }
                              }

                              const uniqueWords = titleLower.split(/\s+/).filter((w: string) => w.length > 3 && !['shoulder', 'crossbody', 'ladies', 'women', 'fashion', 'casual', 'small', 'large', 'mini', 'gift', 'ghor'].includes(w));
                              for (const w of uniqueWords) {
                                if (text.includes(w)) score += 10;
                              }

                              if (score >= 20) {
                                matches.push({ product: p, score });
                              }
                            }

                            matches.sort((a, b) => b.score - a.score);
                            let matchedProducts: any[] = [];
                            if (matches.length === 1) {
                              matchedProducts = [matches[0].product];
                            } else if (matches.length >= 2) {
                              // If top match score is significantly higher, display ONLY the top exact match
                              if (matches[0].score >= 40 && matches[0].score >= matches[1].score * 1.3) {
                                matchedProducts = [matches[0].product];
                              } else {
                                matchedProducts = [matches[0].product, matches[1].product];
                              }
                            }

                            if (matchedProducts.length === 0) return null;

                            return (
                              <div className="flex flex-col gap-2 mt-1">
                                {matchedProducts.map((p, idx) => (
                                  <InlineProductCard
                                    key={idx}
                                    product={p}
                                    onOrderNow={(selectedP) => {
                                      setInlineCheckoutMsgId(msg.id);
                                      setInlineCheckoutProduct(selectedP);
                                    }}
                                  />
                                ))}
                              </div>
                            );
                          })()
                        )}

                        {/* Inline Interactive Checkout Form Component */}
                        {!isUser && inlineCheckoutMsgId === msg.id && inlineCheckoutProduct && (
                          <InlineChatCheckoutForm
                            product={inlineCheckoutProduct}
                            catalogProducts={catalogProducts}
                            sessionId={sessionId}
                            chatToken={chatToken}
                            onCancel={() => {
                              setInlineCheckoutMsgId(null);
                              setInlineCheckoutProduct(null);
                            }}
                            onOrderSuccess={(confirmedOrder) => {
                              setMessages((prev) =>
                                prev.map((m) => (m.id === msg.id ? { ...m, receiptOrder: confirmedOrder } : m))
                              );
                              setInlineCheckoutMsgId(null);
                              setInlineCheckoutProduct(null);
                              setInvoiceModalOrder(confirmedOrder);
                              setShowInvoiceModal(true);
                            }}
                          />
                        )}

                        {/* Timestamp & Read Receipt / Delivered Status */}
                        <div className={`flex items-center gap-1.5 text-[11px] text-[#9CA3AF] tabular-nums px-1 ${isUser ? 'justify-end' : 'justify-start'}`}>
                          <span>
                            {new Date(msg.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {isUser && (
                            <span className="flex items-center gap-0.5 text-[#B8731E] font-medium" title="Delivered & Read by Gift Ghor">
                              <span className="tracking-tighter">✓✓</span>
                              <span className="text-[11px] text-[#9CA3AF] font-normal">ডেলিভার্ড</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Typing Indicator */}
              <AnimatePresence>
                {isTyping && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    className="flex items-center gap-2 pl-10"
                  >
                    <div className="bg-white border border-[#E5E7EB] px-3.5 py-2 rounded-2xl rounded-tl-sm shadow-2xs flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#ECA548] animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#ECA548] animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#ECA548] animate-bounce" style={{ animationDelay: '300ms' }} />
                      <span className="text-xs font-medium text-[#6B7280] ml-1">
                        উত্তর প্রস্তুত হচ্ছে...
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div ref={messagesEndRef} />
                </div>
              </div>
            </div>

            {/* Quick Menu Popup Drawer (triggered by ☰ button) */}
            <AnimatePresence>
              {showQuickMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 12 }}
                  className="bg-white border-t border-[#E5E7EB] px-4 py-3 shadow-lg z-20 space-y-1.5"
                >
                  <div className="flex items-center justify-between pb-1.5 border-b border-[#F1F3F5]">
                    <span className="text-xs font-semibold text-[#111827] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#ECA548]" />
                      দ্রুত সেবা ও অপশনসমূহ
                    </span>
                    <button
                      onClick={() => setShowQuickMenu(false)}
                      className="text-[#6B7280] hover:text-[#111827] p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {[...mainActionOptions, ...extendedActionOptions].map((opt) => (
                      <button
                        key={opt.id}
                        onClick={opt.action}
                        className="bg-[#F6F7F9] hover:bg-[#FEF6EA] hover:border-[#FDE6C4] border border-[#E5E7EB] rounded-xl px-2.5 py-2 text-left flex items-center gap-2 transition-colors text-xs font-medium text-[#374151] hover:text-[#B8731E] cursor-pointer"
                      >
                        <span>{opt.emoji}</span>
                        <span className="truncate">{opt.title}</span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Image Preview Banner */}
            {selectedImage && (
              <div className="px-4 py-2 bg-[#FEF6EA] border-t border-[#FDE6C4] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <img src={selectedImage} alt="Selected" className="w-8 h-8 object-cover rounded-lg border border-[#FDE6C4]" />
                  <span className="text-xs font-medium text-[#B8731E]">ছবি যুক্ত হয়েছে</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedImage(null)}
                  className="p-1 rounded-full text-[#B8731E] hover:bg-[#FDE6C4]/50 transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Voice Notice Feedback Toast */}
            {voiceNotice && (
              <div className="px-4 py-2 bg-amber-50 border-t border-amber-200 text-[#D97706] text-xs font-semibold flex items-center justify-between animate-fadeIn shrink-0">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#ECA548]" />
                  {voiceNotice}
                </span>
                <button
                  type="button"
                  onClick={() => setVoiceNotice(null)}
                  className="text-gray-400 hover:text-gray-600 p-0.5 rounded cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* 4. Bottom Input Bar / Active Voice Recording Dock */}
            {isRecording ? (
              <div className="px-3.5 py-2.5 bg-gradient-to-r from-red-50/95 via-amber-50/90 to-orange-50/95 border-t border-red-200/80 flex items-center justify-between gap-2 shrink-0 animate-fadeIn">
                {/* Left: Live pulsing indicator + audio wave animation + timer */}
                <div className="flex items-center gap-2 min-w-0">
                  <div className="relative flex items-center justify-center shrink-0">
                    <span className="absolute w-4 h-4 rounded-full bg-red-400 animate-ping opacity-75" />
                    <span className="relative w-2.5 h-2.5 rounded-full bg-red-600" />
                  </div>

                  {/* Equalizer Waveform Bars */}
                  <div className="flex items-end gap-0.5 h-4 px-1 shrink-0">
                    <span className="w-1 bg-red-500 rounded-full animate-bounce [animation-delay:-0.3s] h-3" />
                    <span className="w-1 bg-amber-500 rounded-full animate-bounce [animation-delay:-0.15s] h-4" />
                    <span className="w-1 bg-orange-500 rounded-full animate-bounce [animation-delay:-0.4s] h-2.5" />
                    <span className="w-1 bg-red-500 rounded-full animate-bounce [animation-delay:-0.2s] h-3.5" />
                  </div>

                  <span className="text-xs font-mono font-bold text-red-700 bg-red-100/90 px-1.5 py-0.5 rounded shrink-0">
                    {formatDuration(recordingDuration)}
                  </span>

                  <span className="text-xs text-gray-700 font-medium truncate italic max-w-[120px] sm:max-w-[200px]">
                    {speechText ? `"${speechText}"` : 'শুনছি... কথা বলুন'}
                  </span>
                </div>

                {/* Right: Language toggle + Cancel + Finish (Text) + Send (Instant) */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSpeechLang((prev) => (prev === 'bn-BD' ? 'en-US' : 'bn-BD'))}
                    title="ভাষা নির্বাচন করুন"
                    className="text-[10.5px] font-bold px-2 py-1 rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 active:scale-95 transition shadow-2xs cursor-pointer"
                  >
                    {speechLang === 'bn-BD' ? '🇧🇩 বাংলা' : '🇬🇧 EN'}
                  </button>

                  <button
                    type="button"
                    onClick={cancelVoiceRecording}
                    title="বাতিল করুন"
                    className="w-8 h-8 rounded-xl bg-white border border-gray-200 hover:bg-rose-50 hover:text-rose-600 text-gray-500 flex items-center justify-center active:scale-95 transition shadow-2xs cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(false)}
                    title="টেক্সট হিসেবে নিন"
                    className="h-8 px-2 rounded-xl bg-[#ECA548] hover:bg-[#d89236] text-white text-xs font-bold flex items-center gap-1 active:scale-95 transition shadow-2xs cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>টেক্সট</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(true)}
                    title="সরাসরি AI-কে পাঠান"
                    className="w-8 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center active:scale-95 transition shadow-2xs cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : isTranscribing ? (
              <div className="px-3.5 py-3 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border-t border-amber-200/80 flex items-center justify-center gap-2.5 text-xs font-semibold text-amber-900 shrink-0 animate-fadeIn">
                <Loader2 className="w-4 h-4 text-[#ECA548] animate-spin shrink-0" />
                <span>ভয়েস প্রসেস করা হচ্ছে...</span>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="px-4 py-3 bg-white border-t border-[#E5E7EB] shrink-0"
              >
                <div className={`${standalone ? 'max-w-3xl mx-auto w-full' : 'w-full'} flex items-center gap-2`}>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={handleImageSelect}
                  className="hidden"
                />

                {/* Action Menu */}
                <button
                  type="button"
                  onClick={() => setShowQuickMenu(!showQuickMenu)}
                  title="দ্রুত অপশন মেনু"
                  className={`w-9 h-9 rounded-xl flex items-center justify-center text-[#4B5563] hover:text-[#111827] hover:bg-[#F6F7F9] active:scale-95 transition-all shrink-0 cursor-pointer ${standalone ? 'lg:hidden' : ''}`}
                >
                  <Menu className="w-5 h-5" />
                </button>

                {/* Clean Composer Input Container */}
                <div className="flex-1 bg-[#F6F7F9] border border-[#E5E7EB] focus-within:bg-white focus-within:border-[#18181B] rounded-2xl px-3.5 py-2 flex items-center gap-2 transition-all">
                  <input
                    ref={inputRef}
                    type="text"
                    id="giftghor-chat-input"
                    value={inputVal}
                    onChange={(e) => setInputVal(e.target.value)}
                    onFocus={() => {
                      setTimeout(() => scrollToBottom(true), 300);
                    }}
                    placeholder="প্রোডাক্ট বা অর্ডার সম্পর্কে লিখুন..."
                    disabled={isTyping}
                    className="flex-1 text-[16px] sm:text-sm bg-transparent focus:outline-none text-[#111827] placeholder-[#9CA3AF]"
                  />

                  {/* Camera / Image Attachment */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="ছবি পাঠান"
                    className="text-[#6B7280] hover:text-[#111827] transition-colors p-1 rounded-lg hover:bg-[#E5E7EB]/50 shrink-0 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                  </button>

                  {/* Voice Recording Microphone Button */}
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    title="মুখে বলুন (ভয়েস রেকর্ড)"
                    className="text-[#6B7280] hover:text-[#B8731E] hover:bg-[#FEF6EA] rounded-lg p-1 transition-all active:scale-95 shrink-0 flex items-center justify-center cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                </div>

                {/* Send Button */}
                <button
                  type="submit"
                  id="giftghor-chat-send-btn"
                  disabled={(!inputVal.trim() && !selectedImage) || isTyping}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                    inputVal.trim() || selectedImage
                      ? 'bg-[#18181B] hover:bg-[#27272A] text-white active:scale-95 cursor-pointer'
                      : 'bg-[#F1F3F5] text-[#9CA3AF] cursor-not-allowed'
                  }`}
                >
                  <Send className="w-4 h-4" />
                </button>
                </div>
              </form>
            )}

            {/* 1-Click Order Modal Overlay */}
            {showOrderModal && (
              <div className="absolute inset-0 bg-black/45 backdrop-blur-2xs z-50 flex items-center justify-center p-3 animate-fadeIn">
                <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden border border-[#E5E7EB] flex flex-col max-h-[92%]">
                  {/* Modal Header */}
                  <div className="bg-white border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-2">
                      {isSelectingProduct ? (
                        <button
                          type="button"
                          onClick={() => setIsSelectingProduct(false)}
                          className="w-7 h-7 rounded-full bg-[#F1F3F5] hover:bg-[#E5E7EB] text-[#111827] flex items-center justify-center transition active:scale-95 cursor-pointer"
                          title="ফিরে যান"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="w-7 h-7 rounded-lg bg-[#FEF6EA] border border-[#FDE6C4] flex items-center justify-center text-[#B8731E]">
                          <ShoppingBag className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <div>
                        <span className="font-semibold text-sm text-[#111827] block leading-tight">
                          {isSelectingProduct ? 'প্রোডাক্ট বেছে নিন' : '১-ক্লিক ইনস্ট্যান্ট অর্ডার'}
                        </span>
                        <span className="text-[11px] text-[#6B7280] block">
                          {isSelectingProduct
                            ? `${catalogProducts.filter((p) => !productSearch.trim() || p.title.toLowerCase().includes(productSearch.toLowerCase())).length}টি কালেকশন উপলব্ধ`
                            : 'ক্যাশ অন ডেলিভারি (কোনো অগ্রিম ছাড়া)'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowOrderModal(false);
                        setIsSelectingProduct(false);
                      }}
                      className="w-7 h-7 rounded-full bg-[#F1F3F5] hover:bg-[#E5E7EB] text-[#6B7280] hover:text-[#111827] flex items-center justify-center transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isSelectingProduct ? (
                    /* PRODUCT SELECTION VIEW */
                    <div className="flex flex-col flex-1 overflow-hidden">
                      {/* Search box */}
                      <div className="p-3 border-b border-[#E5E7EB] bg-[#F6F7F9] shrink-0">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={productSearch}
                            onChange={(e) => setProductSearch(e.target.value)}
                            placeholder="ব্যাগ, ওয়ালেট বা প্রোডাক্টের নাম লিখে খুঁজুন..."
                            className="w-full pl-8 pr-3 py-2 text-[16px] sm:text-xs bg-white border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-[#18181B] text-[#111827]"
                          />
                        </div>
                      </div>

                      {/* Products Scrollable List */}
                      <div className="p-3 space-y-2 overflow-y-auto flex-1 max-h-[380px]">
                        {catalogProducts
                          .filter((p) => !productSearch.trim() || p.title.toLowerCase().includes(productSearch.toLowerCase()))
                          .map((prod) => {
                            const isSelected = orderProduct.title === prod.title || orderProduct.id === prod.id;
                            const prodVars = prod.variants || [];
                            return (
                              <div
                                key={prod.id || prod.title}
                                onClick={() => {
                                  const vars = prod.variants || [];
                                  const defaultVar = vars.length > 0 ? vars[0] : null;
                                  setOrderProduct({
                                    id: prod.id,
                                    title: prod.title,
                                    price: prod.price,
                                    imageUrl: defaultVar?.imageUrl || prod.imageUrl,
                                    variants: vars,
                                  });
                                  setSelectedVariant(defaultVar);
                                  setIsSelectingProduct(false);
                                }}
                                className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center gap-3 active:scale-[0.98] ${
                                  isSelected
                                    ? 'bg-[#FEF6EA] border-[#ECA548] ring-1 ring-[#ECA548]/30'
                                    : 'bg-white hover:bg-[#F6F7F9] border-[#E5E7EB]'
                                }`}
                              >
                                <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-[#F6F7F9] shrink-0 border border-[#E5E7EB]">
                                  <img
                                    src={prod.imageUrl}
                                    alt={prod.title}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).src = OFFICIAL_GIFTGHOR_LOGO;
                                    }}
                                  />
                                  {isSelected && (
                                    <div className="absolute inset-0 bg-[#18181B]/30 flex items-center justify-center">
                                      <div className="w-5 h-5 rounded-full bg-[#18181B] text-white flex items-center justify-center">
                                        <Check className="w-3 h-3 stroke-[3]" />
                                      </div>
                                    </div>
                                  )}
                                </div>

                                <div className="flex-1 min-w-0">
                                  <h4 className="font-semibold text-xs text-[#111827] line-clamp-2 leading-tight">
                                    {prod.title}
                                  </h4>
                                  {prodVars.length > 0 && (
                                    <div className="flex items-center gap-1.5 mt-1">
                                      <div className="flex items-center -space-x-1">
                                        {prodVars.slice(0, 4).map((vr: any, vIdx: number) => (
                                          <img
                                            key={vIdx}
                                            src={vr.imageUrl}
                                            alt={vr.name}
                                            className="w-3.5 h-3.5 rounded-full border border-white object-cover"
                                          />
                                        ))}
                                      </div>
                                      <span className="text-[11px] text-[#6B7280] font-medium">
                                        {prodVars.length}টি কালার ভ্যারিয়েন্ট
                                      </span>
                                    </div>
                                  )}
                                  <div className="flex items-center justify-between mt-1.5">
                                    <span className="font-bold text-xs text-[#B8731E] tabular-nums">
                                      ৳{prod.price} BDT
                                    </span>
                                    <span
                                      className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-md transition ${
                                        isSelected
                                          ? 'bg-[#18181B] text-white'
                                          : 'bg-[#F1F3F5] text-[#374151]'
                                      }`}
                                    >
                                      {isSelected ? 'সিলেক্টেড ✓' : 'বেছে নিন'}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  ) : (
                    /* ORDER FORM WITH VISUAL PRODUCT PREVIEW */
                    <form onSubmit={handleSubmitQuickOrder} className="p-4 space-y-3 overflow-y-auto">
                      {/* Selected Product Card with Image & Variant Picker */}
                      <div className="bg-[#FEF6EA] p-3 rounded-xl border border-[#FDE6C4]">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-semibold text-[#374151] flex items-center gap-1">
                            <ShoppingBag className="w-3 h-3 text-[#B8731E]" />
                            নির্বাচিত প্রোডাক্ট:
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsSelectingProduct(true)}
                            className="text-[11px] font-semibold text-[#B8731E] hover:text-[#111827] bg-white border border-[#FDE6C4] px-2.5 py-1 rounded-lg transition-all active:scale-95 flex items-center gap-1 cursor-pointer"
                          >
                            <span>প্রোডাক্ট পরিবর্তন করুন</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="flex gap-3 items-center">
                          <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#FDE6C4] bg-white shrink-0">
                            <img
                              src={selectedVariant?.imageUrl || orderProduct.imageUrl || defaultCatalog[0]?.imageUrl}
                              alt={orderProduct.title}
                              className="w-full h-full object-cover transition-all duration-200"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = defaultCatalog[0]?.imageUrl || OFFICIAL_GIFTGHOR_LOGO;
                              }}
                            />
                            {selectedVariant && (
                              <div className="absolute bottom-0 inset-x-0 bg-black/65 text-[10px] text-white text-center font-medium py-0.5 truncate px-1">
                                {selectedVariant.name}
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-semibold text-xs text-[#111827] line-clamp-2 leading-tight">
                              {orderProduct.title}
                            </h4>
                            <div className="flex items-center justify-between mt-1.5">
                              <span className="font-bold text-sm text-[#B8731E] tabular-nums">
                                ৳{orderProduct.price} BDT
                              </span>

                              {/* Quantity Selector */}
                              <div className="flex items-center border border-[#E5E7EB] bg-white rounded-lg overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => setOrderQuantity(Math.max(1, orderQuantity - 1))}
                                  className="w-6 h-6 flex items-center justify-center text-[#374151] hover:bg-[#F1F3F5] transition text-xs font-bold cursor-pointer"
                                >
                                  −
                                </button>
                                <span className="px-2 text-xs font-bold text-[#111827] tabular-nums">
                                  {orderQuantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setOrderQuantity(orderQuantity + 1)}
                                  className="w-6 h-6 flex items-center justify-center text-[#374151] hover:bg-[#F1F3F5] transition text-xs font-bold cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Interactive Color / Variant Picker with Real Pictures */}
                        {orderProduct.variants && orderProduct.variants.length > 0 && (
                          <div className="mt-3 pt-2.5 border-t border-[#FDE6C4]">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[11px] font-semibold text-[#374151] flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[#ECA548]" />
                                <span>কালার / ভ্যারিয়েন্ট:</span>
                                {selectedVariant && (
                                  <span className="text-[#B8731E] font-bold">
                                    {selectedVariant.label || selectedVariant.name}
                                  </span>
                                )}
                              </span>
                              <span className="text-[11px] text-[#6B7280] tabular-nums">
                                {orderProduct.variants.length}টি কালার উপলব্ধ
                              </span>
                            </div>

                            {/* Variant cards grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[140px] overflow-y-auto pr-0.5">
                              {orderProduct.variants.map((v) => {
                                const isVarSelected = selectedVariant?.name === v.name || selectedVariant?.imageUrl === v.imageUrl;
                                return (
                                  <button
                                    key={v.name}
                                    type="button"
                                    onClick={() => setSelectedVariant(v)}
                                    className={`flex items-center gap-2 p-1.5 rounded-lg border text-left transition-all active:scale-95 cursor-pointer ${
                                      isVarSelected
                                        ? 'bg-white border-[#18181B] ring-1 ring-[#18181B]'
                                        : 'bg-white/90 hover:bg-white border-[#E5E7EB] text-[#374151]'
                                    }`}
                                  >
                                    {/* Variant Picture Thumbnail */}
                                    <div className="relative w-8 h-8 rounded-md overflow-hidden shrink-0 border border-[#E5E7EB] bg-[#F6F7F9]">
                                      <img
                                        src={v.imageUrl}
                                        alt={v.name}
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                          (e.currentTarget as HTMLImageElement).src = orderProduct.imageUrl || OFFICIAL_GIFTGHOR_LOGO;
                                        }}
                                      />
                                      {isVarSelected && (
                                        <div className="absolute inset-0 bg-[#18181B]/35 flex items-center justify-center">
                                          <Check className="w-3 h-3 text-white stroke-[3]" />
                                        </div>
                                      )}
                                    </div>

                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-1">
                                        {v.colorCode && (
                                          <span
                                            className="w-2 h-2 rounded-full shrink-0 border border-black/10"
                                            style={{ backgroundColor: v.colorCode }}
                                          />
                                        )}
                                        <span className={`text-[11px] truncate block leading-tight ${
                                          isVarSelected ? 'font-semibold text-[#111827]' : 'text-[#374151] font-medium'
                                        }`}>
                                          {v.label || v.name}
                                        </span>
                                      </div>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#374151] mb-1">
                          আপনার নাম (ঐচ্ছিক)
                        </label>
                        <input
                          type="text"
                          value={custName}
                          onChange={(e) => setCustName(e.target.value)}
                          placeholder="e.g. সাদিয়া ইসলাম"
                          className="w-full text-[16px] sm:text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#18181B] focus:bg-white transition"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#374151] mb-1">
                          সচল মোবাইল নম্বর <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="tel"
                          required
                          value={custPhone}
                          onChange={(e) => setCustPhone(e.target.value)}
                          placeholder="017XXXXXXXX"
                          className="w-full text-[16px] sm:text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#18181B] focus:bg-white transition font-mono tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#374151] mb-1">
                          সম্পূর্ণ ডেলিভারি ঠিকানা (জেলা ও থানা সহ) <span className="text-rose-500">*</span>
                        </label>
                        <textarea
                          required
                          rows={2}
                          value={custAddress}
                          onChange={(e) => handleAddressChange(e.target.value)}
                          placeholder="বাড়ি নং, রোড নং, এলাকা, থানা ও জেলা লিখুন..."
                          className="w-full text-[16px] sm:text-xs bg-[#F6F7F9] border border-[#E5E7EB] rounded-lg px-3 py-2 text-[#111827] focus:outline-none focus:border-[#18181B] focus:bg-white transition"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-medium text-[#374151]">
                            ডেলিভারি এলাকা
                          </label>
                          {autoDetectedReason ? (
                            <span className="text-[11px] font-medium text-[#B8731E] bg-[#FEF6EA] border border-[#FDE6C4] px-2 py-0.5 rounded-md flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-[#B8731E]" />
                              <span>{autoDetectedReason}</span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#9CA3AF]">
                              (ঠিকানা লিখলে অটো-ডিটেক্ট হবে)
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCustLocation('inside_dhaka');
                              setAutoDetectedReason('ম্যানুয়ালি নির্বাচিত: ঢাকার ভিতরে');
                            }}
                            className={`text-xs py-2 px-2.5 rounded-lg border font-medium text-center transition flex items-center justify-center gap-1.5 cursor-pointer tabular-nums ${
                              custLocation === 'inside_dhaka'
                                ? 'border-[#18181B] bg-[#18181B] text-white font-semibold'
                                : 'border-[#E5E7EB] bg-[#F6F7F9] text-[#374151] hover:bg-[#F1F3F5]'
                            }`}
                          >
                            <span>ঢাকার ভিতরে (৳৭০)</span>
                            {custLocation === 'inside_dhaka' && <Check className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCustLocation('outside_dhaka');
                              setAutoDetectedReason('ম্যানুয়ালি নির্বাচিত: ঢাকার বাইরে');
                            }}
                            className={`text-xs py-2 px-2.5 rounded-lg border font-medium text-center transition flex items-center justify-center gap-1.5 cursor-pointer tabular-nums ${
                              custLocation === 'outside_dhaka'
                                ? 'border-[#18181B] bg-[#18181B] text-white font-semibold'
                                : 'border-[#E5E7EB] bg-[#F6F7F9] text-[#374151] hover:bg-[#F1F3F5]'
                            }`}
                          >
                            <span>ঢাকার বাইরে (৳১৩০)</span>
                            {custLocation === 'outside_dhaka' && <Check className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>

                      {/* Bill Calculation Box */}
                      <div className="bg-[#F6F7F9] border border-[#E5E7EB] p-3 rounded-xl text-xs space-y-1 text-[#6B7280] tabular-nums">
                        <div className="flex justify-between">
                          <span>প্রোডাক্ট মূল্য ({orderQuantity}টি):</span>
                          <span>৳{orderProduct.price * orderQuantity}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>ডেলিভারি চার্জ:</span>
                          <span>৳{custLocation === 'inside_dhaka' ? 70 : 130}</span>
                        </div>
                        <div className="flex justify-between font-semibold text-[#111827] border-t border-[#E5E7EB] pt-1.5 text-sm">
                          <span>সর্বমোট ক্যাশ অন ডেলিভারি (COD):</span>
                          <span className="text-[#B8731E] font-bold">
                            ৳{(orderProduct.price * orderQuantity) + (custLocation === 'inside_dhaka' ? 70 : 130)} BDT
                          </span>
                        </div>
                      </div>

                      {quickOrderError && (
                        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                          {quickOrderError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isSubmittingOrder}
                        className="w-full py-2.5 rounded-xl text-xs font-semibold bg-[#18181B] hover:bg-[#27272A] text-white active:scale-[0.98] transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer tabular-nums"
                      >
                        {isSubmittingOrder ? (
                          <span>কনফার্ম হচ্ছে...</span>
                        ) : (
                          <span>অর্ডার কনফার্ম করুন - ৳{(orderProduct.price * orderQuantity) + (custLocation === 'inside_dhaka' ? 70 : 130)}</span>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}

            {/* Customer Care Gemini Live Voice Overlay */}
            <CustomerLiveOverlay
              isOpen={showLiveVoice}
              sessionId={sessionId}
              chatToken={chatToken}
              embedded={true}
              onClose={() => setShowLiveVoice(false)}
              onTurnsCompleted={refreshChatSession}
              onOrderConfirmed={(confirmedOrder) => {
                setShowLiveVoice(false);
                refreshChatSession();
                setInvoiceModalOrder(confirmedOrder);
                setShowInvoiceModal(true);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Branded Official Invoice & Cash Memo Modal */}
      {invoiceModalOrder && (
        <BrandedInvoiceModal
          order={invoiceModalOrder}
          isOpen={showInvoiceModal}
          onClose={() => {
            setShowInvoiceModal(false);
            setIsOpen(true);
          }}
          brandName={branding.storeName || 'Gift Ghor'}
          brandLogo={branding.logoUrl || OFFICIAL_GIFTGHOR_LOGO}
        />
      )}

      {/* Standalone AI Website: Company Information Modal */}
      {standalone && showCompanyInfoModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowCompanyInfoModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="company-info-title"
        >
          <div
            className="bg-white w-full max-w-lg rounded-2xl border border-[#E5E7EB] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3 bg-[#FAFAFA]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#FEF6EA] border border-[#FDE6C4] flex items-center justify-center overflow-hidden shrink-0">
                  <img
                    src={branding.logoUrl || OFFICIAL_GIFTGHOR_LOGO}
                    alt="GIFT GHOR Logo"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-1"
                  />
                </div>
                <div className="min-w-0">
                  <h2 id="company-info-title" className="text-[15px] font-bold text-[#111827] truncate">
                    Company Information
                  </h2>
                  <p className="text-xs text-[#6B7280] truncate">
                    Official Business Details &amp; AI Shopping Assistant
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCompanyInfoModal(false)}
                aria-label="Close Company Information"
                className="w-8 h-8 rounded-xl bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[#4B5563] hover:text-[#111827] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              <div className="space-y-2">
                <p className="text-[13.5px] leading-relaxed text-[#374151]">
                  Founded in May 2025, <strong className="text-[#111827]">GIFT GHOR™</strong> delivers thoughtfully curated ladies&apos; wallets, handbags, purses, and signature gift items across Bangladesh with transparent pricing and attentive care.
                </p>
                <p className="text-[13.5px] leading-relaxed text-[#374151]">
                  Alongside our main store, the <strong className="text-[#111827]">Gift Ghor AI Shopping Assistant</strong> provides 24/7 bilingual (Bangla &amp; English) chat and live voice support—helping you find matching products by text or photo, check live stock availability, confirm Cash on Delivery orders, and track courier updates seamlessly.
                </p>
              </div>

              <div className="border-t border-[#E5E7EB] pt-4 divide-y divide-[#F3F4F6] text-[13px]">
                <div className="py-2.5 flex items-start justify-between gap-4">
                  <span className="text-[#6B7280] flex items-center gap-2 shrink-0">
                    <Building2 className="w-4 h-4 text-[#9CA3AF]" />
                    <span>Company Name</span>
                  </span>
                  <span className="font-semibold text-[#111827] text-right">GIFT GHOR™</span>
                </div>

                <div className="py-2.5 flex items-start justify-between gap-4">
                  <span className="text-[#6B7280] flex items-center gap-2 shrink-0">
                    <FileText className="w-4 h-4 text-[#9CA3AF]" />
                    <span>Trade License No</span>
                  </span>
                  <span className="font-mono font-semibold text-[#111827] tabular-nums text-right">
                    26019878019000589
                  </span>
                </div>

                <div className="py-2.5 flex items-start justify-between gap-4">
                  <span className="text-[#6B7280] flex items-center gap-2 shrink-0">
                    <MapPin className="w-4 h-4 text-[#9CA3AF]" />
                    <span>Address</span>
                  </span>
                  <span className="font-medium text-[#111827] text-right">
                    Nangolkot, Cumilla, Bangladesh
                  </span>
                </div>

                <div className="py-2.5 flex items-start justify-between gap-4">
                  <span className="text-[#6B7280] flex items-center gap-2 shrink-0">
                    <Mail className="w-4 h-4 text-[#9CA3AF]" />
                    <span>Email Address</span>
                  </span>
                  <a
                    href="mailto:support@giftghorbd.com"
                    className="font-medium text-[#111827] hover:underline text-right break-all"
                  >
                    support@giftghorbd.com
                  </a>
                </div>

                <div className="py-2.5 flex items-start justify-between gap-4">
                  <span className="text-[#6B7280] flex items-center gap-2 shrink-0">
                    <Phone className="w-4 h-4 text-[#9CA3AF]" />
                    <span>Hotline / WhatsApp</span>
                  </span>
                  <a
                    href="tel:+8801522126525"
                    className="font-mono font-medium text-[#111827] hover:underline tabular-nums text-right"
                  >
                    +880 1522-126525
                  </a>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#E5E7EB] bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 text-xs font-medium text-[#4B5563]">
                <a
                  href="https://giftghorbd.com/about-us"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#111827] hover:underline whitespace-nowrap"
                >
                  About Us
                </a>
                <span aria-hidden="true" className="text-[#D1D5DB]">·</span>
                <a
                  href="https://giftghorbd.com/privacy-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#111827] hover:underline whitespace-nowrap"
                >
                  Privacy Policy
                </a>
              </div>
              <button
                type="button"
                onClick={() => setShowCompanyInfoModal(false)}
                className="px-4 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
