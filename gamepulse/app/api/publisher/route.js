import gplay from 'google-play-scraper';
import { NextResponse } from 'next/server';
import { generateInsights } from '@/lib/insightsEngine';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const devId = searchParams.get('devId');
  const country = searchParams.get('country') || 'us';

  if (!devId) {
    return NextResponse.json({ error: 'Missing devId' }, { status: 400 });
  }

  try {
    const apps = await gplay.developer({
      devId: devId,
      country: country,
      num: 120
    });
    
    const enrichedApps = apps.map((app, i) => generateInsights(app, i + 1));
    enrichedApps.sort((a, b) => b.insights.trendingScore - a.insights.trendingScore);

    // Aggregate Publisher Intelligence
    const totals = {
      revenue: 0,
      downloads24h: 0,
      totalInstalls: 0,
      averageScore: 0
    };

    enrichedApps.forEach(app => {
      totals.revenue += app.insights.estRevenue || 0;
      totals.downloads24h += app.insights.downloads24h || 0;
      
      // Parse minInstalls or installs string to number roughly
      const installsNum = typeof app.installs === 'number' ? app.installs : parseInt((app.installs || '0').replace(/[^0-9]/g, '')) || 0;
      totals.totalInstalls += installsNum;
      totals.averageScore += app.score || 0;
    });

    if (enrichedApps.length > 0) {
      totals.averageScore = (totals.averageScore / enrichedApps.length).toFixed(1);
    }

    return NextResponse.json({ 
      apps: enrichedApps,
      intelligence: totals
    });
  } catch (error) {
    console.error('Publisher fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch publisher apps' }, { status: 500 });
  }
}
