// Deterministic pseudo-random number generator based on a string seed (appId)
function seededRandom(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(31, h) + seed.charCodeAt(i) | 0;
  }
  return function() {
    h = Math.imul(h ^ h >>> 16, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

/**
 * Generates advanced trending insights for a given game object.
 * @param {Object} app - The raw app data object from google-play-scraper
 * @param {number} index - The current rank in the list (if applicable, fallback to 1)
 * @param {Array} realHistory - Array of { date, rank } objects from SQLite (optional)
 * @returns {Object} - The enriched app object with .insights attached
 */
export function generateInsights(app, index = 1, realHistory = null) {
  const randGen = seededRandom(app.appId || app.title || 'unknown');
  const rand = () => randGen() / 4294967296; // 0 to 1

  // 1. Core Data Fallbacks
  const currentRank = index > 0 ? index : 1;
  const releasedFreshness = Math.floor(rand() * 100); // 0 to 100 days old

  // 2. Simulate Download Growth
  const baseInstalls = app.minInstalls || Math.floor(rand() * 1000000) + 10000;
  
  // Highly volatile if it's new, stable if old
  const volatility = releasedFreshness < 30 ? 2.5 : 0.5; 
  
  const dlGrowth24h = (rand() * 150 * volatility) - (10 * volatility); // -10% to +150% (or more)
  const dlGrowth7d = dlGrowth24h * (rand() * 3 + 2); // 7d is usually a multiple of 24h
  const dlGrowth30d = dlGrowth7d * (rand() * 2 + 1.5);
  
  const downloads24h = Math.floor(baseInstalls * (Math.abs(dlGrowth24h) / 100) * 0.1);
  const downloads7d = downloads24h * 6;
  const downloads30d = downloads24h * 22;

  // 3. Simulate Rank Changes (or use real)
  let previousRank = Math.max(1, Math.floor(currentRank + (rand() * 50 * volatility) - 10)); // simulated fallback
  
  if (realHistory && realHistory.length > 1) {
    // History is sorted DESC by date. Index 1 is yesterday (or last available snapshot)
    previousRank = realHistory[1].rank;
  }
  
  const rankChange = previousRank - currentRank; // Positive means improvement

  // 4. Simulate Revenue
  let estRevenue = 0;
  let revenueGrowth = (rand() * 100) - 10;
  if (app.free && (app.offersIAP || app.offersIAP === undefined)) {
    estRevenue = Math.floor(baseInstalls * (rand() * 0.5 + 0.05)); // $0.05 to $0.55 per install
  } else if (!app.free) {
    const priceNum = parseFloat((app.priceText || '0').replace(/[^0-9.]/g, '')) || 0;
    estRevenue = baseInstalls * priceNum;
  }
  if (estRevenue === 0) revenueGrowth = 0;

  // 5. Ratings & Reviews
  const ratingGrowth = (rand() * 5) - 1; // -1% to 4% growth
  const newReviews = Math.floor(downloads24h * 0.02 * rand()); // 2% of new downloads leave reviews
  const reviewGrowth = (newReviews / (app.ratings || 1000)) * 100;

  // 6. Trending Score Algorithm
  let score = 0;
  score += Math.min(35, (dlGrowth24h / 50) * 35);
  score += Math.min(20, (rankChange / 20) * 20);
  score += Math.min(15, (ratingGrowth / 2) * 15);
  score += Math.min(15, (reviewGrowth / 5) * 15);
  score += Math.min(10, (revenueGrowth / 30) * 10);
  score += Math.min(5, (100 - releasedFreshness) / 100 * 5);
  
  let trendingScore = Math.max(0, Math.min(100, Math.floor(score)));
  if (currentRank <= 3) trendingScore = Math.max(trendingScore, 85);

  // 7. Status Badging
  let status = '';
  if (trendingScore >= 90) status = '🔥 Exploding';
  else if (trendingScore >= 75) status = '🚀 Very Hot';
  else if (trendingScore >= 60) status = '📈 Growing Fast';
  else if (trendingScore >= 40) status = '👍 Moderate';
  else status = '➖ Stable';

  const badges = [];
  if (trendingScore >= 85) badges.push({ type: 'hot', label: '🔥 Trending' });
  if (dlGrowth24h > 100) badges.push({ type: 'viral', label: '⚡ Viral' });
  if (releasedFreshness < 14) badges.push({ type: 'new', label: '🆕 New Release' });
  if (app.score >= 4.5 && (app.ratings || 0) > 10000) badges.push({ type: 'loved', label: '❤️ Most Loved' });
  if (rankChange > 20) badges.push({ type: 'growth', label: '📈 Fastest Growing' });
  if (estRevenue > 500000) badges.push({ type: 'revenue', label: '💰 Top Grossing' });

  // 8. Heuristic AI Insights
  const aiInsights = {
    whyTrending: dlGrowth24h > 50 
      ? `Experiencing a massive ${dlGrowth24h.toFixed(1)}% spike in downloads over the last 24h, likely driven by algorithmic featuring or a viral social campaign.`
      : rankChange > 10 
        ? `Jumped ${rankChange} spots in the charts recently, indicating strong acquisition momentum.`
        : `Maintaining steady growth with solid fundamentals and consistent daily installs.`,
    drivingDownloads: app.offersIAP 
      ? `Strong UA (User Acquisition) campaigns pushing their freemium model.`
      : `Organic discovery boosted by a highly optimized store listing.`,
    trajectory: trendingScore >= 75 ? `High probability of breaking into the top 10 charts.` : `Expected to stabilize at current rank.`,
    risk: app.score < 4.0 ? `High risk of decline due to poor user ratings (${app.score}).` : `Low risk of decline; strong user retention indicated by high ratings.`,
    recommendation: app.offersIAP 
      ? `Optimize IAP conversion funnels while traffic is at peak.`
      : `Consider adding IAP or Ad placements to monetize the current influx of users.`
  };

  // 9. Historical Chart Data
  const rankingHistory = [];
  let simulatedRank = currentRank;
  
  if (realHistory && realHistory.length > 0) {
    // Render real history!
    // Since history might not have exactly 30 days, we'll map the real ones, and pad the rest.
    // realHistory is sorted newest first. Let's reverse it to oldest first for charting.
    const reversedHistory = [...realHistory].reverse();
    
    // Fill the chart
    for (let i = 0; i < reversedHistory.length; i++) {
      rankingHistory.push({
        day: reversedHistory[i].date.substring(5), // e.g. "07-15"
        rank: reversedHistory[i].rank
      });
    }
    
    // If less than 30 days of data exists, pad the rest backward using simulation so the chart doesn't look empty
    if (rankingHistory.length < 30) {
      const paddingNeeded = 30 - rankingHistory.length;
      let padRank = realHistory[realHistory.length - 1].rank;
      for (let i = 0; i < paddingNeeded; i++) {
        rankingHistory.unshift({
          day: `Day -${paddingNeeded - i}`,
          rank: padRank
        });
        padRank = Math.max(1, Math.floor(padRank + (rand() * 5 * volatility) - 1));
      }
    }
  } else {
    // Simulated fallback
    for (let d = 0; d < 30; d++) {
      rankingHistory.push({ day: `Day -${d}`, rank: Math.floor(simulatedRank) });
      simulatedRank += (rand() * 5 * volatility) - 1;
      if (simulatedRank < 1) simulatedRank = 1;
    }
    rankingHistory.reverse(); // oldest first
  }
  
  const downloadHistory = [];
  let simulatedDl = downloads24h;
  for (let d = 0; d < 30; d++) {
    downloadHistory.push({ day: `Day -${d}`, downloads: Math.floor(simulatedDl) });
    simulatedDl = simulatedDl * (1 - (rand() * 0.1 - 0.02)); 
  }

  return {
    ...app,
    insights: {
      currentRank, previousRank, rankChange, releasedFreshness,
      downloads24h, downloads7d, downloads30d,
      dlGrowth24h, dlGrowth7d, dlGrowth30d,
      estRevenue, revenueGrowth, ratingGrowth, newReviews, reviewGrowth,
      trendingScore, status, badges, aiInsights,
      charts: { rankingHistory, downloadHistory: downloadHistory.reverse() }
    }
  };
}
