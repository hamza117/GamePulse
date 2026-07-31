/**
 * In-process twice-daily scheduler.
 * Runs inside the Next.js Node.js server — no external cron service needed.
 *
 * Schedule:
 *   - 02:00 UTC: Full Play Store scrape + DB update + trend/breakout engine updates
 *   - 14:00 UTC: Midday Play Store scrape + DB update + trend/breakout engine updates
 */

const CRON_SECRET = process.env.CRON_SECRET || '';
const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL ||
  (process.env.RAILWAY_PUBLIC_DOMAIN
    ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
    : 'http://localhost:3000');

let schedulerStarted = false;

function msUntilNextUTC(hour, minute = 0) {
  const now = new Date();
  const next = new Date();
  next.setUTCHours(hour, minute, 0, 0);
  if (next <= now) {
    next.setUTCDate(next.getUTCDate() + 1); // push to tomorrow
  }
  return next.getTime() - now.getTime();
}

async function triggerDailyUpdate(runLabel = 'Scheduled update', retryCount = 0) {
  const url = `${BASE_URL}/api/cron/daily-update`;
  const headers = CRON_SECRET ? { authorization: `Bearer ${CRON_SECRET}` } : {};

  console.log(`[SCHEDULER] Triggering ${runLabel} (Attempt ${retryCount + 1}) → ${url}`);

  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(290_000) });
    const json = await res.json().catch(() => ({}));
    if (json.success) {
      console.log(`[SCHEDULER] ${runLabel} OK — games: ${json.games?.saved}, apps: ${json.apps?.saved}, duration: ${json.duration}`);
    } else {
      console.error(`[SCHEDULER] ${runLabel} returned error:`, json.error || JSON.stringify(json));
      if (retryCount < 2) {
        console.log(`[SCHEDULER] Retrying ${runLabel} in 5 minutes...`);
        setTimeout(() => triggerDailyUpdate(runLabel, retryCount + 1), 5 * 60 * 1000);
      }
    }
  } catch (err) {
    console.error(`[SCHEDULER] ${runLabel} fetch failed:`, err.message);
    if (retryCount < 2) {
      console.log(`[SCHEDULER] Retrying ${runLabel} in 5 minutes...`);
      setTimeout(() => triggerDailyUpdate(runLabel, retryCount + 1), 5 * 60 * 1000);
    }
  }
}

function scheduleNext(label, fn, targetHour, targetMinute = 0) {
  const delay = msUntilNextUTC(targetHour, targetMinute);
  const hours = (delay / 3_600_000).toFixed(1);
  console.log(`[SCHEDULER] ${label} scheduled in ${hours}h (next UTC ${String(targetHour).padStart(2, '0')}:${String(targetMinute).padStart(2, '0')})`);

  setTimeout(async () => {
    try {
      await fn();
    } catch (e) {
      console.error(`[SCHEDULER] ${label} error:`, e.message);
    }
    // Reschedule for same time next day
    scheduleNext(label, fn, targetHour, targetMinute);
  }, delay);
}

export function startDailyScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;

  console.log('[SCHEDULER] Starting GamePulse twice-daily Play Store data scheduler...');
  console.log(`[SCHEDULER] Base URL: ${BASE_URL}`);

  // 02:00 UTC — Play Store scrape + DB update
  scheduleNext('Morning Play Store update (02:00 UTC)', () => triggerDailyUpdate('Morning Play Store update'), 2, 0);

  // 14:00 UTC — Play Store scrape + DB update (12 hours later)
  scheduleNext('Midday Play Store update (14:00 UTC)', () => triggerDailyUpdate('Midday Play Store update'), 14, 0);

  console.log('[SCHEDULER] Scheduler registered. Twice-daily runs active.');
}

