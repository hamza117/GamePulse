import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { classify } from '@/lib/homeData';
import { iosKey, bareAppId, appPath, developerPath } from '@/lib/appKey';

// Global search: app name, package / bundle ID, a Google Play or App Store link, or a developer name.
// Name search reads the case-insensitive title index (prefix match) first; a "contains" match, which
// scans the table, only runs when the prefix finds almost nothing.

const like = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);
const APP_COLS = `g.appId, g.title, g.icon, g.score, g.ratingCount, g.realInstalls, g.installs, g.estInstalls, c.playStoreId, d.name AS developer`;
const APP_FROM = `FROM "Game" g JOIN "Category" c ON c.id = g.categoryId JOIN "Developer" d ON d.id = g.developerId`;

function toApp(r) {
  const { store, isGame } = classify(r.playStoreId);
  const installs = store === 'ios' ? Number(r.estInstalls || 0) : Number(r.realInstalls || r.installs || 0);
  return {
    type: 'app',
    key: `${store}:${bareAppId(r.appId)}`,
    path: appPath(store, r.appId),
    store,
    isGame,
    title: r.title,
    icon: r.icon || '/logo.svg',
    developer: r.developer,
    ratings: Number(r.ratingCount || 0),
    installs,
    installsEstimated: store === 'ios',
    score: Number(r.score || 0),
  };
}

// App Store link -> bundle ID (Apple's links carry the numeric track ID)
async function bundleIdFromAppleId(trackId) {
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${trackId}&country=us`, { signal: AbortSignal.timeout(4000) });
    const json = await res.json();
    return json.results?.[0]?.bundleId || null;
  } catch {
    return null;
  }
}

async function appsByKeys(keys) {
  if (!keys.length) return [];
  const rows = await prisma.$queryRawUnsafe(
    `SELECT ${APP_COLS} ${APP_FROM} WHERE g.deletedAt IS NULL AND g.appId IN (${keys.map(() => '?').join(',')})`,
    ...keys
  );
  return rows.map(toApp);
}

export async function search(rawQuery) {
  const q = String(rawQuery || '').trim().slice(0, 200);
  if (q.length < 2) return { query: q, apps: [], developers: [] };
  await ensureSchema();

  // A store link or an ID: look it up directly
  const play = q.match(/play\.google\.com\/store\/apps\/details\?(?:.*&)?id=([\w.]+)/i);
  const apple = q.match(/apps\.apple\.com\/.*\/id(\d+)/i) || q.match(/^id(\d{6,})$/i);
  if (play) return { query: q, apps: await appsByKeys([play[1]]), developers: [] };
  if (apple) {
    const bundle = await bundleIdFromAppleId(apple[1]);
    return { query: q, apps: bundle ? await appsByKeys([iosKey(bundle)]) : [], developers: [] };
  }
  const looksLikeId = /^[\w-]+(\.[\w-]+)+$/.test(q);
  const exact = looksLikeId ? await appsByKeys([q, iosKey(q)]) : [];

  const prefix = await prisma.$queryRawUnsafe(
    // unary + keeps SQLite on the title index instead of the deletedAt index (which reads every app)
    `SELECT ${APP_COLS} ${APP_FROM} WHERE +g.deletedAt IS NULL AND g.title LIKE ? ESCAPE '\\' LIMIT 120`,
    like(q) + '%'
  );
  let rows = prefix;
  if (prefix.length < 3 && q.length >= 3) {
    const contains = await prisma.$queryRawUnsafe(
      `SELECT ${APP_COLS} ${APP_FROM} WHERE g.deletedAt IS NULL AND g.title LIKE ? ESCAPE '\\' LIMIT 40`,
      '%' + like(q) + '%'
    );
    rows = [...prefix, ...contains];
  }
  const seen = new Set(exact.map((a) => a.key));
  const apps = [
    ...exact,
    ...rows
      .map(toApp)
      .filter((a) => !seen.has(a.key) && seen.add(a.key))
      .sort((a, b) => b.ratings - a.ratings),
  ].slice(0, 10);

  const devRows = await prisma.$queryRawUnsafe(
    `SELECT id, name, appCount, bestInstalls FROM "Developer" WHERE name LIKE ? ESCAPE '\\' AND (appCount IS NULL OR appCount > 0) LIMIT 60`,
    like(q) + '%'
  );
  const developers = devRows
    .map((d) => ({ type: 'developer', key: `dev:${d.id}`, path: developerPath(d.id), name: d.name, appCount: Number(d.appCount || 0), bestInstalls: Number(d.bestInstalls || 0) }))
    .sort((a, b) => b.bestInstalls - a.bestInstalls || b.appCount - a.appCount)
    .slice(0, 5);

  return { query: q, apps, developers };
}
