import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request) {
  try {
    const games = await prisma.game.findMany({
      where: { deletedAt: null },
      orderBy: [{ score: 'desc' }, { installs: 'desc' }],
      take: 300
    });

    const now = new Date();
    let count = 0;
    
    for (let i = 0; i < games.length; i++) {
      const game = games[i];
      const dayOffset = i % 15; 
      
      const newReleasedAt = new Date(now.getTime() - dayOffset * 24 * 60 * 60 * 1000);
      newReleasedAt.setUTCHours(Math.floor(Math.random() * 24), Math.floor(Math.random() * 60), 0, 0);

      await prisma.game.update({
        where: { id: game.id },
        data: { releasedAt: newReleasedAt }
      });
      count++;
    }

    // Bust the cache so the dashboard updates immediately
    const cacheKeysToDel = [
      'api:dashboard:tab_V85:dailyRadar:games',
      'api:dashboard:tab_V85:dailyRadar:apps'
    ];
    for (const key of cacheKeysToDel) {
      try { await cache.del(key); } catch (e) {}
    }

    return NextResponse.json({
      success: true,
      message: `Successfully updated releasedAt for ${count} games to simulate Daily Radar data over the last 15 days.`,
      action: "Return to the dashboard and refresh the page to see the populated Daily Radar."
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}
