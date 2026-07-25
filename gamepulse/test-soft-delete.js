const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  const games = db.prepare("SELECT title, deletedAt, releasedAt FROM Game WHERE deletedAt IS NOT NULL").all();
  console.log("Deleted games:", games.length);
} catch (err) {
  console.error(err);
}
