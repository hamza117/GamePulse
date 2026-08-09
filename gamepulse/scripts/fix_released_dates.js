const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const path = require('path');
const fs = require('fs');
const gplay = require('google-play-scraper').default || require('google-play-scraper');

function resolveDatabaseUrl() {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  return path.join(__dirname, '..', '..', 'gamepulse.db');
}

const dbUrl = resolveDatabaseUrl();
const cleanDbUrl = dbUrl.replace(/^file:/, '');
const adapter = new PrismaBetterSqlite3({ url: cleanDbUrl });
const prisma = new PrismaClient({ adapter });

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function fixDatabase() {
  console.log('--- STARTING DATABASE REPAIR ---');
  
  // 1. Delete dummy "Pixel Quest" games seeded by autoSeed
  console.log('1. Soft-deleting dummy Pixel Quest games...');
  const deleted = await prisma.game.updateMany({
    where: {
      title: { startsWith: 'Pixel Quest' }
    },
    data: {
      deletedAt: new Date()
    }
  });
  console.log(`Deleted ${deleted.count} dummy games.`);

  // 2. Fetch all active games
  console.log('2. Fetching all remaining games to repair releasedAt dates...');
  const games = await prisma.game.findMany({
    where: { deletedAt: null },
    select: { id: true, appId: true, title: true }
  });

  console.log(`Found ${games.length} real games. Querying Google Play to restore accurate releasedAt dates...`);
  
  let repaired = 0;
  let failed = 0;

  for (let i = 0; i < games.length; i++) {
    const game = games[i];
    try {
      const details = await gplay.app({ appId: game.appId, country: 'us' });
      const released = details.released ? new Date(details.released) : null;
      
      if (released && !isNaN(released.getTime())) {
        await prisma.game.update({
          where: { id: game.id },
          data: { releasedAt: released }
        });
        repaired++;
        console.log(`[${i+1}/${games.length}] Fixed: ${game.title} (Released: ${released.toISOString().split('T')[0]})`);
      } else {
        console.log(`[${i+1}/${games.length}] Skipped (no date found): ${game.title}`);
        failed++;
      }
    } catch (e) {
      if (e.status === 404) {
        console.log(`[${i+1}/${games.length}] Not Found on Store, deleting from DB: ${game.title}`);
        await prisma.game.delete({ where: { id: game.id } });
        failed++;
      } else {
        console.error(`[${i+1}/${games.length}] Rate Limited or Error for ${game.title}. Waiting 3s...`);
        failed++;
        await delay(3000); // Backoff
      }
    }
    
    // Polite delay to avoid Google Play 429 Rate Limits
    await delay(300);
  }

  console.log(`--- REPAIR COMPLETE ---`);
  console.log(`Repaired ${repaired} games. Failed/Skipped ${failed} games.`);
}

fixDatabase()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
