import { NextResponse } from 'next/server';
import gplay from 'google-play-scraper';
import { saveSnapshot, getAvailableDates } from '@/lib/db';

export async function POST(request) {
  try {
    // 1. Get current date string in YYYY-MM-DD
    const today = new Date().toISOString().split('T')[0];
    
    // 2. Fetch the top charts for the main collections
    const collectionsToSnapshot = [
      { id: 'TOP_FREE', val: gplay.collection.TOP_FREE },
      { id: 'TOP_PAID', val: gplay.collection.TOP_PAID },
      { id: 'GROSSING', val: gplay.collection.GROSSING }
    ];
    
    const results = {};
    
    for (const c of collectionsToSnapshot) {
      const apps = await gplay.list({
        collection: c.val,
        category: gplay.category.GAME,
        num: 200,
      });
      // Save to SQLite
      saveSnapshot(today, c.id, apps);
      results[c.id] = apps.length;
    }

    // Special case for our custom NEW_FREE
    const newFreeApps = await gplay.search({
      term: 'new free games',
      num: 200
    });
    saveSnapshot(today, 'NEW_FREE', newFreeApps);
    results['NEW_FREE'] = newFreeApps.length;

    return NextResponse.json({ success: true, date: today, snapshotsSaved: results });
  } catch (error) {
    console.error('Snapshot error:', error);
    return NextResponse.json({ error: 'Failed to take snapshot' }, { status: 500 });
  }
}

export async function GET() {
  try {
    const dates = getAvailableDates();
    return NextResponse.json({ dates });
  } catch (error) {
    console.error('Error fetching dates:', error);
    return NextResponse.json({ error: 'Failed to fetch dates' }, { status: 500 });
  }
}
