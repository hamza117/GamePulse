import { NextResponse } from 'next/server';
import { fetchStoreCharts, getStoreConfig } from '@/lib/multiStoreService.js';
const gplay = require('google-play-scraper').default || require('google-play-scraper');
import { generateInsights } from '@/lib/insightsEngine';
import { isItemAGame } from '@/lib/categoryHelper';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const storeParam = searchParams.get('store') || searchParams.get('platform');
  const refreshParam = searchParams.get('refresh') === 'true' || searchParams.get('nocache') === 'true';
  const category = searchParams.get('category');
  const collection = searchParams.get('collection') || 'TOP_FREE';
  const country = searchParams.get('country') || 'us';

  // If store parameter is provided (or if user is using the multi-store tabs)
  if (storeParam || !category) {
    const store = storeParam || 'google-play';
    try {
      const data = await fetchStoreCharts(store, refreshParam);
      return NextResponse.json({
        store: data.store,
        totalApps: data.items.length,
        items: data.items,
        apps: data.items,
        updatedAt: data.updatedAt
      }, {
        headers: {
          'Cache-Control': refreshParam ? 'no-store' : 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=7200'
        }
      });
    } catch (error) {
      console.error('MultiStore market fetch error:', error);
      return NextResponse.json({ error: 'Failed to fetch platform store charts' }, { status: 500 });
    }
  }

  // Legacy category query fallback
  try {
    let results = [];
    if (category === 'CUSTOM_ROBLOX') {
      results = await gplay.search({ term: 'roblox obby sandbox tycoon multiplayer', num: 100, country });
    } else if (collection === 'NEW_FREE') {
      results = await gplay.search({ term: 'new games', num: 100, country });
    } else {
      results = await gplay.list({ 
        collection: gplay.collection[collection] || gplay.collection.TOP_FREE, 
        category: category === 'ALL' ? undefined : category, 
        num: 100, 
        country 
      });
    }

    results.forEach(app => {
      if (!app.genreId) {
        app.genreId = (category && category !== 'ALL' && category !== 'CUSTOM_ROBLOX') ? category : 'GAME';
      }
    });

    results = results.filter(app => isItemAGame(app));
    const enrichedApps = results.map((app, index) => generateInsights(app, index + 1));

    return NextResponse.json({
      store: getStoreConfig('google-play'),
      totalApps: enrichedApps.length,
      items: enrichedApps,
      apps: enrichedApps
    });
  } catch (error) {
    console.error('Market fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch market data' }, { status: 500 });
  }
}
