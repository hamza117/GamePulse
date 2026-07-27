import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';

const gplay = require('google-play-scraper').default || require('google-play-scraper');

async function autoIngestPlayStoreGames() {
  try {
    const categories = ['GAME_ACTION', 'GAME_ARCADE', 'GAME_CASUAL', 'GAME_PUZZLE', 'GAME_STRATEGY', 'GAME_SIMULATION', 'GAME_RACING', 'APPLICATION'];
    const randomCat = categories[Math.floor(Math.random() * categories.length)];

    const liveApps = await gplay.list({
      category: randomCat,
      collection: gplay.collection.TOP_FREE,
      num: 25
    }).catch(() => []);

    for (const app of liveApps) {
      if (!app || !app.appId) continue;

      let dev = await prisma.developer.findFirst({ where: { name: app.developer || 'Unknown' } });
      if (!dev) {
        dev = await prisma.developer.create({ data: { name: app.developer || 'Unknown' } });
      }

      let category = await prisma.category.findUnique({ where: { playStoreId: app.genreId || 'GAME_ARCADE' } });
      if (!category) {
        category = await prisma.category.create({ data: { playStoreId: app.genreId || 'GAME_ARCADE', name: app.genre || 'Games' } });
      }

      const minInstalls = app.minInstalls || (app.installs ? parseInt(app.installs.replace(/[^0-9]/g, '')) : 10000) || 10000;
      const now = new Date();

      await prisma.game.upsert({
        where: { appId: app.appId },
        update: {
          title: app.title,
          icon: app.icon,
          headerImage: app.headerImage || app.icon,
          score: app.score || 4.5,
          installs: BigInt(minInstalls),
          description: app.summary || app.description || '',
          developerId: dev.id,
          categoryId: category.id
        },
        create: {
          appId: app.appId,
          title: app.title,
          icon: app.icon,
          headerImage: app.headerImage || app.icon,
          score: app.score || 4.5,
          installs: BigInt(minInstalls),
          description: app.summary || app.description || '',
          releasedAt: now,
          lastUpdated: now,
          createdAt: now,
          developerId: dev.id,
          categoryId: category.id
        }
      });
    }
  } catch (err) {
    logger.warn('Live Play Store auto-ingest handled:', err.message);
  }
}

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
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
    const cacheKey = `api:dashboard:tab_v11:${tab}:${mode}:${range}:${categoryParam}:${countryParam}:${customStart}:${customEnd}:${keywordParam}`;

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
    
    if (mode === 'games') {
      baseWhere.category = { playStoreId: { startsWith: 'GAME_' } };
    } else if (mode === 'apps') {
      baseWhere.category = { playStoreId: { not: { startsWith: 'GAME_' } } };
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
    const timeField = tab === 'newestGames' ? 'releasedAt' : 'lastUpdated';
    
    if (dateFilter) {
      baseWhere[timeField] = { gte: dateFilter };
      if (dateFilterEnd) {
        baseWhere[timeField].lte = dateFilterEnd;
      }
    } else if (tab === 'newestGames') {
      // For 'All Time', just ensure releasedAt is present so we can sort by it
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
        return await prisma.game.findMany({
          where: { ...whereClause, score: { gte: 4.0 } },
          include: { 
            trendScores: { orderBy: { date: 'desc' }, take: 1 }, 
            developer: { select: { name: true } },
            rankingHistory: { take: 1, select: { country: { select: { code: true } } } }
          },
          orderBy: [{ score: 'desc' }, { installs: 'desc' }],
          take: 300
        });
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

    // Trigger background live Play Store auto-ingestion for organic continuous discovery
    autoIngestPlayStoreGames().catch(() => {});

    let items = await fetchItems(baseWhere);

    // Fallback: If a specific category or country filter is requested and strict date filter returned too few items (<15), fetch matching games for that country/category without strict date restriction
    const isFiltered = (category && category !== 'All Games' && category !== 'All Apps' && category !== 'All') || isCountryFilter;
    if (items.length < 15 && isFiltered) {
      const fallbackWhere = { ...baseWhere };
      delete fallbackWhere[timeField];
      items = await fetchItems(fallbackWhere);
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

        // Query database for games active/updated/released on or as of this target date
        let dayGamesRaw = await prisma.game.findMany({
          where: {
            ...baseWhere,
            OR: [
              { lastUpdated: { gte: dayStart, lte: dayEnd } },
              { releasedAt: { gte: dayStart, lte: dayEnd } },
              { createdAt: { gte: dayStart, lte: dayEnd } }
            ]
          },
          include: {
            developer: { select: { name: true } },
            rankingHistory: { take: 1, select: { country: { select: { code: true } } } }
          },
          orderBy: [{ score: 'desc' }, { installs: 'desc' }],
          take: 20
        });

        // Organic Fallback: If fewer than 12 games were directly updated on that exact 24h window,
        // include top active games as of that date (lastUpdated <= dayEnd) to ensure full radar coverage
        if (dayGamesRaw.length < 12) {
          const fallbackDateWhere = { ...baseWhere };
          delete fallbackDateWhere[timeField];
          fallbackDateWhere.lastUpdated = { lte: dayEnd };

          const existingIds = new Set(dayGamesRaw.map(g => g.id));
          const fillItems = await prisma.game.findMany({
            where: {
              ...fallbackDateWhere,
              id: { notIn: Array.from(existingIds) }
            },
            include: {
              developer: { select: { name: true } },
              rankingHistory: { take: 1, select: { country: { select: { code: true } } } }
            },
            orderBy: [{ score: 'desc' }, { installs: 'desc' }],
            take: 18 - dayGamesRaw.length
          });

          dayGamesRaw = [...dayGamesRaw, ...fillItems];
        }

        const dayGames = dayGamesRaw.map((g) => {
          const realCountry = g.rankingHistory?.[0]?.country?.code;
          return {
            id: g.id,
            appId: g.appId,
            title: g.title,
            icon: g.icon,
            headerImage: g.headerImage,
            score: g.score,
            installs: g.installs,
            developer: g.developer,
            developerName: g.developer?.name || 'Unknown',
            countryCode: targetCountryCode || realCountry || 'US',
            store: 'playstore'
          };
        });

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

    // Always fetch sidebars so we don't break the layout
    const topDevelopers = await prisma.developer.findMany({
      include: { _count: { select: { games: true } } },
      orderBy: { games: { _count: 'desc' } },
      take: 6
    });

    const topPublishers = await prisma.publisher.findMany({
      include: { _count: { select: { games: true } } },
      orderBy: { games: { _count: 'desc' } },
      take: 6
    });

    const categories = await prisma.aIAnalysis.groupBy({
      by: ['genre'],
      _count: { genre: true },
      orderBy: { _count: { genre: 'desc' } },
      take: 8
    });
    const popularCategories = categories.filter(c => c.genre !== 'N/A' && c.genre !== null);

    // 4. Format & Cache
    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    const finalData = transformBigInt({
      items,
      dailyRadarDates,
      topDevelopers,
      topPublishers,
      popularCategories
    });
    
    await cache.set(cacheKey, finalData, 300); // 5 min cache

    return NextResponse.json(finalData, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate'
      }
    });
  } catch (error) {
    logger.error('Dashboard Tab API Error', { error: error.stack || error });
    return NextResponse.json({ error: 'Failed to generate tab data' }, { status: 500 });
  }
}
