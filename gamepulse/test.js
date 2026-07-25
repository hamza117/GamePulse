const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function main() {
  const games = await prisma.game.findMany({
    take: 5,
    select: { title: true, lastUpdated: true, releasedAt: true, categoryId: true }
  });
  console.log('Sample games:', games);
}

main().finally(() => prisma.$disconnect());
