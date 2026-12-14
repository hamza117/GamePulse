import gplayModule from 'google-play-scraper';

const gplay = gplayModule.default || gplayModule;
const cache = new Map(); // "store:keyword" -> { at, ids }
const TTL = 60 * 60 * 1000;

// Live search order of a store for a keyword (US): Google Play returns about 30 results, the App Store up to 200.
async function searchIds(store, kw) {
  const key = `${store}:${kw}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.ids;
  let ids;
  if (store === 'ios') {
    const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(kw)}&entity=software&country=us&limit=200`, { signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    ids = (j.results || []).filter((a) => a.bundleId).map((a) => a.bundleId);
  } else {
    const list = await gplay.search({ term: kw, num: 100, country: 'us', lang: 'en' });
    ids = list.map((a) => a.appId);
  }
  cache.set(key, { at: Date.now(), ids });
  return ids;
}

// Rank (1-based) of an app for a keyword, or null when it is not in the results we read
export async function getKeywordRank(store, keyword, appId) {
  const kw = String(keyword || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80);
  if (kw.length < 2 || !appId) return { rank: null, checked: 0 };
  const ids = await searchIds(store === 'ios' ? 'ios' : 'android', kw);
  const i = ids.indexOf(appId);
  return { rank: i >= 0 ? i + 1 : null, checked: ids.length };
}
