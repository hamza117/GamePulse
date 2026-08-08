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

const TARGET_COUNTRIES = ['us', 'in', 'jp', 'kr', 'de', 'gb', 'fr', 'br', 'vn'];

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const n = Number(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? fallback : n;
};

async function processApp(app, countryCode) {
  try {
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
        releasedAt, // Real date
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
        releasedAt, // Real date
        developerId: dev.id,
        categoryId: cat.id
      }
    });

    return true;
  } catch (err) {
    return false;
  }
}

const GAME_CATEGORIES = [
  'GAME_ACTION', 'GAME_ADVENTURE', 'GAME_ARCADE', 'GAME_BOARD', 'GAME_CARD',
  'GAME_CASINO', 'GAME_CASUAL', 'GAME_EDUCATIONAL', 'GAME_MUSIC', 'GAME_PUZZLE',
  'GAME_RACING', 'GAME_ROLE_PLAYING', 'GAME_SIMULATION', 'GAME_SPORTS',
  'GAME_STRATEGY', 'GAME_TRIVIA', 'GAME_WORD'
];

async function scrapeRealNewGames() {
  console.log('Starting deep scrape of REAL new games across 9 countries and 17 categories...');
  let totalSaved = 0;

  for (const country of TARGET_COUNTRIES) {
    for (const cat of GAME_CATEGORIES) {
      console.log(`Scraping NEW_FREE in ${country} for category ${cat}...`);
      try {
        const newGames = await gplay.list({
          category: gplay.category[cat] || cat,
          collection: gplay.collection.NEW_FREE,
          num: 120, // get maximum new games possible
          fullDetail: true,
          country: country
        });

        console.log(`Found ${newGames.length} new games in ${country} (${cat}). Processing...`);
        for (let i = 0; i < newGames.length; i++) {
          const success = await processApp(newGames[i], country);
          if (success) totalSaved++;
        }
      } catch (e) {
        console.warn(`Failed to scrape ${country} (${cat}):`, e.message);
      }
      await delay(500); // polite delay between categories
    }
  }

  console.log(`\nSuccessfully saved ${totalSaved} REAL new games with authentic release dates!`);
  
  // Wipe cache to ensure dashboard gets new data immediately
  try {
    const redis = cache.getClient();
    if (redis) {
      await redis.flushall();
      console.log('Redis cache successfully wiped.');
    }
  } catch (e) {
    console.warn('Failed to wipe cache:', e.message);
  }
}

scrapeRealNewGames().catch(console.error).finally(() => prisma.$disconnect());
