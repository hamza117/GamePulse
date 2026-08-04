import { detectOrientation } from './orientationDetector.js';

export function generateNewAsoCopy(scrapedData, metadataRes, keywordRes, competitorRes) {
  const currentTitle = scrapedData.title || '';
  const currentSummary = scrapedData.summary || '';
  const currentDesc = scrapedData.description || '';
  const genre = scrapedData.genre || 'Game';
  const rating = scrapedData.score ? scrapedData.score.toFixed(1) : '4.5';
  const installs = scrapedData.installs || '100,000+';

  // Detect orientation (Landscape 16:9 vs Portrait 9:16)
  const orientationData = detectOrientation(scrapedData);
  const isLandscape = orientationData.isLandscape;
  const ratioStr = orientationData.aspectRatio; // '16:9' or '9:16'
  const ratioText = isLandscape ? '16:9 landscape aspect ratio' : '9:16 portrait aspect ratio';
  const compositionText = isLandscape
    ? 'Widescreen 16:9 horizontal panoramic mobile game view, top/bottom caption bar tuned for landscape mobile gaming'
    : 'Vertical 9:16 mobile device frame, top header caption banner with high-contrast typography';

  const titleLower = currentTitle.toLowerCase();
  const summaryLower = currentSummary.toLowerCase();
  const descLower = currentDesc.toLowerCase();
  const fullText = `${titleLower} ${summaryLower} ${descLower}`;

  // 1. Dynamic Verb & Noun Extraction from actual listing text
  const possibleVerbs = [
    'dash', 'run', 'build', 'craft', 'match', 'solve', 'battle', 'shoot', 'drive',
    'race', 'escape', 'explore', 'merge', 'collect', 'cook', 'fight', 'jump',
    'dodge', 'survive', 'avoid', 'track', 'manage', 'organize', 'scan', 'design'
  ];
  const foundVerbs = possibleVerbs.filter(v => fullText.includes(v));
  const primaryVerb = foundVerbs[0] || (genre.includes('Puzzle') ? 'match' : genre.includes('Action') ? 'battle' : genre.includes('Strategy') ? 'build' : 'play');
  const secondaryVerb = foundVerbs[1] || (genre.includes('Puzzle') ? 'solve' : genre.includes('Action') ? 'conquer' : 'explore');

  const possibleNouns = [
    'tiles', 'candies', 'blocks', 'heroes', 'cars', 'monsters', 'levels', 'worlds',
    'trains', 'puzzles', 'zombies', 'kingdoms', 'rewards', 'dragons', 'clans',
    'recipes', 'games', 'apps', 'photos', 'tasks', 'habits', 'crypto', 'buddies'
  ];
  const foundNouns = possibleNouns.filter(n => fullText.includes(n));
  const primaryNoun = foundNouns[0] || (genre.includes('Puzzle') ? 'puzzles' : genre.includes('Action') ? 'enemies' : 'challenges');
  const secondaryNoun = foundNouns[1] || 'levels';

  // 2. Extract competitor missing keywords & high-volume search clusters
  const missingKeywords = [];
  if (competitorRes && competitorRes.competitors && competitorRes.competitors.length > 0) {
    const targetWords = new Set((currentTitle.toLowerCase().match(/\b[a-z]{3,}\b/g) || []));
    const compWordCounts = {};
    competitorRes.competitors.forEach(c => {
      const words = new Set(((c.title || '').toLowerCase().match(/\b[a-z]{3,}\b/g) || []));
      words.forEach(w => { compWordCounts[w] = (compWordCounts[w] || 0) + 1; });
    });
    Object.entries(compWordCounts)
      .filter(([w, count]) => count >= 2 && !targetWords.has(w) && !['game','app','free','3d','2024','2025','2026','android'].includes(w))
      .sort((a, b) => b[1] - a[1])
      .forEach(([w]) => missingKeywords.push(w));
  }

  const primaryKeyword = missingKeywords[0] ? missingKeywords[0].toUpperCase() : primaryNoun.toUpperCase();
  const secondaryKeyword = missingKeywords[1] ? missingKeywords[1].toUpperCase() : primaryVerb.toUpperCase();

  // 3. Senior Title Optimization Strategy (Target: 28–30 Chars out of 30)
  let cleanBrandName = currentTitle.split(/[:\-\|]/)[0].trim();
  const titleWords = cleanBrandName.split(/\s+/);
  if (cleanBrandName.length > 18 && titleWords.length > 2) {
    cleanBrandName = titleWords.slice(0, 2).join(' ');
  }

  const kw1 = primaryKeyword.toUpperCase();
  const kw2 = secondaryKeyword.toUpperCase();

  // Primary Variant: Brand + Front-Loaded Target Keyword (Target 27-30 chars)
  let proposedTitleMain = `${cleanBrandName}: ${kw1} 3D`.trim();
  if (proposedTitleMain.length > 30 || proposedTitleMain.toLowerCase() === currentTitle.toLowerCase()) {
    proposedTitleMain = `${cleanBrandName}: ${kw1} ${kw2}`.trim();
  }
  if (proposedTitleMain.length > 30) {
    proposedTitleMain = `${cleanBrandName} ${kw1} Game`.trim();
  }
  if (proposedTitleMain.length > 30) {
    proposedTitleMain = `${cleanBrandName}: ${kw1}`.trim();
  }
  if (proposedTitleMain.length > 30) {
    proposedTitleMain = `${cleanBrandName.slice(0, 18)}: ${kw1}`.slice(0, 30);
  }

  // Ensure proposedTitleMain is never identical to currentTitle
  if (proposedTitleMain.toLowerCase() === currentTitle.toLowerCase()) {
    if (currentTitle.length <= 26) {
      proposedTitleMain = `${currentTitle} 3D`;
    } else {
      proposedTitleMain = `${cleanBrandName}: ${kw1} 3D`.slice(0, 30);
    }
  }

  // Alt Variant 1: Keyword-First Structure
  let proposedTitleAlt1 = `${kw1} ${cleanBrandName} 3D`.slice(0, 30);
  if (proposedTitleAlt1.toLowerCase() === currentTitle.toLowerCase()) {
    proposedTitleAlt1 = `${kw1} ${kw2}: ${cleanBrandName}`.slice(0, 30);
  }

  // Alt Variant 2: Action / Genre Hook Structure
  let proposedTitleAlt2 = `${cleanBrandName} - ${genre} ${kw1}`.slice(0, 30);
  if (proposedTitleAlt2.toLowerCase() === currentTitle.toLowerCase()) {
    proposedTitleAlt2 = `${cleanBrandName}: ${genre} Master`.slice(0, 30);
  }

  const titleRationale = `Front-loaded target keyword "${kw1}" with brand anchor "${cleanBrandName}" (${proposedTitleMain.length}/30 chars). Maximizes Google Play indexing weight vs original title.`;

  // 4. Senior Short Description Strategy (Target: 75–80 Chars out of 80)
  const capVerb = primaryVerb.charAt(0).toUpperCase() + primaryVerb.slice(1);

  let proposedShortDesc1 = `⚡ ${capVerb} ${primaryNoun}, ${secondaryVerb} fun ${genre.toLowerCase()} levels & win rewards! Play free today.`;
  if (proposedShortDesc1.length > 80) {
    proposedShortDesc1 = `⚡ ${capVerb} ${primaryNoun} & conquer exciting ${genre.toLowerCase()} levels! Play free now.`;
  }
  if (proposedShortDesc1.length < 72 && proposedShortDesc1.length <= 70) {
    proposedShortDesc1 = `⚡ ${capVerb} ${primaryNoun}, ${secondaryVerb} 1,000+ ${genre.toLowerCase()} levels & unlock rewards! Play free.`;
  }
  if (proposedShortDesc1.length > 80) proposedShortDesc1 = proposedShortDesc1.slice(0, 77) + '...';

  let proposedShortDesc2 = `🔥 Master 1,000+ ${genre.toLowerCase()} challenges! ${capVerb} ${primaryNoun} & play 100% offline.`;
  if (proposedShortDesc2.length > 80) {
    proposedShortDesc2 = `🔥 Enjoy 1,000+ ${genre.toLowerCase()} levels! ${capVerb} ${primaryNoun} & play offline.`;
  }

  let proposedShortDesc3 = `🏆 Join ${installs} players! ${capVerb} ${primaryNoun} in the #1 ${genre.toLowerCase()} game. Download!`;
  if (proposedShortDesc3.length > 80) {
    proposedShortDesc3 = `🏆 Join ${installs} players! ${capVerb} ${primaryNoun} in this top ${genre.toLowerCase()} game!`;
  }

  // 5. Senior 4,000-Character Full Description Copywriting Engine
  const titleCaps = proposedTitleMain.toUpperCase();
  const genreCaps = genre.toUpperCase();

  const longDescAboveTheFold = `🚀 WELCOME TO ${titleCaps} — THE ULTIMATE ${genreCaps} EXPERIENCE!

${currentSummary ? `"${currentSummary}"` : `Are you ready for the most thrilling ${genre.toLowerCase()} adventure on mobile? Join millions of players worldwide as you ${primaryVerb} ${primaryNoun}, conquer challenging levels, and master epic strategies!`}`;

  const featurePillars = [
    `⚡ HIGH-IMPACT ${genreCaps} GAMEPLAY: ${capVerb} through dynamic ${secondaryNoun} designed to test your skills and strategy.`,
    `🔥 STRATEGIC ${primaryKeyword} MECHANICS: Combine unique power-ups, trigger explosive combos, and dominate every stage.`,
    `🏆 1,000+ HANDCRAFTED LEVELS: Explore vast worlds packed with increasing difficulty, secret bonuses, and daily challenges.`,
    `📶 100% OFFLINE PLAY: No Wi-Fi or cellular data required! Enjoy full uninterrupted gameplay wherever you go.`,
    `🎨 STUNNING HD VISUALS & AUDIO: Polished 3D graphics, fluid animations, immersive sound effects, and low battery consumption.`,
    `🎁 DAILY REWARDS & REWARD CHESTS: Log in daily to claim free boosters, rare skins, and exclusive seasonal items.`,
    `👥 GLOBAL LEADERBOARDS & EVENTS: Compete against friends and top players worldwide to claim the #1 ranking.`
  ];

  const howToPlaySteps = [
    `1. Launch ${proposedTitleMain} and select your desired game mode.`,
    `2. Tap, swipe, and use intuitive touch controls to ${primaryVerb} ${primaryNoun}.`,
    `3. Complete level objectives before time or moves run out to earn 3 stars.`,
    `4. Activate powerful boosters and special items to breeze through tough boss levels.`,
    `5. Collect daily rewards, upgrade your gear, and top the global leaderboards!`
  ];

  const socialProofCallout = `⭐ WHY MILLIONS CHOOSE ${titleCaps}:
"Rated ★${rating} by over ${installs} active players worldwide! Praised for smooth controls, rich content, and addicting gameplay."`;

  const keywordClusters = `🔍 SEARCH KEYWORDS & TOPIC CLUSTERS:
Whether you are searching for ${genre.toLowerCase()} games, ${primaryVerb} ${primaryNoun} puzzles, offline action games, brain training challenges, or casual mobile fun, ${proposedTitleMain} delivers top-tier entertainment for all ages!`;

  const technicalSpecs = `💻 TECHNICAL EXCELLENCE & ACCESSIBILITY:
• Lightweight download size & fast loading times
• Optimized for all Android phones and tablets
• Low battery usage & offline data protection
• Regular content updates with new levels & events`;

  const closingCTA = `📥 Ready to ${primaryVerb} your way to victory? Download ${proposedTitleMain} for FREE now and start your journey today!`;

  const proposedLongDescFull = [
    longDescAboveTheFold,
    ``,
    `🌟 KEY GAME FEATURES:`,
    ...featurePillars.map(f => `• ${f}`),
    ``,
    socialProofCallout,
    ``,
    `🎮 HOW TO PLAY & WIN:`,
    ...howToPlaySteps,
    ``,
    technicalSpecs,
    ``,
    keywordClusters,
    ``,
    closingCTA
  ].join('\n');

  // 6. Senior Screenshot Directives & High-Conversion AI Image Prompts (Midjourney / Flux / DALL-E)
  const screenshotHeadlines = [
    {
      index: 1,
      headline: `${primaryVerb.toUpperCase()} & ${secondaryVerb.toUpperCase()}!`,
      subhead: `Experience high-impact ${genre.toLowerCase()} action`,
      aiPrompt: `Professional App Store promo screenshot mockup for top-trending ${genre} game titled "${currentTitle}". ${compositionText}. High-impact 3D hero shot featuring main character in dynamic ${primaryVerb} action pose surrounded by ${primaryNoun}. Sleek, high-contrast caption banner displaying "${primaryVerb.toUpperCase()} & ${secondaryVerb.toUpperCase()}!". Vibrant particle light effects, crisp UI HUD overlay, Octane 3D Render, Unreal Engine 5 aesthetic, ${ratioText}, ultra-detailed ASO store graphic.`
    },
    {
      index: 2,
      headline: `1,000+ FUN ${secondaryNoun.toUpperCase()}!`,
      subhead: `Explore vast handcrafted worlds & challenges`,
      aiPrompt: `Google Play Store visual screenshot for "${currentTitle}" showing 3D level progression map UI. ${compositionText}. Isometric winding road map with unlocked level nodes, glowing 3-star icons, and reward chests. Caption banner with vibrant gold-to-orange gradient displaying "1,000+ FUN ${secondaryNoun.toUpperCase()}!". Clean glossy mobile UI, bright colorful aesthetic, high conversion store graphic, ${ratioText}.`
    },
    {
      index: 3,
      headline: `UNLEASH POWERFUL BOOSTERS!`,
      subhead: `Trigger explosive combos & clear hard stages`,
      aiPrompt: `Action screenshot mockup for "${currentTitle}" capturing a dramatic combo explosion move. ${compositionText}. Bursting glowing power-up items, shockwave light rays, and motion blur effects. Upper caption banner in neon cyan and white reading "UNLEASH POWERFUL BOOSTERS!". Cinematic camera angle, rich saturated color grading, premium 3D graphics, ${ratioText}.`
    },
    {
      index: 4,
      headline: `PLAY 100% OFFLINE!`,
      subhead: `No Wi-Fi needed — enjoy anywhere, anytime`,
      aiPrompt: `High-conversion App Store promo screenshot for "${currentTitle}" highlighting offline play capabilities. ${compositionText}. Close-up action scene displaying core ${primaryNoun} mechanics with a prominent stylish "NO WI-FI NEEDED" badge in corner. Caption banner reading "PLAY 100% OFFLINE!". High clarity typography, polished dark mode UI, vivid rim lighting, ${ratioText}.`
    },
    {
      index: 5,
      headline: `CLAIM DAILY REWARDS!`,
      subhead: `Unlock rare chests, free boosters & skins`,
      aiPrompt: `App Store screenshot mockup for "${currentTitle}" depicting a daily reward chest opening sequence. ${compositionText}. Radiating golden light beams, falling coins, gems, and rare item cards hovering in 3D. Caption banner displaying "CLAIM DAILY REWARDS!". Glossy UI elements, high contrast, festive particle effects, ${ratioText}.`
    },
    {
      index: 6,
      headline: `TOP THE GLOBAL LEADERBOARD!`,
      subhead: `Compete with players worldwide for rank #1`,
      aiPrompt: `Victory and leaderboard screen promo graphic for "${currentTitle}". ${compositionText}. Golden trophy hero icon surrounded by top 3 player rank badges and victory confetti. Caption banner displaying "TOP THE GLOBAL LEADERBOARD!". Glossy UI finish, celebratory lighting, premium 3D mobile game marketing screenshot, ${ratioText}.`
    }
  ];

  const visualDirectives = {
    detectedOrientation: orientationData,
    iconStrategy: {
      recommendation: `High-Contrast 3/4 Framing Icon Test`,
      details: `Use a high-contrast background (vibrant deep purple or dark gold) featuring a prominent 3D hero element representing ${primaryNoun} with a clean 3/4 angled perspective. Add a subtle "NEW" or "3D" badge overlay in the top-right corner to boost search click-through rate (CTR).`
    },
    screenshotHeadlines
  };

  // 7. Play Console A/B Experiment Roadmap
  const abExperiments = [
    {
      id: 'exp_short_desc',
      name: 'Short Description Conversion Hook Experiment',
      type: 'Text Experiment',
      hypothesis: `Testing a front-loaded action verb snippet ("⚡ ${proposedShortDesc1.slice(2, 40)}...") vs current short description will increase store page visit-to-install conversion (CBR) by +8% to +16%.`,
      control: currentSummary,
      variant: proposedShortDesc1,
      metric: 'Store Listing Conversion Rate (CBR)'
    },
    {
      id: 'exp_title_keyword',
      name: 'Title Keyword Front-Loading Experiment',
      type: 'Title Experiment',
      hypothesis: `Testing front-loaded primary keyword "${primaryKeyword}" in title ("${proposedTitleMain}") vs current title ("${currentTitle}") will boost search result click-through rate (CTR) and search keyword ranking by +10% to +18%.`,
      control: currentTitle,
      variant: proposedTitleMain,
      metric: 'Search Result CTR & Keyword Rank'
    },
    {
      id: 'exp_icon_creative',
      name: 'Icon Background Color Contrast Experiment',
      type: 'Graphic Experiment',
      hypothesis: `Testing a high-contrast background with hero ${primaryNoun} framing vs dark background will boost search result click-through rate (CTR) by +5% to +14%.`,
      metric: 'Search Result Click-Through Rate (CTR)'
    }
  ];

  return {
    proposedTitle: {
      text: proposedTitleMain,
      altText: proposedTitleAlt1,
      altText2: proposedTitleAlt2,
      charCount: proposedTitleMain.length,
      maxAllowed: 30,
      improvement: titleRationale
    },
    proposedShortDescription: {
      text: proposedShortDesc1,
      altText: proposedShortDesc2,
      altText2: proposedShortDesc3,
      charCount: proposedShortDesc1.length,
      maxAllowed: 80,
      improvement: `Front-loaded high-intent action hook with urgency emoji & CTA (${proposedShortDesc1.length}/80 chars - 100% Google Play algorithm optimization).`
    },
    proposedLongDescription: {
      text: proposedLongDescFull,
      charCount: proposedLongDescFull.length,
      maxAllowed: 4000,
      improvement: `Structured with above-the-fold hook, 7 emoji feature pillars, step-by-step how-to-play guide, social proof callout, technical accessibility, and NLP search keyword clusters (${proposedLongDescFull.length}/4000 chars).`
    },
    targetedKeywords: missingKeywords.slice(0, 8),
    visualDirectives,
    abExperiments
  };
}
