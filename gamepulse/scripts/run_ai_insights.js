require('dotenv').config();
const { batchGenerateAllInsights } = require('../lib/aiInsightsEngine');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function run() {
  console.log('=== Running AI Insights Engine ===');
  try {
    const processedCount = await batchGenerateAllInsights(new Date(), prisma);
    console.log(`Successfully completed AI Insights cycle. Generated insights for ${processedCount} games.`);
  } catch (err) {
    console.error('Failed to run AI Insights engine:', err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
