// Finds apps and games that are NOT in the top charts — especially brand-new releases.
// The crawl logic lives in scripts/lib/discovery.cjs (shared with the /api/cron/crawl endpoint).
//
// App Store: Apple publishes a "new apps" sitemap (apps.apple.com/sitemaps_apps_index_new-app_1.xml,
//   ~786 files, ~200 apps each, covering the last couple of months). Each run reads a rotating slice
//   of those files and looks the apps up in batches of 200 with the public iTunes Lookup API.
// Google Play: there is no usable "new apps" feed, so we walk the app graph instead — "similar apps"
//   and "more from this developer" for recently released apps we already know, plus keyword search.
//   Only apps we have never seen get their full details fetched.
//
//   node scripts/discover_new_apps.cjs                  -> one rotation step (both stores)
//   node scripts/discover_new_apps.cjs --ios-files=40   -> read more sitemap files this run
//   node scripts/discover_new_apps.cjs --only=ios|play
const { createBulkStore } = require('./lib/bulkStore.cjs');
const { listIosNewAppFiles, crawlIosFiles, crawlPlay } = require('./lib/discovery.cjs');

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=')[1] : fallback;
};
const ONLY = arg('only', '');
const IOS_FILES_PER_RUN = Number(arg('ios-files', process.env.IOS_FILES_PER_RUN || 12));
const PLAY_SEEDS_PER_RUN = Number(arg('play-seeds', process.env.PLAY_SEEDS_PER_RUN || 12));
const PLAY_DETAILS_PER_RUN = Number(arg('play-details', process.env.PLAY_DETAILS_PER_RUN || 150));
// Time budget for the whole run (backfill runs are long). The App Store phase stops starting new
// lookups at 70% of it so Google Play and the estimates still get their turn.
const MAX_MINUTES = Number(arg('max-minutes', process.env.MAX_MINUTES || 25));
const STARTED = Date.now();
const ROTATE_MINUTES = Number(process.env.ROTATE_MINUTES || 60);
const slot = Math.floor(Date.now() / (ROTATE_MINUTES * 60 * 1000));

async function main() {
  const store = createBulkStore();
  const before = await store.countApps();
  let saved = 0;
  const errors = [];

  if (!ONLY || ONLY === 'ios') {
    try {
      const files = await listIosNewAppFiles();
      const start = (slot * IOS_FILES_PER_RUN) % files.length;
      const picked = Array.from({ length: Math.min(IOS_FILES_PER_RUN, files.length) }, (_, i) => files[(start + i) % files.length]);
      console.log(`[iOS] new-app sitemap: ${files.length} files, reading ${picked.length} (from #${start})`);
      const r = await crawlIosFiles(store, picked, { deadline: STARTED + MAX_MINUTES * 0.7 * 60000 });
      if (!r.complete) console.log(`[iOS] time budget reached after ${r.lookups} lookups`);
      console.log(`[iOS] looked up ${r.found} apps (US store), saved ${r.saved}, new or changed ${r.changed}`);
      saved += r.saved;
    } catch (e) {
      errors.push(`iOS: ${e.message}`);
      console.error('[iOS] FAILED:', e.message);
    }
  }
  if (!ONLY || ONLY === 'play') {
    try {
      const r = await crawlPlay(store, {
        seedCount: PLAY_SEEDS_PER_RUN,
        seedStart: slot * PLAY_SEEDS_PER_RUN,
        keywordStart: slot * 3,
        maxDetails: PLAY_DETAILS_PER_RUN,
        deadline: STARTED + MAX_MINUTES * 0.95 * 60000,
      });
      console.log(`[Play] saved ${r.saved} new apps (${r.failed} failed to load)`);
      saved += r.saved;
    } catch (e) {
      errors.push(`Play: ${e.message}`);
      console.error('[Play] FAILED:', e.message);
    }
  }

  const est = await store.updateEstimates();
  console.log(`Estimates (${est.mode}): installs per rating games ${est.calibration.game} (n=${est.calibration.gameSample}), apps ${est.calibration.app} (n=${est.calibration.appSample}); iOS/Play rating ratio ${est.calibration.iosRatingRatio}; rows updated ${est.changed.join('/')}; developer tags updated ${est.developerTags.changed}`);
  const after = await store.countApps();
  console.log(`Done: ${saved} apps saved this run, database ${before} -> ${after} apps (+${after - before}).`);
  store.close();
  if (saved === 0) throw new Error(`Nothing was saved. ${errors.join(' | ')}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  });
