import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { bareAppId, appPath } from '@/lib/appKey';

// Apps that disappeared from the stores (the crawler's refresh marks them with deletedAt).
// Old iOS rows without the "ios:" key prefix were retired by a data migration, not removed by Apple,
// so they are left out.
const REAL = `NOT (c.playStoreId LIKE 'IOS_%' AND g.appId NOT LIKE 'ios:%')`;
let memo = null;

export async function getRemovalStats() {
  if (memo && Date.now() - memo.at < 15 * 60 * 1000) return memo.data;
  await ensureSchema();
  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const [byDay, byCat, recent] = await Promise.all([
    prisma.$queryRawUnsafe(
      `SELECT substr(g.deletedAt, 1, 10) AS day, c.playStoreId, COUNT(*) AS n FROM "Game" g JOIN "Category" c ON c.id = g.categoryId
        WHERE g.deletedAt >= ? AND ${REAL} GROUP BY day, c.playStoreId`,
      since
    ),
    prisma.$queryRawUnsafe(
      `SELECT c.name, c.playStoreId, COUNT(*) AS n, SUM(g.ratingCount) AS ratings FROM "Game" g JOIN "Category" c ON c.id = g.categoryId
        WHERE g.deletedAt >= ? AND ${REAL} GROUP BY c.id ORDER BY n DESC LIMIT 20`,
      since
    ),
    prisma.$queryRawUnsafe(
      `SELECT g.appId, g.title, g.icon, g.deletedAt, g.releasedAt, g.ratingCount, g.realInstalls, g.installs, g.estInstalls, c.playStoreId, c.name AS category, d.name AS developer
         FROM "Game" g JOIN "Category" c ON c.id = g.categoryId JOIN "Developer" d ON d.id = g.developerId
        WHERE g.deletedAt >= ? AND ${REAL} ORDER BY g.deletedAt DESC LIMIT 150`,
      since
    ),
  ]);

  const days = new Map();
  let android = 0;
  let ios = 0;
  for (const r of byDay) {
    const { store } = classify(r.playStoreId);
    if (!days.has(r.day)) days.set(r.day, { month: r.day, android: 0, ios: 0 });
    days.get(r.day)[store] += Number(r.n);
    if (store === 'ios') ios += Number(r.n);
    else android += Number(r.n);
  }
  const data = {
    totals: { android, ios },
    perDay: Array.from(days.values()).sort((a, b) => a.month.localeCompare(b.month)),
    categories: byCat.map((r) => ({ name: r.name, store: classify(r.playStoreId).store, apps: Number(r.n), ratings: Number(r.ratings || 0) })),
    recent: recent.map((r) => {
      const { store } = classify(r.playStoreId);
      return {
        key: `${store}:${bareAppId(r.appId)}`,
        path: appPath(store, r.appId),
        store,
        title: r.title,
        icon: r.icon || '/logo.svg',
        developer: r.developer,
        category: r.category,
        removedAt: r.deletedAt,
        releasedAt: r.releasedAt,
        ratings: Number(r.ratingCount || 0),
        installs: store === 'ios' ? Number(r.estInstalls || 0) : Number(r.realInstalls || r.installs || 0),
        installsEstimated: store === 'ios',
      };
    }),
  };
  memo = { at: Date.now(), data };
  return data;
}
