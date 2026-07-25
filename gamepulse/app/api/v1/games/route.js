import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

import { authenticateAPI, getPaginationParams, formatPaginatedResponse, transformBigInt } from '@/lib/api-auth';



export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!authenticateAPI(request)) {
      return NextResponse.json({ error: 'Unauthorized. Invalid or missing API key.' }, { status: 401 });
    }

    const { page, limit, skip } = getPaginationParams(request);

    const [games, totalCount] = await Promise.all([
      prisma.game.findMany({
        where: { deletedAt: null },
        skip,
        take: limit,
        include: { developer: true, category: true, trendScores: { take: 1, orderBy: { date: 'desc' } } },
        orderBy: { installs: 'desc' }
      }),
      prisma.game.count({ where: { deletedAt: null } })
    ]);

    return NextResponse.json(transformBigInt(formatPaginatedResponse(games, totalCount, page, limit)));
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
