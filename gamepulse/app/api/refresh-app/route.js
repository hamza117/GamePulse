import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { normalizeCategoryPlayStoreId } from '@/lib/categoryHelper';
const gplay = require('google-play-scraper').default || require('google-play-scraper');

export const dynamic = 'force-dynamic';

const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const n = Number(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? fallback : n;
};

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

    // 1. Resolve Developer
    const devName = appData.developer || 'Unknown Developer';
    let developer = await prisma.developer.findFirst({
      where: { name: devName }
    });

    if (!developer) {
      developer = await prisma.developer.create({
        data: {
          name: devName,
          email: appData.developerEmail || null,
          website: appData.developerWebsite || null
        }
      });
    }

    // 2. Resolve Category using strict normalizeCategoryPlayStoreId
    const rawGenreId = appData.genreId;
    const catName = appData.genre || 'Casual';
    const isAppHint = rawGenreId ? !rawGenreId.startsWith('GAME') : false;
    const catId = normalizeCategoryPlayStoreId(rawGenreId, catName, isAppHint);

    let category = await prisma.category.findUnique({ where: { playStoreId: catId } });
    if (!category) {
      category = await prisma.category.create({ data: { playStoreId: catId, name: catName } });
    }

    // 3. Metric Parsing
    const installs = BigInt(safeNumber(appData.minInstalls || appData.maxInstalls, 1000));
    const ratingCount = BigInt(safeNumber(appData.ratings || appData.reviews, 0));
    const releasedAt = appData.released ? new Date(appData.released) : null;
    const lastUpdated = appData.updated ? new Date(appData.updated) : new Date();

    // 4. Upsert Game with Live Accurate Play Store Data
    const updatedGame = await prisma.game.upsert({
      where: { appId },
      update: {
        title: appData.title,
        icon: appData.icon || null,
        headerImage: appData.headerImage || appData.icon || null,
        description: appData.summary || appData.description || '',
        score: appData.score || 0,
        ratingCount,
        installs,
        price: appData.price || 0,
        isFree: appData.free ?? true,
        offersIAP: appData.offersIAP || false,
        adSupported: appData.adSupported || false,
        version: appData.version || null,
        lastUpdated,
        releasedAt: releasedAt || undefined,
        developerId: developer.id,
        categoryId: category.id
      },
      create: {
        appId,
        title: appData.title,
        description: appData.summary || appData.description || '',
        icon: appData.icon || null,
        headerImage: appData.headerImage || appData.icon || null,
        score: appData.score || 0,
        ratingCount,
        installs,
        price: appData.price || 0,
        isFree: appData.free ?? true,
        offersIAP: appData.offersIAP || false,
        adSupported: appData.adSupported || false,
        version: appData.version || null,
        lastUpdated,
        releasedAt,
        developerId: developer.id,
        categoryId: category.id
      }
    });

    const transformBigInt = (obj) => {
      return JSON.parse(JSON.stringify(obj, (key, value) =>
        typeof value === 'bigint' ? value.toString() : value
      ));
    };

    return NextResponse.json({
      success: true,
      game: transformBigInt({
        ...updatedGame,
        recentChanges: appData.recentChanges || null
      })
    });
  } catch (error) {
    console.error('Refresh App Error:', error);
    return NextResponse.json({ error: 'Failed to refresh app live data', message: error.message }, { status: 500 });
  }
}
