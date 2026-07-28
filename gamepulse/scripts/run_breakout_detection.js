require('dotenv').config();
const { batchEvaluateBreakouts } = require('../lib/breakoutEngine');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
const prisma = new PrismaClient({ adapter });

async function run() {
  console.log('=== Running Breakout Detection Engine ===');
  try {
    const breakoutCount = await batchEvaluateBreakouts(new Date(), prisma);
    console.log(`Successfully completed Breakout Detection cycle. Total Breakout games: ${breakoutCount}`);
  } catch (err) {
    console.error('Failed to run breakout detection:', err);
  } finally {
    await prisma.$disconnect();
  }
}

run();
