import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { appPath, developerPath } from '@/lib/appKey';
import { computeGameStats } from '@/scripts/lib/gameStats.cjs';

// Reads the game market statistics the crawler saves once a day (CrawlState "stats.games").
// If they were never computed, computes them once here and saves them.
const asClient = {
  execute: async (q) => {
    const { sql, args = [] } = typeof q === 'string' ? { sql: q } : q;
    return { rows: await prisma.$queryRawUnsafe(sql, ...args) };
  },
};

let memo = null;
async function loadRaw() {
  if (memo && Date.now() - memo.at < 30 * 60 * 1000) return memo.raw;
  await ensureSchema();
  const rows = await prisma.$queryRawUnsafe(`SELECT value FROM "CrawlState" WHERE key = 'stats.games'`);
  let raw = rows.length ? JSON.parse(rows[0].value) : null;
  if (!raw) {
    raw = await computeGameStats(asClient);
    await prisma.$executeRawUnsafe(
      `INSERT INTO "CrawlState" (key, value, updatedAt) VALUES ('stats.games', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
      JSON.stringify(raw),
      new Date().toISOString()
    );
  }
  memo = { at: Date.now(), raw };
  return raw;
}

const n = (v) => Number(v || 0);
// One genre name across both stores; games whose store genre is unknown go to "Other"
const genreName = (playStoreId, name) => (playStoreId === 'IOS_GAME' || playStoreId === 'GAME' ? 'Other' : name);
export const genreSlug = (name) => encodeURIComponent(name);

function toApp(r, catById) {
  const cat = catById.get(r.categoryId);
  const { store } = classify(cat?.playStoreId);
  return {
    key: `${store}:${r.appId}`,
    path: appPath(store, r.appId),
    store,
    title: r.title,
    icon: r.icon,
    downloads: r.dl == null ? null : n(r.dl),
    revenue: r.rev == null ? null : n(r.rev),
    daily: r.daily == null ? null : n(r.daily),
    growth: r.growth == null ? null : n(r.growth),
    ratings: n(r.ratings),
    releasedAt: r.releasedAt,
    genre: cat ? genreName(cat.playStoreId, cat.name) : '',
  };
}

export const STORES = [['all', 'All stores'], ['android', 'Google Play'], ['ios', 'App Store']];
export const readStore = (v) => (v === 'android' || v === 'ios' ? v : 'all');

export async function getGameGenres(store = 'all') {
  const raw = await loadRaw();
  const catById = new Map(raw.genres.map((g) => [g.categoryId, g]));
  const inStore = (catId) => {
    const c = catById.get(catId);
    return c && (store === 'all' || classify(c.playStoreId).store === store);
  };
  const map = new Map();
  for (const g of raw.genres) {
    if (!inStore(g.categoryId)) continue;
    const name = genreName(g.playStoreId, g.name);
    if (!map.has(name)) map.set(name, { name, games: 0, new30: 0, new90: 0, downloads: 0, revenue: 0, daily: 0, paid: 0, ratings: 0, scoreSum: 0, scoreN: 0, top: [], breakout: [] });
    const m = map.get(name);
    for (const [k, src] of [['games', 'games'], ['new30', 'new30'], ['new90', 'new90'], ['downloads', 'dl'], ['revenue', 'rev'], ['daily', 'daily'], ['paid', 'paid'], ['ratings', 'ratings']]) m[k] += n(g[src]);
    if (g.score) {
      m.scoreSum += n(g.score) * n(g.games);
      m.scoreN += n(g.games);
    }
  }
  for (const [list, key] of [[raw.top, 'top'], [raw.breakout, 'breakout']]) {
    for (const r of list) {
      if (!inStore(r.categoryId)) continue;
      const app = toApp(r, catById);
      map.get(app.genre)?.[key].push(app);
    }
  }
  const total = { games: 0, downloads: 0, revenue: 0, new30: 0 };
  const genres = Array.from(map.values()).map((m) => {
    for (const k of Object.keys(total)) total[k] += m[k];
    return {
      ...m,
      score: m.scoreN ? m.scoreSum / m.scoreN : null,
      rpd: m.downloads ? m.revenue / m.downloads : null,
      top: m.top.sort((a, b) => b.downloads - a.downloads).slice(0, 6),
      breakout: m.breakout.sort((a, b) => b.downloads - a.downloads).slice(0, 6),
    };
  });
  genres.sort((a, b) => (a.name === 'Other') - (b.name === 'Other') || b.revenue - a.revenue);
  return { at: raw.at, total, genres };
}

export async function getGamePublishers() {
  const raw = await loadRaw();
  const catById = new Map(raw.genres.map((g) => [g.categoryId, g]));
  const hits = new Map();
  for (const r of raw.hits) {
    if (!hits.has(r.developerId)) hits.set(r.developerId, []);
    hits.get(r.developerId).push(toApp(r, catById));
  }
  return {
    at: raw.at,
    publishers: raw.publishers.map((p, i) => ({
      rank: i + 1,
      id: p.id,
      name: p.name,
      path: developerPath(p.id),
      games: n(p.games),
      ios: n(p.ios),
      android: n(p.games) - n(p.ios),
      downloads: n(p.dl),
      revenue: n(p.rev),
      daily: n(p.daily),
      ratings: n(p.ratings),
      new90: n(p.new90),
      hits: (hits.get(p.id) || []).sort((a, b) => (b.revenue || 0) - (a.revenue || 0)),
    })),
  };
}
