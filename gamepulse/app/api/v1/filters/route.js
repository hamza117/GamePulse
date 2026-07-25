import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

import { authenticateAPI, transformBigInt } from '@/lib/api-auth';


const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!authenticateAPI(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Parallel fetch unique genres, developers, and publishers to populate frontend filter drop-downs
    const [genres, developers, publishers] = await Promise.all([
      prisma.aIAnalysis.groupBy({
        by: ['genre'],
        _count: { genre: true },
        where: { genre: { not: null } },
        orderBy: { _count: { genre: 'desc' } }
      }),
      prisma.developer.findMany({
        select: { id: true, name: true },
        orderBy: { games: { _count: 'desc' } },
        take: 100 // Top 100 devs
      }),
      prisma.publisher.findMany({
        select: { id: true, name: true },
        orderBy: { games: { _count: 'desc' } },
        take: 100 // Top 100 pubs
      })
    ]);

    return NextResponse.json(transformBigInt({
      genres: genres.map(g => ({ name: g.genre, count: g._count.genre })),
      developers,
      publishers
    }));
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
