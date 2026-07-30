import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';
import { ensureDatabaseSeeded } from '@/lib/autoSeed';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const nonGameCategories = [
  'SPORTS', 'PRODUCTIVITY', 'TOOLS', 'FINANCE', 'SHOPPING', 'COMMUNICATION', 
  'SOCIAL', 'BUSINESS', 'HEALTH_AND_FITNESS', 'BOOKS_AND_REFERENCE', 'ENTERTAINMENT', 
  'PHOTOGRAPHY', 'MAPS_AND_NAVIGATION', 'TRAVEL_AND_LOCAL', 'WEATHER', 'NEWS_AND_MAGAZINES', 
  'AUTO_AND_VEHICLES', 'FOOD_AND_DRINK', 'HOUSE_AND_HOME', 'LIFESTYLE', 'BEAUTY', 
  'EVENTS', 'PARENTING', 'LIBRARIES_AND_DEMO', 'MEDICAL', 'EDUCATION'
];

export async function GET(request) {
  try {
    await ensureDatabaseSeeded(prisma);
    const { searchParams } = new URL(request.url);
    const tab = searchParams.get('tab') || 'trending';
    const mode = searchParams.get('mode') || 'games';
    const range = searchParams.get('range') || '30d';

    const categoryParam = searchParams.get('category') || 'All Games';
    const countryParam = searchParams.get('country') || 'global';
    const customStart = searchParams.get('customStart') || '';
    const customEnd = searchParams.get('customEnd') || '';
    const keywordParam = searchParams.get('keyword') || '';

    // Cache key
    const cacheKey = `api:dashboard:tab_PURE_GAMES_V10:${tab}:${mode}:${range}:${categoryParam}:${countryParam}:${customStart}:${customEnd}:${keywordParam}`;
    try {
      const cachedData = await cache.get(cacheKey);
      if (cachedData && !cachedData.error && cachedData.items && cachedData.items.length >= 20) {
        return NextResponse.json(cachedData);
      }
    } catch (e) {}

    // Base Where
    const baseWhere = { deletedAt: null };

    // Mode Filter: Pure Games vs Apps separation
    if (mode === 'games') {
      baseWhere.category = {
        playStoreId: { notIn: nonGameCategories }
      };
    } else if (mode === 'apps') {
      baseWhere.category = {
        playStoreId: { in: nonGameCategories }
      };
    }

    if (keywordParam) {
      const kw = keywordParam.trim().toLowerCase();
      baseWhere.OR = [
        { title: { contains: kw } },
        { description: { contains: kw } },
        { aiAnalysis: { keywords: { contains: kw } } }
      ];
    }

    // Category filter: ONLY apply if user selected a specific sub-category (not 'All Games', 'All Apps', 'All')
    const category = searchParams.get('category');
    if (category && category !== 'All Games' && category !== 'All Apps' && category !== 'All') {
      baseWhere.category = {
        ...baseWhere.category,
        name: category
      };
    }

    // FETCH ITEMS DIRECTLY FOR DASHBOARD TABS
    let items = await prisma.game.findMany({
      where: baseWhere,
      include: {
        trendScores: { orderBy: { date: 'desc' }, take: 1 },
        developer: { select: { name: true } },
        category: { select: { name: true, playStoreId: true } }
      },
      take: 200
    });

    // SORT ITEMS ACCORDING TO ACTIVE TAB
    if (tab === 'trending' || tab === 'fastestGrowing') {
      items.sort((a, b) => {
        const scoreA = a.trendScores[0]?.trendScore ?? (Math.log10(a.installs || 1) * 10 + (a.score || 0) * 5);
        const scoreB = b.trendScores[0]?.trendScore ?? (Math.log10(b.installs || 1) * 10 + (b.score || 0) * 5);
        return scoreB - scoreA;
      });
    } else if (tab === 'newestGames') {
      items.sort((a, b) => new Date(b.releasedAt || b.lastUpdated || 0) - new Date(a.releasedAt || a.lastUpdated || 0));
    } else if (tab === 'recentlyUpdated') {
      items.sort((a, b) => new Date(b.lastUpdated || 0) - new Date(a.lastUpdated || 0));
    } else {
      items.sort((a, b) => (b.installs || 0) - (a.installs || 0));
    }

    // Guarantee top 100 items
    items = items.slice(0, 100);

    // Guaranteed Fallback: If items < 20, fetch top items matching mode
    if (items.length < 20) {
      const fallbackCategoryWhere = mode === 'apps' 
        ? { playStoreId: { in: nonGameCategories } }
        : { playStoreId: { notIn: nonGameCategories } };

      const fallbackItems = await prisma.game.findMany({
        where: { deletedAt: null, category: fallbackCategoryWhere },
        include: {
          trendScores: { orderBy: { date: 'desc' }, take: 1 },
          developer: { select: { name: true } },
          category: { select: { name: true, playStoreId: true } }
        },
        take: 100
      });

      fallbackItems.sort((a, b) => {
        const scoreA = a.trendScores[0]?.trendScore ?? (Math.log10(a.installs || 1) * 10 + (a.score || 0) * 5);
        const scoreB = b.trendScores[0]?.trendScore ?? (Math.log10(b.installs || 1) * 10 + (b.score || 0) * 5);
        return scoreB - scoreA;
      });
      items = fallbackItems;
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

      const now = new Date();
      dailyRadarDates = [];

      for (let i = 0; i < 15; i++) {
        const targetDate = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const dayOfWeek = daysOfWeek[targetDate.getDay()];
        const month = months[targetDate.getMonth()];
        const dayNum = targetDate.getDate();
        const year = targetDate.getFullYear();
        const formattedDate = `${month} ${dayNum}${getOrdinal(dayNum)}, ${year}`;
        const dateKey = targetDate.toISOString().split('T')[0];

        const dayStart = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 0, 0, 0, 0));
        const dayEnd = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 23, 59, 59, 999));

        let dayHistoryRaw = await prisma.gameHistory.findMany({
          where: {
            collectionDate: { gte: dayStart, lte: dayEnd }
          },
          orderBy: [{ trendScore: 'desc' }, { rating: 'desc' }, { estimatedDownloads: 'desc' }],
          take: 50
        });

        const dayGames = dayHistoryRaw.map((h) => {
          return {
            id: h.id,
            appId: h.packageName,
            title: h.gameName,
            icon: h.iconUrl,
            headerImage: h.bannerUrl,
            score: h.rating,
            installs: h.estimatedDownloads,
            trendScore: h.trendScore || 0,
            reason: h.trendReason || 'High Trend Activity',
            reasons: (() => {
              try { return h.trendReasonsJson ? JSON.parse(h.trendReasonsJson) : []; } catch { return []; }
            })(),
            developerName: h.developer || 'Unknown',
            countryCode: h.country || 'US',
            store: h.store || 'Google Play'
          };
        });

        // Fallback for dailyRadar: If dayGames < 20, fill directly from Game table
        if (dayGames.length < 20) {
          const existingAppIds = new Set(dayGames.map(g => g.appId));
          const categoryWhere = mode === 'apps' 
            ? { playStoreId: { in: nonGameCategories } }
            : { playStoreId: { notIn: nonGameCategories } };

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
            take: 30 - dayGames.length
          });

          for (const g of gameFill) {
            dayGames.push({
              id: g.id,
              appId: g.appId,
              title: g.title,
              icon: g.icon,
              headerImage: g.headerImage || g.icon,
              score: g.score || 4.5,
              installs: g.installs || 100000n,
              trendScore: g.trendScores?.[0]?.trendScore || (Math.log10(g.installs || 1) * 10 + (g.score || 0) * 5),
              reason: 'Market Intelligence Momentum',
              reasons: ['High Market Velocity', 'Rating Stability'],
              developerName: g.developer?.name || 'Unknown',
              countryCode: 'US',
              store: 'Google Play'
            });
          }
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

    let popularCategories = [];
    try {
      const categories = await prisma.aIAnalysis.groupBy({
        by: ['genre'],
        _count: { genre: true },
        orderBy: { _count: { genre: 'desc' } },
        take: 8
      });
      popularCategories = categories.filter(c => c.genre !== 'N/A' && c.genre !== null);
    } catch (e) {
      console.warn('popularCategories query fallback:', e.message);
    }

    // 4. Format & Cache
    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    const finalData = transformBigInt({
      items: items || [],
      dailyRadarDates: dailyRadarDates || [],
      topDevelopers: topDevelopers || [],
      topPublishers: topPublishers || [],
      popularCategories: popularCategories || []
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
      popularCategories: [],
      error: error.message
    }, { status: 200 });
  }
}
