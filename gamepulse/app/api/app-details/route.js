import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
const gplay = require('google-play-scraper').default || require('google-play-scraper');


export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const appId = searchParams.get('appId');

    if (!appId) {
      return NextResponse.json({ error: 'Missing appId' }, { status: 400 });
    }

    // Natively query from DB instead of live scraping
    const game = await prisma.game.findUnique({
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

    // ==========================================
    // ON-DEMAND BACKGROUND PROCESSING
    // Queue intelligence tasks silently without blocking the request
    // ==========================================
    const queueJobIfMissing = async (type, payload) => {
      try {
        const payloadStr = JSON.stringify(payload);
        const existing = await prisma.job.findFirst({ where: { type, status: 'PENDING', payload: payloadStr } });
        if (!existing) await prisma.job.create({ data: { type, payload: payloadStr } });
      } catch (e) { /* ignore silently */ }
    };

    if (!game) {
      // LIVE SCRAPER FALLBACK: If game is not in local DB, fetch from Google Play directly
      try {
        const liveApp = await gplay.app({ appId });
        
        // Queue a job to properly scrape and insert this game into the DB in the background
        queueJobIfMissing('SCRAPE_GAME', { appId });

        // Construct mock payload for UI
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
          
          developer: liveApp.developer,
          developerId: liveApp.developerId || liveApp.developer,
          publisher: liveApp.developer, // Publisher not directly exposed by scraper often
          publisherId: liveApp.developerId || liveApp.developer,
          
          category: liveApp.genre,
          genre: liveApp.genre,
          
          installs: liveApp.maxInstalls || liveApp.minInstalls || 0,
          score: liveApp.score || 0,
          ratings: liveApp.ratings || 0,
          reviews: liveApp.reviews || 0,
          
          releasedAt: liveApp.released ? new Date(liveApp.released) : null,
          lastUpdated: liveApp.updated ? new Date(liveApp.updated) : null,

          // Default missing trend data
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
    // ==========================================

    // Compute trending metrics — calculate from snapshots if TrendScore data is null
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

      // Compute growth on-the-fly from snapshots
      try {
        const now = new Date();
        const snapshots = await prisma.snapshot.findMany({
          where: { gameId: game.id },
          orderBy: { timestamp: 'asc' },
          select: { timestamp: true, downloads: true },
        });

        if (snapshots.length < 2) {
          return {
            trendScore: ts?.trendScore || 0,
            growthPercentage: 0, dailyGrowth: 0, weeklyGrowth: 0, monthlyGrowth: 0, installVelocity: 0,
          };
        }

        const latest = snapshots[snapshots.length - 1];
        const latestDl = Number(latest.downloads || 0);

        const calcGrowth = (daysAgo) => {
          const cutoff = new Date(now);
          cutoff.setDate(cutoff.getDate() - daysAgo);
          // Find the closest snapshot to the cutoff date
          const older = snapshots.reduce((best, s) => {
            if (new Date(s.timestamp) <= cutoff) return s;
            return best;
          }, null);
          if (!older || !older.downloads) return 0;
          const olderDl = Number(older.downloads);
          if (olderDl === 0) return 0;
          return ((latestDl - olderDl) / olderDl) * 100;
        };

        // Calculate install velocity (installs per day over the data range)
        const first = snapshots[0];
        const firstDl = Number(first.downloads || 0);
        const daySpan = Math.max(1, (new Date(latest.timestamp) - new Date(first.timestamp)) / (1000 * 60 * 60 * 24));
        const velocity = (latestDl - firstDl) / daySpan;

        return {
          trendScore: ts?.trendScore || 0,
          growthPercentage: calcGrowth(7),
          dailyGrowth: calcGrowth(1),
          weeklyGrowth: calcGrowth(7),
          monthlyGrowth: calcGrowth(30),
          installVelocity: Math.max(0, Math.round(velocity)),
        };
      } catch {
        return {
          trendScore: ts?.trendScore || 0,
          growthPercentage: 0, dailyGrowth: 0, weeklyGrowth: 0, monthlyGrowth: 0, installVelocity: 0,
        };
      }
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
      recentChanges: game.recentChanges,
      
      developer: game.developer?.name,
      developerId: game.developer?.id,
      publisher: game.publisher?.name,
      publisherId: game.publisher?.name, // Publisher uses name as key mostly
      
      category: game.category?.name,
      genre: game.aiAnalysis?.genre || game.category?.name,
      
      installs: game.installs,
      score: game.score,
      ratings: game.ratings,
      reviews: game.reviews,
      
      releasedAt: game.releasedAt,
      lastUpdated: game.lastUpdated,

      // Breakout Metadata
      isBreakout: game.isBreakout || false,
      breakoutScore: game.breakoutScore || 0,
      breakoutReason: game.breakoutReason || null,
      breakoutReasons: (() => {
        try { return game.breakoutReasonsJson ? JSON.parse(game.breakoutReasonsJson) : []; } catch { return []; }
      })(),

      // AI Insights List
      aiInsights: (() => {
        try {
          if (game.insightsJson) return JSON.parse(game.insightsJson);
          if (game.aiAnalysis?.insightsJson) return JSON.parse(game.aiAnalysis.insightsJson);
          if (game.insightsSummary) return game.insightsSummary.split('\n');
          return [];
        } catch { return []; }
      })(),

      // Data Confidence Metadata
      confidenceScore: game.confidenceScore || 85,
      confidenceLevel: game.confidenceLevel || 'High Confidence',
      confidenceReason: game.confidenceReason || 'Verified metrics across historical snapshots',
      confidenceReasons: (() => {
        try { return game.confidenceReasonsJson ? JSON.parse(game.confidenceReasonsJson) : []; } catch { return []; }
      })(),

      // Trending Metrics (computed above)
      ...trendMetrics,
      
      // AI Metadata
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

      // Similar Games (Top 20 Deduplicated)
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

    // If screenshots are missing, fetch them live from Google Play and backfill the DB
    if (!payload.screenshots) {
      try {
        const liveApp = await gplay.app({ appId: game.appId });
        if (liveApp.screenshots && liveApp.screenshots.length > 0) {
          payload.screenshots = liveApp.screenshots;
          // Also backfill video/videoImage/descriptionHTML/recentChanges if available
          if (liveApp.video) payload.video = liveApp.video;
          if (liveApp.videoImage) payload.videoImage = liveApp.videoImage;
          if (liveApp.descriptionHTML) payload.descriptionHTML = liveApp.descriptionHTML;
          if (liveApp.recentChanges) payload.recentChanges = liveApp.recentChanges;
          // Persist screenshots back to DB in the background (don't block the request)
          prisma.game.update({
            where: { appId: game.appId },
            data: { screenshots: JSON.stringify(liveApp.screenshots) }
          }).catch(() => { /* silently ignore persistence errors */ });
        }
      } catch { /* live fetch failed, continue without screenshots */ }
    }

    return NextResponse.json(transformBigInt(payload));
  } catch (error) {
    console.error('App details API error:', error);
    return NextResponse.json({ error: 'Failed to execute query', message: error.message, stack: error.stack }, { status: 500 });
  }
}
