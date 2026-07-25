const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ log: ['query'] });

async function run() {
  const dateFilter = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  try {
    await prisma.game.findMany({
      where: {
        deletedAt: null,
        releasedAt: {
          gte: dateFilter
        }
      },
      take: 1
    });
  } catch (err) {
    console.error(err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
