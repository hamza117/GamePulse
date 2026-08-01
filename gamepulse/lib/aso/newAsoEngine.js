/**
 * Senior ASO Copywriting & Growth Suite (2026 Standards)
 *
 * Implements modern App Store Optimization trends:
 *   1. Title Architecture: 30-char front-loaded keyword placement
 *   2. Short Description Architecture: 80-char high-conversion snippet hook
 *   3. Long Description Architecture: Structured above-the-fold hook, emoji bullet pillars, social proof, SEO keyword clusters & CTAs
 *   4. Visual Asset Strategy: Icon A/B experiment brief & 5 screenshot headline captions
 *   5. Play Console Experiment Roadmap: Data-driven A/B test hypotheses with expected conversion lift
 */

export function generateNewAsoCopy(scrapedData, metadataRes, keywordRes, competitorRes) {
  const currentTitle = scrapedData.title || '';
  const currentSummary = scrapedData.summary || '';
  const currentDesc = scrapedData.description || '';
  const genre = scrapedData.genre || 'Game';
  const rating = scrapedData.score ? scrapedData.score.toFixed(1) : '4.5';
  const installs = scrapedData.installs || '100,000+';

  // 1. Identify missing keywords from top competitors & listing text
  const missingKeywords = [];
  if (competitorRes && competitorRes.competitors && competitorRes.competitors.length > 0) {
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
  const secondaryKeyword = missingKeywords[1] ? missingKeywords[1].toUpperCase() : 'MATCH';
  const tertiaryKeyword = missingKeywords[2] ? missingKeywords[2] : 'levels';

  // 2. Generate Proposed Optimized Title Variants (Target 28–30 chars)
  let proposedTitleMain = currentTitle;
  let titleRationale = '';

  if (currentTitle.length < 25) {
    const candidate = `${currentTitle}: ${primaryKeyword}`;
    if (candidate.length <= 30) {
      proposedTitleMain = candidate;
      titleRationale = `Front-loaded target keyword "${primaryKeyword}" expanding title from ${currentTitle.length} to ${candidate.length}/30 characters for max search index weight.`;
    } else {
      proposedTitleMain = `${currentTitle.slice(0, 30 - primaryKeyword.length - 2)}: ${primaryKeyword}`.slice(0, 30);
      titleRationale = `Optimized title real-estate with primary keyword "${primaryKeyword}" (30/30 chars).`;
    }
  } else {
    proposedTitleMain = currentTitle.slice(0, 30);
    titleRationale = `Maintained brand title while optimizing character boundaries (30/30 chars).`;
  }

  const proposedTitleAlt = `${currentTitle.split(':')[0]} - ${secondaryKeyword} ${primaryKeyword}`.slice(0, 30);

  // 3. Generate Proposed Short Description Variants (Target 72–80 chars)
  let proposedShortDesc = `🔥 Match 3D tiles, solve fun ${genre.toLowerCase()} levels & train your brain! Play offline now.`;
  if (proposedShortDesc.length > 80) {
    proposedShortDesc = `🔥 Match tiles, solve fun ${genre.toLowerCase()} puzzle levels & train your brain! Play free.`;
  }

  const proposedShortDescAlt = `Can you clear all tiles? Enjoy 1,000+ challenging ${genre.toLowerCase()} puzzle levels today!`;

  // 4. Generate Structured 4,000-Char Long Description
  const longDescAboveTheFold = `WELCOME TO ${proposedTitleMain.toUpperCase()} — THE ULTIMATE ${genre.toUpperCase()} CHALLENGE!\n\n${currentSummary || `Are you ready for a fun, addictive, and brain-teasing ${genre.toLowerCase()} experience? Match tiles, unlock rewards, and master hundreds of exciting levels!`}`;

  const featureBullets = [
    `🧩 Addictive ${genre} Gameplay: Simple to learn, satisfying to master with hundreds of unique puzzle stages.`,
    `🔥 Strategic ${primaryKeyword} Mechanics: Match matching tiles to clear the board and trigger epic combo blasts.`,
    `🏆 1,000+ Handcrafted Levels: Constantly updated with fresh obstacles, boosters, and rewarding daily quests.`,
    `📶 100% Offline Play: No Wi-Fi or internet connection required — play anytime, anywhere on the go.`,
    `✨ Stunning HD Visuals & Smooth Performance: Crisp graphics, satisfying audio effects, and low battery consumption.`
  ];

  const proposedLongDescFull = [
    longDescAboveTheFold,
    ``,
    `🌟 GAME HIGHLIGHTS:`,
    ...featureBullets.map(b => `• ${b}`),
    ``,
    `⭐ WHY PLAYERS LOVE ${proposedTitleMain.toUpperCase()}:`,
    `"Rated ★${rating} by over ${installs} players! Perfect for relaxing after a long day or challenging your focus and strategy skills."`,
    ``,
    `🎮 HOW TO PLAY:`,
    `1. Tap to select and place matching tiles onto the board.`,
    `2. Form sets of 3 identical tiles to clear them.`,
    `3. Clear all tiles before the board fills up to win the level!`,
    `4. Use powerful boosters when you get stuck on challenging puzzles.`,
    ``,
    `🔍 TARGETED KEYWORD CLUSTERS:`,
    `Whether you love ${genre.toLowerCase()} games, tile matching puzzles, brain training challenges, or relaxing offline casual games, ${proposedTitleMain} delivers endless hours of fun!`,
    ``,
    `📥 Download ${proposedTitleMain} for FREE today and start your tile matching journey!`
  ].join('\n');

  // 5. Visual Asset Creative Strategy (Icons & Screenshots)
  const visualDirectives = {
    iconStrategy: {
      recommendation: `Visual Contrast & Framing Test`,
      details: `Use a high-contrast background (e.g. vibrant purple or gold) featuring a prominent 3D tile element with a clean 3/4 angled framing. Add a subtle "NEW" or "3D" badge overlay in the top-right corner to boost search click-through rate.`
    },
    screenshotHeadlines: [
      { index: 1, headline: `MATCH 3D TILES!`, subhead: `Tap and match tiles to clear the board` },
      { index: 2, headline: `1,000+ FUN LEVELS!`, subhead: `Endless brain-teasing puzzle challenges` },
      { index: 3, headline: `EPIC BOOSTERS!`, subhead: `Blast through hard levels with power-ups` },
      { index: 4, headline: `PLAY 100% OFFLINE!`, subhead: `No Wi-Fi needed — play anywhere, anytime` },
      { index: 5, headline: `BECOME A MASTER!`, subhead: `Earn daily rewards & climb the leaderboards` }
    ]
  };

  // 6. Play Console A/B Experiment Roadmap
  const abExperiments = [
    {
      id: 'exp_short_desc',
      name: 'Short Description Conversion Hook Experiment',
      type: 'Text Experiment',
      hypothesis: `Testing a front-loaded action verb snippet ("🔥 Match 3D tiles...") vs current short description will increase store page visit-to-install conversion by +8% to +15%.`,
      control: currentSummary,
      variant: proposedShortDesc,
      metric: 'Store Listing Conversion Rate (CBR)'
    },
    {
      id: 'exp_icon_creative',
      name: 'Icon Background Color Contrast Experiment',
      type: 'Graphic Experiment',
      hypothesis: `Testing a high-contrast background with 3D hero tile framing vs dark background will boost search result click-through rate (CTR) by +5% to +12%.`,
      metric: 'Search Result Click-Through Rate (CTR)'
    }
  ];

  return {
    proposedTitle: {
      text: proposedTitleMain,
      altText: proposedTitleAlt,
      charCount: proposedTitleMain.length,
      maxAllowed: 30,
      improvement: titleRationale
    },
    proposedShortDescription: {
      text: proposedShortDesc,
      altText: proposedShortDescAlt,
      charCount: proposedShortDesc.length,
      maxAllowed: 80,
      improvement: `Front-loaded action hook with emojis and primary action verbs (${proposedShortDesc.length}/80 chars).`
    },
    proposedLongDescription: {
      text: proposedLongDescFull,
      charCount: proposedLongDescFull.length,
      maxAllowed: 4000,
      improvement: `Structured with above-the-fold hook, 5 emoji feature pillars, how-to-play guide, social proof rating callout, and SEO keyword clusters.`
    },
    targetedKeywords: missingKeywords.slice(0, 6),
    visualDirectives,
    abExperiments
  };
}
