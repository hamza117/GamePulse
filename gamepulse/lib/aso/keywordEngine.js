/**
 * Keyword Engine for ASO Audit
 * Strictly extracts terms from Title, Short Description, and Long Description.
 * NEVER fabricates search volume, difficulty, or rank when data is unavailable.
 */

const STOP_WORDS = new Set([
  'the', 'and', 'to', 'of', 'a', 'in', 'is', 'that', 'for', 'it', 'with',
  'as', 'are', 'on', 'you', 'your', 'this', 'play', 'game', 'can', 'be',
  'by', 'an', 'or', 'at', 'all', 'from', 'more', 'up', 'will', 'we',
  'about', 'out', 'new', 'have', 'free', 'best', 'get', 'our', 'its',
  'has', 'join', 'now', 'into', 'not', 'but', 'use', 'make', 'one',
  'also', 'just', 'like', 'over', 'than', 'them', 'each', 'were', 'which'
]);

export function extractKeywords(scrapedData, keywordDatabase = null) {
  const timestamp = new Date().toISOString();

  // Combine title, summary, and description
  const titleText = (scrapedData.title || '').toLowerCase();
  const summaryText = (scrapedData.summary || '').toLowerCase();
  const descText = (scrapedData.description || '').toLowerCase();

  const combinedText = `${titleText} ${summaryText} ${descText}`;
  const words = combinedText.match(/\b[a-z]{3,}\b/g) || [];
  const totalWordsCount = words.length;

  if (totalWordsCount === 0) {
    return {
      keywords: [],
      score: 0,
      evidence: 'No extractable text found in store listing metadata.',
      calculationDetails: 'Calculated 0 keywords from metadata.',
      confidence: 100,
      source: 'Observed Store Metadata Text',
      lastUpdated: timestamp,
      databaseAvailable: false
    };
  }

  // Count frequencies
  const freqMap = {};
  const inTitleSet = new Set(titleText.match(/\b[a-z]{3,}\b/g) || []);
  const inSummarySet = new Set(summaryText.match(/\b[a-z]{3,}\b/g) || []);

  words.forEach(w => {
    if (!STOP_WORDS.has(w)) {
      freqMap[w] = (freqMap[w] || 0) + 1;
    }
  });

  const sortedTerms = Object.entries(freqMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20);

  const isDbAvailable = Boolean(keywordDatabase && typeof keywordDatabase.lookup === 'function');

  const keywordsList = sortedTerms.map(([word, frequency]) => {
    const densityPct = Number(((frequency / totalWordsCount) * 100).toFixed(2));
    const inTitle = inTitleSet.has(word);
    const inSummary = inSummarySet.has(word);

    let searchVolume = 'Data unavailable';
    let difficulty = 'Data unavailable';
    let currentRank = 'Data unavailable';
    let competition = 'Data unavailable';
    let opportunity = 'Data unavailable';

    // If a trusted keyword database is provided, query it
    if (isDbAvailable) {
      const dbEntry = keywordDatabase.lookup(word);
      if (dbEntry) {
        searchVolume = dbEntry.volume ?? 'Data unavailable';
        difficulty = dbEntry.difficulty ?? 'Data unavailable';
        currentRank = dbEntry.rank ?? 'Data unavailable';
        competition = dbEntry.competition ?? 'Data unavailable';
        opportunity = dbEntry.opportunity ?? 'Data unavailable';
      }
    }

    const sourceField = inTitle && inSummary ? 'Title & Short Desc' : inTitle ? 'Title' : inSummary ? 'Short Desc' : 'Long Desc';

    return {
      keyword: word,
      word: word,
      frequency,
      occurrences: frequency,
      densityPct,
      inTitle,
      inSummary,
      sourceField,
      searchVolume,
      difficulty,
      currentRank,
      competition,
      opportunity,
      evidence: `Appears ${frequency} times across ${sourceField} (${densityPct}% density).`
    };
  });

  // Calculate Keyword Coverage Score based on observed density and title inclusion
  const uniqueCount = keywordsList.length;
  const titleKeywordsCount = keywordsList.filter(k => k.inTitle).length;
  
  let keywordScore = 50;
  if (uniqueCount >= 15) keywordScore += 25;
  else if (uniqueCount >= 8) keywordScore += 15;

  if (titleKeywordsCount >= 2) keywordScore += 25;
  else if (titleKeywordsCount >= 1) keywordScore += 15;

  return {
    keywords: keywordsList,
    score: Math.min(100, keywordScore),
    evidence: `Extracted ${uniqueCount} unique non-stopword terms from ${totalWordsCount} total metadata words. ${titleKeywordsCount} keywords identified in title.`,
    calculationDetails: `Unique keywords score factor (${uniqueCount >= 15 ? '+25' : '+15'}) + Title keyword inclusion factor (${titleKeywordsCount >= 2 ? '+25' : '+15'}) + Base (50). External keyword volume database: ${isDbAvailable ? 'Connected' : 'Data unavailable'}.`,
    confidence: isDbAvailable ? 95 : 75,
    source: isDbAvailable ? 'Observed Store Metadata + Keyword Dataset API' : 'Observed Store Metadata Parsing (No External Dataset)',
    lastUpdated: timestamp,
    databaseAvailable: isDbAvailable
  };
}
