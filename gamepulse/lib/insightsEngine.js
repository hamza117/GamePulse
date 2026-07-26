/**
 * Generates insights for a given game object using only real data.
 * @param {Object} app - The raw app data object from google-play-scraper
 * @param {number} index - The current rank in the list
 * @param {Array} realHistory - Array of { date, rank } objects from SQLite (optional)
 * @returns {Object} - The enriched app object with .insights attached
 */
export function generateInsights(app, index = 1, realHistory = null) {
  const currentRank = index > 0 ? index : 1;

  let previousRank = null;
  let rankChange = null;
  if (realHistory && realHistory.length > 1) {
    previousRank = realHistory[1].rank;
    rankChange = previousRank - currentRank;
  }

  const installs = app.minInstalls || app.maxInstalls || null;
  const score = app.score || null;
  const ratings = app.ratings || null;

  let status = '';
  if (currentRank <= 3) status = 'Top 3';
  else if (currentRank <= 10) status = 'Top 10';
  else if (currentRank <= 50) status = 'Top 50';
  else status = 'Ranked';

  const badges = [];
  if (currentRank <= 3) badges.push({ type: 'hot', label: 'Top 3' });
  if (score >= 4.5 && (ratings || 0) > 10000) badges.push({ type: 'loved', label: 'Most Loved' });
  if (rankChange !== null && rankChange > 20) badges.push({ type: 'growth', label: 'Fastest Growing' });
  if (app.released) {
    const releasedDate = new Date(app.released);
    const daysSinceRelease = Math.floor((Date.now() - releasedDate.getTime()) / (1000 * 60 * 60 * 24));
    if (daysSinceRelease < 30) badges.push({ type: 'new', label: 'New Release' });
  }

  let rankingHistory = null;
  if (realHistory && realHistory.length > 0) {
    const reversed = [...realHistory].reverse();
    rankingHistory = reversed.map(entry => ({
      day: entry.date.substring(5),
      rank: entry.rank
    }));
  }

  return {
    ...app,
    insights: {
      currentRank,
      previousRank,
      rankChange,
      installs,
      score,
      ratings,
      status,
      badges,
      charts: {
        rankingHistory,
        downloadHistory: null
      }
    }
  };
}
