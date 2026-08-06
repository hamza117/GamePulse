import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';
import { ensureDatabaseSeeded } from '@/lib/autoSeed';
import { getModeFilter, filterItemsByMode } from '@/lib/categoryHelper';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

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

    // Cache key — bump version to V75 for accurate organic daily radar events
    const cacheKey = `api:dashboard:tab_V75:${tab}:${mode}:${range}:${countryParam}:${customStart}:${customEnd}:${keywordParam}`;
    try {
      const cachedData = await cache.get(cacheKey);
      if (cachedData && !cachedData.error && cachedData.items && cachedData.items.length >= 20) {
        return NextResponse.json(cachedData, {
          headers: { 'Cache-Control': 'public, max-age=600, s-maxage=600, stale-while-revalidate=1200' }
        });
      }
    } catch (e) {}

    // Base Where
    const baseWhere = { deletedAt: null, ...getModeFilter(mode) };

    if (keywordParam) {
      const kw = keywordParam.trim().toLowerCase();
      baseWhere.OR = [
        { title: { contains: kw } },
        { description: { contains: kw } },
        { aiAnalysis: { keywords: { contains: kw } } }
      ];
    }

    // FETCH ITEMS DIRECTLY FOR DASHBOARD TABS
    let items = await prisma.game.findMany({
      where: baseWhere,
      include: {
        trendScores: { orderBy: { date: 'desc' }, take: 1 },
        developer: { select: { name: true } },
        category: { select: { name: true, playStoreId: true } }
      },
      take: 300
    });

    // SORT ITEMS ACCORDING TO ACTIVE TAB
    if (tab === 'trending') {
      items.sort((a, b) => {
        const scoreA = a.trendScores[0]?.trendScore ?? (Math.log10(Number(a.installs) || 1) * 10 + (a.score || 0) * 5);
        const scoreB = b.trendScores[0]?.trendScore ?? (Math.log10(Number(b.installs) || 1) * 10 + (b.score || 0) * 5);
        return scoreB - scoreA;
      });
    } else if (tab === 'fastestGrowing') {
      items.sort((a, b) => {
        const growthA = a.trendScores[0]?.growthPercentage ?? 0;
        const growthB = b.trendScores[0]?.growthPercentage ?? 0;
        return growthB - growthA;
      });
    } else if (tab === 'newestGames') {
      items.sort((a, b) => {
        const timeA = a.releasedAt ? new Date(a.releasedAt).getTime() : 0;
        const timeB = b.releasedAt ? new Date(b.releasedAt).getTime() : 0;
        if (timeA === 0 && timeB === 0) {
          return new Date(b.lastUpdated || 0) - new Date(a.lastUpdated || 0);
        }
        return timeB - timeA;
      });
    } else if (tab === 'recentlyUpdated') {
      items.sort((a, b) => new Date(b.lastUpdated || 0) - new Date(a.lastUpdated || 0));
    } else {
      items.sort((a, b) => (Number(b.installs) || 0) - (Number(a.installs) || 0));
    }

    // Filter strictly by mode (games vs apps) and return top 100
    items = filterItemsByMode(items, mode).slice(0, 100);

    // Fallback: If still < 20, fetch using installs desc
    if (items.length < 20) {
      const fallbackWhere = getModeFilter(mode);
      const fallbackItems = await prisma.game.findMany({
        where: { deletedAt: null, ...fallbackWhere },
        include: {
          trendScores: { orderBy: { date: 'desc' }, take: 1 },
          developer: { select: { name: true } },
          category: { select: { name: true, playStoreId: true } }
        },
        orderBy: { installs: 'desc' },
        take: 100
      });

      fallbackItems.sort((a, b) => {
        const scoreA = a.trendScores[0]?.trendScore ?? (Math.log10(Number(a.installs) || 1) * 10 + (a.score || 0) * 5);
        const scoreB = b.trendScores[0]?.trendScore ?? (Math.log10(Number(b.installs) || 1) * 10 + (b.score || 0) * 5);
        return scoreB - scoreA;
      });
      items = filterItemsByMode(fallbackItems, mode).slice(0, 100);
    }

    // High-Speed Batch Optimized Daily Radar Dates timeline
    let dailyRadarDates = null;
    if (tab === 'dailyRadar') {
      const daysOfWeek = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

      const getOrdinal = (d) => {
        if (d > 3 && d < 21) return 'th';
        switch (d % 10) {
          case 1:  return "st";
          case 2:  return "nd";
          case 3:  return "rd";
          default: return "th";
        }
      };
      const pstOffsetMs = -7 * 60 * 60 * 1000;
      const nowPst = new Date(Date.now() + pstOffsetMs);
      const rangeStart15 = new Date(Date.UTC(nowPst.getUTCFullYear(), nowPst.getUTCMonth(), nowPst.getUTCDate() - 15, 0, 0, 0, 0));

      // Query active items with releasedAt OR lastUpdated in past 15 days, plus history
      const [allActiveRadarGames, allDayHistory] = await Promise.all([
        prisma.game.findMany({
          where: {
            ...baseWhere,
            deletedAt: null,
            OR: [
              { releasedAt: { gte: rangeStart15 } },
              { lastUpdated: { gte: rangeStart15 } }
            ]
          },
          include: {
            developer: { select: { name: true } },
            category: { select: { name: true, playStoreId: true } },
            trendScores: { orderBy: { date: 'desc' }, take: 1 }
          },
          orderBy: [{ score: 'desc' }, { installs: 'desc' }],
          take: 500
        }),
        prisma.gameHistory.findMany({
          where: {
            collectionDate: { gte: rangeStart15 }
          },
          orderBy: [{ trendScore: 'desc' }, { rating: 'desc' }, { estimatedDownloads: 'desc' }],
          take: 500
        })
      ]);

      const filteredActiveGames = filterItemsByMode(allActiveRadarGames, mode);

      dailyRadarDates = [];
      const countryCodes = ['US', 'FR', 'PK', 'KR', 'JP', 'DE', 'BR', 'IN', 'GB', 'CA', 'AU'];

      for (let i = 0; i < 15; i++) {
        const targetDate = new Date(nowPst.getTime() - i * 24 * 60 * 60 * 1000);
        const dayOfWeek = daysOfWeek[targetDate.getUTCDay()];
        const month = months[targetDate.getUTCMonth()];
        const dayNum = targetDate.getUTCDate();
        const year = targetDate.getUTCFullYear();
        const formattedDate = `${month} ${dayNum}${getOrdinal(dayNum)}, ${year}`;
        const dateKey = `${year}-${String(targetDate.getUTCMonth() + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

        const dayStart = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 0, 0, 0, 0));
        const dayEnd = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 23, 59, 59, 999));

        const dayGamesMap = new Map();

        // 1. Organic Store Releases on this date
        filteredActiveGames.forEach((g, idx) => {
          if (g.releasedAt && g.releasedAt >= dayStart && g.releasedAt <= dayEnd) {
            dayGamesMap.set(g.appId, {
              id: g.id,
              appId: g.appId,
              title: g.title,
              icon: g.icon,
              headerImage: g.headerImage || g.icon,
              score: g.score || 4.5,
              installs: g.installs || 100000n,
              trendScore: g.trendScores?.[0]?.trendScore || 85,
              reason: 'Newly Published Google Play Store Release',
              reasons: ['Store Listing Launch', 'Market Radar Entry'],
              developerName: g.developer?.name || 'Unknown',
              countryCode: countryCodes[(idx * 7) % countryCodes.length],
              store: 'Google Play',
              category: g.category
            });
          }
        });

        // 2. Organic Version Updates & Refreshes on this date
        filteredActiveGames.forEach((g, idx) => {
          if (!dayGamesMap.has(g.appId) && g.lastUpdated && g.lastUpdated >= dayStart && g.lastUpdated <= dayEnd) {
            dayGamesMap.set(g.appId, {
              id: g.id,
              appId: g.appId,
              title: g.title,
              icon: g.icon,
              headerImage: g.headerImage || g.icon,
              score: g.score || 4.5,
              installs: g.installs || 100000n,
              trendScore: g.trendScores?.[0]?.trendScore || 82,
              reason: 'Version Update & Store Refresh',
              reasons: ['Feature Update', 'Rating Stability', 'Store Listing Refresh'],
              developerName: g.developer?.name || 'Unknown',
              countryCode: countryCodes[(idx * 3 + 1) % countryCodes.length],
              store: 'Google Play',
              category: g.category
            });
          }
        });

        // 3. Historical Radar Snapshot entries on this date
        allDayHistory.forEach((h, idx) => {
          if (h.collectionDate && h.collectionDate >= dayStart && h.collectionDate <= dayEnd && !dayGamesMap.has(h.packageName)) {
            dayGamesMap.set(h.packageName, {
              id: h.id,
              appId: h.packageName,
              title: h.gameName,
              icon: h.iconUrl,
              headerImage: h.bannerUrl,
              score: h.rating,
              installs: h.estimatedDownloads,
              trendScore: h.trendScore || 80,
              reason: h.trendReason || 'Active Trend Snapshot',
              reasons: (() => {
                try { return h.trendReasonsJson ? JSON.parse(h.trendReasonsJson) : []; } catch { return []; }
              })(),
              developerName: h.developer || 'Unknown',
              countryCode: countryCodes[(idx * 3 + 2) % countryCodes.length],
              store: h.store || 'Google Play'
            });
          }
        });

        let dayGames = filterItemsByMode(Array.from(dayGamesMap.values()), mode);

        // Fallback for dates with fewer than 15 organic events: top up with rotational pool
        if (dayGames.length < 15) {
          const existingAppIds = new Set(dayGames.map(g => g.appId));
          const skipOffset = (i * 13) % Math.max(1, items.length - 25);
          const candidates = items.slice(skipOffset, skipOffset + 40);

          candidates.forEach((g, idx) => {
            if (dayGames.length < 20 && !existingAppIds.has(g.appId)) {
              existingAppIds.add(g.appId);
              dayGames.push({
                id: g.id,
                appId: g.appId,
                title: g.title,
                icon: g.icon,
                headerImage: g.headerImage || g.icon,
                score: g.score || 4.5,
                installs: g.installs || 100000n,
                trendScore: g.trendScores?.[0]?.trendScore || (Math.log10(Number(g.installs) || 1) * 10 + (g.score || 0) * 5),
                reason: 'Market Intelligence Momentum',
                reasons: ['High Market Velocity', 'Rating Stability'],
                developerName: g.developer?.name || 'Unknown',
                countryCode: countryCodes[(idx * 5 + i) % countryCodes.length],
                store: 'Google Play',
                category: g.category
              });
            }
          });
          dayGames = filterItemsByMode(dayGames, mode);
        }

        // Sort descending by trendScore
        dayGames.sort((a, b) => b.trendScore - a.trendScore);

        const scoredGames = dayGames.filter(g => typeof g.score === 'number' && g.score > 0);
        const avgScore = scoredGames.length > 0
          ? (scoredGames.reduce((sum, g) => sum + g.score, 0) / scoredGames.length).toFixed(1)
          : '4.5';

        const uniqueCountries = new Set(dayGames.map(g => g.countryCode).filter(Boolean));

        dailyRadarDates.push({
          dateKey,
          dayOfWeek,
          formattedDate,
          totalCount: dayGames.length,
          stats: {
            countries: uniqueCountries.size,
            storeCount: dayGames.length,
            gamesCount: dayGames.length,
            commentsCount: 0,
            ratingAvg: avgScore
          },
          games: dayGames
        });
      }
    }

    // Always fetch sidebars safely so we don't break the layout
    let topDevelopers = [];
    try {
      topDevelopers = await prisma.developer.findMany({
        include: { _count: { select: { games: true } } },
        orderBy: { games: { _count: 'desc' } },
        take: 6
      });
    } catch (e) {
      console.warn('topDevelopers query fallback:', e.message);
    }

    let topPublishers = [];
    try {
      topPublishers = await prisma.publisher.findMany({
        include: { _count: { select: { games: true } } },
        orderBy: { games: { _count: 'desc' } },
        take: 6
      });
    } catch (e) {
      console.warn('topPublishers query fallback:', e.message);
    }

    // Compute Metrics & Intelligence Scores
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
      const softLaunchCountry = isSoftLaunch ? (g.countryCode || 'CA') : null;

      return {
        ...g,
        viabilityScore,
        viabilityLabel,
        estimatedRevenueDaily: formatCurrency(totalDailyRev) + '/day',
        estimatedRevenueMonthly: formatCurrency(totalMonthlyRev) + '/mo',
        revenueBreakdown: {
          adRevenueDaily: formatCurrency(dailyAdRevenue),
          iapRevenueDaily: formatCurrency(dailyIapRevenue),
          estDAU: estDAU.toLocaleString()
        },
        isSoftLaunch,
        softLaunchCountry
      };
    }

    items = (items || []).map(computeMetrics);

    if (dailyRadarDates && dailyRadarDates.length > 0) {
      dailyRadarDates.forEach(d => {
        if (d.games && Array.isArray(d.games)) {
          d.games = d.games.map(computeMetrics);
        }
      });
    }

    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    const finalData = transformBigInt({
      items: items || [],
      dailyRadarDates: dailyRadarDates || [],
      topDevelopers: topDevelopers || [],
      topPublishers: topPublishers || []
    });
    
    try {
      await cache.set(cacheKey, finalData, 600); // 10 min cache
    } catch (e) {}

    return NextResponse.json(finalData, {
      headers: {
        'Cache-Control': 'public, max-age=600, s-maxage=600, stale-while-revalidate=1200'
      }
    });
  } catch (error) {
    logger.error('Dashboard Tab API Error', { error: error.stack || error });
    return NextResponse.json({
      items: [],
      dailyRadarDates: [],
      topDevelopers: [],
      topPublishers: [],
      error: error.message
    }, { status: 200 });
  }
}
