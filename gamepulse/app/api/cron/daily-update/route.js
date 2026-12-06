/**
 * Daily Auto-Update Cron Endpoint
 * 
 * Scrapes fresh trending data from Google Play Store daily:
 *   - Top 200 free games (across all GAME_* categories)
 *   - Top 200 free apps (non-game categories)
 *   - Upserts game records with live install/rating data
 *   - Records GameHistory snapshots → auto-triggers TrendEngine + BreakoutEngine
 *   - Busts all dashboard caches so users see fresh data immediately
 * 
 * Secured via CRON_SECRET env var.
 * Called daily by the in-process scheduler or an external cron at 02:00 UTC.
 */

import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { normalizeCategoryPlayStoreId } from '@/lib/categoryHelper';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes max (Next.js)

// CJS modules loaded lazily to avoid ESM/CJS issues at build time
let gplay = null;
let recordGameHistorySnapshot = null;

function loadDeps() {
  if (!gplay) {
    try {
      gplay = require('google-play-scraper').default || require('google-play-scraper');
    } catch (e) {
      console.warn('[CRON] google-play-scraper load warning:', e.message);
    }
  }
  if (!recordGameHistorySnapshot) {
    try {
      ({ recordGameHistorySnapshot } = require('../../../../lib/historyService'));
    } catch (e) {
      console.warn('[CRON] historyService load warning:', e.message);
    }
  }
}

// ── Auth ──────────────────────────────────────────────────────────────────────
function isAuthorized(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true; // No secret set → allow (dev mode)
  const authHeader = request.headers.get('authorization');
  const querySecret = new URL(request.url).searchParams.get('secret');
  return (
    authHeader === `Bearer ${secret}` ||
    querySecret === secret
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const n = Number(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? fallback : n;
};

// Process a batch of raw gplay app objects into the DB
async function processApps(apps, collectionDate, log) {
  let saved = 0;
  let failed = 0;

  for (let i = 0; i < apps.length; i++) {
    const app = apps[i];
    if (!app || !app.appId || !app.title) { failed++; continue; }

    try {
      // 1. Resolve / upsert developer
      const devName = app.developer || 'Unknown Developer';
      let dev = await prisma.developer.findFirst({ where: { name: devName } });
      if (!dev) {
        dev = await prisma.developer.create({
          data: { name: devName, email: app.developerEmail || null, website: app.developerWebsite || null }
        });
      }

      const SPAM_KEYWORDS = [
        'vpn', 'proxy', 'loan', 'dating', 'browser', 'music player', 'video player',
        'video downloader', 'pdf', 'scanner', 'cleaner', 'antivirus', 'weather',
        'keyboard', 'ringtone', 'status saver', 'earn money', 'crypto', 'wallet',
        'guide for', 'tips for', 'tricks for', 'mods for', 'skins for', 'free robux',
        'free diamonds', 'hack', 'cheats', 'companion app', 'companion for',
        'sports betting', 'live score', 'flash score', 'investment', 'trading',
        'lending', 'mortgage', 'insurance', 'dating app', 'meet singles', 'chat room',
        'messenger', 'recovery', 'data recovery', 'lock screen', 'app lock', 'gallery',
        'vr store', 'market launcher', 'game booster', 'game launcher', 'gamepad',
        'game companion', 'game wallpaper', 'game calculator', 'game tracker',
        'game benchmark', 'game optimizer', 'game maker', 'skins maker'
      ];
      const titleLower = (app.title || '').toLowerCase();
      const appIdLower = (app.appId || '').toLowerCase();
      const isSpamApp = SPAM_KEYWORDS.some(kw => titleLower.includes(kw) || appIdLower.includes(kw));

      // 2. Resolve / upsert category using strict normalizeCategoryPlayStoreId
      const rawGenreId = app.genreId;
      const catName = app.genre || 'Casual';
      let isAppHint = rawGenreId ? !rawGenreId.startsWith('GAME') : false;
      
      if (isSpamApp) isAppHint = true;
      
      let catId = normalizeCategoryPlayStoreId(rawGenreId, catName, isAppHint);
      if (isSpamApp && catId.startsWith('GAME')) catId = 'TOOLS';

      let cat = await prisma.category.findUnique({ where: { playStoreId: catId } });
      if (!cat) {
        cat = await prisma.category.create({ data: { playStoreId: catId, name: catName } });
      }

      // 3. Parse numbers
      const installs = BigInt(safeNumber(app.minInstalls || app.maxInstalls, 1000));
      const ratingCount = BigInt(safeNumber(app.ratings || app.reviews, 0));
      const releasedAt = app.released ? new Date(app.released) : null;
      const lastUpdated = app.updated ? new Date(app.updated) : new Date();

      // 4. Upsert game record with fresh data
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

      // 5. Record daily GameHistory snapshot
      // This auto-triggers: trendEngine + breakoutEngine + confidenceEngine
      if (recordGameHistorySnapshot) {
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
      }

      saved++;
    } catch (err) {
      failed++;
      log.push(`  ⚠ ${app.appId}: ${err.message}`);
    }

    // Throttle: pause every 10 apps to avoid rate limits
    if ((i + 1) % 10 === 0) await delay(500);
  }

  return { saved, failed };
}

// ── Main GET handler (called by scheduler or external cron) ──────────────────
export async function GET(request) {
  loadDeps(); // ensure gplay + historyService are loaded

  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!gplay) {
    return NextResponse.json({ error: 'google-play-scraper not available' }, { status: 500 });
  }

  const startTime = Date.now();
  const collectionDate = new Date();
  const log = [];

  log.push(`[DAILY UPDATE] Started at ${collectionDate.toISOString()}`);

  try {
    // ── STEP 1: Scrape Top 200 Games (across 7 game categories) ──────────────
    log.push('\n[STEP 1] Scraping top games from Google Play...');

    const gameCategories = [
      gplay.category.GAME_ACTION,
      gplay.category.GAME_ARCADE,
      gplay.category.GAME_CASUAL,
      gplay.category.GAME_PUZZLE,
      gplay.category.GAME_STRATEGY,
      gplay.category.GAME_SIMULATION,
      gplay.category.GAME_SPORTS,
      gplay.category.GAME_ADVENTURE,
      gplay.category.GAME_ROLE_PLAYING,
      gplay.category.GAME_RACING,
      gplay.category.GAME_WORD,
      gplay.category.GAME_CARD,
      gplay.category.GAME_BOARD,
      gplay.category.GAME_TRIVIA,
      gplay.category.GAME_EDUCATIONAL,
    ].filter(Boolean);

    let rawGames = [];

    // Fetch TOP_FREE from main GAME category (broad, up to 200)
    try {
      const topGames = await gplay.list({
        category: gplay.category.GAME,
        collection: gplay.collection.TOP_FREE,
        num: 200,
        country: 'us'
      });
      rawGames.push(...topGames);
      log.push(`  Fetched ${topGames.length} from TOP_FREE/GAME`);
    } catch (e) {
      log.push(`  ⚠ TOP_FREE/GAME failed: ${e.message}`);
    }

    // Fetch from 5 specific game categories to get genre diversity
    const sampleCategories = gameCategories.slice(0, 5);
    for (const cat of sampleCategories) {
      try {
        const results = await gplay.list({
          category: cat,
          collection: gplay.collection.TOP_FREE,
          num: 50,
          country: 'us'
        });
        rawGames.push(...results);
        await delay(300);
      } catch (e) {
        // skip failed category
      }
    }

    // Deduplicate by appId
    const gameMap = new Map();
    rawGames.forEach((app, idx) => {
      if (app && app.appId) {
        if (!gameMap.has(app.appId)) {
          gameMap.set(app.appId, { ...app, rank: idx + 1 });
        }
      }
    });
    const uniqueGames = Array.from(gameMap.values()).slice(0, 300);
    log.push(`  Total unique games to process: ${uniqueGames.length}`);

    const gamesResult = await processApps(uniqueGames, collectionDate, log);
    log.push(`  ✓ Games: ${gamesResult.saved} saved, ${gamesResult.failed} failed`);

    // ── STEP 2: Scrape Top 200 Apps (non-game categories) ────────────────────
    log.push('\n[STEP 2] Scraping top apps from Google Play...');

    const appCategories = [
      'TOOLS', 'ENTERTAINMENT', 'PRODUCTIVITY', 'COMMUNICATION',
      'SOCIAL', 'FINANCE', 'HEALTH_AND_FITNESS', 'SHOPPING',
      'EDUCATION', 'MUSIC_AND_AUDIO', 'PHOTOGRAPHY', 'PERSONALIZATION'
    ];

    let rawApps = [];

    // Fetch from the top-level (no category filter) to get overall top free
    try {
      const topApps = await gplay.list({
        collection: gplay.collection.TOP_FREE,
        num: 200,
        country: 'us'
      });
      rawApps.push(...topApps);
      log.push(`  Fetched ${topApps.length} from TOP_FREE (all)`);
    } catch (e) {
      log.push(`  ⚠ TOP_FREE (all) failed: ${e.message}`);
    }

    // Add 3 specific app categories
    for (const catId of appCategories.slice(0, 3)) {
      try {
        const results = await gplay.list({
          category: catId,
          collection: gplay.collection.TOP_FREE,
          num: 50,
          country: 'us'
        });
        rawApps.push(...results);
        await delay(300);
      } catch (e) {
        // skip
      }
    }

    const appMap = new Map();
    rawApps.forEach((app, idx) => {
      if (app && app.appId) {
        if (!appMap.has(app.appId)) {
          appMap.set(app.appId, { ...app, rank: idx + 1 });
        }
      }
    });
    const uniqueApps = Array.from(appMap.values()).slice(0, 300);
    log.push(`  Total unique apps to process: ${uniqueApps.length}`);

    const appsResult = await processApps(uniqueApps, collectionDate, log);
    log.push(`  ✓ Apps: ${appsResult.saved} saved, ${appsResult.failed} failed`);

    // ── STEP 3: Bust all dashboard caches ────────────────────────────────────
    log.push('\n[STEP 3] Busting dashboard caches...');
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
    for (const key of cachePatterns) {
      try { await cache.del(key); } catch (e) {}
    }
    log.push(`  ✓ Cleared ${cachePatterns.length} cache keys`);

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    const summary = {
      success: true,
      duration: `${duration}s`,
      games: gamesResult,
      apps: appsResult,
      runAt: collectionDate.toISOString()
    };

    log.push(`\n[DAILY UPDATE] Completed in ${duration}s`);
    console.log(log.join('\n'));

    return NextResponse.json({ ...summary, log });
  } catch (error) {
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.error('[DAILY UPDATE] Fatal error:', error);
    log.push(`\n[FATAL ERROR] ${error.message}`);
    return NextResponse.json({
      success: false,
      error: error.message,
      duration: `${duration}s`,
      log
    }, { status: 500 });
  }
}
