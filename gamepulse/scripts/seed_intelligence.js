const gplay = require('google-play-scraper').default || require('google-play-scraper');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function seedIntelligence() {
  console.log('Starting Deep Intelligence Sync...');
  
  // 1. Fetch wide arrays of raw data
  console.log('Fetching raw pools from multiple categories...');
  
  const gameCategories = [
    gplay.category.GAME_ACTION, gplay.category.GAME_PUZZLE, 
    gplay.category.GAME_STRATEGY, gplay.category.GAME_ROLE_PLAYING,
    gplay.category.GAME_SIMULATION, gplay.category.GAME_SPORTS
  ];
  
  let newPool = [];
  let topPool = [];
  
  for (const cat of gameCategories) {
    const newApps = await gplay.list({ cluster: 'new', category: cat, num: 100 }).catch(()=>[]);
    const topApps = await gplay.list({ collection: gplay.collection.TOP_FREE, category: cat, num: 100 }).catch(()=>[]);
    newPool = newPool.concat(newApps);
    topPool = topPool.concat(topApps);
  }

  const searchPool = await gplay.search({ term: 'new game 2026', num: 100 }).catch(()=>[]);
  
  const allRaw = [...newPool, ...searchPool, ...topPool];
  const uniqueIds = Array.from(new Set(allRaw.map(a => a.appId)));
  console.log(`Found ${uniqueIds.length} unique apps. Fetching deep metadata...`);

  let count = 0;
  for (const appId of uniqueIds) {
    try {
      const app = await gplay.app({ appId });
      
      let developer = await prisma.developer.findFirst({
        where: { name: app.developer }
      });
      if (!developer) {
        developer = await prisma.developer.create({
          data: { name: app.developer, website: app.developerWebsite || '' }
        });
      }

      // Handle category safely
      const categoryPlayStoreId = app.genreId || 'GAME';
      const category = await prisma.category.upsert({
        where: { playStoreId: categoryPlayStoreId },
        update: {},
        create: { playStoreId: categoryPlayStoreId, name: app.genre || 'Games' }
      });

      await prisma.game.upsert({
        where: { appId: app.appId },
        update: {
          title: app.title,
          icon: app.icon,
          score: app.score || 0,
          installs: parseInt(app.minInstalls) || 0,
          releasedAt: app.released ? new Date(app.released) : null,
          lastUpdated: app.updated ? new Date(app.updated) : null,
          categoryId: category.id,
        },
        create: {
          appId: app.appId,
          title: app.title,
          icon: app.icon,
          score: app.score || 0,
          installs: parseInt(app.minInstalls) || 0,
          developerId: developer.id,
          categoryId: category.id,
          releasedAt: app.released ? new Date(app.released) : null,
          lastUpdated: app.updated ? new Date(app.updated) : null,
        }
      });
      

      count++;
      if (count % 10 === 0) console.log(`Synced ${count}/${uniqueIds.length}`);
    } catch (e) {
      // Ignore errors for individual apps
    }
  }

  console.log('Deep Intelligence Sync Complete!');
}

seedIntelligence().then(() => process.exit(0));
