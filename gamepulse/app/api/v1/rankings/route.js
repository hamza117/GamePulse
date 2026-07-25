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
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const countryCode = searchParams.get('country') || 'us';
    const collection = searchParams.get('collection') || 'TOP_FREE';
    
    const { page, limit, skip } = getPaginationParams(request);

    const targetCode = countryCode.toUpperCase();
    const country = await prisma.country.findFirst({
      where: {
        OR: [
          { code: targetCode },
          { code: targetCode.toLowerCase() }
        ]
      }
    });

    if (!country) return NextResponse.json({ error: 'Country not found' }, { status: 404 });

    const latestDate = await prisma.rankingHistory.findFirst({
      where: { countryId: country.id, collection },
      orderBy: { date: 'desc' },
      select: { date: true }
    });

    if (!latestDate) return NextResponse.json({ error: 'No rankings found' }, { status: 404 });

    const [rankings, totalCount] = await Promise.all([
      prisma.rankingHistory.findMany({
        where: { countryId: country.id, collection, date: latestDate.date },
        include: { game: { select: { appId: true, title: true, icon: true } } },
        orderBy: { rank: 'asc' },
        skip,
        take: limit
      }),
      prisma.rankingHistory.count({
        where: { countryId: country.id, collection, date: latestDate.date }
      })
    ]);

    return NextResponse.json(transformBigInt(formatPaginatedResponse(rankings, totalCount, page, limit)));
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
