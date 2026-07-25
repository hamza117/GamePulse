const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  const games = db.prepare("SELECT title, lastUpdated, releasedAt FROM Game WHERE lastUpdated LIKE '%2026-07-17%' LIMIT 20").all();
  console.table(games);
} catch (err) {
  console.error(err);
}
