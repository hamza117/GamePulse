const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  const games = db.prepare('SELECT title, releasedAt FROM Game WHERE releasedAt LIKE "%2026-07-17%"').all();
  console.log("Games released on 2026-07-17:");
  console.table(games);
} catch (err) {
  console.error(err);
}
