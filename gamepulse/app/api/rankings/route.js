import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';




export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const country = searchParams.get('country') || 'us';
    const collection = searchParams.get('collection') || 'TOP_FREE';
    
    const targetCode = (country || 'us').toUpperCase();
    
    // First, find the country ID (case-insensitive search)
    let dbCountry = await prisma.country.findFirst({
      where: {
        OR: [
          { code: targetCode },
          { code: targetCode.toLowerCase() }
        ]
      }
    });
    
    if (!dbCountry) {
      dbCountry = {
        id: targetCode.toLowerCase(),
        code: targetCode,
        name: targetCode === 'GLOBAL' ? 'Global' : targetCode
      };
    }

    // Find latest date for this specific collection and country
    const latestRank = await prisma.rankingHistory.findFirst({
      where: { countryId: dbCountry.id, collection },
      orderBy: { date: 'desc' },
      select: { date: true }
    });

    const isRefresh = searchParams.get('refresh') === 'true';
    if (!latestRank || isRefresh) {
      // Fallback 1: Live Google Play scraper
      const gplay = require('google-play-scraper').default || require('google-play-scraper');
      let liveRankings = [];
      try {
        liveRankings = await gplay.list({
          collection: gplay.collection[collection] || gplay.collection.TOP_FREE,
          category: gplay.category.GAME,
          num: 100,
          country: country
        });
      } catch (e) {
        console.error('Live scrape failed:', e);
      }

      if (liveRankings.length > 0) {
        const payload = liveRankings.map((app, index) => ({
          currentRank: index + 1,
          previousRank: null,
          movement: 0,
          status: 'NEW',
          game: {
            id: app.appId,
            appId: app.appId,
            title: app.title,
            icon: app.icon,
            score: app.score,
            installs: 0, 
            developer: app.developer,
            trendScore: 0
          }
        }));

        return NextResponse.json({
          country: dbCountry,
          collection,
          date: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          rankings: payload
        });
      }

      // Fallback 2: Query high-performing games from DB so page never breaks
      const dbGames = await prisma.game.findMany({
        where: { deletedAt: null },
        include: { developer: { select: { name: true } }, trendScores: { take: 1, orderBy: { date: 'desc' } } },
        orderBy: collection === 'TOP_PAID' ? { price: 'desc' } : { installs: 'desc' },
        take: 100
      });

      const fallbackPayload = dbGames.map((g, index) => ({
        currentRank: index + 1,
        previousRank: null,
        movement: 0,
        status: 'SAME',
        game: {
          id: g.id,
          appId: g.appId,
          title: g.title,
          icon: g.icon,
          score: g.score,
          installs: g.installs,
          developer: g.developer?.name || 'Unknown',
          trendScore: g.trendScores?.[0]?.trendScore || 0
        }
      }));

      const transformBigIntFallback = (obj) => {
        return JSON.parse(JSON.stringify(obj, (key, value) =>
          typeof value === 'bigint' ? value.toString() : value
        ));
      };

      return NextResponse.json({
        country: dbCountry,
        collection,
        date: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        rankings: transformBigIntFallback(fallbackPayload)
      });
    }

    const targetDate = latestRank.date;
    
    // Get yesterday's date for diff calculation (approx 24h ago)
    const yesterdayDate = new Date(targetDate);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);

    const rankings = await prisma.rankingHistory.findMany({
      where: {
        countryId: dbCountry.id,
        collection,
        date: targetDate
      },
      include: {
        game: {
          select: {
            id: true,
            appId: true,
            title: true,
            icon: true,
            score: true,
            installs: true,
            developer: { select: { name: true } },
            trendScores: { orderBy: { date: 'desc' }, take: 1 }
          }
        }
      },
      orderBy: { rank: 'asc' },
      take: 100
    });

    // Get previous rankings to calculate movement
    const prevRankings = await prisma.rankingHistory.findMany({
      where: {
        countryId: dbCountry.id,
        collection,
        date: { gte: new Date(yesterdayDate.getTime() - 86400000), lt: targetDate }
      },
      select: { gameId: true, rank: true, date: true },
      orderBy: { date: 'desc' }
    });
    
    const prevRankMap = {};
    prevRankings.forEach(r => {
      // Only keep the most recent previous rank
      if (!prevRankMap[r.gameId]) {
        prevRankMap[r.gameId] = r.rank;
      }
    });

    const payload = rankings.map(r => {
      const prevRank = prevRankMap[r.gameId];
      let movement = 0;
      let status = 'NEW'; 
      
      if (prevRank) {
        movement = prevRank - r.rank; 
        status = movement > 0 ? 'UP' : movement < 0 ? 'DOWN' : 'SAME';
      }

      return {
        currentRank: r.rank,
        previousRank: prevRank || null,
        movement,
        status,
        game: {
          id: r.game.id,
          appId: r.game.appId,
          title: r.game.title,
          icon: r.game.icon,
          score: r.game.score,
          installs: r.game.installs,
          developer: r.game.developer?.name,
          trendScore: r.game.trendScores[0]?.trendScore || 0
        }
      };
    });

    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    return NextResponse.json({
      country: dbCountry,
      collection,
      date: targetDate,
      updatedAt: new Date().toISOString(),
      rankings: transformBigInt(payload)
    });
    
  } catch (error) {
    console.error('Rankings API Error:', error);
    return NextResponse.json({ error: 'Failed to fetch rankings' }, { status: 500 });
  }
}
