import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { bareAppId, appPath, developerPath } from '@/lib/appKey';

// Trending lists built from the growth metrics the crawler computes from daily snapshots.
export const MODES = {
  installs: { label: 'Most installs / day', hint: 'Google Play apps adding the most installs per day (last ~7 days)' },
  growth: { label: 'Fastest growing', hint: 'Biggest % rise in ratings over the last ~7 days (apps with 200+ ratings)' },
  new: { label: 'Hot new releases', hint: 'Released in the last 45 days, ranked by new ratings per day' },
};

export function readTrendingParams(sp) {
  return {
    mode: MODES[sp.mode] ? sp.mode : 'installs',
    store: ['ios', 'android'].includes(sp.store) ? sp.store : 'all',
    type: ['games', 'apps'].includes(sp.type) ? sp.type : 'all',
  };
}

const cache = new Map(); // key -> { at, data }; trending moves slowly, so keep results 15 minutes
const TTL = 15 * 60 * 1000;

export async function getTrending({ mode, store, type }) {
  const key = `${mode}:${store}:${type}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;

  await ensureSchema();
  const categories = await prisma.category.findMany({ select: { id: true, playStoreId: true } });
  const effectiveStore = mode === 'installs' ? 'android' : store; // Apple publishes no install counts
  const catIds = categories
    .filter((c) => {
      const k = classify(c.playStoreId);
      if (effectiveStore === 'ios' && k.store !== 'ios') return false;
      if (effectiveStore === 'android' && k.store !== 'android') return false;
      if (type === 'games' && !k.isGame) return false;
      if (type === 'apps' && k.isGame) return false;
      return true;
    })
    .map((c) => c.id);
  const catById = new Map(categories.map((c) => [c.id, c]));

  const where = { deletedAt: null, categoryId: { in: catIds } };
  let orderBy;
  if (mode === 'installs') {
    where.dailyInstalls = { gt: 0 };
    orderBy = [{ dailyInstalls: 'desc' }];
  } else if (mode === 'growth') {
    where.ratingsGrowth7d = { gt: 0 };
    where.ratingCount = { gte: 200 };
    orderBy = [{ ratingsGrowth7d: 'desc' }];
  } else {
    where.releasedAt = { gte: new Date(Date.now() - 45 * 864e5) };
    where.dailyRatings = { gt: 0 };
    orderBy = [{ dailyRatings: 'desc' }];
  }

  const rows = await prisma.game.findMany({
    where,
    orderBy,
    take: 100,
    select: {
      appId: true, title: true, icon: true, score: true, ratingCount: true, installs: true, realInstalls: true, estInstalls: true,
      dailyInstalls: true, dailyRatings: true, ratingsGrowth7d: true, estMonthlyRevenue: true, releasedAt: true, categoryId: true,
      category: { select: { name: true } },
      developer: { select: { id: true, name: true } },
    },
  });

  const data = rows.map((g, i) => {
    const { store: s } = classify(catById.get(g.categoryId)?.playStoreId);
    return {
      rank: i + 1,
      key: `${s}:${bareAppId(g.appId)}`,
      path: appPath(s, g.appId),
      store: s,
      title: g.title,
      icon: g.icon || '/logo.svg',
      developer: g.developer?.name || '',
      developerPath: g.developer ? developerPath(g.developer.id) : null,
      category: g.category?.name || '',
      score: Number(g.score || 0),
      ratings: Number(g.ratingCount || 0),
      installs: s === 'ios' ? Number(g.estInstalls || 0) : Number(g.realInstalls || g.installs || 0),
      installsEstimated: s === 'ios',
      dailyInstalls: g.dailyInstalls,
      dailyRatings: g.dailyRatings,
      growth: g.ratingsGrowth7d,
      estMonthlyRevenue: g.estMonthlyRevenue,
      releasedAt: g.releasedAt ? g.releasedAt.toISOString() : null,
    };
  });
  cache.set(key, { at: Date.now(), data });
  return data;
}
