const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

function getPrismaInstance(customPrisma) {
  if (customPrisma) return customPrisma;
  if (global.prisma) return global.prisma;
  const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
  return new PrismaClient({ adapter });
}

/**
 * Formats estimated downloads into human readable download range string
 */
function formatDownloadRange(installs) {
  if (!installs) return '0+';
  const num = Number(installs);
  if (num >= 1000000000) return '1B+';
  if (num >= 500000000) return '500M-1B';
  if (num >= 100000000) return '100M-500M';
  if (num >= 50000000) return '50M-100M';
  if (num >= 10000000) return '10M-50M';
  if (num >= 5000000) return '5M-10M';
  if (num >= 1000000) return '1M-5M';
  if (num >= 500000) return '500K-1M';
  if (num >= 100000) return '100K-500K';
  if (num >= 50000) return '50K-100K';
  if (num >= 10000) return '10K-50K';
  if (num >= 5000) return '5K-10K';
  if (num >= 1000) return '1K-5K';
  return `${num}+`;
}

/**
 * Calculates estimated revenue based on price and installs
 */
function calculateEstimatedRevenue(installs, price = 0) {
  if (!installs) return 0;
  const numInstalls = Number(installs);
  const p = Number(price) || 0;
  if (p > 0) {
    return Math.round(numInstalls * p * 0.7); // Estimated net revenue (minus store cut)
  }
  // Free game estimated lifetime IAP/ad monetization heuristic (~$0.25 per install)
  return Math.round(numInstalls * 0.25);
}

/**
 * Formats estimated revenue into a standard revenue range string
 */
function formatRevenueRange(revenue) {
  if (!revenue || revenue <= 0) return '$0';
  const r = Number(revenue);
  if (r >= 100000000) return '$100M+';
  if (r >= 50000000) return '$50M-$100M';
  if (r >= 10000000) return '$10M-$50M';
  if (r >= 5000000) return '$5M-$10M';
  if (r >= 1000000) return '$1M-$5M';
  if (r >= 500000) return '$500K-$1M';
  if (r >= 100000) return '$100K-$500K';
  if (r >= 50000) return '$50K-$100K';
  if (r >= 10000) return '$10K-$50K';
  if (r >= 1000) return '$1K-$10K';
  return `< $1K`;
}

/**
 * Normalizes date to UTC start of day
 */
function getNormalizedDate(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return new Date(`${year}-${month}-${day}T00:00:00.000Z`);
}

/**
 * Main function: Inserts or updates a daily historical game snapshot into game_history
 */
async function recordGameHistorySnapshot(data, customPrismaClient = null) {
  const prisma = getPrismaInstance(customPrismaClient);

  const {
    packageName,
    gameName,
    developer,
    publisher,
    genre,
    subGenre,
    store = 'Google Play',
    country = 'US',
    collectionDate,
    estimatedDownloads,
    downloadRange,
    estimatedRevenue,
    revenueRange,
    rating,
    reviewCount,
    ratingCount,
    topChartRank,
    categoryRank,
    keywordRank,
    price = 0,
    lastUpdated,
    releaseDate,
    version,
    iconUrl,
    bannerUrl
  } = data;

  if (!packageName || !gameName) {
    throw new Error('packageName and gameName are required to record game history snapshot');
  }

  const normalizedDate = getNormalizedDate(collectionDate);
  const parsedDownloads = estimatedDownloads ? BigInt(estimatedDownloads) : null;
  const computedRevenue = estimatedRevenue !== undefined && estimatedRevenue !== null 
    ? Number(estimatedRevenue) 
    : calculateEstimatedRevenue(parsedDownloads, price);

  const payload = {
    packageName,
    gameName,
    developer: developer || null,
    publisher: publisher || null,
    genre: genre || null,
    subGenre: subGenre || null,
    store,
    country: (country || 'US').toUpperCase(),
    collectionDate: normalizedDate,
    estimatedDownloads: parsedDownloads,
    downloadRange: downloadRange || formatDownloadRange(parsedDownloads),
    estimatedRevenue: computedRevenue,
    revenueRange: revenueRange || formatRevenueRange(computedRevenue),
    rating: rating != null ? Number(rating) : null,
    reviewCount: reviewCount != null ? BigInt(reviewCount) : null,
    ratingCount: ratingCount != null ? BigInt(ratingCount) : null,
    topChartRank: topChartRank != null ? Number(topChartRank) : null,
    categoryRank: categoryRank != null ? Number(categoryRank) : null,
    keywordRank: keywordRank != null ? Number(keywordRank) : null,
    price: price != null ? Number(price) : 0,
    lastUpdated: lastUpdated ? new Date(lastUpdated) : null,
    releaseDate: releaseDate ? new Date(releaseDate) : null,
    version: version || null,
    iconUrl: iconUrl || null,
    bannerUrl: bannerUrl || null
  };

  const targetCountryCode = (country || 'US').toUpperCase();

  const snapshot = await prisma.gameHistory.upsert({
    where: {
      packageName_collectionDate_country: {
        packageName,
        collectionDate: normalizedDate,
        country: targetCountryCode
      }
    },
    update: payload,
    create: payload
  });

  // Real-time calculation trigger whenever historical data is added/updated
  try {
    const { calculateTrendScoreForGame } = require('./trendEngine');
    const { evaluateBreakoutStatus } = require('./breakoutEngine');
    const { calculateDataConfidence } = require('./confidenceEngine');

    await calculateTrendScoreForGame(packageName, normalizedDate, prisma).catch(() => {});
    await evaluateBreakoutStatus(packageName, normalizedDate, prisma).catch(() => {});
    await calculateDataConfidence(packageName, normalizedDate, prisma).catch(() => {});
  } catch (e) {
    // Non-blocking real-time trigger
  }

  return snapshot;
}

module.exports = {
  recordGameHistorySnapshot,
  formatDownloadRange,
  calculateEstimatedRevenue,
  formatRevenueRange,
  getNormalizedDate
};
