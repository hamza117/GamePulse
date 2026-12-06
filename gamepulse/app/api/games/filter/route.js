import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { calculateEstimatedRevenue } from '@/lib/historyService';
import { ensureDatabaseSeeded } from '@/lib/autoSeed';
import { getModeFilter, filterItemsByMode, getGameCategoryIds } from '@/lib/categoryHelper';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await ensureDatabaseSeeded(prisma);
    const { searchParams } = new URL(request.url);

    // Extract all 28+ filter parameters
    const released = searchParams.get('released'); // 'today', 'week', 'month'
    const updated = searchParams.get('updated');   // 'today', 'week'
    const isBreakout = searchParams.get('isBreakout'); // 'true', 'false'
    const sortBy = searchParams.get('sortBy') || 'trending'; // 'trending', 'revenue', 'downloads', 'growth', 'highestRated', 'lowestRated', 'highestReviews', 'lowestReviews', 'breakoutScore'
    
    const genre = searchParams.get('genre');
    const subGenre = searchParams.get('subGenre');
    const country = searchParams.get('country');
    const developer = searchParams.get('developer');
    const publisher = searchParams.get('publisher');
    const rawMode = searchParams.get('mode');
    const mode = rawMode === 'apps' ? 'apps' : 'games'; // strictly 'games' or 'apps'
    
    const priceType = searchParams.get('priceType'); // 'free', 'paid'
    const minPrice = searchParams.get('minPrice');
    const maxPrice = searchParams.get('maxPrice');
    
    const containsAds = searchParams.get('containsAds'); // 'true', 'false'
    const containsIAP = searchParams.get('containsIAP'); // 'true', 'false'
    const gameplay = searchParams.get('gameplay');       // 'offline', 'online'
    const earlyAccess = searchParams.get('earlyAccess'); // 'true', 'false'
    const keyword = searchParams.get('keyword');

    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const skip = (page - 1) * limit;

    // 1. Build Base Prisma Where Clause
    const catIds = await getGameCategoryIds(prisma);
    const where = { deletedAt: null, ...getModeFilter(mode, catIds) };
    const now = new Date();

    // Released Date Filters
    if (released === 'today') {
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      where.releasedAt = { gte: todayStart };
    } else if (released === 'week') {
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      where.releasedAt = { gte: weekAgo };
    } else if (released === 'month') {
      const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      where.releasedAt = { gte: monthAgo };
    }

    // Updated Date Filters
    if (updated === 'today') {
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      where.lastUpdated = { gte: todayStart };
    } else if (updated === 'week') {
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      where.lastUpdated = { gte: weekAgo };
    }

    // Breakout Filter
    if (isBreakout === 'true') {
      where.isBreakout = true;
    }

    // Genre & SubGenre Filters
    if (genre && genre !== 'All Games' && genre !== 'All') {
      where.category = { ...(where.category || {}), name: genre };
    }

    if (subGenre && subGenre !== 'All') {
      where.aiAnalysis = {
        ...where.aiAnalysis,
        subGenre: { contains: subGenre }
      };
    }

    // Developer & Publisher Filters
    if (developer && developer !== 'All') {
      where.developer = {
        OR: [
          { name: { contains: developer } },
          { id: developer }
        ]
      };
    }

    if (publisher && publisher !== 'All') {
      where.publisher = {
        OR: [
          { name: { contains: publisher } },
          { id: publisher }
        ]
      };
    }

    // Price Filters
    if (priceType === 'free') {
      where.price = 0;
    } else if (priceType === 'paid') {
      where.price = { gt: 0 };
    }

    if (minPrice || maxPrice) {
      where.price = {
        ...where.price,
        ...(minPrice ? { gte: parseFloat(minPrice) } : {}),
        ...(maxPrice ? { lte: parseFloat(maxPrice) } : {})
      };
    }

    // Monetization (Ads, IAP)
    if (containsAds === 'true') {
      where.aiAnalysis = {
        ...where.aiAnalysis,
        monetization: { contains: 'Ads' }
      };
    }

    if (containsIAP === 'true') {
      where.aiAnalysis = {
        ...where.aiAnalysis,
        monetization: { contains: 'IAP' }
      };
    }

    // Gameplay (Offline / Online / Early Access)
    if (gameplay === 'offline') {
      where.OR = [
        ...(where.OR || []),
        { description: { contains: 'offline' } },
        { aiAnalysis: { keywords: { contains: 'offline' } } }
      ];
    } else if (gameplay === 'online') {
      where.OR = [
        ...(where.OR || []),
        { description: { contains: 'multiplayer' } },
        { description: { contains: 'online' } },
        { aiAnalysis: { keywords: { contains: 'multiplayer' } } }
      ];
    }

    if (earlyAccess === 'true') {
      where.OR = [
        ...(where.OR || []),
        { title: { contains: 'Early Access' } },
        { title: { contains: 'Unreleased' } },
        { description: { contains: 'early access' } }
      ];
    }

    // Keyword Search
    if (keyword) {
      const kw = keyword.trim().toLowerCase();
      where.OR = [
        ...(where.OR || []),
        { title: { contains: kw } },
        { description: { contains: kw } }
      ];
    }

    // Country Filter
    if (country && country.toUpperCase() !== 'ALL' && country.toUpperCase() !== 'GLOBAL') {
      where.rankingHistory = {
        some: {
          country: { code: country.toUpperCase() }
        }
      };
    }

    // 2. Sorting Logic — use installs desc at DB level for trending (trendScore re-sort happens after fetch)
    let orderBy = [];
    if (sortBy === 'trending') {
      orderBy = [{ installs: 'desc' }]; // re-sorted by trendScore client-side after fetch
    } else if (sortBy === 'breakoutScore') {
      orderBy = [{ breakoutScore: 'desc' }, { installs: 'desc' }];
    } else if (sortBy === 'downloads' || sortBy === 'revenue') {
      orderBy = [{ installs: 'desc' }];
    } else if (sortBy === 'highestRated') {
      orderBy = [{ score: 'desc' }];
    } else if (sortBy === 'lowestRated') {
      where.score = { gt: 0 };
      orderBy = [{ score: 'asc' }];
    } else if (sortBy === 'highestReviews') {
      orderBy = [{ ratingCount: 'desc' }];
    } else if (sortBy === 'lowestReviews') {
      where.ratingCount = { gt: 0 };
      orderBy = [{ ratingCount: 'asc' }];
    } else if (sortBy === 'growth') {
      orderBy = [{ installs: 'desc' }];
    } else if (sortBy === 'newest') {
      orderBy = [{ releasedAt: 'desc' }];
    }

    // 3. Query Database
    const [totalCount, games] = await Promise.all([
      prisma.game.count({ where }),
      prisma.game.findMany({
        where,
        include: {
          category: true,
          developer: { select: { id: true, name: true } },
          publisher: { select: { id: true, name: true } },
          trendScores: { orderBy: { date: 'desc' }, take: 1 },
          aiAnalysis: true
        },
        orderBy,
        skip,
        take: limit
      })
    ]);

    // Attach estimated revenue & trend score to payload
    const items = games.map(g => {
      const dl = Number(g.installs || 0);
      const p = Number(g.price || 0);
      const estRev = calculateEstimatedRevenue(dl, p);
      const latestTrend = g.trendScores?.[0];

      return {
        id: g.id,
        appId: g.appId,
        title: g.title,
        icon: g.icon,
        headerImage: g.headerImage,
        installs: dl,
        score: g.score || 0,
        ratingCount: g.ratingCount || 0,
        price: p,
        releasedAt: g.releasedAt,
        lastUpdated: g.lastUpdated,
        isBreakout: g.isBreakout || false,
        breakoutScore: g.breakoutScore || 0,
        breakoutReason: g.breakoutReason || null,
        genre: g.category?.name || 'Casual',
        developer: g.developer?.name || 'Unknown',
        publisher: g.publisher?.name || 'Unknown',
        estimatedRevenue: estRev,
        trendScore: latestTrend?.trendScore || 50,
        growthPercentage: latestTrend?.growthPercentage || 0,
        trendReason: latestTrend?.reason || 'High Activity',
        insightsSummary: g.insightsSummary || null
      };
    });

    // Secondary client sort if sorting by estimatedRevenue or trendScore
    if (sortBy === 'revenue') {
      items.sort((a, b) => b.estimatedRevenue - a.estimatedRevenue);
    } else if (sortBy === 'trending') {
      items.sort((a, b) => b.trendScore - a.trendScore);
    } else if (sortBy === 'growth') {
      items.sort((a, b) => b.growthPercentage - a.growthPercentage);
    }

    // Safely transform BigInt to String
    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    const filteredItems = filterItemsByMode(items, mode);

    return NextResponse.json(transformBigInt({
      totalCount: filteredItems.length,
      page,
      limit,
      totalPages: Math.ceil(filteredItems.length / limit),
      items: filteredItems
    }));

  } catch (error) {
    console.error('Unified Filter Engine API Error:', error);
    return NextResponse.json({ error: 'Filter processing failed', message: error.message }, { status: 500 });
  }
}
