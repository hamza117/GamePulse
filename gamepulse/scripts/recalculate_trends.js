require('dotenv').config();
const { batchCalculateTrendScores } = require('../lib/trendEngine');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function run() {
  console.log('=== Running Trend Score Engine Batch Calculation ===');
  try {
    const count = await batchCalculateTrendScores(new Date(), prisma);
    console.log(`Successfully batch-calculated Trend Scores for ${count} games!`);
  } catch (err) {
    console.error('Failed to calculate trend scores:', err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
