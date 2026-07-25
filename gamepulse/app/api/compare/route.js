import gplay from 'google-play-scraper';
import { NextResponse } from 'next/server';
import { generateInsights } from '@/lib/insightsEngine';

export const dynamic = 'force-dynamic';
import { getAppHistoryOverall } from '@/lib/db';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const id1 = searchParams.get('appId1');
  const id2 = searchParams.get('appId2');

  if (!id1 || !id2) {
    return NextResponse.json({ error: 'Both appId1 and appId2 are required' }, { status: 400 });
  }

  try {
    const [app1Raw, app2Raw] = await Promise.all([
      gplay.app({ appId: id1 }),
      gplay.app({ appId: id2 })
    ]);

    const app1History = getAppHistoryOverall(id1, 30);
    const app2History = getAppHistoryOverall(id2, 30);

    const app1 = generateInsights(app1Raw, 1, app1History);
    const app2 = generateInsights(app2Raw, 1, app2History);

    return NextResponse.json({ app1, app2 });
  } catch (error) {
    console.error('Comparison API error:', error);
    return NextResponse.json({ error: 'Failed to fetch comparison data' }, { status: 500 });
  }
}
