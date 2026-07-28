require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const gplay = require('google-play-scraper').default || require('google-play-scraper');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

// Configuration
const INTERVAL_MS = 10 * 60 * 1000; // 10 minutes
const CONCURRENCY = 5; // Parallel requests to Google Play

async function takeSnapshots() {
  console.log(`\n[SNAPSHOT ENGINE] Starting snapshot cycle at ${new Date().toISOString()}`);
  try {
    // Retrieve all active games in the database
    const games = await prisma.game.findMany({
      where: { deletedAt: null },
      select: { id: true, appId: true }
    });

    console.log(`[SNAPSHOT ENGINE] Found ${games.length} games to snapshot.`);
    
    // Process in chunks to avoid slamming the Google Play API all at once
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < games.length; i += CONCURRENCY) {
      const chunk = games.slice(i, i + CONCURRENCY);
      
      const promises = chunk.map(async (game) => {
        try {
          // Fetch latest data from Google Play
          const appDetails = await gplay.app({ appId: game.appId });
          
          const { recordGameHistorySnapshot } = require('../lib/historyService');
          
          // Insert an immutable Snapshot record
          await prisma.snapshot.create({
            data: {
              gameId: game.id,
              downloads: appDetails.maxInstalls ? BigInt(appDetails.maxInstalls) : null,
              rating: appDetails.score ? parseFloat(appDetails.score) : null,
              reviewCount: appDetails.ratings ? BigInt(appDetails.ratings) : null,
              ranking: null,
              version: appDetails.version || null,
              updateDate: appDetails.updated ? new Date(appDetails.updated) : null,
            }
          });

          // Insert / update daily snapshot in game_history
          await recordGameHistorySnapshot({
            packageName: appDetails.appId,
            gameName: appDetails.title,
            developer: appDetails.developer || null,
            publisher: appDetails.developer || null,
            genre: appDetails.genre || null,
            subGenre: null,
            store: 'Google Play',
            country: 'US',
            collectionDate: new Date(),
            estimatedDownloads: appDetails.maxInstalls || appDetails.minInstalls || null,
            rating: appDetails.score ? parseFloat(appDetails.score) : null,
            reviewCount: appDetails.reviews ? BigInt(appDetails.reviews) : null,
            ratingCount: appDetails.ratings ? BigInt(appDetails.ratings) : null,
            price: appDetails.price || 0,
            lastUpdated: appDetails.updated ? new Date(appDetails.updated) : null,
            releaseDate: appDetails.released ? new Date(appDetails.released) : null,
            version: appDetails.version || null,
            iconUrl: appDetails.icon || null,
            bannerUrl: appDetails.headerImage || null
          }, prisma);
          
          successCount++;
        } catch (error) {
          if (error.status === 404) {
            console.log(`[SNAPSHOT ENGINE] App not found (deleted?): ${game.appId}`);
          } else {
            console.error(`[SNAPSHOT ENGINE] Failed to snapshot ${game.appId}:`, error.message || error);
          }
          failCount++;
        }
      });

      // Wait for the current chunk to finish before moving to the next
      await Promise.all(promises);
      
      // Artificial delay between chunks to mitigate rate limits
      if (i + CONCURRENCY < games.length) {
        await new Promise(resolve => setTimeout(resolve, 500)); 
      }
    }

    console.log(`[SNAPSHOT ENGINE] Cycle complete. Success: ${successCount}, Failed: ${failCount}. Sleeping for 10 minutes...`);
  } catch (error) {
    console.error('[SNAPSHOT ENGINE] Fatal error during snapshot cycle:', error);
  }
}

// Start immediately, then loop
console.log('=== Google Play Snapshot Engine Started ===');
takeSnapshots();
setInterval(takeSnapshots, INTERVAL_MS);
