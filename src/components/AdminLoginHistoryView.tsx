import React, { useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Ban,
  Unlock,
  MapPin,
  Globe,
  Monitor,
  Mail,
  AlertTriangle,
} from 'lucide-react';

interface LoginLog {
  id: string;
  email: string;
  name: string;
  timestamp: string;
  method: 'google' | 'password';
  ipAddress?: string;
  location?: string;
  isp?: string;
  userAgent?: string;
}

interface UnauthorizedLoginAttempt {
  id: string;
  email: string;
  method: 'google' | 'password' | 'otp' | 'claim';
  reason: string;
  ipAddress: string;
  location: string;
  isp?: string;
  userAgent?: string;
  attemptNumber: number;
  blocked: boolean;
  timestamp: string;
}

interface BlockedIpRecord {
  ipAddress: string;
  reason: string;
  attemptedEmail: string;
  location: string;
  isp?: string;
  userAgent?: string;
  attemptCount: number;
  blockedAt: string;
}

interface AdminLoginHistoryViewProps {
  authToken: string;
  showToast?: (msg: string) => void;
}

type HistorySubTab = 'authorized' | 'unauthorized' | 'blocked';

export const AdminLoginHistoryView: React.FC<AdminLoginHistoryViewProps> = ({
  authToken,
  showToast,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<HistorySubTab>('authorized');
  const [logs, setLogs] = useState<LoginLog[]>([]);
  const [unauthorizedLogs, setUnauthorizedLogs] = useState<UnauthorizedLoginAttempt[]>([]);
  const [blockedIps, setBlockedIps] = useState<BlockedIpRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unblockingIp, setUnblockingIp] = useState<string | null>(null);

  const blockedIpSet = useMemo(
    () => new Set(blockedIps.map((b) => b.ipAddress)),
    [blockedIps]
  );

  const fetchLogs = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const res = await fetch('/api/admin/login-history', {
        credentials: 'include',
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || 'লগইন হিস্টোরি লোড করা যায়নি।');
        return;
      }

      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setUnauthorizedLogs(Array.isArray(data.unauthorizedLogs) ? data.unauthorizedLogs : []);
      setBlockedIps(Array.isArray(data.blockedIps) ? data.blockedIps : []);
    } catch (err) {
      console.error('Failed to fetch login logs:', err);
      setErrorMsg('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [authToken]);

  const handleUnblockIp = async (ipAddress: string) => {
    if (!ipAddress || unblockingIp) return;
    setUnblockingIp(ipAddress);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const res = await fetch('/api/admin/security/unblock-ip', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ ipAddress }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || `IP (${ipAddress}) আনব্লক করা যায়নি।`);
        return;
      }

      if (Array.isArray(data.blockedIps)) {
        setBlockedIps(data.blockedIps);
      } else {
        setBlockedIps((prev) => prev.filter((item) => item.ipAddress !== ipAddress));
      }
      if (showToast) {
        showToast(data.message || `IP (${ipAddress}) সফলভাবে আনব্লক করা হয়েছে।`);
      }
    } catch (err) {
      console.error('Failed to unblock IP:', err);
      setErrorMsg('IP আনব্লক করতে সমস্যা হয়েছে।');
    } finally {
      setUnblockingIp(null);
    }
  };

  const formatTimestamp = (iso: string) => {
    if (!iso) return 'N/A';
    try {
      return new Date(iso).toLocaleString('en-BD', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const formatShortDevice = (ua?: string) => {
    if (!ua || ua === 'Unknown Device') return 'Unknown Device';
    return ua.length > 52 ? `${ua.slice(0, 52)}…` : ua;
  };

  return (
    <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden max-w-6xl">
      {/* Header & Refresh */}
      <div className="px-5 py-4 border-b border-[#E5E7EB] bg-[#F9FAFB] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F0F10]">
            Login History & Security Audit
          </h2>
          <p className="text-[11px] text-[#6B7280] mt-0.5">
            ১ম অননুমোদিত চেষ্টায় Email + Telegram অ্যালার্ট এবং ২য় চেষ্টায় স্বয়ংক্রিয় IP ব্লক সক্রিয় রয়েছে।
          </p>
        </div>

        <button
          onClick={fetchLogs}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#E5E7EB] hover:bg-[#F3F4F6] rounded-lg text-xs font-medium text-[#111827] transition-colors cursor-pointer disabled:opacity-60"
          title="Refresh audit logs"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#6B7280] ${loading ? 'animate-spin text-[#0F0F10]' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="px-5 pt-3 border-b border-[#E5E7EB] bg-white flex flex-wrap items-center gap-2">
        <button
          onClick={() => setActiveSubTab('authorized')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            activeSubTab === 'authorized'
              ? 'border-[#0F0F10] text-[#0F0F10]'
              : 'border-transparent text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
          <span>Authorized Logins</span>
          <span className="ml-0.5 px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#374151] font-mono text-[10px] tabular-nums">
            {logs.length}
          </span>
        </button>

        <button
          onClick={() => setActiveSubTab('unauthorized')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            activeSubTab === 'unauthorized'
              ? 'border-[#0F0F10] text-[#0F0F10]'
              : 'border-transparent text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 text-[#DC2626]" />
          <span>Unauthorised Logins</span>
          <span
            className={`ml-0.5 px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums ${
              unauthorizedLogs.length > 0
                ? 'bg-[#FEE2E2] text-[#B91C1C]'
                : 'bg-[#F3F4F6] text-[#374151]'
            }`}
          >
            {unauthorizedLogs.length}
          </span>
        </button>

        <button
          onClick={() => setActiveSubTab('blocked')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            activeSubTab === 'blocked'
              ? 'border-[#0F0F10] text-[#0F0F10]'
              : 'border-transparent text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Ban className="w-3.5 h-3.5 text-[#D97706]" />
          <span>Blocked IPs</span>
          <span
            className={`ml-0.5 px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums ${
              blockedIps.length > 0
                ? 'bg-[#FEF3C7] text-[#B45309]'
                : 'bg-[#F3F4F6] text-[#374151]'
            }`}
          >
            {blockedIps.length}
          </span>
        </button>
      </div>

      {errorMsg && (
        <div className="mx-5 mt-4 px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* SUB-TAB 1: AUTHORIZED LOGINS */}
      {activeSubTab === 'authorized' && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="text-[#6B7280] border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-[0.06em]">
              <tr>
                <th className="py-2.5 px-4">Timestamp (BDT)</th>
                <th className="py-2.5 px-4">Admin</th>
                <th className="py-2.5 px-4">Method</th>
                <th className="py-2.5 px-4">IP Address</th>
                <th className="py-2.5 px-4">Location & Device</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-[#F9FAFB] transition-colors">
                  <td className="py-3 px-4 font-mono text-[#6B7280] whitespace-nowrap">
                    {formatTimestamp(log.timestamp)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#111827]">{log.name}</div>
                    <div className="text-[#6B7280] font-mono text-[11px]">{log.email}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] font-mono text-[10px] uppercase">
                      {log.method}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#111827] whitespace-nowrap">
                    {log.ipAddress || 'N/A'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1 text-[#111827]">
                      <MapPin className="w-3 h-3 text-[#6B7280] shrink-0" />
                      <span>{log.location || 'Unknown Location'}</span>
                    </div>
                    {log.isp && (
                      <div className="flex items-center gap-1 text-[11px] text-[#6B7280] mt-0.5">
                        <Globe className="w-3 h-3 shrink-0" />
                        <span>{log.isp}</span>
                      </div>
                    )}
                    {log.userAgent && (
                      <div
                        className="flex items-center gap-1 text-[10px] text-[#9CA3AF] mt-0.5 font-mono"
                        title={log.userAgent}
                      >
                        <Monitor className="w-3 h-3 shrink-0" />
                        <span>{formatShortDevice(log.userAgent)}</span>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {logs.length === 0 && !loading && (
            <div className="py-10 text-center text-[#6B7280] text-xs">
              কোনো অনুমোদিত লগইন ইতিহাস পাওয়া যায়নি।
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: UNAUTHORISED LOGINS */}
      {activeSubTab === 'unauthorized' && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="text-[#6B7280] border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-[0.06em]">
              <tr>
                <th className="py-2.5 px-4">Timestamp (BDT)</th>
                <th className="py-2.5 px-4">Attempted Email</th>
                <th className="py-2.5 px-4">IP Address</th>
                <th className="py-2.5 px-4">Location & ISP</th>
                <th className="py-2.5 px-4">Method & Reason</th>
                <th className="py-2.5 px-4">Status / Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {unauthorizedLogs.map((attempt) => {
                const isCurrentlyBlocked = blockedIpSet.has(attempt.ipAddress);
                return (
                  <tr key={attempt.id} className="hover:bg-[#FEF2F2]/40 transition-colors">
                    <td className="py-3 px-4 font-mono text-[#6B7280] whitespace-nowrap">
                      {formatTimestamp(attempt.timestamp)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#111827]">
                        <Mail className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                        <span className="break-all">{attempt.email || 'Unknown'}</span>
                      </div>
                      {attempt.userAgent && (
                        <div
                          className="text-[10px] text-[#9CA3AF] font-mono mt-0.5"
                          title={attempt.userAgent}
                        >
                          {formatShortDevice(attempt.userAgent)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#111827] whitespace-nowrap font-medium">
                      {attempt.ipAddress}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1 text-[#111827]">
                        <MapPin className="w-3 h-3 text-[#DC2626] shrink-0" />
                        <span>{attempt.location || 'Unknown Location'}</span>
                      </div>
                      {attempt.isp && (
                        <div className="flex items-center gap-1 text-[11px] text-[#6B7280] mt-0.5">
                          <Globe className="w-3 h-3 shrink-0" />
                          <span>{attempt.isp}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <span className="inline-block px-2 py-0.5 rounded bg-[#F3F4F6] border border-[#E5E7EB] text-[#111827] font-mono text-[10px] uppercase mb-1">
                        {attempt.method}
                      </span>
                      <div className="text-[11px] text-[#4B5563] leading-snug">
                        {attempt.reason}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1.5">
                        {isCurrentlyBlocked ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEE2E2] border border-[#FECACA] text-[#B91C1C] font-mono text-[10px] font-semibold">
                            <Ban className="w-3 h-3" />
                            Strike {attempt.attemptNumber} · IP Blocked
                          </span>
                        ) : attempt.blocked ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F3F4F6] border border-[#E5E7EB] text-[#4B5563] font-mono text-[10px]">
                            Strike {attempt.attemptNumber} · Unblocked Later
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] font-mono text-[10px] font-semibold">
                            <AlertTriangle className="w-3 h-3" />
                            Strike {attempt.attemptNumber} · Alerted
                          </span>
                        )}

                        {isCurrentlyBlocked && (
                          <button
                            onClick={() => handleUnblockIp(attempt.ipAddress)}
                            disabled={unblockingIp === attempt.ipAddress}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#D1D5DB] hover:bg-[#F9FAFB] text-[#111827] text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Unlock className="w-3 h-3 text-[#10B981]" />
                            <span>
                              {unblockingIp === attempt.ipAddress ? 'Unblocking…' : 'Unblock IP'}
                            </span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {unauthorizedLogs.length === 0 && !loading && (
            <div className="py-10 text-center text-[#6B7280] text-xs">
              এখনো কোনো অননুমোদিত লগইন চেষ্টা শনাক্ত হয়নি।
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: BLOCKED IPS */}
      {activeSubTab === 'blocked' && (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="text-[#6B7280] border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-[0.06em]">
              <tr>
                <th className="py-2.5 px-4">Blocked IP</th>
                <th className="py-2.5 px-4">Attempted Email</th>
                <th className="py-2.5 px-4">Location & ISP</th>
                <th className="py-2.5 px-4">Reason & Strikes</th>
                <th className="py-2.5 px-4">Blocked At (BDT)</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {blockedIps.map((item) => (
                <tr key={item.ipAddress} className="hover:bg-[#FFFBEB]/50 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-[#B91C1C] whitespace-nowrap">
                    {item.ipAddress}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-[#111827]">
                    {item.attemptedEmail || 'Unknown'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1 text-[#111827]">
                      <MapPin className="w-3 h-3 text-[#D97706] shrink-0" />
                      <span>{item.location || 'Unknown Location'}</span>
                    </div>
                    {item.isp && (
                      <div className="text-[11px] text-[#6B7280] mt-0.5">{item.isp}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <div className="text-[11px] text-[#111827]">{item.reason}</div>
                    <div className="text-[10px] font-mono text-[#6B7280] mt-0.5">
                      Unauthorized attempts: {item.attemptCount}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#6B7280] whitespace-nowrap">
                    {formatTimestamp(item.blockedAt)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      onClick={() => handleUnblockIp(item.ipAddress)}
                      disabled={unblockingIp === item.ipAddress}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F0F10] hover:bg-[#1F2937] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{unblockingIp === item.ipAddress ? 'Unblocking…' : 'Unblock IP'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {blockedIps.length === 0 && !loading && (
            <div className="py-10 text-center text-[#6B7280] text-xs">
              বর্তমানে কোনো IP ব্লক করা নেই।
            </div>
          )}
        </div>
      )}
    </div>
  );
};
