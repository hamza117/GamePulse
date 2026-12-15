// Step 6: developer tags for the Release Radar (like AppBird's developer tags).
//   hit       "Hit maker"      - has an app with 1M+ installs (Google Play count, or our US App Store estimate)
//   publisher "Publisher"      - has 10+ apps in our database
//   new       "New developer"  - 3 or fewer apps, all released in the last 90 days
// Stored as ",hit,publisher," so the site can filter with LIKE '%,hit,%'.
// Only developers whose numbers changed are rewritten.

const HIT_INSTALLS = 1000000;
const PUBLISHER_APPS = 10;
const NEW_DEV_MAX_APPS = 3;
const NEW_DEV_DAYS = 90;

// With appIds, only the developers of those apps are recomputed (quick cron runs).
async function refreshDeveloperTags(client, { appIds = null } = {}) {
  if (appIds && appIds.length === 0) return { changed: 0 };
  // Quick runs: look the developers up first (appId index), then work on just them (developerId index
  // and the Developer primary key). Written as one statement with "developerId IN (SELECT ...)" and an
  // UPDATE ... FROM over the whole Developer table, this read ~210k rows per call on Turso.
  // "Unknown Developer" is skipped: it collects thousands of unrelated apps and its tags mean nothing.
  let devIds = null;
  if (appIds) {
    const rs = await client.execute({
      sql: `SELECT DISTINCT g.developerId AS id FROM "Game" g JOIN "Developer" d ON d.id = g.developerId
            WHERE g.appId IN (${appIds.map(() => '?').join(',')}) AND d.name <> 'Unknown Developer'`,
      args: appIds,
    });
    devIds = rs.rows.map((r) => r.id).filter(Boolean);
    if (!devIds.length) return { changed: 0 };
  }
  const list = devIds ? devIds.map(() => '?').join(',') : '';
  const rs = await client.execute({
    args: devIds ? [...devIds, ...devIds] : [],
    sql: `
    UPDATE "Developer" SET appCount = x.n, bestInstalls = x.best, firstReleasedAt = x.first, tags = x.tags
    FROM (
      SELECT a.*,
        NULLIF(
          CASE WHEN a.best >= ${HIT_INSTALLS} THEN ',hit' ELSE '' END ||
          CASE WHEN a.n >= ${PUBLISHER_APPS} THEN ',publisher' ELSE '' END ||
          CASE WHEN a.n <= ${NEW_DEV_MAX_APPS} AND a.first IS NOT NULL
                    AND julianday(a.first) >= julianday('now', '-${NEW_DEV_DAYS} days') THEN ',new' ELSE '' END,
          '') || ',' AS tags
      FROM (
        SELECT developerId AS id, COUNT(*) AS n, MAX(COALESCE(estInstalls, installs, 0)) AS best, MIN(releasedAt) AS first
        FROM "Game" WHERE deletedAt IS NULL AND developerId IS NOT NULL${devIds ? ` AND developerId IN (${list})` : ''}
        GROUP BY developerId
      ) a
    ) x
    WHERE "Developer".id = x.id${devIds ? ` AND "Developer".id IN (${list})` : ''}
      AND ("Developer".tags IS NOT x.tags OR "Developer".appCount IS NOT x.n
           OR "Developer".bestInstalls IS NOT x.best OR "Developer".firstReleasedAt IS NOT x.first)`,
  });
  return { changed: rs.rowsAffected };
}

module.exports = { refreshDeveloperTags };
