import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { bareAppId, appPath, developerPath } from '@/lib/appKey';

// Apps that moved to a different developer account, newest first (detected by the crawler when it
// re-reads an app and the store lists another developer than before).
export async function getTransfers({ store = 'all', limit = 200 } = {}) {
  await ensureSchema();
  const rows = await prisma.$queryRawUnsafe(
    `SELECT t.appId, t.detectedAt, f.id AS fromId, f.name AS fromName, d.id AS toId, d.name AS toName,
            g.title, g.icon, g.score, g.ratingCount, g.realInstalls, g.installs, g.estInstalls, g.dailyInstalls,
            c.playStoreId, c.name AS category
       FROM "AppTransfer" t
       JOIN "Game" g ON g.appId = t.appId
       JOIN "Category" c ON c.id = g.categoryId
       JOIN "Developer" f ON f.id = t.fromDeveloperId
       JOIN "Developer" d ON d.id = t.toDeveloperId
      ORDER BY t.detectedAt DESC
      LIMIT ?`,
    limit * 2
  );
  return rows
    .map((r) => {
      const { store: s, isGame } = classify(r.playStoreId);
      return {
        key: `${s}:${bareAppId(r.appId)}:${r.detectedAt}`,
        path: appPath(s, r.appId),
        store: s,
        isGame,
        title: r.title,
        icon: r.icon || '/logo.svg',
        category: r.category,
        detectedAt: r.detectedAt,
        from: { name: r.fromName, path: developerPath(r.fromId) },
        to: { name: r.toName, path: developerPath(r.toId) },
        score: Number(r.score || 0),
        ratings: Number(r.ratingCount || 0),
        installs: s === 'ios' ? Number(r.estInstalls || 0) : Number(r.realInstalls || r.installs || 0),
        installsEstimated: s === 'ios',
      };
    })
    .filter((r) => store === 'all' || r.store === store)
    .slice(0, limit);
}
