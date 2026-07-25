import gplay from 'google-play-scraper';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
import { getSnapshot, getCollectionHistory } from '@/lib/db';
import { generateInsights } from '@/lib/insightsEngine';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const collectionParam = searchParams.get('collection') || 'TOP_FREE';
  const category = searchParams.get('category') || gplay.category.GAME;
  const num = searchParams.get('num') || 200;
  const targetDate = searchParams.get('date');
  const country = searchParams.get('country') || 'us';

  try {
    // If a specific historical date is requested, fetch from database
    if (targetDate) {
      const historicalData = getSnapshot(targetDate, collectionParam);
      if (historicalData) {
        return NextResponse.json(historicalData);
      }
      // If no data exists for that date, return empty array
      return NextResponse.json([]);
    }

    // Map Google Play Category ENUM to search keyword
    const categoryKeywords = {
      'GAME': 'games',
      'GAME_ACTION': 'action games',
      'GAME_ROLE_PLAYING': 'rpg games',
      'GAME_SIMULATION': 'simulation games',
      'GAME_SPORTS': 'sports games',
      'GAME_STRATEGY': 'strategy games',
      'GAME_TRIVIA': 'trivia games',
      'GAME_WORD': 'word games'
    };
    const catWord = categoryKeywords[category] || 'games';

    // Otherwise fetch live data
    let results;
    
    if (category === 'CUSTOM_ROBLOX') {
      results = await gplay.search({
        term: 'roblox obby sandbox tycoon multiplayer',
        num: parseInt(num),
        country: country
      });
    } else if (collectionParam === 'NEW_FREE') {
      results = await gplay.search({
        term: `new free ${catWord}`,
        num: parseInt(num),
        country: country
      });
    } else if (collectionParam === 'NEW_RELEASES') {
      // Run 3 different search queries in parallel to cast a massive net
      const [search1, search2, search3] = await Promise.all([
        gplay.search({ term: `new ${catWord} release 2026`, num: 60, country }),
        gplay.search({ term: `early access ${catWord}`, num: 60, country }),
        gplay.search({ term: `newly released ${catWord}`, num: 60, country })
      ]);
      
      // Combine and deduplicate
      const allResults = [...search1, ...search2, ...search3];
      const uniqueApps = Array.from(new Map(allResults.map(a => [a.appId, a])).values());
      
      // Fetch details for all to get exact release dates (limit to 120 max to prevent timeouts)
      const detailedApps = await Promise.all(
        uniqueApps.slice(0, 120).map(a => gplay.app({ appId: a.appId }).catch(() => null))
      );
      
      // Strict hard-filter: Drop anything older than 1.5 years (18 months)
      const eighteenMonthsAgo = new Date();
      eighteenMonthsAgo.setMonth(eighteenMonthsAgo.getMonth() - 18);

      const validApps = detailedApps.filter(a => {
        if (!a || !a.released) return false;
        const releaseDate = new Date(a.released);
        return releaseDate >= eighteenMonthsAgo;
      });

      // Sort by newest first
      validApps.sort((a, b) => new Date(b.released) - new Date(a.released));
      
      results = validApps;
    } else {
      const collectionMap = {
        'TOP_FREE': gplay.collection.TOP_FREE,
        'TOP_PAID': gplay.collection.TOP_PAID,
        'GROSSING': gplay.collection.GROSSING,
      };
      const collection = collectionMap[collectionParam] || gplay.collection.TOP_FREE;
      
      results = await gplay.list({
        collection: collection,
        category: category,
        num: parseInt(num),
        country: country
      });
      
      const historyMap = getCollectionHistory(collectionParam, 30);
      const enrichedResults = results.map((app, index) => generateInsights(app, index + 1, historyMap[app.appId]));
      return NextResponse.json(enrichedResults);
    }

    // For CUSTOM_ROBLOX and NEW_FREE we might not have reliable db history mapping by collection easily unless saved
    const enrichedResults = results.map((app, index) => generateInsights(app, index + 1));
    return NextResponse.json(enrichedResults);
  } catch (error) {
    console.error('Top charts error:', error);
    return NextResponse.json({ error: 'Failed to fetch top charts' }, { status: 500 });
  }
}
