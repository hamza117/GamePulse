import gplay from 'google-play-scraper';

/**
 * Clean HTML markup from string
 */
export function cleanHtml(text) {
  if (!text) return '';
  return text.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Extract clean package ID from user input (URL or package string)
 */
export function extractPackageId(input) {
  if (!input) return '';
  const trimmed = input.trim();
  if (trimmed.includes('id=')) {
    try {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
      const idParam = url.searchParams.get('id');
      if (idParam) return idParam.trim();
    } catch {
      // Fallback regex
      const match = trimmed.match(/id=([a-zA-Z0-9_.]+)/);
      if (match && match[1]) return match[1];
    }
  }
  return trimmed;
}

/**
 * Fetch complete Play Store metadata, reviews, and similar apps
 */
export async function scrapeAppAuditData(packageInput) {
  const appId = extractPackageId(packageInput);
  if (!appId) {
    throw new Error('Invalid Google Play package ID or URL');
  }

  // Execute requests in parallel with error handling
  const [appData, reviewsData, similarData] = await Promise.all([
    gplay.app({ appId }).catch(() => null),
    gplay.reviews({ appId, sort: gplay.sort.HELPFULNESS, num: 40 }).catch(() => ({ data: [] })),
    gplay.similar({ appId }).catch(() => [])
  ]);

  if (!appData) {
    throw new Error(`Google Play store listing not found for package: "${appId}"`);
  }

  const rawReviews = Array.isArray(reviewsData) ? reviewsData : (reviewsData.data || []);

  return {
    appId: appData.appId,
    title: cleanHtml(appData.title || ''),
    rawTitle: appData.title || '',
    summary: cleanHtml(appData.summary || ''),
    description: cleanHtml(appData.description || ''),
    rawDescription: appData.description || '',
    icon: appData.icon || '',
    headerImage: appData.headerImage || '',
    screenshots: appData.screenshots || [],
    video: appData.video || null,
    score: typeof appData.score === 'number' ? appData.score : null,
    ratings: typeof appData.ratings === 'number' ? appData.ratings : null,
    reviewsCount: typeof appData.reviews === 'number' ? appData.reviews : null,
    installs: appData.installs || 'Data unavailable',
    minInstalls: appData.minInstalls || null,
    maxInstalls: appData.maxInstalls || null,
    price: appData.price || 0,
    free: Boolean(appData.free),
    developer: appData.developer || 'Data unavailable',
    developerId: appData.developerId || null,
    developerEmail: appData.developerEmail || null,
    developerWebsite: appData.developerWebsite || null,
    genre: appData.genre || 'Data unavailable',
    genreId: appData.genreId || null,
    contentRating: appData.contentRating || 'Data unavailable',
    released: appData.released || null,
    updated: appData.updated ? new Date(appData.updated).toISOString() : null,
    version: appData.version || 'Data unavailable',
    url: appData.url || `https://play.google.com/store/apps/details?id=${appId}`,
    reviews: rawReviews.map(r => ({
      id: r.id || '',
      userName: r.userName || 'Anonymous',
      score: r.score || 0,
      text: cleanHtml(r.text || ''),
      date: r.date || null
    })),
    similarApps: similarData.map(s => ({
      appId: s.appId,
      title: cleanHtml(s.title || ''),
      summary: cleanHtml(s.summary || ''),
      description: cleanHtml(s.description || ''),
      icon: s.icon || '',
      screenshots: s.screenshots || [],
      score: typeof s.score === 'number' ? s.score : null,
      developer: s.developer || 'Data unavailable',
      developerId: s.developerId || null,
      installs: s.installs || 'Data unavailable',
      minInstalls: s.minInstalls || null,
      genre: s.genre || null,
      genreId: s.genreId || null,
      contentRating: s.contentRating || null,
      free: s.free != null ? Boolean(s.free) : null
    }))
  };
}
