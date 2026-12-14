import { NextResponse, after } from 'next/server';
import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { iosKey, bareAppId, appPath } from '@/lib/appKey';
import { iosGenre, isGameCategory } from '@/scripts/lib/discovery.cjs';

const gplay = require('google-play-scraper').default || require('google-play-scraper');
const appstore = require('app-store-scraper');

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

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
    category: iosGenre(isGame, genre, genresArr).genreName,
    genreId: iosGenre(isGame, genre, genresArr).genreId,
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
  const isGame = isGameCategory(g.category?.playStoreId);
  const installs = Number(g.installs || 0);
  const realInstalls = Number(g.realInstalls || 0);
  const price = Number(g.price || 0);

  return {
    id: `${isIos ? 'ios' : 'android'}:${bareAppId(g.appId)}`,
    appId: bareAppId(g.appId),
    path: appPath(isIos ? 'ios' : 'android', g.appId),
    storeId: null,
    store: isIos ? 'ios' : 'android',
    storeLabel: isIos ? 'App Store' : 'Google Play',
    appType: isGame ? 'games' : 'apps',
    title: g.title,
    summary: g.description ? g.description.slice(0, 140) : '',
    description: g.description || '',
    developer: g.developer?.name || 'Unknown Developer',
    icon: g.icon || '/logo.svg',
    // iOS: /api/app-link looks up the App Store page from the bundle ID when clicked
    url: isIos
      ? `/api/app-link?bundleId=${encodeURIComponent(bareAppId(g.appId))}&title=${encodeURIComponent(g.title || '')}`
      : `https://play.google.com/store/apps/details?id=${g.appId}`,
    category: g.category?.name || (isGame ? 'Game' : 'App'),
    genreId: g.category?.playStoreId || 'GAME',
    installs: isIos ? 0 : realInstalls || installs,
    installsText: isIos ? '—' : realInstalls > 0 ? realInstalls.toLocaleString() : installs > 0 ? `${installs.toLocaleString()}+` : '—',
    realInstalls: isIos ? null : realInstalls || null,
    dailyInstalls: g.dailyInstalls ?? null,
    dailyRatings: g.dailyRatings ?? null,
    ratingsGrowth7d: g.ratingsGrowth7d ?? null,
    // Step 5 estimates (models, see scripts/lib/estimates.cjs); iOS installs are US downloads
    estInstalls: g.estInstalls != null ? Number(g.estInstalls) : null,
    estMonthlyDownloads: g.estMonthlyDownloads ?? null,
    estMonthlyRevenue: g.estMonthlyRevenue ?? null,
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
    // Apple lists pre-orders with a future release date
    status: g.releasedAt && new Date(g.releasedAt).getTime() > Date.now() ? 'Pre-order' : 'Live',
    releasedRaw: null,
    releasedAt: g.releasedAt ? new Date(g.releasedAt).toISOString() : null,
    updatedAt: g.lastUpdated ? new Date(g.lastUpdated).toISOString() : null,
    needsDetail: false,
  };
}

// iOS rows are stored as "ios:<bundleId>" (see lib/appKey.js)
const dbKey = (item) => (item.store === 'ios' ? iosKey(item.appId) : item.appId);

async function persistToTurso(items) {
  // Persist live results so the database keeps growing from every live fetch / search
  const candidates = items.filter((i) => i.releasedAt || i.updatedAt).slice(0, 60);
  if (candidates.length === 0) return;

  // Small batches: 100 parallel upserts would tie up the DB connection other requests share
  for (let i = 0; i < candidates.length; i += 10) {
  await Promise.allSettled(
    candidates.slice(i, i + 10).map(async (item) => {
      try {
        let dev = await prisma.developer.findFirst({ where: { name: item.developer } });
        if (!dev) dev = await prisma.developer.create({ data: { name: item.developer } });

        const cat = await prisma.category.upsert({
          where: { playStoreId: item.genreId },
          update: { name: item.category },
          create: { playStoreId: item.genreId, name: item.category },
        });

        await prisma.game.upsert({
          where: { appId: dbKey(item) },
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
            appId: dbKey(item),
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
    ensureSchema()
      .then(() => prisma.game.findMany({
        where: { deletedAt: null },
        include: { developer: { select: { name: true } }, category: { select: { name: true, playStoreId: true } } },
        orderBy: { lastUpdated: 'desc' },
        take: 400,
      }))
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
    // after(): runs once the response is sent; plain fire-and-forget gets killed on Vercel
    after(() => persistToTurso(liveItems).catch(() => {}));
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
  after(() => persistToTurso(Array.from(enrichedMap.values())).catch(() => {}));
  return finalItems;
}

// Legacy path: scrape the stores live, then filter/sort in memory.
// Only used when the database does not have enough rows for the request yet.
async function liveResponse(request) {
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

// ---------------------------------------------------------------------------
// Database path (step 2): all filtering, sorting, paging and totals run in SQL.
// Each Turso round trip from Vercel is slow (~0.3-0.5s), so this keeps the number of
// sequential queries to two: the page rows, then their developer names.
// ---------------------------------------------------------------------------

// Below this many rows for a store/type, the DB is not trusted yet and we use live data
const MIN_DB_ROWS = 150;
const META_TTL_MS = 10 * 60 * 1000;
let categoryMeta = null; // { ts, byId: Map(id -> {name, playStoreId}) }
const poolCache = new Map(); // store:type -> { ts, count }
const facetCache = new Map(); // store:type -> { ts, categories, contentRatings }

function readParams(searchParams) {
  const num = (k, parse) => {
    const v = parse(searchParams.get(k) || '');
    return Number.isNaN(v) ? null : v;
  };
  return {
    store: searchParams.get('store') || 'all',
    appType: searchParams.get('type') || 'all',
    keyword: (searchParams.get('keyword') || '').trim(),
    searchIn: searchParams.get('searchIn') || 'title',
    sortBy: searchParams.get('sortBy') || 'updated',
    sortDir: searchParams.get('sortDir') === 'asc' ? 'asc' : 'desc',
    refresh: searchParams.get('refresh') === 'true',
    price: searchParams.get('price') || 'all',
    iap: searchParams.get('iap') || 'all',
    ads: searchParams.get('ads') || 'all',
    contentRating: searchParams.get('contentRating') || 'all',
    category: searchParams.get('category') || 'all',
    // live (default): out now; preorder: release date still ahead; all
    status: ['live', 'preorder', 'all'].includes(searchParams.get('status')) ? searchParams.get('status') : 'live',
    minRating: num('minRating', parseFloat),
    maxRating: num('maxRating', parseFloat),
    minReviews: num('minReviews', (v) => parseInt(v, 10)),
    maxReviews: num('maxReviews', (v) => parseInt(v, 10)),
    minInstalls: num('minInstalls', (v) => parseInt(v, 10)),
    maxInstalls: num('maxInstalls', (v) => parseInt(v, 10)),
    page: Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1),
    limit: Math.min(100, Math.max(10, parseInt(searchParams.get('limit') || '30', 10) || 30)),
  };
}

// The Category table is small: load it once and decide store / game-vs-app in memory
async function getCategoryMeta() {
  if (categoryMeta && Date.now() - categoryMeta.ts < META_TTL_MS) return categoryMeta;
  const rows = await prisma.category.findMany({ select: { id: true, name: true, playStoreId: true } });
  categoryMeta = { ts: Date.now(), byId: new Map(rows.map((c) => [c.id, c])) };
  return categoryMeta;
}

// Store + Games/Apps are encoded in Category.playStoreId: IOS_* = App Store, GAME* / IOS_GAME* = games
function categoryIdsFor(meta, { store, appType }, categoryName = 'all') {
  const ids = [];
  for (const c of meta.byId.values()) {
    const psid = String(c.playStoreId || '');
    const isIos = psid.startsWith('IOS_');
    const isGame = isGameCategory(psid);
    if (store === 'ios' && !isIos) continue;
    if (store === 'android' && isIos) continue;
    if (appType === 'games' && !isGame) continue;
    if (appType === 'apps' && isGame) continue;
    if (categoryName !== 'all' && c.name !== categoryName) continue;
    ids.push(c.id);
  }
  return ids;
}

function buildWhere(p, meta) {
  const and = [{ deletedAt: null }];
  if (p.store !== 'all' || p.appType !== 'all' || p.category !== 'all') {
    and.push({ categoryId: { in: categoryIdsFor(meta, p, p.category) } });
  }
  if (p.keyword) {
    const kw = { contains: p.keyword };
    if (p.searchIn === 'developer') and.push({ developer: { name: kw } });
    else if (p.searchIn === 'appId') and.push({ appId: kw });
    else if (p.searchIn === 'summary' || p.searchIn === 'description') and.push({ description: kw });
    else and.push({ title: kw });
  }
  // Pre-order listings carry a future release date (and no ratings or installs yet), so they would
  // top every "newest" sort; they only show when asked for.
  const now = new Date();
  if (p.status === 'live') and.push({ OR: [{ releasedAt: null }, { releasedAt: { lte: now } }] });
  if (p.status === 'preorder') and.push({ releasedAt: { gt: now } });
  if (p.price === 'free') and.push({ OR: [{ price: null }, { price: { lte: 0 } }] });
  if (p.price === 'paid') and.push({ price: { gt: 0 } });
  if (p.iap === 'yes') and.push({ offersIAP: true });
  if (p.iap === 'no') and.push({ offersIAP: false });
  if (p.ads === 'yes') and.push({ adSupported: true });
  if (p.ads === 'no') and.push({ adSupported: false });
  if (p.contentRating !== 'all') and.push({ contentRating: p.contentRating });
  if (p.minRating != null) and.push({ score: { gte: p.minRating } });
  if (p.maxRating != null) and.push({ score: { lte: p.maxRating } });
  // Written-review counts are not stored yet, so the Reviews filter uses the rating count
  if (p.minReviews != null) and.push({ ratingCount: { gte: BigInt(p.minReviews) } });
  if (p.maxReviews != null) and.push({ ratingCount: { lte: BigInt(p.maxReviews) } });
  if (p.minInstalls != null) and.push({ installs: { gte: BigInt(p.minInstalls) } });
  if (p.maxInstalls != null) and.push({ installs: { lte: BigInt(p.maxInstalls) } });
  return { AND: and };
}

function buildOrderBy({ sortBy, sortDir }) {
  const nullsLast = (field) => ({ [field]: { sort: sortDir, nulls: 'last' } });
  // Installs: store bracket first (all rows have it), then the near-exact count where known
  if (sortBy === 'installs') return [nullsLast('installs'), nullsLast('realInstalls'), { id: 'asc' }];
  const primary = {
    released: nullsLast('releasedAt'),
    updated: nullsLast('lastUpdated'),
    score: nullsLast('score'),
    ratings: nullsLast('ratingCount'),
    reviews: nullsLast('ratingCount'),
    dailyInstalls: nullsLast('dailyInstalls'),
    dailyRatings: nullsLast('dailyRatings'),
    growth: nullsLast('ratingsGrowth7d'),
    revenue: nullsLast('estMonthlyRevenue'),
    downloads: nullsLast('estMonthlyDownloads'),
    publisher: { developer: { name: sortDir } },
  }[sortBy] || nullsLast('lastUpdated');
  return [primary, { id: 'asc' }]; // stable order so paging never repeats/skips rows
}

function storeTypeWhere(p, meta) {
  const and = [{ deletedAt: null }];
  if (p.store !== 'all' || p.appType !== 'all') and.push({ categoryId: { in: categoryIdsFor(meta, p) } });
  return { AND: and };
}

async function getPoolCount(p, meta) {
  const key = `${p.store}:${p.appType}`;
  const hit = poolCache.get(key);
  if (hit && Date.now() - hit.ts < META_TTL_MS) return hit.count;
  const count = await prisma.game.count({ where: storeTypeWhere(p, meta) });
  poolCache.set(key, { ts: Date.now(), count });
  return count;
}

async function getFacets(p, meta) {
  const key = `${p.store}:${p.appType}`;
  const hit = facetCache.get(key);
  if (hit && Date.now() - hit.ts < META_TTL_MS) return hit;
  const where = storeTypeWhere(p, meta);
  const [catGroups, ratingGroups] = await Promise.all([
    prisma.game.groupBy({ by: ['categoryId'], where }),
    prisma.game.groupBy({ by: ['contentRating'], where }),
  ]);
  const facets = {
    ts: Date.now(),
    categories: Array.from(new Set(catGroups.map((g) => meta.byId.get(g.categoryId)?.name).filter(Boolean))).sort(),
    contentRatings: ratingGroups.map((g) => g.contentRating).filter((c) => c && c !== '—').sort(),
  };
  facetCache.set(key, facets);
  return facets;
}

async function dbResponse(p, meta, timing) {
  const where = buildWhere(p, meta);
  const t0 = Date.now();
  const [rows, sums, paidCount, facets] = await Promise.all([
    prisma.game
      .findMany({
        where,
        orderBy: buildOrderBy(p),
        skip: (p.page - 1) * p.limit,
        take: p.limit,
      })
      .then(async (games) => {
        timing.rows = Date.now() - t0;
        const devIds = Array.from(new Set(games.map((g) => g.developerId)));
        const devs = await prisma.developer.findMany({ where: { id: { in: devIds } }, select: { id: true, name: true } });
        const devName = new Map(devs.map((d) => [d.id, d.name]));
        return games.map((g) => ({
          ...g,
          developer: { name: devName.get(g.developerId) || 'Unknown Developer' },
          category: meta.byId.get(g.categoryId) || null,
        }));
      }),
    // count + sums in one query
    prisma.game.aggregate({ where, _count: { _all: true }, _sum: { installs: true, ratingCount: true } }),
    prisma.game.count({ where: { AND: [where, { price: { gt: 0 } }] } }),
    getFacets(p, meta),
  ]);
  timing.db = Date.now() - t0;
  const totalCount = sums._count._all;

  return {
    items: rows.map(dbRowToExplorerItem).map(({ description, ...rest }) => rest),
    totalCount,
    page: p.page,
    limit: p.limit,
    totalPages: Math.max(1, Math.ceil(totalCount / p.limit)),
    categories: facets.categories,
    contentRatings: facets.contentRatings,
    summary: {
      totalApps: totalCount,
      totalInstalls: Number(sums._sum.installs || 0),
      totalRatings: Number(sums._sum.ratingCount || 0),
      totalReviews: 0, // not stored yet
      paidCount,
    },
    source: 'db',
    updatedAt: new Date().toISOString(),
  };
}

function serverTiming(timing) {
  return Object.entries(timing)
    .map(([k, v]) => `${k};dur=${v}`)
    .join(', ');
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const p = readParams(searchParams);
  const timing = {};
  const started = Date.now();

  try {
    // "Refresh Live" still pulls straight from the stores (and saves what it finds)
    if (!p.refresh) {
      let t = Date.now();
      await ensureSchema();
      const meta = await getCategoryMeta();
      timing.meta = Date.now() - t;
      t = Date.now();
      const poolSize = await getPoolCount(p, meta);
      timing.pool = Date.now() - t;
      if (poolSize >= MIN_DB_ROWS) {
        const data = await dbResponse(p, meta, timing);
        // A keyword with few DB matches: also search the stores live so new apps get found and saved
        const thinSearch = p.keyword && p.page === 1 && data.totalCount < p.limit;
        if (!thinSearch) {
          timing.total = Date.now() - started;
          return NextResponse.json(data, {
            headers: {
              'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900',
              'Server-Timing': serverTiming(timing),
            },
          });
        }
      }
    }
  } catch (error) {
    console.error('[explorer] DB path failed, falling back to live:', error.message);
  }

  const res = await liveResponse(request);
  timing.total = Date.now() - started;
  res.headers.set('X-Explorer-Source', 'live');
  res.headers.set('Server-Timing', serverTiming(timing));
  return res;
}
