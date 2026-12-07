import React, { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  MessageSquare,
  Bot,
  UserCheck,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { ChatSession } from '../types';

export interface TrendDataPoint {
  date: string;
  label: string;
  totalRequests: number;
  webChat: number;
  messenger: number;
  aiResolved: number;
  adminEscalated: number;
  frustrated: number;
  anxious: number;
  happy: number;
  inquiry: number;
  totalMessages: number;
}

export interface SupportTrendsSummary {
  totalRequests: number;
  dailyAverage: number;
  aiResolutionRate: number;
  escalationRate: number;
  totalWeb: number;
  totalMessenger: number;
  totalMessages: number;
  peakDay: string;
  peakHourFormatted: string;
}

interface SupportRequestTrendsChartProps {
  authToken: string;
  sessions?: Record<string, ChatSession>;
  className?: string;
  compact?: boolean;
}

const CustomChartTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data: TrendDataPoint = payload[0]?.payload;
    if (!data) return null;

    return (
      <div className="bg-[#0F0F10] text-white px-3.5 py-3 rounded-xl border border-[#1F2937] text-xs min-w-[200px] pointer-events-none">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-800">
          <span className="font-medium text-gray-200">{data.label} ({data.date})</span>
          <span className="font-mono font-semibold text-white">{data.totalRequests}</span>
        </div>

        <div className="space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-gray-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#10B981] inline-block" />
              AI Resolved
            </span>
            <span className="font-mono text-[#10B981] font-medium">
              {data.aiResolved} ({data.totalRequests > 0 ? Math.round((data.aiResolved / data.totalRequests) * 100) : 0}%)
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-gray-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#DC2626] inline-block" />
              Escalations
            </span>
            <span className="font-mono text-red-400 font-medium">
              {data.adminEscalated}
            </span>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-gray-800">
            <span className="text-gray-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#2563EB] inline-block" />
              Channels
            </span>
            <span className="font-mono text-gray-200">
              Web: {data.webChat} · FB: {data.messenger}
            </span>
          </div>

          {(data.frustrated > 0 || data.anxious > 0 || data.happy > 0) && (
            <div className="flex items-center justify-between pt-1 border-t border-gray-800 text-[10.5px]">
              <span className="text-gray-400">Moods</span>
              <span className="font-mono text-gray-200">
                F:{data.frustrated} · A:{data.anxious} · H:{data.happy}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }
  return null;
};

export function SupportRequestTrendsChart({
  authToken,
  sessions,
  className = '',
}: SupportRequestTrendsChartProps) {
  const [timeRange, setTimeRange] = useState<7 | 14 | 30>(7);
  const [chartView, setChartView] = useState<'volume' | 'resolution' | 'channels' | 'sentiment'>('volume');
  const [loading, setLoading] = useState(false);
  const [serverData, setServerData] = useState<{
    trendData: TrendDataPoint[];
    summary: SupportTrendsSummary;
  } | null>(null);

  const fetchTrendData = async () => {
    if (!authToken) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/support-request-trends?days=${timeRange}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setServerData({
            trendData: json.trendData,
            summary: json.summary,
          });
        }
      }
    } catch (err) {
      console.warn('[SupportRequestTrendsChart] Error loading trends:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrendData();
  }, [authToken, timeRange]);

  const aggregatedData = useMemo(() => {
    if (serverData && serverData.trendData && serverData.trendData.length > 0) {
      return serverData;
    }

    const now = new Date();
    const dateKeys: string[] = [];
    const dateLabels: Record<string, string> = {};

    for (let i = timeRange - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const key = `${yyyy}-${mm}-${dd}`;
      dateKeys.push(key);
      dateLabels[key] = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    const dailyStats: Record<string, TrendDataPoint> = {};
    dateKeys.forEach((key) => {
      dailyStats[key] = {
        date: key,
        label: dateLabels[key],
        totalRequests: 0,
        webChat: 0,
        messenger: 0,
        aiResolved: 0,
        adminEscalated: 0,
        frustrated: 0,
        anxious: 0,
        happy: 0,
        inquiry: 0,
        totalMessages: 0,
      };
    });

    const sessionList = Object.values(sessions || {});
    sessionList.forEach((sess) => {
      const d = new Date(sess.lastActivity || Date.now());
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const key = `${yyyy}-${mm}-${dd}`;

      if (dailyStats[key]) {
        dailyStats[key].totalRequests += 1;
        const isMessenger = sess.source === 'facebook' || (sess.id && sess.id.startsWith('fb_'));
        if (isMessenger) dailyStats[key].messenger += 1;
        else dailyStats[key].webChat += 1;

        if (sess.mode === 'admin_takeover' || sess.requestedHuman) {
          dailyStats[key].adminEscalated += 1;
        } else {
          dailyStats[key].aiResolved += 1;
        }

        if (sess.sentiment === 'frustrated') dailyStats[key].frustrated += 1;
        else if (sess.sentiment === 'anxious') dailyStats[key].anxious += 1;
        else if (sess.sentiment === 'happy') dailyStats[key].happy += 1;
        else dailyStats[key].inquiry += 1;

        dailyStats[key].totalMessages += Array.isArray(sess.messages) ? sess.messages.length : 1;
      }
    });

    const trendData = dateKeys.map((key) => dailyStats[key]);
    const totalRequests = trendData.reduce((acc, d) => acc + d.totalRequests, 0);
    const totalAI = trendData.reduce((acc, d) => acc + d.aiResolved, 0);
    const totalEscalated = trendData.reduce((acc, d) => acc + d.adminEscalated, 0);

    return {
      trendData,
      summary: {
        totalRequests,
        dailyAverage: Number((totalRequests / timeRange).toFixed(1)),
        aiResolutionRate: totalRequests > 0 ? Math.round((totalAI / totalRequests) * 100) : 100,
        escalationRate: totalRequests > 0 ? Math.round((totalEscalated / totalRequests) * 100) : 0,
        totalWeb: trendData.reduce((acc, d) => acc + d.webChat, 0),
        totalMessenger: trendData.reduce((acc, d) => acc + d.messenger, 0),
        totalMessages: trendData.reduce((acc, d) => acc + d.totalMessages, 0),
        peakDay: trendData[trendData.length - 1]?.label || 'Today',
        peakHourFormatted: '8:00 PM - 9:00 PM',
      },
    };
  }, [serverData, sessions, timeRange]);

  const { trendData, summary } = aggregatedData;

  return (
    <div className={`bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 ${className}`}>
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E5E7EB]">
        <div>
          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F0F10]">
            Support Volume Trends
          </h3>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="p-1 bg-[#F3F4F6] rounded-lg flex items-center gap-0.5">
            {([
              { id: 'volume', label: 'Volume' },
              { id: 'resolution', label: 'AI vs Admin' },
              { id: 'channels', label: 'Channels' },
              { id: 'sentiment', label: 'Moods' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setChartView(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  chartView === tab.id
                    ? 'bg-white text-[#0F0F10] border border-[#E5E7EB] font-semibold'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-1 bg-[#F3F4F6] rounded-lg flex items-center gap-0.5">
            {([7, 14, 30] as const).map((r) => (
              <button
                key={r}
                onClick={() => setTimeRange(r)}
                className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                  timeRange === r
                    ? 'bg-white text-[#0F0F10] border border-[#E5E7EB] font-semibold'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {r}D
              </button>
            ))}
          </div>

          <button
            onClick={fetchTrendData}
            disabled={loading}
            title="Refresh"
            className="p-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#6B7280] hover:text-[#0F0F10] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 my-5">
        <div className="bg-[#F9FAFB] rounded-xl p-3.5 border border-[#E5E7EB]">
          <div className="flex items-center justify-between text-[#6B7280] text-[11px] font-semibold uppercase tracking-[0.06em] mb-1.5">
            <span>Total Requests</span>
            <MessageSquare className="w-3.5 h-3.5 text-[#6B7280]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[22px] font-semibold font-mono tabular-nums text-[#0F0F10]">
              {summary.totalRequests}
            </span>
            <span className="text-[11px] font-mono text-[#6B7280]">
              / {timeRange}d
            </span>
          </div>
          <p className="text-[11px] text-[#6B7280] mt-1 font-mono tabular-nums">
            Avg {summary.dailyAverage} / day
          </p>
        </div>

        <div className="bg-[#F9FAFB] rounded-xl p-3.5 border border-[#E5E7EB]">
          <div className="flex items-center justify-between text-[#6B7280] text-[11px] font-semibold uppercase tracking-[0.06em] mb-1.5">
            <span>AI Autonomous</span>
            <Bot className="w-3.5 h-3.5 text-[#10B981]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[22px] font-semibold font-mono tabular-nums text-[#10B981]">
              {summary.aiResolutionRate}%
            </span>
          </div>
          <p className="text-[11px] text-[#6B7280] mt-1">
            Resolved by AI
          </p>
        </div>

        <div className="bg-[#F9FAFB] rounded-xl p-3.5 border border-[#E5E7EB]">
          <div className="flex items-center justify-between text-[#6B7280] text-[11px] font-semibold uppercase tracking-[0.06em] mb-1.5">
            <span>Escalations</span>
            <UserCheck className="w-3.5 h-3.5 text-[#DC2626]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[22px] font-semibold font-mono tabular-nums text-[#0F0F10]">
              {trendData.reduce((acc, d) => acc + d.adminEscalated, 0)}
            </span>
            <span className="text-[11px] font-mono text-[#6B7280]">
              ({summary.escalationRate}%)
            </span>
          </div>
          <p className="text-[11px] text-[#6B7280] mt-1">
            Human handover
          </p>
        </div>

        <div className="bg-[#F9FAFB] rounded-xl p-3.5 border border-[#E5E7EB]">
          <div className="flex items-center justify-between text-[#6B7280] text-[11px] font-semibold uppercase tracking-[0.06em] mb-1.5">
            <span>Peak Window</span>
            <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold font-mono text-[#0F0F10] truncate">
              {summary.peakHourFormatted}
            </span>
          </div>
          <p className="text-[11px] text-[#6B7280] mt-1 truncate font-mono">
            Peak: {summary.peakDay}
          </p>
        </div>
      </div>

      {/* Recharts Chart Canvas */}
      <div className="w-full h-72 sm:h-80 pt-2 pb-1">
        <ResponsiveContainer width="100%" height="100%">
          {chartView === 'volume' ? (
            <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0F0F10" stopOpacity={0.14} />
                  <stop offset="95%" stopColor="#0F0F10" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="colorAi" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#6B7280"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
              />
              <YAxis
                stroke="#6B7280"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Area
                type="monotone"
                dataKey="totalRequests"
                name="Total Requests"
                stroke="#0F0F10"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorTotal)"
                activeDot={{ r: 4, fill: '#0F0F10', stroke: '#FFFFFF', strokeWidth: 2 }}
              />
              <Area
                type="monotone"
                dataKey="aiResolved"
                name="AI Resolved"
                stroke="#10B981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorAi)"
              />
            </AreaChart>
          ) : chartView === 'resolution' ? (
            <BarChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#6B7280"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
              />
              <YAxis
                stroke="#6B7280"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
              />
              <Bar dataKey="aiResolved" name="AI Autonomous" fill="#10B981" radius={[4, 4, 0, 0]} stackId="a" />
              <Bar dataKey="adminEscalated" name="Admin Escalated" fill="#DC2626" radius={[4, 4, 0, 0]} stackId="a" />
            </BarChart>
          ) : chartView === 'channels' ? (
            <BarChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#6B7280"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
              />
              <YAxis
                stroke="#6B7280"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
              />
              <Bar dataKey="webChat" name="Web Storefront" fill="#0F0F10" radius={[4, 4, 0, 0]} />
              <Bar dataKey="messenger" name="Facebook Messenger" fill="#2563EB" radius={[4, 4, 0, 0]} />
            </BarChart>
          ) : (
            <LineChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
              <XAxis
                dataKey="label"
                stroke="#6B7280"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#E5E7EB' }}
              />
              <YAxis
                stroke="#6B7280"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="circle"
                wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
              />
              <Line
                type="monotone"
                dataKey="frustrated"
                name="Frustrated"
                stroke="#DC2626"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="anxious"
                name="Anxious"
                stroke="#D97706"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="happy"
                name="Happy"
                stroke="#10B981"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Footer Summary */}
      <div className="mt-4 pt-3 border-t border-[#E5E7EB] flex items-center gap-3 flex-wrap text-xs text-[#6B7280] font-mono tabular-nums">
        <span>Web: <strong className="text-[#0F0F10]">{summary.totalWeb}</strong></span>
        <span aria-hidden="true">·</span>
        <span>Messenger: <strong className="text-[#0F0F10]">{summary.totalMessenger}</strong></span>
        <span aria-hidden="true">·</span>
        <span>Messages: <strong className="text-[#0F0F10]">{summary.totalMessages}</strong></span>
      </div>
    </div>
  );
}
