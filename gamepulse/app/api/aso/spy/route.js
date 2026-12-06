import { NextResponse } from 'next/server';
import gplay from 'google-play-scraper';
import prisma from '@/lib/prisma';
import { cache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

const STOP_WORDS = new Set([
  'the', 'and', 'a', 'to', 'of', 'in', 'is', 'it', 'you', 'that', 'with', 'for', 'on', 'are', 'as',
  'this', 'was', 'at', 'by', 'an', 'be', 'from', 'or', 'have', 'has', 'had', 'not', 'but', 'what',
  'all', 'were', 'we', 'when', 'your', 'can', 'there', 'use', 'each', 'which', 'she', 'do',
  'how', 'their', 'if', 'will', 'up', 'other', 'about', 'out', 'many', 'then', 'them', 'these',
  'so', 'some', 'her', 'would', 'make', 'like', 'him', 'into', 'time', 'look', 'two', 'more',
  'go', 'see', 'no', 'way', 'could', 'my', 'than', 'first', 'been', 'call', 'who', 'its',
  'now', 'find', 'long', 'down', 'day', 'did', 'get', 'come', 'made', 'may', 'part', 'app',
  'apps', 'game', 'games', 'play', 'android', 'google', 'phone', 'tablet', 'devices', 'version',
  'new', 'best', 'free', 'online', 'download', 'enjoy', 'experience', 'features', 'more',
  'also', 'just', 'over', 'even', 'most', 'such', 'only', 'very', 'here', 'any', 'where'
]);

function cleanText(text) {
  if (!text) return '';
  return text
    .replace(/<[^>]*>/g, ' ') // Strip HTML tags
    .replace(/[^\w\s-]/g, ' ') // Remove special symbols
    .toLowerCase();
}

function extractKeywords(title = '', summary = '', description = '') {
  const fullRaw = `${title} ${summary} ${description}`;
  const cleaned = cleanText(fullRaw);
  const words = cleaned.split(/\s+/).filter(w => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
  
  const totalWords = words.length || 1;
  const wordCounts = {};

  // Title keywords (weight = 3x)
  const titleWords = new Set(cleanText(title).split(/\s+/).filter(w => w.length >= 3 && !STOP_WORDS.has(w)));
  
  // Summary keywords (weight = 2x)
  const summaryWords = new Set(cleanText(summary).split(/\s+/).filter(w => w.length >= 3 && !STOP_WORDS.has(w)));

  words.forEach(w => {
    wordCounts[w] = (wordCounts[w] || 0) + 1;
  });

  // Extract Bigrams (2-word phrases)
  const bigramCounts = {};
  for (let i = 0; i < words.length - 1; i++) {
    const w1 = words[i];
    const w2 = words[i + 1];
    if (!STOP_WORDS.has(w1) && !STOP_WORDS.has(w2) && w1 !== w2) {
      const phrase = `${w1} ${w2}`;
      bigramCounts[phrase] = (bigramCounts[phrase] || 0) + 1;
    }
  }

  // Format keyword results
  const keywordsMap = new Map();

  Object.entries(wordCounts).forEach(([word, count]) => {
    const inTitle = titleWords.has(word);
    const inSummary = summaryWords.has(word);
    const density = parseFloat(((count / totalWords) * 100).toFixed(2));
    
    keywordsMap.set(word, {
      term: word,
      type: inTitle ? 'Title Target' : inSummary ? 'Short Desc' : 'Description',
      inTitle,
      inSummary,
      count,
      density
    });
  });

  // Include top bigrams with count >= 2
  Object.entries(bigramCounts).forEach(([phrase, count]) => {
    if (count >= 2) {
      const inTitle = cleanText(title).includes(phrase);
      const inSummary = cleanText(summary).includes(phrase);
      const density = parseFloat(((count / totalWords) * 100).toFixed(2));
      keywordsMap.set(phrase, {
        term: phrase,
        type: 'Phrase (Bigram)',
        inTitle,
        inSummary,
        count,
        density
      });
    }
  });

  return {
    totalWords,
    keywordsMap
  };
}

// Search volume and difficulty heuristic
function scoreKeywordMetrics(term, count1, count2, app1Genre, app2Genre) {
  const isMultiword = term.includes(' ');
  const len = term.length;

  // Search volume proxy: popular gaming terms score higher
  let volume = Math.min(95, Math.max(30, Math.round(55 + (len > 5 ? 10 : 0) + (isMultiword ? 15 : 0) + (count1 + count2) * 3)));
  
  // Difficulty proxy: if both apps target heavily, difficulty is higher
  let difficulty = Math.min(98, Math.max(25, Math.round(40 + Math.min(count1, count2) * 12 + (count1 + count2) * 2)));

  return { volume, difficulty };
}

async function fetchAppDetails(appId) {
  // First try Google Play scraper
  try {
    const app = await gplay.app({ appId });
    if (app) return app;
  } catch (e) {}

  // Fallback to database
  const dbGame = await prisma.game.findUnique({
    where: { appId },
    include: { developer: true, category: true }
  });

  if (dbGame) {
    return {
      appId: dbGame.appId,
      title: dbGame.title,
      summary: dbGame.description ? dbGame.description.slice(0, 120) : '',
      description: dbGame.description || '',
      icon: dbGame.icon,
      score: dbGame.score || 0,
      ratings: Number(dbGame.ratingCount || 0),
      installs: dbGame.installs ? Number(dbGame.installs).toLocaleString() + '+' : '10,000+',
      genre: dbGame.category?.name || 'Game',
      developer: dbGame.developer?.name || 'Developer',
      offersIAP: dbGame.offersIAP
    };
  }

  throw new Error(`Unable to fetch app data for "${appId}"`);
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const appId1 = searchParams.get('appId1');
    const appId2 = searchParams.get('appId2');

    if (!appId1 || !appId2) {
      return NextResponse.json({ error: 'Both appId1 and appId2 are required parameters' }, { status: 400 });
    }

    const cacheKey = `api:aso:spy:v1:${appId1}:${appId2}`;
    try {
      const cached = await cache.get(cacheKey);
      if (cached) {
        return NextResponse.json(cached);
      }
    } catch (e) {}

    const [app1, app2] = await Promise.all([
      fetchAppDetails(appId1),
      fetchAppDetails(appId2)
    ]);

    const kwData1 = extractKeywords(app1.title, app1.summary, app1.description);
    const kwData2 = extractKeywords(app2.title, app2.summary, app2.description);

    const map1 = kwData1.keywordsMap;
    const map2 = kwData2.keywordsMap;

    const allTerms = new Set([...map1.keys(), ...map2.keys()]);

    const sharedKeywords = [];
    const app1Exclusive = [];
    const app2Exclusive = []; // Opportunity gaps for App 1

    allTerms.forEach(term => {
      const k1 = map1.get(term);
      const k2 = map2.get(term);

      const count1 = k1 ? k1.count : 0;
      const count2 = k2 ? k2.count : 0;
      const density1 = k1 ? k1.density : 0;
      const density2 = k2 ? k2.density : 0;
      const type = k1 ? k1.type : (k2 ? k2.type : 'Description');
      const inTitle1 = k1 ? k1.inTitle : false;
      const inTitle2 = k2 ? k2.inTitle : false;

      const { volume, difficulty } = scoreKeywordMetrics(term, count1, count2, app1.genre, app2.genre);

      const item = {
        term,
        type,
        inTitle1,
        inTitle2,
        count1,
        count2,
        density1,
        density2,
        volume,
        difficulty,
        opportunityWinner: count1 > count2 ? app1.title : (count2 > count1 ? app2.title : 'Tied')
      };

      if (count1 > 0 && count2 > 0) {
        sharedKeywords.push(item);
      } else if (count1 > 0) {
        app1Exclusive.push(item);
      } else {
        app2Exclusive.push(item);
      }
    });

    // Sort by volume and frequency
    sharedKeywords.sort((a, b) => (b.count1 + b.count2) - (a.count1 + a.count2));
    app1Exclusive.sort((a, b) => b.count1 - a.count1);
    app2Exclusive.sort((a, b) => b.count2 - a.count2);

    // Overlap Index: Sørensen–Dice coefficient
    const totalTerms = map1.size + map2.size;
    const overlapIndex = totalTerms > 0 ? Math.round((2 * sharedKeywords.length / totalTerms) * 100) : 0;

    // Title Optimization Score
    const titleWords1 = cleanText(app1.title).split(/\s+/).filter(w => w.length >= 3);
    const titleWords2 = cleanText(app2.title).split(/\s+/).filter(w => w.length >= 3);
    const titleOptimization1 = Math.min(100, titleWords1.length * 20);
    const titleOptimization2 = Math.min(100, titleWords2.length * 20);

    const payload = {
      success: true,
      app1: {
        appId: app1.appId,
        title: app1.title,
        developer: app1.developer,
        icon: app1.icon || '/placeholder.png',
        score: app1.score || 0,
        ratings: app1.ratings || 0,
        installs: app1.installs,
        genre: app1.genre,
        totalKeywords: map1.size,
        titleOptimizationScore: titleOptimization1
      },
      app2: {
        appId: app2.appId,
        title: app2.title,
        developer: app2.developer,
        icon: app2.icon || '/placeholder.png',
        score: app2.score || 0,
        ratings: app2.ratings || 0,
        installs: app2.installs,
        genre: app2.genre,
        totalKeywords: map2.size,
        titleOptimizationScore: titleOptimization2
      },
      intelligence: {
        overlapIndex,
        sharedCount: sharedKeywords.length,
        app1ExclusiveCount: app1Exclusive.length,
        app2ExclusiveCount: app2Exclusive.length, // Gap count for App 1
        tacticalSummary: overlapIndex > 40
          ? `High keyword overlap (${overlapIndex}%). Both titles compete directly for core high-intent queries.`
          : `Divergent keyword strategy (${overlapIndex}% overlap). App 2 captures distinct semantic clusters not targeted by App 1.`
      },
      sharedKeywords: sharedKeywords.slice(0, 50),
      app1Exclusive: app1Exclusive.slice(0, 50),
      app2Exclusive: app2Exclusive.slice(0, 50), // Gaps
      allKeywords: [...sharedKeywords, ...app1Exclusive, ...app2Exclusive].slice(0, 100)
    };

    try {
      await cache.set(cacheKey, payload, 3600);
    } catch (e) {}

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, max-age=3600, s-maxage=3600'
      }
    });
  } catch (error) {
    console.error('ASO Spy API error:', error);
    return NextResponse.json({
      success: false,
      error: error.message || 'Failed to analyze competitor keywords'
    }, { status: 500 });
  }
}
