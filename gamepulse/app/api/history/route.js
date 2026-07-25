import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';



const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const target = searchParams.get('target'); // game, developer, publisher
    const id = searchParams.get('id');
    const metric = searchParams.get('metric'); // downloads, ratings, reviews, trendScore, ranking, growth
    const range = searchParams.get('range') || '30d'; // 7d, 30d, 90d, 1y, all

    if (!target || !id || !metric) {
      return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
    }

    // Determine cutoff date
    let cutoffDate = new Date();
    if (range === '7d') cutoffDate.setDate(cutoffDate.getDate() - 7);
    else if (range === '30d') cutoffDate.setDate(cutoffDate.getDate() - 30);
    else if (range === '90d') cutoffDate.setDate(cutoffDate.getDate() - 90);
    else if (range === '1y') cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);
    else cutoffDate = new Date(0); // all time

    let gameIds = [];

    // Resolve target to game IDs
    if (target === 'game') {
      gameIds = [id];
    } else if (target === 'developer') {
      const dev = await prisma.developer.findUnique({ where: { id }, include: { games: true } });
      if (dev) gameIds = dev.games.map(g => g.id);
    } else if (target === 'publisher') {
      const pub = await prisma.publisher.findUnique({ where: { id }, include: { games: true } });
      if (pub) gameIds = pub.games.map(g => g.id);
    }

    if (gameIds.length === 0) {
      return NextResponse.json([]);
    }

    // For single game queries, ensure at least one snapshot exists
    if (target === 'game' && gameIds.length === 1) {
      const snapCount = await prisma.snapshot.count({ where: { gameId: gameIds[0] } });
      if (snapCount === 0) {
        // Create an initial snapshot from the game's current data
        try {
          const gameData = await prisma.game.findUnique({
            where: { id: gameIds[0] },
            select: { installs: true, score: true, ratingCount: true }
          });
          if (gameData) {
            await prisma.snapshot.create({
              data: {
                gameId: gameIds[0],
                downloads: gameData.installs,
                rating: gameData.score,
                reviewCount: gameData.ratingCount,
              }
            });
          }
        } catch { /* ignore if snapshot creation fails */ }
      }
    }

    let data = [];

    // Depending on metric, query different tables
    if (['downloads', 'ratings', 'reviews'].includes(metric)) {
      const snaps = await prisma.snapshot.findMany({
        where: {
          gameId: { in: gameIds },
          timestamp: { gte: cutoffDate }
        },
        orderBy: { timestamp: 'asc' }
      });

      // Group by day for portfolio aggregation (if dev/pub), or just return raw for game
      const grouped = {};
      snaps.forEach(snap => {
        const dateStr = snap.timestamp.toISOString().split('T')[0];
        if (!grouped[dateStr]) grouped[dateStr] = { date: dateStr, downloads: 0n, scoreTotal: 0, scoreCount: 0, reviews: 0n };
        
        if (snap.downloads) grouped[dateStr].downloads += BigInt(snap.downloads);
        if (snap.reviewCount) grouped[dateStr].reviews += BigInt(snap.reviewCount);
        if (snap.rating) {
          grouped[dateStr].scoreTotal += snap.rating;
          grouped[dateStr].scoreCount += 1;
        }
      });

      data = Object.values(grouped).map(g => ({
        date: g.date,
        value: metric === 'downloads' ? Number(g.downloads) :
               metric === 'reviews' ? Number(g.reviews) :
               (g.scoreCount > 0 ? Number((g.scoreTotal / g.scoreCount).toFixed(2)) : null)
      }));

    } else if (['trendScore', 'growth'].includes(metric)) {
      const trends = await prisma.trendScore.findMany({
        where: {
          gameId: { in: gameIds },
          date: { gte: cutoffDate }
        },
        orderBy: { date: 'asc' }
      });

      const grouped = {};
      trends.forEach(t => {
        const dateStr = t.date.toISOString().split('T')[0];
        if (!grouped[dateStr]) grouped[dateStr] = { date: dateStr, totalTrend: 0, trendCount: 0, totalGrowth: 0, growthCount: 0 };
        
        if (t.trendScore) {
          grouped[dateStr].totalTrend += t.trendScore;
          grouped[dateStr].trendCount += 1;
        }
        if (t.growthPercentage) {
          grouped[dateStr].totalGrowth += t.growthPercentage;
          grouped[dateStr].growthCount += 1;
        }
      });

      data = Object.values(grouped).map(g => ({
        date: g.date,
        value: metric === 'trendScore' 
          ? (g.trendCount > 0 ? Number((g.totalTrend / g.trendCount).toFixed(2)) : 0)
          : (g.growthCount > 0 ? Number((g.totalGrowth / g.growthCount).toFixed(2)) : 0)
      }));

    } else if (metric === 'ranking') {
      const rankings = await prisma.rankingHistory.findMany({
        where: {
          gameId: { in: gameIds },
          date: { gte: cutoffDate }
        },
        orderBy: { date: 'asc' }
      });

      const grouped = {};
      rankings.forEach(r => {
        const dateStr = r.date.toISOString().split('T')[0];
        if (!grouped[dateStr]) grouped[dateStr] = { date: dateStr, bestRank: 999999 };
        if (r.rank < grouped[dateStr].bestRank) {
          grouped[dateStr].bestRank = r.rank;
        }
      });

      data = Object.values(grouped).map(g => ({
        date: g.date,
        value: g.bestRank === 999999 ? null : g.bestRank
      }));
    }

    // Sort chronologically
    data.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    return NextResponse.json(data);
  } catch (error) {
    console.error('History API error:', error);
    return NextResponse.json({ error: 'Failed to fetch history' }, { status: 500 });
  }
}
