/**
 * Weighted Competitor Selection Engine for ASO Audit
 * Calculates Jaccard Keyword Overlap, Category Alignment, Install Proximity, Rating Similarity.
 * Explains exact WHY reasons and similarity percentages for each competitor.
 */

function extractWords(text) {
  if (!text) return new Set();
  return new Set(text.toLowerCase().match(/\b[a-z]{3,}\b/g) || []);
}

function getBigrams(text) {
  if (!text) return new Set();
  const words = text.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
  const bigrams = new Set();
  for (let i = 0; i < words.length - 1; i++) {
    bigrams.add(`${words[i]} ${words[i+1]}`);
  }
  return bigrams;
}

function jaccard(setA, setB) {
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
  const targetText = `${targetApp.title || ''} ${targetApp.summary || ''} ${targetApp.description || ''}`;
  const targetDescBigrams = getBigrams(targetApp.description);
  const targetWords = extractWords(targetText);
  const targetScreenshotsCount = Array.isArray(targetApp.screenshots) ? targetApp.screenshots.length : 0;

  // Extract common review topics from target (just simple words from reviews)
  const reviewWords = new Set();
  if (Array.isArray(targetApp.reviews)) {
    targetApp.reviews.forEach(r => {
      if (r.text) {
        const words = r.text.toLowerCase().match(/\b[a-z]{4,}\b/g) || [];
        words.forEach(w => reviewWords.add(w));
      }
    });
  }

  const evaluated = candidateList
    .filter(candidate => candidate.appId !== targetApp.appId)
    .map(candidate => {
      // 1. Category Match (15%): exact genre string match = 100, partial overlap = 60, none = 0
      let categoryMatch = 0;
      const candidateGenre = (candidate.genre || '').toLowerCase();
      if (candidateGenre && targetGenre) {
        if (candidateGenre === targetGenre) categoryMatch = 100;
        else if (candidateGenre.includes(targetGenre) || targetGenre.includes(candidateGenre)) categoryMatch = 60;
      }

      // 2. Keyword Overlap (20%): Jaccard similarity between all words in (title + summary + description) of target vs candidate. Multiply raw jaccard by 250, clamp at 100.
      const candidateText = `${candidate.title || ''} ${candidate.summary || ''} ${candidate.description || ''}`;
      const candidateWords = extractWords(candidateText);
      const rawJaccard = jaccard(targetWords, candidateWords);
      const keywordOverlap = Math.min(100, Math.round(rawJaccard * 250));

      // 3. Description Semantic Similarity (15%): Jaccard on bigrams extracted from descriptions
      const candidateDescBigrams = getBigrams(candidate.description || candidate.title);
      const descSemanticRaw = jaccard(targetDescBigrams, candidateDescBigrams);
      let descriptionSemantic = Math.min(100, Math.round(descSemanticRaw * 500));
      if (!candidate.description) descriptionSemantic = 50;

      // 4. Install Range Similarity (15%): ratio of min(A,B)/max(A,B) * 100, default 50 if unavailable
      const candidateInstalls = parseInstallNumber(candidate.installs);
      let installRange = 50;
      if (targetInstalls > 0 && candidateInstalls > 0) {
        installRange = Math.round((Math.min(targetInstalls, candidateInstalls) / Math.max(targetInstalls, candidateInstalls)) * 100);
      }

      // 5. Rating Similarity (10%): 100 - abs(ratingA - ratingB) * 20, clamped 0-100
      const candidateRating = candidate.score || 4.0;
      let ratingSimilarity = 100 - (Math.abs(targetRating - candidateRating) * 20);
      ratingSimilarity = Math.max(0, Math.min(100, Math.round(ratingSimilarity)));

      // 6. Review Topic Similarity (10%): Compare which review topic keywords appear in both apps' descriptions
      let reviewTopicSimilarity = 50;
      if (reviewWords.size > 0 && candidateWords.size > 0) {
        let matchCount = 0;
        reviewWords.forEach(w => {
          if (candidateWords.has(w)) matchCount++;
        });
        reviewTopicSimilarity = Math.min(100, Math.round((matchCount / 10) * 100)); // Arbitrary scaling, max 100
      }

      // 7. Developer Differentiation (5%): 100 if different developer, 0 if same
      let developerDifferentiation = 100;
      if (candidate.developer === targetApp.developer || candidate.developerId === targetApp.developerId) {
        developerDifferentiation = 0;
      }

      // 8. Content Rating Match (5%): 100 if same, 50 if unknown, 0 if different
      let contentRatingMatch = 50;
      if (candidate.contentRating && targetApp.contentRating) {
        if (candidate.contentRating === targetApp.contentRating) contentRatingMatch = 100;
        else contentRatingMatch = 0;
      }

      // 9. Screenshot Count Similarity (5%): 100 - abs(countA - countB) * 15, clamped 0-100
      const candidateScreenshotsCount = Array.isArray(candidate.screenshots) ? candidate.screenshots.length : 5; // guess 5 if missing
      let screenshotCountSimilarity = 100 - (Math.abs(targetScreenshotsCount - candidateScreenshotsCount) * 15);
      screenshotCountSimilarity = Math.max(0, Math.min(100, Math.round(screenshotCountSimilarity)));

      const overallSimilarity = Math.round(
        (categoryMatch * 0.15) +
        (keywordOverlap * 0.20) +
        (descriptionSemantic * 0.15) +
        (installRange * 0.15) +
        (ratingSimilarity * 0.10) +
        (reviewTopicSimilarity * 0.10) +
        (developerDifferentiation * 0.05) +
        (contentRatingMatch * 0.05) +
        (screenshotCountSimilarity * 0.05)
      );

      const breakdownText = [
        `Category Match (15%): ${categoryMatch}%`,
        `Keyword Overlap (20%): ${keywordOverlap}%`,
        `Description Semantic (15%): ${descriptionSemantic}%`,
        `Install Range (15%): ${installRange}%`,
        `Rating Similarity (10%): ${ratingSimilarity}%`,
        `Review Topic (10%): ${reviewTopicSimilarity}%`,
        `Developer Diff (5%): ${developerDifferentiation}%`,
        `Content Rating (5%): ${contentRatingMatch}%`,
        `Screenshot Count (5%): ${screenshotCountSimilarity}%`
      ].join(', ');

      return {
        appId: candidate.appId,
        title: candidate.title,
        icon: candidate.icon,
        score: candidate.score,
        developer: candidate.developer,
        installs: candidate.installs,
        similarityScore: overallSimilarity,
        similarityBreakdown: {
          categoryMatch,
          keywordOverlap,
          descriptionSemantic,
          installRange,
          ratingSimilarity,
          reviewTopicSimilarity,
          developerDifferentiation,
          contentRatingMatch,
          screenshotCountSimilarity
        },
        reason: breakdownText,
        reasons: breakdownText.split(', ')
      };
    });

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
    calculationDetails: 'Weighted Similarity Formula: Category Match (15%) + Keyword Overlap (20%) + Description Semantic (15%) + Install Range (15%) + Rating Similarity (10%) + Review Topic (10%) + Developer Diff (5%) + Content Rating Match (5%) + Screenshot Count (5%).',
    confidence: 90,
    source: 'Google Play Market Indexing & Weighted Similarity Engine',
    lastUpdated: timestamp
  };
}
