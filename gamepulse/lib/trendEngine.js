const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

function getPrismaInstance(customPrisma) {
  if (customPrisma) return customPrisma;
  if (global.prisma) return global.prisma;
  const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
  return new PrismaClient({ adapter });
}

/**
 * Calculates multi-period growth, acceleration, freshness bonus, normalized weighted Trend Score,
 * and empirical reasons for a game using historical snapshots.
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

  // 2. Fetch historical comparison snapshots (1d, 3d, 7d, 14d, 30d ago)
  const getPastDate = (days) => {
    const d = new Date(normalizedDate);
    d.setUTCDate(d.getUTCDate() - days);
    return d;
  };

  const getSnapshotNear = async (daysAgo) => {
    const pastDate = getPastDate(daysAgo);
    return await prisma.gameHistory.findFirst({
      where: {
        packageName,
        collectionDate: { lte: pastDate }
      },
      orderBy: { collectionDate: 'desc' }
    });
  };

  const snap1d = await getSnapshotNear(1);
  const snap3d = await getSnapshotNear(3);
  const snap7d = await getSnapshotNear(7);
  const snap14d = await getSnapshotNear(14);
  const snap30d = await getSnapshotNear(30);

  // Fallback to current snap if no past snap exists
  const p1d = snap1d || currentSnap;
  const p3d = snap3d || p1d;
  const p7d = snap7d || p3d;
  const p14d = snap14d || p7d;
  const p30d = snap30d || p7d;

  // Helper for percentage growth
  const calcGrowthPct = (curr, prev) => {
    const c = curr ? Number(curr) : 0;
    const p = prev ? Number(prev) : 0;
    if (p > 0) return ((c - p) / p) * 100;
    if (c > 0) return 25; // baseline assumption for new records
    return 0;
  };

  // 3. Multi-period Download Growth %
  const currDl = currentSnap.estimatedDownloads ? Number(currentSnap.estimatedDownloads) : 0;
  const dlGrowth1d = calcGrowthPct(currDl, p1d.estimatedDownloads);
  const dlGrowth3d = calcGrowthPct(currDl, p3d.estimatedDownloads);
  const dlGrowth7d = calcGrowthPct(currDl, p7d.estimatedDownloads);
  const dlGrowth30d = calcGrowthPct(currDl, p30d.estimatedDownloads);

  // Composite Download Velocity (1d: 40%, 3d: 30%, 7d: 20%, 30d: 10%)
  const downloadGrowthPct = (dlGrowth1d * 0.4) + (dlGrowth3d * 0.3) + (dlGrowth7d * 0.2) + (dlGrowth30d * 0.1);

  // 4. Multi-period Review Growth %
  const getRevCount = (snap) => snap.reviewCount ? Number(snap.reviewCount) : (snap.ratingCount ? Number(snap.ratingCount) : 0);
  const currRev = getRevCount(currentSnap);
  const revGrowth1d = calcGrowthPct(currRev, getRevCount(p1d));
  const revGrowth7d = calcGrowthPct(currRev, getRevCount(p7d));

  // Composite Review Velocity (1d: 60%, 7d: 40%)
  const reviewGrowthPct = (revGrowth1d * 0.6) + (revGrowth7d * 0.4);

  // 5. Revenue Growth %
  const currRevEst = currentSnap.estimatedRevenue ? Number(currentSnap.estimatedRevenue) : 0;
  const prevRevEst = p7d.estimatedRevenue ? Number(p7d.estimatedRevenue) : currRevEst;
  const revenueGrowthPct = calcGrowthPct(currRevEst, prevRevEst);

  // 6. Rank Improvement (Global Chart Rank & Category Rank)
  const currTopRank = currentSnap.topChartRank;
  const prevTopRank = p7d.topChartRank;
  let chartRankImprovement = 0;
  if (prevTopRank && currTopRank) {
    chartRankImprovement = prevTopRank - currTopRank; // positive = positions gained
  }

  const currCatRank = currentSnap.categoryRank;
  const prevCatRank = p7d.categoryRank;
  let categoryRankImprovement = 0;
  if (prevCatRank && currCatRank) {
    categoryRankImprovement = prevCatRank - currCatRank;
  }
  const totalRankGain = Math.max(chartRankImprovement, 0) + Math.max(categoryRankImprovement, 0);

  // 7. Growth Acceleration (Current 7-day growth % minus Previous 7-day growth %)
  const prevPeriod7dGrowth = calcGrowthPct(p7d.estimatedDownloads, p14d.estimatedDownloads);
  const growthAcceleration = dlGrowth7d - prevPeriod7dGrowth;

  // 8. Freshness Bonus (Days since release)
  const relDate = currentSnap.releaseDate || currentSnap.createdAt;
  let daysSinceRelease = 90;
  if (relDate) {
    const timeDiff = Math.max(0, normalizedDate.getTime() - new Date(relDate).getTime());
    daysSinceRelease = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
  }

  let freshnessScore = 5;
  if (daysSinceRelease <= 7) {
    freshnessScore = 100;
  } else if (daysSinceRelease <= 30) {
    freshnessScore = Math.max(40, Math.round(100 - (daysSinceRelease - 7) * 2.5));
  } else if (daysSinceRelease <= 180) {
    freshnessScore = Math.max(15, Math.round(40 - (daysSinceRelease - 30) * 0.16));
  }

  // 9. Rating Stability (High score + low variance)
  const currRating = currentSnap.rating ? Number(currentSnap.rating) : 4.2;
  const prevRating = p7d.rating ? Number(p7d.rating) : currRating;
  const ratingDelta = Math.abs(currRating - prevRating);
  const ratingStability = Math.min(100, Math.max(0, Math.round((currRating / 5.0) * 100 - ratingDelta * 25)));

  // 10. Min-Max Normalization of Every Sub-Metric (Scaled to 0-100 range)
  const clampScore = (val) => Math.min(100, Math.max(0, Math.round(val)));

  // Download Score (35%)
  const scoreDownloads = clampScore(50 + downloadGrowthPct * 0.7);

  // Review Score (20%)
  const scoreReviews = clampScore(50 + reviewGrowthPct * 1.0);

  // Rank Score (15%)
  const scoreRank = clampScore(50 + totalRankGain * 0.8);

  // Revenue Score (10%)
  const scoreRevenue = clampScore(50 + revenueGrowthPct * 0.8);

  // Acceleration Score (10%)
  const scoreAcceleration = clampScore(50 + growthAcceleration * 0.8);

  // Freshness Score (5%)
  const scoreFreshness = freshnessScore;

  // Rating Stability Score (5%)
  const scoreStability = ratingStability;

  // 11. Final Weighted Trend Score Formula
  // Weights: 35% Download, 20% Review, 15% Rank, 10% Revenue, 10% Acceleration, 5% Freshness, 5% Rating Stability
  const trendScore = clampScore(
    (0.35 * scoreDownloads) +
    (0.20 * scoreReviews) +
    (0.15 * scoreRank) +
    (0.10 * scoreRevenue) +
    (0.10 * scoreAcceleration) +
    (0.05 * scoreFreshness) +
    (0.05 * scoreStability)
  );

  // 12. Generate Empirical Explanations Array ("Why Trending")
  const reasons = [];

  // Download growth explanation
  if (dlGrowth7d > 0 || downloadGrowthPct > 0) {
    const displayGrowth = dlGrowth7d > 0 ? dlGrowth7d : downloadGrowthPct;
    reasons.push(`Downloads +${displayGrowth.toFixed(0)}%`);
  } else if (currDl > 0) {
    reasons.push(`High Downloads (${(currDl / 1000000).toFixed(1)}M+)`);
  }

  // Review growth explanation
  if (reviewGrowthPct > 0) {
    reasons.push(`Reviews +${reviewGrowthPct.toFixed(0)}%`);
  }

  // Revenue growth explanation
  if (revenueGrowthPct > 0) {
    reasons.push(`Revenue +${revenueGrowthPct.toFixed(0)}%`);
  } else if (currRevEst > 0) {
    reasons.push(`Est. Revenue $${(currRevEst / 1000).toFixed(0)}K`);
  }

  // Rank improvement explanation
  if (chartRankImprovement > 0) {
    reasons.push(`Chart Improved ${chartRankImprovement} Positions`);
  } else if (categoryRankImprovement > 0) {
    reasons.push(`Category Improved ${categoryRankImprovement} Positions`);
  } else if (currTopRank) {
    reasons.push(`Top Chart Rank #${currTopRank}`);
  }

  // Freshness explanation
  if (daysSinceRelease <= 30) {
    reasons.push(`Released ${daysSinceRelease} Days Ago`);
  } else if (daysSinceRelease <= 90) {
    reasons.push(`Recent Release (${daysSinceRelease} Days Ago)`);
  }

  // Acceleration explanation
  if (growthAcceleration > 0) {
    reasons.push(`Acceleration +${growthAcceleration.toFixed(0)}%`);
  }

  // Rating fallback
  if (reasons.length < 3 && currRating >= 4.0) {
    reasons.push(`Rating Stable at ${currRating.toFixed(1)}★`);
  }

  const reason = reasons.join('\n');
  const reasonsJson = JSON.stringify(reasons);

  // 13. Persist Trend Score in game_history snapshot & TrendScore table
  await prisma.gameHistory.update({
    where: { id: currentSnap.id },
    data: {
      trendScore,
      trendReason: reason,
      trendReasonsJson: reasonsJson
    }
  });

  const game = await prisma.game.findFirst({
    where: { appId: packageName },
    select: { id: true }
  });

  if (game) {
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
      dlGrowth1d,
      dlGrowth3d,
      dlGrowth7d,
      dlGrowth30d,
      reviewGrowthPct,
      revenueGrowthPct,
      chartRankImprovement,
      categoryRankImprovement,
      growthAcceleration,
      freshnessScore,
      ratingStability
    }
  };
}

/**
 * Batch computes Trend Scores across all games with full execution logging & statistics
 */
async function batchCalculateTrendScores(targetDateInput = null, customPrismaClient = null) {
  const startTime = Date.now();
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

  console.log(`\n==================================================`);
  console.log(`[TREND ENGINE] Market Intelligence Calculation Starting...`);
  console.log(`Target Date: ${normalizedDate.toISOString().split('T')[0]}`);
  console.log(`Total Games Found: ${distinctGames.length}`);
  console.log(`==================================================\n`);

  let analyzedCount = 0;
  let excludedCount = 0;
  let totalTrendScore = 0;

  for (let i = 0; i < distinctGames.length; i++) {
    const pkg = distinctGames[i].packageName;
    try {
      const res = await calculateTrendScoreForGame(pkg, normalizedDate, prisma);
      if (res && res.trendScore !== undefined) {
        analyzedCount++;
        totalTrendScore += res.trendScore;
      } else {
        excludedCount++;
      }
    } catch (e) {
      excludedCount++;
      console.error(`[TREND ENGINE] Error for ${pkg}:`, e.message);
    }
  }

  const durationMs = Date.now() - startTime;
  const avgTrendScore = analyzedCount > 0 ? (totalTrendScore / analyzedCount).toFixed(1) : 0;

  console.log(`\n==================================================`);
  console.log(`[TREND ENGINE] Batch Execution Completed Successfully`);
  console.log(`- Games Analyzed:   ${analyzedCount}`);
  console.log(`- Games Excluded:   ${excludedCount}`);
  console.log(`- Avg Trend Score:  ${avgTrendScore} TS`);
  console.log(`- Calculation Time: ${(durationMs / 1000).toFixed(2)}s`);
  console.log(`==================================================\n`);

  return {
    analyzedCount,
    excludedCount,
    avgTrendScore: Number(avgTrendScore),
    durationMs
  };
}

module.exports = {
  calculateTrendScoreForGame,
  batchCalculateTrendScores
};
