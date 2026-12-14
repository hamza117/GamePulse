import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { bareAppId, appPath, developerPath, dbKeyFor } from '@/lib/appKey';
import { getAppChartRanks } from '@/lib/charts';

// Data for the app page (/app/[store]/[id]) and the developer page (/developer/[id]).

const num = (v) => (v == null ? null : Number(v));
const iso = (d) => (d ? new Date(d).toISOString() : null);

export function storeUrl(store, appId, title) {
  return store === 'ios'
    ? `/api/app-link?bundleId=${encodeURIComponent(bareAppId(appId))}&title=${encodeURIComponent(title || '')}`
    : `https://play.google.com/store/apps/details?id=${encodeURIComponent(appId)}`;
}

// Compact row used in lists (more from developer, similar apps, developer page)
function toRow(g) {
  const { store, isGame } = classify(g.category?.playStoreId);
  const installs = store === 'ios' ? num(g.estInstalls) : num(g.realInstalls) || num(g.installs);
  return {
    key: `${store}:${bareAppId(g.appId)}`,
    path: appPath(store, g.appId),
    store,
    isGame,
    title: g.title,
    icon: g.icon || '/logo.svg',
    category: g.category?.name || (isGame ? 'Game' : 'App'),
    developer: g.developer?.name || null,
    score: num(g.score) || 0,
    ratings: num(g.ratingCount) || 0,
    installs: installs || 0,
    installsEstimated: store === 'ios',
    dailyInstalls: g.dailyInstalls ?? null,
    estMonthlyRevenue: g.estMonthlyRevenue ?? null,
    releasedAt: iso(g.releasedAt),
  };
}

const ROW_SELECT = {
  appId: true,
  title: true,
  icon: true,
  score: true,
  ratingCount: true,
  installs: true,
  realInstalls: true,
  estInstalls: true,
  dailyInstalls: true,
  estMonthlyRevenue: true,
  releasedAt: true,
  category: { select: { name: true, playStoreId: true } },
  developer: { select: { name: true } },
};

// One point per day: the last snapshot of each day
function dailySeries(snapshots) {
  const byDay = new Map();
  for (const s of snapshots) {
    const day = new Date(s.timestamp).toISOString().slice(0, 10);
    byDay.set(day, s);
  }
  return Array.from(byDay, ([day, s]) => ({
    day,
    installs: num(s.downloads),
    ratings: num(s.reviewCount),
    score: s.rating == null ? null : Math.round(Number(s.rating) * 100) / 100,
    version: s.version || null,
  }));
}

export async function getAppDetail(store, id) {
  await ensureSchema();
  const appId = dbKeyFor(store, decodeURIComponent(id));
  const g = await prisma.game.findUnique({
    where: { appId },
    include: {
      category: { select: { id: true, name: true, playStoreId: true } },
      developer: { select: { id: true, name: true, appCount: true, bestInstalls: true, tags: true, firstReleasedAt: true } },
    },
  });
  if (!g) return null;
  const { store: realStore, isGame } = classify(g.category?.playStoreId);
  if (realStore !== store) return null;

  const since = new Date(Date.now() - 120 * 864e5);
  const [snapshots, moreFromDev, similar] = await Promise.all([
    prisma.snapshot.findMany({
      where: { gameId: g.id, timestamp: { gte: since } },
      orderBy: { timestamp: 'asc' },
      select: { timestamp: true, downloads: true, rating: true, reviewCount: true, version: true },
    }),
    prisma.game.findMany({
      where: { developerId: g.developerId, deletedAt: null, NOT: { id: g.id } },
      orderBy: [{ ratingCount: 'desc' }],
      take: 12,
      select: ROW_SELECT,
    }),
    // Same category, most installed lately (daily installs, then ratings)
    prisma.game.findMany({
      where: { categoryId: g.categoryId, deletedAt: null, NOT: { id: g.id } },
      orderBy: [{ dailyInstalls: { sort: 'desc', nulls: 'last' } }, { ratingCount: 'desc' }],
      take: 12,
      select: ROW_SELECT,
    }),
  ]);

  const tags = String(g.developer?.tags || '').split(',').filter(Boolean);
  return {
    store,
    isGame,
    appId: bareAppId(g.appId),
    title: g.title,
    icon: g.icon || '/logo.svg',
    description: g.description || '',
    category: g.category?.name || (isGame ? 'Game' : 'App'),
    categoryKey: g.category?.playStoreId || null,
    score: num(g.score) || 0,
    ratings: num(g.ratingCount) || 0,
    installs: num(g.installs) || 0,
    realInstalls: num(g.realInstalls),
    estInstalls: num(g.estInstalls),
    dailyInstalls: g.dailyInstalls ?? null,
    dailyRatings: g.dailyRatings ?? null,
    ratingsGrowth7d: g.ratingsGrowth7d ?? null,
    estMonthlyDownloads: g.estMonthlyDownloads ?? null,
    estMonthlyRevenue: g.estMonthlyRevenue ?? null,
    price: num(g.price) || 0,
    offersIAP: !!g.offersIAP,
    adSupported: !!g.adSupported,
    version: g.version && g.version !== '—' ? g.version : null,
    contentRating: g.contentRating && g.contentRating !== '—' ? g.contentRating : null,
    releasedAt: iso(g.releasedAt),
    lastUpdated: iso(g.lastUpdated),
    firstSeen: iso(g.createdAt),
    metricsUpdatedAt: iso(g.metricsUpdatedAt),
    removedAt: iso(g.deletedAt),
    storeUrl: storeUrl(store, g.appId, g.title),
    developer: g.developer
      ? {
          name: g.developer.name,
          path: developerPath(g.developer.id),
          appCount: g.developer.appCount ?? null,
          tags,
        }
      : null,
    history: dailySeries(snapshots),
    moreFromDeveloper: moreFromDev.map(toRow),
    similar: similar.map(toRow),
  };
}

export async function getDeveloperDetail(id) {
  await ensureSchema();
  const dev = await prisma.developer.findUnique({
    where: { id: decodeURIComponent(id) },
    select: { id: true, name: true, website: true, appCount: true, bestInstalls: true, firstReleasedAt: true, tags: true },
  });
  if (!dev) return null;
  const games = await prisma.game.findMany({
    where: { developerId: dev.id, deletedAt: null },
    orderBy: [{ releasedAt: { sort: 'desc', nulls: 'last' } }],
    take: 500,
    select: ROW_SELECT,
  });
  const apps = games.map(toRow);
  const sum = (f) => apps.reduce((n, a) => n + (Number(a[f]) || 0), 0);
  const stores = new Set(apps.map((a) => a.store));
  return {
    id: dev.id,
    name: dev.name,
    website: dev.website || null,
    tags: String(dev.tags || '').split(',').filter(Boolean),
    firstReleasedAt: iso(dev.firstReleasedAt),
    totals: {
      apps: apps.length,
      games: apps.filter((a) => a.isGame).length,
      installs: sum('installs'),
      dailyInstalls: sum('dailyInstalls'),
      ratings: sum('ratings'),
      revenue: sum('estMonthlyRevenue'),
      stores: Array.from(stores),
    },
    apps,
  };
}

// Several apps at once for /compare: stats + daily history, no related lists.
// keys look like "android:com.foo" or "ios:com.foo" (as in the page URL).
export async function getCompareApps(keys) {
  await ensureSchema();
  const parsed = keys
    .map((k) => {
      const m = String(k).match(/^(ios|android):(.+)$/);
      return m ? { store: m[1], key: k, appId: dbKeyFor(m[1], m[2]) } : null;
    })
    .filter(Boolean)
    .slice(0, 4);
  if (!parsed.length) return [];
  const games = await prisma.game.findMany({
    where: { appId: { in: parsed.map((p) => p.appId) }, deletedAt: null },
    include: { category: { select: { name: true, playStoreId: true } }, developer: { select: { id: true, name: true } } },
  });
  const since = new Date(Date.now() - 120 * 864e5);
  const snaps = await prisma.snapshot.findMany({
    where: { gameId: { in: games.map((g) => g.id) }, timestamp: { gte: since } },
    orderBy: { timestamp: 'asc' },
    select: { gameId: true, timestamp: true, downloads: true, rating: true, reviewCount: true, version: true },
  });
  // US chart positions of each app, last 30 days (for the Compare rank chart)
  const ranks = new Map(
    await Promise.all(parsed.map(async (p) => [p.appId, await getAppChartRanks(p.appId).catch(() => [])]))
  );
  return parsed
    .map((p) => {
      const g = games.find((x) => x.appId === p.appId);
      if (!g) return null;
      const { store, isGame } = classify(g.category?.playStoreId);
      if (store !== p.store) return null;
      return {
        key: p.key,
        ranks: (ranks.get(p.appId) || []).map((c) => ({ chart: c.chart, label: c.label, history: c.history })),
        path: appPath(store, g.appId),
        store,
        isGame,
        title: g.title,
        icon: g.icon || '/logo.svg',
        developer: g.developer?.name || '',
        developerPath: g.developer ? developerPath(g.developer.id) : null,
        category: g.category?.name || '',
        score: num(g.score) || 0,
        ratings: num(g.ratingCount) || 0,
        installs: store === 'ios' ? num(g.estInstalls) : num(g.realInstalls) || num(g.installs),
        installsEstimated: store === 'ios',
        dailyInstalls: g.dailyInstalls ?? null,
        dailyRatings: g.dailyRatings ?? null,
        ratingsGrowth7d: g.ratingsGrowth7d ?? null,
        estMonthlyDownloads: g.estMonthlyDownloads ?? null,
        estMonthlyRevenue: g.estMonthlyRevenue ?? null,
        price: num(g.price) || 0,
        offersIAP: !!g.offersIAP,
        releasedAt: iso(g.releasedAt),
        lastUpdated: iso(g.lastUpdated),
        history: dailySeries(snaps.filter((s) => s.gameId === g.id)),
      };
    })
    .filter(Boolean);
}

// Current stats of many apps at once (watchlists). keys: "android:<id>" / "ios:<bundle>", max 200.
export async function getAppsByKeys(keys) {
  await ensureSchema();
  const ids = keys
    .map((k) => String(k).match(/^(ios|android):(.+)$/))
    .filter(Boolean)
    .slice(0, 200)
    .map((m) => dbKeyFor(m[1], m[2]));
  if (!ids.length) return [];
  const games = await prisma.game.findMany({ where: { appId: { in: ids } }, select: { ...ROW_SELECT, deletedAt: true, dailyRatings: true, ratingsGrowth7d: true, lastUpdated: true, version: true } });
  return games.map((g) => ({
    ...toRow(g),
    removed: !!g.deletedAt,
    dailyRatings: g.dailyRatings ?? null,
    ratingsGrowth7d: g.ratingsGrowth7d ?? null,
    lastUpdated: iso(g.lastUpdated),
    version: g.version && g.version !== '—' ? g.version : null,
  }));
}
