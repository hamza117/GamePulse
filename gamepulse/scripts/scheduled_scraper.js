/**
 * Standalone Scheduled Play Store Scraper CLI Script
 * 
 * Scrapes fresh data from Google Play Store twice daily (02:00 UTC and 14:00 UTC)
 * and updates the database (upserts games, developers, categories & records snapshots).
 * 
 * Usage:
 *   node scripts/scheduled_scraper.js        -> Starts daemon scheduled to run twice daily (02:00 UTC & 14:00 UTC)
 *   node scripts/scheduled_scraper.js --now  -> Runs a scrape cycle immediately, then continues on twice-daily schedule
 */

require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const gplay = require('google-play-scraper').default || require('google-play-scraper');
const { recordGameHistorySnapshot } = require('../lib/historyService');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const n = Number(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? fallback : n;
};

async function processAppsList(apps, collectionDate) {
  let saved = 0;
  let failed = 0;

  for (let i = 0; i < apps.length; i++) {
    const app = apps[i];
    if (!app || !app.appId || !app.title) { failed++; continue; }

    try {
      // 1. Developer
      const devName = app.developer || 'Unknown Developer';
      let dev = await prisma.developer.findFirst({ where: { name: devName } });
      if (!dev) {
        dev = await prisma.developer.create({
          data: { name: devName, email: app.developerEmail || null, website: app.developerWebsite || null }
        });
      }

      // 2. Category
      const catId = app.genreId || (app.genre?.toUpperCase().replace(/\s+/g, '_') || 'GAME_CASUAL');
      const catName = app.genre || 'Casual';
      let cat = await prisma.category.findUnique({ where: { playStoreId: catId } });
      if (!cat) {
        cat = await prisma.category.create({ data: { playStoreId: catId, name: catName } });
      }

      // 3. Numbers & Dates
      const installs = BigInt(safeNumber(app.minInstalls || app.maxInstalls, 1000));
      const ratingCount = BigInt(safeNumber(app.ratings || app.reviews, 0));
      const releasedAt = app.released ? new Date(app.released) : null;
      const lastUpdated = app.updated ? new Date(app.updated) : new Date();

      // 4. Upsert Game Record
      await prisma.game.upsert({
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

      // 5. Record History Snapshot (triggers Trend, Breakout & Confidence engines)
      await recordGameHistorySnapshot({
        packageName: app.appId,
        gameName: app.title,
        developer: devName,
        publisher: devName,
        genre: catName,
        store: 'Google Play',
        country: 'US',
        collectionDate,
        estimatedDownloads: safeNumber(app.minInstalls || app.maxInstalls, 1000),
        rating: app.score || null,
        reviewCount: safeNumber(app.reviews, 0),
        ratingCount: safeNumber(app.ratings, 0),
        topChartRank: app.rank || null,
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
      console.error(`  [WARN] Failed to process ${app.appId}: ${err.message}`);
    }

    if ((i + 1) % 10 === 0) await delay(400);
  }

  return { saved, failed };
}

async function runScrapeCycle() {
  const startTime = Date.now();
  const collectionDate = new Date();
  console.log(`\n==================================================`);
  console.log(`[PLAY STORE SCRAPER] Cycle started at ${collectionDate.toISOString()}`);
  console.log(`==================================================`);

  try {
    // ── STEP 1: Fetch Top Free & Category Games ─────────────────────────────
    console.log('[STEP 1/3] Fetching top games from Play Store...');
    const rawGames = [];

    try {
      const topGames = await gplay.list({
        category: gplay.category.GAME,
        collection: gplay.collection.TOP_FREE,
        num: 200,
        country: 'us'
      });
      rawGames.push(...topGames);
      console.log(`  -> Fetched ${topGames.length} from TOP_FREE / GAME`);
    } catch (e) {
      console.error(`  -> Failed TOP_FREE / GAME: ${e.message}`);
    }

    const subCategories = [
      gplay.category.GAME_ACTION,
      gplay.category.GAME_ARCADE,
      gplay.category.GAME_CASUAL,
      gplay.category.GAME_PUZZLE,
      gplay.category.GAME_STRATEGY,
      gplay.category.GAME_SIMULATION
    ].filter(Boolean);

    for (const cat of subCategories) {
      try {
        const res = await gplay.list({
          category: cat,
          collection: gplay.collection.TOP_FREE,
          num: 50,
          country: 'us'
        });
        rawGames.push(...res);
        await delay(300);
      } catch (e) {
        // skip
      }
    }

    const gameMap = new Map();
    rawGames.forEach((app, idx) => {
      if (app && app.appId && !gameMap.has(app.appId)) {
        gameMap.set(app.appId, { ...app, rank: idx + 1 });
      }
    });
    const uniqueGames = Array.from(gameMap.values()).slice(0, 300);
    console.log(`  -> Unique games to process: ${uniqueGames.length}`);

    const gamesResult = await processAppsList(uniqueGames, collectionDate);
    console.log(`  -> Games processed: ${gamesResult.saved} saved, ${gamesResult.failed} failed`);

    // ── STEP 2: Fetch Top Apps ─────────────────────────────────────────────
    console.log('\n[STEP 2/3] Fetching top non-game apps from Play Store...');
    const rawApps = [];

    try {
      const topApps = await gplay.list({
        collection: gplay.collection.TOP_FREE,
        num: 200,
        country: 'us'
      });
      rawApps.push(...topApps);
      console.log(`  -> Fetched ${topApps.length} from TOP_FREE (Overall)`);
    } catch (e) {
      console.error(`  -> Failed TOP_FREE overall: ${e.message}`);
    }

    const appCategories = ['TOOLS', 'ENTERTAINMENT', 'PRODUCTIVITY'];
    for (const catId of appCategories) {
      try {
        const res = await gplay.list({
          category: catId,
          collection: gplay.collection.TOP_FREE,
          num: 50,
          country: 'us'
        });
        rawApps.push(...res);
        await delay(300);
      } catch (e) {
        // skip
      }
    }

    const appMap = new Map();
    rawApps.forEach((app, idx) => {
      if (app && app.appId && !appMap.has(app.appId)) {
        appMap.set(app.appId, { ...app, rank: idx + 1 });
      }
    });
    const uniqueApps = Array.from(appMap.values()).slice(0, 300);
    console.log(`  -> Unique apps to process: ${uniqueApps.length}`);

    const appsResult = await processAppsList(uniqueApps, collectionDate);
    console.log(`  -> Apps processed: ${appsResult.saved} saved, ${appsResult.failed} failed`);

    // ── STEP 3: Bust Dashboard Cache ───────────────────────────────────────
    console.log('\n[STEP 3/3] Clearing dashboard caches...');
    let cacheModule = null;
    try { cacheModule = (await import('../lib/cache.js')).cache; } catch (e) {}

    const cachePatterns = [
      'api:dashboard:tab_V11:trending:games',
      'api:dashboard:tab_V11:trending:apps',
      'api:dashboard:tab_V11:trending:all',
      'api:dashboard:tab_V11:fastestGrowing:games',
      'api:dashboard:tab_V11:fastestGrowing:apps',
      'api:dashboard:data_V2:games',
      'api:dashboard:data_V2:apps',
      'api:dashboard:data_V2:all',
    ];
    if (cacheModule) {
      for (const key of cachePatterns) {
        try { await cacheModule.del(key); } catch (e) {}
      }
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\n[PLAY STORE SCRAPER] Completed successfully in ${duration}s.`);
    console.log(`Total Games Saved: ${gamesResult.saved} | Total Apps Saved: ${appsResult.saved}\n`);

    return { success: true, games: gamesResult, apps: appsResult, duration };
  } catch (error) {
    console.error(`[PLAY STORE SCRAPER] Fatal Error in scrape cycle:`, error);
    return { success: false, error: error.message };
  }
}

function msUntilNextUTC(hour, minute = 0) {
  const now = new Date();
  const next = new Date();
  next.setUTCHours(hour, minute, 0, 0);
  if (next <= now) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  return next.getTime() - now.getTime();
}

function scheduleNextRun(targetHour, targetMinute = 0) {
  const delayMs = msUntilNextUTC(targetHour, targetMinute);
  const hoursFormatted = (delayMs / 3600000).toFixed(1);
  console.log(`[SCHEDULE] Next run set for UTC ${String(targetHour).padStart(2, '0')}:${String(targetMinute).padStart(2, '0')} (in ${hoursFormatted} hours).`);

  setTimeout(async () => {
    const result = await runScrapeCycle();
    if (!result || !result.success) {
      console.warn(`[SCHEDULE] Scrape cycle failed. Retrying in 5 minutes...`);
      setTimeout(async () => {
        await runScrapeCycle();
      }, 5 * 60 * 1000);
    }
    scheduleNextRun(targetHour, targetMinute);
  }, delayMs);
}

function startSchedulerDaemon() {
  console.log('[SCHEDULE DAEMON] Play Store Scraper Daemon started.');
  console.log('[SCHEDULE DAEMON] Configured for TWICE DAILY execution at 02:00 UTC and 14:00 UTC.');

  // Schedule twice daily runs: 02:00 UTC and 14:00 UTC
  scheduleNextRun(2, 0);
  scheduleNextRun(14, 0);
}

// Graceful shutdown handling
process.on('SIGINT', async () => {
  console.log('\nGracefully shutting down Play Store Scraper daemon...');
  await prisma.$disconnect();
  process.exit(0);
});

// Entry Point
const runNow = process.argv.includes('--now');
if (runNow) {
  console.log('[CLI] Running immediate Play Store scrape cycle (--now specified)...');
  runScrapeCycle().then(() => {
    startSchedulerDaemon();
  });
} else {
  startSchedulerDaemon();
}
