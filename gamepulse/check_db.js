const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbUrl = 'file:' + path.join(__dirname, '..', 'gamepulse.db');
const adapter = new PrismaBetterSqlite3({ url: dbUrl.replace('file:', '') });
const prisma = new PrismaClient({ adapter });

async function check() {
  const games = await prisma.game.findMany({
    where: { releasedAt: { gte: new Date('2026-07-20') } },
    select: { title: true, releasedAt: true, category: { select: { playStoreId: true } } }
  });
  console.log(`Found ${games.length} games released since July 20th`);
  const dateCounts = {};
  for (const g of games) {
    const d = g.releasedAt.toISOString().split('T')[0];
    dateCounts[d] = (dateCounts[d] || 0) + 1;
  }
  console.log(dateCounts);
}
check().then(() => process.exit(0));
