/**
 * Gift Ghor AI Customer Support Widget Loader
 * Embed script for Google Tag Manager (GTM) or direct <body> injection.
 * Strict isolation: Does not expose admin credentials or private endpoints.
 */
(function(window, document) {
  'use strict';

  if (window.GiftGhorAIWidgetLoaded) return;
  window.GiftGhorAIWidgetLoaded = true;

  var SCRIPT_SRC = '';
  if (document.currentScript && document.currentScript.src) {
    SCRIPT_SRC = document.currentScript.src;
  } else {
    var allScripts = document.getElementsByTagName('script');
    for (var s = 0; s < allScripts.length; s++) {
      if (allScripts[s].src && allScripts[s].src.indexOf('widget.js') !== -1) {
        SCRIPT_SRC = allScripts[s].src;
        break;
      }
    }
  }

  var BASE_URL = 'https://ai.giftghorbd.com';
  if (SCRIPT_SRC && SCRIPT_SRC.indexOf('http') === 0) {
    BASE_URL = SCRIPT_SRC.substring(0, SCRIPT_SRC.lastIndexOf('/'));
  }

  function inspectLiveDOM() {
    var details = {
      url: window.location.href,
      pathname: window.location.pathname,
      title: document.title,
      pageType: 'HOME',
      heading: '',
      formInputs: [],
      productNames: [],
      prices: [],
      selectedDelivery: '',
      buttonsVisible: [],
      cartData: '',
      content: ''
    };

    try {
      var pathname = window.location.pathname.toLowerCase();
      if (pathname.includes('/checkout')) {
        details.pageType = 'CHECKOUT';
      } else if (pathname.includes('/cart')) {
        details.pageType = 'CART';
      } else if (pathname.includes('/product') || pathname.includes('/item')) {
        details.pageType = 'PRODUCT_DETAILS';
      } else if (pathname === '/' || pathname === '' || pathname.includes('/home')) {
        details.pageType = 'HOME';
      } else {
        details.pageType = 'SHOP_OR_COLLECTION';
      }

      // Clone body and remove chatbot widget container to get clean parent page text
      var cloneBody = document.body.cloneNode(true);
      var widgetEl = cloneBody.querySelector('#giftghor-ai-widget-container');
      if (widgetEl) widgetEl.remove();
      
      var pageText = cloneBody.innerText ? cloneBody.innerText.replace(/\s+/g, ' ').trim() : '';
      details.content = pageText.substring(0, 3500);

      // 1. Heading
      var h1 = document.querySelector('h1, h2, h3, .page-title, .checkout-title, .product_title, .order-summary, .entry-title');
      if (h1) details.heading = h1.innerText.replace(/\s+/g, ' ').trim();

      // 2. Buttons visible on page
      var btns = document.querySelectorAll('button, a.button, input[type="submit"], .wc-block-components-checkout-place-order-button, .checkout-button');
      btns.forEach(function(b) {
        var txt = (b.innerText || b.value || '').replace(/\s+/g, ' ').trim();
        if (txt && txt.length > 2 && txt.length < 60 && !/chat|support|close|open/i.test(txt)) {
          if (details.buttonsVisible.length < 8) details.buttonsVisible.push(txt);
        }
      });

      // 3. Form Inputs Inspection (Extract filled vs empty fields)
      var inputs = document.querySelectorAll('input, select, textarea');
      inputs.forEach(function(inp) {
        if (inp.type === 'hidden' || inp.type === 'password' || inp.type === 'submit' || inp.type === 'button') return;
        var label = '';
        if (inp.id) {
          var lblEl = document.querySelector('label[for="' + inp.id + '"]');
          if (lblEl) label = lblEl.innerText.replace(/\s+/g, ' ').trim();
        }
        if (!label && inp.placeholder) label = inp.placeholder;
        if (!label && (inp.name || inp.id)) label = inp.name || inp.id;

        var val = (inp.value || '').trim();
        if (inp.type === 'checkbox' || inp.type === 'radio') {
          if (inp.checked) {
            val = 'SELECTED / CHECKED (' + (val || 'Yes') + ')';
            if (/dhaka|delivery|shipping|khal|courier|inside|outside/i.test((inp.name || '') + ' ' + (inp.id || '') + ' ' + label)) {
              details.selectedDelivery = label + ': ' + val;
            }
          } else {
            return;
          }
        } else {
          if (!val) {
            val = '[EMPTY / UNFILLED]';
          }
        }

        if (label) {
          label = label.replace(/\*|\:/g, '').trim();
          details.formInputs.push(label + ': "' + val + '"');
        }
      });

      // 4. Extract ONLY actual Order Summary or Single Product title!
      if (details.pageType === 'PRODUCT_DETAILS') {
        var prodTitleEl = document.querySelector('h1, .product_title, .product-title, [class*="product-name"]');
        if (prodTitleEl) details.productNames.push(prodTitleEl.innerText.trim());
      } else if (details.pageType === 'CHECKOUT' || details.pageType === 'CART') {
        var orderSummaryItems = document.querySelectorAll('.order-summary li, .cart-item, [class*="order-summary"] li, table.cart-table tr');
        orderSummaryItems.forEach(function(item) {
          var t = item.innerText ? item.innerText.replace(/\s+/g, ' ').trim() : '';
          if (t && t.length > 3 && t.length < 150) details.productNames.push(t);
        });
      }

      // 5. Prices in order summary / totals
      var priceEls = document.querySelectorAll('.order-summary .total, .order-total, .cart-subtotal, .price, [class*="subtotal"], [class*="total"]');
      priceEls.forEach(function(pel) {
        var pt = pel.innerText ? pel.innerText.replace(/\s+/g, ' ').trim() : '';
        if (pt && /bdt|\৳|tk|taka/i.test(pt) && pt.length < 80) {
          if (details.prices.length < 5) details.prices.push(pt);
        }
      });

      // 6. Local Storage Cart
      try {
        details.cartData = localStorage.getItem('giftghor_cart') || localStorage.getItem('cart') || localStorage.getItem('shopping_cart') || '';
      } catch (e) {}

    } catch (err) {
      console.warn('[GiftGhorAI] DOM inspection warning:', err);
    }

    return details;
  }

  function injectWidget(config) {
    config = config || {};
    var existing = document.getElementById('giftghor-ai-widget-container');
    if (existing) {
      try { existing.remove(); } catch (e) {}
    }

    var container = document.createElement('div');
    container.id = 'giftghor-ai-widget-container';
    container.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:9999999;width:100px;height:100px;transition:all 0.3s cubic-bezier(0.16, 1, 0.3, 1);display:block !important;visibility:visible !important;opacity:1 !important;pointer-events:auto;';

    var parentUrl = window.location.href;
    var parentTitle = document.title;

    var iframe = document.createElement('iframe');
    iframe.src = (config.endpoint || BASE_URL) + '/?mode=widget&parentUrl=' + encodeURIComponent(parentUrl) + '&parentTitle=' + encodeURIComponent(parentTitle);
    iframe.style.cssText = 'width:100%;height:100%;border:none;background:transparent;pointer-events:auto;display:block;';
    iframe.allow = 'microphone';
    iframe.title = 'Gift Ghor Customer Support';

    container.appendChild(iframe);
    document.body.appendChild(container);

    function sendParentContext() {
      if (!iframe || !iframe.contentWindow) return;
      var liveDetails = inspectLiveDOM();
      var msg = {
        type: 'giftghor-parent-context',
        url: liveDetails.url,
        pathname: liveDetails.pathname,
        pageType: liveDetails.pageType,
        title: liveDetails.title,
        heading: liveDetails.heading,
        formInputs: liveDetails.formInputs,
        buttonsVisible: liveDetails.buttonsVisible,
        productNames: liveDetails.productNames,
        prices: liveDetails.prices,
        selectedDelivery: liveDetails.selectedDelivery,
        cartData: liveDetails.cartData,
        content: liveDetails.content
      };
      iframe.contentWindow.postMessage(msg, '*');
    }

    // Listen for resize and context request messages from the widget iframe
    window.addEventListener('message', function(e) {
      if (!e || !e.data) return;
      var isMobile = (window.innerWidth || document.documentElement.clientWidth || 600) <= 640;

      if (e.data === 'giftghor-open') {
        if (isMobile) {
          container.style.width = '100vw';
          container.style.height = '100vh';
          container.style.bottom = '0px';
          container.style.right = '0px';
          container.style.maxWidth = '100vw';
          container.style.maxHeight = '100vh';
        } else {
          container.style.width = '420px';
          container.style.height = '680px';
          container.style.bottom = '15px';
          container.style.right = '15px';
          container.style.maxWidth = 'calc(100vw - 15px)';
          container.style.maxHeight = 'calc(100vh - 15px)';
        }
        sendParentContext();
      } else if (e.data === 'giftghor-invoice-open') {
        container.style.width = '100vw';
        container.style.height = '100vh';
        container.style.bottom = '0px';
        container.style.right = '0px';
        container.style.maxWidth = '100vw';
        container.style.maxHeight = '100vh';
      } else if (e.data === 'giftghor-close') {
        container.style.width = '100px';
        container.style.height = '100px';
        container.style.bottom = '12px';
        container.style.right = '12px';
      } else if (e.data === 'giftghor-teaser-show') {
        container.style.width = '320px';
        container.style.height = '140px';
        container.style.bottom = '12px';
        container.style.right = '12px';
      } else if (e.data === 'giftghor-teaser-hide') {
        container.style.width = '100px';
        container.style.height = '100px';
        container.style.bottom = '12px';
        container.style.right = '12px';
      } else if (e.data === 'giftghor-request-context') {
        sendParentContext();
      }
    });

    // Send context after iframe loads
    iframe.onload = function() {
      sendParentContext();
    };

    // Auto update context when user types in inputs or clicks on parent page
    document.addEventListener('input', function() {
      sendParentContext();
    }, { passive: true });
    document.addEventListener('change', function() {
      sendParentContext();
    }, { passive: true });
    document.addEventListener('click', function() {
      setTimeout(sendParentContext, 300);
    }, { passive: true });
  }

  window.GiftGhorAI = {
    init: injectWidget
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    injectWidget();
  } else {
    document.addEventListener('DOMContentLoaded', function() {
      injectWidget();
    });
  }
})(window, document);
