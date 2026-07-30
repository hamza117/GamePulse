import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';
import { ensureDatabaseSeeded } from '@/lib/autoSeed';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Consistent filter logic: games = playStoreId starts with 'GAME', apps = does not
function getModeFilter(mode) {
  if (mode === 'games') {
    return { category: { playStoreId: { startsWith: 'GAME' } } };
  } else if (mode === 'apps') {
    return { category: { NOT: { playStoreId: { startsWith: 'GAME' } } } };
  }
  return {};
}

export async function GET(request) {
  try {
    await ensureDatabaseSeeded(prisma);
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') || 'all';

    const cacheKey = `api:dashboard:data_V2:${mode}`;
    try {
      const cachedData = await cache.get(cacheKey);
      if (cachedData) {
        return NextResponse.json(cachedData);
      }
    } catch (e) {}

    const data = {};
    const baseWhere = { deletedAt: null, ...getModeFilter(mode) };

    // 1. Trending (Highest Trend Score) — top 100
    try {
      data.trending = await prisma.game.findMany({
        where: { ...baseWhere },
        include: { trendScores: { orderBy: { date: 'desc' }, take: 1 }, developer: { select: { name: true } } },
        orderBy: { installs: 'desc' },
        take: 200
      });
      data.trending.sort((a,b) => (b.trendScores[0]?.trendScore || 0) - (a.trendScores[0]?.trendScore || 0));
      data.trending = data.trending.slice(0, 100);
    } catch (e) {
      data.trending = [];
    }

    // 2. Fastest Growing (Highest Growth Percentage) — top 100
    try {
      data.fastestGrowing = [...(data.trending || [])].sort((a,b) => (b.trendScores[0]?.growthPercentage || 0) - (a.trendScores[0]?.growthPercentage || 0)).slice(0, 100);
    } catch (e) {
      data.fastestGrowing = [];
    }

    // 3. Newest Games — top 100
    try {
      data.newestGames = await prisma.game.findMany({
        where: { ...baseWhere, releasedAt: { not: null } },
        include: { trendScores: { orderBy: { date: 'desc' }, take: 1 }, developer: { select: { name: true } } },
        orderBy: { releasedAt: 'desc' },
        take: 100
      });
    } catch (e) {
      data.newestGames = [];
    }

    // 4. Recently Updated — top 100
    try {
      data.recentlyUpdated = await prisma.game.findMany({
        where: { ...baseWhere, lastUpdated: { not: null } },
        include: { trendScores: { orderBy: { date: 'desc' }, take: 1 }, developer: { select: { name: true } } },
        orderBy: { lastUpdated: 'desc' },
        take: 100
      });
    } catch (e) {
      data.recentlyUpdated = [];
    }

    // 5. Daily Radar
    try {
      data.dailyRadar = await prisma.game.findMany({
        where: { ...baseWhere, score: { gte: 4.2 } },
        include: { trendScores: { orderBy: { date: 'desc' }, take: 1 }, developer: { select: { name: true } } },
        orderBy: { installs: 'desc' },
        take: 100
      });
    } catch (e) {
      data.dailyRadar = [];
    }

    // 6. Top Developers
    try {
      data.topDevelopers = await prisma.developer.findMany({
        include: { _count: { select: { games: true } } },
        orderBy: { games: { _count: 'desc' } },
        take: 6
      });
    } catch (e) {
      data.topDevelopers = [];
    }

    // 7. Top Publishers
    try {
      data.topPublishers = await prisma.publisher.findMany({
        include: { _count: { select: { games: true } } },
        orderBy: { games: { _count: 'desc' } },
        take: 6
      });
    } catch (e) {
      data.topPublishers = [];
    }

    // 8. Popular Categories
    try {
      const categories = await prisma.aIAnalysis.groupBy({
        by: ['genre'],
        _count: { genre: true },
        orderBy: { _count: { genre: 'desc' } },
        take: 8
      });
      data.popularCategories = categories.filter(c => c.genre !== 'N/A' && c.genre !== null);
    } catch (e) {
      data.popularCategories = [];
    }

    // Format BigInts for JSON
    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    const finalData = transformBigInt(data);
    try {
      await cache.set(cacheKey, finalData, 300);
    } catch (e) {}

    return NextResponse.json(finalData);
  } catch (error) {
    logger.error('Dashboard API Error', { error: error.stack || error });
    return NextResponse.json({
      trending: [],
      fastestGrowing: [],
      newestGames: [],
      recentlyUpdated: [],
      dailyRadar: [],
      topDevelopers: [],
      topPublishers: [],
      popularCategories: [],
      error: error.message
    }, { status: 200 });
  }
}
