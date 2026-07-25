import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
const gplay = require('google-play-scraper').default || require('google-play-scraper');

const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

export async function GET(request, { params }) {
  try {
    const { id } = await params;

    // Search by ID or Name
    let publisher = await prisma.publisher.findFirst({
      where: {
        OR: [
          { id },
          { name: id },
          { name: decodeURIComponent(id) }
        ]
      },
      include: {
        games: {
          where: { deletedAt: null },
          include: {
            developer: true,
            trendScores: {
              orderBy: { date: 'desc' },
              take: 1
            }
          }
        }
      }
    });

    if (!publisher) {
      // LIVE SCRAPER FALLBACK: If publisher is not in local DB, fetch from Google Play directly
      try {
        const publisherName = decodeURIComponent(id);
        const devApps = await gplay.developer({ devId: publisherName, fullDetail: true }).catch(() => null);
        
        if (!devApps || devApps.length === 0) {
          return NextResponse.json({ error: 'Publisher not found' }, { status: 404 });
        }
        
        const portfolioSize = devApps.length;
        let downloads = 0;
        let totalScore = 0;
        let scoredCount = 0;
        
        devApps.forEach(app => {
           downloads += (app.maxInstalls || app.minInstalls || 0);
           if (app.score || app.scoreText) {
              totalScore += (app.score || parseFloat(app.scoreText) || 0);
              scoredCount++;
           }
        });
        
        const ratings = scoredCount > 0 ? (totalScore / scoredCount).toFixed(2) : 0;
        const bestPerformingGames = devApps.sort((a,b) => ((b.maxInstalls || 0) - (a.maxInstalls || 0))).slice(0, 5);
        
        // Safely transform BigInt to Strings for JSON
        const transformBigInt = (obj) => {
          return JSON.parse(JSON.stringify(obj, (key, value) =>
            typeof value === 'bigint' ? value.toString() : value
          ));
        };
        
        const livePayload = transformBigInt({
          isLiveScraped: true,
          publisher: {
            id: publisherName,
            name: publisherName,
            marketShare: null,
            createdAt: new Date().toISOString()
          },
          stats: {
            portfolioSize,
            downloads: downloads.toString(),
            ratings,
            averageGrowth: 0,
            publisherGrowth: 0,
            publisherRanking: 999
          },
          bestPerformingGames: bestPerformingGames.map(g => ({
             id: g.appId,
             appId: g.appId,
             title: g.title,
             icon: g.icon,
             installs: (g.maxInstalls || g.minInstalls || 0).toString(),
             score: g.score || parseFloat(g.scoreText) || 0,
             trendScore: 0
          })),
          recentGames: []
        });
        
        return NextResponse.json(livePayload);
      } catch (scrapeErr) {
        console.error('Live Scrape Publisher Fallback error:', scrapeErr);
        return NextResponse.json({ error: 'Publisher not found' }, { status: 404 });
      }
    }

    const games = publisher.games;

    // Portfolio Size
    const portfolioSize = games.length;

    // Total Downloads
    let downloads = 0;
    games.forEach(g => {
      if (g.installs) downloads += Number(g.installs);
    });

    // Average Ratings
    let totalScore = 0;
    let scoredCount = 0;
    games.forEach(g => {
      if (g.score) {
        totalScore += g.score;
        scoredCount++;
      }
    });
    const ratings = scoredCount > 0 ? (totalScore / scoredCount).toFixed(2) : 0;

    // Average Growth (Avg growthPercentage from TrendScores)
    let totalGrowthPct = 0;
    let growthCount = 0;
    games.forEach(g => {
      const latestTrend = g.trendScores[0];
      if (latestTrend && latestTrend.growthPercentage !== null) {
        totalGrowthPct += latestTrend.growthPercentage;
        growthCount++;
      }
    });
    const averageGrowth = growthCount > 0 ? (totalGrowthPct / growthCount).toFixed(2) : 0;

    // Publisher Growth (Overall portfolio daily installs diff)
    let totalDailyGrowth = 0;
    games.forEach(g => {
      const latestTrend = g.trendScores[0];
      if (latestTrend && latestTrend.dailyGrowth !== null) {
        totalDailyGrowth += Number(latestTrend.dailyGrowth);
      }
    });
    const publisherGrowth = totalDailyGrowth;

    // Best Performing Games
    const bestPerformingGames = [...games].sort((a, b) => {
      const scoreA = (a.trendScores[0]?.trendScore || 0);
      const scoreB = (b.trendScores[0]?.trendScore || 0);
      return scoreB - scoreA;
    }).slice(0, 5);

    // Recent Games
    const recentGames = [...games]
      .filter(g => g.releasedAt)
      .sort((a, b) => new Date(b.releasedAt).getTime() - new Date(a.releasedAt).getTime())
      .slice(0, 5);

    // Publisher Ranking Calculation (Compare against top 100 publishers by installs in DB on the fly)
    // To give a real ranking, we sum installs for all publishers natively
    const allPublishers = await prisma.publisher.findMany({
      include: {
        games: { select: { installs: true } }
      }
    });
    
    let publisherLeaderboard = allPublishers.map(pub => {
      let totalPubInstalls = 0n;
      pub.games.forEach(g => { if(g.installs) totalPubInstalls += BigInt(g.installs); });
      return { id: pub.id, installs: totalPubInstalls };
    }).sort((a, b) => (b.installs > a.installs ? 1 : b.installs < a.installs ? -1 : 0));

    const publisherRanking = publisherLeaderboard.findIndex(p => p.id === publisher.id) + 1;

    // Safely transform BigInt to Strings for JSON
    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    const payload = transformBigInt({
      publisher: {
        id: publisher.id,
        name: publisher.name,
        marketShare: publisher.marketShare,
        createdAt: publisher.createdAt
      },
      stats: {
        portfolioSize,
        downloads,
        ratings,
        averageGrowth,
        publisherGrowth,
        publisherRanking
      },
      bestPerformingGames: bestPerformingGames.map(g => ({
        id: g.id,
        appId: g.appId,
        title: g.title,
        icon: g.icon,
        installs: g.installs,
        score: g.score,
        trendScore: g.trendScores[0]?.trendScore || 0
      })),
      recentGames: recentGames.map(g => ({
        id: g.id,
        appId: g.appId,
        title: g.title,
        icon: g.icon,
        releasedAt: g.releasedAt
      }))
    });

    return NextResponse.json(payload);
  } catch (error) {
    console.error('Publisher API Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
