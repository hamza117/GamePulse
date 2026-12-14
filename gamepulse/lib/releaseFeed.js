import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { bareAppId, appPath } from '@/lib/appKey';

// Step 6: the Release Radar feed. New releases grouped by day, filterable by store, type and
// developer tags (computed by the crawler in scripts/lib/developerTags.cjs).

export const TAGS = {
  hit: { label: 'Hit maker', hint: 'Developer has an app with 1M+ installs' },
  publisher: { label: 'Publisher', hint: 'Developer has 10+ apps' },
  new: { label: 'New developer', hint: '3 or fewer apps, all from the last 90 days' },
};
export const DAY_OPTIONS = [3, 7, 14, 30];
const PAGE_SIZE = 120;
const DAY_MS = 24 * 3600 * 1000;

export function readFeedParams(sp) {
  const one = (k) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]);
  const store = ['ios', 'android'].includes(one('store')) ? one('store') : 'all';
  const type = ['games', 'apps'].includes(one('type')) ? one('type') : one('type') === 'all' ? 'all' : 'games';
  const tags = String(one('tags') || '')
    .split(',')
    .filter((t) => TAGS[t]);
  const days = DAY_OPTIONS.includes(Number(one('days'))) ? Number(one('days')) : 7;
  const page = Math.min(Math.max(parseInt(one('page'), 10) || 1, 1), 20);
  return { store, type, tags, days, page };
}

function parseTags(s) {
  return String(s || '')
    .split(',')
    .filter((t) => TAGS[t]);
}

export async function getReleaseFeed({ store, type, tags, days, page }) {
  await ensureSchema();
  const categories = await prisma.category.findMany({ select: { id: true, name: true, playStoreId: true } });
  const catById = new Map(categories.map((c) => [c.id, c]));
  const categoryIds = categories
    .filter((c) => {
      const k = classify(c.playStoreId);
      return (store === 'all' || k.store === store) && (type === 'all' || k.isGame === (type === 'games'));
    })
    .map((c) => c.id);

  const now = new Date();
  const where = {
    deletedAt: null,
    categoryId: { in: categoryIds },
    releasedAt: { gte: new Date(now.getTime() - days * DAY_MS), lte: now },
    // Any of the selected tags
    ...(tags.length ? { OR: tags.map((t) => ({ developer: { tags: { contains: `,${t},` } } })) } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.game.findMany({
      where,
      orderBy: [{ releasedAt: 'desc' }, { id: 'asc' }],
      take: PAGE_SIZE * page,
      select: {
        appId: true,
        title: true,
        icon: true,
        score: true,
        ratingCount: true,
        installs: true,
        realInstalls: true,
        estInstalls: true,
        price: true,
        offersIAP: true,
        releasedAt: true,
        categoryId: true,
        developer: { select: { name: true, tags: true, appCount: true } },
      },
    }),
    prisma.game.count({ where }),
  ]);

  const items = rows.map((g) => {
    const cat = catById.get(g.categoryId);
    const { store: s, isGame } = classify(cat?.playStoreId);
    return {
      id: `${s}:${bareAppId(g.appId)}`,
      path: appPath(s, g.appId),
      store: s,
      isGame,
      title: g.title,
      icon: g.icon || '/logo.svg',
      category: cat?.name || (isGame ? 'Game' : 'App'),
      developer: g.developer?.name || 'Unknown Developer',
      developerApps: g.developer?.appCount ?? null,
      tags: parseTags(g.developer?.tags),
      score: Number(g.score || 0),
      ratings: Number(g.ratingCount || 0),
      installs: s === 'ios' ? null : Number(g.realInstalls || g.installs || 0),
      estInstalls: s === 'ios' && g.estInstalls != null ? Number(g.estInstalls) : null,
      price: Number(g.price || 0),
      offersIAP: !!g.offersIAP,
      releasedAt: g.releasedAt.toISOString(),
      url:
        s === 'ios'
          ? `/api/app-link?bundleId=${encodeURIComponent(bareAppId(g.appId))}&title=${encodeURIComponent(g.title || '')}`
          : `https://play.google.com/store/apps/details?id=${encodeURIComponent(g.appId)}`,
    };
  });

  // Group by UTC day (store release dates are days)
  const groups = [];
  for (const item of items) {
    const day = item.releasedAt.slice(0, 10);
    if (groups.length === 0 || groups[groups.length - 1].day !== day) groups.push({ day, items: [] });
    groups[groups.length - 1].items.push(item);
  }
  return { groups, total, shown: items.length, hasMore: items.length < total };
}
