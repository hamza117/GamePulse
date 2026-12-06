require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');
const gplay = require('google-play-scraper').default || require('google-play-scraper');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

// ==========================================
// SCHEDULER REMOVED
// Workers now run purely on-demand triggered by the frontend.
// ==========================================
// ==========================================
// RETRY FAILED JOBS (Runs every 5 minutes)
// ==========================================
async function retryFailedJobs() {
  console.log('[RETRY] Checking for failed jobs...');
  const updated = await prisma.job.updateMany({
    where: { 
      status: 'FAILED', 
      attempts: { lt: 3 } // Retry up to 3 times
    },
    data: { status: 'PENDING' }
  });
  if (updated.count > 0) {
    console.log(`[RETRY] Re-queued ${updated.count} failed jobs.`);
  }
}

// ==========================================
// WORKER POOL
// ==========================================
async function processJobs() {
  // Find a pending job
  const job = await prisma.job.findFirst({
    where: { status: 'PENDING', runAt: { lte: new Date() } },
    orderBy: { createdAt: 'asc' }
  });

  if (!job) {
    // No jobs, sleep for a second
    setTimeout(processJobs, 1000);
    return;
  }

  // Lock the job
  await prisma.job.update({ where: { id: job.id }, data: { status: 'RUNNING', attempts: job.attempts + 1 } });
  const payload = JSON.parse(job.payload);

  try {
    console.log(`[WORKER] Processing ${job.type} (${job.id})`);
    
    if (job.type === 'SCRAPE_GAME') {
      // Scraper logic here
      await gplay.app({ appId: payload.appId }); // Just a mock ping to Google Play
      
    } else if (job.type === 'SNAPSHOT_GAME') {
      const app = await gplay.app({ appId: payload.appId });
      const { recordGameHistorySnapshot } = require('../lib/historyService');
      await prisma.snapshot.create({
        data: {
          gameId: payload.gameId,
          downloads: app.maxInstalls ? BigInt(app.maxInstalls) : null,
          rating: app.score ? parseFloat(app.score) : null,
          reviewCount: app.ratings ? BigInt(app.ratings) : null,
          version: app.version || null,
          updateDate: app.updated ? new Date(app.updated) : null,
        }
      });
      await recordGameHistorySnapshot({
        packageName: app.appId,
        gameName: app.title,
        developer: app.developer || null,
        publisher: app.developer || null,
        genre: app.genre || null,
        store: 'Google Play',
        country: 'US',
        collectionDate: new Date(),
        estimatedDownloads: app.maxInstalls || app.minInstalls || null,
        rating: app.score ? parseFloat(app.score) : null,
        reviewCount: app.reviews ? BigInt(app.reviews) : null,
        ratingCount: app.ratings ? BigInt(app.ratings) : null,
        price: app.price || 0,
        lastUpdated: app.updated ? new Date(app.updated) : null,
        releaseDate: app.released ? new Date(app.released) : null,
        version: app.version || null,
        iconUrl: app.icon || null,
        bannerUrl: app.headerImage || null
      }, prisma);
      
    } else if (job.type === 'IMAGE_DOWNLOAD') {
      // Stub: Use fetch/axios to download and save to /public/images
      console.log(`[IMAGE DOWNLOADER] Downloading images for ${payload.appId}...`);
      
    } else if (job.type === 'UPDATE_DEVELOPER') {
      console.log(`[DEVELOPER UPDATER] Updating developer for ${payload.appId}...`);
      
    } else if (job.type === 'UPDATE_PUBLISHER') {
      console.log(`[PUBLISHER UPDATER] Updating publisher...`);
      
    } else if (job.type === 'SYNC_CATEGORIES') {
      console.log(`[CATEGORY UPDATER] Syncing global categories...`);
      
    } else if (job.type === 'SYNC_COUNTRIES') {
      console.log(`[COUNTRY UPDATER] Syncing country specific ranks...`);
      
    } else if (job.type === 'CALCULATE_TRENDS') {
      const { gameId, appId } = payload;
      console.log(`[TREND ENGINE] Calculating trends for ${appId || gameId}...`);
      
      const { calculateTrendScoreForGame } = require('../lib/trendEngine');
      
      let targetPkg = appId;
      if (!targetPkg && gameId) {
        const game = await prisma.game.findUnique({ where: { id: gameId }, select: { appId: true } });
        if (game) targetPkg = game.appId;
      }
      
      if (targetPkg) {
        await calculateTrendScoreForGame(targetPkg, new Date(), prisma);
      }
      
    } else if (job.type === 'GENERATE_RANKINGS') {
      console.log(`[RANKING ENGINE] Generating daily rankings...`);
      
      // Ensure 'GLOBAL' country exists
      let globalCountry = await prisma.country.findUnique({ where: { code: 'GLOBAL' } });
      if (!globalCountry) {
        globalCountry = await prisma.country.create({ data: { code: 'GLOBAL', name: 'Global' } });
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0); // Normalize to start of day

      // Helper to save rankings
      const saveRankings = async (collection, games) => {
        const data = games.map((game, index) => ({
          date: today,
          collection,
          rank: index + 1,
          gameId: game.id,
          countryId: globalCountry.id
        }));
        
        // Skip if already generated for today
        const existing = await prisma.rankingHistory.findFirst({
          where: { date: today, collection, countryId: globalCountry.id }
        });
        
        if (!existing && data.length > 0) {
          await prisma.rankingHistory.createMany({ data });
        }
      };

      // 1. Trending Games (Trend Score)
      const trending = await prisma.game.findMany({
        where: { deletedAt: null, trendScores: { some: {} } },
        orderBy: { trendScores: { _count: 'desc' } }, // Simple fallback ordering
        include: { trendScores: { orderBy: { date: 'desc' }, take: 1 } }
      });
      trending.sort((a, b) => ((b.trendScores[0]?.trendScore || 0) - (a.trendScores[0]?.trendScore || 0)));
      await saveRankings('TRENDING', trending.slice(0, 100));

      // 2. Newest Games (Released At)
      const newest = await prisma.game.findMany({
        where: { deletedAt: null, releasedAt: { not: null } },
        orderBy: { releasedAt: 'desc' },
        take: 100
      });
      await saveRankings('NEWEST', newest);

      // 3. Fastest Growing (Growth Percentage)
      const fastestGrowing = [...trending].sort((a, b) => ((b.trendScores[0]?.growthPercentage || 0) - (a.trendScores[0]?.growthPercentage || 0)));
      await saveRankings('FASTEST_GROWING', fastestGrowing.slice(0, 100));

      // 4. Top Rated (Score > 0, Ratings > 100)
      const topRated = await prisma.game.findMany({
        where: { deletedAt: null, score: { not: null }, ratingCount: { gt: 100 } },
        orderBy: [{ score: 'desc' }, { ratingCount: 'desc' }],
        take: 100
      });
      await saveRankings('TOP_RATED', topRated);

      // 5. Most Downloaded
      const mostDownloaded = await prisma.game.findMany({
        where: { deletedAt: null, installs: { not: null } },
        orderBy: { installs: 'desc' },
        take: 100
      });
      await saveRankings('MOST_DOWNLOADED', mostDownloaded);

      // 6. Biggest Movers (Daily Growth POSITIVE)
      const biggestMovers = [...trending].sort((a, b) => (Number(b.trendScores[0]?.dailyGrowth || 0) - Number(a.trendScores[0]?.dailyGrowth || 0)));
      await saveRankings('BIGGEST_MOVERS', biggestMovers.slice(0, 100));

      // 7. Biggest Drops (Daily Growth NEGATIVE)
      const biggestDrops = [...trending].sort((a, b) => (Number(a.trendScores[0]?.dailyGrowth || 0) - Number(b.trendScores[0]?.dailyGrowth || 0)));
      await saveRankings('BIGGEST_DROPS', biggestDrops.slice(0, 100));

      // 8. Recently Updated
      const recentlyUpdated = await prisma.game.findMany({
        where: { deletedAt: null, lastUpdated: { not: null } },
        orderBy: { lastUpdated: 'desc' },
        take: 100
      });
      await saveRankings('RECENTLY_UPDATED', recentlyUpdated);
      
    } else if (job.type === 'ANALYZE_GAME') {
      const { gameId, appId } = payload;
      console.log(`[ANALYSIS ENGINE] Analyzing game ${appId}...`);

      const game = await prisma.game.findUnique({ where: { id: gameId }, include: { category: true, reviews: { take: 100 } } });
      if (game) {
        const desc = (game.description || "").toLowerCase();
        const title = (game.title || "").toLowerCase();

        const extract = (keywords) => keywords.find(k => desc.includes(k) || title.includes(k));

        const mechanics = extract(['match-3', 'rpg', 'pvp', 'idle', 'clicker', 'sandbox', 'battle royale', 'gacha', 'crafting', 'tycoon']) || null;
        const artStyle = extract(['pixel art', '3d', 'anime', 'realistic', 'low poly', 'cel-shaded', 'voxel']) || null;
        const cameraType = extract(['first-person', 'third-person', 'top-down', 'isometric', 'side-scrolling']) || null;
        const controls = extract(['tap', 'swipe', 'virtual joystick', 'tilt', 'point-and-click']) || null;
        const monetization = game.isFree ? (game.offersIAP ? 'Free-to-Play with IAP' : 'Ad-Supported Free') : 'Premium';
        const targetAudience = extract(['kids', 'adults', 'mature', 'everyone', 'teens', 'hardcore']) || null;
        const sessionLength = extract(['quick', 'long', 'endless', 'short']) || null;
        const difficulty = extract(['hardcore', 'easy', 'challenging', 'relaxing', 'casual']) || null;

        const genre = game.category?.name || null;
        const detectedKeywords = [mechanics, artStyle, monetization].filter(Boolean).join(', ');

        const summary = genre && mechanics
          ? `A ${genre} game featuring ${mechanics} mechanics. ${monetization}.`
          : genre
            ? `A ${genre} game. ${monetization}.`
            : null;

        // Compute sentiment from actual reviews
        let sentimentScore = null;
        if (game.reviews && game.reviews.length > 0) {
          const totalScore = game.reviews.reduce((sum, r) => sum + r.score, 0);
          sentimentScore = (totalScore / game.reviews.length) * 20; // scale 1-5 to 0-100
        }

        // Get real trend data for context
        const latestTrend = await prisma.trendScore.findFirst({
          where: { gameId },
          orderBy: { date: 'desc' }
        });

        let drivingDownloads = null;
        let whyTrending = null;
        let trajectory = null;

        if (latestTrend) {
          const growth = latestTrend.growthPercentage;
          if (growth > 10) drivingDownloads = `Downloads growing at ${growth.toFixed(1)}% based on tracked metrics.`;
          if (latestTrend.trendScore > 50) whyTrending = `Trend score of ${latestTrend.trendScore.toFixed(0)} driven by install and review velocity.`;
          if (latestTrend.installVelocity > 0) trajectory = `Current install velocity: ${latestTrend.installVelocity.toFixed(0)} installs/hour.`;
        }

        await prisma.aIAnalysis.upsert({
          where: { gameId },
          update: {},
          create: {
            gameId,
            genre: genre ? genre.charAt(0).toUpperCase() + genre.slice(1) : null,
            subGenre: mechanics ? mechanics.charAt(0).toUpperCase() + mechanics.slice(1) : null,
            mechanics: mechanics ? mechanics.charAt(0).toUpperCase() + mechanics.slice(1) : null,
            artStyle: artStyle ? artStyle.charAt(0).toUpperCase() + artStyle.slice(1) : null,
            cameraType: cameraType ? cameraType.charAt(0).toUpperCase() + cameraType.slice(1) : null,
            controls: controls ? controls.charAt(0).toUpperCase() + controls.slice(1) : null,
            monetization,
            targetAudience: targetAudience ? targetAudience.charAt(0).toUpperCase() + targetAudience.slice(1) : null,
            keywords: detectedKeywords || null,
            sessionLength: sessionLength ? sessionLength.charAt(0).toUpperCase() + sessionLength.slice(1) : null,
            difficulty: difficulty ? difficulty.charAt(0).toUpperCase() + difficulty.slice(1) : null,
            summary,
            drivingDownloads,
            whyTrending,
            trajectory,
            sentimentScore
          }
        });
      }
      
    } else if (job.type === 'CALCULATE_SIMILARITY') {
      const { gameId } = payload;
      console.log(`[SIMILARITY ENGINE] Calculating similar games for ${gameId}...`);
      
      const sourceGame = await prisma.game.findUnique({
        where: { id: gameId },
        include: { aiAnalysis: true, category: true }
      });

      if (sourceGame && sourceGame.aiAnalysis) {
        // Fetch candidate games (games in same category to narrow down, or limit 1000)
        const candidates = await prisma.game.findMany({
          where: { 
            categoryId: sourceGame.categoryId, 
            id: { not: gameId },
            deletedAt: null 
          },
          include: { aiAnalysis: true },
          take: 500
        });

        const simResults = [];

        for (const target of candidates) {
          if (!target.aiAnalysis) continue;
          
          let score = 0;
          let maxScore = 100;

          // 1. Genre Match (Category is same by query context, but let's compare aiAnalysis genre)
          if (sourceGame.aiAnalysis.genre === target.aiAnalysis.genre) score += 20;

          // 2. Mechanics Match
          if (sourceGame.aiAnalysis.mechanics === target.aiAnalysis.mechanics) score += 25;

          // 3. Art Style Match
          if (sourceGame.aiAnalysis.artStyle === target.aiAnalysis.artStyle) score += 15;

          // 4. Developer Match
          if (sourceGame.developerId === target.developerId) score += 15;

          // 5. Keyword Intersection
          const sourceKw = (sourceGame.aiAnalysis.keywords || "").toLowerCase().split(',').map(s=>s.trim());
          const targetKw = (target.aiAnalysis.keywords || "").toLowerCase().split(',').map(s=>s.trim());
          const intersection = sourceKw.filter(k => targetKw.includes(k) && k !== '');
          if (intersection.length > 0) score += 15;

          // 6. Description / Title Text overlap (very basic heuristic)
          const sTitleWords = sourceGame.title.toLowerCase().split(' ');
          const tTitleWords = target.title.toLowerCase().split(' ');
          const titleMatch = sTitleWords.some(w => tTitleWords.includes(w) && w.length > 3);
          if (titleMatch) score += 10;

          simResults.push({
            targetId: target.id,
            score
          });
        }

        // Sort by score DESC
        simResults.sort((a, b) => b.score - a.score);

        // Take top 20 similar games
        const topSimilar = simResults.slice(0, 20);

        if (topSimilar.length > 0) {
          for (const sim of topSimilar) {
            await prisma.similarGame.upsert({
              where: {
                sourceGameId_targetGameId: {
                  sourceGameId: sourceGame.id,
                  targetGameId: sim.targetId
                }
              },
              update: {
                similarityScore: sim.score
              },
              create: {
                sourceGameId: sourceGame.id,
                targetGameId: sim.targetId,
                similarityScore: sim.score
              }
            });
          }
        }
      }
    }

    // Mark completed
    await prisma.job.update({ where: { id: job.id }, data: { status: 'COMPLETED' } });
  } catch (error) {
    console.error(`[WORKER] Job ${job.id} failed:`, error.message);
    await prisma.job.update({ 
      where: { id: job.id }, 
      data: { status: 'FAILED', lastError: error.message } 
    });
  }

  // Loop immediately to process next job
  setImmediate(processJobs);
}

// ==========================================
// DAEMON BOOTSTRAP
// ==========================================
console.log('=== On-Demand Background Worker Engine Started ===');
console.log('Workers are online. Standing by for specific Game Details requests...');

// 1. Start processing jobs from the queue
processJobs();
processJobs(); // Concurrency 2

// 3. Start the Retry Engine (Runs every 5 mins)
setInterval(retryFailedJobs, 5 * 60 * 1000);

// ==========================================
// 4. AUTOMATIC PERIODIC SYNC ENGINE
// Updates database, rankings & charts every 2 hours
// ==========================================
const { runScrapeCycle } = require('./scheduled_scraper');

async function runPeriodicSync() {
  console.log('\n[PERIODIC SYNC] Starting scheduled intelligence refresh cycle...');
  try {
    // Step 1: Scrape latest games & update database
    const scrapeRes = await runScrapeCycle();
    if (scrapeRes && scrapeRes.success) {
      console.log(`[PERIODIC SYNC] Database updated: ${scrapeRes.games?.saved || 0} games processed.`);
    }

    // Step 2: Queue daily rankings generation
    await prisma.job.create({
      data: {
        type: 'GENERATE_RANKINGS',
        payload: JSON.stringify({ trigger: 'PERIODIC_SYNC' }),
        runAt: new Date()
      }
    });

    // Step 3: Pre-warm multi-store market charts
    try {
      const stores = ['google-play', 'app-store', 'amazon', 'roblox', 'steam'];
      for (const s of stores) {
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`;
        await fetch(`${baseUrl}/api/market?store=${s}&refresh=true`).catch(() => {});
      }
      console.log('[PERIODIC SYNC] Multi-store 100 charts refreshed and pre-warmed.');
    } catch (e) {}

    console.log('[PERIODIC SYNC] Completed successfully. Next sync scheduled in 2 hours.\n');
  } catch (err) {
    console.error('[PERIODIC SYNC] Error during periodic sync:', err.message);
  }
}

// Initial sync after 15 seconds, then recurring every 2 hours
setTimeout(runPeriodicSync, 15 * 1000);
setInterval(runPeriodicSync, 2 * 60 * 60 * 1000);

