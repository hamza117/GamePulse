import fs from 'fs';
import path from 'path';

let isSeeding = false;

export async function ensureDatabaseSeeded(prisma) {
  if (isSeeding) return;
  try {
    const gameCount = await prisma.game.count().catch(() => 0);
    if (gameCount > 0) return;

    isSeeding = true;
    console.log('[AUTO-SEED] Empty production database detected. Searching for seed_data.json...');

    const candidatePaths = [
      path.resolve(process.cwd(), 'prisma', 'seed_data.json'),
      path.resolve(process.cwd(), 'gamepulse', 'prisma', 'seed_data.json'),
      path.resolve(__dirname, '..', 'prisma', 'seed_data.json')
    ];

    const seedPath = candidatePaths.find(p => fs.existsSync(p));
    if (!seedPath) {
      console.warn('[AUTO-SEED] seed_data.json not found in candidate paths:', candidatePaths);
      isSeeding = false;
      return;
    }

    console.log('[AUTO-SEED] Loading seed data from:', seedPath);
    const seedData = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));
    const now = new Date();

    // 1. Seed Categories
    for (const cat of seedData.categories || []) {
      await prisma.category.upsert({
        where: { playStoreId: cat.playStoreId },
        update: { name: cat.name },
        create: {
          id: cat.id,
          playStoreId: cat.playStoreId,
          name: cat.name
        }
      }).catch(() => {});
    }

    let defaultCategory = await prisma.category.findFirst({ where: { playStoreId: 'GAME_ARCADE' } });
    if (!defaultCategory) {
      defaultCategory = await prisma.category.create({
        data: { playStoreId: 'GAME_ARCADE', name: 'Arcade' }
      }).catch(() => null);
    }
    if (!defaultCategory) {
      defaultCategory = await prisma.category.findFirst();
    }

    // 2. Seed Developers & Publishers
    const devMap = new Map();
    for (const d of seedData.developers || []) {
      let dev = await prisma.developer.findFirst({ where: { name: d.name } });
      if (!dev) {
        dev = await prisma.developer.create({ data: { name: d.name } }).catch(() => null);
      }
      if (dev) devMap.set(d.name, dev.id);
    }

    const pubMap = new Map();
    for (const p of seedData.publishers || []) {
      let pub = await prisma.publisher.findFirst({ where: { name: p.name } });
      if (!pub) {
        pub = await prisma.publisher.create({ data: { name: p.name } }).catch(() => null);
      }
      if (pub) pubMap.set(p.name, pub.id);
    }

    // 3. Seed Games & Sub-records
    for (const g of seedData.games || []) {
      const devId = devMap.get(g.developerName);
      const pubId = pubMap.get(g.publisherName);

      let catObj = await prisma.category.findUnique({ where: { playStoreId: g.categoryPlayStoreId || 'GAME_ARCADE' } });
      if (!catObj && g.categoryName) {
        catObj = await prisma.category.findFirst({ where: { name: g.categoryName } });
      }
      if (!catObj) catObj = defaultCategory;

      const newGame = await prisma.game.upsert({
        where: { appId: g.appId },
        update: {
          score: g.score || 4.5,
          installs: g.installs ? BigInt(g.installs) : 100000n,
          isBreakout: g.isBreakout || false,
          breakoutScore: g.breakoutScore || 0,
          confidenceScore: g.confidenceScore || 85,
          confidenceLevel: g.confidenceLevel || 'High Confidence',
          categoryId: catObj?.id || defaultCategory?.id
        },
        create: {
          appId: g.appId,
          title: g.title,
          description: g.description || '',
          icon: g.icon,
          headerImage: g.headerImage || g.icon,
          score: g.score || 4.5,
          ratingCount: g.ratingCount ? BigInt(g.ratingCount) : 5000n,
          installs: g.installs ? BigInt(g.installs) : 100000n,
          price: g.price || 0,
          releasedAt: g.releasedAt ? new Date(g.releasedAt) : now,
          lastUpdated: g.lastUpdated ? new Date(g.lastUpdated) : now,
          isBreakout: g.isBreakout || false,
          breakoutScore: g.breakoutScore || 0,
          breakoutReason: g.breakoutReason || null,
          breakoutReasonsJson: g.breakoutReasonsJson || null,
          confidenceScore: g.confidenceScore || 85,
          confidenceLevel: g.confidenceLevel || 'High Confidence',
          confidenceReason: g.confidenceReason || 'Verified metrics',
          confidenceReasonsJson: g.confidenceReasonsJson || null,
          insightsSummary: g.insightsSummary || null,
          insightsJson: g.insightsJson || null,
          developerId: devId || null,
          publisherId: pubId || null,
          categoryId: catObj?.id || defaultCategory?.id
        }
      });

      await prisma.trendScore.create({
        data: {
          date: now,
          trendScore: g.trendScore || 75,
          growthPercentage: g.growthPercentage || 12.5,
          gameId: newGame.id
        }
      }).catch(() => {});
    }

    console.log(`[AUTO-SEED] Successfully seeded database with ${seedData.games.length} games!`);
  } catch (error) {
    console.error('[AUTO-SEED] Seeding error:', error.message);
  } finally {
    isSeeding = false;
  }
}
