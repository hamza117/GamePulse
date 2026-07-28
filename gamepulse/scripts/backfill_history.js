require('dotenv').config();
const { recordGameHistorySnapshot } = require('../lib/historyService');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function backfillHistory() {
  console.log('=== Starting Data Architecture Backfill to game_history ===');

  try {
    const games = await prisma.game.findMany({
      include: {
        developer: true,
        publisher: true,
        category: true,
        aiAnalysis: true,
        snapshots: true,
        rankingHistory: true
      }
    });

    console.log(`Found ${games.length} games to backfill history for.`);
    let totalRecords = 0;

    for (let i = 0; i < games.length; i++) {
      const game = games[i];
      const devName = game.developer ? game.developer.name : null;
      const pubName = game.publisher ? game.publisher.name : (devName || null);
      const genreName = game.category ? game.category.name : null;
      const subGenreName = game.aiAnalysis ? game.aiAnalysis.subGenre : null;

      // Map of dateString -> rank
      const ranksByDate = {};
      (game.rankingHistory || []).forEach(r => {
        const dStr = r.date.toISOString().split('T')[0];
        if (!ranksByDate[dStr] || r.rank < ranksByDate[dStr]) {
          ranksByDate[dStr] = r.rank;
        }
      });

      if (game.snapshots && game.snapshots.length > 0) {
        // Group snapshots by date to take one per day
        const snapsByDate = {};
        for (const snap of game.snapshots) {
          const dateStr = snap.timestamp.toISOString().split('T')[0];
          if (!snapsByDate[dateStr]) {
            snapsByDate[dateStr] = snap;
          }
        }

        for (const [dateStr, snap] of Object.entries(snapsByDate)) {
          const rankForDate = ranksByDate[dateStr] || null;
          await recordGameHistorySnapshot({
            packageName: game.appId,
            gameName: game.title,
            developer: devName,
            publisher: pubName,
            genre: genreName,
            subGenre: subGenreName,
            store: 'Google Play',
            country: 'US',
            collectionDate: new Date(dateStr),
            estimatedDownloads: snap.downloads || game.installs,
            rating: snap.rating || game.score,
            reviewCount: snap.reviewCount,
            ratingCount: game.ratingCount,
            topChartRank: rankForDate,
            categoryRank: rankForDate,
            price: game.price,
            lastUpdated: snap.updateDate || game.lastUpdated,
            releaseDate: game.releasedAt,
            version: snap.version || game.version,
            iconUrl: game.icon,
            bannerUrl: game.headerImage
          }, prisma);
          totalRecords++;
        }
      } else {
        // Create baseline daily history record for today & createdAt/lastUpdated
        const baselineDates = new Set([
          new Date().toISOString().split('T')[0],
          game.lastUpdated ? game.lastUpdated.toISOString().split('T')[0] : null,
          game.createdAt ? game.createdAt.toISOString().split('T')[0] : null
        ].filter(Boolean));

        for (const dateStr of baselineDates) {
          const rankForDate = ranksByDate[dateStr] || null;
          await recordGameHistorySnapshot({
            packageName: game.appId,
            gameName: game.title,
            developer: devName,
            publisher: pubName,
            genre: genreName,
            subGenre: subGenreName,
            store: 'Google Play',
            country: 'US',
            collectionDate: new Date(dateStr),
            estimatedDownloads: game.installs,
            rating: game.score,
            reviewCount: null,
            ratingCount: game.ratingCount,
            topChartRank: rankForDate,
            categoryRank: rankForDate,
            price: game.price,
            lastUpdated: game.lastUpdated,
            releaseDate: game.releasedAt,
            version: game.version,
            iconUrl: game.icon,
            bannerUrl: game.headerImage
          }, prisma);
          totalRecords++;
        }
      }

      if ((i + 1) % 500 === 0) {
        console.log(`Processed ${i + 1}/${games.length} games (${totalRecords} history records created so far)...`);
      }
    }

    console.log(`Backfill complete! Recorded ${totalRecords} historical snapshot entries in game_history.`);
  } catch (error) {
    console.error('Failed to backfill history:', error);
  } finally {
    await prisma.$disconnect();
  }
}

backfillHistory();
