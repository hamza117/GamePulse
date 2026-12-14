import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { bareAppId, appPath } from '@/lib/appKey';

// Timeline of app updates: apps that shipped a new version most recently (store "updated" date).
export const SIZES = {
  all: { label: 'All apps', min: 0 },
  popular: { label: '1K+ ratings', min: 1000 },
  big: { label: '100K+ ratings', min: 100000 },
};

export function readUpdatesParams(sp) {
  return {
    store: ['ios', 'android'].includes(sp.store) ? sp.store : 'all',
    type: ['games', 'apps'].includes(sp.type) ? sp.type : 'all',
    size: SIZES[sp.size] ? sp.size : 'popular',
  };
}

const cache = new Map();

export async function getUpdates({ store, type, size }) {
  const key = `${store}:${type}:${size}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.data;
  await ensureSchema();
  const categories = await prisma.category.findMany({ select: { id: true, playStoreId: true } });
  const catIds = categories
    .filter((c) => {
      const k = classify(c.playStoreId);
      if (store !== 'all' && k.store !== store) return false;
      if (type === 'games' && !k.isGame) return false;
      if (type === 'apps' && k.isGame) return false;
      return true;
    })
    .map((c) => c.id);
  const catById = new Map(categories.map((c) => [c.id, c]));

  const rows = await prisma.game.findMany({
    where: {
      deletedAt: null,
      categoryId: { in: catIds },
      lastUpdated: { lte: new Date() },
      ...(SIZES[size].min ? { ratingCount: { gte: SIZES[size].min } } : {}),
    },
    orderBy: { lastUpdated: 'desc' },
    take: 150,
    select: {
      appId: true, title: true, icon: true, version: true, lastUpdated: true, releasedAt: true, score: true, ratingCount: true,
      realInstalls: true, installs: true, estInstalls: true, dailyInstalls: true, categoryId: true,
      category: { select: { name: true } }, developer: { select: { name: true } },
    },
  });
  const data = rows.map((g) => {
    const { store: s } = classify(catById.get(g.categoryId)?.playStoreId);
    return {
      key: `${s}:${bareAppId(g.appId)}`,
      path: appPath(s, g.appId),
      store: s,
      title: g.title,
      icon: g.icon || '/logo.svg',
      developer: g.developer?.name || '',
      category: g.category?.name || '',
      version: g.version && g.version !== '—' ? g.version : null,
      updated: g.lastUpdated.toISOString(),
      released: g.releasedAt ? g.releasedAt.toISOString() : null,
      score: Number(g.score || 0),
      ratings: Number(g.ratingCount || 0),
      installs: s === 'ios' ? Number(g.estInstalls || 0) : Number(g.realInstalls || g.installs || 0),
      installsEstimated: s === 'ios',
    };
  });
  cache.set(key, { at: Date.now(), data });
  return data;
}
