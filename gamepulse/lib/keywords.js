import { after } from 'next/server';
import gplayModule from 'google-play-scraper';
import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { appPath, bareAppId } from '@/lib/appKey';
import { createBulkStore } from '@/scripts/lib/bulkStore.cjs';
import { playRecord, iosRecord } from '@/scripts/lib/discovery.cjs';

const gplay = gplayModule.default || gplayModule;

// Keyword research from live store data: Google Play autocomplete, and the apps that rank for the
// keyword in Google Play and App Store search (US), with installs/ratings/revenue for each.
// Apps we did not know yet are saved to the database after the response.

const cache = new Map(); // keyword -> { at, data }
const TTL = 6 * 3600 * 1000;
const withTimeout = (p, ms, fallback) => Promise.race([p, new Promise((r) => setTimeout(() => r(fallback), ms))]);

async function pool(items, limit, fn) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]).catch(() => null);
    }
  }));
  return out;
}

export function normalizeKeyword(q) {
  return String(q || '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80);
}

const titleMatches = (title, kw) => {
  const t = String(title || '').toLowerCase();
  return kw.split(' ').every((w) => t.includes(w));
};

// Difficulty 0-100 from how established the top 10 are (median ratings on a log scale: 1M+ ratings = 100)
function keywordStats(rows, kw) {
  const top = rows.slice(0, 10);
  const ratings = top.map((r) => r.ratings || 0).sort((a, b) => a - b);
  const median = ratings.length ? ratings[Math.floor(ratings.length / 2)] : 0;
  return {
    results: rows.length,
    titleMatches: top.filter((r) => titleMatches(r.title, kw)).length,
    medianRatings: median,
    avgScore: top.length ? top.reduce((a, r) => a + (r.score || 0), 0) / top.length : null,
    difficulty: Math.max(0, Math.min(100, Math.round((Math.log10(median + 1) / 6) * 100))),
    games: top.filter((r) => r.isGame).length,
  };
}

async function dbRows(appIds) {
  if (!appIds.length) return new Map();
  await ensureSchema();
  const games = await prisma.game.findMany({
    where: { appId: { in: appIds } },
    select: { appId: true, realInstalls: true, installs: true, estInstalls: true, dailyInstalls: true, estMonthlyRevenue: true, ratingCount: true, category: { select: { playStoreId: true, name: true } } },
  });
  return new Map(games.map((g) => [g.appId, g]));
}

async function playResults(kw) {
  const list = await withTimeout(gplay.search({ term: kw, num: 30, country: 'us', lang: 'en' }).catch(() => []), 12000, []);
  const ids = list.map((a) => a.appId);
  const known = await dbRows(ids);
  const missing = ids.filter((id) => !known.has(id));
  const details = await withTimeout(pool(missing, 8, (appId) => gplay.app({ appId, country: 'us' })), 15000, []);
  const fresh = new Map(details.filter(Boolean).map((a) => [a.appId, playRecord(a)]));
  const rows = list.map((a, i) => {
    const g = known.get(a.appId);
    const f = fresh.get(a.appId);
    const cls = g ? classify(g.category?.playStoreId) : { isGame: String(f?.genreId || '').startsWith('GAME') };
    return {
      rank: i + 1,
      store: 'android',
      key: `android:${a.appId}`,
      path: g || f ? appPath('android', a.appId) : `https://play.google.com/store/apps/details?id=${encodeURIComponent(a.appId)}`,
      internal: !!(g || f),
      title: a.title,
      developer: a.developer,
      icon: a.icon,
      score: a.score || 0,
      ratings: g ? Number(g.ratingCount || 0) : f ? f.ratings : null,
      installs: g ? Number(g.realInstalls || g.installs || 0) : f ? f.realInstalls || f.installs : null,
      dailyInstalls: g?.dailyInstalls ?? null,
      revenue: g?.estMonthlyRevenue ?? null,
      isGame: !!cls.isGame,
      category: g?.category?.name || f?.genreName || '',
    };
  });
  return { rows, save: Array.from(fresh.values()) };
}

async function iosResults(kw) {
  const res = await withTimeout(
    fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(kw)}&entity=software&country=us&limit=30`, { signal: AbortSignal.timeout(12000) })
      .then((r) => r.json())
      .catch(() => ({ results: [] })),
    13000,
    { results: [] }
  );
  const apps = (res.results || []).filter((a) => a.trackName && a.bundleId);
  const records = apps.map(iosRecord);
  const known = await dbRows(records.map((r) => r.appId));
  const rows = records.map((r, i) => {
    const g = known.get(r.appId);
    return {
      rank: i + 1,
      store: 'ios',
      key: `ios:${bareAppId(r.appId)}`,
      path: appPath('ios', r.appId),
      internal: true,
      title: r.title,
      developer: r.developer,
      icon: r.icon,
      score: r.score || 0,
      ratings: r.ratings,
      installs: g?.estInstalls ?? null,
      installsEstimated: true,
      dailyInstalls: null,
      revenue: g?.estMonthlyRevenue ?? null,
      isGame: String(r.genreId).startsWith('IOS_GAME'),
      category: r.genreName,
    };
  });
  return { rows, save: records.filter((r) => !known.has(r.appId)) };
}

export async function getKeywordReport(q) {
  const kw = normalizeKeyword(q);
  if (kw.length < 2) return null;
  const hit = cache.get(kw);
  if (hit && Date.now() - hit.at < TTL) return hit.data;

  const [suggestions, play, ios] = await Promise.all([
    withTimeout(gplay.suggest({ term: kw, country: 'us', lang: 'en' }).catch(() => []), 6000, []),
    playResults(kw),
    iosResults(kw),
  ]);

  const data = {
    keyword: kw,
    at: new Date().toISOString(),
    suggestions: suggestions.filter((s) => s !== kw).slice(0, 10),
    play: { rows: play.rows, stats: keywordStats(play.rows, kw) },
    ios: { rows: ios.rows, stats: keywordStats(ios.rows, kw) },
  };
  if (play.rows.length || ios.rows.length) cache.set(kw, { at: Date.now(), data });

  // Save apps we did not have yet, after the page is sent (pages for them then work)
  const toSave = [...play.save, ...ios.save];
  if (toSave.length && (process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL)) {
    after(async () => {
      const store = createBulkStore();
      try {
        await store.upsertApps(toSave);
      } finally {
        store.close();
      }
    });
  }
  return data;
}

// "Autocompletes": what Google Play suggests for the keyword followed by each letter a-z
// (how ASO tools find long-tail searches). 26 suggest calls, cached like the report.
const azCache = new Map();
export async function getAutocompletes(q) {
  const kw = normalizeKeyword(q);
  if (kw.length < 2) return [];
  const hit = azCache.get(kw);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const lists = await withTimeout(
    pool(letters, 6, (l) => gplay.suggest({ term: `${kw} ${l}`, country: 'us', lang: 'en' })),
    20000,
    []
  );
  const seen = new Set([kw]);
  const data = letters
    .map((letter, i) => ({
      letter,
      terms: (lists[i] || []).filter((t) => {
        if (seen.has(t)) return false;
        seen.add(t);
        return true;
      }),
    }))
    .filter((g) => g.terms.length);
  if (data.length) azCache.set(kw, { at: Date.now(), data });
  return data;
}
