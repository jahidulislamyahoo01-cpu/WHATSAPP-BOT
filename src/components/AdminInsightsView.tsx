import React, { useState, useEffect } from 'react';
import { BarChart2, Search, Facebook, RefreshCw, AlertCircle, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { SupportRequestTrendsChart } from './SupportRequestTrendsChart';
import { ChatSession } from '../types';

const safeMarkdownUrlTransform = (value: string): string => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('/')) return raw;
  try {
    const parsed = new URL(raw, 'https://giftghorbd.com');
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === 'http:' || protocol === 'https:' || protocol === 'mailto:' || protocol === 'tel:') {
      return raw;
    }
  } catch {
    return '';
  }
  return '';
};

export function AdminInsightsView({ authToken, sessions }: { authToken: string; sessions?: Record<string, ChatSession> }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  const fetchInsights = async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const url = forceRefresh ? '/api/admin/insights-dashboard?refresh=1' : '/api/admin/insights-dashboard';
      const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (!res.ok) throw new Error('Failed to fetch insights');
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInsights(false);
  }, []);

  const insightCards = data
    ? [
        {
          id: 'analytics',
          title: 'Website Analytics',
          subtitle: 'GA4',
          icon: BarChart2,
          content: data.analytics || 'No analytics data available yet.',
        },
        {
          id: 'searchConsole',
          title: 'Search Console',
          subtitle: 'Organic Search',
          icon: Search,
          content: data.searchConsole || 'No search console data available yet.',
        },
        {
          id: 'facebook',
          title: 'Facebook Insights',
          subtitle: 'Page Reach',
          icon: Facebook,
          content: data.facebook || 'No Facebook page data available yet.',
        },
      ]
    : [];

  return (
    <div className="space-y-6 max-w-6xl">
      <SupportRequestTrendsChart authToken={authToken} sessions={sessions} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#0F0F10]">
          Business Insights
        </h2>
        <button
          onClick={() => fetchInsights(true)}
          disabled={loading}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#E5E7EB] rounded-lg text-xs font-medium text-[#111827] hover:bg-[#F9FAFB] transition-colors disabled:opacity-50 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#6B7280] ${loading ? 'animate-spin text-[#0F0F10]' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
          <p className="text-xs text-[#DC2626]">{error}</p>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 bg-[#F9FAFB] rounded-xl border border-[#E5E7EB] flex items-center justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-[#6B7280]" />
            </div>
          ))}
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {insightCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                className="bg-white rounded-xl border border-[#E5E7EB] flex flex-col overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between bg-[#F9FAFB]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-[#0F0F10] shrink-0" />
                    <h3 className="font-semibold text-[13.5px] text-[#0F0F10] truncate">{card.title}</h3>
                  </div>
                  <span className="text-[11px] font-mono text-[#6B7280] shrink-0">{card.subtitle}</span>
                </div>
                <div className="p-4 overflow-y-auto max-h-[520px] flex-1 bg-white">
                  <div className="prose prose-sm max-w-none prose-headings:text-[13px] prose-headings:font-semibold prose-headings:text-[#0F0F10] prose-headings:mt-3 prose-headings:mb-1.5 prose-p:text-xs prose-p:text-[#111827] prose-p:leading-relaxed prose-li:text-xs prose-li:text-[#111827] prose-strong:text-[#0F0F10] tabular-nums">
                    <ReactMarkdown urlTransform={safeMarkdownUrlTransform}>{String(card.content)}</ReactMarkdown>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
