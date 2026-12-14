// Shared crawl logic for finding new apps (used by scripts/discover_new_apps.cjs on GitHub Actions
// and by the website's /api/cron/crawl endpoint, which cron-job.org calls every few minutes).
//
// App Store: Apple publishes a "new apps" sitemap (~786 gzip files, ~200 apps each, covering the last
//   couple of months). We read some files and look the apps up 200 at a time with the iTunes Lookup API.
// Google Play: Google's public sitemap (every app page, ~46 per file) plus the top charts of every
//   category. Play has no bulk lookup, so each new app costs one details call (about 25/second with
//   12-16 in parallel). The older graph walk (similar apps, developer pages, search) is kept, but Google
//   now returns only a few results per call, so it finds little.
const zlib = require('zlib');
const gplay = require('google-play-scraper').default || require('google-play-scraper');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url, { tries = 3, asBuffer = false } = {}) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      return asBuffer ? Buffer.from(await res.arrayBuffer()) : await res.text();
    } catch (e) {
      if (i === tries) throw e;
      await sleep(1500 * i);
    }
  }
}

// Run async jobs with limited parallelism
async function pool(items, limit, fn) {
  const out = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = await fn(items[i]);
        } catch (e) {
          out[i] = null;
        }
      }
    })
  );
  return out;
}

// ---------------------------------------------------------------------------
// App Store
// ---------------------------------------------------------------------------
// App Store game genres (the second level under "Games"). Games are stored as IOS_GAME_<GENRE> so
// the Explorer can filter App Store games by genre like Google Play's GAME_<GENRE> categories;
// plain IOS_GAME is a game whose genre Apple did not give.
const IOS_GAME_GENRES = ['Action', 'Adventure', 'Arcade', 'Board', 'Card', 'Casino', 'Casual', 'Dice', 'Educational', 'Family', 'Music', 'Puzzle', 'Racing', 'Role Playing', 'Roleplaying', 'Simulation', 'Sports', 'Strategy', 'Trivia', 'Word'];
const genreKey = (name) => String(name).toUpperCase().replace(/[^A-Z0-9]/g, '_');

function iosGenre(isGame, primaryGenre, genres) {
  if (!isGame) return { genreId: `IOS_${genreKey(primaryGenre || 'APP')}`, genreName: primaryGenre || 'Apps' };
  let sub = (Array.isArray(genres) ? genres : []).map(String).find((g) => IOS_GAME_GENRES.includes(g));
  if (sub === 'Roleplaying') sub = 'Role Playing';
  return sub ? { genreId: `IOS_GAME_${genreKey(sub)}`, genreName: sub } : { genreId: 'IOS_GAME', genreName: 'Games' };
}

// Game categories: Google Play GAME_* and App Store IOS_GAME / IOS_GAME_*
const isGameCategory = (playStoreId) => /^(GAME|IOS_GAME)/.test(String(playStoreId || ''));

function iosRecord(a) {
  const genre = String(a.primaryGenreName || '');
  const isGame = String(a.primaryGenreId) === '6014' || (a.genreIds || []).includes('6014') || /^games$/i.test(genre);
  return {
    // "ios:" keeps iOS rows apart from Google Play apps that use the same ID
    appId: `ios:${a.bundleId || a.trackId}`,
    title: a.trackName,
    description: a.description || '',
    icon: a.artworkUrl512 || a.artworkUrl100 || '',
    score: a.averageUserRating || 0,
    ratings: a.userRatingCount || 0,
    installs: 0,
    price: a.price || 0,
    offersIAP: false,
    adSupported: false,
    contentRating: a.trackContentRating || a.contentAdvisoryRating,
    version: a.version,
    releasedAt: a.releaseDate ? new Date(a.releaseDate) : null,
    updatedAt: a.currentVersionReleaseDate ? new Date(a.currentVersionReleaseDate) : null,
    developer: a.artistName || a.sellerName || 'Unknown Developer',
    // Same keys as the chart crawler and the API, so store / game filters work
    ...iosGenre(isGame, genre, a.genres),
  };
}

async function listIosNewAppFiles() {
  const index = await fetchWithRetry('https://apps.apple.com/sitemaps_apps_index_new-app_1.xml');
  return [...index.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort();
}

// Reads the given sitemap files, looks every app up and saves it. Stops starting new lookups after
// `deadline` (a Date.now() value). Lookup API allows roughly 20 calls/minute per IP.
async function crawlIosFiles(store, files, { deadline = Infinity, pauseMs = 4000, log = console.log } = {}) {
  const ids = new Set();
  await pool(files, 4, async (url) => {
    const xml = zlib.gunzipSync(await fetchWithRetry(url, { asBuffer: true })).toString();
    for (const m of xml.matchAll(/\/id(\d+)/g)) ids.add(m[1]);
  });
  const all = Array.from(ids);
  const batches = [];
  for (let i = 0; i < all.length; i += 200) batches.push(all.slice(i, i + 200));
  log(`[iOS] ${files.length} sitemap files, ${all.length} app IDs, ${batches.length} lookups`);

  const res = { ids: all.length, found: 0, saved: 0, changed: 0, lookups: 0, complete: true };
  await pool(batches, 2, async (batch) => {
    if (Date.now() > deadline) {
      res.complete = false;
      return;
    }
    const json = JSON.parse(await fetchWithRetry(`https://itunes.apple.com/lookup?id=${batch.join(',')}&country=us&entity=software`));
    const records = (json.results || []).filter((a) => a.wrapperType === 'software' && a.trackName).map(iosRecord);
    res.found += records.length;
    const r = await store.upsertApps(records);
    res.saved += r.saved;
    res.changed += r.changed;
    res.lookups++;
    if (res.lookups % 25 === 0) log(`[iOS] ${res.lookups}/${batches.length} lookups, ${res.saved} saved so far`);
    if (pauseMs) await sleep(pauseMs);
  });
  return res;
}

// ---------------------------------------------------------------------------
// Google Play
// ---------------------------------------------------------------------------
const PLAY_KEYWORDS = [
  'new game', 'puzzle game', 'idle game', 'merge game', 'match 3', 'tycoon', 'simulator', 'runner game',
  'word game', 'block puzzle', 'sort puzzle', 'arcade game', 'rpg', 'strategy game', 'casual game',
  'hyper casual', 'ai chat', 'ai photo', 'photo editor', 'video editor', 'vpn', 'habit tracker',
  'budget app', 'fitness', 'meditation', 'language learning', 'pdf scanner', 'ai assistant', 'notes',
];

function playRecord(a) {
  const genreId = String(a.genreId || (a.genre && /game/i.test(a.genre) ? 'GAME' : 'APPLICATION'));
  return {
    appId: a.appId,
    title: String(a.title || a.appId).replace(/â„¢/g, '™').replace(/â€™/g, '’'),
    description: a.description || a.summary || '',
    icon: a.icon,
    score: a.score || 0,
    ratings: a.ratings || 0,
    installs: a.minInstalls || 0,
    realInstalls: a.maxInstalls || 0, // near-exact count; daily snapshots of it give daily installs
    price: a.price || 0,
    offersIAP: a.offersIAP,
    adSupported: a.adSupported,
    contentRating: a.contentRating,
    version: a.version,
    releasedAt: a.released ? new Date(a.released) : null,
    updatedAt: a.updated ? new Date(a.updated) : null,
    developer: a.developer || 'Unknown Developer',
    genreId,
    genreName: a.genre || (genreId.startsWith('GAME') ? 'Game' : 'App'),
  };
}

// seedStart/keywordStart pick which slice of seeds and keywords to use (callers rotate them).
async function crawlPlay(store, { seedCount = 12, seedStart = 0, keywordCount = 3, keywordStart = 0, maxDetails = 150, deadline = Infinity, log = console.log } = {}) {
  // Seeds: recently released Google Play apps we already know (new apps link to other new apps)
  const seedRows = await store.client.execute({
    sql: `SELECT g.appId, d.name AS developer FROM "Game" g
          JOIN "Category" c ON c.id = g.categoryId
          JOIN "Developer" d ON d.id = g.developerId
          WHERE g.deletedAt IS NULL AND c.playStoreId NOT LIKE 'IOS\\_%' ESCAPE '\\'
          ORDER BY g.releasedAt DESC LIMIT 300`,
    args: [],
  });
  const seeds = seedRows.rows;
  const picked = Array.from({ length: Math.min(seedCount, seeds.length) }, (_, i) => seeds[(seedStart + i) % seeds.length]);
  const keywords = Array.from({ length: keywordCount }, (_, i) => PLAY_KEYWORDS[(keywordStart + i) % PLAY_KEYWORDS.length]);
  log(`[Play] seeds: ${picked.length} recent apps + keywords: ${keywords.join(', ')}`);

  const candidates = new Set();
  const add = (list) => (list || []).forEach((a) => a?.appId && candidates.add(a.appId));
  await pool(picked, 3, async (s) => {
    add(await gplay.similar({ appId: s.appId, country: 'us' }).catch(() => []));
    add(await gplay.developer({ devId: s.developer, num: 60, country: 'us' }).catch(() => []));
  });
  await pool(keywords, 2, async (term) => add(await gplay.search({ term, num: 100, country: 'us' }).catch(() => [])));

  const known = await store.existingAppIds(Array.from(candidates));
  const fresh = Array.from(candidates).filter((id) => !known.has(id)).slice(0, maxDetails);
  log(`[Play] ${candidates.size} candidates, ${known.size} already known, fetching ${fresh.length} new`);

  // Fetch and save in chunks so a long run fills the site as it goes
  const res = { candidates: candidates.size, saved: 0, failed: 0, complete: true };
  for (let i = 0; i < fresh.length; i += 50) {
    if (Date.now() > deadline) {
      res.complete = false;
      break;
    }
    const chunk = fresh.slice(i, i + 50);
    const details = await pool(chunk, 4, (appId) => gplay.app({ appId, country: 'us' }));
    const records = details.filter(Boolean).map(playRecord);
    res.failed += chunk.length - records.length;
    res.saved += (await store.upsertApps(records)).saved;
    if ((i / 50) % 4 === 3) log(`[Play] ${Math.min(i + 50, fresh.length)}/${fresh.length} fetched, ${res.saved} saved`);
  }
  return res;
}

// Fetches details for Play app IDs we don't have yet and saves them, 50 at a time.
// Many sitemap apps aren't available in the US store (404); those are just skipped.
async function savePlayDetails(store, appIds, { concurrency = 12, deadline = Infinity } = {}) {
  const known = await store.existingAppIds(appIds);
  const fresh = Array.from(new Set(appIds)).filter((id) => !known.has(id));
  const res = { ids: appIds.length, known: known.size, fetched: 0, saved: 0, notFound: 0, errors: 0, complete: true };
  for (let i = 0; i < fresh.length; i += 50) {
    if (Date.now() > deadline) {
      res.complete = false;
      break;
    }
    const chunk = fresh.slice(i, i + 50);
    const details = await pool(chunk, concurrency, async (appId) => {
      try {
        return await gplay.app({ appId, country: 'us' });
      } catch (e) {
        if (/404|not found/i.test(e.message)) res.notFound++;
        else res.errors++;
        return null;
      }
    });
    const records = details.filter(Boolean).map(playRecord);
    res.fetched += chunk.length;
    res.saved += (await store.upsertApps(records)).saved;
  }
  return res;
}

// Google Play's public sitemap (listed in play.google.com/robots.txt) links to every app page,
// ~46 apps per file across ~89,000 files. File names carry a date that changes daily, so the
// name pattern is read from the index and cached for a day.
async function playSitemapInfo(store) {
  const cached = await store.getState('play.sitemap').catch(() => null);
  if (cached) {
    const c = JSON.parse(cached);
    if (Date.now() - c.at < 20 * 3600 * 1000) return c;
  }
  const index = await fetchWithRetry('https://play.google.com/sitemaps/sitemaps-index-0.xml');
  const m = index.match(/<loc>(https:\/\/play\.google\.com\/sitemaps\/[^<]*?-)(\d+)-of-(\d+)\.xml\.gz<\/loc>/);
  if (!m) throw new Error('Play sitemap index has an unexpected format');
  const info = { prefix: m[1], width: m[2].length, total: Number(m[3]), at: Date.now() };
  await store.setState('play.sitemap', JSON.stringify(info)).catch(() => {});
  return info;
}

const playSitemapUrl = (info, n) => `${info.prefix}${String(n).padStart(info.width, '0')}-of-${info.total}.xml.gz`;

// Reads sitemap files from `start`, one after another, until `fileCount` files are done or the
// deadline passes. Returns how many files were fully processed so callers can move their cursor.
async function crawlPlaySitemap(store, { start = 0, fileCount = 10, concurrency = 12, deadline = Infinity, log = console.log } = {}) {
  const info = await playSitemapInfo(store);
  const res = { from: start % info.total, total: info.total, filesDone: 0, ids: 0, known: 0, saved: 0, notFound: 0, errors: 0 };
  for (let k = 0; k < fileCount; k++) {
    if (Date.now() > deadline) break;
    const n = (start + k) % info.total;
    let ids = [];
    try {
      const xml = zlib.gunzipSync(await fetchWithRetry(playSitemapUrl(info, n), { asBuffer: true })).toString();
      ids = Array.from(new Set([...xml.matchAll(/\/store\/apps\/details\?id=([A-Za-z0-9._]+)/g)].map((x) => x[1])));
    } catch (e) {
      log(`[Play] sitemap file ${n} failed: ${e.message}`);
    }
    const r = await savePlayDetails(store, ids, { concurrency, deadline: Infinity });
    for (const key of ['ids', 'known', 'saved', 'notFound', 'errors']) res[key] += r[key];
    res.filesDone++;
    // Google is pushing back: stop early and let the next run continue from here
    if (r.errors > ids.length / 2 && ids.length > 10) {
      log(`[Play] many errors in file ${n} (${r.errors}), stopping this run`);
      break;
    }
    if (res.filesDone % 20 === 0) log(`[Play] sitemap: ${res.filesDone} files, ${res.saved} saved so far`);
  }
  return res;
}

// Top charts: every Play category x (top free, top paid, top grossing), 200 apps each — the
// popular apps people look for first. `start` picks which chart (callers rotate it).
const PLAY_CHARTS = Object.values(gplay.category).flatMap((category) =>
  [gplay.collection.TOP_FREE, gplay.collection.GROSSING, gplay.collection.TOP_PAID].map((collection) => ({ category, collection }))
);

async function crawlPlayCharts(store, { start = 0, count = 1, concurrency = 12, deadline = Infinity, log = console.log } = {}) {
  const res = { charts: [], ids: 0, known: 0, saved: 0, notFound: 0, errors: 0, chartsDone: 0 };
  for (let k = 0; k < count; k++) {
    if (Date.now() > deadline) break;
    const chart = PLAY_CHARTS[(start + k) % PLAY_CHARTS.length];
    const list = await gplay.list({ ...chart, num: 200, country: 'us' }).catch((e) => {
      log(`[Play] chart ${chart.category}/${chart.collection} failed: ${e.message}`);
      return [];
    });
    const ids = list.map((a) => a.appId).filter(Boolean);
    const r = await savePlayDetails(store, ids, { concurrency, deadline });
    for (const key of ['ids', 'known', 'saved', 'notFound', 'errors']) res[key] += r[key];
    await store.saveChartRanks(`play:${chart.category}:${chart.collection}`, ids).catch((e) => log(`[Play] chart ranks not saved: ${e.message}`));
    res.charts.push(`${chart.category}/${chart.collection}`);
    res.chartsDone++;
  }
  return res;
}

// ---------------------------------------------------------------------------
// Refresh: re-read apps we already know so daily installs / ratings / growth can be measured.
// Popular apps (50+ ratings or 10k+ installs) are due every day; the rest on one weekday each
// (by a hash of the app ID), so the whole catalogue is re-read at least weekly. A rowid cursor
// walks the table; a finished pass waits for the next UTC day.
// ---------------------------------------------------------------------------
const hash = (s) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};
const isDue = (app, dayNum) => app.ratings >= 50 || app.installs >= 10000 || hash(app.appId) % 7 === dayNum % 7;

async function refreshKnownApps(store, storeName, { deadline = Infinity, concurrency = 8, log = console.log } = {}) {
  const key = `refresh.${storeName}`;
  const today = new Date().toISOString().slice(0, 10);
  const dayNum = Math.floor(Date.now() / 864e5);
  const state = JSON.parse((await store.getState(key)) || '{}');
  const res = { checked: 0, saved: 0, changed: 0, removed: 0, errors: 0, passDone: false, skipped: false };
  if (state.doneDay === today) {
    res.skipped = true;
    return res;
  }
  let cursor = Number(state.cursor || 0);
  const tag = storeName === 'ios' ? '[iOS refresh]' : '[Play refresh]';
  while (Date.now() < deadline) {
    const page = await store.refreshPage(storeName, cursor, storeName === 'ios' ? 2000 : 400);
    if (!page.length) {
      res.passDone = true;
      cursor = 0;
      break;
    }
    const due = page.filter((a) => isDue(a, dayNum)).map((a) => a.appId);
    if (storeName === 'ios') {
      const batches = [];
      for (let i = 0; i < due.length; i += 150) batches.push(due.slice(i, i + 150));
      // Apple throttles the lookup API (~20 calls/min per IP): two workers, a pause after each call,
      // and one slow retry when a call is refused.
      await pool(batches, 2, async (batch) => {
        if (Date.now() > deadline) return;
        try {
          const lookup = async () => JSON.parse(await fetchWithRetry(`https://itunes.apple.com/lookup?bundleId=${batch.map((id) => encodeURIComponent(id.slice(4))).join(',')}&country=us&entity=software`));
          const json = await lookup().catch(async () => {
            await sleep(20000);
            return lookup();
          });
          await sleep(2500);
          const records = (json.results || []).filter((a) => a.wrapperType === 'software' && a.trackName).map(iosRecord);
          const seen = new Set(records.map((r) => r.appId));
          const r = await store.upsertApps(records);
          res.saved += r.saved;
          res.changed += r.changed;
          res.checked += batch.length;
          // Only trust "missing" when Apple answered for most of the batch (guards against partial replies)
          if (records.length >= batch.length * 0.5) res.removed += await store.markRemoved(batch.filter((id) => !seen.has(id)));
        } catch (e) {
          res.errors++;
        }
      });
    } else {
      const gone = [];
      const details = await pool(due, concurrency, async (appId) => {
        if (Date.now() > deadline) return null;
        try {
          return await gplay.app({ appId, country: 'us' });
        } catch (e) {
          if (/404|not found/i.test(e.message)) gone.push(appId);
          else res.errors++;
          return null;
        }
      });
      const records = details.filter(Boolean).map(playRecord);
      const r = await store.upsertApps(records);
      res.saved += r.saved;
      res.changed += r.changed;
      res.checked += due.length;
      res.removed += await store.markRemoved(gone);
    }
    if (Date.now() > deadline) break; // page may be half done: redo it next run
    cursor = page[page.length - 1].rowid;
    if (res.checked && res.checked % 10000 < (storeName === 'ios' ? 2000 : 400)) log(`${tag} ${res.checked} checked, ${res.changed} changed so far`);
  }
  await store.setState(key, JSON.stringify(res.passDone ? { cursor: 0, doneDay: today } : { cursor, doneDay: state.doneDay || null }));
  return res;
}

module.exports = {
  pool,
  sleep,
  fetchWithRetry,
  savePlayDetails,
  iosGenre,
  isGameCategory,
  IOS_GAME_GENRES,
  refreshKnownApps,
  listIosNewAppFiles,
  crawlIosFiles,
  crawlPlay,
  crawlPlaySitemap,
  crawlPlayCharts,
  PLAY_CHARTS,
  iosRecord,
  playRecord,
  PLAY_KEYWORDS,
};
