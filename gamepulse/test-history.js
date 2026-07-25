const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function test() {
  try {
    const gameIds = ["1"];
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);
    const metric = 'downloads';

    const snaps = await prisma.historicalSnapshot.findMany({
        where: {
          gameId: { in: gameIds },
          timestamp: { gte: cutoffDate }
        },
        orderBy: { timestamp: 'asc' }
      });
      console.log(snaps);
  } catch (err) {
    console.error(err);
  }
}

test();
