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

    const [publishers, totalCount] = await Promise.all([
      prisma.publisher.findMany({
        where: { deletedAt: null },
        skip,
        take: limit,
        include: { _count: { select: { games: true } } },
        orderBy: { games: { _count: 'desc' } }
      }),
      prisma.publisher.count({ where: { deletedAt: null } })
    ]);

    return NextResponse.json(transformBigInt(formatPaginatedResponse(publishers, totalCount, page, limit)));
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
