/**
 * Sync All DB Games with Live Google Play Store Downloads, Ratings & Dates
 * 
 * Replaces old seed fallback values (e.g. 10000 / 10.0K) with live accurate Play Store metrics.
 */

require('dotenv').config();
const gplay = require('google-play-scraper').default || require('google-play-scraper');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const path = require('path');
const dbUrl = (process.env.DATABASE_URL || `file:${path.join(__dirname, '..', '..', 'gamepulse.db')}`).replace(/^file:/, '');
const adapter = new PrismaBetterSqlite3({ url: dbUrl });
const prisma = new PrismaClient({ adapter });

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const n = Number(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? fallback : n;
};

async function syncAllAppInstalls() {
  console.log('=== Syncing Real Google Play Downloads & Ratings for All DB Games ===');

  const games = await prisma.game.findMany({
    where: { deletedAt: null },
    select: { id: true, appId: true, title: true, installs: true },
    orderBy: { createdAt: 'desc' }
  });

  console.log(`Found ${games.length} total games to sync live Play Store metrics for.`);

  let updated = 0;
  let failed = 0;

  for (let i = 0; i < games.length; i++) {
    const game = games[i];
    try {
      const liveApp = await gplay.app({ appId: game.appId }).catch(() => null);
      if (liveApp) {
        const realInstalls = BigInt(safeNumber(liveApp.minInstalls || liveApp.maxInstalls, 0));
        const ratingCount = BigInt(safeNumber(liveApp.ratings || liveApp.reviews, 0));
        const releasedAt = liveApp.released ? new Date(liveApp.released) : null;
        const lastUpdated = liveApp.updated ? new Date(liveApp.updated) : new Date();

        await prisma.game.update({
          where: { id: game.id },
          data: {
            installs: realInstalls,
            score: liveApp.score || 0,
            ratingCount,
            releasedAt: (releasedAt && !isNaN(releasedAt.getTime())) ? releasedAt : undefined,
            lastUpdated,
            version: liveApp.version || undefined
          }
        });
        updated++;
      } else {
        failed++;
      }
    } catch (e) {
      failed++;
    }

    if ((i + 1) % 25 === 0) {
      console.log(`  Progress: ${i + 1}/${games.length} games synced... (Updated: ${updated}, Skipped/Failed: ${failed})`);
      await delay(350);
    }
  }

  console.log(`\nSync complete! Updated live Play Store metrics for ${updated} games.`);
  await prisma.$disconnect();
}

syncAllAppInstalls();
