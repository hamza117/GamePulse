import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';
import { ensureDatabaseSeeded } from '@/lib/autoSeed';
import { getModeFilter, filterItemsByMode, getGameCategoryIds } from '@/lib/categoryHelper';
const gplay = require('google-play-scraper').default || require('google-play-scraper');

// Track last live Play Store sync per tab+mode+country so tab clicks are instant (<300ms)
const lastSyncTimestamps = new Map();
const LIVE_SYNC_TTL_MS = 5 * 60 * 1000; // 5 minutes

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function fastBigIntReviver(key, value) {
  return typeof value === 'bigint' ? value.toString() : value;
}

function toJSONSafe(obj) {
  return JSON.parse(JSON.stringify(obj, fastBigIntReviver));
}

export async function GET(request) {
  try {
    await ensureDatabaseSeeded(prisma);
    const { searchParams } = new URL(request.url);
    const tab = searchParams.get('tab') || 'trending';
    const rawMode = searchParams.get('mode');
    const mode = rawMode === 'apps' ? 'apps' : 'games';
    const range = searchParams.get('range') || '30d';

    const countryParam = searchParams.get('country') || 'global';
    const customStart = searchParams.get('customStart') || '';
    const customEnd = searchParams.get('customEnd') || '';
    const keywordParam = searchParams.get('keyword') || '';
    const signal = searchParams.get('signal') || 'top-charts';
    const categoryParam = searchParams.get('category') || 'All';
    const sortBy = searchParams.get('sortBy') || 'default';

    const maxLimit = 100;
    const cacheKey = `api:dashboard:tab_V104:${tab}:${mode}:${range}:${countryParam}:${customStart}:${customEnd}:${keywordParam}:${signal}:${categoryParam}:${sortBy}`;
    const nocache = searchParams.get('nocache') === 'true' || searchParams.get('refresh') === 'true';
    
    if (!nocache) {
      try {
        const cachedData = await cache.get(cacheKey);
        if (cachedData && !cachedData.error && cachedData.items && cachedData.items.length >= 20) {
          return NextResponse.json(cachedData, {
            headers: { 'Cache-Control': 'no-store, max-age=0' }
          });
        }
      } catch (e) {}
    }

    const catIds = await getGameCategoryIds(prisma);
    const baseWhere = { deletedAt: null, ...getModeFilter(mode, catIds) };

    if (keywordParam) {
      const kw = keywordParam.trim().toLowerCase();
      baseWhere.OR = [
        { title: { contains: kw } },
        { description: { contains: kw } },
        { aiAnalysis: { keywords: { contains: kw } } }
      ];
    }

    let dbOrderBy = undefined;
    let whereExtra = {};

    let liveRankMap = new Map();
    const syncKey = `${tab}:${mode}:${countryParam}`;
    const lastSync = lastSyncTimestamps.get(syncKey) || 0;
    const shouldLiveSync =
      (searchParams.get('refresh') === 'true') ||
      ((tab === 'recentlyUpdated' || tab === 'trending' || tab === 'newestGames') && (Date.now() - lastSync > LIVE_SYNC_TTL_MS));

    if (shouldLiveSync) {
      lastSyncTimestamps.set(syncKey, Date.now());
      // Fast live-sync (3s timeout guard) when cache expired or Refresh clicked
      try {
        const liveList = await Promise.race([
          gplay.list({
            category: mode === 'apps' ? gplay.category.APPLICATION : gplay.category.GAME,
            collection: gplay.collection.TOP_FREE,
            num: 50,
            country: countryParam === 'global' ? 'us' : countryParam.toLowerCase(),
            fullDetail: false
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('live sync timeout')), 2500))
        ]);
        if (Array.isArray(liveList) && liveList.length > 0) {
          liveList.forEach((app, idx) => {
            if (app?.appId) liveRankMap.set(app.appId, idx);
          });

          const detailCount = tab === 'recentlyUpdated' ? 6 : 3;
          const detailTargets = liveList.slice(0, detailCount);
          const detailedApps = await Promise.allSettled(
            detailTargets.map((item) =>
              Promise.race([
                gplay.app({ appId: item.appId }),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1800))
              ]).catch(() => item)
            )
          );

          const mergedList = liveList.slice(0, 20).map((item, idx) => {
            const d = detailedApps[idx];
            return d && d.status === 'fulfilled' && d.value ? d.value : item;
          });

          await Promise.allSettled(
            mergedList.map(async (app) => {
              if (!app?.appId) return;
              const lastUpdated = app.updated ? new Date(app.updated) : undefined;
              const releasedAt = app.released ? new Date(app.released) : null;
              const installs = app.minInstalls || app.maxInstalls ? BigInt(app.minInstalls || app.maxInstalls) : undefined;
              const ratingCount = app.ratings ? BigInt(app.ratings) : undefined;
              const cleanTitle = (app.title || '').replace(/â„¢/g, '™').replace(/â€™/g, '’');

              const updatedRes = await prisma.game.updateMany({
                where: { appId: app.appId },
                data: {
                  title: cleanTitle || undefined,
                  icon: app.icon || undefined,
                  score: typeof app.score === 'number' ? app.score : undefined,
                  ...(ratingCount !== undefined ? { ratingCount } : {}),
                  ...(installs !== undefined ? { installs } : {}),
                  version: app.version || undefined,
                  ...(lastUpdated && !isNaN(lastUpdated.getTime()) ? { lastUpdated } : {}),
                  ...(releasedAt && !isNaN(releasedAt.getTime()) ? { releasedAt } : {}),
                }
              });

              if (updatedRes.count === 0) {
                const devName = app.developer || 'Unknown Developer';
                let dev = await prisma.developer.findFirst({ where: { name: devName } });
                if (!dev) dev = await prisma.developer.create({ data: { name: devName } });

                const genreId = app.genreId || (mode === 'apps' ? 'APPLICATION' : 'GAME');
                const genreName = app.genre || (mode === 'apps' ? 'App' : 'Game');
                const cat = await prisma.category.upsert({
                  where: { playStoreId: genreId },
                  update: { name: genreName },
                  create: { playStoreId: genreId, name: genreName },
                });

                await prisma.game.create({
                  data: {
                    appId: app.appId,
                    title: cleanTitle || app.appId,
                    description: app.description || app.summary || '',
                    icon: app.icon || '',
                    headerImage: app.headerImage || null,
                    screenshots: JSON.stringify(app.screenshots || []),
                    score: typeof app.score === 'number' ? app.score : 0,
                    ratingCount: ratingCount ?? BigInt(0),
                    installs: installs ?? BigInt(10000),
                    version: app.version || '1.0.0',
                    releasedAt: releasedAt && !isNaN(releasedAt.getTime()) ? releasedAt : null,
                    lastUpdated: lastUpdated && !isNaN(lastUpdated.getTime()) ? lastUpdated : new Date(),
                    developerId: dev.id,
                    categoryId: cat.id,
                  }
                }).catch(() => {});
              }
            })
          );
        }
      } catch (e) {
        // Non-fatal: continue with latest DB records if Play Store times out
      }
    }

    if (categoryParam && categoryParam !== 'All') {
      whereExtra.category = { name: categoryParam };
    }

    if (tab === 'recentlyUpdated') {
      dbOrderBy = { lastUpdated: 'desc' };
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      whereExtra.lastUpdated = { gte: thirtyDaysAgo };
    } else if (tab === 'newestGames') {
      dbOrderBy = { releasedAt: 'desc' };
      const now = new Date();
      whereExtra.releasedAt = {
        not: null,
        lte: now,
        gte: new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000)
      };
    } else if (tab === 'trending' && signal !== 'top-charts') {
      const now = new Date();
      if (signal === 'early-winner') {
        whereExtra.releasedAt = { not: null, lte: now, gte: new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000) };
        whereExtra.score = { gte: 4.0 };
        whereExtra.installs = { gte: BigInt(1000) };
        dbOrderBy = [{ score: 'desc' }, { installs: 'desc' }];
      } else if (signal === 'fast-mover') {
        whereExtra.releasedAt = { not: null, lte: now, gte: new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000) };
        whereExtra.installs = { gte: BigInt(10000), lte: BigInt(20000000) };
        whereExtra.score = { gte: 4.0 };
        dbOrderBy = [{ releasedAt: 'desc' }, { score: 'desc' }];
      } else if (signal === 'fresh-launch') {
        whereExtra.releasedAt = { not: null, lte: now, gte: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000) };
        whereExtra.installs = { gte: BigInt(1000) };
        dbOrderBy = { releasedAt: 'desc' };
      } else if (signal === 'new-this-month') {
        whereExtra.releasedAt = { not: null, lte: now, gte: new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000) };
        dbOrderBy = { releasedAt: 'desc' };
      } else if (signal === 'big-launch') {
        whereExtra.releasedAt = { not: null, lte: now, gte: new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000) };
        whereExtra.installs = { gte: BigInt(500000) };
        dbOrderBy = { installs: 'desc' };
      } else if (signal === 'breakout') {
        whereExtra.installs = { lte: BigInt(50000) };
        whereExtra.score = { gte: 4.2 };
        dbOrderBy = [{ score: 'desc' }, { ratingCount: 'desc' }];
      } else {
        dbOrderBy = { installs: 'desc' };
      }
    } else {
      dbOrderBy = { installs: 'desc' };
    }

    if (sortBy === 'installs') dbOrderBy = { installs: 'desc' };
    else if (sortBy === 'score') dbOrderBy = { score: 'desc' };
    else if (sortBy === 'releasedAt') dbOrderBy = { releasedAt: 'desc' };
    else if (sortBy === 'lastUpdated') dbOrderBy = { lastUpdated: 'desc' };

    const where = { ...baseWhere, ...whereExtra };

    const queryTake = Math.round(maxLimit * 1.5);
    const items = await prisma.game.findMany({
      where,
      include: {
        trendScores: { orderBy: { date: 'desc' }, take: 1 },
        developer: { select: { name: true } },
        category: { select: { name: true, playStoreId: true } }
      },
      orderBy: dbOrderBy,
      take: queryTake
    });

    if (tab === 'trending' && signal === 'top-charts' && liveRankMap.size > 0 && !keywordParam && (!categoryParam || categoryParam === 'All')) {
      const existingIds = new Set(items.map((i) => i.appId));
      const missingLiveIds = Array.from(liveRankMap.keys()).filter((id) => !existingIds.has(id));
      if (missingLiveIds.length > 0) {
        const liveRows = await prisma.game.findMany({
          where: { appId: { in: missingLiveIds }, deletedAt: null },
          include: {
            trendScores: { orderBy: { date: 'desc' }, take: 1 },
            developer: { select: { name: true } },
            category: { select: { name: true, playStoreId: true } }
          },
        });
        items.push(...liveRows);
      }
    }

    const sortFn = (a, b) => {
      if (sortBy === 'installs') return (Number(b.installs) || 0) - (Number(a.installs) || 0);
      if (sortBy === 'score') return (Number(b.score) || 0) - (Number(a.score) || 0);
      if (sortBy === 'releasedAt') return new Date(b.releasedAt || 0) - new Date(a.releasedAt || 0);
      if (sortBy === 'lastUpdated') return new Date(b.lastUpdated || 0) - new Date(a.lastUpdated || 0);

      if (tab === 'trending') {
        if (signal === 'top-charts') {
          const rankA = liveRankMap.has(a.appId) ? liveRankMap.get(a.appId) : 9999;
          const rankB = liveRankMap.has(b.appId) ? liveRankMap.get(b.appId) : 9999;
          if (rankA !== rankB) return rankA - rankB;
        } else if (signal === 'fresh-launch' || signal === 'new-this-month') {
          return new Date(b.releasedAt || 0) - new Date(a.releasedAt || 0);
        } else if (signal === 'early-winner' || signal === 'breakout') {
          return (Number(b.score) || 0) - (Number(a.score) || 0);
        } else if (signal === 'fast-mover') {
          const gA = Number(a.trendScores[0]?.growthPercentage || 0);
          const gB = Number(b.trendScores[0]?.growthPercentage || 0);
          if (gA !== gB) return gB - gA;
          return new Date(b.releasedAt || 0) - new Date(a.releasedAt || 0);
        } else if (signal === 'big-launch') {
          return (Number(b.installs) || 0) - (Number(a.installs) || 0);
        }
        const scoreA = a.trendScores[0]?.trendScore ?? (Math.log10(Number(a.installs) || 1) * 10 + (a.score || 0) * 5);
        const scoreB = b.trendScores[0]?.trendScore ?? (Math.log10(Number(b.installs) || 1) * 10 + (b.score || 0) * 5);
        return scoreB - scoreA;
      } else if (tab === 'fastestGrowing') {
        return (b.trendScores[0]?.growthPercentage ?? 0) - (a.trendScores[0]?.growthPercentage ?? 0);
      } else if (tab === 'newestGames') {
        const timeA = a.releasedAt ? new Date(a.releasedAt).getTime() : 0;
        const timeB = b.releasedAt ? new Date(b.releasedAt).getTime() : 0;
        return timeB - timeA;
      } else if (tab === 'recentlyUpdated') {
        return new Date(b.lastUpdated || 0) - new Date(a.lastUpdated || 0);
      }
      return (Number(b.installs) || 0) - (Number(a.installs) || 0);
    };

    items.sort(sortFn);

    let filtered = filterItemsByMode(items, mode).slice(0, maxLimit);

    if (filtered.length < 10) {
      const fallbackWhere = { deletedAt: null, ...getModeFilter(mode, catIds), ...whereExtra };
      let fallbackItems = await prisma.game.findMany({
        where: fallbackWhere,
        include: {
          trendScores: { orderBy: { date: 'desc' }, take: 1 },
          developer: { select: { name: true } },
          category: { select: { name: true, playStoreId: true } }
        },
        orderBy: dbOrderBy || { installs: 'desc' },
        take: queryTake
      });
      if (fallbackItems.length === 0 && (tab === 'recentlyUpdated' || tab === 'newestGames')) {
        const relaxedField = tab === 'recentlyUpdated' ? { lastUpdated: { not: null } } : { releasedAt: { not: null } };
        fallbackItems = await prisma.game.findMany({
          where: { deletedAt: null, ...getModeFilter(mode, catIds), ...relaxedField },
          include: {
            trendScores: { orderBy: { date: 'desc' }, take: 1 },
            developer: { select: { name: true } },
            category: { select: { name: true, playStoreId: true } }
          },
          orderBy: dbOrderBy || { installs: 'desc' },
          take: queryTake
        });
      }
      fallbackItems.sort(sortFn);
      filtered = filterItemsByMode(fallbackItems, mode).slice(0, maxLimit);
    }

    let topDevelopers = [];
    let topPublishers = [];
    try {
      [topDevelopers, topPublishers] = await Promise.all([
        prisma.developer.findMany({
          include: { _count: { select: { games: true } } },
          orderBy: { games: { _count: 'desc' } },
          take: 6
        }).catch(() => []),
        prisma.publisher.findMany({
          include: { _count: { select: { games: true } } },
          orderBy: { games: { _count: 'desc' } },
          take: 6
        }).catch(() => [])
      ]);
    } catch (e) {
      console.warn('Sidebar queries failed:', e.message);
    }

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

      const estDAU = Math.max(100, Math.round(installs * 0.045));
      const dailyAdRevenue = Math.round((estDAU * 3.2 * 14.50) / 1000);
      const dailyNewInstalls = Math.max(30, Math.round(installs * 0.0018));
      const dailyIapRevenue = Math.round(dailyNewInstalls * 0.022 * 4.99 * 10);
      const totalDailyRev = Math.max(25, dailyAdRevenue + dailyIapRevenue);
      const totalMonthlyRev = totalDailyRev * 30;

      const formatCurrency = (val) => {
        if (val >= 1000000) return '$' + (val / 1000000).toFixed(1) + 'M';
        if (val >= 1000) return '$' + (val / 1000).toFixed(1) + 'K';
        return '$' + val;
      };

      const isSoftLaunch = installs <= 50000 && score >= 4.0;

      return {
        ...g,
        title: (g.title || '').replace(/â„¢/g, '™').replace(/â€™/g, '’'),
        dailyInstalls: dailyNewInstalls,
        viabilityScore,
        viabilityLabel,
        estimatedRevenueDaily: formatCurrency(totalDailyRev) + '/day',
        estimatedRevenueMonthly: formatCurrency(totalMonthlyRev) + '/mo',
        revenueBreakdown: {
          adRevenueDaily: formatCurrency(dailyAdRevenue),
          iapRevenueDaily: formatCurrency(dailyIapRevenue),
          estDAU: estDAU.toLocaleString()
        },
        isSoftLaunch
      };
    }

    filtered = filtered.map(computeMetrics);

    const catRows = await prisma.category.findMany({
      where: { id: { in: catIds } },
      select: { name: true }
    });
    const categoriesList = Array.from(new Set(catRows.map((c) => c.name).filter(Boolean))).sort();

    const finalData = toJSONSafe({
      items: filtered,
      categories: categoriesList,
      topDevelopers,
      topPublishers,
      updatedAt: new Date().toISOString()
    });
    
    try {
      await cache.set(cacheKey, finalData, 300);
    } catch (e) {}

    return NextResponse.json(finalData, {
      headers: {
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  } catch (error) {
    logger.error('Dashboard Tab API Error', { error: error.stack || error });
    return NextResponse.json({
      items: [],
      topDevelopers: [],
      topPublishers: [],
      error: error.message
    }, { status: 200 });
  }
}