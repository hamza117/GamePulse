const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const { calculateTrendScoreForGame } = require('./trendEngine');

function getPrismaInstance(customPrisma) {
  if (customPrisma) return customPrisma;
  if (global.prisma) return global.prisma;
  const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
  return new PrismaClient({ adapter });
}

/**
 * Evaluates Breakout status for a game on a target date using historical daily snapshots
 */
async function evaluateBreakoutStatus(packageName, targetDateInput = null, customPrismaClient = null) {
  const prisma = getPrismaInstance(customPrismaClient);

  const targetDate = targetDateInput ? new Date(targetDateInput) : new Date();
  const year = targetDate.getUTCFullYear();
  const month = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(targetDate.getUTCDate()).padStart(2, '0');
  const normalizedDate = new Date(`${year}-${month}-${day}T00:00:00.000Z`);

  // Ensure trend score metrics are computed first
  const trendResult = await calculateTrendScoreForGame(packageName, normalizedDate, prisma);
  if (!trendResult) {
    return null;
  }

  const { trendScore, metrics } = trendResult;
  const downloadGrowthPct = metrics.downloadGrowthPct || 0;
  const reviewGrowthPct = metrics.reviewGrowthPct || 0;
  const rankImprovement = Math.max(metrics.chartRankImprovement || 0, metrics.categoryRankImprovement || 0);

  // Breakout Qualification Conditions:
  // 1. Download Growth > 100%
  // 2. Review Growth > 50%
  // 3. Rank Improvement > 50 positions
  // 4. Trend Score > 80
  const isBreakout = downloadGrowthPct > 100 && reviewGrowthPct > 50 && rankImprovement > 50 && trendScore > 80;

  let breakoutScore = 0;
  let breakoutReasons = [];
  let breakoutReason = null;
  let breakoutReasonsJson = null;

  // 1. Fetch current snapshot metadata for release/update dates
  const currentSnap = await prisma.gameHistory.findFirst({
    where: { packageName, collectionDate: { lte: normalizedDate } },
    orderBy: { collectionDate: 'desc' }
  });

  if (isBreakout) {
    // Calculate Breakout Score (0 - 100)
    breakoutScore = Math.min(100, Math.round(
      50 +
      ((downloadGrowthPct - 100) * 0.20) +
      ((reviewGrowthPct - 50) * 0.25) +
      ((rankImprovement - 50) * 0.25)
    ));

    // Construct Empirical Explanations
    breakoutReasons.push(`Downloads +${downloadGrowthPct.toFixed(0)}%`);
    breakoutReasons.push(`Reviews +${reviewGrowthPct.toFixed(0)}%`);
    breakoutReasons.push(`Chart Improved ${rankImprovement} Places`);

    // Freshness & Update reasons
    if (currentSnap) {
      const relDate = currentSnap.releaseDate;
      if (relDate) {
        const daysOld = Math.floor((normalizedDate.getTime() - new Date(relDate).getTime()) / (1000 * 60 * 60 * 24));
        if (daysOld <= 7) {
          breakoutReasons.push('New Release');
        } else if (daysOld <= 30) {
          breakoutReasons.push(`Released ${daysOld} Days Ago`);
        }
      }

      const updateDate = currentSnap.lastUpdated;
      if (updateDate) {
        const daysSinceUpdate = Math.floor((normalizedDate.getTime() - new Date(updateDate).getTime()) / (1000 * 60 * 60 * 24));
        if (daysSinceUpdate <= 1) {
          breakoutReasons.push('Updated Yesterday');
        } else if (daysSinceUpdate <= 7) {
          breakoutReasons.push(`Updated ${daysSinceUpdate} Days Ago`);
        }
      }
    }

    breakoutReason = breakoutReasons.join('\n');
    breakoutReasonsJson = JSON.stringify(breakoutReasons);
  } else {
    // Growth slowed down or conditions not met -> REVOKE Breakout status automatically
    breakoutScore = 0;
    breakoutReason = null;
    breakoutReasonsJson = null;
  }

  // 2. Persist in Database Across Models

  // A. Update game_history daily snapshot
  if (currentSnap) {
    await prisma.gameHistory.update({
      where: { id: currentSnap.id },
      data: {
        isBreakout,
        breakoutScore: isBreakout ? breakoutScore : null,
        breakoutReason,
        breakoutReasonsJson
      }
    });
  }

  // B. Update main Game record
  const game = await prisma.game.findFirst({
    where: { appId: packageName }
  });

  if (game) {
    await prisma.game.update({
      where: { id: game.id },
      data: {
        isBreakout,
        breakoutScore: isBreakout ? breakoutScore : null,
        breakoutReason,
        breakoutReasonsJson
      }
    });

    // C. Update latest TrendScore entry
    const latestTrend = await prisma.trendScore.findFirst({
      where: { gameId: game.id, date: normalizedDate }
    });

    if (latestTrend) {
      await prisma.trendScore.update({
        where: { id: latestTrend.id },
        data: {
          isBreakout,
          breakoutScore: isBreakout ? breakoutScore : null,
          breakoutReason,
          breakoutReasonsJson
        }
      });
    }
  }

  return {
    packageName,
    isBreakout,
    breakoutScore,
    breakoutReason,
    breakoutReasons,
    metrics: {
      downloadGrowthPct,
      reviewGrowthPct,
      rankImprovement
    }
  };
}

/**
 * Batch evaluates Breakout Status across all active games
 */
async function batchEvaluateBreakouts(targetDateInput = null, customPrismaClient = null) {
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

  console.log(`[BREAKOUT ENGINE] Batch evaluating breakout status for ${distinctGames.length} games...`);
  let breakoutCount = 0;

  for (let i = 0; i < distinctGames.length; i++) {
    const pkg = distinctGames[i].packageName;
    try {
      const res = await evaluateBreakoutStatus(pkg, normalizedDate, prisma);
      if (res && res.isBreakout) {
        breakoutCount++;
        console.log(`🔥 [BREAKOUT DETECTED] ${pkg} - Breakout Score: ${res.breakoutScore}`);
      }
    } catch (e) {
      console.error(`[BREAKOUT ENGINE] Error processing ${pkg}:`, e.message);
    }
  }

  console.log(`[BREAKOUT ENGINE] Complete! Identified ${breakoutCount} breakout games.`);
  return breakoutCount;
}

module.exports = {
  evaluateBreakoutStatus,
  batchEvaluateBreakouts
};
