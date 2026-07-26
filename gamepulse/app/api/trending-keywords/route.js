import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'game', 'games', 'free', 'new', 'pro',
  'app', 'play', 'best', 'top', 'super', 'mega', 'ultra', 'mini',
  'fun', 'cool', 'epic', 'world', 'city', 'life', 'time', 'day',
  'king', 'star', 'land', 'zone', 'rush', 'quest', 'run', 'sim',
  'you', 'your', 'all', 'from', 'this', 'that', 'are', 'was', 'has'
]);

export async function GET() {
  try {
    const games = await prisma.game.findMany({
      where: { deletedAt: null },
      select: { title: true },
      orderBy: { installs: 'desc' },
      take: 500
    });

    const wordFreq = {};
    for (const game of games) {
      const words = game.title.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/);
      for (const word of words) {
        if (word.length >= 3 && !STOP_WORDS.has(word)) {
          wordFreq[word] = (wordFreq[word] || 0) + 1;
        }
      }
    }

    const keywords = Object.entries(wordFreq)
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([keyword, count]) => ({ keyword, count }));

    return NextResponse.json({ keywords });
  } catch (error) {
    console.error('Trending Keywords Error:', error);
    return NextResponse.json({ keywords: [] });
  }
}
