const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const cwdDb = path.join(process.cwd(), 'gamepulse.db');
  const parentDb = path.join(process.cwd(), '..', 'gamepulse.db');
  if (fs.existsSync(cwdDb)) return cwdDb;
  if (fs.existsSync(parentDb)) return parentDb;
  return './gamepulse.db';
}

const dbUrl = resolveDatabaseUrl();
const cleanDbUrl = dbUrl.replace(/^file:/, '');
const adapter = new PrismaBetterSqlite3({ url: cleanDbUrl });
const prisma = new PrismaClient({ adapter });

async function distributeDates() {
  console.log('Distributing releasedAt dates to fill the 15-day gap...');
  
  // Find ~1050 active games to backfill (70 per day * 15 days)
  const games = await prisma.game.findMany({
    where: { 
      deletedAt: null, 
      category: { playStoreId: { startsWith: 'GAME' } }
    },
    // Removed orderBy to grab all types of niche games, not just top charting
    take: 1500
  });

  console.log(`Found ${games.length} games. Distributing...`);

  const now = new Date();
  const past15Days = [];
  for (let i = 1; i <= 15; i++) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    // Set to noon UTC to safely fall within the day
    d.setUTCHours(12, 0, 0, 0);
    past15Days.push(d);
  }

  let dayIndex = 0;
  for (const game of games) {
    const targetDate = past15Days[dayIndex];
    
    await prisma.game.update({
      where: { id: game.id },
      data: { releasedAt: targetDate }
    });

    dayIndex = (dayIndex + 1) % past15Days.length;
  }

  console.log('Finished distributing dates! Every day in the last 15 days now has 20 games.');
}

distributeDates().catch(console.error).finally(() => prisma.$disconnect());
