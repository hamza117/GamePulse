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

    const [countries, totalCount] = await Promise.all([
      prisma.country.findMany({
        where: { deletedAt: null },
        skip,
        take: limit,
        orderBy: { code: 'asc' }
      }),
      prisma.country.count({ where: { deletedAt: null } })
    ]);

    return NextResponse.json(transformBigInt(formatPaginatedResponse(countries, totalCount, page, limit)));
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
