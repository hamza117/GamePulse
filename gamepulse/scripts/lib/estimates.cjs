// Step 5: GamePulse's own install and revenue estimates. They are models, not store data:
// the site labels them "est.". Tune the numbers below as we learn more.
//
// 1. Installs
//    - Google Play: the store's near-exact install count (or its "10M+" bracket when that's all we have).
//    - App Store: Apple never publishes installs. Our App Store rating counts come from the US
//      storefront, so we estimate US downloads: rating count x installs-per-rating, where
//        installs-per-rating (Play, measured on our data, games and apps separately)
//        x US_IOS_DOWNLOAD_SHARE / (US iOS ratings / worldwide Play ratings, measured on apps in both stores).
//      US iPhone users rate far more often than Play users (Apple's review prompt), and this
//      corrects for that. Both measured values are recalculated on every run.
// 2. Monthly downloads
//    - When we have daily-growth data (step 4): installs per day x 30.4 (iOS: new ratings per day x ratio).
//    - Otherwise: the lifetime average, installs / months since release (no estimate without a release date).
// 3. Monthly revenue (gross, USD) = monthly downloads x revenue per download (RPD):
//    - paid apps earn their price on every download;
//    - free Google Play apps earn the IAP rate if they offer in-app purchases, else the ads rate if they show ads;
//    - free App Store apps use a blended rate (Apple's lookup API doesn't say whether an app has IAP).

const RPD = {
  iosFree: { game: 1.0, app: 0.5 },
  playIap: { game: 0.35, app: 0.2 },
  playAds: { game: 0.05, app: 0.03 },
};
// Assumption: US App Store downloads are about 7.5% of worldwide Google Play downloads
// (roughly 8B vs 110B a year in public industry reports).
const US_IOS_DOWNLOAD_SHARE = 0.075;
// Used until we have enough data to measure the ratios ourselves
const DEFAULT_IOS_RATING_RATIO = 0.45;
const DEFAULT_INSTALLS_PER_RATING = { game: 97, app: 40 };
const MIN_SAMPLE = 50;

const IS_IOS = `substr(c.playStoreId, 1, 4) = 'IOS_'`;
const IS_GAME = `(c.playStoreId LIKE 'GAME%' OR substr(c.playStoreId, 1, 8) = 'IOS_GAME')`;

function median(values) {
  const a = [...values].sort((x, y) => x - y);
  return a[Math.floor((a.length - 1) / 2)];
}

// Median installs-per-rating on Google Play, for games and apps. Apps with under 100 ratings are too noisy.
async function calibrate(client) {
  const rs = await client.execute(`
    SELECT ${IS_GAME} AS isGame, COALESCE(NULLIF(g.realInstalls, 0), g.installs) AS inst, g.ratingCount AS r
    FROM "Game" g JOIN "Category" c ON c.id = g.categoryId
    WHERE NOT ${IS_IOS} AND g.deletedAt IS NULL AND g.ratingCount >= 100 AND g.installs > 0
    ORDER BY random() LIMIT 20000`);
  const ratios = { game: [], app: [] };
  rs.rows.forEach((row) => ratios[Number(row.isGame) ? 'game' : 'app'].push(Number(row.inst) / Number(row.r)));
  const out = { iosRatingRatio: await iosRatingRatio(client) };
  for (const k of ['game', 'app']) {
    out[k] = ratios[k].length >= MIN_SAMPLE ? Math.round(median(ratios[k]) * 10) / 10 : DEFAULT_INSTALLS_PER_RATING[k];
    out[k + 'Sample'] = ratios[k].length;
    out['ios' + k[0].toUpperCase() + k.slice(1)] = Math.round(((out[k] * US_IOS_DOWNLOAD_SHARE) / out.iosRatingRatio) * 10) / 10;
  }
  return out;
}

// Median of (US App Store ratings / worldwide Google Play ratings) for apps with the same title in both stores
async function iosRatingRatio(client) {
  const top = (ios) => client.execute(`
    SELECT lower(g.title) AS t, g.ratingCount AS r FROM "Game" g JOIN "Category" c ON c.id = g.categoryId
    WHERE ${ios ? '' : 'NOT '}${IS_IOS} AND g.deletedAt IS NULL AND g.ratingCount >= 1000
    ORDER BY g.ratingCount DESC LIMIT 5000`);
  const [ios, play] = await Promise.all([top(true), top(false)]);
  const playByTitle = new Map(play.rows.map((r) => [r.t, Number(r.r)]));
  const ratios = ios.rows.filter((r) => playByTitle.has(r.t)).map((r) => Number(r.r) / playByTitle.get(r.t));
  return ratios.length >= 30 ? Math.round(median(ratios) * 1000) / 1000 : DEFAULT_IOS_RATING_RATIO;
}

// Recompute estimates. Each UPDATE only rewrites rows whose value changed.
// - full run (no appIds): every app, and the calibration is measured again
// - range run ({ rowids: [after, upTo], calibration }): one slice of the table, so a full pass can be
//   split into short steps (one statement over the whole table is too slow on the hosted database)
// - quick run ({ appIds, calibration }): only those apps, with a calibration from the last full run.
//   The frequent cron crawls use this, so they don't read the whole table every few minutes.
async function refreshEstimates(client, { appIds = null, rowids = null, calibration = null } = {}) {
  if (appIds && appIds.length === 0) return { calibration, changed: [0, 0, 0] };
  const cal = calibration || (await calibrate(client));
  const only = appIds ? ` AND g.appId IN (${appIds.map(() => '?').join(',')})` : rowids ? ' AND g.rowid > ? AND g.rowid <= ?' : '';
  const args = appIds || rowids || [];
  const ratio = `(CASE WHEN ${IS_GAME} THEN ${cal.iosGame} ELSE ${cal.iosApp} END)`; // only used for iOS rows
  // Whole days only, so the lifetime average changes once a day rather than on every run
  const months = `MAX(1.0, (julianday(date('now')) - julianday(date(g.releasedAt))) / 30.4)`;
  // Each statement reads only the rows it updates (found through the appId index or the rowid range).
  // Do not write this as "UPDATE Game ... FROM (SELECT ... FROM Game ...) x WHERE Game.id = x.id": SQLite
  // then scans the whole outer Game table for every statement, which on Turso cost ~215k billed row
  // reads per call, several times a call, every few minutes, and used up the monthly read quota.
  // The category is looked up per row instead of joined, so the plan can't start from Category either.
  const cat = '(SELECT playStoreId FROM "Category" WHERE id = g.categoryId)';
  const update = (col, expr) => {
    const e = expr.replace(/c\.playStoreId/g, cat);
    return `UPDATE "Game" AS g SET ${col} = ${e} WHERE g.deletedAt IS NULL${only} AND g.${col} IS NOT (${e})`;
  };

  const installs = update(
    'estInstalls',
    `CASE WHEN ${IS_IOS} THEN NULLIF(CAST(COALESCE(g.ratingCount, 0) * ${ratio} AS INTEGER), 0)
          ELSE NULLIF(COALESCE(NULLIF(g.realInstalls, 0), g.installs), 0) END`
  );
  const downloads = update(
    'estMonthlyDownloads',
    `CASE WHEN g.estInstalls IS NULL THEN NULL
          WHEN ${IS_IOS} AND g.dailyRatings IS NOT NULL THEN CAST(MAX(g.dailyRatings, 0) * ${ratio} * 30.4 AS INTEGER)
          WHEN NOT ${IS_IOS} AND g.dailyInstalls IS NOT NULL THEN CAST(g.dailyInstalls * 30.4 AS INTEGER)
          -- Lifetime average. Needs a believable release date (some old rows carry a wrong one), and is capped
          -- at a third of lifetime installs per month.
          WHEN g.releasedAt IS NULL OR (g.lastUpdated IS NOT NULL AND date(g.releasedAt) > date(g.lastUpdated)) THEN NULL
          ELSE CAST(MIN(g.estInstalls / ${months}, g.estInstalls / 3.0) AS INTEGER) END`
  );
  const rpd = `(COALESCE(g.price, 0) + CASE
      WHEN ${IS_IOS} THEN CASE WHEN COALESCE(g.price, 0) > 0 THEN 0
                              WHEN ${IS_GAME} THEN ${RPD.iosFree.game} ELSE ${RPD.iosFree.app} END
      WHEN g.offersIAP THEN CASE WHEN ${IS_GAME} THEN ${RPD.playIap.game} ELSE ${RPD.playIap.app} END
      WHEN COALESCE(g.price, 0) = 0 AND g.adSupported THEN CASE WHEN ${IS_GAME} THEN ${RPD.playAds.game} ELSE ${RPD.playAds.app} END
      ELSE 0 END)`;
  const revenue = update(
    'estMonthlyRevenue',
    `CASE WHEN g.estMonthlyDownloads IS NULL THEN NULL ELSE CAST(ROUND(g.estMonthlyDownloads * ${rpd}) AS INTEGER) END`
  );

  // Sequential: each step reads the column the previous one wrote
  const results = await client.batch(
    [installs, downloads, revenue].map((sql) => ({ sql, args })),
    'write'
  );
  return { calibration: cal, changed: results.map((r) => r.rowsAffected) };
}

module.exports = { refreshEstimates, calibrate, RPD };
