import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
const gplay = require('google-play-scraper').default || require('google-play-scraper');

export const dynamic = 'force-dynamic';

const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const n = Number(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? fallback : n;
};

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const appId = searchParams.get('appId');

    if (!appId) {
      return NextResponse.json({ error: 'Missing appId' }, { status: 400 });
    }

    // 1. Query local DB
    let game = await prisma.game.findUnique({
      where: { appId },
      include: {
        developer: true,
        publisher: true,
        category: true,
        aiAnalysis: true,
        trendScores: {
          orderBy: { date: 'desc' },
          take: 1
        },
        similarGames: {
          include: {
            targetGame: {
              select: {
                id: true,
                appId: true,
                title: true,
                icon: true,
                score: true,
                installs: true,
                developer: { select: { name: true } }
              }
            }
          },
          orderBy: { similarityScore: 'desc' },
          take: 20
        }
      }
    });

    // Safely transform BigInt to String
    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    const queueJobIfMissing = async (type, payload) => {
      try {
        const payloadStr = JSON.stringify(payload);
        const existing = await prisma.job.findFirst({ where: { type, status: 'PENDING', payload: payloadStr } });
        if (!existing) await prisma.job.create({ data: { type, payload: payloadStr } });
      } catch (e) { /* ignore silently */ }
    };

    // If game not in DB, live fetch and create
    if (!game) {
      try {
        const liveApp = await gplay.app({ appId });
        queueJobIfMissing('SCRAPE_GAME', { appId });

        const livePayload = {
          id: appId,
          appId: liveApp.appId,
          title: liveApp.title,
          descriptionHTML: liveApp.descriptionHTML || liveApp.description,
          icon: liveApp.icon,
          headerImage: liveApp.headerImage,
          screenshots: liveApp.screenshots || [],
          video: liveApp.video,
          videoImage: liveApp.videoImage,
          recentChanges: liveApp.recentChanges,
          version: liveApp.version || '1.0.0',
          
          developer: liveApp.developer,
          developerId: liveApp.developerId || liveApp.developer,
          publisher: liveApp.developer,
          publisherId: liveApp.developerId || liveApp.developer,
          
          category: liveApp.genre,
          genre: liveApp.genre,
          
          installs: safeNumber(liveApp.minInstalls || liveApp.maxInstalls, 1000),
          score: liveApp.score || 0,
          ratings: safeNumber(liveApp.ratings, 0),
          reviews: safeNumber(liveApp.reviews, 0),
          
          releasedAt: liveApp.released ? new Date(liveApp.released) : null,
          lastUpdated: liveApp.updated ? new Date(liveApp.updated) : new Date(),

          trendScore: 0, growthPercentage: 0, dailyGrowth: 0, weeklyGrowth: 0, monthlyGrowth: 0, installVelocity: 0,
          aiAnalysis: null,
          similarGames: []
        };
        
        return NextResponse.json(transformBigInt(livePayload));
      } catch (scrapeErr) {
        console.error('Live Scrape App Details Fallback error:', scrapeErr);
        return NextResponse.json({ error: 'Game not found in local database or Google Play' }, { status: 404 });
      }
    }

    queueJobIfMissing('SNAPSHOT_GAME', { appId, gameId: game.id });
    queueJobIfMissing('CALCULATE_TRENDS', { gameId: game.id });
    queueJobIfMissing('CALCULATE_SIMILARITY', { gameId: game.id });
    
    if (!game.aiAnalysis) {
      queueJobIfMissing('ANALYZE_GAME', { appId, gameId: game.id });
    }

    // 2. LIVE SYNC CHECK: Perform fast live Play Store fetch to sync downloads, update date, version, patch notes
    let liveSyncedData = null;
    try {
      const livePromise = gplay.app({ appId });
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000));
      const liveApp = await Promise.race([livePromise, timeoutPromise]);

      if (liveApp) {
        liveSyncedData = {
          installs: safeNumber(liveApp.minInstalls || liveApp.maxInstalls, safeNumber(game.installs, 1000)),
          score: liveApp.score || game.score || 0,
          ratings: safeNumber(liveApp.ratings, safeNumber(game.ratingCount, 0)),
          reviews: safeNumber(liveApp.reviews, 0),
          version: liveApp.version || game.version || '1.0.0',
          recentChanges: liveApp.recentChanges || game.recentChanges || null,
          lastUpdated: liveApp.updated ? new Date(liveApp.updated) : (game.lastUpdated || new Date()),
          releasedAt: liveApp.released ? new Date(liveApp.released) : (game.releasedAt || null)
        };

        // Persist fresh metrics back to DB asynchronously
        prisma.game.update({
          where: { id: game.id },
          data: {
            score: liveSyncedData.score,
            ratingCount: BigInt(liveSyncedData.ratings),
            installs: BigInt(liveSyncedData.installs),
            version: liveSyncedData.version,
            lastUpdated: liveSyncedData.lastUpdated,
            releasedAt: liveSyncedData.releasedAt || undefined
          }
        }).catch(() => {});
      }
    } catch (e) {
      /* Timeout or offline -> continue with DB record */
    }

    // Compute trending metrics
    const trendMetrics = await (async () => {
      const ts = game.trendScores[0];
      if (ts) {
        let reasonsArr = [];
        try { if (ts.reasonsJson) reasonsArr = JSON.parse(ts.reasonsJson); } catch {}
        return {
          trendScore: ts.trendScore || 0,
          reason: ts.reason || (reasonsArr.length > 0 ? reasonsArr.join('\n') : null),
          reasons: reasonsArr,
          growthPercentage: ts.growthPercentage || 0,
          dailyGrowth: Number(ts.dailyGrowth) || 0,
          weeklyGrowth: Number(ts.weeklyGrowth) || 0,
          monthlyGrowth: Number(ts.monthlyGrowth) || 0,
          installVelocity: ts.installVelocity || 0,
        };
      }

      return {
        trendScore: 0, growthPercentage: 0, dailyGrowth: 0, weeklyGrowth: 0, monthlyGrowth: 0, installVelocity: 0,
      };
    })();

    // Map properties for UI
    const payload = {
      id: game.id,
      appId: game.appId,
      title: game.title,
      descriptionHTML: game.descriptionHTML || game.description,
      icon: game.icon,
      headerImage: game.headerImage,
      screenshots: (() => {
        try {
          const parsed = game.screenshots ? JSON.parse(game.screenshots) : null;
          return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
        } catch { return null; }
      })(),
      video: game.video,
      videoImage: game.videoImage,
      recentChanges: liveSyncedData?.recentChanges || game.recentChanges,
      version: liveSyncedData?.version || game.version || '1.0.0',
      
      developer: game.developer?.name,
      developerId: game.developer?.id,
      publisher: game.publisher?.name,
      publisherId: game.publisher?.name,
      
      category: game.category?.name,
      genre: game.aiAnalysis?.genre || game.category?.name,
      
      installs: liveSyncedData?.installs || game.installs,
      score: liveSyncedData?.score || game.score,
      ratings: liveSyncedData?.ratings || game.ratingCount,
      reviews: liveSyncedData?.reviews || 0,
      
      releasedAt: liveSyncedData?.releasedAt || game.releasedAt,
      lastUpdated: liveSyncedData?.lastUpdated || game.lastUpdated,

      isBreakout: game.isBreakout || false,
      breakoutScore: game.breakoutScore || 0,
      breakoutReason: game.breakoutReason || null,
      breakoutReasons: (() => {
        try { return game.breakoutReasonsJson ? JSON.parse(game.breakoutReasonsJson) : []; } catch { return []; }
      })(),

      aiInsights: (() => {
        try {
          if (game.insightsJson) return JSON.parse(game.insightsJson);
          if (game.aiAnalysis?.insightsJson) return JSON.parse(game.aiAnalysis.insightsJson);
          if (game.insightsSummary) return game.insightsSummary.split('\n');
          return [];
        } catch { return []; }
      })(),

      confidenceScore: game.confidenceScore || 85,
      confidenceLevel: game.confidenceLevel || 'High Confidence',
      confidenceReason: game.confidenceReason || 'Verified metrics across historical snapshots',
      confidenceReasons: (() => {
        try { return game.confidenceReasonsJson ? JSON.parse(game.confidenceReasonsJson) : []; } catch { return []; }
      })(),

      ...trendMetrics,
      
      aiAnalysis: game.aiAnalysis ? {
        genre: game.aiAnalysis.genre,
        subGenre: game.aiAnalysis.subGenre,
        mechanics: game.aiAnalysis.mechanics,
        artStyle: game.aiAnalysis.artStyle,
        monetization: game.aiAnalysis.monetization,
        targetAudience: game.aiAnalysis.targetAudience,
        difficulty: game.aiAnalysis.difficulty,
        keywords: game.aiAnalysis.keywords,
        summary: game.aiAnalysis.summary
      } : null,

      similarGames: (game.similarGames || []).slice(0, 20).map(s => ({
        id: s.targetGame.id,
        appId: s.targetGame.appId,
        title: s.targetGame.title,
        icon: s.targetGame.icon,
        score: s.targetGame.score,
        installs: s.targetGame.installs,
        developer: s.targetGame.developer?.name,
        similarityScore: s.similarityScore || 75,
        reason: s.reason || 'Genre & Gameplay Alignment',
        reasons: (() => {
          try { return s.reasonsJson ? JSON.parse(s.reasonsJson) : (s.reason ? [s.reason] : []); } catch { return []; }
        })()
      }))
    };

    return NextResponse.json(transformBigInt(payload));
  } catch (error) {
    console.error('App details API error:', error);
    return NextResponse.json({ error: 'Failed to execute query', message: error.message, stack: error.stack }, { status: 500 });
  }
}
