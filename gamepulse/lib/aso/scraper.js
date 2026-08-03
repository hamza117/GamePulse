import gplay from 'google-play-scraper';

/**
 * Clean HTML markup from string
 */
export function cleanHtml(text) {
  if (!text) return '';
  return text.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

export function deduplicateScreenshots(screenshots) {
  if (!Array.isArray(screenshots)) return [];
  const seen = new Set();
  return screenshots.filter(url => {
    if (!url || typeof url !== 'string') return false;
    const cleanUrl = url.trim();
    if (seen.has(cleanUrl)) return false;
    seen.add(cleanUrl);
    return true;
  });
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
 * Extract top search phrase candidates from title and summary
 */
function extractSearchPhrases(title, summary) {
  const combined = `${title || ''} ${summary || ''}`.toLowerCase();
  const words = combined.match(/\b[a-z]{3,}\b/g) || [];
  const stopWords = new Set(['the','and','for','with','app','game','games','play','new','get','free','make','your','from','can','you','out','off','run','find','way']);
  const cleanWords = words.filter(w => !stopWords.has(w));
  
  const phrases = [];
  // Take 2-word phrases
  for (let i = 0; i < cleanWords.length - 1; i++) {
    phrases.push(`${cleanWords[i]} ${cleanWords[i+1]}`);
  }
  // If title has clean words, take first 3 clean words as a targeted search phrase
  if (cleanWords.length >= 2) {
    phrases.unshift(cleanWords.slice(0, 3).join(' '));
  }
  return Array.from(new Set(phrases)).slice(0, 3);
}

/**
 * Fetch complete Play Store metadata, reviews, and niche competitors
 */
export async function scrapeAppAuditData(packageInput) {
  const appId = extractPackageId(packageInput);
  if (!appId) {
    throw new Error('Invalid Google Play package ID or URL');
  }

  // Step 1: Fetch target app metadata and reviews
  const [appData, reviewsData] = await Promise.all([
    gplay.app({ appId }).catch(() => null),
    gplay.reviews({ appId, sort: gplay.sort.HELPFULNESS, num: 40 }).catch(() => ({ data: [] }))
  ]);

  if (!appData) {
    throw new Error(`Google Play store listing not found for package: "${appId}"`);
  }

  const rawReviews = Array.isArray(reviewsData) ? reviewsData : (reviewsData.data || []);
  const cleanTitle = cleanHtml(appData.title || '');
  const cleanSummary = cleanHtml(appData.summary || '');
  const cleanDescription = cleanHtml(appData.description || '');

  // Step 2: Extract search phrases and fetch candidates from similar + multi-query search
  const searchPhrases = extractSearchPhrases(cleanTitle, cleanSummary);
  
  const searchPromises = searchPhrases.map(phrase =>
    gplay.search({ term: phrase, num: 10 }).catch(() => [])
  );
  
  const [similarData, ...searchResults] = await Promise.all([
    gplay.similar({ appId }).catch(() => []),
    ...searchPromises
  ]);

  // Combine and deduplicate candidates
  const candidateMap = new Map();
  
  [...(similarData || []), ...searchResults.flat()].forEach(c => {
    if (c && c.appId && c.appId !== appId && c.developer !== appData.developer) {
      if (!candidateMap.has(c.appId)) {
        candidateMap.set(c.appId, c);
      }
    }
  });

  const candidateList = Array.from(candidateMap.values()).slice(0, 15);

  // Step 3: Fetch full details for top candidate apps in parallel
  const detailedCandidates = await Promise.all(
    candidateList.map(async (c) => {
      try {
        const fullDetails = await gplay.app({ appId: c.appId }).catch(() => null);
        if (fullDetails) {
          return {
            appId: fullDetails.appId,
            title: cleanHtml(fullDetails.title || ''),
            summary: cleanHtml(fullDetails.summary || ''),
            description: cleanHtml(fullDetails.description || ''),
            icon: fullDetails.icon || '',
            screenshots: deduplicateScreenshots(fullDetails.screenshots || []),
            score: typeof fullDetails.score === 'number' ? fullDetails.score : (c.score || null),
            developer: fullDetails.developer || c.developer || 'Data unavailable',
            developerId: fullDetails.developerId || c.developerId || null,
            installs: fullDetails.installs || c.installs || 'Data unavailable',
            minInstalls: fullDetails.minInstalls || c.minInstalls || null,
            genre: fullDetails.genre || c.genre || null,
            genreId: fullDetails.genreId || c.genreId || null,
            contentRating: fullDetails.contentRating || c.contentRating || null,
            free: fullDetails.free != null ? Boolean(fullDetails.free) : true
          };
        }
      } catch {
        // Fallback to basic search result object
      }
      return {
        appId: c.appId,
        title: cleanHtml(c.title || ''),
        summary: cleanHtml(c.summary || ''),
        description: cleanHtml(c.description || ''),
        icon: c.icon || '',
        screenshots: c.screenshots || [],
        score: typeof c.score === 'number' ? c.score : null,
        developer: c.developer || 'Data unavailable',
        developerId: c.developerId || null,
        installs: c.installs || 'Data unavailable',
        minInstalls: c.minInstalls || null,
        genre: c.genre || null,
        genreId: c.genreId || null,
        contentRating: c.contentRating || null,
        free: c.free != null ? Boolean(c.free) : true
      };
    })
  );

  return {
    appId: appData.appId,
    title: cleanTitle,
    rawTitle: appData.title || '',
    summary: cleanSummary,
    description: cleanDescription,
    rawDescription: appData.description || '',
    icon: appData.icon || '',
    headerImage: appData.headerImage || '',
    screenshots: deduplicateScreenshots(appData.screenshots || []),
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
    similarApps: detailedCandidates
  };
}

