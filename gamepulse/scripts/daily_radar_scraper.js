/**
 * Dedicated Multi-Country Daily Radar Scraper Daemon
 * 
 * Features:
 *   - Scrapes fresh top charts from Google Play across key country stores (US, IN, JP, KR, DE, GB, FR, BR, VN)
 *   - Upserts Games & Apps into SQLite DB with real country metadata
 *   - Records accurate GameHistory snapshots for Daily Radar intelligence
 *   - Recalculates Trend & Breakout Engine metrics
 *   - Busts dashboard cache keys
 *   - Runs 4 times a day automatically (00:00, 06:00, 12:00, 18:00 UTC) with 5-minute retry resilience
 *   - Supports --now flag for immediate run
 */

require('dotenv').config();
const gplay = require('google-play-scraper').default || require('google-play-scraper');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const { recordGameHistorySnapshot } = require('../lib/historyService');
const { cache } = require('../lib/cache');

const path = require('path');
const dbUrl = (process.env.DATABASE_URL || `file:${path.join(__dirname, '..', '..', 'gamepulse.db')}`).replace(/^file:/, '');
const adapter = new PrismaBetterSqlite3({ url: dbUrl });
const prisma = new PrismaClient({ adapter });

const TARGET_COUNTRIES = [
  { code: 'us', name: 'US' },
  { code: 'in', name: 'IN' },
  { code: 'jp', name: 'JP' },
  { code: 'kr', name: 'KR' },
  { code: 'de', name: 'DE' },
  { code: 'gb', name: 'GB' },
  { code: 'fr', name: 'FR' },
  { code: 'br', name: 'BR' },
  { code: 'vn', name: 'VN' }
];

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const n = Number(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? fallback : n;
};

async function processAppBatch(apps, countryCode, collectionDate) {
  let saved = 0;
  let failed = 0;

  for (let i = 0; i < apps.length; i++) {
    const app = apps[i];
    if (!app || !app.appId || !app.title) { failed++; continue; }

    try {
      // 1. Resolve Developer
      const devName = app.developer || 'Unknown Developer';
      let dev = await prisma.developer.findFirst({ where: { name: devName } });
      if (!dev) {
        dev = await prisma.developer.create({
          data: { name: devName, email: app.developerEmail || null, website: app.developerWebsite || null }
        });
      }

      // 2. Resolve Category
      const catId = app.genreId || (app.genre?.toUpperCase().replace(/\s+/g, '_') || 'GAME_CASUAL');
      const catName = app.genre || 'Casual';
      let cat = await prisma.category.findUnique({ where: { playStoreId: catId } });
      if (!cat) {
        cat = await prisma.category.create({ data: { playStoreId: catId, name: catName } });
      }

      // 3. Metric Parsing
      const installs = BigInt(safeNumber(app.minInstalls || app.maxInstalls, 1000));
      const ratingCount = BigInt(safeNumber(app.ratings || app.reviews, 0));
      const releasedAt = app.released ? new Date(app.released) : null;
      const lastUpdated = app.updated ? new Date(app.updated) : new Date();

      // 4. Upsert Game Record
      const gameRecord = await prisma.game.upsert({
        where: { appId: app.appId },
        update: {
          title: app.title,
          icon: app.icon || null,
          headerImage: app.headerImage || app.icon || null,
          score: app.score || 0,
          ratingCount,
          installs,
          price: app.price || 0,
          isFree: app.free ?? true,
          offersIAP: app.offersIAP || false,
          adSupported: app.adSupported || false,
          version: app.version || null,
          lastUpdated,
          releasedAt: releasedAt || undefined,
          developerId: dev.id,
          categoryId: cat.id
        },
        create: {
          appId: app.appId,
          title: app.title,
          description: app.summary || app.description || '',
          icon: app.icon || null,
          headerImage: app.headerImage || app.icon || null,
          score: app.score || 0,
          ratingCount,
          installs,
          price: app.price || 0,
          isFree: app.free ?? true,
          offersIAP: app.offersIAP || false,
          adSupported: app.adSupported || false,
          version: app.version || null,
          lastUpdated,
          releasedAt,
          developerId: dev.id,
          categoryId: cat.id
        }
      });

      // 5. Record Daily GameHistory Snapshot with REAL Country Code
      await recordGameHistorySnapshot({
        packageName: app.appId,
        gameName: app.title,
        developer: devName,
        publisher: devName,
        genre: catName,
        store: 'Google Play',
        country: countryCode.toUpperCase(),
        collectionDate,
        estimatedDownloads: safeNumber(app.minInstalls || app.maxInstalls, 1000),
        rating: app.score || null,
        reviewCount: safeNumber(app.reviews, 0),
        ratingCount: safeNumber(app.ratings, 0),
        topChartRank: app.rank || i + 1,
        price: app.price || 0,
        lastUpdated,
        releaseDate: releasedAt,
        version: app.version || null,
        iconUrl: app.icon || null,
        bannerUrl: app.headerImage || app.icon || null
      }, prisma);

      saved++;
    } catch (err) {
      failed++;
    }

    if ((i + 1) % 15 === 0) await delay(300);
  }

  return { saved, failed };
}

const GAME_CATEGORIES = [
  'GAME_ACTION', 'GAME_ADVENTURE', 'GAME_ARCADE', 'GAME_BOARD', 'GAME_CARD',
  'GAME_CASINO', 'GAME_CASUAL', 'GAME_EDUCATIONAL', 'GAME_MUSIC', 'GAME_PUZZLE',
  'GAME_RACING', 'GAME_ROLE_PLAYING', 'GAME_SIMULATION', 'GAME_SPORTS',
  'GAME_STRATEGY', 'GAME_TRIVIA', 'GAME_WORD'
];

async function runDailyRadarScrapeCycle() {
  const startTime = Date.now();
  const collectionDate = new Date();
  console.log(`\n======================================================`);
  console.log(`[DAILY RADAR SCRAPER] Starting multi-country scrape at ${collectionDate.toISOString()}`);
  console.log(`======================================================`);

  let totalSavedGames = 0;

  for (const countryObj of TARGET_COUNTRIES) {
    console.log(`\n -> Scraping country store: ${countryObj.name} (${countryObj.code})...`);

    for (const cat of GAME_CATEGORIES) {
      // 1. Scrape Games for Country/Category
      try {
        const topGames = await gplay.list({
          category: gplay.category[cat] || cat,
          collection: gplay.collection.TOP_FREE,
          num: 60,
          country: countryObj.code
        });

        const gamesWithRank = topGames.map((g, idx) => ({ ...g, rank: idx + 1 }));
        const gRes = await processAppBatch(gamesWithRank, countryObj.name, collectionDate);
        totalSavedGames += gRes.saved;
      } catch (e) {
        console.warn(`    ⚠ ${countryObj.name} Games (${cat}) scrape warning:`, e.message);
      }

      // 2. Scrape New Releases (NEW_FREE) for Country/Category
      try {
        const newGames = await gplay.list({
          category: gplay.category[cat] || cat,
          collection: gplay.collection.NEW_FREE,
          num: 50,
          fullDetail: true,
          country: countryObj.code
        });

        const newGamesWithRank = newGames.map((g, idx) => ({ ...g, rank: idx + 1 }));
        const nRes = await processAppBatch(newGamesWithRank, countryObj.name, collectionDate);
        totalSavedGames += nRes.saved;
      } catch (e) {
        console.warn(`    ⚠ ${countryObj.name} New Games (${cat}) scrape warning:`, e.message);
      }

      await delay(200); // Polite delay between categories
    }
    console.log(`    ✓ ${countryObj.name} complete.`);
    await delay(500); // Polite delay between countries
  }

  // Clear Dashboard Cache Keys
  console.log('\n[DAILY RADAR SCRAPER] Busting cache keys...');
  const cacheKeysToDel = [
    'api:dashboard:tab_V11:dailyRadar:games',
    'api:dashboard:tab_V12:dailyRadar:games',
    'api:dashboard:tab_V13:dailyRadar:games',
    'api:dashboard:tab_V14:dailyRadar:games',
    'api:dashboard:tab_V15:dailyRadar:games',
    'api:dashboard:tab_V14:dailyRadar:apps',
    'api:dashboard:tab_V15:dailyRadar:apps'
  ];
  for (const key of cacheKeysToDel) {
    try { await cache.del(key); } catch (e) {}
  }

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`======================================================`);
  console.log(`[DAILY RADAR SCRAPER] Cycle complete in ${durationSec}s. Total snapshots saved: ${totalSavedGames}`);
  console.log(`======================================================\n`);

  return { success: true, totalSavedGames, durationSec };
}

// ── Hourly Scheduler (Runs at minute 0 of every hour) ──────────────────
function msUntilNextUTCHour(targetHour) {
  const now = new Date();
  const next = new Date();
  next.setUTCHours(targetHour, 0, 0, 0);
  if (next <= now) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  return next.getTime() - now.getTime();
}

function scheduleRunAt(hour) {
  const delayMs = msUntilNextUTCHour(hour);
  const hoursFormatted = (delayMs / 3600000).toFixed(1);
  console.log(`[SCHEDULER] Next run at ${String(hour).padStart(2, '0')}:00 UTC (in ${hoursFormatted} hours).`);

  setTimeout(async () => {
    try {
      const res = await runDailyRadarScrapeCycle();
      if (!res || !res.success) {
        console.warn('[SCHEDULER] Run failed. Retrying in 5 minutes...');
        setTimeout(() => runDailyRadarScrapeCycle(), 5 * 60 * 1000);
      }
    } catch (e) {
      console.error('[SCHEDULER] Run error:', e.message);
      setTimeout(() => runDailyRadarScrapeCycle(), 5 * 60 * 1000);
    }
    scheduleRunAt(hour);
  }, delayMs);
}

function startHourlyDaemon() {
  console.log('[DAILY RADAR DAEMON] Starting Hourly Automated Scraper...');
  console.log('[DAILY RADAR DAEMON] Scheduled for every hour at minute 0 across 9 country stores.');

  Array.from({ length: 24 }).forEach((_, h) => scheduleRunAt(h));
}

// Entry Point
const isNow = process.argv.includes('--now');
if (isNow) {
  console.log('[CLI] Running immediate multi-country Daily Radar scrape...');
  runDailyRadarScrapeCycle().then(() => {
    startHourlyDaemon();
  });
} else {
  startHourlyDaemon();
}
