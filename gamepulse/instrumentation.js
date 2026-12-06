/**
 * Next.js Instrumentation Hook
 * Runs once when the server starts (both dev and production).
 * Used to register the daily data-update scheduler.
 */

export async function register() {
  // Only run in Node.js runtime (not Edge), and only once
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  // Avoid running in the build step or serverless Vercel runtime
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  if (process.env.VERCEL) return;

  // Dynamically import to avoid bundling issues
  const { startDailyScheduler } = await import('./lib/scheduler.js');
  startDailyScheduler();
}
