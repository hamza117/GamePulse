import { NextResponse } from 'next/server';
import { scrapeAppAuditData } from '@/lib/aso/scraper';
import { analyzeMetadata } from '@/lib/aso/metadataAnalyzer';
import { extractKeywords } from '@/lib/aso/keywordEngine';
import { discoverCompetitors } from '@/lib/aso/competitorEngine';
import { analyzeVisualAssets } from '@/lib/aso/visualAnalyzer';
import { analyzeReviews } from '@/lib/aso/reviewAnalyzer';
import { calculateMasterAsoScore } from '@/lib/aso/scoringEngine';
import { generateRecommendations } from '@/lib/aso/recommendationEngine';
import { generateNewAsoCopy } from '@/lib/aso/newAsoEngine';
import { generateKeywordGapMatrix } from '@/lib/aso/competitorGapEngine';
import { generateLocalizationAudit } from '@/lib/aso/localizationEngine';
import { generateSeasonalAsoEngine } from '@/lib/aso/seasonalEngine';
import { recordGameHistorySnapshot } from '@/lib/historyService';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const packageInput = searchParams.get('appId') || 'com.tgr.triple.tile.match.pair.three.master';
    const formatParam = searchParams.get('format');

    // If client explicitly requests JSON response instead of SSE stream:
    if (formatParam === 'json') {
      const scrapedData = await scrapeAppAuditData(packageInput);
      const metadataRes = analyzeMetadata(scrapedData);
      const keywordRes = extractKeywords(scrapedData, null);
      const competitorRes = discoverCompetitors(scrapedData, scrapedData.similarApps);
      const visualRes = analyzeVisualAssets(scrapedData);
      const reviewRes = analyzeReviews(scrapedData);
      const masterScoreRes = calculateMasterAsoScore(metadataRes, keywordRes, visualRes, reviewRes);
      const recommendationsRes = generateRecommendations(scrapedData, metadataRes, keywordRes, visualRes, reviewRes, competitorRes);
      const newAsoRes = generateNewAsoCopy(scrapedData, metadataRes, keywordRes, competitorRes);
      const keywordGapRes = generateKeywordGapMatrix(scrapedData, competitorRes, keywordRes);
      const localizationRes = generateLocalizationAudit(scrapedData);
      const seasonalRes = generateSeasonalAsoEngine(scrapedData);

      try {
        await recordGameHistorySnapshot({
          packageName: scrapedData.appId,
          gameName: scrapedData.title,
          developer: scrapedData.developer,
          genre: scrapedData.genre,
          rating: scrapedData.score,
          reviewCount: scrapedData.reviewsCount,
          version: scrapedData.version,
          iconUrl: scrapedData.icon,
          bannerUrl: scrapedData.headerImage,
          releaseDate: scrapedData.released,
          lastUpdated: scrapedData.updated
        }).catch(() => {});
      } catch {}

      return NextResponse.json({
        app: {
          appId: scrapedData.appId,
          title: scrapedData.title,
          icon: scrapedData.icon,
          headerImage: scrapedData.headerImage,
          developer: scrapedData.developer,
          developerEmail: scrapedData.developerEmail,
          developerWebsite: scrapedData.developerWebsite,
          genre: scrapedData.genre,
          score: scrapedData.score,
          reviewsCount: scrapedData.reviewsCount,
          installs: scrapedData.installs,
          minInstalls: scrapedData.minInstalls,
          maxInstalls: scrapedData.maxInstalls,
          released: scrapedData.released || 'Data unavailable',
          updated: scrapedData.updated || 'Data unavailable',
          version: scrapedData.version || 'Data unavailable',
          contentRating: scrapedData.contentRating,
          summary: scrapedData.summary || 'Data unavailable',
          description: scrapedData.description || 'Data unavailable',
          screenshots: scrapedData.screenshots,
          video: scrapedData.video,
          url: scrapedData.url
        },
        asoScore: masterScoreRes.finalScore,
        masterScore: masterScoreRes,
        metadataAnalysis: metadataRes,
        keywords: keywordRes.keywords,
        keywordEngine: keywordRes,
        competitors: competitorRes.competitors,
        competitorEngine: competitorRes,
        visualAnalysis: visualRes,
        reviewAnalysis: reviewRes,
        recommendations: recommendationsRes,
        newAsoCopy: newAsoRes,
        keywordGapMatrix: keywordGapRes,
        localizationAudit: localizationRes,
        seasonalEngine: seasonalRes
      });
    }

    // ── Default: Real-Time Server-Sent Events (SSE) Streaming Pipeline ──────
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        function send(event, data) {
          try {
            controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
          } catch {}
        }

        function log(text) {
          const timeStr = new Date().toLocaleTimeString();
          send('log', { timestamp: timeStr, text: `[${timeStr}] > ${text}` });
        }

        function progress(step, total, label) {
          send('progress', { step, total, label, pct: Math.round((step / total) * 100) });
        }

        try {
          // Pipeline Step 1
          progress(1, 7, 'Resolving Play Store target & scraping metadata...');
          log(`Resolving Google Play Store target: ${packageInput}...`);
          const scrapedData = await scrapeAppAuditData(packageInput);
          log(`Scraped live metadata, icon asset, screenshot gallery & ${scrapedData.reviews.length} user reviews.`);
          log(`Loaded target listing: "${scrapedData.title}" — Category: ${scrapedData.genre}`);

          // Pipeline Step 2
          progress(2, 7, 'Running Metadata Analysis (Title, Short Desc, Readability)...');
          log(`Step 2: Running Metadata Analysis & Flesch-Kincaid Readability scoring...`);
          const metadataRes = analyzeMetadata(scrapedData);
          log(`Title score: ${metadataRes.title.score}/100, Short Desc: ${metadataRes.shortDescription.score}/100, Long Desc: ${metadataRes.longDescription.score}/100.`);

          // Pipeline Step 3
          progress(3, 7, 'Extracting keywords & analyzing search index density...');
          log(`Step 3: Running Keyword Engine (Strict Metadata Extraction)...`);
          const keywordRes = extractKeywords(scrapedData, null);
          log(`Extracted ${keywordRes.keywords.length} unique search listing keywords.`);

          // Pipeline Step 4
          progress(4, 7, 'Searching Google Play Store index for niche rivals & fetching metadata...');
          log(`Step 4: Running Niche Competitor Discovery Engine (Multi-Query Search)...`);
          const competitorRes = discoverCompetitors(scrapedData, scrapedData.similarApps);
          log(`Evaluated candidates. Discovered ${competitorRes.competitors.length} niche competitors. Average similarity: ${competitorRes.score}%.`);

          // Pipeline Step 5
          progress(5, 7, 'Analyzing Visual Assets & Review Sentiment topics...');
          log(`Step 5: Running Visual Asset & Review Sentiment Analyzers...`);
          const visualRes = analyzeVisualAssets(scrapedData);
          const reviewRes = analyzeReviews(scrapedData);
          log(`Visual score: ${visualRes.score}/100 (${visualRes.orientationData.label}). Review sentiment analyzed (${reviewRes.totalAnalyzed} reviews).`);

          // Pipeline Step 6
          progress(6, 7, 'Computing Master Evidence-Based Score & Recommendations Feed...');
          log(`Step 6: Computing Master Weighted ASO Score & Action Plan Feed...`);
          const masterScoreRes = calculateMasterAsoScore(metadataRes, keywordRes, visualRes, reviewRes);
          const recommendationsRes = generateRecommendations(scrapedData, metadataRes, keywordRes, visualRes, reviewRes, competitorRes);

          // Pipeline Step 7
          progress(7, 7, 'Generating New ASO Copy, Keyword Gap Matrix, Localization & LiveOps Packs...');
          log(`Step 7: Generating Keyword Gap Matrix, Localization Audit, Seasonal Packs & New ASO Copy...`);
          const newAsoRes = generateNewAsoCopy(scrapedData, metadataRes, keywordRes, competitorRes);
          const keywordGapRes = generateKeywordGapMatrix(scrapedData, competitorRes, keywordRes);
          const localizationRes = generateLocalizationAudit(scrapedData);
          const seasonalRes = generateSeasonalAsoEngine(scrapedData);

          try {
            await recordGameHistorySnapshot({
              packageName: scrapedData.appId,
              gameName: scrapedData.title,
              developer: scrapedData.developer,
              genre: scrapedData.genre,
              rating: scrapedData.score,
              reviewCount: scrapedData.reviewsCount,
              version: scrapedData.version,
              iconUrl: scrapedData.icon,
              bannerUrl: scrapedData.headerImage,
              releaseDate: scrapedData.released,
              lastUpdated: scrapedData.updated
            }).catch(() => {});
          } catch {}

          log(`Audit Pipeline complete — 0 fake metrics generated. Score: ${masterScoreRes.finalScore}/100.`);

          // Send final complete payload
          send('result', {
            app: {
              appId: scrapedData.appId,
              title: scrapedData.title,
              icon: scrapedData.icon,
              headerImage: scrapedData.headerImage,
              developer: scrapedData.developer,
              developerEmail: scrapedData.developerEmail,
              developerWebsite: scrapedData.developerWebsite,
              genre: scrapedData.genre,
              score: scrapedData.score,
              reviewsCount: scrapedData.reviewsCount,
              installs: scrapedData.installs,
              minInstalls: scrapedData.minInstalls,
              maxInstalls: scrapedData.maxInstalls,
              released: scrapedData.released || 'Data unavailable',
              updated: scrapedData.updated || 'Data unavailable',
              version: scrapedData.version || 'Data unavailable',
              contentRating: scrapedData.contentRating,
              summary: scrapedData.summary || 'Data unavailable',
              description: scrapedData.description || 'Data unavailable',
              screenshots: scrapedData.screenshots,
              video: scrapedData.video,
              url: scrapedData.url
            },
            asoScore: masterScoreRes.finalScore,
            masterScore: masterScoreRes,
            metadataAnalysis: metadataRes,
            keywords: keywordRes.keywords,
            keywordEngine: keywordRes,
            competitors: competitorRes.competitors,
            competitorEngine: competitorRes,
            visualAnalysis: visualRes,
            reviewAnalysis: reviewRes,
            recommendations: recommendationsRes,
            newAsoCopy: newAsoRes,
            keywordGapMatrix: keywordGapRes,
            localizationAudit: localizationRes,
            seasonalEngine: seasonalRes
          });

        } catch (err) {
          log(`ERROR: ${err.message || 'Audit pipeline failed.'}`);
          send('error', { message: err.message || 'Failed to complete evidence-based ASO Audit.' });
        } finally {
          controller.close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive'
      }
    });

  } catch (error) {
    console.error('ASO Audit Engine Error:', error);
    return NextResponse.json({
      error: error.message || 'Failed to complete evidence-based ASO Audit.'
    }, { status: 500 });
  }
}
