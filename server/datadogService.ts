import axios from 'axios';
import os from 'os';
import { sanitizePlainTextInput } from './securityUtils.js';

export const DATADOG_ALLOWED_SITES = [
  'datadoghq.com',
  'us3.datadoghq.com',
  'us5.datadoghq.com',
  'datadoghq.eu',
  'ap1.datadoghq.com',
  'ddog-gov.com',
] as const;

export type DatadogAllowedSite = (typeof DATADOG_ALLOWED_SITES)[number];

export const DATADOG_SITE_OPTIONS: Array<{ id: DatadogAllowedSite; label: string }> = [
  { id: 'datadoghq.com', label: 'US1 — datadoghq.com (Default)' },
  { id: 'ap1.datadoghq.com', label: 'AP1 — ap1.datadoghq.com (Asia / Tokyo)' },
  { id: 'datadoghq.eu', label: 'EU1 — datadoghq.eu (Europe)' },
  { id: 'us3.datadoghq.com', label: 'US3 — us3.datadoghq.com' },
  { id: 'us5.datadoghq.com', label: 'US5 — us5.datadoghq.com' },
  { id: 'ddog-gov.com', label: 'US1-FED — ddog-gov.com' },
];

export interface DatadogSettingsLike {
  datadogEnabled?: boolean;
  datadogApiKey?: string;
  datadogSite?: string;
  datadogServiceName?: string;
  datadogEnv?: string;
}

export interface ResolvedDatadogConfig {
  enabled: boolean;
  apiKey: string;
  site: DatadogAllowedSite;
  service: string;
  env: string;
}

export interface DatadogLogInput {
  level: 'info' | 'warn' | 'error';
  message: string;
  category?: string;
  source?: string;
  attributes?: Record<string, unknown>;
}

const SITE_SET = new Set<string>(DATADOG_ALLOWED_SITES);
const MAX_BUFFERED_LOGS = 100;
const BATCH_FLUSH_SIZE = 20;
const FLUSH_INTERVAL_MS = 5000;
const REQUEST_TIMEOUT_MS = 4500;

let settingsProvider: (() => DatadogSettingsLike | undefined) | null = null;
let logBuffer: Array<Record<string, unknown>> = [];
let flushTimer: NodeJS.Timeout | null = null;
let lastFailureBackoffUntil = 0;

export function setDatadogSettingsProvider(getter: () => DatadogSettingsLike | undefined): void {
  settingsProvider = getter;
}

export function isValidDatadogSite(raw?: string | null): raw is DatadogAllowedSite {
  const clean = String(raw || '').trim().toLowerCase();
  return SITE_SET.has(clean);
}

export function normalizeDatadogSite(raw?: string | null): DatadogAllowedSite {
  const clean = String(raw || '').trim().toLowerCase();
  if (SITE_SET.has(clean)) {
    return clean as DatadogAllowedSite;
  }
  return 'datadoghq.com';
}

function sanitizeTagIdentifier(raw: unknown, fallback: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._:-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function resolveDatadogConfig(
  settingsOverride?: DatadogSettingsLike | null,
  fieldOverrides?: { apiKey?: string; site?: string; service?: string; env?: string; enabled?: boolean }
): ResolvedDatadogConfig {
  const settings = settingsOverride ?? (settingsProvider ? settingsProvider() : undefined);

  const overrideKey = String(fieldOverrides?.apiKey || '').trim();
  const effectiveOverrideKey = overrideKey && !/^•+$/.test(overrideKey) ? overrideKey : '';
  const savedKey = String(settings?.datadogApiKey || '').trim();
  const envKey = String(process.env.DD_API_KEY || '').trim();
  const apiKey = effectiveOverrideKey || savedKey || envKey;

  const site = normalizeDatadogSite(
    fieldOverrides?.site || settings?.datadogSite || process.env.DD_SITE || 'datadoghq.com'
  );
  const service = sanitizeTagIdentifier(
    fieldOverrides?.service || settings?.datadogServiceName || process.env.DD_SERVICE,
    'giftghor-ai'
  );
  const env = sanitizeTagIdentifier(
    fieldOverrides?.env || settings?.datadogEnv || process.env.DD_ENV || process.env.NODE_ENV,
    'production'
  );

  // If DD_API_KEY env var is present and admin hasn't explicitly disabled Datadog, treat as enabled
  const hasExplicitSetting = typeof settings?.datadogEnabled === 'boolean';
  const enabled =
    typeof fieldOverrides?.enabled === 'boolean'
      ? fieldOverrides.enabled
      : hasExplicitSetting
      ? Boolean(settings?.datadogEnabled)
      : Boolean(envKey);

  return {
    enabled,
    apiKey,
    site,
    service,
    env,
  };
}

function scrubSecretStrings(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/sk_car_[0-9A-Za-z_-]{10,}/g, '[REDACTED_CARTESIA_KEY]')
    .replace(/sk-or-v1-[0-9A-Za-z_-]{10,}/g, '[REDACTED_OPENROUTER_KEY]')
    .replace(/github_pat_[0-9A-Za-z_]{15,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/\bre_[0-9A-Za-z_]{12,}/g, '[REDACTED_RESEND_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{10,}/gi, 'Bearer [REDACTED]')
    .replace(/scrypt\$[0-9a-f]+\$[0-9a-f]+/gi, '[REDACTED_HASH]')
    .replace(/temp_otp_[A-Za-z0-9_-]{8,}/g, '[REDACTED_OTP]')
    .replace(/gg_admin_session=[^;\s]+/gi, 'gg_admin_session=[REDACTED]');
}

const SENSITIVE_ATTR_KEY_RE = /(pass(word)?|secret|token|api[-_]?key|authorization|cookie|otp|pin|credit|card)/i;

function sanitizeAttributes(
  input: Record<string, unknown> | undefined,
  depth = 0
): Record<string, unknown> | undefined {
  if (!input || typeof input !== 'object' || depth > 3) return undefined;
  const out: Record<string, unknown> = {};
  let count = 0;
  for (const [k, v] of Object.entries(input)) {
    if (count >= 25) break;
    const cleanKey = sanitizePlainTextInput(k, 60);
    if (!cleanKey) continue;
    if (SENSITIVE_ATTR_KEY_RE.test(cleanKey)) {
      out[cleanKey] = '[REDACTED]';
      count++;
      continue;
    }
    if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'number') {
      out[cleanKey] = v;
      count++;
    } else if (typeof v === 'string') {
      out[cleanKey] = scrubSecretStrings(sanitizePlainTextInput(v, 400));
      count++;
    } else if (Array.isArray(v)) {
      out[cleanKey] = v.slice(0, 10).map((item) =>
        typeof item === 'string' ? scrubSecretStrings(sanitizePlainTextInput(item, 150)) : String(item).slice(0, 80)
      );
      count++;
    } else if (typeof v === 'object') {
      const nested = sanitizeAttributes(v as Record<string, unknown>, depth + 1);
      if (nested) {
        out[cleanKey] = nested;
        count++;
      }
    }
  }
  return out;
}

function buildLogEntry(cfg: ResolvedDatadogConfig, event: DatadogLogInput): Record<string, unknown> {
  const safeMessage = scrubSecretStrings(sanitizePlainTextInput(event.message, 1500)) || 'Event logged';
  const safeAttrs = sanitizeAttributes(event.attributes);
  const categoryTag = event.category ? `,category:${sanitizeTagIdentifier(event.category, 'general')}` : '';

  return {
    ddsource: sanitizeTagIdentifier(event.source, 'nodejs'),
    ddtags: `env:${cfg.env},service:${cfg.service}${categoryTag}`,
    hostname: os.hostname() || 'giftghor-server',
    service: cfg.service,
    status: event.level,
    message: safeMessage,
    timestamp: Date.now(),
    ...(safeAttrs ? { attributes: safeAttrs } : {}),
  };
}

export async function flushDatadogLogBuffer(settingsOverride?: DatadogSettingsLike | null): Promise<void> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (logBuffer.length === 0) return;

  const cfg = resolveDatadogConfig(settingsOverride);
  if (!cfg.enabled || !cfg.apiKey) {
    logBuffer = [];
    return;
  }

  if (Date.now() < lastFailureBackoffUntil) {
    return;
  }

  const batch = logBuffer.splice(0, BATCH_FLUSH_SIZE);
  try {
    const res = await axios.post(`https://http-intake.logs.${cfg.site}/api/v2/logs`, batch, {
      timeout: REQUEST_TIMEOUT_MS,
      headers: {
        'DD-API-KEY': cfg.apiKey,
        'Content-Type': 'application/json',
      },
      validateStatus: () => true,
    });
    if (res.status >= 400) {
      lastFailureBackoffUntil = Date.now() + 30_000;
      console.warn(`[Datadog] Logs intake returned HTTP ${res.status}`);
    }
  } catch (err: any) {
    lastFailureBackoffUntil = Date.now() + 30_000;
    console.warn('[Datadog] Logs intake request failed:', err?.message || err);
  }
}

export function queueDatadogLog(
  event: DatadogLogInput,
  settingsOverride?: DatadogSettingsLike | null
): void {
  try {
    const cfg = resolveDatadogConfig(settingsOverride);
    if (!cfg.enabled || !cfg.apiKey) return;

    const entry = buildLogEntry(cfg, event);
    logBuffer.push(entry);
    if (logBuffer.length > MAX_BUFFERED_LOGS) {
      logBuffer = logBuffer.slice(logBuffer.length - MAX_BUFFERED_LOGS);
    }

    if (logBuffer.length >= BATCH_FLUSH_SIZE) {
      void flushDatadogLogBuffer(settingsOverride);
    } else if (!flushTimer) {
      flushTimer = setTimeout(() => {
        void flushDatadogLogBuffer();
      }, FLUSH_INTERVAL_MS);
      flushTimer.unref?.();
    }
  } catch {
    // Non-blocking telemetry must never impact application flow
  }
}

export function sendDatadogMetric(
  metricName: string,
  value: number,
  tags: string[] = [],
  settingsOverride?: DatadogSettingsLike | null,
  metricType: 'count' | 'gauge' = 'count'
): void {
  try {
    const cfg = resolveDatadogConfig(settingsOverride);
    if (!cfg.enabled || !cfg.apiKey) return;
    if (!Number.isFinite(value)) return;
    if (Date.now() < lastFailureBackoffUntil) return;

    const cleanMetric = sanitizeTagIdentifier(metricName, 'giftghor.event').replace(/-/g, '_');
    const nowSec = Math.floor(Date.now() / 1000);
    const sanitizedTags = [
      `env:${cfg.env}`,
      `service:${cfg.service}`,
      ...tags
        .slice(0, 10)
        .map((t) => sanitizePlainTextInput(t, 80).replace(/[^a-zA-Z0-9_.:/-]/g, '_'))
        .filter(Boolean),
    ];

    const payload = {
      series: [
        {
          metric: cleanMetric,
          type: metricType === 'count' ? 1 : 3,
          points: [{ timestamp: nowSec, value }],
          tags: sanitizedTags,
        },
      ],
    };

    void axios
      .post(`https://api.${cfg.site}/api/v2/series`, payload, {
        timeout: REQUEST_TIMEOUT_MS,
        headers: {
          'DD-API-KEY': cfg.apiKey,
          'Content-Type': 'application/json',
        },
        validateStatus: () => true,
      })
      .then((res) => {
        if (res.status >= 400) {
          lastFailureBackoffUntil = Date.now() + 30_000;
        }
      })
      .catch(() => {
        lastFailureBackoffUntil = Date.now() + 30_000;
      });
  } catch {
    // Ignore telemetry failures
  }
}

export async function testDatadogConnection(params: {
  apiKey?: string;
  site?: string;
  service?: string;
  env?: string;
  settings?: DatadogSettingsLike | null;
}): Promise<{
  ok: boolean;
  statusCode?: number;
  latencyMs: number;
  site: DatadogAllowedSite;
  service: string;
  env: string;
  message: string;
}> {
  const start = Date.now();
  if (params.site && !isValidDatadogSite(params.site)) {
    return {
      ok: false,
      statusCode: 400,
      latencyMs: Date.now() - start,
      site: 'datadoghq.com',
      service: 'giftghor-ai',
      env: 'production',
      message: 'অবৈধ Datadog Site নির্বাচন করা হয়েছে। অনুগ্রহ করে অফিশিয়াল Datadog Region বেছে নিন।',
    };
  }

  const cfg = resolveDatadogConfig(params.settings, {
    apiKey: params.apiKey,
    site: params.site,
    service: params.service,
    env: params.env,
    enabled: true,
  });

  if (!cfg.apiKey) {
    return {
      ok: false,
      statusCode: 400,
      latencyMs: Date.now() - start,
      site: cfg.site,
      service: cfg.service,
      env: cfg.env,
      message: 'Datadog API Key দেওয়া হয়নি। অনুগ্রহ করে একটি বৈধ DD_API_KEY দিন।',
    };
  }

  try {
    // Step 1: Validate API key against official Datadog /api/v1/validate endpoint
    const validateRes = await axios.get(`https://api.${cfg.site}/api/v1/validate`, {
      timeout: 7000,
      headers: {
        'DD-API-KEY': cfg.apiKey,
      },
      validateStatus: () => true,
    });

    if (validateRes.status === 403 || validateRes.data?.valid === false) {
      return {
        ok: false,
        statusCode: 403,
        latencyMs: Date.now() - start,
        site: cfg.site,
        service: cfg.service,
        env: cfg.env,
        message: `API Key প্রত্যাখ্যাত হয়েছে (403) — দয়া করে আপনার Datadog Account Region (${cfg.site}) এবং API Key ঠিক আছে কিনা যাচাই করুন।`,
      };
    }

    if (validateRes.status >= 400) {
      return {
        ok: false,
        statusCode: validateRes.status,
        latencyMs: Date.now() - start,
        site: cfg.site,
        service: cfg.service,
        env: cfg.env,
        message: `Datadog API যাচাই করতে পারেনি (HTTP ${validateRes.status})।`,
      };
    }

    // Step 2: Send a verification log & metric directly so the user sees it immediately in Datadog Logs Explorer & Metrics
    const testLog = buildLogEntry(cfg, {
      level: 'info',
      source: 'giftghor-admin',
      category: 'connection_test',
      message: `Gift Ghor AI connected to Datadog (${cfg.site}) successfully`,
      attributes: {
        verifiedBy: 'Admin Panel',
        site: cfg.site,
        service: cfg.service,
        env: cfg.env,
      },
    });

    const [logsRes, metricsRes] = await Promise.all([
      axios.post(`https://http-intake.logs.${cfg.site}/api/v2/logs`, [testLog], {
        timeout: 7000,
        headers: {
          'DD-API-KEY': cfg.apiKey,
          'Content-Type': 'application/json',
        },
        validateStatus: () => true,
      }),
      axios.post(
        `https://api.${cfg.site}/api/v2/series`,
        {
          series: [
            {
              metric: 'giftghor.connection.test',
              type: 3,
              points: [{ timestamp: Math.floor(Date.now() / 1000), value: 1 }],
              tags: [`env:${cfg.env}`, `service:${cfg.service}`, 'source:admin_test'],
            },
          ],
        },
        {
          timeout: 7000,
          headers: {
            'DD-API-KEY': cfg.apiKey,
            'Content-Type': 'application/json',
          },
          validateStatus: () => true,
        }
      ),
    ]);

    const latencyMs = Date.now() - start;
    if (logsRes.status >= 400) {
      return {
        ok: false,
        statusCode: logsRes.status,
        latencyMs,
        site: cfg.site,
        service: cfg.service,
        env: cfg.env,
        message: `API Key বৈধ কিন্তু Logs Intake-এ পাঠানো যায়নি (HTTP ${logsRes.status})।`,
      };
    }

    lastFailureBackoffUntil = 0;
    const metricsOk = metricsRes.status < 400;
    return {
      ok: true,
      statusCode: 202,
      latencyMs,
      site: cfg.site,
      service: cfg.service,
      env: cfg.env,
      message: `Datadog সংযুক্ত! (${cfg.site} • ${latencyMs}ms • Logs ${logsRes.status} & Metrics ${metricsOk ? 'OK' : metricsRes.status}) — এখন Datadog Logs Explorer-এ ইভেন্ট দেখতে পাবেন।`,
    };
  } catch (err: any) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      site: cfg.site,
      service: cfg.service,
      env: cfg.env,
      message: `Datadog-এর সাথে সংযোগ ব্যর্থ হয়েছে: ${err?.message || 'Network timeout'}`,
    };
  }
}
