import gplay from 'google-play-scraper';
import { NextResponse } from 'next/server';

import { generateInsights } from '@/lib/insightsEngine';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const country = searchParams.get('country') || 'us';
  const num = parseInt(searchParams.get('num')) || 50;
  const collection = searchParams.get('collection') || 'NEW_FREE'; // Focus on new/trending by default
  const category = searchParams.get('category') || gplay.category.GAME;

    try {
    let results = [];
    if (category === 'CUSTOM_ROBLOX') {
      results = await gplay.search({ term: 'roblox obby sandbox tycoon multiplayer', num: num, country: country });
    } else if (collection === 'NEW_FREE') {
      results = await gplay.search({ term: 'new games', num: num, country: country });
    } else {
      results = await gplay.list({ collection: gplay.collection[collection] || gplay.collection.TOP_FREE, category: category, num: num, country: country });
    }

    // Process and Simulate Data for each game using the shared engine
    const enrichedGames = results.map((app, index) => generateInsights(app, index + 1));

    // Sort by trending score by default
    enrichedGames.sort((a, b) => b.insights.trendingScore - a.insights.trendingScore);

    return NextResponse.json(enrichedGames);
  } catch (error) {
    console.error('Insights fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch insights data' }, { status: 500 });
  }
}
