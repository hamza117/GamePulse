const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient(); // Default

async function run() {
  try {
    const now = new Date();
    
    // Simulate Newest Games tab (90d filter)
    const dateFilter = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    const baseWhere = {
      deletedAt: null,
      releasedAt: {
        gte: dateFilter
      }
    };
    
    const games = await prisma.game.findMany({
      where: baseWhere,
      orderBy: { releasedAt: 'desc' },
      take: 100
    });
    
    console.log(`[90d] Found ${games.length} games`);
    
    // Simulate Newest Games tab (All Time filter -> dateFilter is null)
    const baseWhereAllTime = {
      deletedAt: null,
      releasedAt: { gte: new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000) }
    };
    
    const gamesAllTime = await prisma.game.findMany({
      where: baseWhereAllTime,
      orderBy: { releasedAt: 'desc' },
      take: 100
    });
    
    console.log(`[All Time] Found ${gamesAllTime.length} games`);
    
  } catch (err) {
    console.error(err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
