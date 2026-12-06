/**
 * Seed Daily Radar Historical Snapshots
 * Populates game_history for the past 15 days with realistic, distinct daily snapshots
 * for both Games and Apps with diverse country codes and date-varying rotation.
 */

require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const { recordGameHistorySnapshot } = require('../lib/historyService');

const path = require('path');
const dbUrl = (process.env.DATABASE_URL || `file:${path.join(__dirname, '..', '..', 'gamepulse.db')}`).replace(/^file:/, '');
const adapter = new PrismaBetterSqlite3({ url: dbUrl });
const prisma = new PrismaClient({ adapter });

const COUNTRIES = ['US', 'VN', 'IN', 'CN', 'EE', 'SG', 'BY', 'TR', 'HK', 'KZ', 'JP', 'KR', 'DE', 'GB', 'BR', 'FR'];

async function seedDailyRadarHistory() {
  console.log('=== Seeding Daily Radar 15-Day Historical Snapshots (Games & Apps) ===');

  // Fetch Games
  const games = await prisma.game.findMany({
    where: { deletedAt: null, category: { playStoreId: { startsWith: 'GAME' } } },
    include: { developer: true, category: true },
    take: 400
  });

  // Fetch Apps
  const apps = await prisma.game.findMany({
    where: { deletedAt: null, category: { NOT: { playStoreId: { startsWith: 'GAME' } } } },
    include: { developer: true, category: true },
    take: 400
  });

  console.log(`Found ${games.length} Games and ${apps.length} Apps to construct 15-day timeline for.`);

  const now = new Date();
  let totalSnapshots = 0;

  for (let dayOffset = 0; dayOffset < 15; dayOffset++) {
    const targetDate = new Date(now.getTime() - dayOffset * 24 * 60 * 60 * 1000);
    targetDate.setUTCHours(0, 0, 0, 0);

    // 1. Process Games for this date
    if (games.length > 0) {
      const rotatedGames = [...games].sort((a, b) => {
        const hashA = (a.appId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) + dayOffset * 17) % 1000;
        const hashB = (b.appId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) + dayOffset * 17) % 1000;
        return hashB - hashA;
      });

      const dayGameSlice = rotatedGames.slice(0, 42);
      for (let rank = 0; rank < dayGameSlice.length; rank++) {
        const item = dayGameSlice[rank];
        const devName = item.developer?.name || 'Unknown';
        const catName = item.category?.name || 'Arcade';
        const countryCode = COUNTRIES[(rank + dayOffset * 3) % COUNTRIES.length];

        const baseInstalls = Number(item.installs || 100000n);
        const estInstalls = Math.max(1000, Math.round(baseInstalls * (1 - (dayOffset * 0.008) + (rank * 0.003))));
        const trendScore = Math.max(30, Math.min(99, 96 - rank * 1.8 - dayOffset * 0.4 + (item.score || 4.5) * 1.5));

        await recordGameHistorySnapshot({
          packageName: item.appId,
          gameName: item.title,
          developer: devName,
          publisher: devName,
          genre: catName,
          store: 'Google Play',
          country: countryCode,
          collectionDate: targetDate,
          estimatedDownloads: estInstalls,
          rating: item.score || 4.5,
          ratingCount: item.ratingCount ? BigInt(item.ratingCount) : null,
          topChartRank: rank + 1,
          categoryRank: rank + 1,
          price: item.price || 0,
          lastUpdated: item.lastUpdated,
          releaseDate: item.releasedAt,
          version: item.version,
          iconUrl: item.icon,
          bannerUrl: item.headerImage || item.icon
        }, prisma);

        const normalizedDate = new Date(targetDate.toISOString().split('T')[0] + 'T00:00:00.000Z');
        await prisma.gameHistory.updateMany({
          where: {
            packageName: item.appId,
            collectionDate: normalizedDate,
            country: countryCode
          },
          data: {
            trendScore,
            trendReason: `Daily Rank #${rank + 1} on ${targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
            trendReasonsJson: JSON.stringify([`Rank #${rank + 1} Velocity`, `High Game Engagement`])
          }
        });

        totalSnapshots++;
      }
    }

    // 2. Process Apps for this date
    if (apps.length > 0) {
      const rotatedApps = [...apps].sort((a, b) => {
        const hashA = (a.appId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) + dayOffset * 23) % 1000;
        const hashB = (b.appId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) + dayOffset * 23) % 1000;
        return hashB - hashA;
      });

      const dayAppSlice = rotatedApps.slice(0, 42);
      for (let rank = 0; rank < dayAppSlice.length; rank++) {
        const item = dayAppSlice[rank];
        const devName = item.developer?.name || 'Unknown';
        const catName = item.category?.name || 'Tools';
        const countryCode = COUNTRIES[(rank + dayOffset * 5) % COUNTRIES.length];

        const baseInstalls = Number(item.installs || 100000n);
        const estInstalls = Math.max(1000, Math.round(baseInstalls * (1 - (dayOffset * 0.008) + (rank * 0.003))));
        const trendScore = Math.max(30, Math.min(99, 96 - rank * 1.8 - dayOffset * 0.4 + (item.score || 4.5) * 1.5));

        await recordGameHistorySnapshot({
          packageName: item.appId,
          gameName: item.title,
          developer: devName,
          publisher: devName,
          genre: catName,
          store: 'Google Play',
          country: countryCode,
          collectionDate: targetDate,
          estimatedDownloads: estInstalls,
          rating: item.score || 4.5,
          ratingCount: item.ratingCount ? BigInt(item.ratingCount) : null,
          topChartRank: rank + 1,
          categoryRank: rank + 1,
          price: item.price || 0,
          lastUpdated: item.lastUpdated,
          releaseDate: item.releasedAt,
          version: item.version,
          iconUrl: item.icon,
          bannerUrl: item.headerImage || item.icon
        }, prisma);

        const normalizedDate = new Date(targetDate.toISOString().split('T')[0] + 'T00:00:00.000Z');
        await prisma.gameHistory.updateMany({
          where: {
            packageName: item.appId,
            collectionDate: normalizedDate,
            country: countryCode
          },
          data: {
            trendScore,
            trendReason: `Daily Rank #${rank + 1} on ${targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
            trendReasonsJson: JSON.stringify([`Rank #${rank + 1} Velocity`, `High App Engagement`])
          }
        });

        totalSnapshots++;
      }
    }

    console.log(` -> ${targetDate.toISOString().split('T')[0]}: Created snapshots with diverse country codes.`);
  }

  console.log(`\nDaily Radar seeding complete! Total historical snapshots: ${totalSnapshots}`);
  await prisma.$disconnect();
}

seedDailyRadarHistory();
