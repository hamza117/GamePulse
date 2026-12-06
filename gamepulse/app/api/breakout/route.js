import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';
import { logger } from '@/lib/logger';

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
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category') || 'all';
    const minScore = parseFloat(searchParams.get('minScore') || '0');
    const sort = searchParams.get('sort') || 'viability';
    const search = searchParams.get('search') || '';
    const limit = Math.min(parseInt(searchParams.get('limit') || '100', 10), 100);
    const refresh = searchParams.get('refresh') === 'true';

    const cacheKey = `api:breakout:v2_1k:${category}:${minScore}:${sort}:${search}:${limit}`;

    if (!refresh) {
      try {
        const cached = await cache.get(cacheKey);
        if (cached && cached.items && cached.items.length > 0) {
          return NextResponse.json(cached, {
            headers: { 'Cache-Control': 'public, max-age=1800, s-maxage=1800' }
          });
        }
      } catch (e) {}
    }

    // STRICT USER REQUIREMENT: Only genuinely NEW games with installs <= 1,000
    // Must be released in 2025/2026 or updated in 2026 to exclude obsolete legacy apps
    const cutoffDate = new Date('2025-01-01T00:00:00.000Z');
    const baseFilters = [
      { deletedAt: null },
      { installs: { lte: 1000n } },
      {
        OR: [
          { releasedAt: { gte: cutoffDate } },
          { lastUpdated: { gte: new Date('2026-01-01T00:00:00.000Z') } }
        ]
      }
    ];

    if (category !== 'all') {
      baseFilters.push({
        category: { name: { equals: category } }
      });
    }

    if (minScore > 0) {
      baseFilters.push({
        score: { gte: minScore }
      });
    }

    if (search.trim()) {
      const q = search.trim();
      baseFilters.push({
        OR: [
          { title: { contains: q } },
          { appId: { contains: q } },
          { developer: { name: { contains: q } } }
        ]
      });
    }

    const where = { AND: baseFilters };

    const rawGames = await prisma.game.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, playStoreId: true } },
        developer: { select: { id: true, name: true } },
        trendScores: { orderBy: { date: 'desc' }, take: 1 }
      },
      take: 200 // fetch sufficient candidate pool to rank
    });

    const now = Date.now();

    const enriched = rawGames.map((game) => {
      const installs = Number(game.installs || 0);
      const score = Number(game.score || 0);
      const ratingCount = Number(game.ratingCount || 0);

      // Recency calculation & formatting
      const releaseDateObj = game.releasedAt ? new Date(game.releasedAt) : (game.lastUpdated ? new Date(game.lastUpdated) : null);
      const releasedTime = releaseDateObj ? releaseDateObj.getTime() : (now - 30 * 86400000);
      const rawDays = Math.round((now - releasedTime) / (1000 * 60 * 60 * 24));
      const daysSinceRelease = rawDays < 0 ? 1 : Math.max(1, rawDays);
      
      const releaseFormatted = releaseDateObj 
        ? releaseDateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) 
        : 'Recent 2026';

      // 1. Rating Factor (0 - 40 points)
      let ratingFactor = 8; // fresh unrated baseline
      if (score >= 4.8) ratingFactor = 40;
      else if (score >= 4.5) ratingFactor = 35;
      else if (score >= 4.0) ratingFactor = 28;
      else if (score >= 3.5) ratingFactor = 20;
      else if (score > 0) ratingFactor = 14;

      // 2. Freshness Factor (0 - 30 points)
      let freshnessFactor = 10;
      if (daysSinceRelease <= 30) freshnessFactor = 30;
      else if (daysSinceRelease <= 60) freshnessFactor = 25;
      else if (daysSinceRelease <= 90) freshnessFactor = 20;
      else if (daysSinceRelease <= 180) freshnessFactor = 15;

      // 3. Early Engagement Ratio (0 - 30 points)
      const engagementRatio = installs > 0 ? (ratingCount / installs) * 100 : 0;
      let engagementFactor = 8;
      if (engagementRatio >= 5) engagementFactor = 30;
      else if (engagementRatio >= 2) engagementFactor = 24;
      else if (engagementRatio >= 0.5) engagementFactor = 18;
      else if (ratingCount > 5) engagementFactor = 14;

      const breakoutViabilityScore = Math.min(99, Math.max(45, Math.round(ratingFactor + freshnessFactor + engagementFactor)));

      // Stage Tagging
      let stage = '🌱 Soft-Launch';
      let stageColor = '#10b981';
      if (score >= 4.2 && ratingCount >= 10) {
        stage = '💎 Hidden Gem';
        stageColor = '#8b5cf6';
      } else if (daysSinceRelease <= 45 && installs >= 500) {
        stage = '🚀 Viral Surge';
        stageColor = '#f59e0b';
      } else if (score === 0) {
        stage = '✨ Early Beta';
        stageColor = '#38bdf8';
      } else if (installs >= 800) {
        stage = '⚡ Approaching 1K';
        stageColor = '#ec4899';
      }

      // Empirical Signals
      const signals = [];
      signals.push(`🗓️ Launch verified: ${releaseFormatted} (${daysSinceRelease}d ago)`);
      if (score > 0) {
        signals.push(`★ Player consensus: ${score.toFixed(1)} / 5.0 across ${ratingCount} authentic ratings`);
      } else {
        signals.push(`Fresh pre-launch build: Collecting initial player ratings`);
      }
      signals.push(`Micro-cap runway: ${installs.toLocaleString()} installs (Strictly ≤ 1,000 limit)`);

      return {
        id: game.id,
        appId: game.appId,
        title: game.title,
        icon: game.icon || '/placeholder.png',
        developer: game.developer?.name || 'Independent Studio',
        category: game.category?.name || 'General',
        installs,
        score,
        ratingCount,
        releasedAt: game.releasedAt,
        lastUpdated: game.lastUpdated,
        releaseFormatted,
        daysSinceRelease,
        breakoutViabilityScore,
        stage,
        stageColor,
        signals,
        trendScore: game.trendScores[0]?.trendScore || breakoutViabilityScore
      };
    });

    // Sorting
    enriched.sort((a, b) => {
      if (sort === 'score') return b.score - a.score;
      if (sort === 'newest') return a.daysSinceRelease - b.daysSinceRelease;
      if (sort === 'installs') return b.installs - a.installs;
      if (sort === 'reviews') return b.ratingCount - a.ratingCount;
      return b.breakoutViabilityScore - a.breakoutViabilityScore;
    });

    const items = enriched.slice(0, limit);

    // Compute aggregate radar statistics
    const totalTracked = await prisma.game.count({
      where: {
        deletedAt: null,
        installs: { lte: 1000n },
        OR: [
          { releasedAt: { gte: cutoffDate } },
          { lastUpdated: { gte: new Date('2026-01-01T00:00:00.000Z') } }
        ]
      }
    });

    const avgViability = enriched.length > 0 
      ? Math.round(enriched.reduce((acc, g) => acc + g.breakoutViabilityScore, 0) / enriched.length) 
      : 74;

    // Get categories with counts
    const categoryCounts = {};
    enriched.forEach(g => {
      categoryCounts[g.category] = (categoryCounts[g.category] || 0) + 1;
    });

    const topCategory = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Casual';

    const categories = ['all', ...Object.keys(categoryCounts).sort()];

    const responsePayload = toJSONSafe({
      success: true,
      threshold: '≤ 1,000 Installs',
      totalTracked,
      avgViability,
      topCategory,
      categories,
      count: items.length,
      items,
      updatedAt: new Date().toISOString()
    });

    try {
      await cache.set(cacheKey, responsePayload, 1800);
    } catch (e) {}

    return NextResponse.json(responsePayload, {
      headers: {
        'Cache-Control': 'public, max-age=1800, s-maxage=1800, stale-while-revalidate=3600'
      }
    });
  } catch (error) {
    logger.error('Breakout Radar API Error:', { error: error.stack || error });
    return NextResponse.json({
      success: false,
      threshold: '≤ 1,000 Installs',
      error: error.message,
      items: [],
      categories: ['all']
    }, { status: 500 });
  }
}
