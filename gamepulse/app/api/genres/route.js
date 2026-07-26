import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';


export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const genres = [
      { id: 'hypercasual', name: 'Hypercasual', keywords: ['hyper', 'runner', 'tap', 'stack', 'jam', 'idle'] },
      { id: 'sandbox', name: 'Sandbox & UGC', keywords: ['sandbox', 'roblox', 'minecraft', 'craft', 'block', 'avatar'] },
      { id: 'puzzle', name: 'Match-3 & Puzzle', keywords: ['match', 'puzzle', 'merge', 'blast', 'sort', 'nuts'] },
      { id: 'rpg', name: 'RPG & Strategy', keywords: ['rpg', 'hero', 'battle', 'war', 'empire', 'arena'] },
      { id: 'shooter', name: 'FPS & Battle Royale', keywords: ['shooter', 'pubg', 'fire', 'sniper', 'fps', 'combat'] },
      { id: 'casual', name: 'Arcade & Action', keywords: ['arcade', 'action', 'dash', 'clash', 'smash', 'jump'] }
    ];

    const genreData = await Promise.all(
      genres.map(async (g) => {
        const topGame = await prisma.game.findFirst({
          where: {
            deletedAt: null,
            OR: g.keywords.map(kw => ({
              OR: [
                { title: { contains: kw } },
                { description: { contains: kw } }
              ]
            }))
          },
          include: { developer: { select: { name: true } } },
          orderBy: { installs: 'desc' }
        });

        const count = await prisma.game.count({
          where: {
            deletedAt: null,
            OR: g.keywords.map(kw => ({
              OR: [
                { title: { contains: kw } },
                { description: { contains: kw } }
              ]
            }))
          }
        });

        const avgRatingResult = await prisma.game.aggregate({
          _avg: { score: true },
          where: {
            deletedAt: null,
            score: { not: null },
            OR: g.keywords.map(kw => ({
              OR: [
                { title: { contains: kw } },
                { description: { contains: kw } }
              ]
            }))
          }
        });

        return {
          id: g.id,
          name: g.name,
          totalGames: count,
          avgRating: avgRatingResult._avg.score ? avgRatingResult._avg.score.toFixed(1) : null,
          topGame: topGame ? {
            title: topGame.title,
            appId: topGame.appId,
            icon: topGame.icon,
            developer: topGame.developer?.name || 'Unknown'
          } : null
        };
      })
    );

    return NextResponse.json({ genres: genreData });
  } catch (error) {
    console.error('Genre Matrix Error:', error);
    return NextResponse.json({ error: 'Failed to fetch genre taxonomy matrix' }, { status: 500 });
  }
}
