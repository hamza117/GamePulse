import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';


const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') || 'all';

    const cacheKey = `api:dashboard:data:${mode}`;
    const cachedData = await cache.get(cacheKey);
    
    if (cachedData) {
      return NextResponse.json(cachedData);
    }

    const data = {};

    // Base query wrapper to ensure we don't grab deleted/junk games
    const baseWhere = { deletedAt: null };
    
    if (mode === 'games') {
      baseWhere.category = { playStoreId: { startsWith: 'GAME_' } };
    } else if (mode === 'apps') {
      baseWhere.category = { playStoreId: { not: { startsWith: 'GAME_' } } };
    }

    // 1. Trending (Highest Trend Score)
    data.trending = await prisma.game.findMany({
      where: { ...baseWhere },
      include: { trendScores: { orderBy: { date: 'desc' }, take: 1 } },
      orderBy: { installs: 'desc' }, // fallback
      take: 50
    });
    // Sort by latest trend score in memory
    data.trending.sort((a,b) => (b.trendScores[0]?.trendScore || 0) - (a.trendScores[0]?.trendScore || 0));
    data.trending = data.trending.slice(0, 8);

    // 2. Fastest Growing (Highest Growth Percentage)
    data.fastestGrowing = [...data.trending].sort((a,b) => (b.trendScores[0]?.growthPercentage || 0) - (a.trendScores[0]?.growthPercentage || 0)).slice(0, 8);

    // 3. Newest Games
    data.newestGames = await prisma.game.findMany({
      where: { ...baseWhere, releasedAt: { not: null } },
      orderBy: { releasedAt: 'desc' },
      take: 8
    });

    // 4. Recently Updated
    data.recentlyUpdated = await prisma.game.findMany({
      where: { ...baseWhere, lastUpdated: { not: null } },
      orderBy: { lastUpdated: 'desc' },
      take: 8
    });

    // 5. Daily Radar (Top rated recently)
    data.dailyRadar = await prisma.game.findMany({
      where: { ...baseWhere, score: { gte: 4.5 } },
      orderBy: { installs: 'desc' },
      take: 8
    });

    // 6. Top Developers
    data.topDevelopers = await prisma.developer.findMany({
      include: { _count: { select: { games: true } } },
      orderBy: { games: { _count: 'desc' } },
      take: 6
    });

    // 7. Top Publishers
    data.topPublishers = await prisma.publisher.findMany({
      include: { _count: { select: { games: true } } },
      orderBy: { games: { _count: 'desc' } },
      take: 6
    });

    // 8. Popular Categories
    const categories = await prisma.aIAnalysis.groupBy({
      by: ['genre'],
      _count: { genre: true },
      orderBy: { _count: { genre: 'desc' } },
      take: 8
    });
    data.popularCategories = categories.filter(c => c.genre !== 'N/A' && c.genre !== null);

    // Format BigInts for JSON
    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    const finalData = transformBigInt(data);
    await cache.set(cacheKey, finalData, 300); // Cache dashboard for 5 minutes (300s)

    return NextResponse.json(finalData);
  } catch (error) {
    logger.error('Dashboard API Error', { error: error.stack || error });
    return NextResponse.json({ error: 'Failed to generate dashboard' }, { status: 500 });
  }
}
