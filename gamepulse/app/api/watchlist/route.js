import gplay from 'google-play-scraper';
import { NextResponse } from 'next/server';
import { generateInsights } from '@/lib/insightsEngine';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const idsParam = searchParams.get('appIds');

  if (!idsParam) {
    return NextResponse.json({ apps: [] });
  }

  const appIds = idsParam.split(',').filter(Boolean).slice(0, 50); // max 50 for safety

  try {
    const rawApps = await Promise.all(
      appIds.map(id => gplay.app({ appId: id }).catch(() => null))
    );

    const validApps = rawApps.filter(Boolean);
    const enrichedApps = validApps.map((app, i) => generateInsights(app, i + 1));

    return NextResponse.json({ apps: enrichedApps });
  } catch (error) {
    console.error('Watchlist fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch watchlist' }, { status: 500 });
  }
}
