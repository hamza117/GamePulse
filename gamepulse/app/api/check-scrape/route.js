import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const nowPst = new Date(Date.now() - 7 * 60 * 60 * 1000);
    const rangeStart = new Date(Date.UTC(nowPst.getUTCFullYear(), nowPst.getUTCMonth(), nowPst.getUTCDate() - 30, 0, 0, 0, 0));

    const recentGames = await prisma.game.findMany({
      where: {
        releasedAt: { gte: rangeStart },
        category: { playStoreId: { startsWith: 'GAME_' } }
      },
      select: { title: true, releasedAt: true }
    });

    return NextResponse.json({
      totalRecentGames: recentGames.length,
      sample: recentGames.slice(0, 10)
    });
  } catch (e) {
    return NextResponse.json({ error: e.message });
  }
}
