// Shared crawl logic for finding new apps (used by scripts/discover_new_apps.cjs on GitHub Actions
// and by the website's /api/cron/crawl endpoint, which cron-job.org calls every few minutes).
//
// App Store: Apple publishes a "new apps" sitemap (~786 gzip files, ~200 apps each, covering the last
//   couple of months). We read some files and look the apps up 200 at a time with the iTunes Lookup API.
// Google Play: there is no "new apps" feed, so we walk the app graph: "similar apps" and "more from this
//   developer" for recently released apps we already know, plus keyword search. Only apps we have never
//   seen get their details fetched.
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
function iosRecord(a) {
  const genre = String(a.primaryGenreName || '');
  const isGame = String(a.primaryGenreId) === '6014' || (a.genreIds || []).includes('6014') || /^games$/i.test(genre);
  return {
    appId: String(a.bundleId || a.trackId),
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
    genreId: isGame ? 'IOS_GAME' : `IOS_${(genre || 'APP').toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
    genreName: genre || (isGame ? 'Games' : 'Apps'),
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

module.exports = { listIosNewAppFiles, crawlIosFiles, crawlPlay, iosRecord, playRecord, PLAY_KEYWORDS };
