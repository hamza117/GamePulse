import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { ensureDatabaseSeeded } from '@/lib/autoSeed';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await ensureDatabaseSeeded(prisma);
    const { searchParams } = new URL(request.url);

    const mode = searchParams.get('mode') || 'games';
    const range = searchParams.get('range') || 'today';
    const country = searchParams.get('country') || 'GLOBAL';
    const genre = searchParams.get('genre');
    const developer = searchParams.get('developer');
    const sortBy = searchParams.get('sortBy') || 'lastUpdated';
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    const catIds = await prisma.category.findMany({
      where: { playStoreId: { startsWith: 'GAME' } }
    });
    const gameCategoryIds = catIds.map(c => c.id);

    const where = {
      deletedAt: null,
      categoryId: { in: gameCategoryIds }
    };

    if (mode === 'apps') {
      where.categoryId = { notIn: gameCategoryIds };
    }

    const now = new Date();
    const rangeMs = getRangeMs(range);
    const rangeStart = new Date(now.getTime() - rangeMs);

    if (rangeMs > 0) {
      where.OR = [
        { releasedAt: { gte: rangeStart } },
        { lastUpdated: { gte: rangeStart } }
      ];
    }

    if (genre && genre !== 'All Games') {
      where.category = { name: genre };
    }

    if (developer && developer !== 'All') {
      where.developer = { OR: [{ name: { contains: developer } }, { id: developer }] };
    }

    let orderBy = { lastUpdated: 'desc' };
    if (sortBy === 'trending') orderBy = { installs: 'desc' };
    else if (sortBy === 'highestRated') orderBy = { score: 'desc' };
    else if (sortBy === 'mostReviews') orderBy = { ratingCount: 'desc' };
    else if (sortBy === 'newest') orderBy = { lastUpdated: 'desc' };
    else if (sortBy === 'releasedAt') orderBy = { releasedAt: 'desc' };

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
        take: limit
      })
    ]);

    const todayStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
    const weekAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const monthAgoMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;

    function getEffectiveDate(g) {
      if (g.releasedAt && g.lastUpdated) {
        return new Date(g.releasedAt) >= new Date(g.lastUpdated) ? new Date(g.releasedAt) : new Date(g.lastUpdated);
      }
      if (g.releasedAt) return new Date(g.releasedAt);
      if (g.lastUpdated) return new Date(g.lastUpdated);
      return null;
    }

    function getDateGroup(effectiveDate) {
      if (!effectiveDate) return 'other';
      const ms = effectiveDate.getTime();
      if (ms >= todayStartMs) return 'today';
      if (ms >= yesterdayStartMs) return 'yesterday';
      if (ms >= weekAgoMs) return 'thisWeek';
      if (ms >= monthAgoMs) return 'older';
      return 'older';
    }

    function formatTimeAgo(isoString) {
      if (!isoString) return 'just now';
      const diffMs = Date.now() - new Date(isoString).getTime();
      const diffSec = Math.floor(diffMs / 1000);
      if (diffSec < 60) return 'just now';
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `${diffHr}h ago`;
      return `${Math.floor(diffHr / 24)}d ago`;
    }

    function formatNumber(num) {
      if (!num) return '0';
      const n = Number(num);
      if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B';
      if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
      if (n >= 1000) return (n / 1000).toFixed(0) + 'K';
      return n.toLocaleString();
    }

    const items = games.map(g => {
      const dl = Number(g.installs || 0);
      const p = Number(g.price || 0);
      const score = Number(g.score || 0);
      const ratingCount = Number(g.ratingCount || 0);
      const latestTrend = g.trendScores?.[0];
      const effectiveDate = getEffectiveDate(g);
      const dateGroup = getDateGroup(effectiveDate);
      const dayLabel = effectiveDate ? effectiveDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'Unknown';
      const timeAgo = effectiveDate ? formatTimeAgo(effectiveDate) : 'Unknown';

      return {
        id: g.id,
        appId: g.appId,
        title: g.title,
        icon: g.icon,
        headerImage: g.headerImage,
        installs: dl,
        installsStr: formatNumber(dl),
        score,
        ratingCount,
        price: p,
        releasedAt: g.releasedAt,
        lastUpdated: g.lastUpdated,
        isBreakout: g.isBreakout || false,
        breakoutScore: g.breakoutScore || 0,
        genre: g.category?.name || 'Casual',
        developer: g.developer?.name || 'Unknown',
        publisher: g.publisher?.name || null,
        estimatedRevenue: Math.round(Math.max(50, dl * 0.0018) * (0.18 + (score / 5) * 0.12) * 10),
        trendScore: latestTrend?.trendScore || Math.round(score * 18 + 10),
        growthPercentage: latestTrend?.growthPercentage || 0,
        trendReason: latestTrend?.reason || 'High Activity',
        confidenceLevel: g.confidenceLevel || 'High Confidence',
        dateGroup,
        dayLabel,
        timeAgo
      };
    });

    const grouped = {};
    const groupOrder = ['today', 'yesterday', 'thisWeek', 'older'];
    const groupLabels = {
      today: 'Today',
      yesterday: 'Yesterday',
      thisWeek: 'This Week',
      older: 'Older'
    };

    items.forEach(item => {
      const group = item.dateGroup;
      if (!grouped[group]) grouped[group] = [];
      grouped[group].push(item);
    });

    const datesData = groupOrder
      .filter(g => grouped[g] && grouped[g].length > 0)
      .map(group => ({
        dateKey: group,
        label: groupLabels[group],
        games: grouped[group],
        totalCount: grouped[group].length
      }));

    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    return NextResponse.json(transformBigInt({
      totalCount,
      range,
      datesData,
      flatItems: items
    }));

  } catch (error) {
    console.error('Daily Feed API Error:', error);
    return NextResponse.json({ error: 'Daily feed fetch failed', message: error.message }, { status: 500 });
  }
}

function getRangeMs(range) {
  switch (range) {
    case 'today': return 24 * 60 * 60 * 1000;
    case 'yesterday': return 2 * 24 * 60 * 60 * 1000;
    case 'week': return 7 * 24 * 60 * 60 * 1000;
    case '30d': return 30 * 24 * 60 * 60 * 1000;
    default: return 0;
  }
}
