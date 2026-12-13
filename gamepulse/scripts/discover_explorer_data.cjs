// Fills the Explorer database (Turso) with real Google Play + App Store data.
// The website reads only from this database, so everything the Explorer shows must be crawled here.
//
// Each run processes a rotating slice of TASKS so runs stay short and rate-limit safe.
//   node scripts/discover_explorer_data.cjs          -> next TASKS_PER_RUN tasks (default 4), rotating every ROTATE_MINUTES
//   node scripts/discover_explorer_data.cjs --all    -> every task (first fill / manual run)
//   node scripts/discover_explorer_data.cjs --only=ios   -> tasks whose name contains "ios"
const gplay = require('google-play-scraper').default || require('google-play-scraper');
const appstore = require('app-store-scraper');
const { PrismaLibSql } = require('@prisma/adapter-libsql');
const { PrismaClient } = require('@prisma/client');

const dbUrl = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('No TURSO_DATABASE_URL / DATABASE_URL set');
  process.exit(1);
}
const adapter = new PrismaLibSql({
  url: dbUrl,
  ...(process.env.TURSO_AUTH_TOKEN ? { authToken: process.env.TURSO_AUTH_TOKEN } : {}),
});
const prisma = new PrismaClient({ adapter });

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
    TASKS.push({ name: `Play ${cat} ${col}`, run: () => playList(cat, col, col === 'TOP_PAID' ? 30 : n) });
  }
}
for (const cat of [...PLAY_GAME_CATS, ...PLAY_APP_CATS]) {
  TASKS.push({ name: `Play ${cat} TOP_FREE`, run: () => playList(cat, 'TOP_FREE', 30) });
}
for (const [label, category] of [['games', appstore.category.GAMES], ['apps', undefined]]) {
  for (const col of ['TOP_FREE_IOS', 'TOP_GROSSING_IOS', 'TOP_PAID_IOS', 'NEW_FREE_IOS', 'NEW_PAID_IOS']) {
    TASKS.push({ name: `iOS ${label} ${col}`, run: () => iosList(col, category, 100) });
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
      // Bundle ID is the key for iOS rows (the API matches live + DB rows on it)
      appId: String(a.appId || a.id),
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
      genreId: isGame ? 'IOS_GAME' : `IOS_${(genre || 'APP').toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
      genreName: genre || (isGame ? 'Games' : 'Apps'),
    };
  });
}

// ---- Upsert ---------------------------------------------------------------
const devCache = new Map();
const catCache = new Map();

async function developerId(name) {
  if (devCache.has(name)) return devCache.get(name);
  let dev = await prisma.developer.findFirst({ where: { name } });
  if (!dev) dev = await prisma.developer.create({ data: { name } });
  devCache.set(name, dev.id);
  return dev.id;
}

async function categoryId(playStoreId, name) {
  if (catCache.has(playStoreId)) return catCache.get(playStoreId);
  const cat = await prisma.category.upsert({
    where: { playStoreId },
    update: { name },
    create: { playStoreId, name },
  });
  catCache.set(playStoreId, cat.id);
  return cat.id;
}

async function upsertRecord(r) {
  const devId = await developerId(r.developer);
  const catId = await categoryId(r.genreId, r.genreName);
  const shared = {
    title: r.title,
    icon: r.icon || '',
    score: Number(r.score || 0),
    ratingCount: BigInt(Math.round(r.ratings || 0)),
    installs: BigInt(Math.round(r.installs || 0)),
    price: Number(r.price || 0),
    isFree: !(Number(r.price) > 0),
    offersIAP: Boolean(r.offersIAP),
    adSupported: Boolean(r.adSupported),
    contentRating: r.contentRating || '—',
    version: r.version || '—',
    developerId: devId,
    categoryId: catId,
  };
  await prisma.game.upsert({
    where: { appId: r.appId },
    update: {
      ...shared,
      ...(r.description ? { description: r.description } : {}),
      ...(r.releasedAt ? { releasedAt: r.releasedAt } : {}),
      ...(r.updatedAt ? { lastUpdated: r.updatedAt } : {}),
      deletedAt: null,
    },
    create: {
      appId: r.appId,
      description: r.description || '',
      releasedAt: r.releasedAt,
      lastUpdated: r.updatedAt,
      ...shared,
    },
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
  let failed = 0;
  for (const task of tasks) {
    try {
      const records = await task.run();
      let ok = 0;
      for (const r of records) {
        try {
          await upsertRecord(r);
          ok++;
        } catch (e) {
          failed++;
          if (failed <= 5) console.error(`  upsert failed for ${r.appId}: ${e.message}`);
        }
      }
      saved += ok;
      console.log(`${task.name}: fetched ${records.length}, saved ${ok}`);
    } catch (e) {
      console.error(`${task.name}: FAILED - ${e.message}`);
    }
  }

  const total = await prisma.game.count({ where: { deletedAt: null } });
  console.log(`Saved ${saved} apps this run (${failed} upsert errors). Database now holds ${total} apps.`);
  if (saved === 0) throw new Error('Nothing was saved - check store access and database credentials');
}

run()
  .then(() => prisma.$disconnect())
  .then(() => process.exit(0))
  .catch(async (e) => {
    console.error(e.message || e);
    await prisma.$disconnect().catch(() => {});
    process.exit(1);
  });
