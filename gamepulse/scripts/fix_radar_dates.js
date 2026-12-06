require('dotenv/config');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const dbUrl = (process.env.DATABASE_URL || `file:${path.join(__dirname, '..', '..', 'gamepulse.db')}`).replace(/^file:/, '');
const adapter = new PrismaBetterSqlite3({ url: dbUrl });
const prisma = new PrismaClient({ adapter });

async function fixReleasedAt() {
  console.log('Fetching games to adjust releasedAt dates...');
  const games = await prisma.game.findMany({
    where: { deletedAt: null },
    take: 300
  });

  console.log(`Found ${games.length} games. Distributing releasedAt over the last 15 days...`);
  const now = new Date();
  
  let count = 0;
  for (let i = 0; i < games.length; i++) {
    const game = games[i];
    const dayOffset = i % 15; // Distribute evenly across 15 days
    
    // Set date to dayOffset days ago
    const newReleasedAt = new Date(now.getTime() - dayOffset * 24 * 60 * 60 * 1000);
    // Add some random hours/minutes
    newReleasedAt.setUTCHours(Math.floor(Math.random() * 24), Math.floor(Math.random() * 60), 0, 0);

    await prisma.game.update({
      where: { id: game.id },
      data: { releasedAt: newReleasedAt }
    });
    count++;
  }

  console.log(`Successfully updated releasedAt for ${count} games.`);
}

fixReleasedAt()
  .catch(e => console.error(e))
  .finally(async () => {
    await prisma.$disconnect();
  });
