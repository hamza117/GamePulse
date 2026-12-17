import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { bareAppId, appPath } from '@/lib/appKey';
import { getLiveChart, LIVE_CATEGORIES } from '@/lib/liveCharts';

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

// Countries whose charts the crawler reads (US charts are in ChartRank, the rest in ChartList)
export const COUNTRY_CODES = ['us', 'gb', 'ca', 'au', 'de', 'fr', 'jp', 'kr', 'br', 'mx', 'in', 'it', 'es', 'tr', 'id', 'ph', 'th', 'vn', 'sa', 'nl'];
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
export const countryName = (code) => {
  try {
    return regionNames.of(code.toUpperCase());
  } catch {
    return code.toUpperCase();
  }
};
export const COUNTRIES = COUNTRY_CODES.map((code) => ({ key: code, label: countryName(code) }));

const prettyCategory = (c) =>
  c === 'GAME' ? 'All games' : c === 'APPLICATION' ? 'All apps' : c === 'games' ? 'Games' : c === 'apps' ? 'Apps' : c.replace(/^GAME_/, '').replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) + (c.startsWith('GAME_') ? ' games' : '');

export function readChartParams(sp) {
  const store = sp.store === 'ios' ? 'ios' : 'play';
  const lists = LISTS[store].map((l) => l.key);
  const list = lists.includes(sp.list) ? sp.list : lists[0];
  const cat = typeof sp.cat === 'string' && /^[A-Za-z_]+$/.test(sp.cat) ? sp.cat : store === 'ios' ? 'games' : 'GAME';
  const country = COUNTRY_CODES.includes(sp.country) ? sp.country : 'us';
  return { store, list, cat, country };
}

// Which categories have data for this store + list (newest day first)
export async function getChartCategories(store, list, country = 'us') {
  const fallback = () => LIVE_CATEGORIES[store].map((key) => ({ key, label: prettyCategory(key), day: null }));
  try {
    const found = await dbChartCategories(store, list, country);
    return found.length ? found : fallback();
  } catch {
    return fallback(); // database unavailable: the categories the live charts can show
  }
}

async function dbChartCategories(store, list, country) {
  await ensureSchema();
  const rows = country !== 'us'
    ? await prisma.$queryRawUnsafe(`SELECT chart, MAX(day) AS day FROM "ChartList" WHERE chart LIKE ? GROUP BY chart`, `${store}:%:${list}:${country}`)
    : await prisma.$queryRawUnsafe(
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

// A country chart from ChartList: ranks come from the saved order; only apps we know are shown
async function getCountryChart({ store, list, cat, country }) {
  const chart = `${store}:${cat}:${list}:${country}`;
  const lists = await prisma.$queryRawUnsafe(`SELECT day, ids FROM "ChartList" WHERE chart = ? ORDER BY day DESC LIMIT 2`, chart);
  if (!lists.length) return { chart, day: null, previousDay: null, rows: [] };
  const parse = (ids) => String(ids).split(',').filter(Boolean);
  const ids = parse(lists[0].ids).slice(0, 200);
  const prevRank = new Map(lists[1] ? parse(lists[1].ids).map((id, i) => [id, i + 1]) : []);
  const games = ids.length
    ? await prisma.$queryRawUnsafe(
        `SELECT g.appId, g.title, g.icon, g.score, g.ratingCount, g.installs, g.realInstalls, g.estInstalls, g.dailyInstalls,
                g.estMonthlyRevenue, g.releasedAt, c.playStoreId, c.name AS category, d.name AS developer
           FROM "Game" g JOIN "Category" c ON c.id = g.categoryId JOIN "Developer" d ON d.id = g.developerId
          WHERE g.appId IN (${ids.map(() => '?').join(',')})`,
        ...ids
      )
    : [];
  const byId = new Map(games.map((g) => [g.appId, g]));
  const rows = [];
  ids.forEach((id, i) => {
    const g = byId.get(id);
    if (!g) return;
    const prev = prevRank.get(id);
    rows.push({ ...g, rank: i + 1, prevRank: lists[1] ? prev ?? null : undefined });
  });
  return { chart, day: lists[0].day, previousDay: lists[1]?.day || null, rows: rows.map(toChartRow(lists[1]?.day || null)) };
}

const toChartRow = (previousDay) => (r) => {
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
};

// Saved chart from the database; read live from the store when the database fails or has no reading yet
export async function getChart(p) {
  const saved = await dbChart(p).catch(() => null);
  if (saved?.rows.length) return saved;
  const rows = await getLiveChart(p);
  return { chart: `${p.store}:${p.cat}:${p.list}`, day: null, previousDay: null, rows, live: rows.length > 0 };
}

async function dbChart({ store, list, cat, country = 'us' }) {
  await ensureSchema();
  if (country !== 'us') return getCountryChart({ store, list, cat, country });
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
    rows: rows.map(toChartRow(previousDay)),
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

// The app's rank in other countries' charts (latest reading of each, last 3 days)
export async function getAppCountryRanks(dbKey) {
  await ensureSchema();
  const since = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  const needle = `,${dbKey},`;
  const rows = await prisma.$queryRawUnsafe(
    `SELECT chart, day, ids FROM "ChartList" WHERE day >= ? AND instr(ids, ?) > 0 ORDER BY day DESC`,
    since,
    needle
  );
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    if (seen.has(r.chart)) continue;
    seen.add(r.chart);
    const [store, cat, list, country] = String(r.chart).split(':');
    const rank = String(r.ids).split(',').filter(Boolean).indexOf(dbKey) + 1;
    if (!rank) continue;
    out.push({
      chart: r.chart,
      country,
      countryName: countryName(country),
      label: `${LISTS[store]?.find((l) => l.key === list)?.label || list} · ${prettyCategory(cat)}`,
      href: `/top-charts?store=${store}&list=${list}&cat=${cat}&country=${country}`,
      rank,
      day: r.day,
    });
  }
  return out.sort((a, b) => a.rank - b.rank);
}
