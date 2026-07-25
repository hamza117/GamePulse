import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

import { authenticateAPI, getPaginationParams, formatPaginatedResponse, transformBigInt } from '@/lib/api-auth';



export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!authenticateAPI(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { page, limit, skip } = getPaginationParams(request);

    // Get the latest date we have TrendScores for
    const latestDate = await prisma.trendScore.findFirst({
      orderBy: { date: 'desc' },
      select: { date: true }
    });

    if (!latestDate) return NextResponse.json({ error: 'No growth data found' }, { status: 404 });

    const [trends, totalCount] = await Promise.all([
      prisma.trendScore.findMany({
        where: { date: latestDate.date, game: { deletedAt: null } },
        include: { game: { select: { appId: true, title: true, icon: true, installs: true } } },
        orderBy: { growthPercentage: 'desc' },
        skip,
        take: limit
      }),
      prisma.trendScore.count({ where: { date: latestDate.date, game: { deletedAt: null } } })
    ]);

    return NextResponse.json(transformBigInt(formatPaginatedResponse(trends, totalCount, page, limit)));
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
