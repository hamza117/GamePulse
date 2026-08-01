/**
 * Optimized Copywriting & New ASO Copy Engine
 * Generates data-backed proposed Title, Short Description, and Long Description
 * based on identified keyword gaps and competitor benchmarks.
 */

export function generateNewAsoCopy(scrapedData, metadataRes, keywordRes, competitorRes) {
  const currentTitle = scrapedData.title || '';
  const currentSummary = scrapedData.summary || '';
  const currentDesc = scrapedData.description || '';
  const genre = scrapedData.genre || 'Game';

  // 1. Identify primary missing keywords from top competitors
  const missingKeywords = [];
  if (competitorRes.competitors && competitorRes.competitors.length > 0) {
    const targetWords = new Set((currentTitle.toLowerCase().match(/\b[a-z]{3,}\b/g) || []));
    const compWordCounts = {};
    competitorRes.competitors.forEach(c => {
      const words = new Set(((c.title || '').toLowerCase().match(/\b[a-z]{3,}\b/g) || []));
      words.forEach(w => { compWordCounts[w] = (compWordCounts[w] || 0) + 1; });
    });
    Object.entries(compWordCounts)
      .filter(([w, count]) => count >= 2 && !targetWords.has(w) && !['game','app','free','3d','2024','2025','2026'].includes(w))
      .sort((a, b) => b[1] - a[1])
      .forEach(([w]) => missingKeywords.push(w));
  }

  const primaryKeyword = missingKeywords[0] ? missingKeywords[0].toUpperCase() : 'PUZZLE';
  const secondaryKeyword = missingKeywords[1] ? missingKeywords[1] : 'challenge';

  // 2. Generate Proposed Optimized Title (Target 28–30 chars)
  let proposedTitle = currentTitle;
  if (currentTitle.length < 25) {
    if (missingKeywords.length > 0) {
      const addition = `: ${missingKeywords[0].toUpperCase()}`;
      if ((currentTitle + addition).length <= 30) {
        proposedTitle = currentTitle + addition;
      } else {
        proposedTitle = `${currentTitle.slice(0, 30 - addition.length)}${addition}`;
      }
    } else {
      const addition = ` ${genre}`;
      proposedTitle = (currentTitle + addition).slice(0, 30);
    }
  }

  // 3. Generate Proposed Short Description (Target 70–80 chars)
  let proposedShortDesc = currentSummary;
  if (currentSummary.length < 50 || missingKeywords.length > 0) {
    proposedShortDesc = `Experience the ultimate ${genre.toLowerCase()} ${secondaryKeyword}. ${currentSummary.slice(0, 45).trim()} - play now!`;
    if (proposedShortDesc.length > 80) {
      proposedShortDesc = proposedShortDesc.slice(0, 77) + '...';
    }
  }

  // 4. Generate Proposed Full Description Bulleted Sections
  const bulletFeatures = [
    `🔥 Action-Packed ${genre} Gameplay: Immerse yourself in challenging levels.`,
    `💡 Strategic ${primaryKeyword.toLowerCase()} mechanics designed for all skill levels.`,
    `🏆 Compete & Rank: Track your high scores and unlock exclusive rewards.`,
    `🌐 Offline Mode Available: Play anytime, anywhere without an internet connection.`,
    `✨ Smooth Controls & High-Quality Visuals: Optimized for top performance on all Android devices.`
  ];

  const proposedLongDesc = [
    `WELCOME TO ${proposedTitle.toUpperCase()}`,
    ``,
    `${currentSummary || `Are you ready for the most exciting ${genre.toLowerCase()} adventure on mobile?`}`,
    ``,
    `🎮 KEY FEATURES:`,
    ...bulletFeatures.map(b => `• ${b}`),
    ``,
    `🌟 WHY PLAY ${currentTitle.toUpperCase()}?`,
    `Designed with intuitive controls, rich audio effects, and regular content updates. Join thousands of players worldwide!`,
    ``,
    `📥 Download ${proposedTitle} for free today and test your skills!`
  ].join('\n');

  return {
    proposedTitle: {
      text: proposedTitle,
      charCount: proposedTitle.length,
      maxAllowed: 30,
      improvement: `Added target keyword "${primaryKeyword}" (expanded from ${currentTitle.length} to ${proposedTitle.length} chars).`
    },
    proposedShortDescription: {
      text: proposedShortDesc,
      charCount: proposedShortDesc.length,
      maxAllowed: 80,
      improvement: `Expanded short description hook to ${proposedShortDesc.length} characters with call-to-action.`
    },
    proposedLongDescription: {
      text: proposedLongDesc,
      charCount: proposedLongDesc.length,
      maxAllowed: 4000,
      improvement: `Structured into feature bullet points with clear value proposition and keyword optimization.`
    },
    targetedKeywords: missingKeywords.slice(0, 5)
  };
}
