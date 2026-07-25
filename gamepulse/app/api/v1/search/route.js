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
    const { page, limit, skip } = getPaginationParams(request);
    
    // Filters
    const q = searchParams.get('q') || '';
    const minDownloads = parseInt(searchParams.get('minDownloads')) || 0;
    const minRating = parseFloat(searchParams.get('minRating')) || 0;
    const publisher = searchParams.get('publisher');
    const developer = searchParams.get('developer');
    const genre = searchParams.get('genre');
    const hasTrendScore = searchParams.get('hasTrendScore') === 'true';

    // Construct Prisma where clause dynamically
    const whereClause = { deletedAt: null };
    
    if (q) {
      whereClause.OR = [
        { title: { contains: q } },
        { appId: { contains: q } },
        { developer: { name: { contains: q } } },
        { publisher: { name: { contains: q } } }
      ];
    }
    
    if (minDownloads > 0) whereClause.installs = { gte: minDownloads };
    if (minRating > 0) whereClause.score = { gte: minRating };
    if (publisher) whereClause.publisher = { name: { contains: publisher } };
    if (developer) whereClause.developer = { name: { contains: developer } };
    if (genre) whereClause.aiAnalysis = { genre: { equals: genre } };
    if (hasTrendScore) whereClause.trendScores = { some: {} }; // has at least one trend score

    const [games, totalCount] = await Promise.all([
      prisma.game.findMany({
        where: whereClause,
        skip,
        take: limit,
        include: {
          developer: true,
          publisher: true,
          aiAnalysis: { select: { genre: true } },
          trendScores: { orderBy: { date: 'desc' }, take: 1 }
        },
        orderBy: { installs: 'desc' }
      }),
      prisma.game.count({ where: whereClause })
    ]);

    return NextResponse.json(transformBigInt(formatPaginatedResponse(games, totalCount, page, limit)));
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
