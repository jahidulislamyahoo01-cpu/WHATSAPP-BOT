let cachedFbData: string = '';
let lastFetchTime: number = 0;

export async function fetchFacebookInsights(adminSettings?: any): Promise<string> {
  // Cache for 1 hour
  if (cachedFbData && Date.now() - lastFetchTime < 3600000) {
    return cachedFbData;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    // Prefer up-to-date Admin DB settings before ENV fallbacks
    const pageId = adminSettings?.facebookPageId || process.env.FACEBOOK_PAGE_ID;
    const accessToken = adminSettings?.facebookAccessToken || process.env.FACEBOOK_ACCESS_TOKEN;

    if (!pageId || !accessToken) {
      console.warn('[Facebook] Credentials missing. Skipping Facebook Insights.');
      return 'Facebook Insights currently unavailable (No Access Token).';
    }

    // Fetch basic page summary + valid v22.0 Page Insights metrics in parallel
    // Note: Meta deprecated page_impressions_unique & page_engaged_users in newer Graph API versions.
    const pageUrl = `https://graph.facebook.com/v22.0/${encodeURIComponent(pageId)}?fields=name,fan_count,followers_count&access_token=${encodeURIComponent(accessToken)}`;
    const insightsUrl = `https://graph.facebook.com/v22.0/${encodeURIComponent(pageId)}/insights?metric=page_media_view,page_post_engagements,page_views_total,page_follows&period=day&date_preset=last_30d&access_token=${encodeURIComponent(accessToken)}`;

    const [pageRes, insightsRes] = await Promise.all([
      fetch(pageUrl, { signal: controller.signal }),
      fetch(insightsUrl, { signal: controller.signal }),
    ]);

    const pageInfo = (await pageRes.json()) as any;
    const data = (await insightsRes.json()) as any;

    if (data.error && pageInfo.error) {
      console.error('[Facebook] API Error:', data.error.message);
      return `Facebook Error: ${data.error.message}`;
    }

    const pageName = pageInfo?.name || 'Facebook Page';
    const fanCount = typeof pageInfo?.fan_count === 'number' ? pageInfo.fan_count : null;
    const followersCount = typeof pageInfo?.followers_count === 'number' ? pageInfo.followers_count : null;

    let reportStr = `=== Facebook Page Insights (${pageName} - Last 30 Days) ===\n\n`;
    if (followersCount !== null || fanCount !== null) {
      reportStr += `* Page Followers: ${followersCount ?? fanCount ?? 0} | Page Likes: ${fanCount ?? 0}\n`;
    }

    const metrics = Array.isArray(data?.data) ? data.data : [];

    const extractTotal = (metricName: string) => {
      const metric = metrics.find((m: any) => m.name === metricName);
      if (!metric || !Array.isArray(metric.values)) return 0;
      return metric.values.reduce((sum: number, val: any) => {
        if (typeof val.value === 'number') return sum + val.value;
        return sum;
      }, 0);
    };

    const totalViews = extractTotal('page_media_view');
    const totalEngagement = extractTotal('page_post_engagements');
    const totalPageViews = extractTotal('page_views_total');

    reportStr += `* Media Views (30d): ${totalViews}\n`;
    reportStr += `* Post Engagements (30d): ${totalEngagement}\n`;
    reportStr += `* Page Views (30d): ${totalPageViews}\n`;
    if (metrics.length === 0) {
      reportStr += `\nNote: Detailed daily Meta insights breakdown populates automatically once sufficient 30-day page activity/followers threshold is reached.\n`;
    } else {
      reportStr += `\nThese metrics represent the 30-day aggregated performance of the Facebook page.\n`;
    }

    cachedFbData = reportStr;
    lastFetchTime = Date.now();
    console.log('[Facebook] Successfully fetched Facebook insights');
    return cachedFbData;

  } catch (error: any) {
    console.error('[Facebook] Error fetching data:', error?.message || error);
    return cachedFbData || `Facebook Insights Error: ${error?.message || error}`;
  } finally {
    clearTimeout(timeoutId);
  }
}
