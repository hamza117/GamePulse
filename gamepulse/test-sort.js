const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  // Simulate Prisma query for withDate
  const withDate = db.prepare(`SELECT title, releasedAt, createdAt FROM Game WHERE releasedAt IS NOT NULL ORDER BY releasedAt DESC LIMIT 10`).all();
  
  // Simulate Prisma query for withoutDate
  const withoutDate = db.prepare(`SELECT title, releasedAt, createdAt FROM Game WHERE releasedAt IS NULL ORDER BY createdAt DESC LIMIT 10`).all();
  
  const combined = [...withDate, ...withoutDate];
  combined.sort((a, b) => {
    const dateA = new Date(a.releasedAt || a.createdAt).getTime();
    const dateB = new Date(b.releasedAt || b.createdAt).getTime();
    return dateB - dateA;
  });
  
  console.table(combined.slice(0, 10));
} catch (err) {
  console.error(err);
}
