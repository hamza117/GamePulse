import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { bareAppId, appPath } from '@/lib/appKey';

// Top charts from the ChartRank table (the crawlers save each store chart's order once per day).
// Chart keys: "play:<CATEGORY>:<TOP_FREE|TOP_PAID|GROSSING>" and "ios:<games|apps>:<TOP_FREE_IOS|...>".

export const LISTS = {
  play: [
    { key: 'TOP_FREE', label: 'Top free' },
    { key: 'GROSSING', label: 'Top grossing' },
    { key: 'TOP_PAID', label: 'Top paid' },
  ],
  ios: [
    { key: 'TOP_FREE_IOS', label: 'Top free' },
    { key: 'TOP_GROSSING_IOS', label: 'Top grossing' },
    { key: 'TOP_PAID_IOS', label: 'Top paid' },
    { key: 'NEW_FREE_IOS', label: 'New free' },
    { key: 'NEW_PAID_IOS', label: 'New paid' },
  ],
};

const prettyCategory = (c) =>
  c === 'GAME' ? 'All games' : c === 'APPLICATION' ? 'All apps' : c === 'games' ? 'Games' : c === 'apps' ? 'Apps' : c.replace(/^GAME_/, '').replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) + (c.startsWith('GAME_') ? ' games' : '');

export function readChartParams(sp) {
  const store = sp.store === 'ios' ? 'ios' : 'play';
  const lists = LISTS[store].map((l) => l.key);
  const list = lists.includes(sp.list) ? sp.list : lists[0];
  const cat = typeof sp.cat === 'string' && /^[A-Za-z_]+$/.test(sp.cat) ? sp.cat : store === 'ios' ? 'games' : 'GAME';
  return { store, list, cat };
}

// Which categories have data for this store + list (newest day first)
export async function getChartCategories(store, list) {
  await ensureSchema();
  const rows = await prisma.$queryRawUnsafe(
    `SELECT chart, MAX(day) AS day FROM "ChartRank" WHERE chart LIKE ? GROUP BY chart`,
    `${store}:%:${list}`
  );
  return rows
    .map((r) => {
      const cat = String(r.chart).split(':')[1];
      return { key: cat, label: prettyCategory(cat), day: r.day };
    })
    .sort((a, b) => (['GAME', 'APPLICATION', 'games', 'apps'].indexOf(b.key) - ['GAME', 'APPLICATION', 'games', 'apps'].indexOf(a.key)) || a.label.localeCompare(b.label));
}

export async function getChart({ store, list, cat }) {
  await ensureSchema();
  const chart = `${store}:${cat}:${list}`;
  const days = await prisma.$queryRawUnsafe(`SELECT DISTINCT day FROM "ChartRank" WHERE chart = ? ORDER BY day DESC LIMIT 2`, chart);
  if (!days.length) return { chart, day: null, previousDay: null, rows: [] };
  const [day, previousDay] = [days[0].day, days[1]?.day || null];

  const rows = await prisma.$queryRawUnsafe(
    `SELECT r.rank, r.appId, p.rank AS prevRank,
            g.title, g.icon, g.score, g.ratingCount, g.installs, g.realInstalls, g.estInstalls, g.dailyInstalls,
            g.estMonthlyRevenue, g.releasedAt, c.playStoreId, c.name AS category, d.name AS developer
       FROM "ChartRank" r
       JOIN "Game" g ON g.appId = r.appId
       JOIN "Category" c ON c.id = g.categoryId
       JOIN "Developer" d ON d.id = g.developerId
       LEFT JOIN "ChartRank" p ON p.chart = r.chart AND p.day = ? AND p.appId = r.appId
      WHERE r.chart = ? AND r.day = ?
      ORDER BY r.rank
      LIMIT 200`,
    previousDay || '',
    chart,
    day
  );
  return {
    chart,
    day,
    previousDay,
    rows: rows.map((r) => {
      const { store: s } = classify(r.playStoreId);
      const prev = r.prevRank == null ? null : Number(r.prevRank);
      return {
        rank: Number(r.rank),
        change: previousDay ? (prev == null ? 'new' : prev - Number(r.rank)) : null,
        key: `${s}:${bareAppId(r.appId)}`,
        path: appPath(s, r.appId),
        store: s,
        title: r.title,
        icon: r.icon || '/logo.svg',
        developer: r.developer,
        category: r.category,
        score: Number(r.score || 0),
        ratings: Number(r.ratingCount || 0),
        installs: s === 'ios' ? Number(r.estInstalls || 0) : Number(r.realInstalls || r.installs || 0),
        installsEstimated: s === 'ios',
        dailyInstalls: r.dailyInstalls == null ? null : Number(r.dailyInstalls),
        estMonthlyRevenue: r.estMonthlyRevenue == null ? null : Number(r.estMonthlyRevenue),
      };
    }),
  };
}

// Where one app stands in the store charts: latest rank per chart, best rank and days charted in the
// last 30 days. `dbKey` is the Game.appId ("ios:<bundleId>" or the Play package).
export async function getAppChartRanks(dbKey) {
  await ensureSchema();
  const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const rows = await prisma.$queryRawUnsafe(
    `SELECT chart, day, rank FROM "ChartRank" WHERE appId = ? AND day >= ? ORDER BY day ASC`,
    dbKey,
    since
  );
  const byChart = new Map();
  for (const r of rows) {
    if (!byChart.has(r.chart)) byChart.set(r.chart, []);
    byChart.get(r.chart).push({ day: r.day, rank: Number(r.rank) });
  }
  const out = [];
  for (const [chart, days] of byChart) {
    const [store, cat, list] = chart.split(':');
    const listLabel = LISTS[store]?.find((l) => l.key === list)?.label || list;
    const last = days[days.length - 1];
    const prev = days.length > 1 ? days[days.length - 2] : null;
    out.push({
      chart,
      label: `${listLabel} · ${prettyCategory(cat)}`,
      href: `/top-charts?store=${store}&list=${list}&cat=${cat}`,
      rank: last.rank,
      day: last.day,
      change: prev ? prev.rank - last.rank : null,
      best: Math.min(...days.map((d) => d.rank)),
      days: days.length,
      history: days,
    });
  }
  // Latest readings first, then the best positions
  return out.sort((a, b) => b.day.localeCompare(a.day) || a.rank - b.rank);
}
