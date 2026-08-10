require('dotenv').config();
const gplay = require('google-play-scraper').default || require('google-play-scraper');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const { cache } = require('../lib/cache');
const path = require('path');
const fs = require('fs');

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const cwdDb = path.join(process.cwd(), 'gamepulse.db');
  const parentDb = path.join(process.cwd(), '..', 'gamepulse.db');
  if (fs.existsSync(cwdDb)) return cwdDb;
  if (fs.existsSync(parentDb)) return parentDb;
  return 'file:gamepulse.db';
}

const adapter = new PrismaBetterSqlite3({ url: resolveDatabaseUrl().replace(/^file:/, '') });
const prisma = new PrismaClient({ adapter });

// Complete list of Google Play supported countries (approx 140)
const ALL_COUNTRIES = [
  'af','al','dz','ao','ag','ar','am','au','at','az','bs','bh','bd','by','be','bz','bj','bo','ba','bw',
  'br','bn','bg','bf','kh','cm','ca','cv','cf','td','cl','cn','co','cg','cd','cr','ci','hr','cy','cz',
  'dk','do','ec','eg','sv','ee','fi','fr','ga','gm','ge','de','gh','gr','gt','gw','ht','hn','hk','hu',
  'is','in','id','iq','ie','il','it','jm','jp','jo','kz','ke','kw','kg','la','lv','lb','ly','li','lt',
  'lu','mo','mk','mg','mw','my','ml','mt','mr','mu','mx','md','mc','mn','me','ma','mz','mm','na','np',
  'nl','nz','ni','ne','ng','no','om','pk','pa','py','pe','ph','pl','pt','qa','ro','ru','rw','sa','sn',
  'rs','sg','sk','si','za','kr','es','lk','sd','se','ch','tw','tj','tz','th','tg','tn','tr','tm','ug',
  'ua','ae','gb','us','uy','uz','ve','vn','ye','zm','zw'
];

const GAME_CATEGORIES = [
  'GAME_ACTION', 'GAME_ADVENTURE', 'GAME_ARCADE', 'GAME_BOARD', 'GAME_CARD',
  'GAME_CASINO', 'GAME_CASUAL', 'GAME_EDUCATIONAL', 'GAME_MUSIC', 'GAME_PUZZLE',
  'GAME_RACING', 'GAME_ROLE_PLAYING', 'GAME_SIMULATION', 'GAME_SPORTS',
  'GAME_STRATEGY', 'GAME_TRIVIA', 'GAME_WORD'
];

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const n = Number(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? fallback : n;
};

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

async function processApp(app, countryCode) {
  try {
    const title = (app.title || '').toLowerCase();
    const appId = (app.appId || '').toLowerCase();
    
    // Stop immediately if the app is a spam utility app pretending to be a game
    const isSpamApp = SPAM_KEYWORDS.some(kw => title.includes(kw) || appId.includes(kw));
    if (isSpamApp) {
      console.log(`[SCRAPER] Skipped spam/utility app: ${app.title} (${app.appId})`);
      return false; 
    }

    const devName = app.developer || 'Unknown Developer';
    let dev = await prisma.developer.findFirst({ where: { name: devName } });
    if (!dev) {
      dev = await prisma.developer.create({
        data: { name: devName, email: app.developerEmail || null, website: app.developerWebsite || null }
      });
    }

    const catId = app.genreId || (app.genre?.toUpperCase().replace(/\s+/g, '_') || 'GAME_CASUAL');
    const catName = app.genre || 'Casual';
    let cat = await prisma.category.findUnique({ where: { playStoreId: catId } });
    if (!cat) {
      cat = await prisma.category.create({ data: { playStoreId: catId, name: catName } });
    }

    const installs = BigInt(safeNumber(app.minInstalls || app.maxInstalls, 1000));
    const ratingCount = BigInt(safeNumber(app.ratings || app.reviews, 0));
    const releasedAt = app.released ? new Date(app.released) : null;
    const lastUpdated = app.updated ? new Date(app.updated) : new Date();

    if (!releasedAt) return false;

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
        releasedAt, 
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

    return true;
  } catch (err) {
    return false;
  }
}

async function startContinuousScraper() {
  console.log('[NEW GAMES SCRAPER] Starting continuous background scan...');
  
  // This function is designed to run indefinitely in a loop, spacing out requests
  while (true) {
    console.log(`[NEW GAMES SCRAPER] Beginning new global cycle over ${ALL_COUNTRIES.length} countries.`);
    let newGamesFound = 0;

    for (const country of ALL_COUNTRIES) {
      for (const cat of GAME_CATEGORIES) {
        try {
          const newGames = await gplay.list({
            category: gplay.category[cat] || cat,
            collection: gplay.collection.NEW_FREE,
            num: 60, // Top 60 is enough for "New" to keep it fast
            fullDetail: true,
            country: country
          });

          for (let i = 0; i < newGames.length; i++) {
            const success = await processApp(newGames[i], country);
            if (success) newGamesFound++;
          }
        } catch (e) {
          // Ignore failures, likely API rate limit or unsupported category in country
        }
        
        // Sleep 1500ms between each category check to avoid rate limiting
        // 141 countries * 17 categories * 1.5s = ~1 hour per full global cycle
        await delay(1500); 
      }
    }

    console.log(`[NEW GAMES SCRAPER] Finished global cycle. Processed/Found ${newGamesFound} new games.`);
    
    // Wipe cache so the dashboard immediately shows the new games
    try {
      const redis = cache.getClient();
      if (redis) await redis.flushall();
    } catch (e) {}

    console.log('[NEW GAMES SCRAPER] Waiting 10 minutes before starting next cycle...');
    await delay(10 * 60 * 1000);
  }
}

startContinuousScraper().catch(console.error);
