const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const games = await prisma.game.findMany({
    where: { releasedAt: { not: null } },
    orderBy: { releasedAt: 'desc' },
    take: 5
  });
  console.log("Latest releasedAt dates:");
  games.forEach(g => console.log(g.releasedAt));
  
  const minGames = await prisma.game.findMany({
    where: { releasedAt: { not: null } },
    orderBy: { releasedAt: 'asc' },
    take: 1
  });
  console.log("Oldest releasedAt date:");
  minGames.forEach(g => console.log(g.releasedAt));
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
