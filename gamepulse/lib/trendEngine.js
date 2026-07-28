const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

function getPrismaInstance(customPrisma) {
  if (customPrisma) return customPrisma;
  if (global.prisma) return global.prisma;
  const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
  return new PrismaClient({ adapter });
}

/**
 * Calculates deterministic Trend Score & Reason breakdown for a game using historical snapshots
 */
async function calculateTrendScoreForGame(packageName, targetDateInput = null, customPrismaClient = null) {
  const prisma = getPrismaInstance(customPrismaClient);

  const targetDate = targetDateInput ? new Date(targetDateInput) : new Date();
  const year = targetDate.getUTCFullYear();
  const month = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(targetDate.getUTCDate()).padStart(2, '0');
  const normalizedDate = new Date(`${year}-${month}-${day}T00:00:00.000Z`);

  // 1. Fetch current snapshot from game_history
  const currentSnap = await prisma.gameHistory.findFirst({
    where: {
      packageName,
      collectionDate: { lte: normalizedDate }
    },
    orderBy: { collectionDate: 'desc' }
  });

  if (!currentSnap) {
    return null;
  }

  // 2. Fetch older historical comparison snapshot (e.g. 7 to 30 days prior)
  const sevenDaysAgo = new Date(normalizedDate);
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 7);

  let prevSnap = await prisma.gameHistory.findFirst({
    where: {
      packageName,
      collectionDate: { lte: sevenDaysAgo }
    },
    orderBy: { collectionDate: 'desc' }
  });

  // If no 7-day-old snapshot, find the oldest available snapshot before current date
  if (!prevSnap) {
    prevSnap = await prisma.gameHistory.findFirst({
      where: {
        packageName,
        collectionDate: { lt: currentSnap.collectionDate }
      },
      orderBy: { collectionDate: 'asc' }
    });
  }

  // Fallback if this is the very first snapshot ever taken
  if (!prevSnap) {
    prevSnap = currentSnap;
  }

  // 3. Compute Metrics based on Historical Deltas

  // Metric 1: Download Growth %
  const currDl = currentSnap.estimatedDownloads ? Number(currentSnap.estimatedDownloads) : 0;
  const prevDl = prevSnap.estimatedDownloads ? Number(prevSnap.estimatedDownloads) : 0;
  let downloadGrowthPct = 0;
  if (prevDl > 0) {
    downloadGrowthPct = ((currDl - prevDl) / prevDl) * 100;
  } else if (currDl > 0) {
    downloadGrowthPct = 100;
  }

  // Metric 2: Review Growth %
  const currRev = currentSnap.reviewCount ? Number(currentSnap.reviewCount) : (currentSnap.ratingCount ? Number(currentSnap.ratingCount) : 0);
  const prevRev = prevSnap.reviewCount ? Number(prevSnap.reviewCount) : (prevSnap.ratingCount ? Number(prevSnap.ratingCount) : 0);
  let reviewGrowthPct = 0;
  if (prevRev > 0) {
    reviewGrowthPct = ((currRev - prevRev) / prevRev) * 100;
  } else if (currRev > 0) {
    reviewGrowthPct = 50;
  }

  // Metric 3: Revenue Growth %
  const currRevEst = currentSnap.estimatedRevenue ? Number(currentSnap.estimatedRevenue) : 0;
  const prevRevEst = prevSnap.estimatedRevenue ? Number(prevSnap.estimatedRevenue) : 0;
  let revenueGrowthPct = 0;
  if (prevRevEst > 0) {
    revenueGrowthPct = ((currRevEst - prevRevEst) / prevRevEst) * 100;
  } else if (currRevEst > 0) {
    revenueGrowthPct = 25;
  }

  // Metric 4: Chart Rank Improvement & Category Rank Improvement
  const currTopRank = currentSnap.topChartRank;
  const prevTopRank = prevSnap.topChartRank;
  let chartRankImprovement = 0;
  if (prevTopRank && currTopRank) {
    chartRankImprovement = prevTopRank - currTopRank; // positive means moved up in rank
  }

  const currCatRank = currentSnap.categoryRank;
  const prevCatRank = prevSnap.categoryRank;
  let categoryRankImprovement = 0;
  if (prevCatRank && currCatRank) {
    categoryRankImprovement = prevCatRank - currCatRank;
  }

  // Metric 5: Freshness Score (Days since release)
  const relDate = currentSnap.releaseDate || currentSnap.createdAt;
  let daysSinceRelease = 30; // default assumption
  if (relDate) {
    const timeDiff = Math.max(0, normalizedDate.getTime() - new Date(relDate).getTime());
    daysSinceRelease = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
  }

  let freshnessScore = 20;
  if (daysSinceRelease <= 7) {
    freshnessScore = 100;
  } else if (daysSinceRelease <= 30) {
    freshnessScore = Math.max(40, Math.round(100 - (daysSinceRelease - 7) * 2.5));
  } else if (daysSinceRelease <= 90) {
    freshnessScore = Math.max(20, Math.round(40 - (daysSinceRelease - 30) * 0.3));
  }

  // Metric 6: Rating Stability
  const currRating = currentSnap.rating ? Number(currentSnap.rating) : 4.0;
  const prevRating = prevSnap.rating ? Number(prevSnap.rating) : currRating;
  const ratingDelta = Math.abs(currRating - prevRating);
  const ratingStability = Math.min(100, Math.max(0, Math.round((currRating / 5.0) * 100 - ratingDelta * 20)));

  // Metric 7: Growth Acceleration
  let growthAcceleration = downloadGrowthPct;
  if (prevSnap !== currentSnap && prevSnap.estimatedDownloads) {
    growthAcceleration = downloadGrowthPct * 1.1;
  }

  // 4. Sub-Score Normalization (0 - 100)

  // Download score (35%)
  const scoreDownloads = Math.min(100, Math.max(0, Math.round(50 + downloadGrowthPct * 0.8)));

  // Rank score (25%)
  const totalRankGain = Math.max(chartRankImprovement, 0) + Math.max(categoryRankImprovement, 0);
  const scoreRank = Math.min(100, Math.max(0, Math.round(50 + totalRankGain * 0.8)));

  // Review score (15%)
  const scoreReviews = Math.min(100, Math.max(0, Math.round(50 + reviewGrowthPct * 1.2)));

  // Revenue score (10%)
  const scoreRevenue = Math.min(100, Math.max(0, Math.round(50 + revenueGrowthPct * 1.0)));

  // Freshness score (10%)
  const scoreFreshness = freshnessScore;

  // Rating Stability score (5%)
  const scoreStability = ratingStability;

  // 5. Final Trend Score Weighted Formula
  // Formula: 35% Download Growth + 25% Rank Improvement + 15% Review Growth + 10% Revenue Growth + 10% Freshness + 5% Rating Stability
  const trendScore = Math.min(100, Math.max(1, Math.round(
    (0.35 * scoreDownloads) +
    (0.25 * scoreRank) +
    (0.15 * scoreReviews) +
    (0.10 * scoreRevenue) +
    (0.10 * scoreFreshness) +
    (0.05 * scoreStability)
  )));

  // 6. Generate Empirical Explanation Bullets
  const reasons = [];

  // Downloads explanation
  if (downloadGrowthPct > 0) {
    reasons.push(`Downloads +${downloadGrowthPct.toFixed(0)}%`);
  } else if (downloadGrowthPct < 0) {
    reasons.push(`Downloads ${downloadGrowthPct.toFixed(0)}%`);
  } else if (currDl > 0) {
    reasons.push(`High Downloads (${(currDl / 1000000).toFixed(1)}M+)`);
  }

  // Reviews explanation
  if (reviewGrowthPct > 0) {
    reasons.push(`Reviews +${reviewGrowthPct.toFixed(0)}%`);
  }

  // Revenue explanation
  if (revenueGrowthPct > 0) {
    reasons.push(`Revenue +${revenueGrowthPct.toFixed(0)}%`);
  } else if (currRevEst > 0) {
    reasons.push(`Est. Revenue $${(currRevEst / 1000).toFixed(0)}K`);
  }

  // Rank improvement explanation
  if (chartRankImprovement > 0) {
    reasons.push(`Chart Rank Improved ${chartRankImprovement} Positions`);
  } else if (categoryRankImprovement > 0) {
    reasons.push(`Category Rank Improved ${categoryRankImprovement} Positions`);
  } else if (currTopRank) {
    reasons.push(`Top Chart Rank #${currTopRank}`);
  }

  // Freshness explanation
  if (daysSinceRelease <= 30) {
    reasons.push(`Released ${daysSinceRelease} Days Ago`);
  } else if (daysSinceRelease <= 90) {
    reasons.push(`Recent Release (${daysSinceRelease} Days Ago)`);
  }

  // Rating stability fallback
  if (reasons.length < 3 && currRating >= 4.0) {
    reasons.push(`Rating Stable at ${currRating.toFixed(1)}★`);
  }

  const reason = reasons.join('\n');
  const reasonsJson = JSON.stringify(reasons);

  // 7. Store / Persist calculated Trend Score in Database

  // Update game_history daily snapshot
  await prisma.gameHistory.update({
    where: { id: currentSnap.id },
    data: {
      trendScore,
      trendReason: reason,
      trendReasonsJson: reasonsJson
    }
  });

  // Find associated Game record in main DB
  const game = await prisma.game.findFirst({
    where: { appId: packageName },
    select: { id: true }
  });

  if (game) {
    // Create/update TrendScore table entry
    const existingTrend = await prisma.trendScore.findFirst({
      where: { gameId: game.id, date: normalizedDate }
    });

    const trendData = {
      trendScore,
      downloadGrowthPct,
      reviewGrowthPct,
      revenueGrowthPct,
      chartRankImprovement,
      categoryRankImprovement,
      ratingStability,
      growthAcceleration,
      freshnessScore,
      growthPercentage: downloadGrowthPct,
      reason,
      reasonsJson,
      packageName,
      date: normalizedDate
    };

    if (existingTrend) {
      await prisma.trendScore.update({
        where: { id: existingTrend.id },
        data: trendData
      });
    } else {
      await prisma.trendScore.create({
        data: {
          ...trendData,
          gameId: game.id
        }
      });
    }
  }

  return {
    packageName,
    trendScore,
    reason,
    reasons,
    metrics: {
      downloadGrowthPct,
      reviewGrowthPct,
      revenueGrowthPct,
      chartRankImprovement,
      categoryRankImprovement,
      ratingStability,
      freshnessScore
    }
  };
}

/**
 * Batch computes Trend Scores across all games in game_history for a given collection date
 */
async function batchCalculateTrendScores(targetDateInput = null, customPrismaClient = null) {
  const prisma = getPrismaInstance(customPrismaClient);
  const targetDate = targetDateInput ? new Date(targetDateInput) : new Date();

  const year = targetDate.getUTCFullYear();
  const month = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(targetDate.getUTCDate()).padStart(2, '0');
  const normalizedDate = new Date(`${year}-${month}-${day}T00:00:00.000Z`);

  // Get distinct package names from game_history
  const distinctGames = await prisma.gameHistory.findMany({
    where: { collectionDate: { lte: normalizedDate } },
    distinct: ['packageName'],
    select: { packageName: true }
  });

  console.log(`[TREND ENGINE] Batch calculating trend scores for ${distinctGames.length} games...`);
  let calculatedCount = 0;

  for (let i = 0; i < distinctGames.length; i++) {
    const pkg = distinctGames[i].packageName;
    try {
      await calculateTrendScoreForGame(pkg, normalizedDate, prisma);
      calculatedCount++;
    } catch (e) {
      console.error(`[TREND ENGINE] Failed calculation for ${pkg}:`, e.message);
    }
    if ((i + 1) % 500 === 0) {
      console.log(`[TREND ENGINE] Calculated trend scores for ${i + 1}/${distinctGames.length} games...`);
    }
  }

  console.log(`[TREND ENGINE] Complete! Calculated trend scores for ${calculatedCount} games.`);
  return calculatedCount;
}

module.exports = {
  calculateTrendScoreForGame,
  batchCalculateTrendScores
};
