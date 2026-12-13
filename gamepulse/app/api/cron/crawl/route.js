import { NextResponse, after } from 'next/server';
import { createBulkStore } from '@/scripts/lib/bulkStore.cjs';
import { listIosNewAppFiles, crawlIosFiles, crawlPlay } from '@/scripts/lib/discovery.cjs';

// Small crawl step, called every few minutes by an outside scheduler (cron-job.org).
// Each call reads the next few files of Apple's new-app list (~200 apps each) and finds some new
// Google Play apps, saves them, then updates estimates and developer tags for just those apps.
// The cursor lives in the CrawlState table, so calls continue where the last one stopped and loop
// through Apple's whole list about once a day (which also gives every app a daily snapshot).
//
// The endpoint answers at once and crawls in the background (after()), because cron-job.org's
// free plan gives up after 30 seconds. GET ?status=1 shows the result of the last crawl.
//
// Protected by the CRON_SECRET environment variable:
//   Authorization: Bearer <CRON_SECRET>    (or ?key=<CRON_SECRET>)
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const IOS_FILES_PER_CALL = 4;
const PLAY_SEEDS_PER_CALL = 2;
const PLAY_DETAILS_PER_CALL = 40;
const BUDGET_MS = 45000; // stop starting new work after this; leaves time to finish and update estimates
const LOCK_MS = 70000;

function authorized(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return null;
  const header = request.headers.get('authorization') || '';
  const key = request.nextUrl.searchParams.get('key') || '';
  return header === `Bearer ${secret}` || key === secret;
}

async function runCrawl(started) {
  const deadline = started + BUDGET_MS;
  const log = [];
  const say = (m) => log.push(m);
  const store = createBulkStore();
  const result = { ios: null, play: null };
  try {
    // App Store: next files of the new-app list
    try {
      const files = await listIosNewAppFiles();
      const cursor = Number((await store.getState('ios.cursor')) || 0) % files.length;
      const picked = Array.from({ length: Math.min(IOS_FILES_PER_CALL, files.length) }, (_, i) => files[(cursor + i) % files.length]);
      const r = await crawlIosFiles(store, picked, { deadline: started + BUDGET_MS * 0.6, pauseMs: 1000, log: say });
      // Only move on when the files were fully processed, so nothing is skipped
      if (r.complete) await store.setState('ios.cursor', (cursor + picked.length) % files.length);
      result.ios = { files: `${cursor + 1}-${cursor + picked.length} of ${files.length}`, ...r };
    } catch (e) {
      result.ios = { error: e.message };
    }

    // Google Play: a few seeds + one keyword, rotating
    try {
      const n = Number((await store.getState('play.cursor')) || 0);
      result.play = await crawlPlay(store, {
        seedCount: PLAY_SEEDS_PER_CALL,
        seedStart: n * PLAY_SEEDS_PER_CALL,
        keywordCount: 1,
        keywordStart: n,
        maxDetails: PLAY_DETAILS_PER_CALL,
        deadline,
        log: say,
      });
      await store.setState('play.cursor', n + 1);
    } catch (e) {
      result.play = { error: e.message };
    }

    // Estimates + tags for the apps saved in this call only (full passes run on GitHub Actions)
    const est = await store.updateEstimates({ allowFull: false });
    result.estimates = { mode: est.mode, changed: est.changed, developerTags: est.developerTags.changed };
  } catch (e) {
    result.error = e.message;
  } finally {
    const summary = {
      at: new Date().toISOString(),
      seconds: Math.round((Date.now() - started) / 100) / 10,
      saved: store.touched.size,
      ...result,
      log,
    };
    await store.setState('cron.last', JSON.stringify(summary)).catch(() => {});
    await store.setState('cron.lock', 0).catch(() => {});
    store.close();
    console.log('[cron/crawl]', JSON.stringify({ seconds: summary.seconds, saved: summary.saved }));
  }
}

export async function GET(request) {
  const ok = authorized(request);
  if (ok === null) return NextResponse.json({ error: 'CRON_SECRET is not set on the server' }, { status: 503 });
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const store = createBulkStore();
  try {
    if (request.nextUrl.searchParams.get('status')) {
      const last = await store.getState('cron.last');
      return NextResponse.json({ last: last ? JSON.parse(last) : null, iosCursor: await store.getState('ios.cursor') });
    }
    // Skip if another crawl is still running (a slow one must not overlap the next)
    const started = Date.now();
    const lockedAt = Number((await store.getState('cron.lock')) || 0);
    if (started - lockedAt < LOCK_MS) return NextResponse.json({ ok: true, skipped: 'previous crawl still running' });
    await store.setState('cron.lock', started);
    after(() => runCrawl(started));
    return NextResponse.json({ ok: true, started: new Date(started).toISOString() }, { status: 202 });
  } finally {
    store.close();
  }
}
