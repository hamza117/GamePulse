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

  console.log('[SCHEDULER] Starting GamePulse 4-Times-Daily Automated Play Store scheduler (every 6h)...');
  console.log(`[SCHEDULER] Base URL: ${BASE_URL}`);

  // 00:00, 06:00, 12:00, 18:00 UTC
  [0, 6, 12, 18].forEach(hour => {
    const label = `Automated Play Store update (${String(hour).padStart(2, '0')}:00 UTC)`;
    scheduleNext(label, () => triggerDailyUpdate(label), hour, 0);
  });

  console.log('[SCHEDULER] Scheduler registered. 4-times daily automated updates active (every 6 hours).');

  // Spawn the Continuous New Games Scraper as a child process
  try {
    const cp = typeof window === 'undefined' ? eval("require('child_process')") : null;
    const path = typeof window === 'undefined' ? eval("require('path')") : null;
    if (cp && path) {
      const scraperPath = path.join(process.cwd(), 'scripts', 'hourly_new_games_scraper.js');
      console.log('[SCHEDULER] Spawning Continuous Global New Games Scraper...');
      
      const newGamesScraper = cp.fork(scraperPath);
    
    newGamesScraper.on('error', (err) => {
      console.error('[SCHEDULER] New Games Scraper process error:', err);
    });
    
    newGamesScraper.on('exit', (code) => {
      console.warn(`[SCHEDULER] New Games Scraper exited with code ${code}. Restarting in 5 minutes...`);
      setTimeout(() => {
        cp.fork(scraperPath);
      }, 5 * 60 * 1000);
    });
    } // closing brace for if (cp && path)
  } catch (e) {
    console.error('[SCHEDULER] Failed to spawn continuous scraper:', e);
  }
}

