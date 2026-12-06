import { NextResponse } from 'next/server';
import gplay from 'google-play-scraper';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

function fastBigIntReviver(key, value) {
  return typeof value === 'bigint' ? value.toString() : value;
}

function toJSONSafe(obj) {
  return JSON.parse(JSON.stringify(obj, fastBigIntReviver));
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const appId = searchParams.get('appId');

    if (!appId) {
      return NextResponse.json({ error: 'appId parameter is required' }, { status: 400 });
    }

    const cacheKey = `api:report:v1:${appId}`;
    try {
      const cached = await cache.get(cacheKey);
      if (cached) return NextResponse.json(cached);
    } catch (e) {}

    // Fetch primary app data
    let appData = null;
    try {
      appData = await gplay.app({ appId });
    } catch (e) {}

    // Check DB as well
    const dbGame = await prisma.game.findUnique({
      where: { appId },
      include: {
        category: true,
        developer: true,
        trendScores: { orderBy: { date: 'desc' }, take: 1 },
        rankingHistory: { orderBy: { date: 'desc' }, take: 1 }
      }
    });

    if (!appData && !dbGame) {
      return NextResponse.json({ error: `Application "${appId}" not found` }, { status: 404 });
    }

    const title = appData?.title || dbGame?.title || appId;
    const developer = appData?.developer || dbGame?.developer?.name || 'Studio';
    const icon = appData?.icon || dbGame?.icon || '/placeholder.png';
    const score = appData?.score || dbGame?.score || 0;
    const ratings = appData?.ratings || Number(dbGame?.ratingCount || 0);
    const installs = appData?.minInstalls || (dbGame?.installs ? Number(dbGame.installs) : 10000);
    const genre = appData?.genre || dbGame?.category?.name || 'Mobile Gaming';
    const summary = appData?.summary || (dbGame?.description ? dbGame.description.slice(0, 150) : '');
    const description = appData?.description || dbGame?.description || '';
    const released = appData?.released || (dbGame?.releasedAt ? dbGame.releasedAt.toISOString().slice(0, 10) : 'N/A');
    const updated = appData?.updated ? new Date(appData.updated).toLocaleDateString() : (dbGame?.lastUpdated ? dbGame.lastUpdated.toLocaleDateString() : 'Recent');
    const offersIAP = appData ? appData.offersIAP : dbGame?.offersIAP;
    const adSupported = appData ? appData.adSupported : dbGame?.adSupported;
    const contentRating = appData?.contentRating || dbGame?.contentRating || 'Everyone';

    // Financial estimations
    const estDAU = Math.max(500, Math.round(installs * 0.045));
    const dailyAdRev = adSupported ? Math.round((estDAU * 2.8 * 14.0) / 1000) : 0;
    const monthlyAdRev = dailyAdRev * 30;
    const dailyIapRev = offersIAP ? Math.round(installs * 0.0015 * 0.03 * 12.50) : 0;
    const monthlyIapRev = dailyIapRev * 30;
    const monthlyGrossRev = monthlyAdRev + monthlyIapRev;
    const monthlyNetRev = Math.round(monthlyGrossRev * 0.82); // Blended platform deduction
    const annualRunRate = monthlyGrossRev * 12;

    // Fetch genre competitors
    let competitors = [];
    try {
      if (dbGame?.categoryId) {
        competitors = await prisma.game.findMany({
          where: {
            deletedAt: null,
            categoryId: dbGame.categoryId,
            appId: { not: appId }
          },
          orderBy: { installs: 'desc' },
          take: 3,
          select: {
            appId: true,
            title: true,
            icon: true,
            score: true,
            installs: true,
            developer: { select: { name: true } }
          }
        });
      } else {
        const topSameGenre = await gplay.list({
          category: appData?.genreId || 'GAME',
          collection: gplay.collection.TOP_FREE,
          num: 4
        }).catch(() => []);
        competitors = topSameGenre.filter(c => c.appId !== appId).slice(0, 3).map(c => ({
          appId: c.appId,
          title: c.title,
          icon: c.icon,
          score: c.score,
          installs: c.minInstalls,
          developer: { name: c.developer }
        }));
      }
    } catch (e) {}

    // Strategic synthesis
    const strengths = [];
    const opportunities = [];
    const risks = [];

    if (score >= 4.3) {
      strengths.push(`High user advocacy with ★ ${score.toFixed(1)} star rating across ${ratings.toLocaleString()} reviews.`);
    } else {
      opportunities.push(`Review score optimization: improving player onboarding can raise rating from ★ ${score.toFixed(1)}.`);
    }

    if (installs >= 10000000) {
      strengths.push(`Massive global user base exceeding ${installs.toLocaleString()} installs, giving high organic brand recognition.`);
    } else if (installs <= 50000) {
      strengths.push(`Agile micro-cap stage with high growth headroom and low acquisition saturation.`);
      opportunities.push(`Scale paid UA channels while store competition index remains favorable.`);
    }

    if (offersIAP && adSupported) {
      strengths.push(`Hybrid monetization model capturing both non-paying ad impressions and high-value IAP spenders.`);
    } else if (offersIAP) {
      opportunities.push(`Integrate rewarded video ads to monetize non-converting free players without cannibalizing IAP.`);
    }

    risks.push(`Genre competition from established category leaders.`);
    if (!adSupported && !offersIAP) {
      risks.push(`Unclear monetization pipeline: currently relies on upfront purchase or unmonetized traffic.`);
    }

    const report = toJSONSafe({
      success: true,
      reportId: `EBR-${appId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}-${Date.now().toString().slice(-4)}`,
      generatedAt: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      app: {
        appId,
        title,
        developer,
        icon,
        genre,
        score,
        ratings,
        installs,
        contentRating,
        released,
        updated,
        summary,
        description: description.slice(0, 600) + '...',
        offersIAP,
        adSupported
      },
      kpis: {
        estDAU: estDAU.toLocaleString(),
        monthlyGrossRev: `$${monthlyGrossRev.toLocaleString()}`,
        monthlyNetRev: `$${monthlyNetRev.toLocaleString()}`,
        annualRunRate: `$${annualRunRate.toLocaleString()}`,
        adRevMonthly: `$${monthlyAdRev.toLocaleString()}`,
        iapRevMonthly: `$${monthlyIapRev.toLocaleString()}`
      },
      strategicAnalysis: {
        executiveVerdict: `${title} exhibits strong positioning within the ${genre} market. Current performance indicates viable retention dynamics with annualized run-rate potential of $${annualRunRate.toLocaleString()}.`,
        strengths,
        opportunities,
        risks
      },
      competitors
    });

    try {
      await cache.set(cacheKey, report, 3600);
    } catch (e) {}

    return NextResponse.json(report, {
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' }
    });
  } catch (error) {
    console.error('Report generation error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Report generation failed' }, { status: 500 });
  }
}
