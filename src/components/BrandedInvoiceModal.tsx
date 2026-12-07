import React, { useRef, useState } from 'react';
import {
  Printer,
  X,
  Copy,
  Check,
  Download,
  ExternalLink,
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export interface InvoiceOrderData {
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
  receiptSig?: string;
}

interface BrandedInvoiceModalProps {
  order: InvoiceOrderData;
  isOpen: boolean;
  onClose: () => void;
  brandLogo?: string;
  brandName?: string;
}

export function splitReceiptTitleAndVariant(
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
  return { title: cleanTitle, variant: variant || undefined };
}

function buildDeterministicQrDataRects(seedInput: string): { x: number; y: number }[] {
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
  const inFinderZone = (r: number, c: number) =>
    (r <= 7 && c <= 7) || (r <= 7 && c >= 13) || (r >= 13 && c <= 7);

  const rects: { x: number; y: number }[] = [];
  for (let i = 8; i <= 12; i++) {
    if (i % 2 === 0) {
      rects.push({ x: i, y: 6 });
      rects.push({ x: 6, y: i });
    }
  }
  for (let r = 0; r < 21; r++) {
    for (let c = 0; c < 21; c++) {
      if (inFinderZone(r, c) || r === 6 || c === 6) continue;
      if (nextBit()) rects.push({ x: c, y: r });
    }
  }
  return rects;
}

// Clean Vector QR Code Component matching exact style
export const ReceiptQRCode: React.FC<{ value: string; trackingNum?: string; size?: number }> = ({
  value,
  trackingNum,
  size = 72,
}) => {
  const displayTracking = trackingNum || '303584913';
  const dataRects = React.useMemo(
    () => buildDeterministicQrDataRects(`${value}-${displayTracking}`),
    [value, displayTracking]
  );

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="border border-black p-1 bg-white inline-block">
        <svg
          width={size}
          height={size}
          viewBox="0 0 21 21"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width="21" height="21" fill="white" />
          {/* Top-Left Finder */}
          <rect x="0" y="0" width="7" height="7" fill="black" />
          <rect x="1" y="1" width="5" height="5" fill="white" />
          <rect x="2" y="2" width="3" height="3" fill="black" />

          {/* Top-Right Finder */}
          <rect x="14" y="0" width="7" height="7" fill="black" />
          <rect x="15" y="1" width="5" height="5" fill="white" />
          <rect x="16" y="2" width="3" height="3" fill="black" />

          {/* Bottom-Left Finder */}
          <rect x="0" y="14" width="7" height="7" fill="black" />
          <rect x="1" y="15" width="5" height="5" fill="white" />
          <rect x="2" y="16" width="3" height="3" fill="black" />

          {/* Data Modules */}
          {dataRects.map((pt, idx) => (
            <rect key={idx} x={pt.x} y={pt.y} width="1" height="1" fill="black" />
          ))}
        </svg>
      </div>
      <span className="text-[11px] font-sans tracking-tight text-black mt-1 font-medium">
        {displayTracking}
      </span>
    </div>
  );
};

export const BrandedInvoiceModal: React.FC<BrandedInvoiceModalProps> = ({
  order,
  isOpen,
  onClose,
  brandLogo = 'https://assets.zatiqeasy.com/easy/uploads/166014/shops/17/1d/image-picker-ed22f09b-1f63-434f-a7be-20b2a18f6ae5-2923-0000007d81815f81-6520398227541206/original.png',
}) => {
  const [copied, setCopied] = React.useState(false);
  const [downloading, setDownloading] = useState(false);
  const invoiceRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  // Format date DD-MM-YYYY
  const orderDate = order.createdAt ? new Date(order.createdAt) : new Date();
  const day = String(orderDate.getDate()).padStart(2, '0');
  const month = String(orderDate.getMonth() + 1).padStart(2, '0');
  const year = orderDate.getFullYear();
  const formattedDate = `${day}-${month}-${year}`;

  // Numbers
  const unitPrice = Number(order.productPrice || 0);
  const qty = Number(order.quantity || 1);
  const subtotal = unitPrice * qty;
  const isInside = order.deliveryLocation === 'inside_dhaka';
  const deliveryCharge = order.deliveryCharge !== undefined ? Number(order.deliveryCharge) : (isInside ? 70 : 130);
  const grandTotal = order.totalAmount || (subtotal + deliveryCharge);
  const advancedPay = Number(order.advancedPay || 0);
  const duePay = Math.max(0, grandTotal - advancedPay);

  // Extract clean numerical invoice number
  const numericInvoice = order.orderNumber
    ? order.orderNumber.replace(/\D/g, '') || '3178967'
    : '3178967';

  const trackingNumber = '30' + (numericInvoice.padStart(7, '0'));
  const { title: displayProductTitle, variant: displayVariant } = splitReceiptTitleAndVariant(
    order.productName,
    order.variant
  );

  const handleDownloadPDF = async () => {
    const invoiceElement = document.getElementById('printable-invoice');
    if (!invoiceElement) return;

    setDownloading(true);
    try {
      const canvas = await html2canvas(invoiceElement, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, Math.min(pdfHeight, 295));
      pdf.save(`GIFT_GHOR_Invoice_${numericInvoice}.pdf`);
    } catch (err) {
      console.error('PDF Generation failed, fallback to print:', err);
      handlePrint();
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenStandalonePage = () => {
    const sigParam = order.receiptSig ? `?sig=${encodeURIComponent(order.receiptSig)}` : '';
    const link = document.createElement('a');
    link.href = `/api/invoice/view/${encodeURIComponent(numericInvoice)}${sigParam}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    const invoiceElement = document.getElementById('printable-invoice');
    if (!invoiceElement) {
      window.print();
      return;
    }

    // Create a temporary isolated hidden iframe to isolate the invoice from host website background
    const printIframe = document.createElement('iframe');
    printIframe.style.position = 'fixed';
    printIframe.style.right = '0';
    printIframe.style.bottom = '0';
    printIframe.style.width = '0';
    printIframe.style.height = '0';
    printIframe.style.border = '0';
    document.body.appendChild(printIframe);

    const pri = printIframe.contentWindow || printIframe.contentDocument;
    const doc = printIframe.contentDocument || printIframe.contentWindow?.document;

    if (doc && pri) {
      const escapeHtmlTitle = (s: string) =>
        String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));

      const clonedInvoice = invoiceElement.cloneNode(true) as HTMLElement;
      clonedInvoice.querySelectorAll('script, iframe, object, embed, link[rel="import"], base, meta').forEach((el) => el.remove());
      clonedInvoice.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          const attrName = attr.name.toLowerCase();
          const attrVal = String(attr.value || '').trim().toLowerCase();
          if (attrName.startsWith('on')) {
            el.removeAttribute(attr.name);
          } else if ((attrName === 'href' || attrName === 'src' || attrName === 'xlink:href' || attrName === 'action') &&
            (attrVal.startsWith('javascript:') || attrVal.startsWith('vbscript:') || attrVal.startsWith('data:text/html'))) {
            el.removeAttribute(attr.name);
          }
        }
      });

      doc.open();
      doc.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Invoice #${escapeHtmlTitle(numericInvoice)} - GIFT GHOR</title>
            <meta charset="utf-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <meta http-equiv="Content-Security-Policy" content="default-src 'self' https: data:; script-src 'none'; object-src 'none'; style-src 'unsafe-inline' https://cdn.jsdelivr.net;" />
            <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css">
            <style>
              @page {
                size: A4 portrait;
                margin: 6mm;
              }
              html, body {
                background: white !important;
                color: black !important;
                margin: 0 !important;
                padding: 0 !important;
                font-family: Arial, sans-serif !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .no-print { display: none !important; }
              #invoice-box {
                max-width: 680px;
                margin: 0 auto;
                padding: 12px;
                background: white;
              }
            </style>
          </head>
          <body>
            <div id="invoice-box">
              ${clonedInvoice.innerHTML}
            </div>
          </body>
        </html>
      `);
      doc.close();

      setTimeout(() => {
        try {
          (pri as Window).focus();
          (pri as Window).print();
        } catch (e) {
          window.print();
        } finally {
          setTimeout(() => {
            if (document.body.contains(printIframe)) {
              document.body.removeChild(printIframe);
            }
          }, 1500);
        }
      }, 400);
    } else {
      window.print();
    }
  };

  const handleCopySummary = () => {
    const text = `🧾 GIFT GHOR Official Invoice (${formattedDate})\n` +
      `Invoice Number: ${numericInvoice}\n` +
      `-----------------------------\n` +
      `Customer: ${order.customerName || 'Customer'}\n` +
      `Phone: ${order.customerPhone}\n` +
      `Address: ${order.customerAddress}\n` +
      `Product: ${displayProductTitle}${displayVariant ? ` (Colour: ${displayVariant})` : ''} x ${qty}\n` +
      `Grand Total: BDT ${grandTotal.toFixed(2)}\n` +
      `Due Pay: BDT ${duePay.toFixed(2)}\n` +
      `Contact: +8801522126525 | support@giftghorbd.com`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-fadeIn">
      {/* CSS Styles for Clean Native Printing */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 6mm;
          }
          html, body {
            background: white !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            overflow: visible !important;
          }
          #printable-invoice {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 12px !important;
            box-shadow: none !important;
            border: none !important;
            background: white !important;
            z-index: 999999 !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden border border-gray-200 flex flex-col my-auto max-h-[96vh]">
        {/* Top Control Bar (Non-Printable) */}
        <div className="no-print bg-gray-100 px-5 py-3 border-b border-gray-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-gray-800">GIFT GHOR Official Invoice</span>
            <span className="text-xs text-gray-500 font-mono">#{numericInvoice}</span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={downloading}
              className="px-3 py-1.5 rounded-lg bg-[#ECA548] hover:bg-[#d89236] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'ডাউনলোড হচ্ছে...' : 'ডাউনলোড PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenStandalonePage}
              title="নতুন ট্যাবে ফুল পেজ ওপেন করুন"
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>ওপেন পেজ</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-black text-white text-xs font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>প্রিন্ট</span>
            </button>

            <button
              type="button"
              onClick={handleCopySummary}
              className="p-1.5 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-semibold transition cursor-pointer"
              title="সংক্ষিপ্ত তথ্য কপি করুন"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-gray-200 hover:bg-gray-300 text-gray-600 flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Official Clean Invoice Matching Image Design 1:1 */}
        <div
          id="printable-invoice"
          ref={invoiceRef}
          className="p-6 sm:p-8 overflow-y-auto bg-white text-black text-xs font-sans space-y-4"
          style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
        >
          {/* Top Header Section */}
          <div className="flex items-start justify-between">
            {/* Left: Logo & Date */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <img
                  src={brandLogo}
                  alt="Gift Ghor"
                  className="w-10 h-10 object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = 'https://assets.zatiqeasy.com/easy/uploads/166014/shops/17/1d/image-picker-ed22f09b-1f63-434f-a7be-20b2a18f6ae5-2923-0000007d81815f81-6520398227541206/original.png';
                  }}
                />
              </div>
              <p className="text-xs text-gray-800 font-medium">
                Date: {formattedDate}
              </p>
            </div>

            {/* Center: Invoice Number */}
            <div className="text-center pt-1">
              <span className="text-xs text-gray-800 block font-normal">Invoice Number:</span>
              <span className="text-xl font-bold text-black font-sans tracking-wide block mt-1">
                {numericInvoice}
              </span>
            </div>

            {/* Right: QR Code & Tracking Code */}
            <div>
              <ReceiptQRCode value={numericInvoice} trackingNum={trackingNumber} size={68} />
            </div>
          </div>

          {/* Top Separator Line */}
          <hr className="border-t border-gray-300 my-3" />

          {/* From & Bill To Boxes */}
          <div className="grid grid-cols-2 gap-4">
            {/* From Box */}
            <div className="border border-gray-700 bg-white">
              <div className="border-b border-gray-700 px-3 py-1.5 font-bold text-xs text-black">
                From
              </div>
              <div className="p-3 space-y-0.5 text-[11px] text-gray-900 leading-normal">
                <p className="font-semibold uppercase tracking-tight">GIFT GHOR</p>
                <p>MogBazar,Dhaka</p>
                <p>+8801522126525</p>
              </div>
            </div>

            {/* Bill To Box */}
            <div className="border border-gray-700 bg-white">
              <div className="border-b border-gray-700 px-3 py-1.5 font-bold text-xs text-black">
                Bill To
              </div>
              <div className="p-3 space-y-0.5 text-[11px] text-gray-900 leading-tight">
                <p className="font-medium text-black">{order.customerName || 'Customer'}</p>
                <p className="text-gray-900">{order.customerPhone || 'N/A'}</p>
                <p className="text-gray-900 break-words leading-snug">{order.customerAddress || 'Dhaka'}</p>
              </div>
            </div>
          </div>

          {/* Product Description Table */}
          <div className="pt-2">
            <table className="w-full border border-gray-800 border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-800 text-black bg-white">
                  <th className="border-r border-gray-800 px-2 py-2 text-center font-bold w-10">
                    No.
                  </th>
                  <th className="border-r border-gray-800 px-3 py-2 text-center font-bold">
                    Product Description
                  </th>
                  <th className="border-r border-gray-800 px-2 py-2 text-center font-bold w-14">
                    QTY
                  </th>
                  <th className="border-r border-gray-800 px-3 py-2 text-center font-bold w-32">
                    Unit Price
                  </th>
                  <th className="px-3 py-2 text-center font-bold w-32">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="text-black align-top">
                  <td className="border-r border-gray-800 px-2 py-2.5 text-center font-normal">
                    1
                  </td>
                  <td className="border-r border-gray-800 px-3 py-2.5 space-y-0.5">
                    <p className="font-normal text-black">{displayProductTitle}</p>
                    {displayVariant && (
                      <p className="text-[10.5px] text-gray-700 font-normal">
                        Colour: {displayVariant}
                      </p>
                    )}
                  </td>
                  <td className="border-r border-gray-800 px-2 py-2.5 text-center font-normal">
                    {qty}
                  </td>
                  <td className="border-r border-gray-800 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-1">
                      <span>BDT</span>
                      <span>{unitPrice.toFixed(2)}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center justify-between gap-1">
                      <span>BDT</span>
                      <span>{subtotal.toFixed(2)}</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Totals Breakdown Section */}
          <div className="flex justify-end pt-1">
            <div className="w-64 space-y-1.5 text-xs">
              <div className="flex justify-between items-center text-gray-900">
                <span>Sub Total</span>
                <span>
                  BDT {subtotal.toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between items-center text-gray-900">
                <span>Delivery Charge</span>
                <span>
                  BDT {deliveryCharge.toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between items-center text-black pt-0.5">
                <span>Grand Total</span>
                <span>
                  BDT {grandTotal.toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between items-center text-gray-900">
                <span>Advanced Pay</span>
                <span>
                  BDT {advancedPay.toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between items-center text-black font-semibold pt-0.5">
                <span>Due Pay</span>
                <span>
                  BDT {duePay.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Separator & Footer */}
          <hr className="border-t border-gray-300 my-4" />

          <div className="text-center text-xs text-gray-900 space-y-1">
            <p className="font-normal">Thank you!</p>
            <p className="text-[11px] text-gray-900">
              +8801522126525 | support@giftghorbd.com
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
