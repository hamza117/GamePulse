// Game market statistics for /games/genres and /games/publishers. Full scans of the games, so the
// crawler computes them once a day with the full estimates pass and saves the JSON in CrawlState
// "stats.games"; the pages only read that row.
const iso = (d) => d.toISOString().replace('Z', '+00:00');
const IS_GAME = `(c.playStoreId LIKE 'GAME%' OR substr(c.playStoreId, 1, 8) = 'IOS_GAME')`;
const plain = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])));

async function computeGameStats(client) {
  const now = new Date();
  const d = (days) => iso(new Date(now.getTime() - days * 864e5));
  const nowIso = iso(now);
  const q = async (sql, args = []) => plain((await client.execute({ sql, args })).rows);
  const base = `FROM "Game" g JOIN "Category" c ON c.id = g.categoryId WHERE g.deletedAt IS NULL AND ${IS_GAME}`;
  const appCols = `g.appId, g.title, g.icon, g.categoryId, g.estMonthlyDownloads AS dl, g.estMonthlyRevenue AS rev,
    g.dailyInstalls AS daily, g.ratingsGrowth7d AS growth, g.ratingCount AS ratings, g.releasedAt, g.developerId`;

  const genres = await q(
    `SELECT g.categoryId, c.playStoreId, c.name, COUNT(*) AS games,
       SUM(g.releasedAt >= ? AND g.releasedAt <= ?) AS new30,
       SUM(g.releasedAt >= ? AND g.releasedAt <= ?) AS new90,
       SUM(COALESCE(g.estMonthlyDownloads, 0)) AS dl, SUM(COALESCE(g.estMonthlyRevenue, 0)) AS rev,
       SUM(COALESCE(g.dailyInstalls, 0)) AS daily, SUM(g.price > 0) AS paid,
       AVG(CASE WHEN g.score > 0 THEN g.score END) AS score, SUM(g.ratingCount) AS ratings
     ${base} GROUP BY g.categoryId`,
    [d(30), nowIso, d(90), nowIso]
  );
  // Biggest games and the biggest games released in the last 90 days, per category
  const top = await q(
    `SELECT * FROM (SELECT ${appCols}, ROW_NUMBER() OVER (PARTITION BY g.categoryId ORDER BY g.estMonthlyDownloads DESC) AS rn
     ${base} AND g.estMonthlyDownloads > 0) WHERE rn <= 6`
  );
  const breakout = await q(
    `SELECT * FROM (SELECT ${appCols}, ROW_NUMBER() OVER (PARTITION BY g.categoryId ORDER BY g.estMonthlyDownloads DESC) AS rn
     ${base} AND g.estMonthlyDownloads > 0 AND g.releasedAt >= ? AND g.releasedAt <= ?) WHERE rn <= 6`,
    [d(90), nowIso]
  );
  const publishers = await q(
    `SELECT g.developerId AS id, d.name, COUNT(*) AS games,
       SUM(COALESCE(g.estMonthlyDownloads, 0)) AS dl, SUM(COALESCE(g.estMonthlyRevenue, 0)) AS rev,
       SUM(COALESCE(g.dailyInstalls, 0)) AS daily, SUM(g.ratingCount) AS ratings,
       SUM(c.playStoreId LIKE 'IOS%') AS ios, SUM(g.releasedAt >= ? AND g.releasedAt <= ?) AS new90
     FROM "Game" g JOIN "Category" c ON c.id = g.categoryId JOIN "Developer" d ON d.id = g.developerId
     WHERE g.deletedAt IS NULL AND ${IS_GAME} AND d.name <> 'Unknown Developer'
     GROUP BY g.developerId ORDER BY rev DESC LIMIT 300`,
    [d(90), nowIso]
  );
  let hits = [];
  if (publishers.length) {
    hits = await q(
      `SELECT * FROM (SELECT ${appCols}, ROW_NUMBER() OVER (PARTITION BY g.developerId ORDER BY g.estMonthlyRevenue DESC) AS rn
       ${base} AND g.developerId IN (${publishers.map(() => '?').join(',')})) WHERE rn <= 3`,
      publishers.map((p) => p.id)
    );
  }
  return { at: now.toISOString(), genres, top, breakout, publishers, hits };
}

module.exports = { computeGameStats };
