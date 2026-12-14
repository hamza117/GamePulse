import gplayModule from 'google-play-scraper';
import prisma from '@/lib/prisma';
import { getAppDetail } from '@/lib/appDetail';
import { analyzeDescription } from '@/lib/textAnalysis';
import { normalizeKeyword } from '@/lib/keywords';
import { appPath } from '@/lib/appKey';

const gplay = gplayModule.default || gplayModule;

// Keyword Inspector: which searches an app shows up for. Candidate keywords come from the app's own
// title, its category and the phrases its description repeats, plus Google Play's autocomplete
// for its main words, and any the user adds. Each is searched in the app's store (US); the result is
// the app's position (top 50 on Google Play, top 100 on the App Store), how hard the keyword is
// (how established the top 10 are) and whether Google Play suggests it (a sign people search it).
const cache = new Map();
const TTL = 6 * 3600 * 1000;
const MAX_KEYWORDS = 30;

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]).catch(() => null);
    }
  }));
  return out;
}

const STOP = new Set('the a an and or of for to in on with by from your my our free new best pro lite plus hd app apps game games'.split(' '));
const cleanTitle = (t) => normalizeKeyword(String(t).replace(/[™®©]/g, '').replace(/[:\-–—|!?,.()[\]]+/g, ' '));

function candidates(app, extra) {
  const out = [];
  const add = (k, source) => {
    const kw = normalizeKeyword(k);
    if (kw.length < 3 || kw.split(' ').length > 4 || out.some((x) => x.keyword === kw)) return;
    out.push({ keyword: kw, source });
  };
  extra.forEach((k) => add(k, 'Added by you'));
  const parts = String(app.title).split(/[:\-–—|]/).map(cleanTitle).filter(Boolean);
  parts.forEach((p) => add(p, 'Title'));
  const tw = cleanTitle(app.title).split(' ').filter((w) => w.length > 2 && !STOP.has(w));
  tw.forEach((w) => add(w, 'Title'));
  for (let i = 0; i + 1 < tw.length; i++) add(`${tw[i]} ${tw[i + 1]}`, 'Title');
  const cat = String(app.category || '').toLowerCase().replace(/^games?\s*[-:]?\s*/, '');
  if (cat) add(app.isGame ? `${cat} game` : cat, 'Category');
  if (cat && app.isGame) add(`${cat} games`, 'Category');
  const d = analyzeDescription(app.description, app.title);
  if (d) {
    d.double.slice(0, 8).forEach((p) => add(p.phrase, 'Description'));
    d.triple.slice(0, 4).forEach((p) => add(p.phrase, 'Description'));
  }
  return out;
}

function difficulty(top) {
  const r = top.map((x) => x || 0).sort((a, b) => a - b);
  const median = r.length ? r[Math.floor(r.length / 2)] : 0;
  return Math.max(0, Math.min(100, Math.round((Math.log10(median + 1) / 6) * 100)));
}

async function playRank(kw, appId) {
  const list = await gplay.search({ term: kw, num: 50, country: 'us', lang: 'en' });
  const i = list.findIndex((a) => a.appId === appId);
  return { rank: i >= 0 ? i + 1 : null, results: list.length, top: list.slice(0, 10).map((a) => a.appId), leader: list[0] ? { title: list[0].title, icon: list[0].icon, path: appPath('android', list[0].appId) } : null };
}

async function iosRank(kw, bundleId) {
  const j = await (await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(kw)}&entity=software&country=us&limit=100`, { signal: AbortSignal.timeout(12000) })).json();
  const list = (j.results || []).filter((a) => a.bundleId);
  const i = list.findIndex((a) => a.bundleId === bundleId);
  return {
    rank: i >= 0 ? i + 1 : null,
    results: list.length,
    topRatings: list.slice(0, 10).map((a) => a.userRatingCount || 0),
    leader: list[0] ? { title: list[0].trackName, icon: list[0].artworkUrl100, path: appPath('ios', list[0].bundleId) } : null,
  };
}

export async function inspectApp(store, id, extra = []) {
  const key = `${store}:${id}:${extra.join(',')}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const app = await getAppDetail(store, id);
  if (!app) return null;

  // Grow the list with Google Play autocomplete for the app's two main words
  let list = candidates(app, extra);
  const seeds = list.filter((c) => c.source === 'Title' && !c.keyword.includes(' ')).slice(0, 2).map((c) => c.keyword);
  const sugg = await pool(seeds, 2, (s) => gplay.suggest({ term: s, country: 'us', lang: 'en' }));
  sugg.flat().filter(Boolean).slice(0, 8).forEach((s) => {
    const kw = normalizeKeyword(s);
    if (!list.some((x) => x.keyword === kw)) list.push({ keyword: kw, source: 'Autocomplete' });
  });
  list = list.slice(0, MAX_KEYWORDS);

  // Google Play autocomplete: is the keyword (or a longer search starting with it) suggested?
  const suggested = await pool(list, 6, async (c) => {
    const s = await gplay.suggest({ term: c.keyword, country: 'us', lang: 'en' });
    return s.some((x) => normalizeKeyword(x).startsWith(c.keyword));
  });
  // Apple allows about 20 searches a minute, so the App Store is searched more gently
  const ranks = await pool(list, store === 'ios' ? 3 : 5, (c) => (store === 'ios' ? iosRank(c.keyword, app.appId) : playRank(c.keyword, app.appId)));

  // Google Play search results carry no rating counts: read them from the database
  let ratingsById = new Map();
  if (store !== 'ios') {
    const ids = [...new Set(ranks.flatMap((r) => r?.top || []))];
    const rows = ids.length ? await prisma.game.findMany({ where: { appId: { in: ids } }, select: { appId: true, ratingCount: true } }) : [];
    ratingsById = new Map(rows.map((r) => [r.appId, Number(r.ratingCount || 0)]));
  }

  const rows = list.map((c, i) => {
    const r = ranks[i];
    return {
      ...c,
      rank: r?.rank ?? null,
      checked: !!r,
      results: r?.results ?? 0,
      difficulty: r ? difficulty(store === 'ios' ? r.topRatings : r.top.map((x) => ratingsById.get(x) || 0)) : null,
      suggested: suggested[i] ?? null,
      leader: r?.leader || null,
    };
  });
  rows.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || (a.difficulty ?? 100) - (b.difficulty ?? 100));
  const data = {
    app: { title: app.title, icon: app.icon, path: appPath(store, app.appId), category: app.category, store },
    rows,
    ranked: rows.filter((r) => r.rank).length,
    top10: rows.filter((r) => r.rank && r.rank <= 10).length,
    depth: store === 'ios' ? 100 : 50,
  };
  cache.set(key, { at: Date.now(), data });
  return data;
}
