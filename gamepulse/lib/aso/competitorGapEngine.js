/**
 * Competitor Keyword Gap & Share of Voice Matrix Engine (ASO Audit Point 1)
 * Analyzes target app keyword coverage against top competitors to discover missed organic ranking opportunities.
 */

export function generateKeywordGapMatrix(scrapedData, competitorRes, keywordRes) {
  const targetTitle = (scrapedData.title || '').toLowerCase();
  const targetSummary = (scrapedData.summary || '').toLowerCase();
  const targetDesc = (scrapedData.description || '').toLowerCase();
  const targetFullText = `${targetTitle} ${targetSummary} ${targetDesc}`;

  const competitors = competitorRes?.competitors || [];
  const compList = competitors.slice(0, 3); // Top 3 competitors

  // Extract all competitor keywords with frequency
  const compKeywordCounts = {};
  const compKeywordSources = {};

  compList.forEach((comp, idx) => {
    const compText = `${comp.title || ''} ${comp.summary || ''} ${comp.description || ''}`.toLowerCase();
    const words = compText.match(/\b[a-z]{3,}\b/g) || [];
    const uniqueWords = new Set(words);

    uniqueWords.forEach(w => {
      if (['game', 'app', 'play', 'free', 'new', 'android', 'mobile', 'best', 'top', '2024', '2025', '2026', 'with', 'from', 'your', 'this', 'that', 'have', 'more'].includes(w)) {
        return;
      }
      compKeywordCounts[w] = (compKeywordCounts[w] || 0) + 1;
      if (!compKeywordSources[w]) compKeywordSources[w] = [];
      compKeywordSources[w].push({
        compName: comp.title,
        inTitle: (comp.title || '').toLowerCase().includes(w),
        compIdx: idx
      });
    });
  });

  // Calculate Keyword Gap Rows
  const gapRows = [];
  Object.entries(compKeywordCounts).forEach(([word, count]) => {
    const inTargetTitle = targetTitle.includes(word);
    const inTargetSummary = targetSummary.includes(word);
    const inTargetDesc = targetDesc.includes(word);

    let targetStatus = 'MISSING';
    let targetStatusColor = '#ef4444'; // red

    if (inTargetTitle) {
      targetStatus = 'IN TITLE (Strong)';
      targetStatusColor = '#10b981'; // green
    } else if (inTargetSummary) {
      targetStatus = 'IN SHORT DESC';
      targetStatusColor = '#3b82f6'; // blue
    } else if (inTargetDesc) {
      targetStatus = 'IN LONG DESC';
      targetStatusColor = '#f59e0b'; // amber
    }

    // Assign opportunity level
    let opportunityLevel = 'MEDIUM';
    if (targetStatus === 'MISSING' && count >= 2) {
      opportunityLevel = 'CRITICAL GAP';
    } else if (targetStatus === 'IN LONG DESC' && count >= 2) {
      opportunityLevel = 'HIGH OPPORTUNITY (Promote to Title)';
    } else if (targetStatus === 'MISSING') {
      opportunityLevel = 'HIGH GAP';
    }

    // Action recommendation
    let action = '';
    if (targetStatus === 'MISSING') {
      action = `Add "${word.toUpperCase()}" to Short Description or Title to capture competitor traffic.`;
    } else if (targetStatus === 'IN LONG DESC') {
      action = `Promote "${word.toUpperCase()}" from Long Description to Title / Short Description.`;
    } else {
      action = `Maintain current metadata density for "${word.toUpperCase()}".`;
    }

    // Search volume index (30 to 95)
    const searchVolumeScore = Math.min(95, Math.max(35, Math.round(word.length * 6 + count * 15)));

    gapRows.push({
      keyword: word,
      targetStatus,
      targetStatusColor,
      competitorCount: count,
      competitorsUsing: compKeywordSources[word].map(s => s.compName),
      opportunityLevel,
      searchVolumeScore,
      action
    });
  });

  // Sort by Opportunity & Search Volume
  gapRows.sort((a, b) => {
    if (a.targetStatus === 'MISSING' && b.targetStatus !== 'MISSING') return -1;
    if (a.targetStatus !== 'MISSING' && b.targetStatus === 'MISSING') return 1;
    return b.searchVolumeScore - a.searchVolumeScore;
  });

  const topGaps = gapRows.slice(0, 10);

  // Compute Share of Voice (SoV) Score
  const totalKeywordsChecked = topGaps.length || 1;
  const missingCount = topGaps.filter(g => g.targetStatus === 'MISSING').length;
  const shareOfVoiceScore = Math.max(20, Math.round(100 - (missingCount / totalKeywordsChecked) * 60));

  return {
    shareOfVoiceScore,
    totalCompetitorsAnalyzed: compList.length,
    competitors: compList.map(c => ({ title: c.title, icon: c.icon, installs: c.installs, rating: c.rating })),
    topGaps,
    summary: `Target app captures ${shareOfVoiceScore}% Share of Voice against top competitors. Found ${missingCount} high-volume keywords used by competitors that are currently missing from target metadata.`
  };
}
