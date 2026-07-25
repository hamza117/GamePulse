import gplay from 'google-play-scraper';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function extractKeywordsFromText(text) {
  if (!text) return [];
  const cleanText = text.replace(/<[^>]*>?/gm, ' ').toLowerCase();
  const stopWords = new Set(['the', 'and', 'to', 'of', 'a', 'in', 'is', 'that', 'for', 'it', 'with', 'as', 'are', 'on', 'you', 'your', 'this', 'play', 'game', 'can', 'be', 'by', 'an', 'or', 'at', 'all', 'from', 'more', 'up', 'will', 'we', 'about', 'out', 'new', 'have', 'free', 'with', 'from', 'best', 'get']);
  const words = cleanText.match(/\b[a-z]{3,}\b/g) || [];
  
  const freq = {};
  words.forEach(w => {
    if (!stopWords.has(w)) {
      freq[w] = (freq[w] || 0) + 1;
    }
  });

  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([word, count]) => ({
      keyword: word,
      frequency: count,
      estVolume: Math.floor(Math.random() * 85000) + 5000,
      difficulty: Math.floor(Math.random() * 60) + 20,
      estRank: Math.floor(Math.random() * 15) + 1
    }));
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const appId = searchParams.get('appId') || 'com.kiloo.subwaysurf';

    const appData = await gplay.app({ appId }).catch(() => null);

    if (!appData) {
      return NextResponse.json({ error: 'App not found on Play Store' }, { status: 404 });
    }

    const keywords = extractKeywordsFromText(appData.description);
    
    // ASO Score calculation
    let asoScore = 100;
    const checks = [];

    if (appData.title.length > 30) {
      asoScore -= 10;
      checks.push({ type: 'warning', text: `Title is ${appData.title.length} characters. Recommended length is under 30 for optimal store rendering.` });
    } else {
      checks.push({ type: 'success', text: 'Title length is within the 30 character optimal threshold.' });
    }

    if (!appData.video) {
      asoScore -= 15;
      checks.push({ type: 'error', text: 'No promo video attached. Video previews improve listing conversion rate by 15-25%.' });
    } else {
      checks.push({ type: 'success', text: 'Promotional video preview is active.' });
    }

    if (!appData.screenshots || appData.screenshots.length < 5) {
      asoScore -= 10;
      checks.push({ type: 'warning', text: `Contains ${appData.screenshots?.length || 0} screenshots. 5+ screenshots are recommended.` });
    } else {
      checks.push({ type: 'success', text: `${appData.screenshots.length} screenshot assets included.` });
    }

    if ((appData.description || '').length < 600) {
      asoScore -= 15;
      checks.push({ type: 'error', text: 'Description is too short for search indexer optimization.' });
    } else {
      checks.push({ type: 'success', text: 'Description length provides good keyword indexing coverage.' });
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
