const gplay = require('google-play-scraper').default || require('google-play-scraper');
const appstore = require('app-store-scraper');
const { PrismaLibSql } = require('@prisma/adapter-libsql');
const { PrismaClient } = require('@prisma/client');

const adapter = new PrismaLibSql({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});
const prisma = new PrismaClient({ adapter });

const PLAY_GAME_CATS = [
  'GAME_ACTION', 'GAME_ADVENTURE', 'GAME_ARCADE', 'GAME_CASUAL',
  'GAME_PUZZLE', 'GAME_RACING', 'GAME_ROLE_PLAYING', 'GAME_SIMULATION', 'GAME_STRATEGY',
];

const PLAY_APP_CATS = [
  'PRODUCTIVITY', 'TOOLS', 'FINANCE', 'ENTERTAINMENT',
  'EDUCATION', 'SOCIAL', 'PHOTOGRAPHY', 'HEALTH_AND_FITNESS',
];

async function upsertRecord({ appId, title, description, icon, score, ratings, installs, price, offersIAP, adSupported, contentRating, version, releasedAt, updatedAt, developer, genreId, genreName }) {
  try {
    let dev = await prisma.developer.findFirst({ where: { name: developer } });
    if (!dev) dev = await prisma.developer.create({ data: { name: developer } });

    const cat = await prisma.category.upsert({
      where: { playStoreId: genreId },
      update: { name: genreName },
      create: { playStoreId: genreId, name: genreName },
    });

    await prisma.game.upsert({
      where: { appId },
      update: {
        title,
        icon,
        score,
        ratingCount: BigInt(ratings || 0),
        installs: BigInt(installs || 0),
        price: Number(price || 0),
        offersIAP: Boolean(offersIAP),
        adSupported: Boolean(adSupported),
        contentRating: contentRating || '—',
        version: version || '—',
        ...(releasedAt ? { releasedAt } : {}),
        ...(updatedAt ? { lastUpdated: updatedAt } : {}),
        developerId: dev.id,
        categoryId: cat.id,
      },
      create: {
        appId,
        title,
        description: description || '',
        icon: icon || '',
        score: Number(score || 0),
        ratingCount: BigInt(ratings || 0),
        installs: BigInt(installs || 0),
        price: Number(price || 0),
        offersIAP: Boolean(offersIAP),
        adSupported: Boolean(adSupported),
        contentRating: contentRating || '—',
        version: version || '—',
        releasedAt,
        lastUpdated: updatedAt,
        developerId: dev.id,
        categoryId: cat.id,
      },
    });
    return true;
  } catch (e) {
    return false;
  }
}

async function run() {
  let saved = 0;

  for (const catKey of PLAY_GAME_CATS) {
    try {
      const list = await gplay.list({
        category: gplay.category[catKey],
        collection: gplay.collection.TOP_FREE,
        num: 25,
        country: 'us',
        fullDetail: true,
      });
      for (const a of list) {
        const rel = a.released ? new Date(a.released) : null;
        const upd = a.updated ? new Date(a.updated) : null;
        const ok = await upsertRecord({
          appId: a.appId,
          title: (a.title || a.appId).replace(/â„¢/g, '™').replace(/â€™/g, '’'),
          description: a.description || a.summary || '',
          icon: a.icon,
          score: a.score || 0,
          ratings: a.ratings || 0,
          installs: a.minInstalls || 0,
          price: a.price || 0,
          offersIAP: a.offersIAP,
          adSupported: a.adSupported,
          contentRating: a.contentRating,
          version: a.version,
          releasedAt: rel && !isNaN(rel.getTime()) ? rel : null,
          updatedAt: upd && !isNaN(upd.getTime()) ? upd : null,
          developer: a.developer || 'Unknown Developer',
          genreId: a.genreId || catKey,
          genreName: a.genre || 'Game',
        });
        if (ok) saved++;
      }
      console.log(`Synced Play ${catKey}: ${list.length} items`);
    } catch (e) {}
  }

  for (const catKey of PLAY_APP_CATS) {
    try {
      const list = await gplay.list({
        category: gplay.category[catKey],
        collection: gplay.collection.TOP_FREE,
        num: 20,
        country: 'us',
        fullDetail: true,
      });
      for (const a of list) {
        const rel = a.released ? new Date(a.released) : null;
        const upd = a.updated ? new Date(a.updated) : null;
        const ok = await upsertRecord({
          appId: a.appId,
          title: (a.title || a.appId).replace(/â„¢/g, '™').replace(/â€™/g, '’'),
          description: a.description || a.summary || '',
          icon: a.icon,
          score: a.score || 0,
          ratings: a.ratings || 0,
          installs: a.minInstalls || 0,
          price: a.price || 0,
          offersIAP: a.offersIAP,
          adSupported: a.adSupported,
          contentRating: a.contentRating,
          version: a.version,
          releasedAt: rel && !isNaN(rel.getTime()) ? rel : null,
          updatedAt: upd && !isNaN(upd.getTime()) ? upd : null,
          developer: a.developer || 'Unknown Developer',
          genreId: a.genreId || catKey,
          genreName: a.genre || 'App',
        });
        if (ok) saved++;
      }
      console.log(`Synced Play ${catKey}: ${list.length} items`);
    } catch (e) {}
  }

  try {
    const iosGames = await appstore.list({ collection: appstore.collection.TOP_FREE_IOS, category: appstore.category.GAMES, num: 50, country: 'us', fullDetail: true });
    for (const a of iosGames) {
      const rel = a.released ? new Date(a.released) : null;
      const upd = a.updated ? new Date(a.updated) : null;
      const ok = await upsertRecord({
        appId: String(a.appId || a.id),
        title: a.title || 'Game',
        description: a.description || '',
        icon: a.icon,
        score: a.score || 0,
        ratings: a.reviews || 0,
        installs: 0,
        price: a.price || 0,
        offersIAP: Boolean(a.inAppPurchases),
        adSupported: false,
        contentRating: a.contentRating,
        version: a.version,
        releasedAt: rel && !isNaN(rel.getTime()) ? rel : null,
        updatedAt: upd && !isNaN(upd.getTime()) ? upd : null,
        developer: a.developer || 'Unknown Developer',
        genreId: 'IOS_GAME',
        genreName: a.primaryGenre || 'Games',
      });
      if (ok) saved++;
    }
    console.log(`Synced iOS Games: ${iosGames.length} items`);
  } catch (e) {}

  console.log(`Total real apps & games upserted to Turso: ${saved}`);
}

run()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
