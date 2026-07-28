require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const parentDb = path.resolve(__dirname, '..', '..', 'gamepulse.db');
const dbPath = fs.existsSync(parentDb) ? parentDb : path.resolve(__dirname, '..', 'gamepulse.db');
const adapter = new PrismaBetterSqlite3({ url: `file:${dbPath}` });
const prisma = new PrismaClient({ adapter });

async function exportSeedData() {
  console.log('=== Exporting Production Database Seed JSON ===');

  const categories = await prisma.category.findMany();
  const developers = await prisma.developer.findMany({ take: 200 });
  const publishers = await prisma.publisher.findMany({ take: 200 });
  const games = await prisma.game.findMany({
    where: { deletedAt: null },
    include: {
      category: true,
      developer: { select: { id: true, name: true } },
      publisher: { select: { id: true, name: true } },
      trendScores: { orderBy: { date: 'desc' }, take: 1 },
      aiAnalysis: true
    },
    take: 500
  });

  const seedPayload = {
    categories,
    developers,
    publishers,
    games: games.map(g => ({
      id: g.id,
      appId: g.appId,
      title: g.title,
      description: g.description,
      icon: g.icon,
      headerImage: g.headerImage,
      score: g.score,
      ratingCount: g.ratingCount ? g.ratingCount.toString() : null,
      installs: g.installs ? g.installs.toString() : null,
      price: g.price,
      releasedAt: g.releasedAt,
      lastUpdated: g.lastUpdated,
      isBreakout: g.isBreakout,
      breakoutScore: g.breakoutScore,
      breakoutReason: g.breakoutReason,
      breakoutReasonsJson: g.breakoutReasonsJson,
      confidenceScore: g.confidenceScore,
      confidenceLevel: g.confidenceLevel,
      confidenceReason: g.confidenceReason,
      confidenceReasonsJson: g.confidenceReasonsJson,
      insightsSummary: g.insightsSummary,
      insightsJson: g.insightsJson,
      developerName: g.developer?.name || 'Unknown',
      publisherName: g.publisher?.name || 'Unknown',
      categoryPlayStoreId: g.category?.playStoreId || 'GAME_ARCADE',
      categoryName: g.category?.name || 'Arcade',
      trendScore: g.trendScores?.[0]?.trendScore || 75,
      growthPercentage: g.trendScores?.[0]?.growthPercentage || 12.5,
      subGenre: g.aiAnalysis?.subGenre || null,
      monetization: g.aiAnalysis?.monetization || null,
      keywords: g.aiAnalysis?.keywords || null
    }))
  };

  const seedPath = path.resolve(__dirname, '..', 'prisma', 'seed_data.json');
  fs.writeFileSync(seedPath, JSON.stringify(seedPayload));
  console.log(`✓ Successfully exported seed data to ${seedPath} (${(fs.statSync(seedPath).size / (1024 * 1024)).toFixed(2)} MB)`);

  await prisma.$disconnect();
}

exportSeedData().catch(console.error);
