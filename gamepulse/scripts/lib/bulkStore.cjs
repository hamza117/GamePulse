// Fast bulk writes to the Explorer database (Turso / SQLite) with plain SQL.
// One network round trip saves up to 100 apps, which matters because the crawler runs far
// from the database (GitHub Actions in the US, Turso in Mumbai): row-by-row Prisma upserts
// cost ~4 round trips per app.
//
// Record shape (same as the crawlers produce):
// { appId, title, description, icon, score, ratings, installs, price, offersIAP, adSupported,
//   contentRating, version, releasedAt: Date|null, updatedAt: Date|null, developer, genreId, genreName }
const { createClient } = require('@libsql/client');
const { randomUUID } = require('crypto');

const CHUNK = 100;
const MAX_DESCRIPTION = 2000;

function dbClient() {
  const url = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error('No TURSO_DATABASE_URL / DATABASE_URL set');
  return createClient({ url, ...(process.env.TURSO_AUTH_TOKEN ? { authToken: process.env.TURSO_AUTH_TOKEN } : {}) });
}

// Prisma stores DateTime in SQLite as ISO text like 2026-12-13T15:16:32.500+00:00
function sqlDate(d) {
  if (!d) return null;
  const date = d instanceof Date ? d : new Date(d);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().replace('Z', '+00:00');
}

function chunks(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function createBulkStore(client = dbClient()) {
  const categoryIds = new Map(); // playStoreId -> id
  const developerIds = new Map(); // name -> id

  async function ensureCategories(records) {
    if (categoryIds.size === 0) {
      const rs = await client.execute('SELECT id, playStoreId FROM "Category"');
      rs.rows.forEach((r) => categoryIds.set(r.playStoreId, r.id));
    }
    const missing = new Map();
    records.forEach((r) => {
      if (!categoryIds.has(r.genreId)) missing.set(r.genreId, r.genreName);
    });
    if (missing.size === 0) return;
    const now = sqlDate(new Date());
    await client.batch(
      Array.from(missing, ([psid, name]) => ({
        sql: 'INSERT INTO "Category" (id, playStoreId, name, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?) ON CONFLICT(playStoreId) DO NOTHING',
        args: [randomUUID(), psid, name || psid, now, now],
      })),
      'write'
    );
    const rs = await client.execute('SELECT id, playStoreId FROM "Category"');
    rs.rows.forEach((r) => categoryIds.set(r.playStoreId, r.id));
  }

  async function ensureDevelopers(records) {
    const names = Array.from(new Set(records.map((r) => r.developer))).filter((n) => !developerIds.has(n));
    for (const part of chunks(names, 300)) {
      const rs = await client.execute({
        sql: `SELECT id, name FROM "Developer" WHERE name IN (${part.map(() => '?').join(',')})`,
        args: part,
      });
      rs.rows.forEach((r) => {
        if (!developerIds.has(r.name)) developerIds.set(r.name, r.id);
      });
    }
    const missing = names.filter((n) => !developerIds.has(n));
    const now = sqlDate(new Date());
    for (const part of chunks(missing, CHUNK)) {
      const stmts = part.map((name) => {
        const id = randomUUID();
        developerIds.set(name, id);
        return { sql: 'INSERT INTO "Developer" (id, name, createdAt, updatedAt) VALUES (?, ?, ?, ?)', args: [id, name, now, now] };
      });
      await client.batch(stmts, 'write');
    }
  }

  // Insert new apps; update existing ones only when something visible changed
  // (rows that are not rewritten do not count against the database's write quota).
  const UPSERT_SQL = `
    INSERT INTO "Game" (id, appId, title, description, icon, score, ratingCount, installs, price, isFree,
      offersIAP, adSupported, version, contentRating, releasedAt, lastUpdated, developerId, categoryId,
      createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(appId) DO UPDATE SET
      title = excluded.title,
      description = CASE WHEN excluded.description <> '' THEN excluded.description ELSE "Game".description END,
      icon = excluded.icon,
      score = excluded.score,
      ratingCount = excluded.ratingCount,
      installs = CASE WHEN excluded.installs > 0 THEN excluded.installs ELSE "Game".installs END,
      price = excluded.price,
      isFree = excluded.isFree,
      offersIAP = excluded.offersIAP,
      adSupported = excluded.adSupported,
      version = excluded.version,
      contentRating = excluded.contentRating,
      releasedAt = COALESCE(excluded.releasedAt, "Game".releasedAt),
      lastUpdated = COALESCE(excluded.lastUpdated, "Game".lastUpdated),
      developerId = excluded.developerId,
      categoryId = excluded.categoryId,
      deletedAt = NULL,
      updatedAt = excluded.updatedAt
    WHERE "Game".title IS NOT excluded.title
       OR "Game".version IS NOT excluded.version
       OR "Game".ratingCount IS NOT excluded.ratingCount
       OR "Game".score IS NOT excluded.score
       OR "Game".price IS NOT excluded.price
       OR "Game".categoryId IS NOT excluded.categoryId
       OR "Game".lastUpdated IS NOT COALESCE(excluded.lastUpdated, "Game".lastUpdated)
       OR (excluded.installs > 0 AND "Game".installs IS NOT excluded.installs)
       OR "Game".deletedAt IS NOT NULL`;

  async function upsertApps(records) {
    const valid = records.filter((r) => r && r.appId && r.title && r.genreId);
    if (valid.length === 0) return { saved: 0, changed: 0 };
    await ensureCategories(valid);
    await ensureDevelopers(valid.map((r) => ({ ...r, developer: r.developer || 'Unknown Developer' })));

    let changed = 0;
    const now = sqlDate(new Date());
    for (const part of chunks(valid, CHUNK)) {
      const results = await client.batch(
        part.map((r) => {
          const price = Number(r.price || 0);
          return {
            sql: UPSERT_SQL,
            args: [
              randomUUID(),
              r.appId,
              String(r.title).slice(0, 300),
              String(r.description || '').slice(0, MAX_DESCRIPTION),
              r.icon || '',
              Number(r.score || 0),
              Math.round(Number(r.ratings || 0)),
              Math.round(Number(r.installs || 0)),
              price,
              price > 0 ? 0 : 1,
              r.offersIAP ? 1 : 0,
              r.adSupported ? 1 : 0,
              r.version || '—',
              r.contentRating || '—',
              sqlDate(r.releasedAt),
              sqlDate(r.updatedAt),
              developerIds.get(r.developer || 'Unknown Developer'),
              categoryIds.get(r.genreId),
              now,
              now,
            ],
          };
        }),
        'write'
      );
      changed += results.reduce((n, rs) => n + (rs.rowsAffected || 0), 0);
    }
    return { saved: valid.length, changed };
  }

  // Which of these app IDs are already stored?
  async function existingAppIds(appIds) {
    const found = new Set();
    for (const part of chunks(Array.from(new Set(appIds)), 400)) {
      const rs = await client.execute({
        sql: `SELECT appId FROM "Game" WHERE appId IN (${part.map(() => '?').join(',')})`,
        args: part,
      });
      rs.rows.forEach((r) => found.add(r.appId));
    }
    return found;
  }

  async function countApps() {
    const rs = await client.execute('SELECT COUNT(*) AS n FROM "Game" WHERE deletedAt IS NULL');
    return Number(rs.rows[0].n);
  }

  return { client, upsertApps, existingAppIds, countApps, close: () => client.close() };
}

module.exports = { createBulkStore, sqlDate };
