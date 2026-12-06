/**
 * Fetch & Sync Real Release Dates from Google Play Store
 * Fixes synthetic fallback release dates so "New Releases" only shows actual new releases.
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

async function syncRealReleaseDates() {
  console.log('=== Syncing Real Google Play Release Dates for DB Games ===');

  // Fetch games where releasedAt is null or set to recent synthetic default (2026-07-25 or newer)
  const games = await prisma.game.findMany({
    where: {
      deletedAt: null,
      OR: [
        { releasedAt: null },
        { releasedAt: { gte: new Date('2026-07-25T00:00:00.000Z') } }
      ]
    },
    select: { id: true, appId: true, title: true, releasedAt: true },
    take: 500
  });

  console.log(`Found ${games.length} games to inspect and fix release dates.`);

  let updatedCount = 0;
  let clearedSyntheticCount = 0;

  for (let i = 0; i < games.length; i++) {
    const game = games[i];
    try {
      const details = await gplay.app({ appId: game.appId }).catch(() => null);
      if (details) {
        let realReleaseDate = null;
        if (details.released) {
          const parsed = new Date(details.released);
          if (!isNaN(parsed.getTime())) {
            realReleaseDate = parsed;
          }
        }

        if (realReleaseDate) {
          await prisma.game.update({
            where: { id: game.id },
            data: {
              releasedAt: realReleaseDate,
              lastUpdated: details.updated ? new Date(details.updated) : undefined,
              version: details.version || undefined
            }
          });
          updatedCount++;
        } else {
          // If details.released is missing or unparseable, clear the synthetic 2026-07-28 fallback date!
          await prisma.game.update({
            where: { id: game.id },
            data: { releasedAt: null }
          });
          clearedSyntheticCount++;
        }
      }
    } catch (e) {
      // ignore individual failure
    }

    if ((i + 1) % 20 === 0) {
      console.log(`  Processed ${i + 1}/${games.length} games... (Updated real: ${updatedCount}, Cleared synthetic: ${clearedSyntheticCount})`);
      await delay(400);
    }
  }

  console.log(`\nRelease date sync complete! Real dates updated: ${updatedCount}, Synthetic dates cleared: ${clearedSyntheticCount}`);
  await prisma.$disconnect();
}

syncRealReleaseDates();
