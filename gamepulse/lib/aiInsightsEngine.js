const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

function getPrismaInstance(customPrisma) {
  if (customPrisma) return customPrisma;
  if (global.prisma) return global.prisma;
  const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
  return new PrismaClient({ adapter });
}

/**
 * Generates empirical human-readable AI insights for a game on a target date
 */
async function generateGameInsights(packageName, targetDateInput = null, customPrismaClient = null) {
  const prisma = getPrismaInstance(customPrismaClient);

  const targetDate = targetDateInput ? new Date(targetDateInput) : new Date();
  const year = targetDate.getUTCFullYear();
  const month = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(targetDate.getUTCDate()).padStart(2, '0');
  const normalizedDate = new Date(`${year}-${month}-${day}T00:00:00.000Z`);

  // Fetch current daily snapshot
  const currentSnap = await prisma.gameHistory.findFirst({
    where: { packageName, collectionDate: { lte: normalizedDate } },
    orderBy: { collectionDate: 'desc' }
  });

  if (!currentSnap) {
    return null;
  }

  // Fetch history snapshots over the past 30 days
  const thirtyDaysAgo = new Date(normalizedDate);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const historySnaps = await prisma.gameHistory.findMany({
    where: {
      packageName,
      collectionDate: { gte: thirtyDaysAgo, lte: normalizedDate }
    },
    orderBy: { collectionDate: 'asc' }
  });

  // Find 7-day-ago snapshot
  const sevenDaysAgo = new Date(normalizedDate);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const snap7d = historySnaps.find(h => h.collectionDate <= sevenDaysAgo) || historySnaps[0];
  const prevSnap = historySnaps.length >= 2 ? historySnaps[historySnaps.length - 2] : null;

  const insights = [];

  const genre = currentSnap.genre || 'Casual';
  const currentDl = Number(currentSnap.estimatedDownloads || 0);
  const dl7d = snap7d ? Number(snap7d.estimatedDownloads || 0) : currentDl;

  // 1. Chart Milestone: Global Top 100 Entry
  const currRank = currentSnap.topChartRank || 999;
  const prevRank = prevSnap ? (prevSnap.topChartRank || 999) : (snap7d ? (snap7d.topChartRank || 999) : 999);

  if (currRank <= 100 && prevRank > 100) {
    insights.push('This game entered the Global Top 100 today.');
  } else if (currRank <= 10 && prevRank > 10) {
    insights.push('This game broke into the Global Top 10 today.');
  }

  // 2. Weekly Download Growth %
  let weeklyDownloadGrowthPct = 0;
  if (dl7d > 0 && currentDl > dl7d) {
    weeklyDownloadGrowthPct = Number((((currentDl - dl7d) / dl7d) * 100).toFixed(1));
    if (weeklyDownloadGrowthPct >= 5) {
      insights.push(`Estimated downloads increased ${weeklyDownloadGrowthPct.toFixed(0)}% over the last week.`);
    }
  }

  // 3. Review Growth Acceleration
  const currReviews = Number(currentSnap.reviewCount || 0);
  const prevReviews = prevSnap ? Number(prevSnap.reviewCount || 0) : currReviews;
  const reviews7d = snap7d ? Number(snap7d.reviewCount || 0) : currReviews;

  const dailyReviewVelocity = Math.max(0, currReviews - prevReviews);
  const avgWeeklyReviewVelocity = snap7d ? Math.max(0, (currReviews - reviews7d) / 7) : dailyReviewVelocity;

  let weeklyReviewGrowthPct = 0;
  if (reviews7d > 0 && currReviews > reviews7d) {
    weeklyReviewGrowthPct = Number((((currReviews - reviews7d) / reviews7d) * 100).toFixed(1));
  }

  if (dailyReviewVelocity >= (avgWeeklyReviewVelocity * 1.5) && dailyReviewVelocity > 50) {
    insights.push('Review growth accelerated significantly.');
  }

  // 4. Genre Outperformance Benchmark
  const genreSnaps = await prisma.gameHistory.findMany({
    where: {
      genre,
      collectionDate: { gte: sevenDaysAgo, lte: normalizedDate }
    },
    take: 100
  });

  if (genreSnaps.length > 5) {
    let genreTotalGrowth = 0;
    let genreCount = 0;
    genreSnaps.forEach(g => {
      if (g.estimatedDownloads) {
        genreTotalGrowth += Number(g.estimatedDownloads);
        genreCount++;
      }
    });
    const genreMeanGrowth = genreCount > 0 ? (genreTotalGrowth / genreCount) * 0.05 : 5;

    if (weeklyDownloadGrowthPct > 15 && weeklyDownloadGrowthPct > genreMeanGrowth) {
      insights.push(`This game is growing faster than similar ${genre} games.`);
    }
  }

  // 5. Paid Acquisition Signal (High download spike paired with low review growth)
  if (weeklyDownloadGrowthPct >= 80 && weeklyReviewGrowthPct < 15) {
    insights.push('This game appears to be driven by paid acquisition.');
  }

  // 6. Category Rank Jump
  const currCatRank = currentSnap.categoryRank || 999;
  const snap7dCatRank = snap7d ? (snap7d.categoryRank || 999) : currCatRank;
  if (currCatRank < snap7dCatRank && snap7dCatRank < 999) {
    const positionsGained = snap7dCatRank - currCatRank;
    if (positionsGained >= 10) {
      insights.push(`Gained ${positionsGained} positions in the ${genre} category charts.`);
    }
  }

  // 7. Rating Quality & Stability
  if (currentSnap.rating && currentSnap.rating >= 4.7) {
    insights.push(`Maintains exceptional rating stability of ${currentSnap.rating.toFixed(1)}★.`);
  }

  // Fallback Baseline Insight if new app with minimal historical deltas
  if (insights.length === 0) {
    insights.push(`Portfolio metrics tracked across ${currentSnap.country || 'Global'} store distribution.`);
  }

  const insightsSummary = insights.join('\n');
  const insightsJson = JSON.stringify(insights);

  // Persist across GameHistory, AIAnalysis, and Game models
  await prisma.gameHistory.update({
    where: { id: currentSnap.id },
    data: {
      insightsSummary,
      insightsJson
    }
  });

  const game = await prisma.game.findFirst({
    where: { appId: packageName }
  });

  if (game) {
    await prisma.game.update({
      where: { id: game.id },
      data: {
        insightsSummary,
        insightsJson
      }
    });

    await prisma.aIAnalysis.upsert({
      where: { gameId: game.id },
      update: {
        summary: insightsSummary,
        insightsSummary,
        insightsJson
      },
      create: {
        gameId: game.id,
        summary: insightsSummary,
        insightsSummary,
        insightsJson
      }
    });
  }

  return {
    packageName,
    insights,
    insightsSummary,
    insightsJson
  };
}

/**
 * Batch generates AI Insights for all active games in the database
 */
async function batchGenerateAllInsights(targetDateInput = null, customPrismaClient = null) {
  const prisma = getPrismaInstance(customPrismaClient);
  const targetDate = targetDateInput ? new Date(targetDateInput) : new Date();

  const year = targetDate.getUTCFullYear();
  const month = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(targetDate.getUTCDate()).padStart(2, '0');
  const normalizedDate = new Date(`${year}-${month}-${day}T00:00:00.000Z`);

  const distinctGames = await prisma.gameHistory.findMany({
    where: { collectionDate: { lte: normalizedDate } },
    distinct: ['packageName'],
    select: { packageName: true }
  });

  console.log(`[AI INSIGHTS ENGINE] Batch generating insights for ${distinctGames.length} games...`);
  let processedCount = 0;

  for (let i = 0; i < distinctGames.length; i++) {
    const pkg = distinctGames[i].packageName;
    try {
      await generateGameInsights(pkg, normalizedDate, prisma);
      processedCount++;
    } catch (e) {
      console.error(`[AI INSIGHTS ENGINE] Error generating insights for ${pkg}:`, e.message);
    }
  }

  console.log(`[AI INSIGHTS ENGINE] Complete! Generated insights for ${processedCount} games.`);
  return processedCount;
}

module.exports = {
  generateGameInsights,
  batchGenerateAllInsights
};
