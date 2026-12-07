import React, { useState, useEffect } from 'react';
import { StorefrontPreview } from './components/StorefrontPreview';
import { AdminDashboard } from './components/AdminDashboard';
import { GiftGhorChatWidget } from './components/GiftGhorChatWidget';

const ENV_PORTAL_SLUG = String((import.meta as any).env?.VITE_ADMIN_PORTAL_SLUG || '').trim().toLowerCase();
const DEFAULT_PORTAL_SLUG_HASH = '83ade6e560e24386';

function computePortalSlugHash(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

function isMatchingAdminSlug(candidate: string): boolean {
  const clean = candidate.trim().toLowerCase();
  if (!clean) return false;
  if (ENV_PORTAL_SLUG) return clean === ENV_PORTAL_SLUG;
  return computePortalSlugHash(clean) === DEFAULT_PORTAL_SLUG_HASH;
}

export default function App() {
  const [currentView, setCurrentView] = useState<'storefront' | 'admin' | 'widget_only'>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'widget') {
      return 'widget_only';
    }

    const currentPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    const secretParam = (params.get('secret') || params.get('view') || '').toLowerCase();

    if (isMatchingAdminSlug(currentPath) || isMatchingAdminSlug(secretParam)) {
      return 'admin';
    }

    return 'storefront';
  });

  useEffect(() => {
    const setMetaTag = (name: string, content: string) => {
      let el = document.querySelector(`meta[name="${name}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute('name', name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    if (currentView === 'admin') {
      setMetaTag('robots', 'noindex, nofollow, noarchive, nosnippet');
      setMetaTag('googlebot', 'noindex, nofollow, noarchive, nosnippet');
      document.title = 'Gift Ghor Console';
    } else if (currentView === 'storefront') {
      setMetaTag('robots', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
      setMetaTag('googlebot', 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');
      document.title = 'Gift Ghor - এআই চ্যাট অ্যাসিস্ট্যান্ট & অনলাইন লেডিস ওয়ালেট ও ব্যাগ শপ';
    }
  }, [currentView]);

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const currentPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
      const secretParam = (params.get('secret') || params.get('view') || '').toLowerCase();

      if (params.get('mode') === 'widget') {
        setCurrentView('widget_only');
      } else if (isMatchingAdminSlug(currentPath) || isMatchingAdminSlug(secretParam)) {
        setCurrentView('admin');
      } else {
        setCurrentView('storefront');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (view: 'storefront' | 'admin') => {
    setCurrentView(view);
    const url = new URL(window.location.href);
    if (view === 'admin') {
      if (ENV_PORTAL_SLUG) {
        url.searchParams.set('secret', ENV_PORTAL_SLUG);
      }
      url.searchParams.delete('mode');
      url.searchParams.delete('view');
    } else {
      url.pathname = '/';
      url.searchParams.delete('secret');
      url.searchParams.delete('view');
      url.searchParams.delete('mode');
    }
    window.history.pushState({}, '', url.toString());
  };

  if (currentView === 'widget_only') {
    document.documentElement.classList.add('widget-mode');
    document.body.classList.add('widget-mode');
    const rootEl = document.getElementById('root');
    if (rootEl) rootEl.classList.add('widget-mode');

    return (
      <div className="w-full h-full bg-transparent flex items-end justify-end overflow-hidden p-0 m-0">
        <GiftGhorChatWidget isIframeEmbed={true} />
      </div>
    );
  } else {
    document.documentElement.classList.remove('widget-mode');
    document.body.classList.remove('widget-mode');
  }

  if (currentView === 'admin') {
    return <AdminDashboard onGoToStorefront={() => navigateTo('storefront')} />;
  }

  return (
    <div className="fixed inset-0 w-full h-[100dvh] bg-[#F6F7F9] flex flex-col font-sans overflow-hidden">
      <div className="w-full h-full flex flex-col bg-white overflow-hidden min-h-0">
        <GiftGhorChatWidget standalone={true} />
      </div>
    </div>
  );
}
