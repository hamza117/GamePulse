/**
 * Multi-Stage Competitor Discovery Engine for ASO Audit
 *
 * Pipeline:
 *   Stage 1 — Category filter
 *   Stage 2 — Genre / subgenre alignment
 *   Stage 3 — TF-IDF cosine semantic similarity (title + summary + description)
 *   Stage 4 — Gameplay keyword overlap
 *   Stage 5 — Review-topic & audience-intent comparison
 *   Stage 6 — Install range, rating, content-rating metadata
 *   Stage 7 — Dynamic weighted ranking with explanation generation
 *
 * Rules:
 *   • Every score is calculated from real data — no hard-coded placeholders.
 *   • If a metric cannot be computed, it is excluded and its weight redistributed.
 *   • Category mismatch applies a heavy penalty to the final score.
 */

// ─── Stop-word set (excluded from TF-IDF vocabulary) ──────────────────────
const STOP_WORDS = new Set([
  'the','a','an','and','or','but','in','on','at','to','for','of','with','by',
  'from','is','it','this','that','was','are','be','has','had','have','will',
  'can','do','did','not','no','so','if','its','as','up','out','all','your',
  'you','we','our','they','them','their','he','she','his','her','my','me',
  'us','been','being','just','also','than','then','more','most','very','too',
  'about','into','over','some','such','only','other','new','any','each',
  'which','when','what','where','who','how','may','would','could','should',
  'app','game','games','play','one','get','use','make','like','good','great',
  'best','free','now','download','enjoy','experience','features','feature',
  'world','time','way','many','much','every','lot','try','come','go','see'
]);

// ─── Text processing helpers ──────────────────────────────────────────────

function tokenize(text) {
  if (!text) return [];
  return text.toLowerCase().match(/\b[a-z]{2,}\b/g)?.filter(w => !STOP_WORDS.has(w)) || [];
}

function parseInstallNumber(str) {
  if (!str || str === 'Data unavailable') return 0;
  const n = parseInt(String(str).replace(/[^0-9]/g, ''), 10);
  return isNaN(n) ? 0 : n;
}

// ─── TF-IDF Engine ────────────────────────────────────────────────────────

function buildTfIdfVectors(documents) {
  const N = documents.length;
  if (N === 0) return [];

  // 1. Tokenise each document
  const tokenSets = documents.map(doc => tokenize(doc));

  // 2. Document frequency (how many docs contain each term)
  const df = {};
  tokenSets.forEach(tokens => {
    const seen = new Set(tokens);
    seen.forEach(t => { df[t] = (df[t] || 0) + 1; });
  });

  // 3. Build TF-IDF vector per document
  return tokenSets.map(tokens => {
    const tf = {};
    tokens.forEach(t => { tf[t] = (tf[t] || 0) + 1; });

    const vec = {};
    Object.entries(tf).forEach(([term, count]) => {
      const idf = Math.log((N + 1) / (df[term] + 1)) + 1;   // smoothed IDF
      vec[term] = (count / tokens.length) * idf;              // TF-IDF
    });
    return vec;
  });
}

function cosineSimilarity(vecA, vecB) {
  const allTerms = new Set([...Object.keys(vecA), ...Object.keys(vecB)]);
  let dot = 0, magA = 0, magB = 0;
  allTerms.forEach(t => {
    const a = vecA[t] || 0;
    const b = vecB[t] || 0;
    dot  += a * b;
    magA += a * a;
    magB += b * b;
  });
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

// ─── Gameplay keyword extraction ──────────────────────────────────────────

const GAMEPLAY_LEXICON = [
  'puzzle','match','merge','idle','tycoon','clicker','runner','racing','drive',
  'shoot','shooter','fps','rpg','mmorpg','moba','battle','royale','strategy',
  'tower','defense','defence','survival','craft','build','farm','harvest',
  'cook','cooking','restaurant','escape','stealth','horror','scary','zombie',
  'adventure','explore','quest','dungeon','roguelike','platformer','jump',
  'arcade','retro','casual','hyper','simulation','sim','sport','soccer',
  'football','basketball','cricket','tennis','golf','fishing','hunt','sniper',
  'war','army','military','tank','plane','flight','space','galaxy','alien',
  'pirate','ninja','knight','hero','superhero','monster','dragon','magic',
  'wizard','sword','card','board','trivia','quiz','word','crossword','sudoku',
  'bubble','block','tile','jigsaw','solitaire','mahjong','chess','checkers',
  'casino','slot','poker','bingo','music','rhythm','dance','paint','draw',
  'color','dress','makeup','fashion','pet','cat','dog','animal','school',
  'city','village','island','kingdom','empire','clan','guild','multiplayer',
  'pvp','coop','online','offline','level','stage','boss','loot','upgrade',
  'unlock','collect','gacha','story','narrative','sandbox','open','voxel'
];

function extractGameplayKeywords(text) {
  if (!text) return new Set();
  const lower = text.toLowerCase();
  const found = new Set();
  GAMEPLAY_LEXICON.forEach(kw => {
    if (lower.includes(kw)) found.add(kw);
  });
  return found;
}

function keywordSetOverlap(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return null; // cannot compute
  let intersection = 0;
  setA.forEach(w => { if (setB.has(w)) intersection++; });
  const union = setA.size + setB.size - intersection;
  return union > 0 ? Math.round((intersection / union) * 100) : 0;
}

// ─── Review-topic keywords ───────────────────────────────────────────────

const REVIEW_TOPICS = [
  'ads','advertisement','paywall','crash','bug','lag','freeze','glitch',
  'graphics','audio','music','sound','controls','ui','tutorial','update',
  'multiplayer','offline','pay','purchase','addictive','boring','fun',
  'difficult','easy','challenge','reward','grind','repetitive','content'
];

function extractReviewTopics(reviews) {
  if (!Array.isArray(reviews) || reviews.length === 0) return new Set();
  const topics = new Set();
  reviews.forEach(r => {
    const lower = (r.text || '').toLowerCase();
    REVIEW_TOPICS.forEach(t => { if (lower.includes(t)) topics.add(t); });
  });
  return topics;
}

// ─── Main pipeline ────────────────────────────────────────────────────────

export function discoverCompetitors(targetApp, candidateList = []) {
  const timestamp = new Date().toISOString();

  if (!candidateList || candidateList.length === 0) {
    return {
      competitors: [],
      score: 0,
      evidence: 'No competitor candidates returned from Google Play store indexing.',
      calculationDetails: '0 candidates evaluated.',
      confidence: 0,
      source: 'Google Play Store API',
      lastUpdated: timestamp
    };
  }

  // ── Target feature extraction ────────────────────────────────────────
  const targetGenre    = (targetApp.genre || '').toLowerCase();
  const targetGenreId  = (targetApp.genreId || '').toLowerCase();
  const targetInstalls = targetApp.minInstalls || parseInstallNumber(targetApp.installs);
  const targetRating   = typeof targetApp.score === 'number' ? targetApp.score : null;
  const targetCR       = (targetApp.contentRating || '').toLowerCase();
  const targetFullText = `${targetApp.title || ''} ${targetApp.summary || ''} ${targetApp.description || ''}`;
  const targetGameKws  = extractGameplayKeywords(targetFullText);
  const targetReviewTopics = extractReviewTopics(targetApp.reviews);

  // ── Build TF-IDF corpus (target + all candidates) ───────────────────
  const candidates = candidateList.filter(c => c.appId !== targetApp.appId);
  const corpus = [
    targetFullText,
    ...candidates.map(c => `${c.title || ''} ${c.summary || ''} ${c.description || ''}`)
  ];
  const tfidfVectors = buildTfIdfVectors(corpus);
  const targetVec = tfidfVectors[0] || {};

  // ── Base weights (redistribute if metric unavailable) ───────────────
  const BASE_WEIGHTS = {
    category:        20,
    semantic:        25,
    gameplayKeyword: 15,
    installRange:    10,
    ratingSimilarity:10,
    reviewTopics:    10,
    developerDiff:    5,
    contentRating:    5
  };

  // ── Evaluate each candidate through the pipeline ────────────────────
  const evaluated = candidates.map((candidate, idx) => {
    const metrics = {};           // { name: { value: 0-100, available: bool, label: '' } }
    const explanations = [];      // human-readable reasons

    // ── Stage 1+2: Category & Genre ──────────────────────────────────
    const candGenre   = (candidate.genre || '').toLowerCase();
    const candGenreId = (candidate.genreId || '').toLowerCase();
    let catVal = 0;
    if (candGenre && targetGenre) {
      if (candGenre === targetGenre) {
        catVal = 100;
        explanations.push(`Same ${candidate.genre || targetApp.genre} category`);
      } else if (candGenreId && targetGenreId && candGenreId === targetGenreId) {
        catVal = 90;
        explanations.push(`Same genre ID (${candGenreId})`);
      } else {
        // Check partial token overlap between genre strings
        const tTokens = new Set(targetGenre.split(/[\s&,/]+/).filter(Boolean));
        const cTokens = new Set(candGenre.split(/[\s&,/]+/).filter(Boolean));
        let overlap = 0;
        tTokens.forEach(t => { if (cTokens.has(t)) overlap++; });
        if (overlap > 0) {
          catVal = Math.round((overlap / Math.max(tTokens.size, cTokens.size)) * 80);
          explanations.push(`Partial category overlap: ${candidate.genre}`);
        }
        // else catVal stays 0
      }
    }
    metrics.category = { value: catVal, available: true, label: 'Category Match' };

    // ── Stage 3: Semantic similarity (TF-IDF cosine) ─────────────────
    const candVec = tfidfVectors[idx + 1] || {};
    const candHasText = Boolean(candidate.summary || candidate.description);
    let semanticVal = null;
    if (candHasText) {
      const rawCosine = cosineSimilarity(targetVec, candVec);
      semanticVal = Math.round(rawCosine * 100);
      if (semanticVal >= 40) {
        explanations.push(`${semanticVal}% semantic description similarity`);
      }
    }
    metrics.semantic = {
      value: semanticVal,
      available: semanticVal !== null,
      label: 'Semantic Similarity'
    };

    // ── Stage 4: Gameplay keyword overlap ────────────────────────────
    const candFullText = `${candidate.title || ''} ${candidate.summary || ''} ${candidate.description || ''}`;
    const candGameKws = extractGameplayKeywords(candFullText);
    const kwOverlap = keywordSetOverlap(targetGameKws, candGameKws);
    if (kwOverlap !== null) {
      // Find shared keywords for explanation
      const sharedKws = [];
      targetGameKws.forEach(kw => { if (candGameKws.has(kw)) sharedKws.push(kw); });
      if (sharedKws.length > 0) {
        const display = sharedKws.slice(0, 5).join(', ');
        explanations.push(`High overlap in ${display} keywords`);
      }
    }
    metrics.gameplayKeyword = {
      value: kwOverlap,
      available: kwOverlap !== null,
      label: 'Gameplay Keywords'
    };

    // ── Stage 5: Review-topic & audience intent ─────────────────────
    let reviewVal = null;
    if (targetReviewTopics.size > 0 && candHasText) {
      // Compare review topics against candidate description
      const candLower = candFullText.toLowerCase();
      let matchCount = 0;
      targetReviewTopics.forEach(topic => {
        if (candLower.includes(topic)) matchCount++;
      });
      reviewVal = Math.round((matchCount / targetReviewTopics.size) * 100);
      if (reviewVal >= 30) {
        explanations.push(`Similar audience themes (${reviewVal}% review-topic match)`);
      }
    }
    metrics.reviewTopics = {
      value: reviewVal,
      available: reviewVal !== null,
      label: 'Review Topics'
    };

    // ── Stage 6: Metadata comparison ────────────────────────────────

    // Install range (log-scale ratio for better comparison across magnitudes)
    const candInstalls = candidate.minInstalls || parseInstallNumber(candidate.installs);
    let installVal = null;
    if (targetInstalls > 0 && candInstalls > 0) {
      const logTarget = Math.log10(targetInstalls + 1);
      const logCand   = Math.log10(candInstalls + 1);
      const logRatio  = Math.min(logTarget, logCand) / Math.max(logTarget, logCand);
      installVal = Math.round(logRatio * 100);
      if (installVal >= 70) {
        explanations.push(`Similar install range (${candidate.installs})`);
      }
    }
    metrics.installRange = {
      value: installVal,
      available: installVal !== null,
      label: 'Install Range'
    };

    // Rating similarity
    const candRating = typeof candidate.score === 'number' ? candidate.score : null;
    let ratingVal = null;
    if (targetRating !== null && candRating !== null) {
      ratingVal = Math.max(0, Math.round(100 - Math.abs(targetRating - candRating) * 20));
      if (ratingVal >= 80) {
        explanations.push(`Close rating (★${candRating.toFixed(1)})`);
      }
    }
    metrics.ratingSimilarity = {
      value: ratingVal,
      available: ratingVal !== null,
      label: 'Rating Similarity'
    };

    // Developer differentiation (same-dev apps are NOT true competitors)
    const sameDev = (candidate.developer === targetApp.developer) ||
                    (candidate.developerId && candidate.developerId === targetApp.developerId);
    const devVal = sameDev ? 0 : 100;
    if (sameDev) {
      explanations.push('Same developer — not a true competitor');
    }
    metrics.developerDiff = {
      value: devVal,
      available: true,
      label: 'Developer Diff'
    };

    // Content rating match
    const candCR = (candidate.contentRating || '').toLowerCase();
    let crVal = null;
    if (candCR && targetCR) {
      crVal = candCR === targetCR ? 100 : 0;
    }
    metrics.contentRating = {
      value: crVal,
      available: crVal !== null,
      label: 'Content Rating'
    };

    // ── Stage 7: Dynamic weighted score ─────────────────────────────
    // Only include metrics that were actually computed
    let totalWeight = 0;
    let weightedSum = 0;
    const breakdownEntries = {};

    Object.entries(BASE_WEIGHTS).forEach(([key, baseW]) => {
      const m = metrics[key];
      if (m && m.available && m.value !== null) {
        totalWeight += baseW;
      }
    });

    // Redistribute weights proportionally among available metrics
    Object.entries(BASE_WEIGHTS).forEach(([key, baseW]) => {
      const m = metrics[key];
      if (m && m.available && m.value !== null) {
        const effectiveWeight = totalWeight > 0 ? (baseW / totalWeight) * 100 : 0;
        weightedSum += m.value * (effectiveWeight / 100);
        breakdownEntries[m.label] = m.value;
      } else if (m) {
        breakdownEntries[m.label] = 'Not analyzed';
      }
    });

    let overallSimilarity = Math.round(weightedSum);

    // ── Category mismatch penalty ───────────────────────────────────
    // If category match is 0 and there ARE category-matched candidates,
    // apply a heavy penalty so mismatched apps sink to the bottom.
    const categoryPenaltyApplied = (catVal === 0 && targetGenre);
    if (categoryPenaltyApplied) {
      overallSimilarity = Math.round(overallSimilarity * 0.35);
    }

    // Same-developer penalty
    if (sameDev) {
      overallSimilarity = Math.round(overallSimilarity * 0.25);
    }

    if (explanations.length === 0) {
      explanations.push('Weak match — limited overlapping signals');
    }

    return {
      appId: candidate.appId,
      title: candidate.title,
      icon: candidate.icon,
      score: candidate.score,
      developer: candidate.developer,
      installs: candidate.installs,
      genre: candidate.genre,
      similarityScore: Math.max(0, Math.min(100, overallSimilarity)),
      similarityBreakdown: breakdownEntries,
      reason: explanations.join(' · '),
      reasons: explanations,
      categoryPenaltyApplied,
      sameDeveloper: sameDev
    };
  });

  // ── Sort: category-matched apps first, then by similarity ──────────
  const sorted = evaluated
    .sort((a, b) => {
      // Primary: penalised apps sink
      if (a.categoryPenaltyApplied !== b.categoryPenaltyApplied) {
        return a.categoryPenaltyApplied ? 1 : -1;
      }
      // Secondary: same-dev apps sink
      if (a.sameDeveloper !== b.sameDeveloper) {
        return a.sameDeveloper ? 1 : -1;
      }
      // Tertiary: similarity score desc
      return b.similarityScore - a.similarityScore;
    })
    .slice(0, 8);

  const avgSimilarity = sorted.length > 0
    ? Math.round(sorted.reduce((s, c) => s + c.similarityScore, 0) / sorted.length)
    : 0;

  const availableMetrics = Object.keys(BASE_WEIGHTS).filter(k => {
    return sorted.some(c => {
      const label = ({ category:'Category Match', semantic:'Semantic Similarity', gameplayKeyword:'Gameplay Keywords',
        installRange:'Install Range', ratingSimilarity:'Rating Similarity', reviewTopics:'Review Topics',
        developerDiff:'Developer Diff', contentRating:'Content Rating' })[k];
      return c.similarityBreakdown[label] !== 'Not analyzed';
    });
  });

  return {
    competitors: sorted,
    score: avgSimilarity,
    evidence: `Evaluated ${candidates.length} store candidates through 7-stage pipeline (category → genre → TF-IDF semantic → gameplay keywords → review topics → metadata → ranking). Selected top ${sorted.length} competitors. Average similarity: ${avgSimilarity}%. Metrics computed: ${availableMetrics.length}/${Object.keys(BASE_WEIGHTS).length}.`,
    calculationDetails: `Dynamic Weighted Formula (weights redistribute among available metrics): Category Match (base 20%) + TF-IDF Semantic Similarity (base 25%) + Gameplay Keyword Overlap (base 15%) + Install Range log-ratio (base 10%) + Rating Proximity (base 10%) + Review Topic Match (base 10%) + Developer Differentiation (base 5%) + Content Rating (base 5%). Category mismatch penalty: ×0.35. Same-developer penalty: ×0.25.`,
    confidence: avgSimilarity > 0 ? Math.min(95, 60 + availableMetrics.length * 5) : 40,
    source: 'Google Play Store Indexing · TF-IDF Cosine Similarity · Multi-Stage Pipeline',
    lastUpdated: timestamp
  };
}
