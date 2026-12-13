import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

const gplay = require('google-play-scraper').default || require('google-play-scraper');
const appstore = require('app-store-scraper');

export const dynamic = 'force-dynamic';

const explorerCache = new Map();
const detailCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
// Apple's top-chart feed + detail lookup often takes 6-8s; 5s was cutting off every iOS result
const IOS_TIMEOUT_MS = 9000;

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
  const genre = String(a.genre || '');
  const isGame = genreId
    ? genreId.startsWith('GAME')
    : genre
    ? /game/i.test(genre)
    : defaultType === 'games';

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
    category: genre || (isGame ? 'Game' : 'App'),
    genreId: genreId || (isGame ? 'GAME' : 'APPLICATION'),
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

function normalizeIosApp(a) {
  const reviews = Number(a.reviews || 0);
  const score = Number(a.score || 0);
  const price = Number(a.price || 0);
  const genre = String(a.primaryGenre || a.genre || '');
  const genresArr = Array.isArray(a.genres) ? a.genres : [];
  // Strictly check App Store's actual genre metadata (never blindly force 'games')
  const isGame =
    /^games$/i.test(genre) ||
    genresArr.some((g) => /^games$/i.test(String(g))) ||
    String(a.primaryGenreId || '') === '6014';

  return {
    // Key by bundle ID (same key the DB uses) so live + DB rows merge instead of duplicating
    id: `ios:${String(a.appId || a.id)}`,
    appId: String(a.appId || a.id),
    storeId: a.id ? String(a.id) : null,
    store: 'ios',
    storeLabel: 'App Store',
    appType: isGame ? 'games' : 'apps',
    title: a.title || 'App',
    summary: a.description ? String(a.description).slice(0, 140) : '',
    description: a.description || '',
    developer: a.developer || 'Unknown Developer',
    icon: a.icon || '/logo.svg',
    url: a.url || (a.id ? `https://apps.apple.com/us/app/id${a.id}` : null),
    category: genre || (isGame ? 'Games' : 'Apps'),
    genreId: isGame ? 'IOS_GAME' : `IOS_${(genre || 'APP').toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
    installs: 0,
    installsText: '—',
    score,
    // App Store only publishes a rating count; written-review count is unknown
    ratings: reviews,
    reviews: null,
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

function dbRowToExplorerItem(g) {
  const isIos = String(g.category?.playStoreId || '').startsWith('IOS_');
  const isGame =
    String(g.category?.playStoreId || '').startsWith('GAME') ||
    g.category?.playStoreId === 'IOS_GAME';
  const installs = Number(g.installs || 0);
  const price = Number(g.price || 0);

  return {
    id: `${isIos ? 'ios' : 'android'}:${g.appId}`,
    appId: g.appId,
    storeId: null,
    store: isIos ? 'ios' : 'android',
    storeLabel: isIos ? 'App Store' : 'Google Play',
    appType: isGame ? 'games' : 'apps',
    title: g.title,
    summary: g.description ? g.description.slice(0, 140) : '',
    description: g.description || '',
    developer: g.developer?.name || 'Unknown Developer',
    icon: g.icon || '/logo.svg',
    // iOS link is resolved from the bundle ID later (resolveIosLinks)
    url: isIos ? null : `https://play.google.com/store/apps/details?id=${g.appId}`,
    category: g.category?.name || (isGame ? 'Game' : 'App'),
    genreId: g.category?.playStoreId || 'GAME',
    installs: isIos ? 0 : installs,
    installsText: isIos ? '—' : installs > 0 ? `${installs.toLocaleString()}+` : '—',
    score: Number(g.score || 0),
    // DB only stores the rating count; written-review count is not stored yet
    ratings: Number(g.ratingCount || 0),
    reviews: null,
    price,
    free: price === 0,
    priceText: price > 0 ? `$${price.toFixed(2)}` : 'Free',
    offersIAP: Boolean(g.offersIAP),
    adSupported: Boolean(g.adSupported),
    contentRating: g.contentRating || '—',
    version: g.version || '—',
    status: 'Live',
    releasedRaw: null,
    releasedAt: g.releasedAt ? new Date(g.releasedAt).toISOString() : null,
    updatedAt: g.lastUpdated ? new Date(g.lastUpdated).toISOString() : null,
    needsDetail: false,
  };
}

async function persistToTurso(items) {
  // Persist up to 25 detailed items per request in background so DB grows continuously
  const candidates = items.filter((i) => i.releasedAt || i.updatedAt).slice(0, 25);
  if (candidates.length === 0) return;

  await Promise.allSettled(
    candidates.map(async (item) => {
      try {
        let dev = await prisma.developer.findFirst({ where: { name: item.developer } });
        if (!dev) dev = await prisma.developer.create({ data: { name: item.developer } });

        const cat = await prisma.category.upsert({
          where: { playStoreId: item.genreId },
          update: { name: item.category },
          create: { playStoreId: item.genreId, name: item.category },
        });

        await prisma.game.upsert({
          where: { appId: item.appId },
          update: {
            title: item.title,
            icon: item.icon,
            score: item.score,
            ratingCount: BigInt(item.ratings || 0),
            installs: BigInt(item.installs || 0),
            price: item.price,
            offersIAP: item.offersIAP,
            adSupported: item.adSupported,
            contentRating: item.contentRating,
            version: item.version,
            ...(item.releasedAt ? { releasedAt: new Date(item.releasedAt) } : {}),
            ...(item.updatedAt ? { lastUpdated: new Date(item.updatedAt) } : {}),
            developerId: dev.id,
            categoryId: cat.id,
          },
          create: {
            appId: item.appId,
            title: item.title,
            description: item.description || item.summary || '',
            icon: item.icon,
            score: item.score,
            ratingCount: BigInt(item.ratings || 0),
            installs: BigInt(item.installs || 0),
            price: item.price,
            offersIAP: item.offersIAP,
            adSupported: item.adSupported,
            contentRating: item.contentRating,
            version: item.version,
            releasedAt: item.releasedAt ? new Date(item.releasedAt) : null,
            lastUpdated: item.updatedAt ? new Date(item.updatedAt) : null,
            developerId: dev.id,
            categoryId: cat.id,
          },
        });
      } catch (e) {}
    })
  );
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

  // Also load accumulated real records from Turso
  tasks.push(
    prisma.game
      .findMany({
        where: { deletedAt: null },
        include: { developer: { select: { name: true } }, category: { select: { name: true, playStoreId: true } } },
        orderBy: { lastUpdated: 'desc' },
        take: 400,
      })
      .then((rows) => rows.map(dbRowToExplorerItem))
      .catch(() => [])
  );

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
                withTimeout(gplay.list({ category: gplay.category.GAME, collection: gplay.collection.TOP_FREE, num: 100, country: 'us' }), 4500).then((r) => ({ type: 'games', rows: r })),
                withTimeout(gplay.list({ category: gplay.category.GAME, collection: gplay.collection.GROSSING, num: 50, country: 'us' }), 4500).then((r) => ({ type: 'games', rows: r })),
                withTimeout(gplay.list({ category: gplay.category.GAME, collection: gplay.collection.TOP_PAID, num: 40, country: 'us' }), 4500).then((r) => ({ type: 'games', rows: r }))
              );
            }
            if (appType === 'all' || appType === 'apps') {
              taggedQueries.push(
                withTimeout(gplay.list({ category: gplay.category.APPLICATION, collection: gplay.collection.TOP_FREE, num: 100, country: 'us' }), 4500).then((r) => ({ type: 'apps', rows: r })),
                withTimeout(gplay.list({ category: gplay.category.APPLICATION, collection: gplay.collection.GROSSING, num: 50, country: 'us' }), 4500).then((r) => ({ type: 'apps', rows: r })),
                withTimeout(gplay.list({ category: gplay.category.APPLICATION, collection: gplay.collection.TOP_PAID, num: 40, country: 'us' }), 4500).then((r) => ({ type: 'apps', rows: r }))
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
            const queries = [];
            if (appType === 'all' || appType === 'games') {
              queries.push(
                withTimeout(appstore.list({ collection: appstore.collection.TOP_FREE_IOS, category: appstore.category.GAMES, num: 60, country: 'us', fullDetail: true }), IOS_TIMEOUT_MS),
                withTimeout(appstore.list({ collection: appstore.collection.TOP_GROSSING_IOS, category: appstore.category.GAMES, num: 40, country: 'us', fullDetail: true }), IOS_TIMEOUT_MS)
              );
            }
            if (appType === 'all' || appType === 'apps') {
              queries.push(
                withTimeout(appstore.list({ collection: appstore.collection.TOP_FREE_IOS, num: 60, country: 'us', fullDetail: true }), IOS_TIMEOUT_MS),
                withTimeout(appstore.list({ collection: appstore.collection.NEW_FREE_IOS, num: 40, country: 'us', fullDetail: true }), IOS_TIMEOUT_MS)
              );
            }
            const settled = await Promise.allSettled(queries);
            const seen = new Set();
            settled.forEach((res) => {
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
          return list.map(normalizeIosApp);
        } catch (e) {
          return [];
        }
      })()
    );
  }

  const results = await Promise.all(tasks);
  // Live items first, then DB items (deduplicated by store:appId)
  const dbItems = results[0] || [];
  const liveItems = results.slice(1).flat();
  const mergedMap = new Map();
  liveItems.forEach((item) => mergedMap.set(item.id, item));
  dbItems.forEach((item) => {
    if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
  });

  const combined = Array.from(mergedMap.values());
  if (combined.length > 0) {
    explorerCache.set(cacheKey, { ts: Date.now(), items: combined });
    // Persist new iOS/Android items into Turso asynchronously
    persistToTurso(liveItems).catch(() => {});
  }
  return combined;
}

const iosLinkCache = new Map(); // bundleId -> { storeId, url }

// Turn iOS bundle IDs into real App Store links with one batched iTunes lookup
async function resolveIosLinks(items) {
  const missing = Array.from(
    new Set(items.filter((i) => i.store === 'ios' && !i.url && !iosLinkCache.has(i.appId)).map((i) => i.appId))
  );
  if (missing.length > 0) {
    try {
      const res = await withTimeout(
        fetch(`https://itunes.apple.com/lookup?bundleId=${missing.map(encodeURIComponent).join(',')}&country=us`),
        4000
      );
      const json = await res.json();
      (json.results || []).forEach((r) => {
        if (r.bundleId && r.trackId) {
          iosLinkCache.set(r.bundleId, { storeId: String(r.trackId), url: r.trackViewUrl || `https://apps.apple.com/us/app/id${r.trackId}` });
        }
      });
    } catch (e) {
      console.error('[explorer] iTunes lookup failed:', e.message);
    }
  }
  return items.map((i) => {
    if (i.store !== 'ios' || i.url) return i;
    const hit = iosLinkCache.get(i.appId);
    return hit
      ? { ...i, ...hit }
      : { ...i, url: `https://apps.apple.com/us/search?term=${encodeURIComponent(i.title)}` };
  });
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

  const finalItems = items.map((item) => enrichedMap.get(item.id) || item);
  persistToTurso(Array.from(enrichedMap.values())).catch(() => {});
  return finalItems;
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const store = searchParams.get('store') || 'all';
    const appType = searchParams.get('type') || 'all';
    const keyword = (searchParams.get('keyword') || '').trim();
    const searchIn = searchParams.get('searchIn') || 'title';
    const sortBy = searchParams.get('sortBy') || 'updated';
    const sortDir = searchParams.get('sortDir') || 'desc';
    const refresh = searchParams.get('refresh') === 'true';

    const price = searchParams.get('price') || 'all';
    const iap = searchParams.get('iap') || 'all';
    const ads = searchParams.get('ads') || 'all';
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

    // Strict store filter
    if (store === 'ios' || store === 'android') {
      rawItems = rawItems.filter((i) => i.store === store);
    }

    // Strict Games vs Apps filter
    if (appType === 'games' || appType === 'apps') {
      rawItems = rawItems.filter((i) => i.appType === appType);
    }

    const categories = Array.from(new Set(rawItems.map((i) => i.category).filter(Boolean))).sort();
    const contentRatings = Array.from(new Set(rawItems.map((i) => i.contentRating).filter((c) => c && c !== '—'))).sort();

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
        if (!target.includes(kw)) return false;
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
      if (!isNaN(minReviews) && (item.reviews == null || item.reviews < minReviews)) return false;
      if (!isNaN(maxReviews) && (item.reviews == null || item.reviews > maxReviews)) return false;
      if (!isNaN(minInstalls) && item.installs < minInstalls) return false;
      if (!isNaN(maxInstalls) && item.installs > maxInstalls) return false;
      return true;
    });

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
          // Unknown review counts always sort last
          if (a.reviews == null || b.reviews == null) return (a.reviews == null) - (b.reviews == null);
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
    const pagedEnriched = await resolveIosLinks(await enrichVisibleAndroidItems(pagedRaw));
    // The table never shows the full description; send only the short summary
    const pagedItems = pagedEnriched.map(({ description, ...rest }) => rest);

    const summary = filtered.reduce(
      (acc, item) => {
        acc.totalApps += 1;
        acc.totalInstalls += item.installs;
        acc.totalRatings += item.ratings;
        acc.totalReviews += item.reviews || 0;
        if (!item.free) acc.paidCount += 1;
        return acc;
      },
      { totalApps: 0, totalInstalls: 0, totalRatings: 0, totalReviews: 0, paidCount: 0 }
    );

    return NextResponse.json({
      items: pagedItems,
      totalCount: filtered.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
      categories,
      contentRatings,
      summary,
      updatedAt: new Date().toISOString(),
    }, {
      // Let Vercel's CDN serve repeat requests instantly; ?refresh=true is a different URL so it bypasses this
      headers: refresh ? { 'Cache-Control': 'no-store' } : { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900' },
    });
  } catch (error) {
    return NextResponse.json({ error: error.message, items: [] }, { status: 500 });
  }
}
