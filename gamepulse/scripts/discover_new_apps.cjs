// Finds apps and games that are NOT in the top charts — especially brand-new releases.
//
// App Store: Apple publishes a "new apps" sitemap (apps.apple.com/sitemaps_apps_index_new-app_1.xml,
//   ~786 files, ~200 apps each, covering the last couple of months). Each run reads a rotating slice
//   of those files and looks the apps up in batches of 200 with the public iTunes Lookup API.
// Google Play: there is no usable "new apps" feed, so we walk the app graph instead — "similar apps"
//   and "more from this developer" for recently released apps we already know, plus keyword search.
//   Only apps we have never seen get their full details fetched.
//
//   node scripts/discover_new_apps.cjs                  -> one rotation step (both stores)
//   node scripts/discover_new_apps.cjs --ios-files=40   -> read more sitemap files this run
//   node scripts/discover_new_apps.cjs --only=ios|play
const zlib = require('zlib');
const gplay = require('google-play-scraper').default || require('google-play-scraper');
const { createBulkStore } = require('./lib/bulkStore.cjs');

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=')[1] : fallback;
};
const ONLY = arg('only', '');
const IOS_FILES_PER_RUN = Number(arg('ios-files', process.env.IOS_FILES_PER_RUN || 12));
const PLAY_SEEDS_PER_RUN = Number(arg('play-seeds', process.env.PLAY_SEEDS_PER_RUN || 12));
const PLAY_DETAILS_PER_RUN = Number(arg('play-details', process.env.PLAY_DETAILS_PER_RUN || 150));
// Time budget for the whole run (backfill runs are long). The App Store phase stops starting new
// lookups at 70% of it so Google Play and the estimates still get their turn.
const MAX_MINUTES = Number(arg('max-minutes', process.env.MAX_MINUTES || 25));
const STARTED = Date.now();
const minutesUsed = () => (Date.now() - STARTED) / 60000;
const ROTATE_MINUTES = Number(process.env.ROTATE_MINUTES || 60);
const slot = Math.floor(Date.now() / (ROTATE_MINUTES * 60 * 1000));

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

async function discoverIos(store) {
  const index = await fetchWithRetry('https://apps.apple.com/sitemaps_apps_index_new-app_1.xml');
  const files = [...index.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort();
  const start = (slot * IOS_FILES_PER_RUN) % files.length;
  const picked = Array.from({ length: Math.min(IOS_FILES_PER_RUN, files.length) }, (_, i) => files[(start + i) % files.length]);
  console.log(`[iOS] new-app sitemap: ${files.length} files, reading ${picked.length} (from #${start})`);

  const ids = new Set();
  await pool(picked, 4, async (url) => {
    const xml = zlib.gunzipSync(await fetchWithRetry(url, { asBuffer: true })).toString();
    for (const m of xml.matchAll(/\/id(\d+)/g)) ids.add(m[1]);
  });
  console.log(`[iOS] ${ids.size} unique app IDs in those files`);

  const batches = [];
  const all = Array.from(ids);
  for (let i = 0; i < all.length; i += 200) batches.push(all.slice(i, i + 200));

  let found = 0;
  let saved = 0;
  let changed = 0;
  // Lookup API allows roughly 20 calls/minute per IP: 2 at a time with a pause stays under it.
  // Every batch is saved straight away, so a long run fills the site as it goes.
  let done = 0;
  let stopped = false;
  await pool(batches, 2, async (batch) => {
    if (minutesUsed() > MAX_MINUTES * 0.7) {
      stopped = true;
      return;
    }
    const json = JSON.parse(
      await fetchWithRetry(`https://itunes.apple.com/lookup?id=${batch.join(',')}&country=us&entity=software`)
    );
    const records = (json.results || []).filter((a) => a.wrapperType === 'software' && a.trackName).map(iosRecord);
    found += records.length;
    const r = await store.upsertApps(records);
    saved += r.saved;
    changed += r.changed;
    done++;
    if (done % 25 === 0) console.log(`[iOS] ${done}/${batches.length} lookups, ${saved} saved so far (${minutesUsed().toFixed(1)} min)`);
    await sleep(4000);
  });
  if (stopped) console.log(`[iOS] time budget reached after ${done}/${batches.length} lookups; the next runs continue from the following files`);
  console.log(`[iOS] looked up ${found} apps (US store), saved ${saved}, new or changed ${changed}`);
  return saved;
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

async function discoverPlay(store) {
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
  const start = seeds.length ? (slot * PLAY_SEEDS_PER_RUN) % seeds.length : 0;
  const picked = Array.from({ length: Math.min(PLAY_SEEDS_PER_RUN, seeds.length) }, (_, i) => seeds[(start + i) % seeds.length]);
  const keywords = Array.from({ length: 3 }, (_, i) => PLAY_KEYWORDS[(slot * 3 + i) % PLAY_KEYWORDS.length]);
  console.log(`[Play] seeds: ${picked.length} recent apps + keywords: ${keywords.join(', ')}`);

  const candidates = new Set();
  const add = (list) => (list || []).forEach((a) => a?.appId && candidates.add(a.appId));
  await pool(picked, 3, async (s) => {
    add(await gplay.similar({ appId: s.appId, country: 'us' }).catch(() => []));
    add(await gplay.developer({ devId: s.developer, num: 60, country: 'us' }).catch(() => []));
  });
  await pool(keywords, 2, async (term) => add(await gplay.search({ term, num: 100, country: 'us' }).catch(() => [])));

  const known = await store.existingAppIds(Array.from(candidates));
  const fresh = Array.from(candidates).filter((id) => !known.has(id)).slice(0, PLAY_DETAILS_PER_RUN);
  console.log(`[Play] ${candidates.size} candidates, ${known.size} already known, fetching ${fresh.length} new`);

  // Fetch and save in chunks of 100 so a long run fills the site as it goes
  let saved = 0;
  let failed = 0;
  for (let i = 0; i < fresh.length; i += 100) {
    if (minutesUsed() > MAX_MINUTES * 0.95) {
      console.log(`[Play] time budget reached after ${i} apps`);
      break;
    }
    const chunk = fresh.slice(i, i + 100);
    const details = await pool(chunk, 4, (appId) => gplay.app({ appId, country: 'us' }));
    const records = details.filter(Boolean).map(playRecord);
    failed += chunk.length - records.length;
    saved += (await store.upsertApps(records)).saved;
    console.log(`[Play] ${Math.min(i + 100, fresh.length)}/${fresh.length} fetched, ${saved} saved (${minutesUsed().toFixed(1)} min)`);
  }
  console.log(`[Play] saved ${saved} new apps (${failed} failed to load)`);
  return saved;
}

// ---------------------------------------------------------------------------
async function main() {
  const store = createBulkStore();
  const before = await store.countApps();
  let saved = 0;
  const errors = [];

  if (!ONLY || ONLY === 'ios') {
    try {
      saved += await discoverIos(store);
    } catch (e) {
      errors.push(`iOS: ${e.message}`);
      console.error('[iOS] FAILED:', e.message);
    }
  }
  if (!ONLY || ONLY === 'play') {
    try {
      saved += await discoverPlay(store);
    } catch (e) {
      errors.push(`Play: ${e.message}`);
      console.error('[Play] FAILED:', e.message);
    }
  }

  const est = await store.updateEstimates();
  console.log(`Estimates: installs per rating games ${est.calibration.game} (n=${est.calibration.gameSample}), apps ${est.calibration.app} (n=${est.calibration.appSample}); iOS/Play rating ratio ${est.calibration.iosRatingRatio}; rows updated ${est.changed.join('/')}; developer tags updated ${est.developerTags.changed}`);
  const after = await store.countApps();
  console.log(`Done: ${saved} apps saved this run, database ${before} -> ${after} apps (+${after - before}).`);
  store.close();
  if (saved === 0) throw new Error(`Nothing was saved. ${errors.join(' | ')}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  });
