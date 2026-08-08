import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getModeFilter } from '@/lib/filters';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const pstOffsetMs = -7 * 60 * 60 * 1000;
    const nowPst = new Date(Date.now() + pstOffsetMs);
    const rangeStart15 = new Date(Date.UTC(nowPst.getUTCFullYear(), nowPst.getUTCMonth(), nowPst.getUTCDate() - 15, 0, 0, 0, 0));

    const allActiveRadarGames = await prisma.game.findMany({
      where: {
        deletedAt: null,
        releasedAt: { gte: rangeStart15 },
        category: { playStoreId: { startsWith: 'GAME_' } }
      },
      select: {
        appId: true,
        title: true,
        releasedAt: true,
        score: true,
        installs: true
      },
      orderBy: [{ score: 'desc' }, { installs: 'desc' }],
      take: 500
    });

    const dateCounts = {};
    for (const g of allActiveRadarGames) {
      if (!g.releasedAt) continue;
      const d = new Date(g.releasedAt).toISOString().split('T')[0];
      dateCounts[d] = (dateCounts[d] || 0) + 1;
    }

    return NextResponse.json({
      count: allActiveRadarGames.length,
      dateCounts,
      games: allActiveRadarGames.slice(0, 50)
    });
  } catch (e) {
    return NextResponse.json({ error: e.message });
  }
}
