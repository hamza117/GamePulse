// Fast bulk writes to the Explorer database (Turso / SQLite) with plain SQL.
// One network round trip saves up to 100 apps, which matters because the crawler runs far
// from the database (GitHub Actions in the US, Turso in Mumbai): row-by-row Prisma upserts
// cost ~4 round trips per app.
//
// Record shape (same as the crawlers produce):
// { appId, title, description, icon, score, ratings, installs, price, offersIAP, adSupported,
//   contentRating, version, releasedAt: Date|null, updatedAt: Date|null, developer, genreId, genreName,
//   realInstalls? (Google Play near-exact install count) }
//
// Every save also writes one Snapshot row per app per UTC day and refreshes the app's growth
// metrics (dailyInstalls, dailyRatings, ratingsGrowth7d) from the last ~7 days of snapshots.
const { createClient } = require('@libsql/client');
const { randomUUID } = require('crypto');

const { refreshEstimates, calibrate } = require('./estimates.cjs');
const { refreshDeveloperTags } = require('./developerTags.cjs');
const { computeStoreStats } = require('./storeStats.cjs');
const { computeGameStats } = require('./gameStats.cjs');

const CHUNK = 100;
const DAY_MS = 24 * 3600 * 1000;

// Keep in sync with lib/ensureSchema.js (the website runs the same check)
const GAME_COLUMNS = [
  ['realInstalls', 'BIGINT'],
  ['dailyInstalls', 'INTEGER'],
  ['dailyRatings', 'REAL'],
  ['ratingsGrowth7d', 'REAL'],
  ['metricsUpdatedAt', 'DATETIME'],
  ['estInstalls', 'BIGINT'],
  ['estMonthlyDownloads', 'INTEGER'],
  ['estMonthlyRevenue', 'INTEGER'],
];
const DEVELOPER_COLUMNS = [
  ['appCount', 'INTEGER'],
  ['bestInstalls', 'BIGINT'],
  ['firstReleasedAt', 'DATETIME'],
  ['tags', 'TEXT'],
];
const SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS "Snapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gameId" TEXT NOT NULL,
    "downloads" BIGINT,
    "rating" REAL,
    "reviewCount" BIGINT,
    "ranking" INTEGER,
    "version" TEXT,
    "updateDate" DATETIME,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Snapshot_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
  )`,
  'CREATE INDEX IF NOT EXISTS "Snapshot_gameId_timestamp_idx" ON "Snapshot"("gameId", "timestamp")',
  'CREATE INDEX IF NOT EXISTS "Game_dailyInstalls_idx" ON "Game"("dailyInstalls" DESC)',
  'CREATE INDEX IF NOT EXISTS "Game_dailyRatings_idx" ON "Game"("dailyRatings" DESC)',
  'CREATE INDEX IF NOT EXISTS "Game_estMonthlyRevenue_idx" ON "Game"("estMonthlyRevenue" DESC)',
  'CREATE INDEX IF NOT EXISTS "Game_estMonthlyDownloads_idx" ON "Game"("estMonthlyDownloads" DESC)',
  'CREATE INDEX IF NOT EXISTS "Game_developerId_idx" ON "Game"("developerId")',
  // Small key/value store for crawler state (sitemap cursor, last full estimate run, calibration)
  'CREATE TABLE IF NOT EXISTS "CrawlState" ("key" TEXT NOT NULL PRIMARY KEY, "value" TEXT, "updatedAt" DATETIME)',
  // Store chart positions per day: chart key like "play:GAME_PUZZLE:TOP_FREE" or "ios:games:TOP_FREE_IOS"
  'CREATE TABLE IF NOT EXISTS "ChartRank" ("chart" TEXT NOT NULL, "day" TEXT NOT NULL, "rank" INTEGER NOT NULL, "appId" TEXT NOT NULL, PRIMARY KEY ("chart", "day", "appId"))',
  'CREATE INDEX IF NOT EXISTS "ChartRank_chart_day_rank_idx" ON "ChartRank"("chart", "day", "rank")',
  'CREATE INDEX IF NOT EXISTS "ChartRank_appId_idx" ON "ChartRank"("appId", "day")',
  // Apps that moved to another developer account (acquisitions / transfers), detected when re-saved
  'CREATE TABLE IF NOT EXISTS "AppTransfer" ("id" TEXT NOT NULL PRIMARY KEY, "appId" TEXT NOT NULL, "fromDeveloperId" TEXT NOT NULL, "toDeveloperId" TEXT NOT NULL, "detectedAt" DATETIME NOT NULL)',
  'CREATE INDEX IF NOT EXISTS "AppTransfer_detectedAt_idx" ON "AppTransfer"("detectedAt" DESC)',
  // Charts of other countries: one row per chart per day, the app keys in rank order (",a,b,c,"),
  // which keeps 20 countries' charts cheap in database writes. Key: "<store>:<category>:<list>:<country>"
  'CREATE TABLE IF NOT EXISTS "ChartList" ("chart" TEXT NOT NULL, "day" TEXT NOT NULL, "ids" TEXT NOT NULL, PRIMARY KEY ("chart", "day"))',
  'CREATE INDEX IF NOT EXISTS "ChartList_day_idx" ON "ChartList"("day")',
  // Games charting in other countries that the US store doesn't have (soft launches, regional games).
  // countries: ",ph,ca,"; firstSeen / lastSeen: YYYY-MM-DD. Once the game shows up in "Game" (US store)
  // the site lists it as gone global.
  'CREATE TABLE IF NOT EXISTS "SoftLaunch" ("appId" TEXT NOT NULL PRIMARY KEY, "store" TEXT NOT NULL, "title" TEXT, "icon" TEXT, "developer" TEXT, "genre" TEXT, "url" TEXT, "countries" TEXT NOT NULL, "bestRank" INTEGER, "releasedAt" TEXT, "firstSeen" TEXT NOT NULL, "lastSeen" TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS "SoftLaunch_lastSeen_idx" ON "SoftLaunch"("lastSeen")',
];
const MAX_DESCRIPTION = 2000;

function dbClient() {
  const url = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error('No TURSO_DATABASE_URL / DATABASE_URL set');
  return withErrorDetails(createClient({ url, ...(process.env.TURSO_AUTH_TOKEN ? { authToken: process.env.TURSO_AUTH_TOKEN } : {}) }));
}

// Turso answers some rejected requests with a bare "HTTP status 400"; add which statement failed
// (start of the SQL, how many statements, size of the request and the argument types) so the
// crawler logs say what to fix. Argument values are not logged.
function describeStatements(stmts) {
  const list = (Array.isArray(stmts) ? stmts : [stmts]).map((st) => (typeof st === 'string' ? { sql: st, args: [] } : st));
  const first = list[0] || { sql: '', args: [] };
  const argTypes = new Set();
  let maxText = 0;
  list.forEach((st) =>
    (Array.isArray(st.args) ? st.args : Object.values(st.args || {})).forEach((v) => {
      argTypes.add(v === null ? 'null' : typeof v === 'number' && !Number.isFinite(v) ? 'non-finite' : typeof v);
      if (typeof v === 'string') maxText = Math.max(maxText, v.length);
    })
  );
  const bytes = JSON.stringify(list).length;
  return `[${list.length} stmt(s), ~${bytes} bytes, arg types ${Array.from(argTypes).join('/') || 'none'}, longest text ${maxText}] ${String(first.sql).replace(/\s+/g, ' ').trim().slice(0, 120)}`;
}

function withErrorDetails(client) {
  const wrap = (fn) => async (stmts, ...rest) => {
    try {
      return await fn(stmts, ...rest);
    } catch (e) {
      e.message = `${e.message} -- in ${describeStatements(stmts)}`;
      throw e;
    }
  };
  const execute = wrap(client.execute.bind(client));
  const batch = wrap(client.batch.bind(client));
  return new Proxy(client, {
    get(target, prop) {
      if (prop === 'execute') return execute;
      if (prop === 'batch') return batch;
      const v = target[prop];
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}

// Prisma stores DateTime in SQLite as ISO text like 2026-12-13T15:16:32.500+00:00
function sqlDate(d) {
  if (!d) return null;
  const date = d instanceof Date ? d : new Date(d);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().replace('Z', '+00:00');
}

// Text as Turso's HTTP API accepts it: cutting a string can split an emoji and leave half of it
// (a lone surrogate), which makes Turso reject the whole request with a bare "HTTP status 400".
function cleanText(value, max = Infinity) {
  let s = String(value ?? '');
  if (s.length > max) s = s.slice(0, max);
  s = typeof s.toWellFormed === 'function' ? s.toWellFormed() : s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
  return s.replace(/\u0000/g, '');
}

function cleanRecord(r) {
  return {
    ...r,
    title: cleanText(r.title, 300),
    description: cleanText(r.description || '', MAX_DESCRIPTION),
    icon: cleanText(r.icon || ''),
    developer: cleanText(r.developer || 'Unknown Developer', 300) || 'Unknown Developer',
    version: r.version ? cleanText(r.version, 100) : r.version,
    contentRating: r.contentRating ? cleanText(r.contentRating, 100) : r.contentRating,
    genreName: r.genreName ? cleanText(r.genreName, 100) : r.genreName,
  };
}

function chunks(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function createBulkStore(client = dbClient()) {
  const categoryIds = new Map(); // playStoreId -> id
  let schemaReady = null;
  const touched = new Set(); // apps saved by this store, for quick estimate runs
  let transfers = 0; // developer changes seen by this store

  function ensureSchema() {
    if (!schemaReady) {
      schemaReady = (async () => {
        for (const [table, columns] of [['Game', GAME_COLUMNS], ['Developer', DEVELOPER_COLUMNS]]) {
          const rs = await client.execute(`PRAGMA table_info("${table}")`);
          const have = new Set(rs.rows.map((r) => r.name));
          for (const [name, type] of columns) {
            if (have.has(name)) continue;
            await client.execute(`ALTER TABLE "${table}" ADD COLUMN "${name}" ${type}`).catch((e) => {
              if (!/duplicate column/i.test(e.message)) throw e;
            });
          }
        }
        for (const sql of SCHEMA_SQL) await client.execute(sql);
        await migrateIosKeys();
      })();
    }
    return schemaReady;
  }
  // One-time: iOS rows used the bare bundle ID as appId, which collides with Google Play apps that
  // use the same ID (each store's crawler overwrote the other's row, and Play skipped those apps as
  // "already known"). iOS rows are now "ios:<bundleId>". Rename the old ones once; a bare iOS row
  // that already has a renamed twin (written meanwhile by older code) is hidden instead.
  async function migrateIosKeys() {
    const done = await client.execute({ sql: 'SELECT value FROM "CrawlState" WHERE key = ?', args: ['migrate.iosKeys'] });
    if (done.rows.length) return;
    const iosCats = `SELECT id FROM "Category" WHERE playStoreId LIKE 'IOS\\_%' ESCAPE '\\'`;
    const renamed = await client.execute(
      `UPDATE OR IGNORE "Game" SET appId = 'ios:' || appId WHERE appId NOT LIKE 'ios:%' AND categoryId IN (${iosCats})`
    );
    await client.execute({
      sql: `UPDATE "Game" SET deletedAt = ? WHERE appId NOT LIKE 'ios:%' AND deletedAt IS NULL AND categoryId IN (${iosCats})`,
      args: [sqlDate(new Date())],
    });
    await client.execute({
      sql: 'INSERT INTO "CrawlState" (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING',
      args: ['migrate.iosKeys', String(renamed.rowsAffected), sqlDate(new Date())],
    });
    console.log(`[store] iOS app keys moved to "ios:<bundleId>": ${renamed.rowsAffected} rows`);
  }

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
      createdAt, updatedAt, realInstalls)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(appId) DO UPDATE SET
      title = excluded.title,
      description = CASE WHEN excluded.description <> '' THEN excluded.description ELSE "Game".description END,
      icon = excluded.icon,
      score = excluded.score,
      ratingCount = excluded.ratingCount,
      installs = CASE WHEN excluded.installs > 0 THEN excluded.installs ELSE "Game".installs END,
      realInstalls = CASE WHEN excluded.realInstalls > 0 THEN excluded.realInstalls ELSE "Game".realInstalls END,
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
       OR (excluded.realInstalls > 0 AND "Game".realInstalls IS NOT excluded.realInstalls)
       OR "Game".deletedAt IS NOT NULL`;

  // One row per app per UTC day (id = d:<appId>:<YYYY-MM-DD>). Re-saving the same day only
  // rewrites the row when a number changed. Apps with no ratings and no install count are skipped:
  // there is nothing to measure yet.
  // A new day's row is only written when the numbers differ from a row of the past week (so at least
  // one row a week): most apps don't change from one day to the next, and each Snapshot row costs
  // about 9 billed row writes on Turso (table + indexes). refreshMetrics reads "no row" as "no change".
  const SNAPSHOT_SQL = `
    INSERT INTO "Snapshot" (id, timestamp, gameId, downloads, rating, reviewCount, version, createdAt, updatedAt)
    SELECT ?, ?, g.id, ?, ?, ?, ?, ?, ? FROM "Game" g WHERE g.appId = ?
      AND NOT EXISTS (
        SELECT 1 FROM "Snapshot" s WHERE s.gameId = g.id AND s.timestamp >= ? AND s.id <> ?
          AND s.reviewCount IS ? AND s.downloads IS ? AND s.version IS ?)
    ON CONFLICT(id) DO UPDATE SET
      timestamp = excluded.timestamp,
      downloads = excluded.downloads,
      rating = excluded.rating,
      reviewCount = excluded.reviewCount,
      version = excluded.version,
      updatedAt = excluded.updatedAt
    WHERE "Snapshot".downloads IS NOT excluded.downloads
       OR "Snapshot".reviewCount IS NOT excluded.reviewCount
       OR "Snapshot".version IS NOT excluded.version`;

  async function writeSnapshots(records) {
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const stamp = sqlDate(now);
    const weekAgo = sqlDate(new Date(now.getTime() - 6.5 * DAY_MS));
    const stmts = records
      .filter((r) => Number(r.ratings) > 0 || Number(r.realInstalls) > 0)
      .map((r) => {
        const id = `d:${r.appId}:${day}`;
        const downloads = Math.round(Number(r.realInstalls || 0)) || null;
        const reviews = Math.round(Number(r.ratings || 0));
        const version = r.version || null;
        return {
          sql: SNAPSHOT_SQL,
          args: [id, stamp, downloads, Number(r.score || 0), reviews, version, stamp, stamp, r.appId, weekAgo, id, reviews, downloads, version],
        };
      });
    if (stmts.length) await client.batch(stmts, 'write');
  }

  // Growth over the last ~7 days: compare the newest snapshot with the oldest one that is at
  // least 20 hours older (so a value always spans about a day or more).
  async function refreshMetrics(appIds) {
    if (appIds.length === 0) return;
    const since = sqlDate(new Date(Date.now() - 8 * DAY_MS));
    const rs = await client.execute({
      sql: `SELECT g.id AS gameId, s.timestamp, s.downloads, s.reviewCount
            FROM "Snapshot" s JOIN "Game" g ON g.id = s.gameId
            WHERE g.appId IN (${appIds.map(() => '?').join(',')}) AND s.timestamp >= ?
            ORDER BY s.timestamp ASC`,
      args: [...appIds, since],
    });
    const byGame = new Map();
    rs.rows.forEach((r) => {
      if (!byGame.has(r.gameId)) byGame.set(r.gameId, []);
      byGame.get(r.gameId).push({ t: new Date(r.timestamp).getTime(), d: r.downloads == null ? null : Number(r.downloads), r: Number(r.reviewCount || 0) });
    });

    const stamp = sqlDate(new Date());
    const updates = [];
    for (const [gameId, snaps] of byGame) {
      // These apps were just read from the store. When their numbers matched an earlier row no new
      // row was written (see SNAPSHOT_SQL), so the last row's numbers still hold now.
      const lastRow = snaps[snaps.length - 1];
      if (Date.now() - lastRow.t > 3600 * 1000) snaps.push({ t: Date.now(), d: lastRow.d, r: lastRow.r });
      const last = snaps[snaps.length - 1];
      if (last.t - snaps[0].t < 20 * 3600 * 1000) continue; // first day we see this app: nothing to compare yet
      // Add up the step-by-step changes, skipping steps that cannot be real: a count that went down,
      // or one that more than doubled (installs) / grew by half (ratings) in a day on an app that was
      // already big. Those come from a source mix-up in old rows, not from growth.
      const sum = (pick, bigAt, maxPerDay) => {
        let delta = 0;
        let days = 0;
        for (let i = 1; i < snaps.length; i++) {
          const a = pick(snaps[i - 1]);
          const b = pick(snaps[i]);
          const dt = (snaps[i].t - snaps[i - 1].t) / DAY_MS;
          if (a == null || b == null || b < a) continue;
          if (a >= bigAt && (b - a) / a > maxPerDay * Math.max(dt, 1)) continue;
          delta += b - a;
          days += dt;
        }
        return days >= 20 / 24 ? { perDay: delta / days, delta, days } : null;
      };
      const inst = sum((x) => x.d, 100000, 1);
      const rat = sum((x) => x.r, 1000, 0.5);
      const dailyInstalls = inst ? Math.round(inst.perDay) : null;
      const dailyRatings = rat ? Math.round(rat.perDay * 10) / 10 : null;
      const start = rat ? last.r - rat.delta : 0;
      const growth = rat && start > 0 ? Math.round((rat.delta / start) * 100 * (7 / rat.days) * 100) / 100 : null;
      updates.push({
        // Only rewrite when a metric changed (saves database write quota)
        sql: `UPDATE "Game" SET dailyInstalls = ?, dailyRatings = ?, ratingsGrowth7d = ?, metricsUpdatedAt = ?
              WHERE id = ? AND (dailyInstalls IS NOT ? OR dailyRatings IS NOT ? OR ratingsGrowth7d IS NOT ?)`,
        args: [dailyInstalls, dailyRatings, growth, stamp, gameId, dailyInstalls, dailyRatings, growth],
      });
    }
    if (updates.length) await client.batch(updates, 'write');
  }

  // Recomputes growth for apps whose numbers look impossible (big apps "growing" by half or more a
  // week, or gaining over 5% of all their ratings in a day). Fixes values computed before
  // refreshMetrics learned to skip mixed-up snapshots; the apps' estimates follow in updateEstimates.
  async function repairMetrics(limit = 3000) {
    // Reads the whole Game table (no index fits), so at most once a day
    const lastRun = Number((await getState('metrics.repairAt')) || 0);
    if (Date.now() - lastRun < DAY_MS) return 0;
    await setState('metrics.repairAt', Date.now());
    const rs = await client.execute({
      sql: `SELECT appId FROM "Game" WHERE deletedAt IS NULL AND ratingCount >= 1000
              AND (ratingsGrowth7d > 50 OR dailyRatings > ratingCount * 0.05) LIMIT ?`,
      args: [limit],
    });
    const ids = rs.rows.map((r) => String(r.appId));
    for (const part of chunks(ids, CHUNK)) {
      await refreshMetrics(part);
      part.forEach((id) => touched.add(id));
    }
    return ids.length;
  }

  // Logs apps whose developer account changed since we last saved them
  async function recordTransfers(part, before, now) {
    const unknown = developerIds.get('Unknown Developer');
    const stmts = [];
    for (const r of part) {
      const from = before.get(r.appId);
      const to = developerIds.get(r.developer || 'Unknown Developer');
      if (!from || !to || from === to || to === unknown || from === unknown) continue;
      stmts.push({
        sql: 'INSERT INTO "AppTransfer" (id, appId, fromDeveloperId, toDeveloperId, detectedAt) VALUES (?, ?, ?, ?, ?)',
        args: [randomUUID(), r.appId, from, to, now],
      });
    }
    if (stmts.length) await client.batch(stmts, 'write').catch((e) => console.warn('[store] transfers not saved:', e.message));
    transfers += stmts.length;
  }

  async function upsertApps(records) {
    const valid = records.filter((r) => r && r.appId && r.title && r.genreId).map(cleanRecord);
    if (valid.length === 0) return { saved: 0, changed: 0 };
    await ensureSchema();
    await ensureCategories(valid);
    await ensureDevelopers(valid.map((r) => ({ ...r, developer: r.developer || 'Unknown Developer' })));

    let changed = 0;
    let saved = 0;
    const now = sqlDate(new Date());
    for (const all of chunks(valid, CHUNK)) {
      // Current developer of the apps we already have, to spot apps that changed hands
      const before = new Map(
        (
          await client.execute({
            sql: `SELECT appId, developerId FROM "Game" WHERE appId IN (${all.map(() => '?').join(',')})`,
            args: all.map((r) => r.appId),
          })
        ).rows.map((row) => [row.appId, row.developerId])
      );
      const { results, part } = await batchSkippingBad(all, (r) => {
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
              Math.round(Number(r.realInstalls || 0)) || null,
            ],
          };
        });
      changed += results.reduce((n, rs) => n + (rs.rowsAffected || 0), 0);
      saved += part.length;
      part.forEach((r) => touched.add(r.appId));
      await recordTransfers(part, before, now);
      await writeSnapshots(part);
      await refreshMetrics(part.map((r) => r.appId));
    }
    return { saved, changed };
  }

  // Writes one statement per record in a single batch. If Turso rejects the batch, splits it in
  // halves to find the record(s) it refuses, skips those (logging their appId) and saves the rest.
  async function batchSkippingBad(records, toStatement) {
    try {
      return { results: await client.batch(records.map(toStatement), 'write'), part: records };
    } catch (e) {
      if (records.length === 1) {
        console.warn(`[store] skipped ${records[0].appId}: ${String(e.message).split(' -- ')[0]}`);
        return { results: [], part: [] };
      }
      const mid = Math.ceil(records.length / 2);
      const a = await batchSkippingBad(records.slice(0, mid), toStatement);
      const b = await batchSkippingBad(records.slice(mid), toStatement);
      return { results: [...a.results, ...b.results], part: [...a.part, ...b.part] };
    }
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

  // Next page of known apps of one store, in table order after the given rowid (refresh rotation).
  async function refreshPage(storeName, afterRowid, limit = 1000) {
    const rs = await client.execute({
      sql: `SELECT g.rowid AS rid, g.appId, g.ratingCount, g.realInstalls FROM "Game" g JOIN "Category" c ON c.id = g.categoryId
            WHERE g.rowid > ? AND g.deletedAt IS NULL AND (c.playStoreId LIKE 'IOS_%') = ? ORDER BY g.rowid LIMIT ?`,
      args: [afterRowid, storeName === 'ios' ? 1 : 0, limit],
    });
    return rs.rows.map((r) => ({ rowid: Number(r.rid), appId: r.appId, ratings: Number(r.ratingCount || 0), installs: Number(r.realInstalls || 0) }));
  }

  // One country chart as a single row (see ChartList). Rewritten only when the order changed.
  async function saveChartList(chart, appIds) {
    const ids = Array.from(new Set(appIds.filter(Boolean)));
    if (!ids.length) return;
    await ensureSchema();
    await client.execute({
      sql: `INSERT INTO "ChartList" (chart, day, ids) VALUES (?, ?, ?)
            ON CONFLICT(chart, day) DO UPDATE SET ids = excluded.ids WHERE "ChartList".ids IS NOT excluded.ids`,
      args: [chart, new Date().toISOString().slice(0, 10), `,${ids.join(',')},`],
    });
  }

  // Games seen in another country's chart but missing from the US store (see SoftLaunch)
  async function saveSoftLaunch(items) {
    if (!items.length) return;
    await ensureSchema();
    const day = new Date().toISOString().slice(0, 10);
    await client.batch(
      items.map((a) => ({
        sql: `INSERT INTO "SoftLaunch" (appId, store, title, icon, developer, genre, url, countries, bestRank, releasedAt, firstSeen, lastSeen)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(appId) DO UPDATE SET
                countries = CASE WHEN instr("SoftLaunch".countries, excluded.countries) > 0 THEN "SoftLaunch".countries
                                 ELSE "SoftLaunch".countries || substr(excluded.countries, 2) END,
                bestRank = MIN(COALESCE("SoftLaunch".bestRank, 999), excluded.bestRank),
                title = excluded.title, icon = excluded.icon, lastSeen = excluded.lastSeen
              WHERE instr("SoftLaunch".countries, excluded.countries) = 0
                 OR excluded.bestRank < COALESCE("SoftLaunch".bestRank, 999)
                 OR "SoftLaunch".lastSeen < excluded.lastSeen`,
        args: [a.appId, a.store, String(a.title || '').slice(0, 300), a.icon || '', a.developer || '', a.genre || '', a.url || '',
          `,${a.country},`, a.rank, a.releasedAt || null, day, day],
      })),
      'write'
    );
  }

  // Apps the store no longer lists (Play 404 / missing from Apple lookup): hidden, kept for history
  async function markRemoved(appIds) {
    if (!appIds.length) return 0;
    const now = sqlDate(new Date());
    let n = 0;
    for (const part of chunks(appIds, 200)) {
      const rs = await client.execute({ sql: `UPDATE "Game" SET deletedAt = ? WHERE deletedAt IS NULL AND appId IN (${part.map(() => '?').join(',')})`, args: [now, ...part] });
      n += rs.rowsAffected || 0;
    }
    return n;
  }

  // Saves today's positions of one store chart (appIds in chart order; rank 1 first). A chart read
  // again the same day replaces that day's list.
  async function saveChartRanks(chart, appIds) {
    const ids = Array.from(new Set(appIds.filter(Boolean)));
    if (!ids.length) return 0;
    await ensureSchema();
    const day = new Date().toISOString().slice(0, 10);
    const stmts = [{ sql: 'DELETE FROM "ChartRank" WHERE chart = ? AND day = ?', args: [chart, day] }];
    ids.forEach((appId, i) => stmts.push({ sql: 'INSERT OR REPLACE INTO "ChartRank" (chart, day, rank, appId) VALUES (?, ?, ?, ?)', args: [chart, day, i + 1, appId] }));
    await client.batch(stmts, 'write');
    return ids.length;
  }

  async function countApps() {
    const rs = await client.execute('SELECT COUNT(*) AS n FROM "Game" WHERE deletedAt IS NULL');
    return Number(rs.rows[0].n);
  }

  async function getState(key) {
    await ensureSchema();
    const rs = await client.execute({ sql: 'SELECT value FROM "CrawlState" WHERE key = ?', args: [key] });
    return rs.rows.length ? rs.rows[0].value : null;
  }

  async function setState(key, value) {
    await ensureSchema();
    await client.execute({
      sql: 'INSERT INTO "CrawlState" (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt',
      args: [key, String(value), sqlDate(new Date())],
    });
  }

  // Estimates + developer tags. A full pass (every app, fresh calibration) reads the whole table, so it
  // runs at most once every FULL_EVERY_HOURS; otherwise only the apps saved by this run are updated.
  const FULL_EVERY_HOURS = 20;
  // allowFull: false keeps the run quick even when a full pass is due (the 60-second cron endpoint).
  // deadline: a full pass works through the table in slices of FULL_SLICE rows and stops at the
  // deadline; the next run continues from the saved cursor ("estimates.fullCursor").
  const FULL_SLICE = 4000;
  async function updateEstimates({ full = false, allowFull = true, deadline = Infinity, log = console.log } = {}) {
    await ensureSchema();
    const lastFull = Number((await getState('estimates.lastFull')) || 0);
    const savedCal = await getState('estimates.calibration');
    const fullDue = !savedCal || Date.now() - lastFull > FULL_EVERY_HOURS * 3600 * 1000;
    const doFull = full || (allowFull && fullDue);
    if (!doFull && !savedCal) return { calibration: null, changed: [0, 0, 0], developerTags: { changed: 0 }, mode: 'skipped (no calibration yet)' };

    if (doFull) {
      const t0 = Date.now();
      const progress = JSON.parse((await getState('estimates.fullCursor')) || 'null');
      // A pass in progress keeps its calibration; a new pass measures it again
      const calibration = progress?.calibration || (await calibrate(client));
      let cursor = progress?.cursor || 0;
      const maxRow = Number((await client.execute('SELECT MAX(rowid) AS m FROM "Game"')).rows[0].m || 0);
      const est = { calibration, changed: [0, 0, 0], developerTags: { changed: 0 }, mode: 'full' };
      while (cursor < maxRow) {
        if (Date.now() > deadline) {
          await setState('estimates.fullCursor', JSON.stringify({ cursor, calibration }));
          est.mode = `full pass in progress (${Math.round((cursor / maxRow) * 100)}% done, continues next run)`;
          return est;
        }
        const r = await refreshEstimates(client, { rowids: [cursor, cursor + FULL_SLICE], calibration });
        r.changed.forEach((n, i) => (est.changed[i] += n));
        cursor += FULL_SLICE;
      }
      log(`[estimates] all ${maxRow} rows done in ${Math.round((Date.now() - t0) / 1000)}s`);
      let t = Date.now();
      est.developerTags = await refreshDeveloperTags(client); // uses estInstalls, so after the estimates
      log(`[estimates] developer tags in ${Math.round((Date.now() - t) / 1000)}s`);
      await setState('estimates.calibration', JSON.stringify(calibration));
      await setState('estimates.lastFull', Date.now());
      await setState('estimates.fullCursor', 'null');
      // Market statistics (/store-stats) need the same kind of full scan, so they are refreshed here too
      t = Date.now();
      try {
        await setState('stats.store', JSON.stringify(await computeStoreStats(client)));
      } catch (e) {
        console.warn('[stats] not saved:', e.message);
      }
      try {
        await setState('stats.games', JSON.stringify(await computeGameStats(client)));
      } catch (e) {
        console.warn('[game stats] not saved:', e.message);
      }
      log(`[estimates] store and game statistics in ${Math.round((Date.now() - t) / 1000)}s`);
      est.mode = 'full';
      return est;
    }

    const calibration = JSON.parse(savedCal);
    const ids = Array.from(touched);
    const est = { calibration, changed: [0, 0, 0], developerTags: { changed: 0 }, mode: `quick (${ids.length} apps)` };
    for (const part of chunks(ids, 400)) {
      const r = await refreshEstimates(client, { appIds: part, calibration });
      r.changed.forEach((n, i) => (est.changed[i] += n));
      est.developerTags.changed += (await refreshDeveloperTags(client, { appIds: part })).changed;
    }
    return est;
  }

  return { client, transferCount: () => transfers, repairMetrics, saveChartList, saveSoftLaunch, upsertApps, existingAppIds, saveChartRanks, refreshPage, markRemoved, countApps, updateEstimates, getState, setState, touched, close: () => client.close() };
}

module.exports = { createBulkStore, sqlDate };
