import React, { useState, useEffect } from 'react';
import {
  Activity,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Cpu,
  Clock,
  Layers,
  Zap,
  ChevronDown,
  ChevronUp,
  Loader2,
} from 'lucide-react';

interface ModelCheckItem {
  model: string;
  role: string;
  ok: boolean;
  status: 'healthy' | 'quota_limited' | 'not_found' | 'error';
  latencyMs: number;
  error?: string;
}

interface KeyModelQuotaRow {
  model: string;
  poolId: string;
  role: string;
  rpmUsed: number;
  rpmLimit: number;
  rpmRemaining: number;
  tpmUsed: number;
  tpmLimit: number;
  tpmRemaining: number;
  rpdUsed: number;
  rpdLimit: number;
  rpdRemaining: number;
  dailyTokensUsed: number;
  errors429Today: number;
  utilizationPct: number;
  ewmaLatencyMs: number;
  cooldownRemainingSec: number;
  status: 'ready' | 'near_limit' | 'cooling' | 'rpd_full' | 'unavailable';
}

interface KeyHealthEntry {
  keyIndex: number;
  keyLabel: string;
  source: string;
  maskedKey: string;
  keyStatus: 'healthy' | 'degraded' | 'quota_limited' | 'invalid';
  listedModelCount: number;
  listedModels: string[];
  listError?: string | null;
  workingAppModelsCount: number;
  totalAppModelsTested: number;
  modelChecks: ModelCheckItem[];
  modelQuotas?: KeyModelQuotaRow[];
  usage: {
    requests: number;
    success: number;
    failed: number;
    rateLimits: number;
    tokens: number;
    avgLatencyMs: number;
    lastUsedAt: string | null;
    lastStatus: string | null;
    lastError: string | null;
  };
}

interface ModelUsageEntry {
  model: string;
  requests: number;
  success: number;
  failed: number;
  rateLimits: number;
  tokens: number;
  avgLatencyMs: number;
  lastUsedAt: string | null;
  lastStatus: string | null;
}

interface RecentGeminiEvent {
  timestamp: string;
  task: string;
  keyLabel: string;
  maskedKey: string;
  model: string;
  ok: boolean;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  error?: string;
}

interface GeminiHealthResponse {
  success: boolean;
  totalKeys: number;
  workingKeysCount: number;
  configuredModels: Array<{ model: string; role: string }>;
  quotaSummary?: {
    quotaDatePT: string;
    totalRpdUsed: number;
    totalRpdCapacity: number;
    totalRpdRemaining: number;
    totalRpmCapacity: number;
    activeRpmNow: number;
    activeTpmNow: number;
    nearLimitCount: number;
    coolingCount: number;
    exhaustedCount: number;
  };
  usageStats: {
    startedAt: string;
    todayDate: string;
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    rateLimitErrors: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalTokens: number;
    avgLatencyMs: number;
    successRate: number;
    todayRequests: number;
    todaySuccess: number;
    todayFailed: number;
    todayTokens: number;
  };
  keys: KeyHealthEntry[];
  modelUsage: ModelUsageEntry[];
  recentEvents: RecentGeminiEvent[];
  probedAt: string | null;
  probing?: boolean;
}

async function parseApiJson(res: Response): Promise<any> {
  const raw = await res.text();
  if (!raw || !raw.trim()) {
    throw new Error(`Empty response from server (HTTP ${res.status})`);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`Server returned invalid response (HTTP ${res.status}).`);
  }
}

function formatCompactNumber(num: number): string {
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-US');
}

function formatTokensCompact(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(num % 1_000_000 === 0 ? 0 : 1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(num >= 10_000 || num % 1_000 === 0 ? 0 : 1)}K`;
  return String(num);
}

function formatTimeShort(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-BD', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return iso;
  }
}

export const AdminApiHealthView: React.FC<{
  authToken: string;
  showToast?: (msg: string) => void;
}> = ({ authToken, showToast }) => {
  const [data, setData] = useState<GeminiHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState('');
  const [expandedKeyModels, setExpandedKeyModels] = useState<Record<number, boolean>>({});
  const [modelFilter, setModelFilter] = useState('');

  const fetchHealth = async (silent = false, probeQuery?: string) => {
    if (!authToken) {
      setLoading(false);
      setError('Admin session token missing.');
      return;
    }
    if (!silent) setLoading(true);
    setError('');
    try {
      const url = probeQuery ? `/api/admin/gemini-health?probe=${probeQuery}` : '/api/admin/gemini-health';
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await parseApiJson(res);
      if (!res.ok || !json.success) {
        throw new Error(json?.error || `Failed to load Gemini API health (HTTP ${res.status})`);
      }
      setData(json);
    } catch (err: any) {
      setError(err?.message || 'Unable to fetch Gemini API health');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleRunLiveProbe = async () => {
    if (!authToken) {
      setError('Admin session token missing.');
      return;
    }
    setProbing(true);
    setError('');
    try {
      const res = await fetch('/api/admin/gemini-health/probe', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await parseApiJson(res);
      if (!res.ok || !json.success) {
        throw new Error(json?.error || `Live API probe failed (HTTP ${res.status})`);
      }
      setData(json);
      if (showToast) {
        showToast(`${json.workingKeysCount}/${json.totalKeys} Gemini API keys active`);
      }
    } catch (err: any) {
      setError(err?.message || 'Live API probe error');
    } finally {
      setProbing(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, [authToken]);

  useEffect(() => {
    if (!data?.probing) return;
    const timer = setInterval(() => {
      fetchHealth(true, '0');
    }, 2500);
    return () => clearInterval(timer);
  }, [data?.probing, authToken]);

  const toggleExpandModels = (keyIdx: number) => {
    setExpandedKeyModels((prev) => ({ ...prev, [keyIdx]: !prev[keyIdx] }));
  };

  const maxAccessibleModels =
    data?.keys?.reduce((max, k) => Math.max(max, k.listedModelCount || 0), 0) || 0;
  const totalWorkingChecks =
    data?.keys?.reduce((sum, k) => sum + (k.workingAppModelsCount || 0), 0) || 0;
  const totalAppChecks =
    data?.keys?.reduce((sum, k) => sum + (k.totalAppModelsTested || 0), 0) || 0;

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#0F0F10]">
            Gemini API Health
          </h2>
          {data?.probing ? (
            <p className="text-[11px] font-mono text-[#D97706] mt-1 flex items-center gap-1.5">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Checking API keys...</span>
            </p>
          ) : data?.probedAt ? (
            <p className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
              Verified: {formatTimeShort(data.probedAt)}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fetchHealth(false, '0')}
            disabled={loading || probing}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#111827] bg-white border border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#6B7280] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleRunLiveProbe}
            disabled={probing || Boolean(data?.probing)}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-[#0F0F10] hover:bg-[#1F2937] transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {probing || data?.probing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
            ) : (
              <Zap className="w-3.5 h-3.5 text-[#10B981]" />
            )}
            <span>{probing || data?.probing ? 'Testing...' : 'Run Live Check'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-[#DC2626]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl flex items-center justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-[#6B7280]" />
            </div>
          ))}
        </div>
      ) : data ? (
        <>
          {/* 4-Column Top KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                <span>API Keys</span>
                <Layers className="w-3.5 h-3.5 text-[#6B7280]" />
              </div>
              <p className="text-[22px] font-semibold text-[#0F0F10] mt-1.5 font-mono tabular-nums">
                {data.workingKeysCount} / {data.totalKeys}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1">
                {data.totalKeys === 0
                  ? 'No server keys'
                  : data.workingKeysCount === data.totalKeys
                  ? 'All active'
                  : `${data.totalKeys - data.workingKeysCount} attention`}
              </p>
            </div>

            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                <span>Models Matrix</span>
                <Cpu className="w-3.5 h-3.5 text-[#6B7280]" />
              </div>
              <p className="text-[22px] font-semibold text-[#0F0F10] mt-1.5 font-mono tabular-nums">
                {totalWorkingChecks} / {totalAppChecks}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
                Max {maxAccessibleModels} models/key
              </p>
            </div>

            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                <span>Requests</span>
                <Activity className="w-3.5 h-3.5 text-[#6B7280]" />
              </div>
              <p className="text-[22px] font-semibold text-[#0F0F10] mt-1.5 font-mono tabular-nums">
                {formatCompactNumber(data.usageStats.totalRequests)}
                <span className="text-xs font-medium text-[#10B981] ml-2">
                  {data.usageStats.successRate}%
                </span>
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
                Today: {formatCompactNumber(data.usageStats.todayRequests)} · 429: {data.usageStats.rateLimitErrors}
              </p>
            </div>

            <div className="bg-white border border-[#E5E7EB] rounded-xl p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                <span>Tokens & Latency</span>
                <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
              </div>
              <p className="text-[22px] font-semibold text-[#0F0F10] mt-1.5 font-mono tabular-nums">
                {formatCompactNumber(data.usageStats.totalTokens)}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
                Today: {formatCompactNumber(data.usageStats.todayTokens)} · Avg: {data.usageStats.avgLatencyMs} ms
              </p>
            </div>
          </div>

          {/* Key Pool */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] bg-[#F9FAFB] flex flex-col lg:flex-row lg:items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F0F10]">
                Key Pool & Free-Tier Quotas ({data.keys.length})
              </h3>
              {data.quotaSummary && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[#6B7280]">
                  <span>
                    PT Date: <strong className="text-[#111827]">{data.quotaSummary.quotaDatePT}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    RPD Today:{' '}
                    <strong className="text-[#111827]">
                      {formatCompactNumber(data.quotaSummary.totalRpdUsed)} / {formatCompactNumber(data.quotaSummary.totalRpdCapacity)}
                    </strong>{' '}
                    ({formatCompactNumber(data.quotaSummary.totalRpdRemaining)} left)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Live RPM:{' '}
                    <strong className="text-[#111827]">
                      {data.quotaSummary.activeRpmNow} / {formatCompactNumber(data.quotaSummary.totalRpmCapacity)}
                    </strong>
                  </span>
                  {(data.quotaSummary.nearLimitCount > 0 ||
                    data.quotaSummary.coolingCount > 0 ||
                    data.quotaSummary.exhaustedCount > 0) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#D97706]">
                        Near: {data.quotaSummary.nearLimitCount} · Cooling: {data.quotaSummary.coolingCount} · RPD Full: {data.quotaSummary.exhaustedCount}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {data.keys.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                No Gemini API keys detected.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {data.keys.map((keyItem) => {
                  const isExpanded = !!expandedKeyModels[keyItem.keyIndex];
                  const filteredListed = modelFilter.trim()
                    ? keyItem.listedModels.filter((m) =>
                        m.toLowerCase().includes(modelFilter.trim().toLowerCase())
                      )
                    : keyItem.listedModels;

                  return (
                    <div key={keyItem.keyIndex} className="p-5 space-y-4">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#0F0F10]">
                            <span>{keyItem.keyLabel}</span>
                            <span aria-hidden="true" className="text-[#E5E7EB]">·</span>
                            <span className="font-mono text-xs text-[#6B7280]">{keyItem.maskedKey}</span>
                            <span aria-hidden="true" className="text-[#E5E7EB]">·</span>
                            <span className="text-xs font-mono font-normal text-[#6B7280]">{keyItem.source}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#6B7280] font-mono tabular-nums">
                            <span>Models: <strong className="text-[#111827]">{keyItem.listedModelCount}</strong></span>
                            <span aria-hidden="true">·</span>
                            <span>Active: <strong className="text-[#111827]">{keyItem.workingAppModelsCount}/{keyItem.totalAppModelsTested}</strong></span>
                            <span aria-hidden="true">·</span>
                            <span>Calls: <strong className="text-[#111827]">{keyItem.usage.requests}</strong> ({keyItem.usage.success} ok, {keyItem.usage.failed} err)</span>
                            <span aria-hidden="true">·</span>
                            <span>Tokens: <strong className="text-[#111827]">{formatCompactNumber(keyItem.usage.tokens)}</strong></span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {keyItem.keyStatus === 'healthy' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#10B981]">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Healthy</span>
                            </span>
                          )}
                          {keyItem.keyStatus === 'degraded' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D97706]">
                              <AlertTriangle className="w-4 h-4" />
                              <span>Degraded</span>
                            </span>
                          )}
                          {keyItem.keyStatus === 'quota_limited' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D97706]">
                              <AlertTriangle className="w-4 h-4" />
                              <span>Quota Limited (429)</span>
                            </span>
                          )}
                          {keyItem.keyStatus === 'invalid' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2626]">
                              <XCircle className="w-4 h-4" />
                              <span>Invalid</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {keyItem.listError && (
                        <p className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                          {keyItem.listError}
                        </p>
                      )}

                      <div className="overflow-x-auto border border-[#E5E7EB] rounded-lg">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280] text-[11px] font-semibold uppercase tracking-[0.06em]">
                            <tr>
                              <th className="px-3.5 py-2.5">Model</th>
                              <th className="px-3.5 py-2.5 text-right">RPM (60s)</th>
                              <th className="px-3.5 py-2.5 text-right">TPM (60s)</th>
                              <th className="px-3.5 py-2.5 text-right">RPD (Today)</th>
                              <th className="px-3.5 py-2.5">Status</th>
                              <th className="px-3.5 py-2.5 text-right">Latency</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5E7EB]">
                            {keyItem.modelQuotas && keyItem.modelQuotas.length > 0 ? (
                              keyItem.modelQuotas.map((q) => {
                                const probeMatch = keyItem.modelChecks.find((c) => c.model === q.model);
                                const latencyVal =
                                  probeMatch && probeMatch.latencyMs > 0
                                    ? probeMatch.latencyMs
                                    : q.ewmaLatencyMs;
                                const isMeasuredProbe = Boolean(probeMatch && probeMatch.latencyMs > 0);

                                return (
                                  <tr key={q.model} className="hover:bg-[#F9FAFB]">
                                    <td className="px-3.5 py-2.5">
                                      <div className="font-mono font-medium text-[#0F0F10]">{q.model}</div>
                                      <div className="text-[11px] text-[#6B7280]">{q.role}</div>
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                                      <div className="text-[#111827] font-medium">
                                        {q.rpmUsed} / {q.rpmLimit}
                                      </div>
                                      <div className="text-[11px] text-[#6B7280]">{q.rpmRemaining} left</div>
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                                      <div className="text-[#111827] font-medium">
                                        {formatTokensCompact(q.tpmUsed)} / {formatTokensCompact(q.tpmLimit)}
                                      </div>
                                      <div className="text-[11px] text-[#6B7280]">
                                        {formatTokensCompact(q.tpmRemaining)} left
                                      </div>
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                                      <div className="text-[#111827] font-medium">
                                        {formatCompactNumber(q.rpdUsed)} / {formatCompactNumber(q.rpdLimit)}
                                      </div>
                                      <div className="text-[11px] text-[#6B7280]">
                                        {formatCompactNumber(q.rpdRemaining)} left
                                        {q.errors429Today > 0 ? ` · ${q.errors429Today}×429` : ''}
                                      </div>
                                    </td>
                                    <td className="px-3.5 py-2.5">
                                      {q.status === 'rpd_full' ? (
                                        <span className="font-medium text-[#DC2626]">RPD Full</span>
                                      ) : q.status === 'cooling' ? (
                                        <span className="font-medium text-[#D97706] font-mono tabular-nums">
                                          Cooling {q.cooldownRemainingSec}s
                                        </span>
                                      ) : q.status === 'near_limit' ? (
                                        <span className="font-medium text-[#D97706]">Near Limit ({q.utilizationPct}%)</span>
                                      ) : q.status === 'unavailable' ? (
                                        <span className="text-[#6B7280]">Unavailable</span>
                                      ) : probeMatch && !probeMatch.ok ? (
                                        <span
                                          className="text-[#DC2626] font-medium"
                                          title={probeMatch.error || ''}
                                        >
                                          {probeMatch.status === 'quota_limited'
                                            ? '429 Limited'
                                            : probeMatch.status === 'not_found'
                                            ? 'Unavailable'
                                            : 'Probe Error'}
                                        </span>
                                      ) : (
                                        <span className="font-medium text-[#10B981]">
                                          Ready{q.utilizationPct > 0 ? ` (${q.utilizationPct}%)` : ''}
                                        </span>
                                      )}
                                      {probeMatch?.error && q.status === 'ready' && (
                                        <div className="text-[11px] text-[#6B7280] max-w-[180px] truncate" title={probeMatch.error}>
                                          {probeMatch.error}
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#111827]">
                                      {latencyVal > 0 ? `${isMeasuredProbe ? '' : '~'}${latencyVal} ms` : '—'}
                                    </td>
                                  </tr>
                                );
                              })
                            ) : (
                              keyItem.modelChecks.map((mc) => (
                                <tr key={mc.model} className="hover:bg-[#F9FAFB]">
                                  <td className="px-3.5 py-2.5 font-mono font-medium text-[#0F0F10]">
                                    <div>{mc.model}</div>
                                    <div className="text-[11px] font-sans font-normal text-[#6B7280]">{mc.role}</div>
                                  </td>
                                  <td className="px-3.5 py-2.5 text-right font-mono text-[#6B7280]">—</td>
                                  <td className="px-3.5 py-2.5 text-right font-mono text-[#6B7280]">—</td>
                                  <td className="px-3.5 py-2.5 text-right font-mono text-[#6B7280]">—</td>
                                  <td className="px-3.5 py-2.5">
                                    {mc.ok ? (
                                      <span className="font-medium text-[#10B981]">Working</span>
                                    ) : mc.status === 'quota_limited' ? (
                                      <span className="font-medium text-[#D97706]">429</span>
                                    ) : mc.status === 'not_found' ? (
                                      <span className="text-[#6B7280]">Unavailable</span>
                                    ) : (
                                      <span className="font-medium text-[#DC2626]">Error</span>
                                    )}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-[#111827]">
                                    {mc.latencyMs > 0 ? `${mc.latencyMs} ms` : '—'}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      {keyItem.listedModels.length > 0 && (
                        <div>
                          <button
                            type="button"
                            onClick={() => toggleExpandModels(keyItem.keyIndex)}
                            className="text-xs font-medium text-[#111827] hover:text-[#0F0F10] flex items-center gap-1 cursor-pointer"
                          >
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            <span>
                              {isExpanded
                                ? `Hide Inventory (${keyItem.listedModelCount})`
                                : `View Inventory (${keyItem.listedModelCount} models)`}
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="mt-2.5 p-3.5 bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg space-y-2.5">
                              <input
                                type="text"
                                value={modelFilter}
                                onChange={(e) => setModelFilter(e.target.value)}
                                placeholder="Filter models..."
                                className="w-full sm:w-80 text-xs bg-white border border-[#E5E7EB] rounded-lg px-3 py-1.5 text-[#111827] focus:outline-none focus:border-[#0F0F10]"
                              />
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-60 overflow-y-auto text-[11px] font-mono text-[#111827]">
                                {filteredListed.map((mName) => (
                                  <div
                                    key={mName}
                                    className="px-2 py-1 bg-white border border-[#E5E7EB] rounded truncate"
                                    title={mName}
                                  >
                                    {mName}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Model Usage Breakdown */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] bg-[#F9FAFB]">
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F0F10]">Model Usage</h3>
            </div>
            {data.modelUsage.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B7280]">
                No model calls recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280] text-[11px] font-semibold uppercase tracking-[0.06em]">
                    <tr>
                      <th className="px-4 py-2.5">Model</th>
                      <th className="px-4 py-2.5 text-right">Requests</th>
                      <th className="px-4 py-2.5 text-right">OK</th>
                      <th className="px-4 py-2.5 text-right">Failed</th>
                      <th className="px-4 py-2.5 text-right">429</th>
                      <th className="px-4 py-2.5 text-right">Tokens</th>
                      <th className="px-4 py-2.5 text-right">Latency</th>
                      <th className="px-4 py-2.5">Last Used</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] font-mono tabular-nums">
                    {data.modelUsage.map((mu) => (
                      <tr key={mu.model} className="hover:bg-[#F9FAFB]">
                        <td className="px-4 py-2.5 font-semibold text-[#0F0F10]">{mu.model}</td>
                        <td className="px-4 py-2.5 text-right text-[#111827]">{mu.requests}</td>
                        <td className="px-4 py-2.5 text-right text-[#10B981]">{mu.success}</td>
                        <td className="px-4 py-2.5 text-right text-[#DC2626]">{mu.failed}</td>
                        <td className="px-4 py-2.5 text-right text-[#D97706]">{mu.rateLimits}</td>
                        <td className="px-4 py-2.5 text-right text-[#111827]">{formatCompactNumber(mu.tokens)}</td>
                        <td className="px-4 py-2.5 text-right text-[#6B7280]">{mu.avgLatencyMs} ms</td>
                        <td className="px-4 py-2.5 text-[#6B7280]">{formatTimeShort(mu.lastUsedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent API Activity */}
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] bg-[#F9FAFB]">
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F0F10]">Recent Calls</h3>
            </div>
            {data.recentEvents.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6B7280]">
                No recent API events logged.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280] text-[11px] font-semibold uppercase tracking-[0.06em]">
                    <tr>
                      <th className="px-4 py-2.5">Time</th>
                      <th className="px-4 py-2.5">Task</th>
                      <th className="px-4 py-2.5">Key</th>
                      <th className="px-4 py-2.5">Model</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Latency</th>
                      <th className="px-4 py-2.5 text-right">Tokens</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {data.recentEvents.map((ev, i) => (
                      <tr key={`${ev.timestamp}-${i}`} className="hover:bg-[#F9FAFB]">
                        <td className="px-4 py-2 text-[#6B7280] font-mono tabular-nums whitespace-nowrap">
                          {formatTimeShort(ev.timestamp)}
                        </td>
                        <td className="px-4 py-2 text-[#111827]">{ev.task}</td>
                        <td className="px-4 py-2 font-mono text-[#6B7280]">{ev.keyLabel}</td>
                        <td className="px-4 py-2 font-mono text-[#0F0F10]">{ev.model}</td>
                        <td className="px-4 py-2">
                          {ev.ok ? (
                            <span className="text-[#10B981] font-medium font-mono">OK</span>
                          ) : (
                            <span className="text-[#DC2626] font-medium" title={ev.error || ''}>
                              Failed{ev.error ? `: ${ev.error.slice(0, 40)}` : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-[#111827]">
                          {ev.latencyMs} ms
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums text-[#111827]">
                          {ev.totalTokens > 0 ? formatCompactNumber(ev.totalTokens) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
};
