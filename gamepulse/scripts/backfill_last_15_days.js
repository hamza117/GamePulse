const gplay = require('google-play-scraper').default || require('google-play-scraper');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const path = require('path');
const fs = require('fs');

function resolveDatabaseUrl() {
  require('dotenv').config();
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  const cwdDb = path.join(process.cwd(), 'gamepulse.db');
  const parentDb = path.join(process.cwd(), '..', 'gamepulse.db');
  if (fs.existsSync(cwdDb)) return `file:${cwdDb}`;
  if (fs.existsSync(parentDb)) return `file:${parentDb}`;
  return 'file:./gamepulse.db';
}

const adapter = new PrismaBetterSqlite3({ url: resolveDatabaseUrl() });
const prisma = new PrismaClient({ adapter });

const categoriesToScrape = [
  gplay.category.GAME_ACTION,
  gplay.category.GAME_PUZZLE,
  gplay.category.GAME_CASUAL,
  gplay.category.GAME_ARCADE,
  gplay.category.GAME_SIMULATION,
  gplay.category.GAME_ROLE_PLAYING,
  gplay.category.GAME_STRATEGY,
  gplay.category.GAME_SPORTS,
  gplay.category.GAME_BOARD,
  gplay.category.GAME_CARD,
  gplay.category.GAME_WORD
];

async function backfill() {
  console.log('Starting Backfill for the last 15 days across multiple categories...');
  const past15Days = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);
  let savedCount = 0;

  for (const category of categoriesToScrape) {
    console.log(`Scraping category: ${category}...`);
    try {
      const items = await gplay.list({
        category,
        collection: gplay.collection.NEW_FREE,
        num: 120,
        fullDetail: true,
        country: 'us'
      });

      console.log(`Found ${items.length} items for ${category}. Filtering by release date > ${past15Days.toISOString().split('T')[0]}`);

      for (const app of items) {
        if (!app.released) continue;
        const releasedAt = new Date(app.released);
        
        if (releasedAt >= past15Days) {
          const score = Number(app.score) || 4.5;
          const installs = Number(String(app.minInstalls || 0).replace(/[^0-9]/g, '')) || 10000;
          
          let dbCategory = await prisma.category.findUnique({ where: { playStoreId: category } });
          if (!dbCategory) {
            dbCategory = await prisma.category.create({
              data: {
                name: category.replace('GAME_', '').replace('_', ' '),
                playStoreId: category,
                isGameCategory: true
              }
            });
          }

          let dbDeveloper = await prisma.developer.findFirst({ where: { name: app.developer || 'Unknown' } });
          if (!dbDeveloper) {
            dbDeveloper = await prisma.developer.create({ data: { name: app.developer || 'Unknown' } });
          }

          await prisma.game.upsert({
            where: { appId: app.appId },
            update: {
              releasedAt,
              score,
              installs,
              lastUpdated: new Date()
            },
            create: {
              appId: app.appId,
              title: app.title,
              description: app.summary || app.description || '',
              icon: app.icon,
              headerImage: app.headerImage,
              score,
              installs,
              price: 0,
              isFree: true,
              releasedAt,
              lastUpdated: new Date(),
              categoryId: dbCategory.id,
              developerId: dbDeveloper.id
            }
          });
          savedCount++;
        }
      }
    } catch (e) {
      console.warn(`Failed to scrape ${category}:`, e.message);
    }
  }

  console.log(`Backfill complete! Saved ${savedCount} recently released games.`);
}

backfill().catch(console.error).finally(() => prisma.$disconnect());
