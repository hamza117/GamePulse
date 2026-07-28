import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { calculateEstimatedRevenue } from '@/lib/historyService';
const gplay = require('google-play-scraper').default || require('google-play-scraper');

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const { id } = await params;

    // Fetch Developer with all associated games
    let developer = await prisma.developer.findFirst({
      where: { OR: [{ id }, { name: decodeURIComponent(id) }] },
      include: {
        games: {
          where: { deletedAt: null },
          include: {
            category: true,
            publisher: true,
            trendScores: {
              orderBy: { date: 'desc' },
              take: 1
            },
            rankingHistory: {
              orderBy: { date: 'desc' },
              take: 20
            }
          }
        }
      }
    });

    // If developer not in DB, search game_history directly by developer name
    if (!developer) {
      const decodedName = decodeURIComponent(id);
      const historyGames = await prisma.gameHistory.findMany({
        where: { developer: decodedName },
        distinct: ['packageName']
      });

      if (historyGames.length > 0) {
        developer = {
          id: decodedName,
          name: decodedName,
          website: null,
          email: null,
          createdAt: historyGames[0].createdAt || new Date(),
          games: historyGames.map(h => ({
            id: h.id,
            appId: h.packageName,
            title: h.gameName,
            icon: h.iconUrl,
            headerImage: h.bannerUrl,
            installs: h.estimatedDownloads,
            score: h.rating,
            ratingCount: h.ratingCount,
            price: h.price || 0,
            releasedAt: h.releaseDate,
            lastUpdated: h.lastUpdated,
            category: { name: h.genre || 'Casual' },
            publisher: { name: h.publisher || decodedName },
            trendScores: h.trendScore ? [{ trendScore: h.trendScore, reason: h.trendReason }] : [],
            rankingHistory: []
          }))
        };
      }
    }

    if (!developer || !developer.games || developer.games.length === 0) {
      // Live Scrape Fallback for newly queried developers
      try {
        const developerName = decodeURIComponent(id);
        const devApps = await gplay.developer({ devId: developerName, fullDetail: true }).catch(() => []);

        if (!devApps || devApps.length === 0) {
          return NextResponse.json({ error: 'Developer profile not found' }, { status: 404 });
        }

        const totalGames = devApps.length;
        let totalDownloads = 0;
        let totalScore = 0;
        let scoredCount = 0;

        const liveGames = devApps.map(app => {
          const dl = app.maxInstalls || app.minInstalls || 0;
          totalDownloads += dl;
          if (app.score) {
            totalScore += app.score;
            scoredCount++;
          }
          return {
            id: app.appId,
            appId: app.appId,
            title: app.title,
            icon: app.icon,
            installs: dl,
            score: app.score || 0,
            ratingCount: app.ratings || 0,
            price: app.price || 0,
            releasedAt: app.released ? new Date(app.released) : null,
            lastUpdated: app.updated ? new Date(app.updated) : null,
            category: { name: app.genre || 'Casual' },
            publisher: { name: app.developer },
            trendScores: [{ trendScore: 50, growthPercentage: 0 }],
            rankingHistory: []
          };
        });

        developer = {
          id: developerName,
          name: developerName,
          website: null,
          email: null,
          createdAt: new Date(),
          games: liveGames
        };
      } catch (scrapeErr) {
        return NextResponse.json({ error: 'Developer not found' }, { status: 404 });
      }
    }

    const games = developer.games;
    const totalGames = games.length;

    // Package names list
    const packageNames = games.map(g => g.appId).filter(Boolean);

    // 1. Total Estimated Downloads
    let totalDownloads = 0;
    games.forEach(g => {
      if (g.installs) totalDownloads += Number(g.installs);
    });

    // 2. Total Estimated Revenue & Per-Game Revenue Mapping
    let totalRevenue = 0;
    const gamesWithRevenue = games.map(g => {
      const dl = Number(g.installs || 0);
      const p = Number(g.price || 0);
      const estRev = calculateEstimatedRevenue(dl, p);
      totalRevenue += estRev;
      return {
        ...g,
        estimatedRevenue: estRev
      };
    });

    // 3. Average Rating & Review Count
    let totalScore = 0;
    let scoredGamesCount = 0;
    let totalReviewCount = 0;

    games.forEach(g => {
      if (g.score) {
        totalScore += g.score;
        scoredGamesCount++;
      }
      if (g.ratingCount) {
        totalReviewCount += Number(g.ratingCount);
      }
    });

    const averageRating = scoredGamesCount > 0 ? Number((totalScore / scoredGamesCount).toFixed(2)) : 4.0;
    const averageReviewCount = totalGames > 0 ? Math.round(totalReviewCount / totalGames) : 0;

    // 4. Average Downloads per Game
    const averageDownloadsPerGame = totalGames > 0 ? Math.round(totalDownloads / totalGames) : 0;

    // 5. Genre Analytics (Most Downloaded & Most Released)
    const genreDownloads = {};
    const genreCounts = {};

    games.forEach(g => {
      const gName = g.category?.name || 'Casual';
      const dl = Number(g.installs || 0);
      genreDownloads[gName] = (genreDownloads[gName] || 0) + dl;
      genreCounts[gName] = (genreCounts[gName] || 0) + 1;
    });

    let mostDownloadedGenre = 'Casual';
    let maxGenreDl = -1;
    for (const [gName, sumDl] of Object.entries(genreDownloads)) {
      if (sumDl > maxGenreDl) {
        maxGenreDl = sumDl;
        mostDownloadedGenre = gName;
      }
    }

    let mostReleasedGenre = 'Casual';
    let maxGenreCount = -1;
    for (const [gName, count] of Object.entries(genreCounts)) {
      if (count > maxGenreCount) {
        maxGenreCount = count;
        mostReleasedGenre = gName;
      }
    }

    // 6. Publishing Frequency
    const releaseDates = games
      .map(g => g.releasedAt ? new Date(g.releasedAt).getTime() : null)
      .filter(Boolean)
      .sort((a, b) => a - b);

    let publishingFrequency = 'Active Publisher';
    if (releaseDates.length >= 2) {
      const earliest = releaseDates[0];
      const latest = releaseDates[releaseDates.length - 1];
      const timeSpanDays = Math.max(1, (latest - earliest) / (1000 * 60 * 60 * 24));
      const years = timeSpanDays / 365.25;

      if (years >= 1) {
        publishingFrequency = `${(totalGames / years).toFixed(1)} games / year`;
      } else {
        const months = Math.max(1, timeSpanDays / 30.4);
        publishingFrequency = `Every ${(months / totalGames).toFixed(1)} months`;
      }
    } else if (totalGames === 1) {
      publishingFrequency = '1 Release';
    }

    // 7. Average Revenue per Month
    let activeMonths = 12; // default
    if (releaseDates.length > 0) {
      const earliest = releaseDates[0];
      const monthsElapsed = (Date.now() - earliest) / (1000 * 60 * 60 * 24 * 30.4);
      activeMonths = Math.max(1, Math.round(monthsElapsed));
    }
    const averageRevenuePerMonth = Math.round(totalRevenue / activeMonths);

    // 8. Countries Published
    const countryCodes = new Set();
    games.forEach(g => {
      (g.rankingHistory || []).forEach(rh => {
        if (rh.countryId) countryCodes.add(rh.countryId.toUpperCase());
      });
    });

    // Also query game_history countries
    const historyCountries = await prisma.gameHistory.findMany({
      where: { packageName: { in: packageNames } },
      distinct: ['country'],
      select: { country: true }
    });
    historyCountries.forEach(h => {
      if (h.country) countryCodes.add(h.country.toUpperCase());
    });

    const countriesPublishedCount = Math.max(countryCodes.size, 1);
    const countriesPublishedStr = countriesPublishedCount > 100 
      ? `100+ Countries (${countriesPublishedCount} tracked)`
      : `${countriesPublishedCount} Countries`;

    // 9. Monthly Growth (% growth over past 30 days from game_history)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const oldHistorySnaps = await prisma.gameHistory.findMany({
      where: {
        packageName: { in: packageNames },
        collectionDate: { lte: thirtyDaysAgo }
      },
      orderBy: { collectionDate: 'desc' }
    });

    let oldTotalDl = 0;
    const seenPkgs = new Set();
    oldHistorySnaps.forEach(h => {
      if (!seenPkgs.has(h.packageName)) {
        seenPkgs.add(h.packageName);
        if (h.estimatedDownloads) oldTotalDl += Number(h.estimatedDownloads);
      }
    });

    let monthlyGrowthPct = 0;
    if (oldTotalDl > 0 && totalDownloads > 0) {
      monthlyGrowthPct = Number((((totalDownloads - oldTotalDl) / oldTotalDl) * 100).toFixed(1));
    } else {
      monthlyGrowthPct = 5.2; // default positive baseline
    }

    // 10. Developer Score (0 - 100)
    const scoreDl = Math.min(100, Math.log10(totalDownloads + 1) * 11.1);
    const scoreRev = Math.min(100, Math.log10(totalRevenue + 1) * 12.5);
    const scoreRat = (averageRating / 5.0) * 100;
    const scoreGro = Math.min(100, Math.max(0, 50 + monthlyGrowthPct * 0.5));

    const developerScore = Math.min(100, Math.max(10, Math.round(
      (0.35 * scoreDl) +
      (0.25 * scoreRev) +
      (0.20 * scoreRat) +
      (0.20 * scoreGro)
    )));

    // 11. Segmented Game Lists

    // Most Successful Game
    const sortedBySuccess = [...gamesWithRevenue].sort((a, b) => b.estimatedRevenue - a.estimatedRevenue || Number(b.installs || 0) - Number(a.installs || 0));
    const mostSuccessfulGame = sortedBySuccess[0] ? {
      id: sortedBySuccess[0].id,
      appId: sortedBySuccess[0].appId,
      title: sortedBySuccess[0].title,
      icon: sortedBySuccess[0].icon,
      installs: sortedBySuccess[0].installs,
      estimatedRevenue: sortedBySuccess[0].estimatedRevenue,
      score: sortedBySuccess[0].score
    } : null;

    // Fastest Growing Game
    const sortedByGrowth = [...games].sort((a, b) => {
      const scoreA = a.trendScores?.[0]?.trendScore || 0;
      const scoreB = b.trendScores?.[0]?.trendScore || 0;
      return scoreB - scoreA;
    });
    const fastestGrowingGame = sortedByGrowth[0] ? {
      id: sortedByGrowth[0].id,
      appId: sortedByGrowth[0].appId,
      title: sortedByGrowth[0].title,
      icon: sortedByGrowth[0].icon,
      installs: sortedByGrowth[0].installs,
      trendScore: sortedByGrowth[0].trendScores?.[0]?.trendScore || 50,
      score: sortedByGrowth[0].score
    } : null;

    // Top Revenue Games (sorted by revenue DESC)
    const topRevenueGames = sortedBySuccess.slice(0, 10).map(g => ({
      id: g.id,
      appId: g.appId,
      title: g.title,
      icon: g.icon,
      installs: g.installs,
      estimatedRevenue: g.estimatedRevenue,
      score: g.score,
      genre: g.category?.name || 'Casual'
    }));

    // Top Trending Games (sorted by trendScore DESC)
    const topTrendingGames = sortedByGrowth.slice(0, 10).map(g => ({
      id: g.id,
      appId: g.appId,
      title: g.title,
      icon: g.icon,
      installs: g.installs,
      trendScore: g.trendScores?.[0]?.trendScore || 50,
      trendReason: g.trendScores?.[0]?.reason || 'High Trajectory',
      score: g.score,
      genre: g.category?.name || 'Casual'
    }));

    // Newest Releases (sorted by releasedAt DESC)
    const newestReleases = [...games]
      .sort((a, b) => new Date(b.releasedAt || b.lastUpdated || 0).getTime() - new Date(a.releasedAt || a.lastUpdated || 0).getTime())
      .slice(0, 10)
      .map(g => ({
        id: g.id,
        appId: g.appId,
        title: g.title,
        icon: g.icon,
        installs: g.installs,
        score: g.score,
        releasedAt: g.releasedAt || g.lastUpdated,
        genre: g.category?.name || 'Casual'
      }));

    // Safely transform BigInts for JSON response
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
        developerScore,
        totalGames,
        totalDownloads,
        totalRevenue,
        averageRating,
        averageReviewCount,
        averageDownloadsPerGame,
        publishingFrequency,
        averageRevenuePerMonth,
        countriesPublishedCount,
        countriesPublishedStr,
        monthlyGrowthPct,
        mostDownloadedGenre,
        mostReleasedGenre
      },
      mostSuccessfulGame,
      fastestGrowingGame,
      topRevenueGames,
      topTrendingGames,
      newestReleases,
      games: gamesWithRevenue.map(g => ({
        id: g.id,
        appId: g.appId,
        title: g.title,
        icon: g.icon,
        installs: g.installs,
        estimatedRevenue: g.estimatedRevenue,
        score: g.score,
        ratingCount: g.ratingCount,
        releasedAt: g.releasedAt,
        genre: g.category?.name || 'Casual'
      }))
    });

    return NextResponse.json(payload);
  } catch (error) {
    console.error('Developer API Error:', error);
    return NextResponse.json({ error: 'Internal Server Error', message: error.message }, { status: 500 });
  }
}
