import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { appPath } from '@/lib/appKey';
import { countryName } from '@/lib/charts';

// Soft launches: games in other countries' charts that the US store doesn't have (SoftLaunch table,
// filled by the game crawler). A game that later shows up in the US store has "gone global".
// Common soft-launch markets; games seen only elsewhere (e.g. only Japan or Korea) are usually regional.
export const TEST_MARKETS = ['ca', 'au', 'ph', 'nl', 'gb'];
// Real-money gambling apps are missing from the US store for legal reasons, not because they're testing
const REAL_MONEY = /real money|sportsbook|betting|\bbet\b|online casino|stake\b/i;
export const VIEWS = { soft: 'In soft launch', global: 'Went global', regional: 'Regional games' };

const parse = (r) => {
  const countries = String(r.countries || '').split(',').filter(Boolean);
  const store = r.store === 'ios' ? 'ios' : 'android';
  return {
    key: r.appId,
    store,
    title: r.title,
    icon: r.icon,
    developer: r.developer,
    genre: r.genre,
    url: r.url,
    countries,
    countryNames: countries.map(countryName),
    testMarket: countries.some((c) => TEST_MARKETS.includes(c)),
    bestRank: r.bestRank == null ? null : Number(r.bestRank),
    releasedAt: r.releasedAt,
    firstSeen: r.firstSeen,
    lastSeen: r.lastSeen,
    globalAt: r.globalAt || null,
    path: r.globalAt ? appPath(store, r.appId) : null,
  };
};

export async function getSoftLaunches({ view = 'soft', store = 'all' } = {}) {
  await ensureSchema();
  const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
  const storeSql = store === 'all' ? '' : ` AND s.store = '${store === 'ios' ? 'ios' : 'android'}'`;
  if (view === 'global') {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT s.*, g.createdAt AS globalAt FROM "SoftLaunch" s JOIN "Game" g ON g.appId = s.appId
        WHERE g.deletedAt IS NULL AND substr(g.createdAt, 1, 10) >= s.firstSeen${storeSql}
        ORDER BY g.createdAt DESC LIMIT 300`
    );
    return rows.map((r) => parse({ ...r, globalAt: new Date(r.globalAt).toISOString() }));
  }
  const rows = await prisma.$queryRawUnsafe(
    `SELECT s.* FROM "SoftLaunch" s LEFT JOIN "Game" g ON g.appId = s.appId AND g.deletedAt IS NULL
      WHERE g.id IS NULL AND s.lastSeen >= ?${storeSql}
      ORDER BY s.firstSeen DESC, s.bestRank ASC LIMIT 1500`,
    since
  );
  return rows
    .map(parse)
    .filter((r) => !REAL_MONEY.test(r.title || ''))
    .filter((r) => (view === 'regional' ? !r.testMarket : r.testMarket))
    .slice(0, 400);
}
