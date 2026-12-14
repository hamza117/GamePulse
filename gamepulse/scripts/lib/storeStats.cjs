// Market-wide statistics for the /store-stats page. They need full scans of the Game table, so the
// crawler computes them at most once a day (with the full estimates pass) and saves the result as
// JSON in CrawlState "stats.store"; the page only reads that one row.
const iso = (d) => d.toISOString().replace('Z', '+00:00');

async function computeStoreStats(client) {
  const now = Date.now();
  const d = (days) => iso(new Date(now - days * 864e5));
  const cats = (await client.execute('SELECT id, playStoreId, name FROM "Category"')).rows;

  const byCat = (
    await client.execute({
      sql: `SELECT categoryId,
        SUM(deletedAt IS NULL) AS apps,
        SUM(deletedAt IS NOT NULL) AS removed,
        SUM(deletedAt >= ?) AS removed30,
        SUM(deletedAt IS NULL AND price > 0) AS paid,
        SUM(deletedAt IS NULL AND offersIAP = 1) AS iap,
        SUM(deletedAt IS NULL AND adSupported = 1) AS ads,
        AVG(CASE WHEN deletedAt IS NULL AND score > 0 THEN score END) AS avgScore,
        SUM(CASE WHEN deletedAt IS NULL THEN ratingCount END) AS ratings,
        SUM(CASE WHEN deletedAt IS NULL THEN realInstalls END) AS installs,
        SUM(CASE WHEN deletedAt IS NULL THEN estInstalls END) AS estInstalls,
        SUM(CASE WHEN deletedAt IS NULL THEN estMonthlyRevenue END) AS revenue,
        SUM(deletedAt IS NULL AND price > 0 AND price < 1) AS p1,
        SUM(deletedAt IS NULL AND price >= 1 AND price < 5) AS p5,
        SUM(deletedAt IS NULL AND price >= 5 AND price < 10) AS p10,
        SUM(deletedAt IS NULL AND price >= 10) AS p10plus,
        SUM(deletedAt IS NULL AND (score IS NULL OR score = 0)) AS r0,
        SUM(deletedAt IS NULL AND score > 0 AND score < 3) AS r3,
        SUM(deletedAt IS NULL AND score >= 3 AND score < 4) AS r4,
        SUM(deletedAt IS NULL AND score >= 4 AND score < 4.5) AS r45,
        SUM(deletedAt IS NULL AND score >= 4.5) AS r5,
        SUM(deletedAt IS NULL AND lastUpdated >= ?) AS u30,
        SUM(deletedAt IS NULL AND lastUpdated < ? AND lastUpdated >= ?) AS u90,
        SUM(deletedAt IS NULL AND lastUpdated < ? AND lastUpdated >= ?) AS u365,
        SUM(deletedAt IS NULL AND lastUpdated < ?) AS uOld
      FROM "Game" GROUP BY categoryId`,
      args: [d(30), d(30), d(30), d(90), d(90), d(365), d(365)],
    })
  ).rows;

  const months = (
    await client.execute({
      sql: `SELECT categoryId, substr(releasedAt, 1, 7) AS m, COUNT(*) AS n FROM "Game"
            WHERE deletedAt IS NULL AND releasedAt >= ? GROUP BY categoryId, m`,
      args: [d(730)],
    })
  ).rows;

  const developers = (
    await client.execute(`SELECT g.developerId AS id, d.name, COUNT(*) AS apps, SUM(g.ratingCount) AS ratings
      FROM "Game" g JOIN "Developer" d ON d.id = g.developerId
      WHERE g.deletedAt IS NULL GROUP BY g.developerId ORDER BY apps DESC LIMIT 25`)
  ).rows;

  const plain = (rows) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])));
  return { at: new Date().toISOString(), categories: plain(cats), byCategory: plain(byCat), releases: plain(months), developers: plain(developers) };
}

module.exports = { computeStoreStats };
