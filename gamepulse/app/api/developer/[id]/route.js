import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
const gplay = require('google-play-scraper').default || require('google-play-scraper');

const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

export async function GET(request, { params }) {
  try {
    const { id } = await params;

    // Fetch Developer
    const developer = await prisma.developer.findUnique({
      where: { id },
      include: {
        games: {
          where: { deletedAt: null },
          include: {
            publisher: true,
            trendScores: {
              orderBy: { date: 'desc' },
              take: 1
            },
            rankingHistory: {
              orderBy: { date: 'desc' },
              take: 30
            }
          }
        }
      }
    });

    if (!developer) {
      // LIVE SCRAPER FALLBACK: If developer is not in local DB, fetch from Google Play directly
      try {
        const developerName = decodeURIComponent(id);
        const devApps = await gplay.developer({ devId: developerName, fullDetail: true }).catch(() => null);
        
        if (!devApps || devApps.length === 0) {
          return NextResponse.json({ error: 'Developer not found' }, { status: 404 });
        }
        
        const totalGames = devApps.length;
        let totalDownloads = 0;
        let totalScore = 0;
        let scoredGamesCount = 0;
        
        devApps.forEach(app => {
           totalDownloads += (app.maxInstalls || app.minInstalls || 0);
           if (app.score || app.scoreText) {
              totalScore += (app.score || parseFloat(app.scoreText) || 0);
              scoredGamesCount++;
           }
        });
        
        const averageRating = scoredGamesCount > 0 ? (totalScore / scoredGamesCount).toFixed(2) : 0;
        const topGames = devApps.sort((a,b) => ((b.maxInstalls || 0) - (a.maxInstalls || 0))).slice(0, 5);
        
        // Safely transform BigInt to Strings for JSON
        const transformBigInt = (obj) => {
          return JSON.parse(JSON.stringify(obj, (key, value) =>
            typeof value === 'bigint' ? value.toString() : value
          ));
        };
        
        const livePayload = transformBigInt({
          isLiveScraped: true,
          developer: {
            id: developerName,
            name: developerName,
            website: null,
            email: null,
            createdAt: new Date().toISOString()
          },
          stats: {
            totalGames,
            totalDownloads: totalDownloads.toString(),
            averageRating,
            growthScore: 0
          },
          topGames: topGames.map(g => ({
             id: g.appId,
             appId: g.appId,
             title: g.title,
             icon: g.icon,
             installs: (g.maxInstalls || g.minInstalls || 0).toString(),
             score: g.score || parseFloat(g.scoreText) || 0
          })),
          recentReleases: [],
          publishers: [],
          games: []
        });
        
        return NextResponse.json(livePayload);
      } catch (scrapeErr) {
        console.error('Live Scrape Developer Fallback error:', scrapeErr);
        return NextResponse.json({ error: 'Developer not found' }, { status: 404 });
      }
    }

    const games = developer.games;

    // Metrics
    const totalGames = games.length;
    
    // Sum total downloads correctly converting BigInts safely
    let totalDownloads = 0;
    games.forEach(g => {
      if (g.installs) totalDownloads += Number(g.installs);
    });

    // Average Rating
    let totalScore = 0;
    let scoredGamesCount = 0;
    games.forEach(g => {
      if (g.score) {
        totalScore += g.score;
        scoredGamesCount++;
      }
    });
    const averageRating = scoredGamesCount > 0 ? (totalScore / scoredGamesCount).toFixed(2) : 0;

    // Growth Score (Average trendScore)
    let totalTrendScore = 0;
    let trendingGamesCount = 0;
    games.forEach(g => {
      const latestTrend = g.trendScores[0];
      if (latestTrend && latestTrend.trendScore) {
        totalTrendScore += latestTrend.trendScore;
        trendingGamesCount++;
      }
    });
    const growthScore = trendingGamesCount > 0 ? (totalTrendScore / trendingGamesCount).toFixed(2) : 0;

    // Top Games (by installs)
    const topGames = [...games].sort((a, b) => Number(b.installs || 0) - Number(a.installs || 0)).slice(0, 5);
    
    // Recent Releases
    const recentReleases = [...games]
      .filter(g => g.releasedAt)
      .sort((a, b) => new Date(b.releasedAt).getTime() - new Date(a.releasedAt).getTime())
      .slice(0, 5);

    // Publishers
    const publishersSet = new Set();
    const publishers = [];
    games.forEach(g => {
      if (g.publisher && !publishersSet.has(g.publisher.id)) {
        publishersSet.add(g.publisher.id);
        publishers.push(g.publisher);
      }
    });

    // Aggregated Ranking History across their games
    // We will just return the games array as it includes rankingHistory, and let the frontend flatten it if needed
    // Safely transform BigInt to Strings for JSON response
    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    const payload = transformBigInt({
      developer: {
        id: developer.id,
        name: developer.name,
        website: developer.website,
        email: developer.email,
        createdAt: developer.createdAt
      },
      stats: {
        totalGames,
        totalDownloads,
        averageRating,
        growthScore
      },
      topGames: topGames.map(g => ({
        id: g.id,
        appId: g.appId,
        title: g.title,
        icon: g.icon,
        installs: g.installs,
        score: g.score
      })),
      recentReleases: recentReleases.map(g => ({
        id: g.id,
        appId: g.appId,
        title: g.title,
        icon: g.icon,
        releasedAt: g.releasedAt
      })),
      publishers,
      games // include full game models
    });

    return NextResponse.json(payload);
  } catch (error) {
    console.error('Developer API Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
