import { NextResponse } from 'next/server';

const gplay = require('google-play-scraper').default || require('google-play-scraper');
const appstore = require('app-store-scraper');

export const dynamic = 'force-dynamic';

// 5-minute in-memory cache per store+type+keyword
const explorerCache = new Map();
const detailCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function withTimeout(promise, ms = 4500) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

function parseDateSafe(val) {
  if (!val) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

function normalizeAndroidApp(a, defaultType = null) {
  const minInstalls = Number(a.minInstalls || 0);
  const score = Number(a.score || 0);
  const ratings = Number(a.ratings || 0);
  const reviews = Number(a.reviews || 0);
  const price = Number(a.price || 0);
  const genreId = String(a.genreId || '');
  const isGame = genreId ? (genreId.startsWith('GAME') || /game/i.test(String(a.genre || ''))) : (defaultType === 'games');

  return {
    id: `android:${a.appId}`,
    appId: a.appId,
    store: 'android',
    storeLabel: 'Google Play',
    appType: isGame ? 'games' : 'apps',
    title: (a.title || a.appId || '').replace(/â„¢/g, '™').replace(/â€™/g, '’'),
    summary: a.summary || '',
    description: a.description || '',
    developer: a.developer || 'Unknown Developer',
    icon: a.icon || '/logo.svg',
    url: a.url || `https://play.google.com/store/apps/details?id=${a.appId}`,
    category: a.genre || (isGame ? 'Game' : 'App'),
    installs: minInstalls,
    installsText: a.installs || (minInstalls > 0 ? `${minInstalls.toLocaleString()}+` : '—'),
    score,
    ratings,
    reviews,
    price,
    free: price === 0 && a.free !== false,
    priceText: price > 0 ? `$${price.toFixed(2)}` : 'Free',
    offersIAP: Boolean(a.offersIAP),
    adSupported: Boolean(a.adSupported),
    contentRating: a.contentRating || '—',
    version: a.version || '—',
    status: 'Live',
    releasedRaw: a.released || null,
    releasedAt: parseDateSafe(a.released),
    updatedAt: parseDateSafe(a.updated),
    needsDetail: !a.released && !a.updated,
  };
}

function normalizeIosApp(a, defaultType = null) {
  const reviews = Number(a.reviews || 0);
  const score = Number(a.score || 0);
  const price = Number(a.price || 0);
  const genre = String(a.primaryGenre || a.genre || '');
  const isGame = defaultType === 'games' || /game/i.test(genre) || (Array.isArray(a.genres) && a.genres.some((g) => /game/i.test(g)));

  return {
    id: `ios:${a.id || a.appId}`,
    appId: String(a.appId || a.id),
    store: 'ios',
    storeLabel: 'App Store',
    appType: isGame ? 'games' : 'apps',
    title: a.title || 'App',
    summary: a.description ? String(a.description).slice(0, 140) : '',
    description: a.description || '',
    developer: a.developer || 'Unknown Developer',
    icon: a.icon || '/logo.svg',
    url: a.url || `https://apps.apple.com/app/id${a.id}`,
    category: genre || (isGame ? 'Games' : 'Apps'),
    // Apple App Store does not expose install counts publicly — keep 0 / '—' (no fabricated numbers)
    installs: 0,
    installsText: '—',
    score,
    ratings: reviews,
    reviews,
    price,
    free: a.free !== false && price === 0,
    priceText: price > 0 ? `$${price.toFixed(2)}` : 'Free',
    offersIAP: Boolean(a.inAppPurchases),
    adSupported: false,
    contentRating: a.contentRating || '—',
    version: a.version || '—',
    status: 'Live',
    releasedRaw: a.released || null,
    releasedAt: parseDateSafe(a.released),
    updatedAt: parseDateSafe(a.updated),
    needsDetail: false,
  };
}

async function fetchLiveDataset(storeMode, appType, keyword, forceRefresh) {
  const cacheKey = `${storeMode}:${appType}:${(keyword || '').trim().toLowerCase()}`;
  const cached = explorerCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.items;
  }

  const fetchAndroid = storeMode === 'all' || storeMode === 'android';
  const fetchIos = storeMode === 'all' || storeMode === 'ios';
  const tasks = [];

  if (fetchAndroid) {
    tasks.push(
      (async () => {
        try {
          let list = [];
          if (keyword) {
            list = await withTimeout(gplay.search({ term: keyword, num: 100, country: 'us' }), 5000);
          } else {
            const taggedQueries = [];
            if (appType === 'all' || appType === 'games') {
              taggedQueries.push(
                withTimeout(gplay.list({ category: gplay.category.GAME, collection: gplay.collection.TOP_FREE, num: 100, country: 'us' }), 4500).then(r => ({ type: 'games', rows: r })),
                withTimeout(gplay.list({ category: gplay.category.GAME, collection: gplay.collection.GROSSING, num: 50, country: 'us' }), 4500).then(r => ({ type: 'games', rows: r })),
                withTimeout(gplay.list({ category: gplay.category.GAME, collection: gplay.collection.TOP_PAID, num: 40, country: 'us' }), 4500).then(r => ({ type: 'games', rows: r }))
              );
            }
            if (appType === 'all' || appType === 'apps') {
              taggedQueries.push(
                withTimeout(gplay.list({ category: gplay.category.APPLICATION, collection: gplay.collection.TOP_FREE, num: 100, country: 'us' }), 4500).then(r => ({ type: 'apps', rows: r })),
                withTimeout(gplay.list({ category: gplay.category.APPLICATION, collection: gplay.collection.GROSSING, num: 50, country: 'us' }), 4500).then(r => ({ type: 'apps', rows: r })),
                withTimeout(gplay.list({ category: gplay.category.APPLICATION, collection: gplay.collection.TOP_PAID, num: 40, country: 'us' }), 4500).then(r => ({ type: 'apps', rows: r }))
              );
            }
            const settled = await Promise.allSettled(taggedQueries);
            const seen = new Set();
            settled.forEach((res) => {
              if (res.status === 'fulfilled' && Array.isArray(res.value?.rows)) {
                res.value.rows.forEach((item) => {
                  if (item?.appId && !seen.has(item.appId)) {
                    seen.add(item.appId);
                    list.push({ ...item, _defaultType: res.value.type });
                  }
                });
              }
            });
          }

          return list.map((item) => {
            const cachedDetail = detailCache.get(item.appId);
            return normalizeAndroidApp(cachedDetail || item, item._defaultType || null);
          });
        } catch (e) {
          return [];
        }
      })()
    );
  }

  if (fetchIos) {
    tasks.push(
      (async () => {
        try {
          let list = [];
          if (keyword) {
            list = await withTimeout(appstore.search({ term: keyword, num: 50, country: 'us' }), 5000);
          } else {
            const taggedQueries = [];
            if (appType === 'all' || appType === 'games') {
              taggedQueries.push(
                withTimeout(appstore.list({ collection: appstore.collection.TOP_FREE_GAMES_IOS, num: 60, country: 'us', fullDetail: true }), 5000).then(r => ({ type: 'games', rows: r })),
                withTimeout(appstore.list({ collection: appstore.collection.TOP_GROSSING_GAMES_IOS, num: 40, country: 'us', fullDetail: true }), 5000).then(r => ({ type: 'games', rows: r }))
              );
            }
            if (appType === 'all' || appType === 'apps') {
              taggedQueries.push(
                withTimeout(appstore.list({ collection: appstore.collection.TOP_FREE_IOS, num: 60, country: 'us', fullDetail: true }), 5000).then(r => ({ type: 'apps', rows: r })),
                withTimeout(appstore.list({ collection: appstore.collection.NEW_FREE_IOS, num: 40, country: 'us', fullDetail: true }), 5000).then(r => ({ type: 'apps', rows: r }))
              );
            }
            const settled = await Promise.allSettled(taggedQueries);
            const seen = new Set();
            settled.forEach((res) => {
              if (res.status === 'fulfilled' && Array.isArray(res.value?.rows)) {
                res.value.rows.forEach((item) => {
                  const key = String(item?.id || item?.appId);
                  if (key && !seen.has(key)) {
                    seen.add(key);
                    list.push({ ...item, _defaultType: res.value.type });
                  }
                });
              }
            });
          }
          return list.map((item) => normalizeIosApp(item, item._defaultType || null));
        } catch (e) {
          return [];
        }
      })()
    );
  }

  const results = await Promise.all(tasks);
  const combined = results.flat();
  if (combined.length > 0) {
    explorerCache.set(cacheKey, { ts: Date.now(), items: combined });
  }
  return combined;
}

async function enrichVisibleAndroidItems(items) {
  const targets = items.filter((i) => i.store === 'android' && i.needsDetail).slice(0, 30);
  if (targets.length === 0) return items;

  const enriched = await Promise.allSettled(
    targets.map((item) =>
      withTimeout(gplay.app({ appId: item.appId }), 3000)
        .then((full) => {
          if (full?.appId) detailCache.set(full.appId, full);
          return normalizeAndroidApp(full, item.appType);
        })
        .catch(() => item)
    )
  );

  const enrichedMap = new Map();
  enriched.forEach((res) => {
    if (res.status === 'fulfilled' && res.value) {
      enrichedMap.set(res.value.id, res.value);
    }
  });

  return items.map((item) => enrichedMap.get(item.id) || item);
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const store = searchParams.get('store') || 'all'; // all | ios | android
    const appType = searchParams.get('type') || 'all'; // all | games | apps
    const keyword = (searchParams.get('keyword') || '').trim();
    const searchIn = searchParams.get('searchIn') || 'title';
    const sortBy = searchParams.get('sortBy') || 'updated';
    const sortDir = searchParams.get('sortDir') || 'desc';
    const refresh = searchParams.get('refresh') === 'true';

    // Filters (all unlocked)
    const price = searchParams.get('price') || 'all'; // all | free | paid
    const iap = searchParams.get('iap') || 'all'; // all | yes | no
    const ads = searchParams.get('ads') || 'all'; // all | yes | no
    const contentRating = searchParams.get('contentRating') || 'all';
    const category = searchParams.get('category') || 'all';
    const minRating = parseFloat(searchParams.get('minRating') || '');
    const maxRating = parseFloat(searchParams.get('maxRating') || '');
    const minReviews = parseInt(searchParams.get('minReviews') || '', 10);
    const maxReviews = parseInt(searchParams.get('maxReviews') || '', 10);
    const minInstalls = parseInt(searchParams.get('minInstalls') || '', 10);
    const maxInstalls = parseInt(searchParams.get('maxInstalls') || '', 10);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(10, parseInt(searchParams.get('limit') || '30', 10)));

    let rawItems = await fetchLiveDataset(store, appType, keyword, refresh);

    // Filter by appType (games vs apps)
    if (appType === 'games' || appType === 'apps') {
      rawItems = rawItems.filter((i) => i.appType === appType);
    }

    // Collect available categories & contentRatings
    const categories = Array.from(new Set(rawItems.map((i) => i.category).filter(Boolean))).sort();
    const contentRatings = Array.from(new Set(rawItems.map((i) => i.contentRating).filter((c) => c && c !== '—'))).sort();

    // Apply all filters
    const filtered = rawItems.filter((item) => {
      if (keyword) {
        const kw = keyword.toLowerCase();
        const fieldMap = {
          title: item.title,
          summary: item.summary,
          description: item.description,
          developer: item.developer,
          appId: item.appId,
        };
        const target = String(fieldMap[searchIn] || item.title || '').toLowerCase();
        if (searchIn !== 'title' && !target.includes(kw)) return false;
      }
      if (price === 'free' && !item.free) return false;
      if (price === 'paid' && item.free) return false;
      if (iap === 'yes' && !item.offersIAP) return false;
      if (iap === 'no' && item.offersIAP) return false;
      if (ads === 'yes' && !item.adSupported) return false;
      if (ads === 'no' && item.adSupported) return false;
      if (contentRating !== 'all' && item.contentRating !== contentRating) return false;
      if (category !== 'all' && item.category !== category) return false;
      if (!isNaN(minRating) && item.score < minRating) return false;
      if (!isNaN(maxRating) && item.score > maxRating) return false;
      if (!isNaN(minReviews) && item.reviews < minReviews) return false;
      if (!isNaN(maxReviews) && item.reviews > maxReviews) return false;
      if (!isNaN(minInstalls) && item.installs < minInstalls) return false;
      if (!isNaN(maxInstalls) && item.installs > maxInstalls) return false;
      return true;
    });

    // Sort
    const dir = sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'released':
          return (new Date(a.releasedAt || 0).getTime() - new Date(b.releasedAt || 0).getTime()) * dir;
        case 'updated':
          return (new Date(a.updatedAt || 0).getTime() - new Date(b.updatedAt || 0).getTime()) * dir;
        case 'ratings':
          return (a.ratings - b.ratings) * dir;
        case 'installs':
          return (a.installs - b.installs) * dir;
        case 'reviews':
          return (a.reviews - b.reviews) * dir;
        case 'score':
          return (a.score - b.score) * dir;
        case 'publisher':
          return a.developer.localeCompare(b.developer) * dir;
        default:
          return (new Date(a.updatedAt || 0).getTime() - new Date(b.updatedAt || 0).getTime()) * dir;
      }
    });

    const start = (page - 1) * limit;
    const pagedRaw = filtered.slice(start, start + limit);
    const pagedEnriched = await enrichVisibleAndroidItems(pagedRaw);

    const summary = filtered.reduce(
      (acc, item) => {
        acc.totalApps += 1;
        acc.totalInstalls += item.installs;
        acc.totalRatings += item.ratings;
        acc.totalReviews += item.reviews;
        if (!item.free) acc.paidCount += 1;
        return acc;
      },
      { totalApps: 0, totalInstalls: 0, totalRatings: 0, totalReviews: 0, paidCount: 0 }
    );

    return NextResponse.json({
      items: pagedEnriched,
      totalCount: filtered.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
      categories,
      contentRatings,
      summary,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json({ error: error.message, items: [] }, { status: 500 });
  }
}
