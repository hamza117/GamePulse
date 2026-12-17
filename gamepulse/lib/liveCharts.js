import gplayModule from 'google-play-scraper';

const gplay = gplayModule.default || gplayModule;

// Store charts read live from Apple and Google, for when the database can't answer (or has no reading
// of a chart yet). No installs or revenue here: those come from the database. Rows link to the store,
// since the site's own app pages need the database too.
const IOS_GENRES = {
  games: 6014, GAME_ACTION: 7001, GAME_ADVENTURE: 7002, GAME_CASUAL: 7003, GAME_BOARD: 7004, GAME_CARD: 7005,
  GAME_CASINO: 7006, GAME_FAMILY: 7009, GAME_MUSIC: 7011, GAME_PUZZLE: 7012, GAME_RACING: 7013,
  GAME_ROLE_PLAYING: 7014, GAME_SIMULATION: 7015, GAME_SPORTS: 7016, GAME_STRATEGY: 7017, GAME_TRIVIA: 7018, GAME_WORD: 7019,
  apps: null,
};
const IOS_FEEDS = { TOP_FREE_IOS: 'topfreeapplications', TOP_PAID_IOS: 'toppaidapplications', TOP_GROSSING_IOS: 'topgrossingapplications' };
export const LIVE_CATEGORIES = {
  ios: Object.keys(IOS_GENRES),
  play: Object.values(gplay.category).filter((c) => /^GAME/.test(c) || c === 'APPLICATION'),
};

const cache = new Map();
const TTL = 15 * 60 * 1000;

async function iosChart(list, cat, country) {
  const feed = IOS_FEEDS[list];
  if (!feed || !(cat in IOS_GENRES)) return [];
  const genre = IOS_GENRES[cat] ? `/genre=${IOS_GENRES[cat]}` : '';
  const r = await fetch(`https://itunes.apple.com/${country}/rss/${feed}/limit=100${genre}/json`, { signal: AbortSignal.timeout(10000) });
  const entries = (await r.json()).feed?.entry || [];
  return entries.map((e, i) => {
    const id = e.id?.attributes?.['im:id'];
    return {
      rank: i + 1,
      key: `ios:${e.id?.attributes?.['im:bundleId'] || id}`,
      path: `https://apps.apple.com/${country}/app/id${id}`,
      store: 'ios',
      title: e['im:name']?.label,
      icon: (e['im:image'] || []).slice(-1)[0]?.label || '/logo.svg',
      developer: e['im:artist']?.label || '',
      category: e.category?.attributes?.label || '',
    };
  });
}

async function playChart(list, cat, country) {
  const apps = await gplay.list({ category: cat, collection: list, country, num: 100 });
  return apps.map((a, i) => ({
    rank: i + 1,
    key: `android:${a.appId}`,
    path: a.url || `https://play.google.com/store/apps/details?id=${encodeURIComponent(a.appId)}`,
    store: 'android',
    title: a.title,
    icon: a.icon || '/logo.svg',
    developer: a.developer || '',
    category: '',
    score: Number(a.score || 0),
  }));
}

// Same row shape as lib/charts.js toChartRow, without the database-only numbers
export async function getLiveChart({ store, list, cat, country = 'us' }) {
  const key = `${store}:${list}:${cat}:${country}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.rows;
  const rows = (await (store === 'ios' ? iosChart(list, cat, country) : playChart(list, cat, country)).catch(() => [])).map((r) => ({
    change: null, score: 0, ratings: 0, installs: 0, installsEstimated: false, dailyInstalls: null, estMonthlyRevenue: null, ...r,
  }));
  if (rows.length) cache.set(key, { at: Date.now(), rows });
  return rows;
}
