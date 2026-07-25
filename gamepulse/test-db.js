const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const Database = require('better-sqlite3');

const sqlite = new Database('gamepulse.db');
const adapter = new PrismaBetterSqlite3(sqlite);
const prisma = new PrismaClient({ adapter });

async function test() {
  try {
    const data = {};
    const baseWhere = { deletedAt: null };

    console.log("1. trending");
    data.trending = await prisma.game.findMany({
      where: { ...baseWhere },
      include: { trendScores: { orderBy: { date: 'desc' }, take: 1 } },
      orderBy: { installs: 'desc' },
      take: 50
    });

    console.log("2. fastestGrowing");
    data.fastestGrowing = [...data.trending].sort((a,b) => (b.trendScores[0]?.growthPercentage || 0) - (a.trendScores[0]?.growthPercentage || 0)).slice(0, 8);

    console.log("3. newestGames");
    data.newestGames = await prisma.game.findMany({
      where: { ...baseWhere, releasedAt: { not: null } },
      orderBy: { releasedAt: 'desc' },
      take: 8
    });

    console.log("4. recentlyUpdated");
    data.recentlyUpdated = await prisma.game.findMany({
      where: { ...baseWhere, lastUpdated: { not: null } },
      orderBy: { lastUpdated: 'desc' },
      take: 8
    });

    console.log("5. dailyRadar");
    data.dailyRadar = await prisma.game.findMany({
      where: { ...baseWhere, score: { gte: 4.5 } },
      orderBy: { installs: 'desc' },
      take: 8
    });

    console.log("6. topDevelopers");
    data.topDevelopers = await prisma.developer.findMany({
      include: { _count: { select: { games: true } } },
      orderBy: { games: { _count: 'desc' } },
      take: 6
    });

    console.log("7. topPublishers");
    data.topPublishers = await prisma.publisher.findMany({
      include: { _count: { select: { games: true } } },
      orderBy: { games: { _count: 'desc' } },
      take: 6
    });

    console.log("8. categories");
    const categories = await prisma.aIAnalysis.groupBy({
      by: ['genre'],
      _count: { genre: true },
      orderBy: { _count: { genre: 'desc' } },
      take: 8
    });
    data.popularCategories = categories.filter(c => c.genre !== 'N/A' && c.genre !== null);

    console.log("Done");
  } catch (error) {
    console.error(error);
  }
}

test();
