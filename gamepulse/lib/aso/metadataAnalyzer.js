/**
 * Flesch-Kincaid Readability & Character Metrics Analyzer for ASO Metadata
 */

function countSyllables(word) {
  word = word.toLowerCase().trim();
  if (word.length <= 3) return 1;
  word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
  word = word.replace(/^y/, '');
  const matches = word.match(/[aeiouy]{1,2}/g);
  return matches ? matches.length : 1;
}

export function calculateReadabilityScore(text) {
  if (!text || text.length < 50) {
    return { score: 50, level: 'Basic', detail: 'Description text is too short to compute reliable Flesch Reading Ease score.' };
  }
  
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  const words = text.match(/\b[a-zA-Z]{2,}\b/g) || [];
  
  if (sentences.length === 0 || words.length === 0) {
    return { score: 50, level: 'Basic', detail: 'Insufficient sentence structure for readability index.' };
  }
  
  let totalSyllables = 0;
  words.forEach(w => { totalSyllables += countSyllables(w); });

  const avgWordsPerSentence = words.length / sentences.length;
  const avgSyllablesPerWord = totalSyllables / words.length;

  // Flesch Reading Ease Formula
  const fleschEase = 206.835 - (1.015 * avgWordsPerSentence) - (84.6 * avgSyllablesPerWord);
  const clamped = Math.max(0, Math.min(100, Math.round(fleschEase)));

  let level = 'Easy to read';
  if (clamped < 30) level = 'Very difficult';
  else if (clamped < 50) level = 'Fairly difficult';
  else if (clamped < 70) level = 'Standard / Good';
  else if (clamped < 90) level = 'Easy to read';
  else level = 'Very easy to read';

  return {
    score: clamped,
    level,
    wordsCount: words.length,
    sentencesCount: sentences.length,
    avgWordsPerSentence: Number(avgWordsPerSentence.toFixed(1)),
    avgSyllablesPerWord: Number(avgSyllablesPerWord.toFixed(2))
  };
}

export function analyzeMetadata(scrapedData) {
  const timestamp = new Date().toISOString();

  // 1. Title Analysis
  const titleLen = scrapedData.title.length;
  const titleWords = scrapedData.title.split(/\s+/).filter(Boolean);
  let titleScore = 100;
  const titleDeductions = [];

  if (titleLen === 0) {
    titleScore = 0;
    titleDeductions.push('Title is missing');
  } else if (titleLen > 30) {
    titleScore -= Math.min(40, (titleLen - 30) * 4);
    titleDeductions.push(`Title exceeds 30 characters (${titleLen} chars). Google Play truncates title in search results.`);
  } else if (titleLen < 15) {
    titleScore -= 20;
    titleDeductions.push(`Title is short (${titleLen}/30 chars). You are leaving character space unused for organic target keywords.`);
  }

  const titleAnalysis = {
    score: Math.max(0, Math.round(titleScore)),
    evidence: `Title character count: ${titleLen}/30 chars (${titleWords.length} words). Title: "${scrapedData.title}".`,
    calculationDetails: titleDeductions.length > 0 
      ? `Base score 100 - Penalties: ${titleDeductions.join('; ')}`
      : 'Base score 100 - Title character count is within optimal 15-30 character threshold.',
    confidence: 100,
    source: 'Google Play Store Listing API (Title Field)',
    lastUpdated: timestamp
  };

  // 2. Short Description Analysis
  const shortDescLen = scrapedData.summary.length;
  let shortDescScore = 100;
  const shortDescDeductions = [];

  if (shortDescLen === 0) {
    shortDescScore = 0;
    shortDescDeductions.push('Short description is completely empty.');
  } else if (shortDescLen < 40) {
    shortDescScore -= 30;
    shortDescDeductions.push(`Short description is only ${shortDescLen}/80 chars. Sub-optimal character usage.`);
  } else if (shortDescLen > 80) {
    shortDescScore -= 20;
    shortDescDeductions.push(`Short description length is ${shortDescLen}/80 chars. May be truncated on smaller viewports.`);
  }

  const shortDescAnalysis = {
    score: Math.max(0, Math.round(shortDescScore)),
    evidence: `Short description character length: ${shortDescLen}/80 chars. Text: "${scrapedData.summary}".`,
    calculationDetails: shortDescDeductions.length > 0
      ? `Base score 100 - Penalties: ${shortDescDeductions.join('; ')}`
      : 'Base score 100 - Short description length is in optimal 40-80 character range.',
    confidence: 100,
    source: 'Google Play Store Listing API (Summary Field)',
    lastUpdated: timestamp
  };

  // 3. Long Description & Readability
  const descLen = scrapedData.description.length;
  const readability = calculateReadabilityScore(scrapedData.description);
  const bulletMatches = (scrapedData.rawDescription.match(/•|★|✔|-|\*/g) || []).length;
  
  let descScore = 100;
  const descDeductions = [];

  if (descLen < 600) {
    descScore -= 40;
    descDeductions.push(`Description length is under 600 characters (${descLen} chars). Google indexer requires 2000+ chars for full keyword ranking coverage.`);
  } else if (descLen < 1500) {
    descScore -= 20;
    descDeductions.push(`Description length is ${descLen} characters. Reaching 2,000–3,000 characters gives maximum semantic keyword index coverage.`);
  }

  if (bulletMatches < 3) {
    descScore -= 10;
    descDeductions.push('Fewer than 3 bullet points detected. Bulleted lists significantly increase user readability and conversion.');
  }

  const descAnalysis = {
    score: Math.max(0, Math.round(descScore)),
    evidence: `Description character length: ${descLen} chars. Readability score: ${readability.score}/100 (${readability.level}). Bullet points found: ${bulletMatches}.`,
    calculationDetails: descDeductions.length > 0
      ? `Base score 100 - Penalties: ${descDeductions.join('; ')}`
      : 'Base score 100 - Excellent description length and formatting.',
    confidence: 100,
    source: 'Google Play Store Listing API (Description Field)',
    lastUpdated: timestamp,
    readability
  };

  // 4. Metadata Completeness
  let completenessScore = 0;
  const completenessChecks = [];

  if (scrapedData.title) { completenessScore += 15; completenessChecks.push('Title present (+15)'); }
  if (scrapedData.summary) { completenessScore += 15; completenessChecks.push('Short description present (+15)'); }
  if (scrapedData.description && scrapedData.description.length >= 600) { completenessScore += 20; completenessChecks.push('Comprehensive long description present (+20)'); }
  if (scrapedData.icon) { completenessScore += 10; completenessChecks.push('App icon asset present (+10)'); }
  if (scrapedData.screenshots && scrapedData.screenshots.length >= 5) { completenessScore += 15; completenessChecks.push('5+ screenshots present (+15)'); }
  if (scrapedData.video) { completenessScore += 10; completenessChecks.push('Promo video present (+10)'); }
  if (scrapedData.developerEmail || scrapedData.developerWebsite) { completenessScore += 10; completenessChecks.push('Developer contact info present (+10)'); }
  if (scrapedData.contentRating && scrapedData.contentRating !== 'Data unavailable') { completenessScore += 5; completenessChecks.push('Content rating specified (+5)'); }

  const completenessAnalysis = {
    score: Math.min(100, completenessScore),
    evidence: `Evaluated 8 core store asset parameters. Checks passed: ${completenessChecks.length}/8.`,
    calculationDetails: `Sum of asset weights: ${completenessChecks.join(', ')}.`,
    confidence: 100,
    source: 'Google Play Store Listing API (All Fields)',
    lastUpdated: timestamp
  };

  return {
    title: titleAnalysis,
    shortDescription: shortDescAnalysis,
    longDescription: descAnalysis,
    completeness: completenessAnalysis
  };
}
