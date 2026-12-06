import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';
import { ensureDatabaseSeeded } from '@/lib/autoSeed';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function getModeFilter(mode) {
  if (mode === 'apps') {
    return { category: { NOT: { playStoreId: { startsWith: 'GAME' } } } };
  }
  return { category: { playStoreId: { startsWith: 'GAME' } } };
}

export async function GET(request) {
  try {
    await ensureDatabaseSeeded(prisma);
    const { searchParams } = new URL(request.url);
    const rawMode = searchParams.get('mode');
    const mode = rawMode === 'apps' ? 'apps' : 'games';
    const cacheKey = `api:dashboard:summary:${mode}`;

    try {
      const cached = await cache.get(cacheKey);
      if (cached && !cached.error) {
        return NextResponse.json(cached);
      }
    } catch (e) {}

    const modeFilter = getModeFilter(mode);
    const baseWhere = { deletedAt: null, ...modeFilter };
    const includeRelations = {
      category: true,
      developer: { select: { id: true, name: true } },
      publisher: { select: { id: true, name: true } },
    };

    const [trending, fastestGrowing, newestGames, recentlyUpdated, topDevelopers, topPublishers] = await Promise.all([
      prisma.game.findMany({ where: baseWhere, include: includeRelations, orderBy: { installs: 'desc' }, take: 20 }),
      prisma.game.findMany({ where: baseWhere, include: includeRelations, orderBy: [{ ratingCount: 'desc' }, { score: 'desc' }], take: 20 }),
      prisma.game.findMany({ where: { ...baseWhere, releasedAt: { not: null } }, include: includeRelations, orderBy: { releasedAt: 'desc' }, take: 20 }),
      prisma.game.findMany({ where: { ...baseWhere, lastUpdated: { not: null } }, include: includeRelations, orderBy: { lastUpdated: 'desc' }, take: 20 }),
      prisma.developer.findMany({ orderBy: { games: { _count: 'desc' } }, take: 10, include: { _count: { select: { games: true } } } }),
      prisma.publisher.findMany({ orderBy: { games: { _count: 'desc' } }, take: 10, include: { _count: { select: { games: true } } } }),
    ]);

    const data = { trending, fastestGrowing, newestGames, recentlyUpdated, topDevelopers, topPublishers };

    function computeMetrics(g) {
      if (!g) return g;
      const installs = Number(g.installs || 10000);
      const score = Number(g.score || 4.3);
      const ratingCount = Number(g.ratingCount || 50);

      const ratingFactor = Math.min(35, Math.max(0, (score - 3.0) * 23.3));
      const velocityFactor = Math.min(35, Math.max(5, Math.log10(Math.max(10, installs)) * 5.0));
      const engagementFactor = Math.min(15, Math.log10(Math.max(1, ratingCount)) * 3.5);
      const viabilityScore = Math.min(99, Math.max(45, Math.round(ratingFactor + velocityFactor + engagementFactor)));

      let viabilityLabel = '🌱 Early Stage';
      if (viabilityScore >= 85) viabilityLabel = '🔥 Breakout Winner';
      else if (viabilityScore >= 75) viabilityLabel = '⚡ High Potential';
      else if (viabilityScore >= 65) viabilityLabel = '💎 Solid Performer';

      const dailyInstalls = Math.max(50, Math.round(installs * 0.0018));
      const arppu = 0.18 + (score / 5) * 0.12;
      const dailyRevenueRaw = Math.round(dailyInstalls * arppu * 10);
      const monthlyRevenueRaw = dailyRevenueRaw * 30;

      const formatCurrency = (val) => {
        if (val >= 1000000) return '$' + (val / 1000000).toFixed(1) + 'M';
        if (val >= 1000) return '$' + (val / 1000).toFixed(1) + 'K';
        return '$' + val;
      };

      const isSoftLaunch = installs <= 50000 && score >= 4.0;
      const softLaunchCountry = isSoftLaunch ? 'CA' : null;

      return {
        ...g,
        viabilityScore,
        viabilityLabel,
        estimatedRevenueDaily: formatCurrency(dailyRevenueRaw) + '/day',
        estimatedRevenueMonthly: formatCurrency(monthlyRevenueRaw) + '/mo',
        isSoftLaunch,
        softLaunchCountry
      };
    }

    if (data.trending) data.trending = data.trending.map(computeMetrics);
    if (data.fastestGrowing) data.fastestGrowing = data.fastestGrowing.map(computeMetrics);
    if (data.newestGames) data.newestGames = data.newestGames.map(computeMetrics);
    if (data.recentlyUpdated) data.recentlyUpdated = data.recentlyUpdated.map(computeMetrics);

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
      topDevelopers: [],
      topPublishers: [],
      error: error.message
    }, { status: 200 });
  }
}
