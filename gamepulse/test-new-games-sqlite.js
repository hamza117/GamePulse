const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  // Check the newest games
  const newestGames = db.prepare('SELECT title, releasedAt, appId, lastUpdated FROM Game ORDER BY releasedAt DESC LIMIT 20').all();
  console.log("Latest games by releasedAt:");
  console.table(newestGames);
  
  // Total games
  const total = db.prepare('SELECT COUNT(*) as count FROM Game').get();
  console.log('Total Games:', total.count);

  // How many games were released in the last 90 days?
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).getTime();
  const recent = db.prepare('SELECT COUNT(*) as count FROM Game WHERE releasedAt >= ?').get(ninetyDaysAgo);
  console.log('Games released in last 90 days (if stored as timestamp):', recent.count);
  
  // What format is releasedAt? Let's check a raw value
  const sample = db.prepare('SELECT releasedAt FROM Game WHERE releasedAt IS NOT NULL LIMIT 1').get();
  console.log('Sample releasedAt value:', sample.releasedAt, 'Type:', typeof sample.releasedAt);

} catch (err) {
  console.error(err);
}
