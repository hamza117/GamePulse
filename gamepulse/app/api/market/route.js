const gplay = require('google-play-scraper').default || require('google-play-scraper');
import { NextResponse } from 'next/server';
import { generateInsights } from '@/lib/insightsEngine';
import { isItemAGame } from '@/lib/categoryHelper';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get('category') || gplay.category.GAME;
  const collection = searchParams.get('collection') || 'TOP_FREE';
  const country = searchParams.get('country') || 'us';

  try {
    let results = [];
    if (category === 'CUSTOM_ROBLOX') {
      results = await gplay.search({ term: 'roblox obby sandbox tycoon multiplayer', num: 200, country });
    } else if (collection === 'NEW_FREE') {
      results = await gplay.search({ term: 'new games', num: 200, country });
    } else {
      results = await gplay.list({ 
        collection: gplay.collection[collection] || gplay.collection.TOP_FREE, 
        category: category === 'ALL' ? undefined : category, 
        num: 200, 
        country 
      });
    }

    // Inject category hint since gplay.list/search doesn't return genreId
    results.forEach(app => {
      if (!app.genreId) {
        if (category && category !== 'ALL' && category !== 'CUSTOM_ROBLOX') {
          app.genreId = category;
        } else {
          app.genreId = 'GAME'; // Default hint for CUSTOM_ROBLOX or NEW_FREE queries
        }
      }
    });

    // STRICT FILTER: Remove any non-games that Google Play search might return
    results = results.filter(app => isItemAGame(app));

    const enrichedApps = results.map((app, index) => generateInsights(app, index + 1));

    // Aggregate Market Intelligence
    let totalRevenue = 0;
    let totalDownloads = 0;
    const publisherRevenue = {};

    enrichedApps.forEach(app => {
      totalRevenue += app.insights.estRevenue || 0;
      totalDownloads += app.insights.downloads24h || 0;
      
      const pub = app.developer || 'Unknown';
      publisherRevenue[pub] = (publisherRevenue[pub] || 0) + (app.insights.estRevenue || 0);
    });

    const topPublishers = Object.entries(publisherRevenue)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, rev]) => ({ name, revenue: rev }));

    return NextResponse.json({
      totalApps: enrichedApps.length,
      totalRevenue,
      totalDownloads,
      topPublishers,
      apps: enrichedApps
    });
  } catch (error) {
    console.error('Market fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch market data' }, { status: 500 });
  }
}
