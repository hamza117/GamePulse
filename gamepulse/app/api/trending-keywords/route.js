import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// Words too generic to be useful as keywords in any context
const COMMON_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'free', 'new', 'pro', 'plus', 'lite',
  'play', 'best', 'top', 'super', 'mega', 'ultra', 'mini', 'max', 'go',
  'fun', 'cool', 'epic', 'world', 'city', 'life', 'time', 'day', 'all',
  'you', 'your', 'from', 'this', 'that', 'are', 'was', 'has', 'not',
  'now', 'one', 'two', 'get', 'set', 'tap', 'use', 'can', 'app', 'apps',
]);

// Extra stop words only relevant when mode=games (too generic for game listings)
const GAME_STOP_WORDS = new Set([
  ...COMMON_STOP_WORDS,
  'game', 'games', 'king', 'star', 'land', 'zone', 'rush', 'quest', 'run', 'sim',
]);

// Extra stop words only relevant when mode=apps
const APP_STOP_WORDS = new Set([
  ...COMMON_STOP_WORDS,
  'app', 'apps', 'tool', 'tools', 'android', 'phone', 'mobile', 'device',
]);

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') || 'games'; // 'games' | 'apps' | 'all'

    // Build category filter based on mode
    // Google Play category IDs: games start with "GAME_", apps don't
    let categoryFilter = {};
    if (mode === 'games') {
      categoryFilter = {
        category: {
          playStoreId: { startsWith: 'GAME' }
        }
      };
    } else if (mode === 'apps') {
      categoryFilter = {
        category: {
          NOT: { playStoreId: { startsWith: 'GAME' } }
        }
      };
    }
    // mode === 'all' → no category filter

    const stopWords = mode === 'apps' ? APP_STOP_WORDS : GAME_STOP_WORDS;

    // Fetch top items by installs, filtered by mode
    const items = await prisma.game.findMany({
      where: {
        deletedAt: null,
        ...categoryFilter,
      },
      select: { title: true, description: true },
      orderBy: { installs: 'desc' },
      take: 500,
    });

    // Extract keywords from titles (weighted) and descriptions (lighter weight)
    const wordFreq = {};

    for (const item of items) {
      // Title words — higher weight (×3)
      const titleWords = item.title
        .toLowerCase()
        .replace(/[^a-z\s]/g, '')
        .split(/\s+/);
      for (const word of titleWords) {
        if (word.length >= 3 && !stopWords.has(word)) {
          wordFreq[word] = (wordFreq[word] || 0) + 3;
        }
      }

      // Description words — lower weight (×1), first 200 chars only
      if (item.description) {
        const descWords = item.description
          .toLowerCase()
          .replace(/[^a-z\s]/g, '')
          .split(/\s+/)
          .slice(0, 60); // roughly first 200 chars of words
        for (const word of descWords) {
          if (word.length >= 4 && !stopWords.has(word)) {
            wordFreq[word] = (wordFreq[word] || 0) + 1;
          }
        }
      }
    }

    const keywords = Object.entries(wordFreq)
      .filter(([, count]) => count >= 4)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([keyword, count]) => ({ keyword, count }));

    return NextResponse.json({ keywords, mode });
  } catch (error) {
    console.error('Trending Keywords Error:', error);
    return NextResponse.json({ keywords: [], mode: 'unknown' });
  }
}
