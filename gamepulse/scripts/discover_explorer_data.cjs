// Fills the Explorer database (Turso) with real Google Play + App Store data.
// The website reads only from this database, so everything the Explorer shows must be crawled here.
//
// Each run processes a rotating slice of TASKS so runs stay short and rate-limit safe.
//   node scripts/discover_explorer_data.cjs          -> next TASKS_PER_RUN tasks (default 4), rotating every ROTATE_MINUTES
//   node scripts/discover_explorer_data.cjs --all    -> every task (first fill / manual run)
//   node scripts/discover_explorer_data.cjs --only=ios   -> tasks whose name contains "ios"
const gplay = require('google-play-scraper').default || require('google-play-scraper');
const appstore = require('app-store-scraper');
const { createBulkStore } = require('./lib/bulkStore.cjs');
const { iosGenre } = require('./lib/discovery.cjs');

const store = createBulkStore();

const PLAY_GAME_CATS = [
  'GAME_ACTION', 'GAME_ADVENTURE', 'GAME_ARCADE', 'GAME_CASUAL',
  'GAME_PUZZLE', 'GAME_RACING', 'GAME_ROLE_PLAYING', 'GAME_SIMULATION', 'GAME_STRATEGY',
];
const PLAY_APP_CATS = [
  'PRODUCTIVITY', 'TOOLS', 'FINANCE', 'ENTERTAINMENT',
  'EDUCATION', 'SOCIAL', 'PHOTOGRAPHY', 'HEALTH_AND_FITNESS',
];

// ---- Task list ------------------------------------------------------------
const TASKS = [];
// Overall charts (what the Explorer used to scrape live on every page load)
for (const [cat, n] of [['GAME', 60], ['APPLICATION', 60]]) {
  for (const col of ['TOP_FREE', 'GROSSING', 'TOP_PAID']) {
    TASKS.push({ name: `Play ${cat} ${col}`, chart: `play:${cat}:${col}`, run: () => playList(cat, col, col === 'TOP_PAID' ? 30 : n) });
  }
}
for (const cat of [...PLAY_GAME_CATS, ...PLAY_APP_CATS]) {
  TASKS.push({ name: `Play ${cat} TOP_FREE`, chart: `play:${cat}:TOP_FREE`, run: () => playList(cat, 'TOP_FREE', 30) });
}
for (const [label, category] of [['games', appstore.category.GAMES], ['apps', undefined]]) {
  for (const col of ['TOP_FREE_IOS', 'TOP_GROSSING_IOS', 'TOP_PAID_IOS', 'NEW_FREE_IOS', 'NEW_PAID_IOS']) {
    TASKS.push({ name: `iOS ${label} ${col}`, chart: `ios:${label}:${col}`, run: () => iosList(col, category, 100) });
  }
}

// ---- Fetchers -------------------------------------------------------------
function toDate(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function playList(categoryKey, collectionKey, num) {
  const list = await gplay.list({
    category: gplay.category[categoryKey],
    collection: gplay.collection[collectionKey],
    num,
    country: 'us',
    fullDetail: true,
    throttle: 5,
  });
  return list.map((a) => ({
    appId: a.appId,
    title: (a.title || a.appId).replace(/â„¢/g, '™').replace(/â€™/g, '’'),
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
    releasedAt: toDate(a.released),
    updatedAt: toDate(a.updated),
    developer: a.developer || 'Unknown Developer',
    genreId: a.genreId || categoryKey,
    genreName: a.genre || (categoryKey.startsWith('GAME') ? 'Game' : 'App'),
  }));
}

async function iosList(collectionKey, category, num) {
  const list = await appstore.list({
    collection: appstore.collection[collectionKey],
    ...(category ? { category } : {}),
    num,
    country: 'us',
    fullDetail: true,
  });
  return list.map((a) => {
    const genre = String(a.primaryGenre || '');
    const isGame =
      /^games$/i.test(genre) ||
      (Array.isArray(a.genres) && a.genres.some((g) => /^games$/i.test(String(g)))) ||
      String(a.primaryGenreId || '') === '6014';
    return {
      // iOS rows are keyed "ios:<bundleId>" so they never collide with a Google Play package name
      appId: `ios:${a.appId || a.id}`,
      title: a.title || 'App',
      description: a.description || '',
      icon: a.icon,
      score: a.score || 0,
      ratings: a.reviews || 0, // App Store "reviews" field is the rating count
      installs: 0,
      price: a.price || 0,
      offersIAP: false,
      adSupported: false,
      contentRating: a.contentRating,
      version: a.version,
      releasedAt: toDate(a.released),
      updatedAt: toDate(a.updated),
      developer: a.developer || 'Unknown Developer',
      // Same genre keys the API's live path uses, so store/type filters work on these rows
      ...iosGenre(isGame, genre, a.genres),
    };
  });
}

// ---- Main -----------------------------------------------------------------
async function run() {
  const runAll = process.argv.includes('--all');
  const perRun = Number(process.env.TASKS_PER_RUN || 4);
  // One rotation step per scheduled run (match ROTATE_MINUTES to the workflow's cron interval)
  const rotateMinutes = Number(process.env.ROTATE_MINUTES || 60);
  const slot = Math.floor(Date.now() / (rotateMinutes * 60 * 1000));
  const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).toLowerCase();
  const tasks = only
    ? TASKS.filter((t) => t.name.toLowerCase().includes(only))
    : runAll
    ? TASKS
    : Array.from({ length: Math.min(perRun, TASKS.length) }, (_, i) => TASKS[(slot * perRun + i) % TASKS.length]);

  let saved = 0;
  for (const task of tasks) {
    try {
      const records = await task.run();
      const r = await store.upsertApps(records);
      saved += r.saved;
      if (task.chart) await store.saveChartRanks(task.chart, records.map((x) => x.appId));
      console.log(`${task.name}: fetched ${records.length}, saved ${r.saved}, new or changed ${r.changed}`);
    } catch (e) {
      console.error(`${task.name}: FAILED - ${e.message}`);
    }
  }

  // The full pass is left to the discovery step, which has a time budget for it
  const est = await store.updateEstimates({ allowFull: false });
  console.log(`Estimates (${est.mode}): installs per rating games ${est.calibration.game} (n=${est.calibration.gameSample}), apps ${est.calibration.app} (n=${est.calibration.appSample}); iOS/Play rating ratio ${est.calibration.iosRatingRatio}; rows updated ${est.changed.join('/')}; developer tags updated ${est.developerTags.changed}`);
  const total = await store.countApps();
  console.log(`Saved ${saved} apps this run. Database now holds ${total} apps.`);
  if (saved === 0) throw new Error('Nothing was saved - check store access and database credentials');
}

run()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  });
