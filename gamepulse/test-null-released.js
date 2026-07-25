const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  const games = db.prepare("SELECT title, createdAt, lastUpdated, releasedAt FROM Game WHERE releasedAt IS NULL ORDER BY createdAt DESC LIMIT 10").all();
  console.table(games);
} catch (err) {
  console.error(err);
}
