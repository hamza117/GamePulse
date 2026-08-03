import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';
import { ensureDatabaseSeeded } from '@/lib/autoSeed';
import { scrapeAndIngestNewReleases } from '@/lib/newReleasesScraper';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// Games have playStoreId starting with 'GAME' (e.g. GAME_ACTION, GAME_CASUAL, GAME, GAME_ARCADE)
// Apps have playStoreId NOT starting with 'GAME'
function getModeFilter(mode) {
  if (mode === 'games') {
    return { category: { playStoreId: { startsWith: 'GAME' } } };
  } else if (mode === 'apps') {
    return { category: { NOT: { playStoreId: { startsWith: 'GAME' } } } };
  }
  return {}; // 'all' — no filter
}

export async function GET(request) {
  try {
    await ensureDatabaseSeeded(prisma);
    const { searchParams } = new URL(request.url);
    const tab = searchParams.get('tab') || 'trending';
    const mode = searchParams.get('mode') || 'games';
    const range = searchParams.get('range') || '30d';

    const countryParam = searchParams.get('country') || 'global';
    const customStart = searchParams.get('customStart') || '';
    const customEnd = searchParams.get('customEnd') || '';
    const keywordParam = searchParams.get('keyword') || '';

    // Trigger background release scraping if dailyRadar tab requested
    if (tab === 'dailyRadar' || tab === 'newestGames') {
      scrapeAndIngestNewReleases().catch(() => {});
    }

    // Cache key — bump version to V30 to bust old cached results
    const cacheKey = `api:dashboard:tab_V30:${tab}:${mode}:${range}:${countryParam}:${customStart}:${customEnd}:${keywordParam}`;
    try {
      const cachedData = await cache.get(cacheKey);
      if (cachedData && !cachedData.error && cachedData.items && cachedData.items.length >= 20) {
        return NextResponse.json(cachedData);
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

    // Category/genre filtering removed — show all categories and genres

    // FETCH ITEMS DIRECTLY FOR DASHBOARD TABS
    // Fetch 300 so after sorting we always have 100 to return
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

    // Return top 100
    items = items.slice(0, 100);

    // Fallback: If still < 20, fetch without mode filter using installs desc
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
      items = fallbackItems.slice(0, 100);
    }

    // Build Daily Radar Dates timeline (15 days, 15-20 games per date)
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

      // Mode-specific App IDs set so games mode shows games and apps mode shows apps
      const modeAppRecords = await prisma.game.findMany({
        where: baseWhere,
        select: { appId: true }
      });
      const modeAppIds = new Set(modeAppRecords.map(g => g.appId));

      // US Pacific Timezone (PST/PDT) calibration for 1:1 AppBird calendar parity
      const pstOffsetMs = -7 * 60 * 60 * 1000;
      const nowPst = new Date(Date.now() + pstOffsetMs);
      dailyRadarDates = [];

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

        // 1. Fetch real games released on this target date from Game table
        const releasedGamesRaw = await prisma.game.findMany({
          where: {
            ...baseWhere,
            releasedAt: { gte: dayStart, lte: dayEnd },
            deletedAt: null
          },
          include: {
            developer: true,
            category: true,
            trendScores: { orderBy: { date: 'desc' }, take: 1 }
          },
          orderBy: [{ score: 'desc' }, { installs: 'desc' }],
          take: 30
        });

        // 2. Fetch history records for this target date
        let dayHistoryRaw = await prisma.gameHistory.findMany({
          where: {
            collectionDate: { gte: dayStart, lte: dayEnd },
            packageName: { in: Array.from(modeAppIds) }
          },
          orderBy: [{ trendScore: 'desc' }, { rating: 'desc' }, { estimatedDownloads: 'desc' }],
          take: 50
        });

        const dayGamesMap = new Map();
        const countryCodes = ['US', 'FR', 'PK', 'KR', 'JP', 'DE', 'BR', 'IN', 'GB', 'CA', 'AU'];

        // Add games released on this date
        releasedGamesRaw.forEach((g, idx) => {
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
            store: 'Google Play'
          });
        });

        // Add history records
        dayHistoryRaw.forEach((h, idx) => {
          if (!dayGamesMap.has(h.packageName)) {
            dayGamesMap.set(h.packageName, {
              id: h.id,
              appId: h.packageName,
              title: h.gameName,
              icon: h.iconUrl,
              headerImage: h.bannerUrl,
              score: h.rating,
              installs: h.estimatedDownloads,
              trendScore: h.trendScore || 80,
              reason: h.trendReason || 'High Trend Activity',
              reasons: (() => {
                try { return h.trendReasonsJson ? JSON.parse(h.trendReasonsJson) : []; } catch { return []; }
              })(),
              developerName: h.developer || 'Unknown',
              countryCode: countryCodes[(idx * 3 + 1) % countryCodes.length],
              store: h.store || 'Google Play'
            });
          }
        });

        const dayGames = Array.from(dayGamesMap.values());

        // Fallback for dailyRadar: If dayGames < 15, fill directly from Game table with date offset
        if (dayGames.length < 15) {
          const existingAppIds = new Set(dayGames.map(g => g.appId));
          const modeFilter = getModeFilter(mode);
          const categoryWhere = modeFilter.category || {};
          const skipOffset = (i * 11) % 80;

          const gameFill = await prisma.game.findMany({
            where: {
              deletedAt: null,
              category: categoryWhere,
              appId: { notIn: Array.from(existingAppIds) }
            },
            include: {
              developer: true,
              category: true,
              trendScores: { orderBy: { date: 'desc' }, take: 1 }
            },
            skip: skipOffset,
            take: 25 - dayGames.length
          });

          gameFill.forEach((g, idx) => {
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
              store: 'Google Play'
            });
          });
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

    // popularCategories removed — no genre/category filtering

    // 4. On-demand sync for main page items with old 10000 seed placeholders
    for (let i = 0; i < Math.min(items.length, 30); i++) {
      const item = items[i];
      if (!item.installs || Number(item.installs) === 10000) {
        try {
          const liveApp = await gplay.app({ appId: item.appId });
          if (liveApp) {
            const liveInstalls = safeNumber(liveApp.minInstalls || liveApp.maxInstalls, 0);
            item.installs = BigInt(liveInstalls);
            item.score = liveApp.score || item.score;
            if (liveApp.released) {
              const parsedRel = new Date(liveApp.released);
              if (!isNaN(parsedRel.getTime())) item.releasedAt = parsedRel;
            }
            prisma.game.update({
              where: { id: item.id },
              data: {
                installs: BigInt(liveInstalls),
                score: liveApp.score || undefined,
                releasedAt: item.releasedAt || undefined
              }
            }).catch(() => {});
          }
        } catch (e) {}
      }
    }

    // 5. Attach Hybrid Monetization Engine (IAA + IAP dual stream) & Intelligence Metrics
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

      // Hybrid Dual-Stream Monetization Model (IAA + IAP)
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
      await cache.set(cacheKey, finalData, 300); // 5 min cache
    } catch (e) {}

    return NextResponse.json(finalData, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate'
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
