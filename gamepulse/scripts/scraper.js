require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const gplay = require('google-play-scraper').default || require('google-play-scraper');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

// Queue of App IDs to process
const queue = [];
const visited = new Set();

async function seedQueue() {
  console.log('Seeding queue from Top Free and Top Paid collections...');
  try {
    const [topFree, topPaid] = await Promise.all([
      gplay.list({ collection: gplay.collection.TOP_FREE, num: 100 }).catch(() => []),
      gplay.list({ collection: gplay.collection.TOP_PAID, num: 100 }).catch(() => [])
    ]);

    const seedApps = [...topFree, ...topPaid];
    for (const app of seedApps) {
      if (!visited.has(app.appId)) {
        queue.push(app.appId);
        visited.add(app.appId);
      }
    }
    console.log(`Seeded queue with ${queue.length} unique App IDs.`);
  } catch (error) {
    console.error('Failed to seed queue:', error);
  }
}

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function processApp(appId) {
  try {
    // 1. Fetch full details
    const app = await gplay.app({ appId });
    if (!app || !app.title) return;

    // 2. Resolve Developer
    const developerName = app.developer || 'Unknown Developer';
    let developer = await prisma.developer.findFirst({
      where: { name: developerName }
    });
    if (!developer) {
      developer = await prisma.developer.create({
        data: {
          name: developerName,
          email: app.developerEmail || null,
          website: app.developerWebsite || null
        }
      });
    }

    // 3. Resolve Category
    const categoryId = app.genreId || 'UNKNOWN';
    const categoryName = app.genre || 'Unknown Category';
    let category = await prisma.category.findUnique({
      where: { playStoreId: categoryId }
    });
    if (!category) {
      category = await prisma.category.create({
        data: {
          playStoreId: categoryId,
          name: categoryName
        }
      });
    }

    // 4. Resolve Publisher (Optional, often same as dev on Play Store)
    // Sometimes Publisher is not distinctly provided, we'll map Developer to it if needed
    // But for now, we'll keep publisherId null as Play Store doesn't separate them cleanly in raw responses.

    // 5. Upsert Game
    // Note: Installs and RatingCount need to be handled carefully with BigInt
    // Convert to Number or String if Prisma BigInt expects it, Prisma BigInt accepts standard JS BigInt
    
    // Parse numeric fields safely
    let installsNum = null;
    if (app.minInstalls) installsNum = BigInt(app.minInstalls);
    
    let ratingCountNum = null;
    if (app.ratings) ratingCountNum = BigInt(app.ratings);

    // Convert date string to Date object
    let releasedDate = null;
    if (app.released) {
      const d = new Date(app.released);
      if (!isNaN(d)) releasedDate = d;
    }
    
    let updatedDate = null;
    if (app.updated) {
      // updated is usually a unix timestamp in ms
      const d = new Date(app.updated);
      if (!isNaN(d)) updatedDate = d;
    }

    await prisma.game.upsert({
      where: { appId: app.appId },
      update: {
        title: app.title,
        description: app.description,
        icon: app.icon,
        headerImage: app.headerImage,
        screenshots: app.screenshots ? JSON.stringify(app.screenshots) : null,
        score: app.score,
        ratingCount: ratingCountNum,
        installs: installsNum,
        price: app.price,
        isFree: app.free,
        offersIAP: app.offersIAP || false,
        adSupported: app.adSupported || false,
        version: app.version,
        contentRating: app.contentRating,
        lastUpdated: updatedDate,
        releasedAt: releasedDate,
        categoryId: category.id,
        developerId: developer.id
      },
      create: {
        appId: app.appId,
        title: app.title,
        description: app.description,
        icon: app.icon,
        headerImage: app.headerImage,
        screenshots: app.screenshots ? JSON.stringify(app.screenshots) : null,
        score: app.score,
        ratingCount: ratingCountNum,
        installs: installsNum,
        price: app.price,
        isFree: app.free,
        offersIAP: app.offersIAP || false,
        adSupported: app.adSupported || false,
        version: app.version,
        contentRating: app.contentRating,
        lastUpdated: updatedDate,
        releasedAt: releasedDate,
        categoryId: category.id,
        developerId: developer.id
      }
    });

    const { recordGameHistorySnapshot } = require('../lib/historyService');
    await recordGameHistorySnapshot({
      packageName: app.appId,
      gameName: app.title,
      developer: developerName,
      publisher: developerName,
      genre: categoryName,
      subGenre: null,
      store: 'Google Play',
      country: 'US',
      collectionDate: new Date(),
      estimatedDownloads: app.maxInstalls || app.minInstalls || 0,
      rating: app.score,
      reviewCount: app.reviews ? BigInt(app.reviews) : null,
      ratingCount: ratingCountNum,
      price: app.price,
      lastUpdated: updatedDate,
      releaseDate: releasedDate,
      version: app.version,
      iconUrl: app.icon,
      bannerUrl: app.headerImage
    }, prisma);

    console.log(`[SAVED & HISTORIZED] ${app.title} (${app.appId})`);

    // 6. Traverse Graph: Find similar apps to queue
    const similarApps = await gplay.similar({ appId }).catch(() => []);
    let newDiscoveries = 0;
    
    for (const sim of similarApps) {
      if (!visited.has(sim.appId)) {
        // Also check DB quickly to avoid querying if already saved
        const exists = await prisma.game.findUnique({ where: { appId: sim.appId }, select: { id: true }});
        if (!exists) {
          queue.push(sim.appId);
          newDiscoveries++;
        }
        visited.add(sim.appId);
      }
    }
    
    if (newDiscoveries > 0) {
      console.log(`  -> Discovered ${newDiscoveries} new connected apps. Queue size: ${queue.length}`);
    }

  } catch (error) {
    if (error.status === 404) {
      console.log(`[NOT FOUND] App ${appId} is no longer available.`);
    } else {
      console.error(`[ERROR] Failed to process ${appId}:`, error.stack);
    }
  }
}

async function runScraper() {
  console.log('=== Google Play Graph Scraper Started ===');
  
  // Seed initial queue
  await seedQueue();

  // Infinite crawl loop
  while (true) {
    if (queue.length === 0) {
      console.log('Queue is empty! Re-seeding...');
      await seedQueue();
      await delay(5000);
      continue;
    }

    // Dequeue a batch of 5 to process concurrently to speed up
    const batchSize = 5;
    const batch = queue.splice(0, batchSize);
    
    await Promise.all(batch.map(appId => processApp(appId)));
    
    // Slight delay to prevent rate-limiting from Google Play
    await delay(1000);
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nGracefully shutting down scraper...');
  await prisma.$disconnect();
  process.exit(0);
});

// Run
runScraper();
