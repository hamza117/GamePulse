const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  const games = db.prepare('SELECT substr(releasedAt, 1, 7) as month, COUNT(*) as c FROM Game WHERE releasedAt IS NOT NULL GROUP BY month ORDER BY month DESC').all();
  console.table(games);
} catch (err) {
  console.error(err);
}
