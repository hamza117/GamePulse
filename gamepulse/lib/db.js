import Database from 'better-sqlite3';
import path from 'path';

// Store the database in the root of the project
const dbPath = path.join(process.cwd(), 'history.db');
const db = new Database(dbPath);

// Initialize the database schema
db.exec(`
  CREATE TABLE IF NOT EXISTS daily_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date_string TEXT NOT NULL,
    collection TEXT NOT NULL,
    apps_json TEXT NOT NULL,
    UNIQUE(date_string, collection)
  )
`);

export function getSnapshot(dateString, collection) {
  const stmt = db.prepare('SELECT apps_json FROM daily_snapshots WHERE date_string = ? AND collection = ?');
  const row = stmt.get(dateString, collection);
  if (row) {
    return JSON.parse(row.apps_json);
  }
  return null;
}

export function saveSnapshot(dateString, collection, appsArray) {
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO daily_snapshots (date_string, collection, apps_json)
    VALUES (?, ?, ?)
  `);
  stmt.run(dateString, collection, JSON.stringify(appsArray));
}

export function getAvailableDates() {
  const stmt = db.prepare('SELECT DISTINCT date_string FROM daily_snapshots ORDER BY date_string DESC');
  return stmt.all().map(row => row.date_string);
}

export function getCollectionHistory(collection, days = 30) {
  const stmt = db.prepare('SELECT date_string, apps_json FROM daily_snapshots WHERE collection = ? ORDER BY date_string DESC LIMIT ?');
  const rows = stmt.all(collection, days);
  
  // Create a mapping of appId -> [{ date, rank }]
  const historyMap = {};
  
  rows.forEach(row => {
    const apps = JSON.parse(row.apps_json);
    apps.forEach((app, index) => {
      if (!historyMap[app.appId]) historyMap[app.appId] = [];
      historyMap[app.appId].push({
        date: row.date_string,
        rank: index + 1
      });
    });
  });

  return historyMap;
}

export function getAppHistoryOverall(appId, days = 30) {
  // Scans all collections for the app (takes more time but useful for deep lookups)
  const stmt = db.prepare('SELECT date_string, apps_json FROM daily_snapshots ORDER BY date_string DESC');
  const rows = stmt.all(); // Getting all rows might be heavy, but limit to last 30 distinct dates per query if needed.
  
  // To keep it simple, we just parse and find the best rank per day.
  const ranksByDate = {};
  
  rows.forEach(row => {
    const apps = JSON.parse(row.apps_json);
    const foundIndex = apps.findIndex(a => a.appId === appId);
    if (foundIndex !== -1) {
      const rank = foundIndex + 1;
      if (!ranksByDate[row.date_string] || rank < ranksByDate[row.date_string]) {
        ranksByDate[row.date_string] = rank;
      }
    }
  });

  const sortedDates = Object.keys(ranksByDate).sort((a,b) => b.localeCompare(a)).slice(0, days);
  return sortedDates.map(date => ({ date, rank: ranksByDate[date] }));
}
