import prisma from './prisma.js';
import { deduplicateScreenshots } from './aso/scraper.js';
import { normalizeCategoryPlayStoreId } from './categoryHelper.js';
const gplay = require('google-play-scraper').default || require('google-play-scraper');

const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined) return fallback;
  const n= Number(String(val).replace(/[^0-9.]/g, ''));
  return isNaN(n) ? fallback : n;
};

export async function scrapeAndIngestNewReleases() {
  const targetCategories = [
    gplay.category.GAME_CASUAL,
    gplay.category.GAME_ACTION,
    gplay.category.GAME_PUZZLE,
    gplay.category.GAME_ARCADE,
    gplay.category.GAME_STRATEGY,
    gplay.category.GAME_ROLE_PLAYING,
    gplay.category.GAME_SIMULATION,
    gplay.category.GAME_SPORTS,
    gplay.category.GAME_RACING,
    gplay.category.GAME_CARD,
    gplay.category.GAME_BOARD,
    gplay.category.GAME_ADVENTURE,
    gplay.category.GAME_EDUCATIONAL,
    gplay.category.GAME_MUSIC,
    gplay.category.GAME_TRIVIA,
    gplay.category.PRODUCTIVITY,
    gplay.category.TOOLS,
    gplay.category.ENTERTAINMENT,
    gplay.category.SOCIAL,
    gplay.category.FINANCE,
    gplay.category.LIFESTYLE,
    gplay.category.HEALTH_AND_FITNESS,
    gplay.category.PHOTOGRAPHY,
    gplay.category.SHOPPING,
    gplay.category.COMMUNICATION,
    gplay.category.BUSINESS,
    gplay.category.EDUCATION,
    gplay.category.NEWS_AND_MAGAZINES,
    gplay.category.MUSIC_AND_AUDIO,
    gplay.category.PERSONALIZATION,
    gplay.category.BOOKS_AND_REFERENCE,
    gplay.category.FOOD_AND_DRINK,
    gplay.category.MEDICAL,
    gplay.category.WEATHER
  ];

  const scrapedAppIds = new Set();

  for (const cat of targetCategories) {
    try {
      const items = await gplay.list({
        category: cat,
        collection: gplay.collection.NEW_FREE,
        num: 20
      }).catch(() => []);
      (items || []).forEach(item => {
        if (item && item.appId) scrapedAppIds.add(item.appId);
      });
    } catch {}
  }

  try {
    const generalNewFree = await gplay.list({ collection: gplay.collection.NEW_FREE, num: 50 }).catch(() => []);
    const generalTopFree = await gplay.list({ collection: gplay.collection.TOP_FREE, num: 50 }).catch(() => []);
    const generalNewPaid = await gplay.list({ collection: gplay.collection.NEW_PAID, num: 50 }).catch(() => []);
    [...(generalNewFree || []), ...(generalTopFree || []), ...(generalNewPaid || [])].forEach(item => {
      if (item && item.appId) scrapedAppIds.add(item.appId);
    });
  } catch {}

  const appIdList = Array.from(scrapedAppIds).slice(0, 60);
  let ingestedCount = 0;

  for (const appId of appIdList) {
    try {
      const fullApp = await gplay.app({ appId }).catch(() => null);
      if (!fullApp || !fullApp.appId) continue;

      const rawGenreId = fullApp.genreId;
      const genreName = fullApp.genre || 'Casual';
      const isAppHint = rawGenreId ? !rawGenreId.startsWith('GAME') : false;
      const genreId = normalizeCategoryPlayStoreId(rawGenreId, genreName, isAppHint);
      const devName = fullApp.developer || 'Unknown Developer';
      const devId = fullApp.developerId || devName;

      let releasedAtDate = new Date();
      if (fullApp.released) {
        const parsedRel = new Date(fullApp.released);
        if (!isNaN(parsedRel.getTime())) releasedAtDate = parsedRel;
      } else if (fullApp.updated) {
        const parsedUpd = new Date(fullApp.updated);
        if (!isNaN(parsedUpd.getTime())) releasedAtDate = parsedUpd;
      }

      const cleanScreenshots = deduplicateScreenshots(fullApp.screenshots || []);

      let categoryObj = await prisma.category.findFirst({
        where: { OR: [{ playStoreId: genreId }, { name: genreName }] }
      });
      if (!categoryObj) {
        categoryObj = await prisma.category.create({
          data: {
            name: genreName,
            playStoreId: genreId,
            description: genreName + ' Category'
          }
        });
      }

      let devObj = await prisma.developer.findFirst({
        where: { OR: [{ id: devId }, { name: devName }] }
      });
      if (!devObj) {
        devObj = await prisma.developer.create({
          data: {
            id: devId,
            name: devName,
            email: fullApp.developerEmail || null,
            website: fullApp.developerWebsite || null
          }
        });
      }

      const installsVal = BigInt(safeNumber(fullApp.minInstalls || fullApp.maxInstalls, 1000));
      const scoreVal = typeof fullApp.score === 'number' ? fullApp.score : 4.3;
      const ratingCountVal = BigInt(safeNumber(fullApp.ratings, 50));

      await prisma.game.upsert({
        where: { appId: fullApp.appId },
        update: {
          title: fullApp.title || 'Untitled',
          icon: fullApp.icon || '',
          headerImage: fullApp.headerImage || fullApp.icon || '',
          screenshots: JSON.stringify(cleanScreenshots),
          score: scoreVal,
          ratingCount: ratingCountVal,
          installs: installsVal,
          releasedAt: releasedAtDate,
          lastUpdated: fullApp.updated ? new Date(fullApp.updated) : new Date(),
          version: fullApp.version || '1.0.0'
        },
        create: {
          appId: fullApp.appId,
          title: fullApp.title || 'Untitled',
          description: fullApp.summary || fullApp.description || '',
          icon: fullApp.icon || '',
          headerImage: fullApp.headerImage || fullApp.icon || '',
          screenshots: JSON.stringify(cleanScreenshots),
          score: scoreVal,
          ratingCount: ratingCountVal,
          installs: installsVal,
          releasedAt: releasedAtDate,
          lastUpdated: fullApp.updated ? new Date(fullApp.updated) : new Date(),
          version: fullApp.version || '1.0.0',
          developerId: devObj.id,
          categoryId: categoryObj.id
        }
      });

      const historyDate = new Date(releasedAtDate.setHours(12, 0, 0, 0));
      const existingHistory = await prisma.gameHistory.findFirst({
        where: { packageName: fullApp.appId, collectionDate: historyDate }
      });

      if (!existingHistory) {
        await prisma.gameHistory.create({
          data: {
            packageName: fullApp.appId,
            gameName: fullApp.title,
            developer: devName,
            publisher: devName,
            estimatedDownloads: installsVal,
            rating: scoreVal,
            ratingCount: ratingCountVal,
            iconUrl: fullApp.icon,
            bannerUrl: fullApp.headerImage || fullApp.icon,
            collectionDate: historyDate,
            trendScore: Math.round(scoreVal * 18 + 10),
            trendReason: 'Newly Published Google Play Store Release'
          }
        }).catch(() => {});
      }

      ingestedCount++;
    } catch {}
  }
  return { success: true, ingested: ingestedCount };
}