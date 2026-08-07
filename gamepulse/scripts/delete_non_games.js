const Database = require('better-sqlite3');

async function main() {
  const db = new Database('../gamepulse.db');
  
  try {
    db.pragma('foreign_keys = OFF');
    
    const appsCondition = `SELECT id FROM Category WHERE playStoreId NOT LIKE 'GAME%'`;
    
    const result = db.prepare(`
      DELETE FROM Game
      WHERE categoryId IN (${appsCondition})
    `).run();
    
    console.log(`Successfully deleted ${result.changes} non-game records.`);
    
    db.pragma('foreign_keys = ON');
  } catch (error) {
    console.error('Error deleting non-games:', error);
  } finally {
    db.close();
  }
}

main();
