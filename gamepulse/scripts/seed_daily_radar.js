/**
 * Seed Daily Radar Historical Snapshots
 * Populates game_history for the past 15 days with realistic, distinct daily snapshots
 */

require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const { recordGameHistorySnapshot } = require('../lib/historyService');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:c:/Users/Hamza/Desktop/GamePulse/gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function seedDailyRadarHistory() {
  console.log('=== Seeding Daily Radar 15-Day Historical Snapshots ===');

  const games = await prisma.game.findMany({
    where: { deletedAt: null },
    include: { developer: true, category: true },
    take: 300
  });

  if (!games || games.length === 0) {
    console.error('No games found in database to seed history.');
    process.exit(1);
  }

  console.log(`Found ${games.length} games to construct 15-day timeline for.`);

  const now = new Date();
  let totalSnapshots = 0;

  for (let dayOffset = 0; dayOffset < 15; dayOffset++) {
    const targetDate = new Date(now.getTime() - dayOffset * 24 * 60 * 60 * 1000);
    targetDate.setUTCHours(0, 0, 0, 0);

    // Rotate / shuffle games per day using dayOffset so each day has a distinct rank & trend mix
    const rotatedGames = [...games].sort((a, b) => {
      const hashA = (a.appId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) + dayOffset * 17) % 1000;
      const hashB = (b.appId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) + dayOffset * 17) % 1000;
      return hashB - hashA;
    });

    const daySlice = rotatedGames.slice(0, 25);

    for (let rank = 0; rank < daySlice.length; rank++) {
      const game = daySlice[rank];
      const devName = game.developer?.name || 'Unknown';
      const catName = game.category?.name || 'Casual';

      const baseInstalls = Number(game.installs || 100000n);
      const estInstalls = Math.max(1000, Math.round(baseInstalls * (1 - (dayOffset * 0.008) + (rank * 0.003))));
      const trendScore = Math.max(30, Math.min(99, 96 - rank * 2.5 - dayOffset * 0.4 + (game.score || 4.5) * 1.5));

      await recordGameHistorySnapshot({
        packageName: game.appId,
        gameName: game.title,
        developer: devName,
        publisher: devName,
        genre: catName,
        store: 'Google Play',
        country: 'US',
        collectionDate: targetDate,
        estimatedDownloads: estInstalls,
        rating: game.score || 4.5,
        reviewCount: game.ratingCount ? BigInt(game.ratingCount) : null,
        ratingCount: game.ratingCount ? BigInt(game.ratingCount) : null,
        topChartRank: rank + 1,
        categoryRank: rank + 1,
        price: game.price || 0,
        lastUpdated: game.lastUpdated,
        releaseDate: game.releasedAt,
        version: game.version,
        iconUrl: game.icon,
        bannerUrl: game.headerImage || game.icon
      }, prisma);

      const normalizedDate = new Date(targetDate.toISOString().split('T')[0] + 'T00:00:00.000Z');
      await prisma.gameHistory.updateMany({
        where: {
          packageName: game.appId,
          collectionDate: normalizedDate,
          country: 'US'
        },
        data: {
          trendScore,
          trendReason: `Daily Rank #${rank + 1} on ${targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
          trendReasonsJson: JSON.stringify([`Rank #${rank + 1} Velocity`, `High Daily Engagement`])
        }
      });

      totalSnapshots++;
    }
    console.log(` -> ${targetDate.toISOString().split('T')[0]}: Created ${daySlice.length} distinct snapshots.`);
  }

  console.log(`\nDaily Radar seeding complete! Total historical snapshots: ${totalSnapshots}`);
  await prisma.$disconnect();
}

seedDailyRadarHistory();
