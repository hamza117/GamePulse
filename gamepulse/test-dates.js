const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  const games = db.prepare('SELECT title, releasedAt FROM Game WHERE releasedAt IS NOT NULL ORDER BY releasedAt DESC LIMIT 50').all();
  console.log("Top 50 games by releasedAt:");
  games.forEach(g => console.log(`${g.releasedAt} | ${g.title}`));
  
  // also check if there are any that are unix timestamps
  const tsGames = db.prepare("SELECT title, releasedAt FROM Game WHERE typeof(releasedAt) = 'integer' OR typeof(releasedAt) = 'real' LIMIT 10").all();
  console.log("Numeric releasedAt count:", tsGames.length);
  
} catch (err) {
  console.error(err);
}
