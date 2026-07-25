import gplay from 'google-play-scraper';
import { NextResponse } from 'next/server';

// Optional: cache the response for 1 hour to prevent rate limiting
// Next.js App Router cache config
export const revalidate = 3600;

export async function GET() {
  try {
    // Fetch Top 30 Free Games
    const topApps = await gplay.list({
      collection: gplay.collection.TOP_FREE,
      category: gplay.category.GAME,
      num: 30,
    });

    // Concurrently fetch deep details for all 30 apps to get release dates
    const detailedAppsPromises = topApps.map(app => 
      gplay.app({ appId: app.appId }).catch(() => null) // Ignore failed fetches
    );
    
    const detailedApps = await Promise.all(detailedAppsPromises);
    const validApps = detailedApps.filter(Boolean);

    // Sort by release date descending (newest first)
    validApps.sort((a, b) => {
      const dateA = a.released ? new Date(a.released).getTime() : 0;
      const dateB = b.released ? new Date(b.released).getTime() : 0;
      return dateB - dateA;
    });

    // We want the absolute newest breakout hit that successfully made it into the top 30!
    // But let's also make sure it has a high score (e.g. >= 4.0) to filter out spam.
    const breakoutHit = validApps.find(app => app.score >= 4.0) || validApps[0];

    return NextResponse.json(breakoutHit);
  } catch (error) {
    console.error('Daily trending error:', error);
    return NextResponse.json({ error: 'Failed to fetch daily trending game' }, { status: 500 });
  }
}
