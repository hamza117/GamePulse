require('dotenv').config();
const Database = require('better-sqlite3');

const path = require('path');
const fs = require('fs');

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL.replace(/^file:/, '');
  }
  const cwdDb = path.join(process.cwd(), 'gamepulse.db');
  const parentDb = path.join(process.cwd(), '..', 'gamepulse.db');
  if (fs.existsSync(cwdDb)) return cwdDb;
  if (fs.existsSync(parentDb)) return parentDb;
  return './gamepulse.db';
}

async function main() {
  const dbPath = resolveDatabaseUrl();
  console.log(`Using database at: ${dbPath}`);
  const db = new Database(dbPath);
  
  try {
    db.pragma('foreign_keys = OFF');
    
    const appsCondition = `SELECT id FROM Category WHERE playStoreId NOT LIKE 'GAME%'`;
    
    const result = db.prepare(`
      DELETE FROM Game
      WHERE categoryId IN (${appsCondition})
    `).run();
    
    console.log(`Successfully deleted ${result.changes} non-game records from Game.`);
    
    // Purge orphaned GameHistory records (so they don't show on Daily Radar)
    const historyResult = db.prepare(`
      DELETE FROM game_history
      WHERE packageName NOT IN (SELECT appId FROM Game)
    `).run();
    
    console.log(`Successfully deleted ${historyResult.changes} orphaned records from game_history.`);
    
    db.pragma('foreign_keys = ON');
  } catch (error) {
    console.error('Error deleting non-games:', error);
  } finally {
    db.close();
  }
}

main();
