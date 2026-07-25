const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const Database = require('better-sqlite3');

const db = new Database('./gamepulse.db');
const adapter = new PrismaBetterSqlite3(db);
const prisma = new PrismaClient({ adapter });

async function checkNewGames() {
  const games = await prisma.game.findMany({
    where: {
      releasedAt: {
        not: null
      }
    },
    orderBy: { releasedAt: 'desc' },
    take: 10
  });

  console.log("Latest games by releasedAt:");
  games.forEach(g => console.log(`${g.title} - ${g.releasedAt} - appId: ${g.appId}`));

  const allGames = await prisma.game.count();
  const nullReleasedAt = await prisma.game.count({ where: { releasedAt: null } });
  console.log(`\nTotal games: ${allGames}, Games with null releasedAt: ${nullReleasedAt}`);
}

checkNewGames().catch(console.error).finally(() => prisma.$disconnect());
