import gplay from 'google-play-scraper';
import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });
const prisma = new PrismaClient({ adapter });

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const { appId } = await request.json();
    if (!appId) {
      return NextResponse.json({ error: 'appId is required' }, { status: 400 });
    }

    const appData = await gplay.app({ appId }).catch(() => null);

    if (!appData) {
      return NextResponse.json({ error: 'App not found on Play Store' }, { status: 404 });
    }

    // Upsert developer
    let developer = await prisma.developer.findFirst({
      where: { name: appData.developer }
    });

    if (!developer) {
      developer = await prisma.developer.create({
        data: {
          name: appData.developer,
          email: appData.developerEmail || null,
          website: appData.developerWebsite || null
        }
      });
    }

    // Upsert game
    const updatedGame = await prisma.game.upsert({
      where: { appId },
      update: {
        title: appData.title,
        icon: appData.icon,
        headerImage: appData.headerImage || appData.icon,
        description: appData.description,
        score: appData.score || 0,
        installs: appData.installs || '0',
        genre: appData.genre || 'Game',
        updated: appData.updated ? new Date(appData.updated) : new Date()
      },
      create: {
        appId,
        title: appData.title,
        icon: appData.icon,
        headerImage: appData.headerImage || appData.icon,
        description: appData.description,
        score: appData.score || 0,
        installs: appData.installs || '0',
        genre: appData.genre || 'Game',
        developerId: developer.id,
        updated: appData.updated ? new Date(appData.updated) : new Date()
      }
    });

    return NextResponse.json({ success: true, game: updatedGame });
  } catch (error) {
    console.error('Refresh App Error:', error);
    return NextResponse.json({ error: 'Failed to refresh app live data' }, { status: 500 });
  }
}
