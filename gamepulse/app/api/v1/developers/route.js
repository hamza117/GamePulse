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

    const [developers, totalCount] = await Promise.all([
      prisma.developer.findMany({
        where: { deletedAt: null },
        skip,
        take: limit,
        include: { _count: { select: { games: true } } },
        orderBy: { games: { _count: 'desc' } }
      }),
      prisma.developer.count({ where: { deletedAt: null } })
    ]);

    return NextResponse.json(transformBigInt(formatPaginatedResponse(developers, totalCount, page, limit)));
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
