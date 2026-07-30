import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';
import { ensureDatabaseSeeded } from '@/lib/autoSeed';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request) {
  try {
    await ensureDatabaseSeeded(prisma);
    const { searchParams } = new URL(request.url);
    const tab = searchParams.get('tab') || 'trending';
    const mode = searchParams.get('mode') || 'all';
    const range = searchParams.get('range') || '30d';

    const categoryParam = searchParams.get('category') || 'All Games';
    const countryParam = searchParams.get('country') || 'us';
    const customStart = searchParams.get('customStart') || '';
    const customEnd = searchParams.get('customEnd') || '';
    const keywordParam = searchParams.get('keyword') || '';

    const country = searchParams.get('country');
    const isCountryFilter = Boolean(country && country.toUpperCase() !== 'ALL' && country.toUpperCase() !== 'GLOBAL');
    const targetCountryCode = isCountryFilter ? country.toUpperCase() : null;
    const cacheKey = `api:dashboard:tab_FRESH_V28:${tab}:${mode}:${range}:${categoryParam}:${countryParam}:${customStart}:${customEnd}:${keywordParam}`;
    try {
      const cachedData = await cache.get(cacheKey);
      if (cachedData && !cachedData.error && cachedData.items && cachedData.items.length > 0) {
        return NextResponse.json(cachedData);
      }
    } catch (e) {}

    // 1. Build Base Where Clause
    const baseWhere = { deletedAt: null };
    
    if (keywordParam) {
      const kw = keywordParam.trim().toLowerCase();
      baseWhere.OR = [
        { title: { contains: kw } },
        { description: { contains: kw } },
        { aiAnalysis: { keywords: { contains: kw } } }
      ];
    }
    
    const nonGameAppCategoryIds = [
      'SPORTS', 'PRODUCTIVITY', 'TOOLS', 'FINANCE', 'SHOPPING', 'COMMUNICATION', 
      'SOCIAL', 'BUSINESS', 'HEALTH_AND_FITNESS', 'BOOKS_AND_REFERENCE', 'ENTERTAINMENT', 
      'PHOTOGRAPHY', 'MAPS_AND_NAVIGATION', 'TRAVEL_AND_LOCAL', 'WEATHER', 'NEWS_AND_MAGAZINES', 
      'AUTO_AND_VEHICLES', 'FOOD_AND_DRINK', 'HOUSE_AND_HOME', 'LIFESTYLE', 'BEAUTY', 
      'EVENTS', 'PARENTING', 'LIBRARIES_AND_DEMO', 'MEDICAL', 'EDUCATION'
    ];

    if (mode === 'games') {
      baseWhere.category = {
        OR: [
          { playStoreId: { startsWith: 'GAME_' } },
          { name: { in: ['RPG', 'Action', 'Puzzle', 'Strategy', 'Adventure', 'Simulation', 'Trivia', 'Board', 'Casual', 'Role Playing', 'Arcade', 'Music', 'Word', 'Card', 'Racing'] } }
        ],
        AND: [
          { playStoreId: { notIn: nonGameAppCategoryIds } }
        ]
      };
    } else if (mode === 'apps') {
      baseWhere.category = {
        playStoreId: { in: nonGameAppCategoryIds }
      };
    }

    // Additional Mode Category / Country logic
    const category = searchParams.get('category');
    // Re-use customStart and customEnd declared above

    if (category && category !== 'All Games' && category !== 'All Apps' && category !== 'All') {
      const catLower = category.toLowerCase();
      if (catLower === 'hypercasual') {
        const catCondition = baseWhere.category;
        delete baseWhere.category;
        baseWhere.AND = [
          ...(catCondition ? [{ category: catCondition }] : []),
          {
            OR: [
              { category: { name: 'Casual' } },
              { category: { name: 'Arcade' } },
              { aiAnalysis: { subGenre: { contains: 'hyper' } } },
              { aiAnalysis: { keywords: { contains: 'hyper' } } },
              { aiAnalysis: { genre: { contains: 'hyper' } } },
              { description: { contains: 'hyper' } },
              { title: { contains: 'hyper' } }
            ]
          }
        ];
      } else if (catLower === 'roblox style' || catLower === 'roblox') {
        const catCondition = baseWhere.category;
        delete baseWhere.category;
        baseWhere.AND = [
          ...(catCondition ? [{ category: catCondition }] : []),
          {
            OR: [
              { title: { contains: 'Roblox' } },
              { title: { contains: 'Minecraft' } },
              { title: { contains: 'Toca' } },
              { title: { contains: 'Avatar' } },
              { title: { contains: 'Stumble' } },
              { title: { contains: 'Block Craft' } },
              { title: { contains: 'World Craft' } },
              { title: { contains: 'Melon Sandbox' } },
              { title: { contains: 'Crafting' } },
              { title: { contains: 'Skins Maker' } },
              { description: { contains: 'roblox' } },
              { description: { contains: 'minecraft' } },
              { description: { contains: 'sandbox game' } },
              { description: { contains: 'building game' } },
              { description: { contains: 'block craft' } },
              { description: { contains: 'user generated' } },
              { description: { contains: 'user-generated' } },
              { description: { contains: 'avatar world' } },
              { description: { contains: 'toca boca' } },
              { aiAnalysis: { keywords: { contains: 'roblox' } } },
              { aiAnalysis: { keywords: { contains: 'sandbox' } } },
              { aiAnalysis: { subGenre: { contains: 'sandbox' } } },
              { aiAnalysis: { mechanics: { contains: 'sandbox' } } }
            ]
          }
        ];
      } else {
        baseWhere.category = {
          ...baseWhere.category,
          name: category
        };
      }
    }

    // 2. Apply Time Range Filter
    let dateFilter = null;
    let dateFilterEnd = null;
    const now = new Date();
    
    if (range === '1d') dateFilter = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000);
    else if (range === '7d') dateFilter = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    else if (range === '30d') dateFilter = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    else if (range === '60d') dateFilter = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
    else if (range === '90d') dateFilter = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    else if (range === 'this_month') {
      dateFilter = new Date(now.getFullYear(), now.getMonth(), 1);
    }
    else if (range === 'last_month') {
      dateFilter = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      dateFilterEnd = new Date(now.getFullYear(), now.getMonth(), 0);
    }
    else if (range === 'custom' && customStart) {
      dateFilter = new Date(customStart);
      if (customEnd) {
        dateFilterEnd = new Date(customEnd);
      }
    }

    // Fallback: If it's a general trend/score list, we filter by lastUpdated so we only see active apps in that timeframe.
    // If it's newestGames, we filter strictly by releasedAt.
    if (dateFilter && (tab === 'newestGames' || tab === 'recentlyUpdated' || range === 'custom')) {
      const timeField = tab === 'newestGames' ? 'releasedAt' : 'lastUpdated';
      baseWhere[timeField] = { gte: dateFilter };
      if (dateFilterEnd) {
        baseWhere[timeField].lte = dateFilterEnd;
      }
    } else if (tab === 'newestGames') {
      baseWhere.releasedAt = { not: null };
    } else if (tab === 'recentlyUpdated') {
      baseWhere.lastUpdated = { not: null };
    }

    // 3. Fetch Data based on Tab helper
    async function fetchItems(whereClause) {
      if (targetCountryCode) {
        const rankings = await prisma.rankingHistory.findMany({
          where: {
            country: { code: targetCountryCode },
            game: whereClause
          },
          include: {
            game: {
              include: {
                trendScores: { orderBy: { date: 'desc' }, take: 1 },
                developer: { select: { name: true } }
              }
            }
          },
          orderBy: { rank: 'asc' },
          take: 100
        });

        const seen = new Set();
        let list = [];
        for (const r of rankings) {
          if (r.game && !seen.has(r.game.id)) {
            seen.add(r.game.id);
            list.push(r.game);
          }
        }

        if (tab === 'fastestGrowing') {
          list.sort((a, b) => (b.trendScores[0]?.growthPercentage || 0) - (a.trendScores[0]?.growthPercentage || 0));
        } else if (tab === 'dailyRadar') {
          list = list.filter(g => (g.score || 0) >= 4.2);
        } else if (tab === 'newestGames') {
          list.sort((a, b) => new Date(b.releasedAt || 0) - new Date(a.releasedAt || 0));
        } else if (tab === 'recentlyUpdated') {
          list.sort((a, b) => new Date(b.lastUpdated || 0) - new Date(a.lastUpdated || 0));
        }
        return list;
      }

      if (tab === 'trending') {
        let list = await prisma.game.findMany({
          where: whereClause,
          include: { trendScores: { orderBy: { date: 'desc' }, take: 1 }, developer: { select: { name: true } } },
          orderBy: [{ score: 'desc' }, { installs: 'desc' }],
          take: 100
        });
        list.sort((a, b) => (b.trendScores[0]?.trendScore || 0) - (a.trendScores[0]?.trendScore || 0));
        return list;
      } else if (tab === 'fastestGrowing') {
        let list = await prisma.game.findMany({
          where: whereClause,
          include: { trendScores: { orderBy: { date: 'desc' }, take: 1 }, developer: { select: { name: true } } },
          orderBy: { installs: 'desc' },
          take: 100
        });
        list.sort((a, b) => (b.trendScores[0]?.growthPercentage || 0) - (a.trendScores[0]?.growthPercentage || 0));
        return list;
      } else if (tab === 'dailyRadar') {
        let list = await prisma.game.findMany({
          where: { ...whereClause },
          include: { 
            trendScores: { orderBy: { date: 'desc' }, take: 1 }, 
            developer: { select: { name: true } },
            rankingHistory: { take: 1, select: { country: { select: { code: true } } } }
          },
          take: 300
        });
        list.sort((a, b) => (b.trendScores[0]?.trendScore || 0) - (a.trendScores[0]?.trendScore || 0));
        return list;
      } else if (tab === 'newestGames') {
        return await prisma.game.findMany({
          where: whereClause,
          include: { trendScores: { orderBy: { date: 'desc' }, take: 1 }, developer: { select: { name: true } } },
          orderBy: { releasedAt: 'desc' },
          take: 100
        });
      } else if (tab === 'recentlyUpdated') {
        return await prisma.game.findMany({
          where: whereClause,
          include: { trendScores: { orderBy: { date: 'desc' }, take: 1 }, developer: { select: { name: true } } },
          orderBy: { lastUpdated: 'desc' },
          take: 100
        });
      }
      return [];
    }

    let items = await fetchItems(baseWhere);

    // Fallback: If fewer than 10 items returned, fetch top games/apps matching mode so dashboard always renders rich data
    if (!items || items.length < 10) {
      try {
        const fallbackWhere = { deletedAt: null };
        if (mode === 'games') {
          fallbackWhere.category = {
            OR: [
              { playStoreId: { startsWith: 'GAME_' } },
              { name: { in: ['RPG', 'Action', 'Puzzle', 'Strategy', 'Adventure', 'Simulation', 'Trivia', 'Board', 'Casual', 'Role Playing', 'Arcade', 'Music', 'Word', 'Card', 'Racing'] } }
            ],
            AND: [
              { playStoreId: { notIn: nonGameAppCategoryIds } }
            ]
          };
        } else if (mode === 'apps') {
          fallbackWhere.category = {
            playStoreId: { in: nonGameAppCategoryIds }
          };
        }
        items = await prisma.game.findMany({
          where: fallbackWhere,
          include: { trendScores: { orderBy: { date: 'desc' }, take: 1 }, developer: { select: { name: true } } },
          orderBy: [{ score: 'desc' }, { installs: 'desc' }],
          take: 100
        });
      } catch (e) {
        items = [];
      }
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

        // Start and End of the 24-hour target date using UTC
        const dayStart = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 0, 0, 0, 0));
        const dayEnd = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 23, 59, 59, 999));

        // Query gameHistory table for snapshots taken on/for this target date sorted by trendScore DESC
        let dayHistoryRaw = await prisma.gameHistory.findMany({
          where: {
            collectionDate: { gte: dayStart, lte: dayEnd }
          },
          orderBy: [{ trendScore: 'desc' }, { rating: 'desc' }, { estimatedDownloads: 'desc' }],
          take: 20
        });

        // Fallback: If fewer than 12 snapshots exist for that exact date, query top history snapshots
        if (dayHistoryRaw.length < 12) {
          const existingPkgNames = new Set(dayHistoryRaw.map(h => h.packageName));
          const fillHistory = await prisma.gameHistory.findMany({
            where: {
              packageName: { notIn: Array.from(existingPkgNames) }
            },
            orderBy: [{ trendScore: 'desc' }, { rating: 'desc' }, { estimatedDownloads: 'desc' }],
            take: 18 - dayHistoryRaw.length
          });
          dayHistoryRaw = [...dayHistoryRaw, ...fillHistory];
        }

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

        // Ensure sorted by trendScore descending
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
