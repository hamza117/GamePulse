import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

import { authenticateAPI, getPaginationParams, formatPaginatedResponse, transformBigInt } from '@/lib/api-auth';


const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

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
