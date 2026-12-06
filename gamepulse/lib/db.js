import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

let db = null;

try {
  const dbPath = path.join(process.cwd(), 'history.db');
  if (process.env.VERCEL) {
    if (fs.existsSync(dbPath)) {
      db = new Database(dbPath, { readonly: true });
    }
  } else {
    db = new Database(dbPath);
    db.exec(`
      CREATE TABLE IF NOT EXISTS daily_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date_string TEXT NOT NULL,
        collection TEXT NOT NULL,
        apps_json TEXT NOT NULL,
        UNIQUE(date_string, collection)
      )
    `);
  }
} catch (e) {
  db = null;
}

export function getSnapshot(dateString, collection) {
  if (!db) return null;
  try {
    const stmt = db.prepare('SELECT apps_json FROM daily_snapshots WHERE date_string = ? AND collection = ?');
    const row = stmt.get(dateString, collection);
    if (row) return JSON.parse(row.apps_json);
  } catch (e) {}
  return null;
}

export function saveSnapshot(dateString, collection, appsArray) {
  if (!db || process.env.VERCEL) return;
  try {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO daily_snapshots (date_string, collection, apps_json)
      VALUES (?, ?, ?)
    `);
    stmt.run(dateString, collection, JSON.stringify(appsArray));
  } catch (e) {}
}

export function getAvailableDates() {
  if (!db) return [];
  try {
    const stmt = db.prepare('SELECT DISTINCT date_string FROM daily_snapshots ORDER BY date_string DESC');
    return stmt.all().map(row => row.date_string);
  } catch (e) {
    return [];
  }
}

export function getCollectionHistory(collection, days = 30) {
  if (!db) return {};
  try {
    const stmt = db.prepare('SELECT date_string, apps_json FROM daily_snapshots WHERE collection = ? ORDER BY date_string DESC LIMIT ?');
    const rows = stmt.all(collection, days);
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
  } catch (e) {
    return {};
  }
}

export function getAppHistoryOverall(appId, days = 30) {
  if (!db) return [];
  try {
    const stmt = db.prepare('SELECT date_string, apps_json FROM daily_snapshots ORDER BY date_string DESC');
    const rows = stmt.all();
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

    const sortedDates = Object.keys(ranksByDate).sort((a, b) => b.localeCompare(a)).slice(0, days);
    return sortedDates.map(date => ({ date, rank: ranksByDate[date] }));
  } catch (e) {
    return [];
  }
}
