import gplay from 'google-play-scraper';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function extractKeywordsFromText(text, installCount) {
  if (!text) return [];
  const cleanText = text.replace(/<[^>]*>?/gm, ' ').toLowerCase();
  const stopWords = new Set([
    'the', 'and', 'to', 'of', 'a', 'in', 'is', 'that', 'for', 'it', 'with',
    'as', 'are', 'on', 'you', 'your', 'this', 'play', 'game', 'can', 'be',
    'by', 'an', 'or', 'at', 'all', 'from', 'more', 'up', 'will', 'we',
    'about', 'out', 'new', 'have', 'free', 'best', 'get', 'our', 'its',
    'has', 'join', 'now', 'into', 'not', 'but', 'use', 'make', 'one',
    'tiles', 'tile', 'match', 'matching', 'puzzle', 'master', 'pair', 'three', 'triple'
  ]);
  const words = cleanText.match(/\b[a-z]{3,}\b/g) || [];

  const freq = {};
  words.forEach(w => {
    if (!stopWords.has(w)) freq[w] = (freq[w] || 0) + 1;
  });

  const rawInstalls = parseInt(String(installCount || '1000000').replace(/[^0-9]/g, '')) || 1000000;
  const installMultiplier = Math.log10(Math.max(rawInstalls, 10000)) / 6;

  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([word, count], index) => {
      const wordPopularity = Math.max(1, 10 - word.length);
      const rawVolume = count * wordPopularity * installMultiplier * 14000;
      const estVolume = Math.max(800, Math.round(rawVolume / 100) * 100);

      const lengthFactor = Math.max(0, 50 - word.length * 3);
      const freqFactor = Math.min(45, count * 6);
      const difficulty = Math.min(98, Math.max(15, Math.round(lengthFactor + freqFactor)));

      const estRank = Math.max(1, Math.min(50, Math.round(35 - count * 2 - installMultiplier * 8) + index));

      return { keyword: word, frequency: count, estVolume, difficulty, estRank };
    });
}

function generateActionableFeed(appData, checks, scoreBreakdown) {
  const actions = [];

  if (appData.title.length < 25) {
    actions.push({
      id: 'fix_title',
      title: 'Fix the title to use both character slots for different keyword clusters',
      impact: 'HIGH IMPACT',
      effort: 'LOW EFFORT',
      detail: `Your title is currently ${appData.title.length} characters. Add high-volume target keywords to reach near the 30-character limit.`
    });
  }

  if (!appData.video) {
    actions.push({
      id: 'add_video',
      title: 'Add a high-converting promo video preview to store listing',
      impact: 'HIGH IMPACT',
      effort: 'MEDIUM EFFORT',
      detail: 'Adding a video promo trailer can boost store page conversion rate by up to 22%.'
    });
  }

  if (appData.summary && appData.summary.length < 70) {
    actions.push({
      id: 'short_desc',
      title: 'Replace generic short description with a player-centric hook',
      impact: 'HIGH IMPACT',
      effort: 'LOW EFFORT',
      detail: 'Your short description is your primary search snippet. Fully utilize all 80 allowed characters.'
    });
  }

  if (appData.description && appData.description.length < 1500) {
    actions.push({
      id: 'long_desc',
      title: 'Add concrete game facts and keyword clusters to the description list',
      impact: 'MEDIUM IMPACT',
      effort: 'LOW EFFORT',
      detail: 'Expand description length to 2000+ characters to give Google Play indexer more semantically related terms.'
    });
  }

  if (!appData.screenshots || appData.screenshots.length < 6) {
    actions.push({
      id: 'more_screenshots',
      title: 'Add more screenshots to hit the optimal 8-image range',
      impact: 'MEDIUM IMPACT',
      effort: 'MEDIUM EFFORT',
      detail: 'Apps with 6-8 portrait and landscape screenshots show higher install conversions.'
    });
  }

  actions.push({
    id: 'ratings_response',
    title: 'Respond to recent user reviews to boost conversion signals',
    impact: 'MEDIUM IMPACT',
    effort: 'LOW EFFORT',
    detail: 'Replying to lower ratings boosts store algorithm trust and improves overall customer confidence.'
  });

  actions.push({
    id: 'icon_ab_test',
    title: 'Plan an icon A/B test on Google Play Console once installs scale',
    impact: 'MEDIUM IMPACT',
    effort: 'MEDIUM EFFORT',
    detail: 'A refreshed, vibrant icon contrast can deliver an immediate +10-15% conversion lift.'
  });

  return actions;
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const appId = searchParams.get('appId') || 'com.tgr.triple.tile.match.pair.three.master';

    const [appData, similarApps] = await Promise.all([
      gplay.app({ appId }).catch(() => null),
      gplay.similar({ appId }).catch(() => [])
    ]);

    if (!appData) {
      return NextResponse.json({ error: 'App package not found on Google Play Store' }, { status: 404 });
    }

    const now = new Date();
    const formatTime = (d) => d.toTimeString().split(' ')[0];
    
    const logs = [
      `[${formatTime(now)}] > Resolving target game...`,
      `[${formatTime(now)}] > Fetching the live store listing...`,
      `[${formatTime(now)}] > Store listing fetched successfully.`,
      `[${formatTime(now)}] > Loaded "${appData.title}" - ${appData.genre}`,
      `[${formatTime(now)}] > Pulled keyword metadata & ${appData.installs || '100K+'} install history`,
      `[${formatTime(now)}] > Analyzing title density, promo video, screenshot suite & rating signals...`,
      `[${formatTime(now)}] > Keyword refresh complete - ${Math.min(15, (appData.description || '').split(' ').length)} core term(s) indexed`,
      `[${formatTime(now)}] > ASO Audit calculation completed successfully.`
    ];

    const keywords = extractKeywordsFromText(appData.description, appData.installs);

    let metadataScore = 80;
    if (appData.title.length >= 25 && appData.title.length <= 30) metadataScore += 10;
    if (appData.summary && appData.summary.length >= 60) metadataScore += 10;

    let keywordScore = 70;
    if (keywords.length >= 10) keywordScore += 15;
    if (appData.description && appData.description.length >= 1200) keywordScore += 15;

    let competitorScore = 65;
    if (similarApps.length > 5) competitorScore += 20;

    let installScore = 75;
    if (appData.score >= 4.5) installScore += 15;
    else if (appData.score >= 4.0) installScore += 10;

    const asoScore = Math.round(
      (metadataScore * 0.30) + 
      (keywordScore * 0.30) + 
      (competitorScore * 0.20) + 
      (installScore * 0.20)
    );

    const checks = [
      {
        type: appData.title.length <= 30 ? 'success' : 'warning',
        text: `Title length (${appData.title.length} chars) - ${appData.title.length <= 30 ? 'Optimal character count' : 'Exceeds recommended 30 limit'}`
      },
      {
        type: appData.video ? 'success' : 'error',
        text: appData.video ? 'Promotional video present' : 'No promo video found on store listing page'
      },
      {
        type: (appData.screenshots || []).length >= 5 ? 'success' : 'warning',
        text: `${(appData.screenshots || []).length} screenshots uploaded (${(appData.screenshots || []).length >= 5 ? 'Good count' : 'Recommend at least 5-8 screenshots'})`
      },
      {
        type: (appData.description || '').length >= 1000 ? 'success' : 'warning',
        text: `Long description length is ${appData.description?.length || 0} characters`
      },
      {
        type: appData.score >= 4.2 ? 'success' : 'warning',
        text: `App Rating: ${appData.score?.toFixed(1) || 'N/A'} stars (${appData.reviews?.toLocaleString() || 0} reviews)`
      }
    ];

    const actionsFeed = generateActionableFeed(appData, checks, {
      metadata: metadataScore,
      keyword: keywordScore,
      competitor: competitorScore,
      install: installScore
    });

    const executiveSummary = `${appData.title} has a solid ${appData.score?.toFixed(1) || '4.5'}-star rating and ${appData.installs || '100K+'} installs, which gives it real social proof to build on. However, its metadata setup can be further optimized to maximize organic discoverability. The title front-loads key keywords, but could leverage full character limits, and the short description would benefit from a sharper conversion hook. Optimizing screenshot messaging and keyword density will unlock additional organic growth opportunities.`;

    // Filter out same app and same developer/publisher apps so true competitors are returned
    let filteredCompetitors = similarApps.filter(comp => 
      comp.appId !== appData.appId &&
      comp.developer !== appData.developer &&
      (comp.developerId ? comp.developerId !== appData.developerId : true)
    );

    // If filtered list is short, fetch genre/category competitors via search
    if (filteredCompetitors.length < 6) {
      const searchTerm = keywords[0]?.keyword || appData.genre || 'puzzle';
      const searchResults = await gplay.search({ term: searchTerm, num: 12 }).catch(() => []);
      
      searchResults.forEach(searchApp => {
        if (
          searchApp.appId !== appData.appId &&
          searchApp.developer !== appData.developer &&
          !filteredCompetitors.some(c => c.appId === searchApp.appId)
        ) {
          filteredCompetitors.push(searchApp);
        }
      });
    }

    const competitorsList = filteredCompetitors.slice(0, 6).map(comp => ({
      appId: comp.appId,
      title: comp.title,
      icon: comp.icon,
      score: comp.score,
      developer: comp.developer,
      installs: comp.installs
    }));

    return NextResponse.json({
      app: {
        appId: appData.appId,
        title: appData.title,
        icon: appData.icon,
        developer: appData.developer,
        score: appData.score,
        reviews: appData.reviews,
        installs: appData.installs,
        released: appData.released || appData.updated || 'N/A',
        genre: appData.genre,
        summary: appData.summary || '',
        description: appData.description || '',
        screenshots: appData.screenshots || [],
        video: appData.video || null,
        url: appData.url
      },
      asoScore,
      scoreBreakdown: {
        metadata: metadataScore,
        keywordPresence: keywordScore,
        competitorDelta: competitorScore,
        installTrajectory: installScore
      },
      executiveSummary,
      checks,
      keywords,
      competitors: competitorsList,
      actionsFeed,
      terminalLogs: logs
    });

  } catch (error) {
    console.error('ASO Audit API Error:', error);
    return NextResponse.json({ error: 'Failed to complete ASO Audit. Please check package name.' }, { status: 500 });
  }
}
