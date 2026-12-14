import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { appPath } from '@/lib/appKey';

// Localization Hub: languages an App Store app supports (Apple's lookup API lists them), compared
// with the top grossing App Store apps of the same type. Google Play does not publish this.
const cache = new Map();
const TTL = 6 * 3600 * 1000;
const names = new Intl.DisplayNames(['en'], { type: 'language' });
export const languageName = (code) => {
  try {
    return names.of(String(code).toLowerCase()) || code;
  } catch {
    return code;
  }
};

async function lookup(bundleIds) {
  const r = await fetch(`https://itunes.apple.com/lookup?bundleId=${bundleIds.map(encodeURIComponent).join(',')}&country=us&entity=software`, { signal: AbortSignal.timeout(15000) });
  const j = await r.json();
  return (j.results || []).filter((a) => a.bundleId);
}

async function topChartBundles(isGame) {
  await ensureSchema();
  const chart = `ios:${isGame ? 'games' : 'apps'}:TOP_GROSSING_IOS`;
  const rows = await prisma.$queryRawUnsafe(
    `SELECT appId FROM "ChartRank" WHERE chart = ? AND day = (SELECT MAX(day) FROM "ChartRank" WHERE chart = ?) ORDER BY rank LIMIT 25`,
    chart,
    chart
  );
  return rows.map((r) => String(r.appId).replace(/^ios:/, ''));
}

export async function getLocalization(bundleId) {
  const hit = cache.get(bundleId);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const [app] = await lookup([bundleId]);
  if (!app) return null;
  const isGame = String(app.primaryGenreId) === '6014' || (app.genreIds || []).includes('6014');
  const peerIds = (await topChartBundles(isGame)).filter((b) => b !== bundleId);
  const peers = peerIds.length ? await lookup(peerIds) : [];

  const mine = new Set(app.languageCodesISO2A || []);
  const counts = new Map();
  for (const p of peers) for (const c of p.languageCodesISO2A || []) counts.set(c, (counts.get(c) || 0) + 1);
  const missing = Array.from(counts, ([code, n]) => ({ code, name: languageName(code), share: peers.length ? n / peers.length : 0 }))
    .filter((l) => !mine.has(l.code) && l.share >= 0.25)
    .sort((a, b) => b.share - a.share);

  const data = {
    app: {
      title: app.trackName,
      icon: app.artworkUrl100,
      developer: app.artistName,
      path: appPath('ios', `ios:${app.bundleId}`),
      bundleId: app.bundleId,
      languages: Array.from(mine).map((code) => ({ code, name: languageName(code) })).sort((a, b) => a.name.localeCompare(b.name)),
      sizeMb: app.fileSizeBytes ? Math.round(Number(app.fileSizeBytes) / 1048576) : null,
      minOs: app.minimumOsVersion,
      devices: (app.supportedDevices || []).length,
      isGame,
    },
    peerType: isGame ? 'games' : 'apps',
    peers: peers
      .map((p) => ({ title: p.trackName, icon: p.artworkUrl100, path: appPath('ios', `ios:${p.bundleId}`), languages: (p.languageCodesISO2A || []).length }))
      .sort((a, b) => b.languages - a.languages),
    missing,
  };
  cache.set(bundleId, { at: Date.now(), data });
  return data;
}
