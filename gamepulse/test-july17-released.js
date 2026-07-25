const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  const games = db.prepare("SELECT title, releasedAt FROM Game WHERE releasedAt LIKE '%2026-07-17%'").all();
  console.log("Games with releasedAt on July 17th:");
  console.table(games);
} catch (err) {
  console.error(err);
}
