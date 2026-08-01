/**
 * Master Weighted Scoring Engine for ASO Audit
 * Combines Title (20%), Description (20%), Keywords (20%), Visuals (10%), Icon (10%), Reviews (10%), Metadata Completeness (10%).
 * Every metric includes Score, Evidence, Calculation Details, Confidence Score, Source, and Last Updated.
 */

export function calculateMasterAsoScore(metadataRes, keywordRes, visualRes, reviewRes) {
  const timestamp = new Date().toISOString();

  const titleScore = metadataRes.title.score;
  const descScore = metadataRes.longDescription.score;
  const keywordScore = keywordRes.score;
  const visualScore = visualRes.score;
  const iconScore = visualRes.hasIcon ? 100 : 0;
  const reviewScore = reviewRes.score;
  const completenessScore = metadataRes.completeness.score;

  // Weighted Calculation
  const finalScore = Math.round(
    (titleScore * 0.20) +
    (descScore * 0.20) +
    (keywordScore * 0.20) +
    (visualScore * 0.10) +
    (iconScore * 0.10) +
    (reviewScore * 0.10) +
    (completenessScore * 0.10)
  );

  const scoreBreakdown = {
    title: {
      score: titleScore,
      weightPct: 20,
      evidence: metadataRes.title.evidence,
      calculationDetails: metadataRes.title.calculationDetails,
      confidence: metadataRes.title.confidence,
      source: metadataRes.title.source,
      lastUpdated: timestamp
    },
    description: {
      score: descScore,
      weightPct: 20,
      evidence: metadataRes.longDescription.evidence,
      calculationDetails: metadataRes.longDescription.calculationDetails,
      confidence: metadataRes.longDescription.confidence,
      source: metadataRes.longDescription.source,
      lastUpdated: timestamp
    },
    keywords: {
      score: keywordScore,
      weightPct: 20,
      evidence: keywordRes.evidence,
      calculationDetails: keywordRes.calculationDetails,
      confidence: keywordRes.confidence,
      source: keywordRes.source,
      lastUpdated: timestamp
    },
    visuals: {
      score: visualScore,
      weightPct: 10,
      evidence: visualRes.evidence,
      calculationDetails: visualRes.calculationDetails,
      confidence: visualRes.confidence,
      source: visualRes.source,
      lastUpdated: timestamp
    },
    icon: {
      score: iconScore,
      weightPct: 10,
      evidence: `App Icon Asset: ${visualRes.hasIcon ? 'Present & Verified' : 'Missing'}`,
      calculationDetails: visualRes.hasIcon ? 'Base score 100 - Asset verified' : 'Base score 0 - Missing icon asset',
      confidence: 100,
      source: 'Google Play Store Listing API',
      lastUpdated: timestamp
    },
    reviews: {
      score: reviewScore,
      weightPct: 10,
      evidence: reviewRes.evidence,
      calculationDetails: reviewRes.calculationDetails,
      confidence: reviewRes.confidence,
      source: reviewRes.source,
      lastUpdated: timestamp
    },
    completeness: {
      score: completenessScore,
      weightPct: 10,
      evidence: metadataRes.completeness.evidence,
      calculationDetails: metadataRes.completeness.calculationDetails,
      confidence: metadataRes.completeness.confidence,
      source: metadataRes.completeness.source,
      lastUpdated: timestamp
    }
  };

  const masterEvidence = `Final ASO Score of ${finalScore}/100 computed from 7 weighted core categories. Highest performing area: ${
    Object.entries(scoreBreakdown).sort((a, b) => b[1].score - a[1].score)[0][0]
  } (${Object.entries(scoreBreakdown).sort((a, b) => b[1].score - a[1].score)[0][1].score}/100).`;

  const masterCalculation = 'Weighted Formula: Title (20%) + Description (20%) + Keywords (20%) + Visuals (10%) + Icon (10%) + Reviews (10%) + Metadata Completeness (10%).';

  return {
    finalScore: Math.max(0, Math.min(100, finalScore)),
    evidence: masterEvidence,
    calculationDetails: masterCalculation,
    confidence: 95,
    source: 'GamePulse Evidence-Based ASO Scoring Engine v2.0',
    lastUpdated: timestamp,
    scoreBreakdown
  };
}
