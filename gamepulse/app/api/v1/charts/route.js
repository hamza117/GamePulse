import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

import { authenticateAPI, transformBigInt } from '@/lib/api-auth';


const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!authenticateAPI(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const target = searchParams.get('target'); // 'game', 'developer', 'publisher'
    const id = searchParams.get('id');

    if (!target || !id) {
      return NextResponse.json({ error: 'Missing target or id' }, { status: 400 });
    }

    let games = [];
    if (target === 'game') {
      const g = await prisma.game.findUnique({ where: { id } });
      if (g) games.push(g.id);
    } else if (target === 'developer') {
      const gList = await prisma.game.findMany({ where: { developerId: id, deletedAt: null }, select: { id: true } });
      games = gList.map(g => g.id);
    } else if (target === 'publisher') {
      const gList = await prisma.game.findMany({ where: { publisherId: id, deletedAt: null }, select: { id: true } });
      games = gList.map(g => g.id);
    }

    if (games.length === 0) {
      return NextResponse.json({ error: 'No data found' }, { status: 404 });
    }

    // Fetch snapshots for all games in the target portfolio
    const snapshots = await prisma.snapshot.findMany({
      where: { gameId: { in: games } },
      orderBy: { timestamp: 'asc' }
    });

    const trendScores = await prisma.trendScore.findMany({
      where: { gameId: { in: games } },
      orderBy: { date: 'asc' }
    });

    // Group by Date -> sum downloads, average score, sum reviews, etc.
    const aggregated = {};

    snapshots.forEach(s => {
      const dateStr = new Date(s.timestamp).toISOString().split('T')[0];
      if (!aggregated[dateStr]) {
        aggregated[dateStr] = { date: dateStr, downloads: BigInt(0), ratingSum: 0, ratingCount: 0, reviewCount: BigInt(0) };
      }
      if (s.downloads) aggregated[dateStr].downloads += s.downloads;
      if (s.rating) {
        aggregated[dateStr].ratingSum += s.rating;
        aggregated[dateStr].ratingCount += 1;
      }
      if (s.reviewCount) aggregated[dateStr].reviewCount += s.reviewCount;
    });

    trendScores.forEach(t => {
      const dateStr = new Date(t.date).toISOString().split('T')[0];
      if (!aggregated[dateStr]) {
        aggregated[dateStr] = { date: dateStr, downloads: BigInt(0), ratingSum: 0, ratingCount: 0, reviewCount: BigInt(0) };
      }
      if (t.trendScore) {
        aggregated[dateStr].trendScoreSum = (aggregated[dateStr].trendScoreSum || 0) + t.trendScore;
        aggregated[dateStr].trendScoreCount = (aggregated[dateStr].trendScoreCount || 0) + 1;
      }
      if (t.growthPercentage) {
        aggregated[dateStr].growthSum = (aggregated[dateStr].growthSum || 0) + t.growthPercentage;
        aggregated[dateStr].growthCount = (aggregated[dateStr].growthCount || 0) + 1;
      }
    });

    const finalSeries = Object.values(aggregated).map(d => ({
      date: d.date,
      downloads: d.downloads,
      score: d.ratingCount > 0 ? (d.ratingSum / d.ratingCount) : null,
      reviews: d.reviewCount,
      trendScore: d.trendScoreCount > 0 ? (d.trendScoreSum / d.trendScoreCount) : null,
      growthPercentage: d.growthCount > 0 ? (d.growthSum / d.growthCount) : null,
    })).sort((a,b) => new Date(a.date) - new Date(b.date));

    return NextResponse.json(transformBigInt(finalSeries));
  } catch (error) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
