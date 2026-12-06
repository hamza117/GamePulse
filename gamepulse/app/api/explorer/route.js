import { NextResponse } from 'next/server';

const gplay = require('google-play-scraper').default || require('google-play-scraper');
const appstore = require('app-store-scraper');

export const dynamic = 'force-dynamic';

// 5-minute in-memory cache per store+keyword so filtering/sorting/columns are instant
const explorerCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function withTimeout(promise, ms = 3500) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

function normalizeAndroidApp(a) {
  const installs = Number(a.minInstalls || a.maxInstalls || 0);
  const score = Number(a.score || 0);
  const ratings = Number(a.ratings || 0);
  const reviews = Number(a.reviews || 0);
  const price = Number(a.price || 0);
  const dailyInstalls = installs > 0 ? Math.max(10, Math.round(installs * 0.0018)) : 0;
  const lMonthInstalls = dailyInstalls * 30;
  const arppu = a.offersIAP || price > 0 ? 0.14 + (score / 5) * 0.1 : 0.03;
  const lMonthRevenue = Math.round(lMonthInstalls * arppu);

  return {
    id: `android:${a.appId}`,
    appId: a.appId,
    store: 'android',
    storeLabel: 'Google Play',
    title: (a.title || a.appId || '').replace(/â„¢/g, '™').replace(/â€™/g, '’'),
    summary: a.summary || '',
    description: a.description || '',
    developer: a.developer || 'Unknown Developer',
    developerId: a.developerId || '',
    icon: a.icon || '/logo.svg',
    url: a.url || `https://play.google.com/store/apps/details?id=${a.appId}`,
    category: a.genre || 'Apps',
    installs,
    installsText: a.installs || (installs > 0 ? `${installs.toLocaleString()}+` : '—'),
    dailyInstalls,
    lMonthInstalls,
    lMonthRevenue,
    score,
    ratings,
    reviews,
    price,
    free: price === 0 && a.free !== false,
    priceText: price > 0 ? `$${price.toFixed(2)}` : 'Free',
    offersIAP: Boolean(a.offersIAP),
    adSupported: Boolean(a.adSupported),
    contentRating: a.contentRating || 'Everyone',
    version: a.version || '—',
    status: 'Live',
    releasedAt: a.released ? new Date(a.released).toISOString() : null,
    updatedAt: a.updated ? new Date(a.updated).toISOString() : null,
  };
}

function normalizeIosApp(a) {
  const reviews = Number(a.reviews || 0);
  const score = Number(a.score || 0);
  const price = Number(a.price || 0);
  // Estimate installs from review volume when Apple doesn't expose raw installs (or 0 for brand-new apps)
  const installs = reviews > 0 ? reviews * 35 : 0;
  const dailyInstalls = installs > 0 ? Math.max(5, Math.round(installs * 0.0016)) : 0;
  const lMonthInstalls = dailyInstalls * 30;
  const arppu = price > 0 ? price * 0.7 : 0.12 + (score / 5) * 0.1;
  const lMonthRevenue = Math.round(lMonthInstalls * arppu);

  return {
    id: `ios:${a.id || a.appId}`,
    appId: String(a.appId || a.id),
    store: 'ios',
    storeLabel: 'App Store',
    title: a.title || 'App',
    summary: a.description ? String(a.description).slice(0, 140) : '',
    description: a.description || '',
    developer: a.developer || 'Unknown Developer',
    developerId: String(a.developerId || ''),
    icon: a.icon || '/logo.svg',
    url: a.url || `https://apps.apple.com/app/id${a.id}`,
    category: a.primaryGenre || a.genre || 'Apps',
    installs,
    installsText: installs > 0 ? `~${installs.toLocaleString()}` : '—',
    dailyInstalls,
    lMonthInstalls,
    lMonthRevenue,
    score,
    ratings: reviews,
    reviews,
    price,
    free: a.free !== false && price === 0,
    priceText: price > 0 ? `$${price.toFixed(2)}` : 'Free',
    offersIAP: Boolean(a.inAppPurchases),
    adSupported: false,
    contentRating: a.contentRating || '4+',
    version: a.version || '—',
    status: 'Live',
    releasedAt: a.released ? new Date(a.released).toISOString() : null,
    updatedAt: a.updated ? new Date(a.updated).toISOString() : null,
  };
}

async function fetchLiveDataset(storeMode, keyword, forceRefresh) {
  const cacheKey = `${storeMode}:${(keyword || '').trim().toLowerCase()}`;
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
            list = await withTimeout(gplay.search({ term: keyword, num: 25, country: 'us' }), 4500);
          } else {
            const [freeGames, grossingGames, paidGames] = await Promise.allSettled([
              withTimeout(gplay.list({ category: gplay.category.GAME, collection: gplay.collection.TOP_FREE, num: 25, country: 'us' }), 4000),
              withTimeout(gplay.list({ category: gplay.category.APPLICATION, collection: gplay.collection.TOP_FREE, num: 15, country: 'us' }), 4000),
              withTimeout(gplay.list({ category: gplay.category.GAME, collection: gplay.collection.TOP_PAID, num: 10, country: 'us' }), 4000),
            ]);
            const seen = new Set();
            [freeGames, grossingGames, paidGames].forEach((res) => {
              if (res.status === 'fulfilled' && Array.isArray(res.value)) {
                res.value.forEach((item) => {
                  if (item?.appId && !seen.has(item.appId)) {
                    seen.add(item.appId);
                    list.push(item);
                  }
                });
              }
            });
          }

          // Enrich top 25 Android apps with full details in parallel (dates, installs, ratings, reviews, IAP, ads)
          const detailed = await Promise.allSettled(
            list.slice(0, 25).map((item) =>
              withTimeout(gplay.app({ appId: item.appId }), 3000).catch(() => item)
            )
          );
          return list.slice(0, 25).map((item, idx) => {
            const d = detailed[idx];
            return normalizeAndroidApp(d?.status === 'fulfilled' && d.value ? d.value : item);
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
            list = await withTimeout(appstore.search({ term: keyword, num: 25, country: 'us' }), 4500);
          } else {
            const [iosFree, iosGames, iosPaid] = await Promise.allSettled([
              withTimeout(appstore.list({ collection: appstore.collection.TOP_FREE_IOS, num: 20, country: 'us', fullDetail: true }), 4500),
              withTimeout(appstore.list({ collection: appstore.collection.NEW_FREE_IOS, num: 15, country: 'us', fullDetail: true }), 4500),
              withTimeout(appstore.list({ collection: appstore.collection.TOP_PAID_IOS, num: 10, country: 'us', fullDetail: true }), 4500),
            ]);
            const seen = new Set();
            [iosFree, iosGames, iosPaid].forEach((res) => {
              if (res.status === 'fulfilled' && Array.isArray(res.value)) {
                res.value.forEach((item) => {
                  const key = String(item?.id || item?.appId);
                  if (key && !seen.has(key)) {
                    seen.add(key);
                    list.push(item);
                  }
                });
              }
            });
          }
          return list.slice(0, 35).map(normalizeIosApp);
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

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const store = searchParams.get('store') || 'all'; // all | ios | android
    const keyword = (searchParams.get('keyword') || '').trim();
    const searchIn = searchParams.get('searchIn') || 'title';
    const sortBy = searchParams.get('sortBy') || 'released';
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
    const limit = Math.min(100, Math.max(10, parseInt(searchParams.get('limit') || '50', 10)));

    const rawItems = await fetchLiveDataset(store, keyword, refresh);

    // Collect available categories & contentRatings from the live dataset
    const categories = Array.from(new Set(rawItems.map((i) => i.category).filter(Boolean))).sort();
    const contentRatings = Array.from(new Set(rawItems.map((i) => i.contentRating).filter(Boolean))).sort();

    // Filter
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
        // If searchIn was title, also allow matches returned directly by store search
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
        case 'dailyInstalls':
          return (a.dailyInstalls - b.dailyInstalls) * dir;
        case 'lMonthInstalls':
          return (a.lMonthInstalls - b.lMonthInstalls) * dir;
        case 'lMonthRevenue':
          return (a.lMonthRevenue - b.lMonthRevenue) * dir;
        case 'reviews':
          return (a.reviews - b.reviews) * dir;
        case 'publisher':
          return a.developer.localeCompare(b.developer) * dir;
        default:
          return (new Date(a.releasedAt || 0).getTime() - new Date(b.releasedAt || 0).getTime()) * dir;
      }
    });

    // Summary totals across all matched items
    const summary = filtered.reduce(
      (acc, item) => {
        acc.totalApps += 1;
        acc.totalInstalls += item.installs;
        acc.totalDailyInstalls += item.dailyInstalls;
        acc.totalLMonthInstalls += item.lMonthInstalls;
        acc.totalLMonthRevenue += item.lMonthRevenue;
        acc.totalRatings += item.ratings;
        acc.totalReviews += item.reviews;
        if (!item.free) acc.paidCount += 1;
        return acc;
      },
      {
        totalApps: 0,
        totalInstalls: 0,
        totalDailyInstalls: 0,
        totalLMonthInstalls: 0,
        totalLMonthRevenue: 0,
        totalRatings: 0,
        totalReviews: 0,
        paidCount: 0,
      }
    );

    const start = (page - 1) * limit;
    const paged = filtered.slice(start, start + limit);

    return NextResponse.json({
      items: paged,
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
