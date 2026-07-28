import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { authenticateAPI, getPaginationParams, formatPaginatedResponse, transformBigInt } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    if (!authenticateAPI(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { page, limit, skip } = getPaginationParams(request);

    // Get latest date in game_history
    const latestRecord = await prisma.gameHistory.findFirst({
      orderBy: { collectionDate: 'desc' },
      select: { collectionDate: true }
    });

    if (!latestRecord) return NextResponse.json({ error: 'No historical growth data found' }, { status: 404 });

    const latestDate = latestRecord.collectionDate;
    const sevenDaysAgo = new Date(latestDate);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    // Fetch latest daily history records
    const latestHistory = await prisma.gameHistory.findMany({
      where: { collectionDate: latestDate },
      take: 500
    });

    // Fetch 7-day-old history records for growth calculation
    const olderHistory = await prisma.gameHistory.findMany({
      where: { collectionDate: { lte: sevenDaysAgo } },
      orderBy: { collectionDate: 'desc' }
    });

    const olderMap = {};
    olderHistory.forEach(h => {
      if (!olderMap[h.packageName]) olderMap[h.packageName] = h;
    });

    const growthList = latestHistory.map(latest => {
      const older = olderMap[latest.packageName];
      const currentDl = Number(latest.estimatedDownloads || 0);
      const previousDl = older && older.estimatedDownloads ? Number(older.estimatedDownloads) : 0;

      let growthPercentage = 0;
      let absoluteGrowth = 0;
      if (previousDl > 0) {
        absoluteGrowth = currentDl - previousDl;
        growthPercentage = (absoluteGrowth / previousDl) * 100;
      }

      return {
        id: latest.id,
        packageName: latest.packageName,
        gameName: latest.gameName,
        developer: latest.developer,
        iconUrl: latest.iconUrl,
        collectionDate: latest.collectionDate,
        currentDownloads: currentDl,
        previousDownloads: previousDl,
        absoluteGrowth,
        growthPercentage: Number(growthPercentage.toFixed(2)),
        rating: latest.rating
      };
    });

    // Sort by growth percentage descending
    growthList.sort((a, b) => b.growthPercentage - a.growthPercentage);

    const totalCount = growthList.length;
    const paginated = growthList.slice(skip, skip + limit);

    return NextResponse.json(transformBigInt(formatPaginatedResponse(paginated, totalCount, page, limit)));
  } catch (error) {
    console.error('v1 Growth API error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
