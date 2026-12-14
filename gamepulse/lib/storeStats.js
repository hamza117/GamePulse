import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { developerPath } from '@/lib/appKey';
import { computeStoreStats } from '@/scripts/lib/storeStats.cjs';

// Reads the market statistics the crawler saves once a day (CrawlState "stats.store").
// If they were never computed, computes them once here and saves them.
const asClient = {
  execute: async (q) => {
    const { sql, args = [] } = typeof q === 'string' ? { sql: q } : q;
    return { rows: await prisma.$queryRawUnsafe(sql, ...args) };
  },
};

let memo = null; // { at, raw }

async function loadRaw() {
  if (memo && Date.now() - memo.at < 30 * 60 * 1000) return memo.raw;
  await ensureSchema();
  const rows = await prisma.$queryRawUnsafe(`SELECT value FROM "CrawlState" WHERE key = 'stats.store'`);
  let raw = rows.length ? JSON.parse(rows[0].value) : null;
  if (!raw) {
    raw = await computeStoreStats(asClient);
    const json = JSON.stringify(raw);
    await prisma.$executeRawUnsafe(
      `INSERT INTO "CrawlState" (key, value, updatedAt) VALUES ('stats.store', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
      json,
      new Date().toISOString()
    );
  }
  memo = { at: Date.now(), raw };
  return raw;
}

const n = (v) => Number(v || 0);

export async function getStoreStats() {
  const raw = await loadRaw();
  const catById = new Map(raw.categories.map((c) => [c.id, c]));
  const blank = () => ({ apps: 0, games: 0, removed: 0, removed30: 0, paid: 0, iap: 0, ads: 0, ratings: 0, installs: 0, estInstalls: 0, revenue: 0, scoreSum: 0, scoreN: 0,
    price: [0, 0, 0, 0, 0], rating: [0, 0, 0, 0, 0], updated: [0, 0, 0, 0] });
  const stores = { android: blank(), ios: blank() };
  const categories = [];

  for (const r of raw.byCategory) {
    const cat = catById.get(r.categoryId);
    if (!cat) continue;
    const { store, isGame } = classify(cat.playStoreId);
    const s = stores[store];
    const apps = n(r.apps);
    s.apps += apps;
    if (isGame) s.games += apps;
    for (const k of ['removed', 'removed30', 'paid', 'iap', 'ads', 'ratings', 'installs', 'estInstalls', 'revenue']) s[k] += n(r[k]);
    if (r.avgScore) {
      const rated = apps - n(r.r0);
      s.scoreSum += n(r.avgScore) * rated;
      s.scoreN += rated;
    }
    s.price = s.price.map((v, i) => v + n([apps - n(r.paid), r.p1, r.p5, r.p10, r.p10plus][i]));
    s.rating = s.rating.map((v, i) => v + n([r.r0, r.r3, r.r4, r.r45, r.r5][i]));
    s.updated = s.updated.map((v, i) => v + n([r.u30, r.u90, r.u365, r.uOld][i]));
    if (apps > 0)
      categories.push({ store, isGame, name: cat.name, apps, paid: n(r.paid), avgScore: r.avgScore ? n(r.avgScore) : null, ratings: n(r.ratings),
        installs: store === 'ios' ? n(r.estInstalls) : n(r.installs), revenue: n(r.revenue) });
  }
  for (const s of Object.values(stores)) s.avgScore = s.scoreN ? s.scoreSum / s.scoreN : null;

  // Releases per month for the last 24 months, by store
  const monthMap = new Map();
  for (const r of raw.releases) {
    const cat = catById.get(r.categoryId);
    if (!cat || !r.m) continue;
    const { store } = classify(cat.playStoreId);
    if (!monthMap.has(r.m)) monthMap.set(r.m, { month: r.m, android: 0, ios: 0 });
    monthMap.get(r.m)[store] += n(r.n);
  }
  const thisMonth = new Date().toISOString().slice(0, 7);
  const releases = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month)).filter((m) => m.month <= thisMonth).slice(-24);

  return {
    at: raw.at,
    stores,
    categories: categories.sort((a, b) => b.apps - a.apps),
    releases,
    developers: raw.developers.map((d) => ({ name: d.name, path: developerPath(d.id), apps: n(d.apps), ratings: n(d.ratings) })),
  };
}
