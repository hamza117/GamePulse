import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getModeFilter, filterItemsByMode, getGameCategoryIds } from '@/lib/categoryHelper';
const gplay = require('google-play-scraper').default || require('google-play-scraper');

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q') || '';
    
    // Autocomplete mode only returns top 5 minimal matches
    const isAutocomplete = searchParams.get('autocomplete') === 'true';

    const rawMode = searchParams.get('mode');
    const mode = rawMode === 'apps' ? 'apps' : 'games';

    // Base query setup
    const catIds = await getGameCategoryIds(prisma);
    const where = { deletedAt: null, ...getModeFilter(mode, catIds) };

    if (q) {
      where.OR = [
        { title: { contains: q } },
        { developer: { name: { contains: q } } },
        { publisher: { name: { contains: q } } }
      ];
    }

    if (!isAutocomplete) {
      // Extensive Filters
      const minDownloads = searchParams.get('minDownloads');
      const minRating = searchParams.get('minRating');
      const publisher = searchParams.get('publisher');
      const developer = searchParams.get('developer');
      const genre = searchParams.get('genre');
      const country = searchParams.get('country');
      const minReleaseDate = searchParams.get('minReleaseDate');
      const maxReleaseDate = searchParams.get('maxReleaseDate');
      const minUpdateDate = searchParams.get('minUpdateDate');
      const maxUpdateDate = searchParams.get('maxUpdateDate');
      const minTrendScore = searchParams.get('minTrendScore');
      const minGrowth = searchParams.get('minGrowth');

      if (minDownloads) where.installs = { gte: BigInt(minDownloads) };
      if (minRating) where.score = { gte: parseFloat(minRating) };
      
      if (publisher) where.publisher = { name: { contains: publisher } };
      if (developer) where.developer = { name: { contains: developer } };
      
      if (genre) {
        where.aiAnalysis = { isNot: null, genre: { contains: genre } };
      }

      if (country) {
        where.availableCountries = { some: { name: { contains: country } } };
      }

      if (minReleaseDate || maxReleaseDate) {
        where.releasedAt = {};
        if (minReleaseDate) where.releasedAt.gte = new Date(minReleaseDate);
        if (maxReleaseDate) where.releasedAt.lte = new Date(maxReleaseDate);
      }

      if (minUpdateDate || maxUpdateDate) {
        where.lastUpdated = {};
        if (minUpdateDate) where.lastUpdated.gte = new Date(minUpdateDate);
        if (maxUpdateDate) where.lastUpdated.lte = new Date(maxUpdateDate);
      }

      if (minTrendScore || minGrowth) {
        where.trendScores = {
          some: {}
        };
        if (minTrendScore) where.trendScores.some.trendScore = { gte: parseFloat(minTrendScore) };
        if (minGrowth) where.trendScores.some.growthPercentage = { gte: parseFloat(minGrowth) };
      }
    }

    // Execute query
    let rawResults = await prisma.game.findMany({
      where,
      include: {
        category: true,
        developer: true,
        publisher: true,
        aiAnalysis: true,
        trendScores: {
          orderBy: { date: 'desc' },
          take: 1
        }
      },
      take: isAutocomplete ? 8 : 100,
      orderBy: { installs: 'desc' }
    });

    const results = filterItemsByMode(rawResults, mode);

    // Safely transform BigInt to Strings for JSON response
    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    if (isAutocomplete) {
      // Simplified payload for autocomplete dropdowns
      const autocompletePayload = results.map(g => ({
        id: g.id,
        appId: g.appId,
        title: g.title,
        icon: g.icon,
        developer: g.developer?.name || 'Unknown',
        type: 'Game'
      }));

      if (q) {
        const devs = await prisma.developer.findMany({
          where: { name: { contains: q } },
          take: 3
        });
        devs.forEach(d => {
          autocompletePayload.push({ id: d.id, title: d.name, type: 'Developer' });
        });
      }

      // LIVE SCRAPER FALLBACK FOR AUTOCOMPLETE
      if (autocompletePayload.length === 0 && q) {
        try {
          const liveResults = await gplay.search({ term: q, num: 10 });
          const { isItemAGame } = require('@/lib/categoryHelper');
          
          liveResults.filter(app => isItemAGame(app)).slice(0, 5).forEach(app => {
            autocompletePayload.push({
              id: app.appId,
              appId: app.appId,
              title: app.title,
              icon: app.icon,
              developer: app.developer || 'Unknown',
              type: 'Game'
            });
          });
        } catch (scrapeErr) {
          console.error('Live Scrape Autocomplete Fallback error:', scrapeErr);
        }
      }

      return NextResponse.json(transformBigInt(autocompletePayload));
    }

    // Full search payload
    const payload = results.map(g => ({
      id: g.id,
      appId: g.appId,
      title: g.title,
      icon: g.icon,
      score: g.score,
      installs: g.installs,
      developer: g.developer?.name || 'Unknown',
      publisher: g.publisher?.name || 'Unknown',
      genre: g.aiAnalysis?.genre || g.category?.name || 'Unknown',
      releasedAt: g.releasedAt,
      lastUpdated: g.lastUpdated,
      trendScore: g.trendScores[0]?.trendScore || 0,
      growthPercentage: g.trendScores[0]?.growthPercentage || 0
    }));

    // LIVE SCRAPER FALLBACK
    // If the local database has no matches, fetch directly from Google Play.
    if (payload.length === 0 && q) {
      try {
        const liveResults = await gplay.search({ term: q, num: 20, fullDetail: true });
        const { isItemAGame } = require('@/lib/categoryHelper');
        
        const livePayload = liveResults.filter(app => isItemAGame(app)).map(app => ({
          id: app.appId, // Use appId as mock ID
          appId: app.appId,
          title: app.title,
          icon: app.icon,
          score: app.score,
          installs: (app.maxInstalls || app.minInstalls || 0).toString(),
          developer: app.developer || 'Unknown',
          publisher: app.developer || 'Unknown',
          genre: app.genre || 'Unknown',
          releasedAt: null,
          lastUpdated: app.updated ? new Date(app.updated).toISOString() : null,
          trendScore: 0,
          growthPercentage: 0
        }));
        return NextResponse.json(transformBigInt(livePayload));
      } catch (scrapeErr) {
        console.error('Live Scrape Fallback error:', scrapeErr);
      }
    }

    return NextResponse.json(transformBigInt(payload));
  } catch (error) {
    console.error('Advanced Search API error:', error);
    return NextResponse.json({ error: 'Failed to execute search' }, { status: 500 });
  }
}
