const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const path = require('path');
const fs = require('fs');

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const dbPath = path.join(process.cwd(), 'gamepulse.db');
  return `file:${dbPath}`;
}

const dbUrl = resolveDatabaseUrl();
const cleanDbUrl = dbUrl.replace(/^file:/, '');
const adapter = new PrismaBetterSqlite3({ url: cleanDbUrl });
const prisma = new PrismaClient({ adapter });

async function quickRepair() {
  console.log('--- STARTING PRODUCTION DATABASE REPAIR ---');
  
  console.log('1. Soft-deleting dummy Pixel Quest games...');
  const deleted = await prisma.game.updateMany({
    where: { title: { startsWith: 'Pixel Quest' } },
    data: { deletedAt: new Date() }
  });
  console.log(`Soft-deleted ${deleted.count} dummy games.`);

  console.log('2. Resetting releasedAt dates to drop them from New Games tab...');
  // The continuous background scraper will gradually fetch their true dates!
  const res = await prisma.game.updateMany({
    where: { deletedAt: null },
    data: { releasedAt: new Date('2000-01-01T00:00:00.000Z') }
  });
  console.log(`Reset releasedAt for ${res.count} games.`);
  
  console.log('--- REPAIR COMPLETE ---');
}

quickRepair()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
