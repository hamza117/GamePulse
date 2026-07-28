require('dotenv').config();
const { batchCalculateConfidence } = require('../lib/confidenceEngine');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function run() {
  console.log('=== Running Data Confidence Engine ===');
  try {
    const processedCount = await batchCalculateConfidence(new Date(), prisma);
    console.log(`Successfully completed Data Confidence engine cycle. Processed ${processedCount} games.`);
  } catch (err) {
    console.error('Failed to run Data Confidence engine:', err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
