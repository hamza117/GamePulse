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
  ]);
  const words = cleanText.match(/\b[a-z]{3,}\b/g) || [];

  const freq = {};
  words.forEach(w => {
    if (!stopWords.has(w)) freq[w] = (freq[w] || 0) + 1;
  });

  // log-scale install multiplier: 1M installs → ~1.0, 1B → ~1.5
  const rawInstalls = parseInt(String(installCount || '1000000').replace(/[^0-9]/g, '')) || 1000000;
  const installMultiplier = Math.log10(Math.max(rawInstalls, 10000)) / 6;

  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([word, count], index) => {
      const wordPopularity = Math.max(1, 10 - word.length);
      const rawVolume = count * wordPopularity * installMultiplier * 15000;
      const estVolume = Math.max(500, Math.round(rawVolume / 100) * 100);

      const lengthFactor = Math.max(0, 55 - word.length * 4);
      const freqFactor = Math.min(45, count * 5);
      const difficulty = Math.min(100, Math.round(lengthFactor + freqFactor));

      const estRank = Math.max(1, Math.min(50, Math.round(40 - count * 2 - installMultiplier * 10) + index));

      return { keyword: word, frequency: count, estVolume, difficulty, estRank };
    });
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const appId = searchParams.get('appId') || 'com.kiloo.subwaysurf';

    const appData = await gplay.app({ appId }).catch(() => null);

    if (!appData) {
      return NextResponse.json({ error: 'App not found on Play Store' }, { status: 404 });
    }

    const keywords = extractKeywordsFromText(appData.description, appData.installs);
    
    // ASO Score calculation
    let asoScore = 100;
    const checks = [];

    if (appData.title.length > 30) {
      asoScore -= 10;
      checks.push({ type: 'warning', text: `Title is ${appData.title.length} characters long. Google truncates titles after 30 characters in search results.` });
    } else {
      checks.push({ type: 'success', text: 'Title length is within the 30 character optimal threshold for maximum visibility.' });
    }

    if (!appData.video) {
      asoScore -= 15;
      checks.push({ type: 'error', text: 'Missing promo video. Implementing a high-quality video preview can increase store conversion rates by up to 25%.' });
    } else {
      checks.push({ type: 'success', text: 'Promotional video is present, aiding in user acquisition and engagement.' });
    }

    if (!appData.screenshots || appData.screenshots.length < 5) {
      asoScore -= 10;
      checks.push({ type: 'warning', text: `Only ${appData.screenshots?.length || 0} screenshots found. We recommend 5+ screenshots including horizontal and vertical orientations.` });
    } else {
      checks.push({ type: 'success', text: `${appData.screenshots.length} screenshots detected, providing a comprehensive visual overview.` });
    }

    if ((appData.description || '').length < 600) {
      asoScore -= 15;
      checks.push({ type: 'error', text: 'Description is under 600 characters. Longer, keyword-rich descriptions are crucial for Google Play indexing and search discovery.' });
    } else {
      checks.push({ type: 'success', text: 'Description length is sufficient for search engine crawler indexing.' });
    }

    if (appData.score < 4.0) {
      asoScore -= 10;
      checks.push({ type: 'warning', text: `App rating is ${appData.score}. A rating below 4.0 significantly impacts organic ranking and install conversion.` });
    } else {
      checks.push({ type: 'success', text: 'App rating is strong, positively influencing organic store ranking.' });
    }

    return NextResponse.json({
      app: {
        appId: appData.appId,
        title: appData.title,
        icon: appData.icon,
        developer: appData.developer,
        score: appData.score,
        installs: appData.installs,
        genre: appData.genre
      },
      asoScore: Math.max(0, asoScore),
      checks,
      keywords
    });
  } catch (error) {
    console.error('ASO API Error:', error);
    return NextResponse.json({ error: 'Failed to generate ASO intelligence' }, { status: 500 });
  }
}
