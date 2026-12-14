// Finds apps and games that are NOT in the top charts — especially brand-new releases.
// The crawl logic lives in scripts/lib/discovery.cjs (shared with the /api/cron/crawl endpoint).
//
// App Store: Apple publishes a "new apps" sitemap (apps.apple.com/sitemaps_apps_index_new-app_1.xml,
//   ~786 files, ~200 apps each, covering the last couple of months). Each run reads a rotating slice
//   of those files and looks the apps up in batches of 200 with the public iTunes Lookup API.
// Refresh: known apps are re-read in rotation (popular ones daily, the rest weekly) so daily installs,
//   ratings growth and removed apps stay current (see refreshKnownApps in lib/discovery.cjs).
// Google Play: all top charts (every category x free / paid / grossing), then the next files of Google's
//   public Play sitemap (~46 apps per file, ~89,000 files). Only apps we have never seen get their details
//   fetched. The sitemap cursor is shared with /api/cron/crawl, so both continue the same walk.
//
//   node scripts/discover_new_apps.cjs                  -> one rotation step (both stores)
//   node scripts/discover_new_apps.cjs --ios-files=40   -> read more sitemap files this run
// Games: extra lanes that only look where games are (games-only search, game genre charts in 20
//   countries, game developers, similar games). See lib/gameDiscovery.cjs.
//
//   node scripts/discover_new_apps.cjs --only=ios|play|games
const { createBulkStore } = require('./lib/bulkStore.cjs');
const { crawlIosGames, crawlPlayGames } = require('./lib/gameDiscovery.cjs');
const { refreshKnownApps, listIosNewAppFiles, crawlIosFiles, crawlPlaySitemap, crawlPlayCharts, PLAY_CHARTS } = require('./lib/discovery.cjs');

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=')[1] : fallback;
};
const ONLY = arg('only', '');
const IOS_FILES_PER_RUN = Number(arg('ios-files', process.env.IOS_FILES_PER_RUN || 12));
const PLAY_SITEMAP_FILES = Number(arg('play-files', process.env.PLAY_SITEMAP_FILES || 600));
const PLAY_CONCURRENCY = Number(process.env.PLAY_CONCURRENCY || 16);
// Time budget for the whole run (backfill runs are long). Both stores crawl at the same time and stop
// starting new work at 95% of it, leaving time for the estimates.
const MAX_MINUTES = Number(arg('max-minutes', process.env.MAX_MINUTES || 25));
const STARTED = Date.now();
const ROTATE_MINUTES = Number(process.env.ROTATE_MINUTES || 60);
const slot = Math.floor(Date.now() / (ROTATE_MINUTES * 60 * 1000));

async function main() {
  const store = createBulkStore();
  const before = await store.countApps();
  let saved = 0;
  const errors = [];

  const deadline = STARTED + MAX_MINUTES * 0.95 * 60000;
  const ios = (async () => {
    if (ONLY && ONLY !== 'ios') return;
    try {
      const files = await listIosNewAppFiles();
      const start = (slot * IOS_FILES_PER_RUN) % files.length;
      const picked = Array.from({ length: Math.min(IOS_FILES_PER_RUN, files.length) }, (_, i) => files[(start + i) % files.length]);
      console.log(`[iOS] new-app sitemap: ${files.length} files, reading ${picked.length} (from #${start})`);
      const r = await crawlIosFiles(store, picked, { deadline });
      if (!r.complete) console.log(`[iOS] time budget reached after ${r.lookups} lookups`);
      console.log(`[iOS] looked up ${r.found} apps (US store), saved ${r.saved}, new or changed ${r.changed}`);
      saved += r.saved;
    } catch (e) {
      errors.push(`iOS: ${e.message}`);
      console.error('[iOS] FAILED:', e.message);
    }
  })();
  const play = (async () => {
    if (ONLY && ONLY !== 'play') return;
    try {
      const chartCursor = Number((await store.getState('play.chartCursor')) || 0);
      const c = await crawlPlayCharts(store, { start: chartCursor, count: PLAY_CHARTS.length, concurrency: PLAY_CONCURRENCY, deadline: STARTED + MAX_MINUTES * 0.4 * 60000 });
      await store.setState('play.chartCursor', chartCursor + c.chartsDone);
      console.log(`[Play] top charts: ${c.chartsDone} charts, ${c.ids} apps listed, ${c.known} already known, saved ${c.saved} new`);
      saved += c.saved;
      const cursor = Number((await store.getState('play.sitemapCursor')) || 0);
      const r = await crawlPlaySitemap(store, { start: cursor, fileCount: PLAY_SITEMAP_FILES, concurrency: PLAY_CONCURRENCY, deadline });
      await store.setState('play.sitemapCursor', (cursor + r.filesDone) % r.total);
      console.log(`[Play] sitemap files ${r.from}-${r.from + r.filesDone} of ${r.total}: ${r.ids} apps, ${r.known} known, saved ${r.saved}, not in US store ${r.notFound}, errors ${r.errors}`);
      saved += r.saved;
    } catch (e) {
      errors.push(`Play: ${e.message}`);
      console.error('[Play] FAILED:', e.message);
      console.error(String(e.stack || '').split('\n').slice(1, 6).join('\n'));
    }
  })();
  // Re-read known apps (daily installs, ratings growth, removed apps) alongside discovery
  const refresh = ['ios', 'play']
    .filter((s) => !ONLY || ONLY === s)
    .map(async (s) => {
      try {
        const r = await refreshKnownApps(store, s, { deadline, concurrency: Number(process.env.PLAY_REFRESH_CONCURRENCY || 8) });
        if (r.skipped) console.log(`[${s} refresh] already completed a pass today`);
        else console.log(`[${s} refresh] checked ${r.checked}, updated ${r.changed}, removed from store ${r.removed}, errors ${r.errors}${r.passDone ? ' (pass complete for today)' : ''}`);
        saved += r.saved;
      } catch (e) {
        errors.push(`${s} refresh: ${e.message}`);
        console.error(`[${s} refresh] FAILED:`, e.message);
      }
    });
  // Games-only lanes (GamePulse is about games; the sitemaps are mostly non-games)
  const games = [
    ['iOS games', crawlIosGames, (r) => `${r.feeds} genre charts, ${r.searches} searches, ${r.developers} developers: ${r.found} games found, ${r.changed} new or changed, errors ${r.errors}`],
    ['Play games', crawlPlayGames, (r) => `${r.charts} country charts, ${r.searches} searches, ${r.seeds} seed games: ${r.candidates} listed, ${r.known} known, saved ${r.saved} new, not in US store ${r.notFound}, errors ${r.errors}`],
  ]
    .filter(() => !ONLY || ONLY === 'games')
    .map(async ([name, fn, say]) => {
      try {
        // 60% of the run: keeps database writes within the free quota
        const r = await fn(store, { deadline: STARTED + MAX_MINUTES * 0.6 * 60000, concurrency: PLAY_CONCURRENCY });
        console.log(`[${name}] ${say(r)}`);
        saved += r.saved;
      } catch (e) {
        errors.push(`${name}: ${e.message}`);
        console.error(`[${name}] FAILED:`, e.message);
      }
    });
  await Promise.all([ios, play, ...refresh, ...games]);

  try {
    const fixed = await store.repairMetrics();
    if (fixed) console.log(`[metrics] recomputed growth for ${fixed} apps with impossible numbers`);
  } catch (e) {
    console.error('[metrics] repair failed:', e.message);
  }
  // A full estimates pass (due daily) gets 12 minutes after the crawl and continues next run if needed
  const est = await store.updateEstimates({ deadline: Date.now() + 12 * 60000 });
  console.log(`Estimates (${est.mode}): installs per rating games ${est.calibration.game} (n=${est.calibration.gameSample}), apps ${est.calibration.app} (n=${est.calibration.appSample}); iOS/Play rating ratio ${est.calibration.iosRatingRatio}; rows updated ${est.changed.join('/')}; developer tags updated ${est.developerTags.changed}`);
  const after = await store.countApps();
  console.log(`Done: ${saved} apps saved this run, database ${before} -> ${after} apps (+${after - before}); ownership transfers seen: ${store.transferCount()}.`);
  store.close();
  if (saved === 0) throw new Error(`Nothing was saved. ${errors.join(' | ')}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  });
