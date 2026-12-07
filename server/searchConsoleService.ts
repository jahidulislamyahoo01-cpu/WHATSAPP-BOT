import fs from 'fs';
import path from 'path';
import { searchconsole, auth } from '@googleapis/searchconsole';

let cachedSearchData: string = '';
let lastFetchTime: number = 0;

interface DiscoveredSite {
  siteUrl: string;
  permissionLevel?: string;
}

export async function fetchSearchConsoleData(forceRefresh = false): Promise<string> {
  // Cache for 15 minutes (900000 ms) unless force-refreshed
  if (!forceRefresh && cachedSearchData && Date.now() - lastFetchTime < 900000) {
    return cachedSearchData;
  }

  try {
    let authClient: any = null;
    const credentialsPath = path.join(process.cwd(), 'ga-credentials.json');

    const scopes = [
      'https://www.googleapis.com/auth/webmasters.readonly',
      'https://www.googleapis.com/auth/webmasters',
    ];

    if (process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON) {
      try {
        const creds = JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON);
        authClient = new auth.GoogleAuth({
          credentials: {
            client_email: creds.client_email,
            private_key: creds.private_key.replace(/\\n/g, '\n'),
          },
          scopes,
        });
      } catch (e) {
        console.error('[SearchConsole] Failed to parse GOOGLE_APPLICATION_CREDENTIALS_JSON', e);
        return 'Search Console configuration error (Invalid JSON).';
      }
    } else if (fs.existsSync(credentialsPath)) {
      authClient = new auth.GoogleAuth({
        keyFilename: credentialsPath,
        scopes,
      });
    } else {
      console.warn('[SearchConsole] Credentials missing. Skipping Search Console data.');
      return '';
    }

    const sc = searchconsole({ version: 'v1', auth: authClient });

    // Step 1: Discover ALL verified/accessible properties (never stop at a single site!)
    const discoveredMap = new Map<string, DiscoveredSite>();

    try {
      const sitesRes = await sc.sites.list({});
      const siteEntries = sitesRes.data.siteEntry || [];
      for (const entry of siteEntries) {
        const url = String(entry.siteUrl || '').trim();
        if (!url) continue;
        if (entry.permissionLevel === 'siteUnverifiedUser') continue;
        discoveredMap.set(url, {
          siteUrl: url,
          permissionLevel: entry.permissionLevel || undefined,
        });
      }
    } catch (siteErr: any) {
      console.warn('[SearchConsole] Could not list sites automatically:', siteErr?.message || siteErr);
    }

    // Merge optional comma-separated GSC_SITE_URL env entries without discarding auto-discovered sites
    if (process.env.GSC_SITE_URL) {
      const envSites = process.env.GSC_SITE_URL.split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const s of envSites) {
        if (!discoveredMap.has(s)) {
          discoveredMap.set(s, { siteUrl: s, permissionLevel: 'env_configured' });
        }
      }
    }

    // Fallback candidates only if nothing was discovered or configured
    const sitesToQuery: DiscoveredSite[] =
      discoveredMap.size > 0
        ? Array.from(discoveredMap.values())
        : [
            { siteUrl: 'sc-domain:giftghorbd.com' },
            { siteUrl: 'https://giftghorbd.com/' },
          ];

    console.log(
      `[SearchConsole] Checking ${sitesToQuery.length} property/properties:`,
      sitesToQuery.map((s) => `${s.siteUrl} (${s.permissionLevel || 'fallback'})`).join(', ')
    );

    const endDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Step 2: Query ALL properties in parallel
    const propertyReports = await Promise.all(
      sitesToQuery.map(async (site) => {
        try {
          const [queryRes, pagesRes, totalsRes] = await Promise.all([
            sc.searchanalytics.query({
              siteUrl: site.siteUrl,
              requestBody: {
                startDate,
                endDate,
                dimensions: ['query'],
                rowLimit: 15,
              },
            }),
            sc.searchanalytics
              .query({
                siteUrl: site.siteUrl,
                requestBody: {
                  startDate,
                  endDate,
                  dimensions: ['page'],
                  rowLimit: 10,
                },
              })
              .catch(() => null),
            sc.searchanalytics
              .query({
                siteUrl: site.siteUrl,
                requestBody: {
                  startDate,
                  endDate,
                },
              })
              .catch(() => null),
          ]);

          return {
            ok: true as const,
            siteUrl: site.siteUrl,
            permissionLevel: site.permissionLevel || 'verified',
            queryRows: queryRes.data?.rows || [],
            pageRows: pagesRes?.data?.rows || [],
            totalRow: totalsRes?.data?.rows?.[0] || null,
          };
        } catch (err: any) {
          console.warn(`[SearchConsole] Query failed for ${site.siteUrl}: ${err?.message || err}`);
          return {
            ok: false as const,
            siteUrl: site.siteUrl,
            permissionLevel: site.permissionLevel || 'unknown',
            error: String(err?.message || err).slice(0, 140),
          };
        }
      })
    );

    const activeReports = propertyReports.filter((r) => r.ok);

    if (activeReports.length === 0) {
      console.warn('[SearchConsole] Could not retrieve search data for any site property.');
      return 'Google Search Console: Data currently unavailable or permission not yet active.';
    }

    // Format unified multi-property output
    let reportStr = `=== Google Search Console (Organic Search & SEO — ${activeReports.length} Connected ${
      activeReports.length === 1 ? 'Property' : 'Properties'
    }) ===\n`;
    reportStr += `Period: ${startDate} to ${endDate} (Last ~28 Days)\n`;
    reportStr += `Connected Properties:\n`;
    activeReports.forEach((rep, idx) => {
      const totalClicks = rep.totalRow?.clicks ?? rep.queryRows.reduce((s: number, r: any) => s + (r.clicks || 0), 0);
      const totalImpressions =
        rep.totalRow?.impressions ?? rep.queryRows.reduce((s: number, r: any) => s + (r.impressions || 0), 0);
      reportStr += `  ${idx + 1}. ${rep.siteUrl} (${rep.permissionLevel}) — ${totalClicks} total clicks, ${totalImpressions} total impressions\n`;
    });

    activeReports.forEach((rep, idx) => {
      reportStr += `\n------------------------------------------------------------\n`;
      reportStr += `PROPERTY #${idx + 1}: ${rep.siteUrl}\n`;

      if (rep.totalRow) {
        const ctr = ((rep.totalRow.ctr || 0) * 100).toFixed(2);
        const pos = (rep.totalRow.position || 0).toFixed(1);
        reportStr += `Overall (28d): ${rep.totalRow.clicks || 0} clicks, ${rep.totalRow.impressions || 0} impressions, Avg CTR: ${ctr}%, Avg Position: #${pos}\n`;
      }

      reportStr += `\n--- Top 15 Search Queries for ${rep.siteUrl} ---\n`;
      if (rep.queryRows.length > 0) {
        rep.queryRows.forEach((row: any) => {
          const keyword = row.keys?.[0] || 'Unknown';
          const clicks = row.clicks || 0;
          const impressions = row.impressions || 0;
          const ctr = ((row.ctr || 0) * 100).toFixed(1);
          const position = (row.position || 0).toFixed(1);
          reportStr += `- "${keyword}": ${clicks} clicks, ${impressions} impressions (CTR: ${ctr}%, Avg Rank: #${position})\n`;
        });
      } else {
        reportStr += `No search query traffic recorded for ${rep.siteUrl} in this period.\n`;
      }

      reportStr += `\n--- Top 10 Google Search Landing Pages for ${rep.siteUrl} ---\n`;
      if (rep.pageRows.length > 0) {
        rep.pageRows.forEach((row: any) => {
          const page = row.keys?.[0] || 'Unknown';
          const clicks = row.clicks || 0;
          const impressions = row.impressions || 0;
          const ctr = ((row.ctr || 0) * 100).toFixed(1);
          const position = (row.position || 0).toFixed(1);
          reportStr += `- ${page}: ${clicks} clicks, ${impressions} impressions (CTR: ${ctr}%, Avg Rank: #${position})\n`;
        });
      } else {
        reportStr += `No landing page data recorded for ${rep.siteUrl} in this period.\n`;
      }
    });

    const failedReports = propertyReports.filter((r) => !r.ok);
    if (failedReports.length > 0 && discoveredMap.size > 0) {
      reportStr += `\n--- Properties Needing Attention ---\n`;
      failedReports.forEach((f) => {
        if (!f.ok) {
          reportStr += `- ${f.siteUrl}: ${f.error}\n`;
        }
      });
    }

    cachedSearchData = reportStr;
    lastFetchTime = Date.now();
    console.log(
      `[SearchConsole] Successfully fetched GSC data for ${activeReports.length} properties: ${activeReports
        .map((r) => r.siteUrl)
        .join(', ')}`
    );

    return cachedSearchData;
  } catch (error: any) {
    console.error('[SearchConsole] Error fetching data:', error?.message || error);
    return cachedSearchData || `Search Console Error: ${error?.message || error}`;
  }
}
