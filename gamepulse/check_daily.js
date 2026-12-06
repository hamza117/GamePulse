require('dotenv/config');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const dbUrl = (process.env.DATABASE_URL || `file:${path.join(__dirname, '..', 'gamepulse.db')}`).replace(/^file:/, '');
const adapter = new PrismaBetterSqlite3({ url: dbUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  const cats = await prisma.category.findMany({ where: { playStoreId: { startsWith: 'GAME' } }, take: 5 });
  console.log('Game categories:', cats.length);
  cats.forEach(c => console.log(c.playStoreId + ': ' + c.name));
  
  const total = await prisma.game.count({ where: { deletedAt: null } });
  console.log('\nTotal games in DB:', total);
  
  const recent = await prisma.game.findMany({ where: { deletedAt: null }, take: 3, orderBy: { releasedAt: 'desc' } });
  recent.forEach(g => console.log(g.title + ' | released: ' + g.releasedAt + ' | score: ' + g.score));
  
  await prisma.$disconnect();
}
main().catch(e => { console.error(e.message); prisma.$disconnect(); });
