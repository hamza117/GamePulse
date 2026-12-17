import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { bareAppId, appPath } from '@/lib/appKey';
import { getLiveChart } from '@/lib/liveCharts';

// Store + Games/Apps are encoded in Category.playStoreId: IOS_* = App Store, GAME* / IOS_GAME* = games
export function classify(playStoreId) {
  const id = String(playStoreId || '');
  return {
    store: id.startsWith('IOS_') ? 'ios' : 'android',
    isGame: id.startsWith('GAME') || id.startsWith('IOS_GAME'),
  };
}

function toCard(g, catById) {
  const cat = catById.get(g.categoryId);
  const { store, isGame } = classify(cat?.playStoreId);
  return {
    id: `${store}:${bareAppId(g.appId)}`,
    path: appPath(store, g.appId),
    store,
    isGame,
    title: g.title,
    developer: g.developer?.name || 'Unknown Developer',
    icon: g.icon || '/logo.svg',
    category: cat?.name || (isGame ? 'Game' : 'App'),
    score: Number(g.score || 0),
    ratings: Number(g.ratingCount || 0),
    installs: Number(g.realInstalls || g.installs || 0),
    dailyInstalls: g.dailyInstalls ?? null,
    dailyRatings: g.dailyRatings ?? null,
    ratingsGrowth7d: g.ratingsGrowth7d ?? null,
    estMonthlyRevenue: g.estMonthlyRevenue ?? null,
    price: Number(g.price || 0),
    releasedAt: g.releasedAt ? new Date(g.releasedAt).toISOString() : null,
    url:
      store === 'ios'
        ? `/api/app-link?bundleId=${encodeURIComponent(bareAppId(g.appId))}&title=${encodeURIComponent(g.title || '')}`
        : `https://play.google.com/store/apps/details?id=${encodeURIComponent(g.appId)}`,
  };
}

const EMPTY = {
  ok: false,
  stats: { total: 0, ios: 0, android: 0, games: 0, apps: 0, newThisWeek: 0, developers: 0 },
  latestIos: [],
  latestAndroid: [],
  topIosGames: [],
  topAndroidGames: [],
  risingAndroid: [],
  risingIos: [],
  topEarningIos: [],
  topEarningAndroid: [],
  updatedAt: null,
};

export async function getHomeData() {
  try {
    await ensureSchema();
    const categories = await prisma.category.findMany({ select: { id: true, name: true, playStoreId: true } });
    const catById = new Map(categories.map((c) => [c.id, c]));
    const idsWhere = (pred) => categories.filter((c) => pred(classify(c.playStoreId))).map((c) => c.id);
    const iosIds = idsWhere((c) => c.store === 'ios');
    const androidIds = idsWhere((c) => c.store === 'android');
    const iosGameIds = idsWhere((c) => c.store === 'ios' && c.isGame);
    const androidGameIds = idsWhere((c) => c.store === 'android' && c.isGame);

    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
    const live = { deletedAt: null };
    const include = { developer: { select: { name: true } } };
    const latest = (ids) =>
      prisma.game.findMany({
        where: { ...live, categoryId: { in: ids }, releasedAt: { not: null, lte: now } },
        orderBy: [{ releasedAt: 'desc' }, { id: 'asc' }],
        take: 8,
        include,
      });

    const [perCategory, newThisWeek, developers, latestIos, latestAndroid, topIosGames, topAndroidGames, risingAndroid, risingIos, topEarningIos, topEarningAndroid] =
      await Promise.all([
        prisma.game.groupBy({ by: ['categoryId'], where: live, _count: { _all: true } }),
        prisma.game.count({ where: { ...live, releasedAt: { gte: weekAgo, lte: now } } }),
        prisma.developer.count(),
        latest(iosIds),
        latest(androidIds),
        prisma.game.findMany({
          where: { ...live, categoryId: { in: iosGameIds } },
          orderBy: [{ ratingCount: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
          take: 12,
          include,
        }),
        prisma.game.findMany({
          where: { ...live, categoryId: { in: androidGameIds } },
          orderBy: [{ installs: { sort: 'desc', nulls: 'last' } }, { realInstalls: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
          take: 12,
          include,
        }),
        // Growing fastest (step 4 metrics; empty until the crawler has two days of snapshots)
        prisma.game.findMany({
          where: { ...live, categoryId: { in: androidIds }, dailyInstalls: { gt: 0 } },
          orderBy: [{ dailyInstalls: 'desc' }, { id: 'asc' }],
          take: 12,
          include,
        }),
        prisma.game.findMany({
          where: { ...live, categoryId: { in: iosIds }, dailyRatings: { gt: 0 } },
          orderBy: [{ dailyRatings: 'desc' }, { id: 'asc' }],
          take: 12,
          include,
        }),
        // Top earning games (step 5 estimates)
        prisma.game.findMany({
          where: { ...live, categoryId: { in: iosGameIds }, estMonthlyRevenue: { gt: 0 } },
          orderBy: [{ estMonthlyRevenue: 'desc' }, { id: 'asc' }],
          take: 12,
          include,
        }),
        prisma.game.findMany({
          where: { ...live, categoryId: { in: androidGameIds }, estMonthlyRevenue: { gt: 0 } },
          orderBy: [{ estMonthlyRevenue: 'desc' }, { id: 'asc' }],
          take: 12,
          include,
        }),
      ]);

    const stats = { total: 0, ios: 0, android: 0, games: 0, apps: 0, newThisWeek, developers };
    for (const row of perCategory) {
      const n = row._count._all;
      const { store, isGame } = classify(catById.get(row.categoryId)?.playStoreId);
      stats.total += n;
      stats[store] += n;
      stats[isGame ? 'games' : 'apps'] += n;
    }

    const card = (g) => toCard(g, catById);
    return {
      ok: true,
      stats,
      latestIos: latestIos.map(card),
      latestAndroid: latestAndroid.map(card),
      topIosGames: topIosGames.map(card),
      topAndroidGames: topAndroidGames.map(card),
      risingAndroid: risingAndroid.map(card),
      risingIos: risingIos.map(card),
      topEarningIos: topEarningIos.map(card),
      topEarningAndroid: topEarningAndroid.map(card),
      updatedAt: now.toISOString(),
    };
  } catch (e) {
    console.error('[home] failed to load data:', e.message);
    // Database unavailable: show the stores' live top free games instead of empty lists
    const [ios, play] = await Promise.all([
      getLiveChart({ store: 'ios', list: 'TOP_FREE_IOS', cat: 'games' }),
      getLiveChart({ store: 'play', list: 'TOP_FREE', cat: 'GAME' }),
    ]);
    const card = (r) => ({ ...r, id: r.key });
    return { ...EMPTY, live: true, topIosGames: ios.slice(0, 12).map(card), topAndroidGames: play.slice(0, 12).map(card) };
  }
}
