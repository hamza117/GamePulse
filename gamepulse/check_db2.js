const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dbPath = path.resolve(__dirname, '..', 'gamepulse.db');
console.log('DB path:', dbPath, '| exists:', fs.existsSync(dbPath));

const db = new Database(dbPath);

const total = db.prepare('SELECT COUNT(*) as c FROM Game WHERE deletedAt IS NULL').get();
console.log('\nTotal non-deleted games in DB:', total.c);

const cats = db.prepare(`
  SELECT c.playStoreId, c.name, COUNT(g.id) as cnt 
  FROM Category c 
  LEFT JOIN Game g ON g.categoryId = c.id AND g.deletedAt IS NULL
  GROUP BY c.id 
  ORDER BY cnt DESC
`).all();

console.log('\n=== ALL CATEGORIES (with game counts) ===');
cats.forEach(r => console.log(`  ${r.playStoreId.padEnd(30)} -> ${r.name.padEnd(30)} -> ${r.cnt} games`));

const gameCount = db.prepare("SELECT COUNT(*) as c FROM Game g JOIN Category c ON g.categoryId = c.id WHERE g.deletedAt IS NULL AND c.playStoreId LIKE 'GAME%'").get();
console.log('\nGames with GAME* category:', gameCount.c);

const appCount = db.prepare("SELECT COUNT(*) as c FROM Game g JOIN Category c ON g.categoryId = c.id WHERE g.deletedAt IS NULL AND c.playStoreId NOT LIKE 'GAME%'").get();
console.log('Apps with non-GAME category:', appCount.c);

// Show sample games
const sampleGames = db.prepare(`
  SELECT g.title, c.playStoreId, g.installs
  FROM Game g JOIN Category c ON g.categoryId = c.id
  WHERE g.deletedAt IS NULL AND c.playStoreId LIKE 'GAME%'
  ORDER BY g.installs DESC
  LIMIT 10
`).all();
console.log('\n=== TOP 10 GAMES by installs ===');
sampleGames.forEach(g => console.log(`  ${g.title} [${g.playStoreId}] installs: ${g.installs}`));

db.close();
