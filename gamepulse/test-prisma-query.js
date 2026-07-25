const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient(); // Default

async function run() {
  try {
    const now = new Date();
    const dateFilter = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    
    // Simulate Newest Games tab (90d filter)
    const games = await prisma.game.findMany({
      where: {
        deletedAt: null,
        releasedAt: {
          gte: dateFilter
        }
      },
      orderBy: { releasedAt: 'desc' },
      take: 10
    });
    
    console.log(`Found ${games.length} games with releasedAt >= ${dateFilter.toISOString()}`);
    if (games.length > 0) {
      console.log(games.map(g => `${g.title} - ${g.releasedAt}`));
    }
    
    // Total without date filter
    const all = await prisma.game.count();
    console.log(`Total games in DB: ${all}`);

  } catch (err) {
    console.error(err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
