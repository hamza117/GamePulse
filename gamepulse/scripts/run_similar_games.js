require('dotenv').config();
const { batchGenerateSimilarGames } = require('../lib/similarGamesEngine');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function run() {
  console.log('=== Running Similar Games Recommendation Engine ===');
  try {
    const processedCount = await batchGenerateSimilarGames(20, prisma);
    console.log(`Successfully completed Similar Games engine cycle. Processed ${processedCount} games.`);
  } catch (err) {
    console.error('Failed to run Similar Games engine:', err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
