const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

function getPrismaInstance(customPrisma) {
  if (customPrisma) return customPrisma;
  if (global.prisma) return global.prisma;
  const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
  return new PrismaClient({ adapter });
}

/**
 * Calculates Data Confidence score (0 - 100%), level, and change reasons across 6 consistency dimensions
 */
async function calculateDataConfidence(packageName, targetDateInput = null, customPrismaClient = null) {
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

  // Fetch ranking history entries
  const rankCount = await prisma.rankingHistory.count({
    where: { game: { appId: packageName } }
  });

  let totalScore = 0;
  const reasons = [];

  // 1. Data Completeness (Weight: 10%)
  const fields = [
    currentSnap.iconUrl,
    currentSnap.bannerUrl,
    currentSnap.developer,
    currentSnap.publisher,
    currentSnap.releaseDate,
    currentSnap.lastUpdated,
    currentSnap.genre
  ];
  const presentCount = fields.filter(Boolean).length;
  const completenessScore = Math.round((presentCount / fields.length) * 10);
  totalScore += completenessScore;
  if (completenessScore >= 8) {
    reasons.push('Complete Metadata Profile');
  }

  // 2. Historical Consistency (Weight: 20%)
  const historyCount = historySnaps.length;
  if (historyCount >= 14) {
    totalScore += 20;
    reasons.push('High Historical Continuity (14+ Daily Snapshots)');
  } else if (historyCount >= 5) {
    totalScore += 14;
    reasons.push('Moderate Historical Continuity');
  } else {
    totalScore += 8;
    reasons.push('Limited Snapshot History');
  }

  // 3. Review Consistency (Weight: 20%)
  const reviews = Number(currentSnap.reviewCount || currentSnap.ratingCount || 0);
  const installs = Number(currentSnap.estimatedDownloads || 0);
  if (reviews > 0 && installs > 0) {
    const ratio = reviews / installs;
    if (ratio >= 0.0005 && ratio <= 0.25) {
      totalScore += 20;
      reasons.push('Strong Review-to-Download Alignment');
    } else {
      totalScore += 10;
      reasons.push('Review Ratio Variance');
    }
  } else {
    totalScore += 10;
  }

  // 4. Download Consistency (Weight: 20%)
  let downloadSpikeAnomalous = false;
  if (historySnaps.length >= 2) {
    const prevDl = Number(historySnaps[historySnaps.length - 2].estimatedDownloads || 0);
    if (prevDl > 0 && installs > prevDl * 10) {
      downloadSpikeAnomalous = true;
    }
  }

  if (!downloadSpikeAnomalous && installs > 0) {
    totalScore += 20;
    reasons.push('Smooth Install Trajectory');
  } else {
    totalScore += 8;
    reasons.push('Anomalous Volume Spike Detected');
  }

  // 5. Chart Consistency (Weight: 15%)
  if (rankCount >= 5) {
    totalScore += 15;
    reasons.push('Verified Store Ranking Track Record');
  } else if (rankCount >= 1 || currentSnap.topChartRank) {
    totalScore += 10;
    reasons.push('Single Store Rank Verification');
  } else {
    totalScore += 5;
  }

  // 6. Update Frequency (Weight: 15%)
  if (currentSnap.lastUpdated) {
    const daysSinceUpdate = Math.floor((normalizedDate.getTime() - new Date(currentSnap.lastUpdated).getTime()) / (1000 * 60 * 60 * 24));
    if (daysSinceUpdate <= 30) {
      totalScore += 15;
      reasons.push('Recently Updated (Within 30 Days)');
    } else if (daysSinceUpdate <= 90) {
      totalScore += 10;
      reasons.push('Updated Within 90 Days');
    } else {
      totalScore += 5;
    }
  } else {
    totalScore += 5;
  }

  // Final Numerical Confidence Score (0 - 100%)
  const confidenceScore = Math.min(100, Math.max(10, Math.round(totalScore)));

  // Categorize Confidence Level Tiers
  let confidenceLevel = 'High Confidence';
  if (confidenceScore < 50) {
    confidenceLevel = 'Low Confidence';
  } else if (confidenceScore < 80) {
    confidenceLevel = 'Medium Confidence';
  }

  // Compare against previous snapshot to explain score changes
  const prevSnap = historySnaps.length >= 2 ? historySnaps[historySnaps.length - 2] : null;
  const prevScore = prevSnap?.confidenceScore || confidenceScore;
  const delta = confidenceScore - prevScore;

  let deltaReason = '';
  if (delta > 0) {
    deltaReason = `Confidence +${delta}% (Gained historical continuity & verified metrics)`;
  } else if (delta < 0) {
    deltaReason = `Confidence ${delta}% (Metric variance detected)`;
  } else {
    deltaReason = `Confidence stable at ${confidenceScore}% (${reasons.slice(0, 2).join(', ')})`;
  }

  const confidenceReason = `${confidenceLevel} (${confidenceScore}%): ${deltaReason}`;
  const confidenceReasonsJson = JSON.stringify(reasons);

  // Persist across GameHistory, Game, and TrendScore tables
  await prisma.gameHistory.update({
    where: { id: currentSnap.id },
    data: {
      confidenceScore,
      confidenceLevel,
      confidenceReason,
      confidenceReasonsJson
    }
  });

  const game = await prisma.game.findFirst({
    where: { appId: packageName }
  });

  if (game) {
    await prisma.game.update({
      where: { id: game.id },
      data: {
        confidenceScore,
        confidenceLevel,
        confidenceReason,
        confidenceReasonsJson
      }
    });

    const latestTrend = await prisma.trendScore.findFirst({
      where: { gameId: game.id, date: normalizedDate }
    });

    if (latestTrend) {
      await prisma.trendScore.update({
        where: { id: latestTrend.id },
        data: {
          confidenceScore,
          confidenceLevel,
          confidenceReason,
          confidenceReasonsJson
        }
      });
    }
  }

  return {
    packageName,
    confidenceScore,
    confidenceLevel,
    confidenceReason,
    reasons
  };
}

/**
 * Batch calculates Data Confidence across all games in the database
 */
async function batchCalculateConfidence(targetDateInput = null, customPrismaClient = null) {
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

  console.log(`[CONFIDENCE ENGINE] Batch calculating confidence scores for ${distinctGames.length} games...`);
  let processedCount = 0;

  for (let i = 0; i < distinctGames.length; i++) {
    const pkg = distinctGames[i].packageName;
    try {
      await calculateDataConfidence(pkg, normalizedDate, prisma);
      processedCount++;
    } catch (e) {
      console.error(`[CONFIDENCE ENGINE] Error for ${pkg}:`, e.message);
    }
  }

  console.log(`[CONFIDENCE ENGINE] Complete! Processed confidence scores for ${processedCount} games.`);
  return processedCount;
}

module.exports = {
  calculateDataConfidence,
  batchCalculateConfidence
};
