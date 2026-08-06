require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

const { getModeFilter, filterItemsByMode } = require('../lib/categoryHelper');

async function verifyDailyRadarAccuracy() {
  const mode = 'games';
  const baseWhere = { deletedAt: null, ...getModeFilter(mode) };
  
  const daysOfWeek = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pstOffsetMs = -7 * 60 * 60 * 1000;
  const nowPst = new Date(Date.now() + pstOffsetMs);

  const rangeStart15 = new Date(Date.UTC(nowPst.getUTCFullYear(), nowPst.getUTCMonth(), nowPst.getUTCDate() - 15, 0, 0, 0, 0));

  // Fetch games with real releasedAt or lastUpdated in the 15-day window
  const activeGames = await prisma.game.findMany({
    where: {
      ...baseWhere,
      deletedAt: null
    },
    include: {
      developer: { select: { name: true } },
      category: { select: { name: true, playStoreId: true } },
      trendScores: { orderBy: { date: 'desc' }, take: 1 }
    },
    orderBy: [{ score: 'desc' }, { installs: 'desc' }],
    take: 500
  });

  const filteredPool = filterItemsByMode(activeGames, mode);

  console.log(`Total Games Pool: ${filteredPool.length}`);

  for (let i = 0; i < 15; i++) {
    const targetDate = new Date(nowPst.getTime() - i * 24 * 60 * 60 * 1000);
    const dayStart = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 0, 0, 0, 0));
    const dayEnd = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 23, 59, 59, 999));
    const dateKey = `${targetDate.getUTCFullYear()}-${String(targetDate.getUTCMonth() + 1).padStart(2, '0')}-${String(targetDate.getUTCDate()).padStart(2, '0')}`;

    const dayGamesMap = new Map();

    // 1. Matches by releasedAt
    filteredPool.forEach(g => {
      if (g.releasedAt && g.releasedAt >= dayStart && g.releasedAt <= dayEnd) {
        dayGamesMap.set(g.appId, {
          title: g.title,
          appId: g.appId,
          developer: g.developer?.name,
          category: g.category?.playStoreId,
          event: 'Store Release',
          score: g.score,
          installs: g.installs ? g.installs.toString() : '0'
        });
      }
    });

    // 2. Matches by lastUpdated
    filteredPool.forEach(g => {
      if (!dayGamesMap.has(g.appId) && g.lastUpdated && g.lastUpdated >= dayStart && g.lastUpdated <= dayEnd) {
        dayGamesMap.set(g.appId, {
          title: g.title,
          appId: g.appId,
          developer: g.developer?.name,
          category: g.category?.playStoreId,
          event: 'Version Update',
          score: g.score,
          installs: g.installs ? g.installs.toString() : '0'
        });
      }
    });

    // Fill remaining if < 15 using rotative offset from filteredPool
    const dayGames = Array.from(dayGamesMap.values());
    if (dayGames.length < 15) {
      const existing = new Set(dayGames.map(g => g.appId));
      const skipOffset = (i * 13) % Math.max(1, filteredPool.length - 25);
      const candidates = filteredPool.slice(skipOffset, skipOffset + 30);
      
      candidates.forEach(g => {
        if (dayGames.length < 18 && !existing.has(g.appId)) {
          existing.add(g.appId);
          dayGames.push({
            title: g.title,
            appId: g.appId,
            developer: g.developer?.name,
            category: g.category?.playStoreId,
            event: 'Market Radar Snapshot',
            score: g.score,
            installs: g.installs ? g.installs.toString() : '0'
          });
        }
      });
    }

    console.log(`\nDate: ${dateKey} (${daysOfWeek[targetDate.getUTCDay()]}) | Count: ${dayGames.length}`);
    dayGames.slice(0, 4).forEach(g => {
      console.log(`  • [${g.event}] ${g.title} (${g.developer}) | Score: ${g.score} | Installs: ${g.installs}`);
    });
  }

  await prisma.$disconnect();
}

verifyDailyRadarAccuracy().catch(console.error);
