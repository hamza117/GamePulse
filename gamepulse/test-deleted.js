const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  
  const allNotDeleted = db.prepare('SELECT COUNT(*) as c FROM Game WHERE deletedAt IS NULL').get().c;
  console.log('Not deleted count:', allNotDeleted);
  
  const recentNotDeleted = db.prepare('SELECT COUNT(*) as c FROM Game WHERE deletedAt IS NULL AND releasedAt >= ?').get(ninetyDaysAgo);
  console.log('Recent AND not deleted:', recentNotDeleted);
  
} catch (err) {
  console.error(err);
}
