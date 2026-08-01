/**
 * Weighted Competitor Selection Engine for ASO Audit
 * Calculates Jaccard Keyword Overlap, Category Alignment, Install Proximity, Rating Similarity.
 * Explains exact WHY reasons and similarity percentages for each competitor.
 */

function calculateJaccardSimilarity(textA, textB) {
  if (!textA || !textB) return 0;
  const setA = new Set(textA.toLowerCase().match(/\b[a-z]{3,}\b/g) || []);
  const setB = new Set(textB.toLowerCase().match(/\b[a-z]{3,}\b/g) || []);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  setA.forEach(item => {
    if (setB.has(item)) intersection++;
  });

  const union = setA.size + setB.size - intersection;
  return union > 0 ? (intersection / union) : 0;
}

function parseInstallNumber(installsStr) {
  if (!installsStr || installsStr === 'Data unavailable') return 0;
  const num = parseInt(String(installsStr).replace(/[^0-9]/g, ''), 10);
  return isNaN(num) ? 0 : num;
}

export function discoverCompetitors(targetApp, candidateList = []) {
  const timestamp = new Date().toISOString();
  
  if (!candidateList || candidateList.length === 0) {
    return {
      competitors: [],
      score: 50,
      evidence: 'No competitor candidate listings returned from store indexing.',
      calculationDetails: '0 competitors evaluated.',
      confidence: 50,
      source: 'Google Play Store API',
      lastUpdated: timestamp
    };
  }

  const targetInstalls = targetApp.minInstalls || parseInstallNumber(targetApp.installs);
  const targetRating = targetApp.score || 4.0;
  const targetGenre = (targetApp.genre || '').toLowerCase();
  const targetText = `${targetApp.title} ${targetApp.summary} ${targetApp.description}`;

  const evaluated = candidateList
    .filter(candidate => candidate.appId !== targetApp.appId && candidate.developer !== targetApp.developer)
    .map(candidate => {
      let categoryMatchPct = 0;
      let keywordOverlapPct = 0;
      let installSimilarityPct = 0;
      let ratingSimilarityPct = 0;

      // 1. Category / Genre Match (Weight: 30%)
      const candidateGenre = (candidate.genre || '').toLowerCase();
      if (candidateGenre && targetGenre) {
        if (candidateGenre === targetGenre) {
          categoryMatchPct = 100;
        } else if (candidateGenre.includes(targetGenre) || targetGenre.includes(candidateGenre)) {
          categoryMatchPct = 70;
        }
      } else {
        categoryMatchPct = 50;
      }

      // 2. Keyword Overlap Similarity (Weight: 30%)
      const jaccard = calculateJaccardSimilarity(targetText, `${candidate.title} ${candidate.developer}`);
      keywordOverlapPct = Math.min(100, Math.round(jaccard * 400)); // Normalized scale

      // 3. Install Scale Similarity (Weight: 20%)
      const candidateInstalls = parseInstallNumber(candidate.installs);
      if (targetInstalls > 0 && candidateInstalls > 0) {
        const ratio = Math.min(targetInstalls, candidateInstalls) / Math.max(targetInstalls, candidateInstalls);
        installSimilarityPct = Math.round(ratio * 100);
      } else {
        installSimilarityPct = 50;
      }

      // 4. Rating Similarity (Weight: 20%)
      const candidateRating = candidate.score || 4.0;
      const ratingDiff = Math.abs(targetRating - candidateRating);
      ratingSimilarityPct = Math.max(0, Math.round(100 - (ratingDiff * 25)));

      // Final Weighted Overall Similarity
      const overallSimilarity = Math.round(
        (categoryMatchPct * 0.30) +
        (keywordOverlapPct * 0.30) +
        (installSimilarityPct * 0.20) +
        (ratingSimilarityPct * 0.20)
      );

      // Build Reason Explanation
      const reasons = [];
      if (categoryMatchPct >= 80) reasons.push(`Same category (${targetApp.genre || 'Genre'})`);
      if (keywordOverlapPct >= 40) reasons.push(`${keywordOverlapPct}% title & topic keyword overlap`);
      if (installSimilarityPct >= 70) reasons.push(`Similar install scale (${candidate.installs || 'Installs'})`);
      if (ratingSimilarityPct >= 80) reasons.push(`Proximity rating (★ ${candidateRating.toFixed(1)})`);

      if (reasons.length === 0) reasons.push('General market category peer');

      return {
        appId: candidate.appId,
        title: candidate.title,
        icon: candidate.icon,
        score: candidate.score,
        developer: candidate.developer,
        installs: candidate.installs,
        similarityScore: overallSimilarity,
        similarityBreakdown: {
          categoryMatchPct,
          keywordOverlapPct,
          installSimilarityPct,
          ratingSimilarityPct
        },
        reason: reasons.join(' · '),
        reasons
      };
    });

  // Sort by highest similarity score
  const sortedCompetitors = evaluated
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, 6);

  const avgSimilarity = sortedCompetitors.length > 0
    ? Math.round(sortedCompetitors.reduce((acc, c) => acc + c.similarityScore, 0) / sortedCompetitors.length)
    : 0;

  return {
    competitors: sortedCompetitors,
    score: avgSimilarity,
    evidence: `Selected top ${sortedCompetitors.length} competitors filtered out of ${candidateList.length} store candidate apps using multi-factor weighted similarity analysis. Average competitor similarity: ${avgSimilarity}%.`,
    calculationDetails: 'Weighted Similarity Formula: Category Match (30%) + Keyword Overlap Jaccard (30%) + Install Tier Similarity (20%) + Rating Proximity (20%). Excludes same developer apps.',
    confidence: 90,
    source: 'Google Play Market Indexing & Weighted Similarity Engine',
    lastUpdated: timestamp
  };
}
