// Steam: public, keyless endpoints only.
//  - ISteamChartsService/GetMostPlayedGames: top 100 games by daily peak players (with last week's rank)
//  - ISteamUserStats/GetNumberOfCurrentPlayers: players in game right now
//  - store featuredcategories: top sellers, new releases, coming soon, specials
//  - store appdetails: name, art, developer, publisher, genres, price, release date, review count
// steamSnapshot() saves it all: lists in CrawlState 'steam.lists', game details in SteamApp,
// and one row per game per day in SteamStat (the most players seen that day, and its most-played rank).
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS "SteamApp" ("appid" INTEGER NOT NULL PRIMARY KEY, "name" TEXT, "image" TEXT, "developer" TEXT, "publisher" TEXT, "genres" TEXT, "price" REAL, "isFree" INTEGER, "releaseDate" TEXT, "comingSoon" INTEGER, "reviews" INTEGER, "metacritic" INTEGER, "shortDescription" TEXT, "updatedAt" TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS "SteamStat" ("appid" INTEGER NOT NULL, "day" TEXT NOT NULL, "players" INTEGER, "rank" INTEGER, PRIMARY KEY ("appid", "day"))',
  'CREATE INDEX IF NOT EXISTS "SteamStat_day_idx" ON "SteamStat"("day")',
];
const DUE_MS = 3 * 3600 * 1000;
const DETAILS_MAX_AGE_MS = 3 * 864e5;
const UA = { 'User-Agent': 'Mozilla/5.0 (GamePulse)' };

async function getJson(url, ms = 15000) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k], k).catch(() => null);
    }
  }));
  return out;
}

const getState = async (client, key) => (await client.execute({ sql: 'SELECT value FROM "CrawlState" WHERE key = ?', args: [key] })).rows[0]?.value ?? null;
const setState = (client, key, value) =>
  client.execute({
    sql: 'INSERT INTO "CrawlState" (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt',
    args: [key, String(value), new Date().toISOString()],
  });

async function steamDue(client) {
  const at = Number((await getState(client, 'steam.at').catch(() => 0)) || 0);
  return Date.now() - at > DUE_MS;
}

async function fetchDetails(appid) {
  const j = await getJson(`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=us&l=en`);
  const d = j?.[appid]?.success ? j[appid].data : null;
  if (!d || (d.type && d.type !== 'game')) return { appid, skip: true };
  const rel = d.release_date || {};
  const parsed = rel.date && !rel.coming_soon ? new Date(rel.date) : null;
  return {
    appid,
    name: d.name,
    image: d.header_image || d.capsule_image || '',
    developer: (d.developers || []).join(', '),
    publisher: (d.publishers || []).join(', '),
    genres: (d.genres || []).map((g) => g.description).join(', '),
    price: d.is_free ? 0 : d.price_overview ? d.price_overview.initial / 100 : null,
    isFree: d.is_free ? 1 : 0,
    releaseDate: parsed && !isNaN(parsed) ? parsed.toISOString().slice(0, 10) : rel.date || null,
    comingSoon: rel.coming_soon ? 1 : 0,
    reviews: d.recommendations?.total ?? null,
    metacritic: d.metacritic?.score ?? null,
    shortDescription: String(d.short_description || '').slice(0, 500),
  };
}

async function steamSnapshot(client, { deadline = Date.now() + 40000, log = () => {} } = {}) {
  for (const s of SCHEMA) await client.execute(s);
  await setState(client, 'steam.at', Date.now()); // claim the run so parallel callers skip it

  const [most, featured] = await Promise.all([
    getJson('https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/'),
    getJson('https://store.steampowered.com/api/featuredcategories?cc=us&l=en'),
  ]);
  const ids = (items) => [...new Set((items || []).map((x) => x.id).filter(Boolean))];
  const lists = {
    at: new Date().toISOString(),
    mostPlayed: (most?.response?.ranks || []).slice(0, 100).map((r) => ({ rank: r.rank, appid: r.appid, lastWeekRank: r.last_week_rank ?? null, peak: r.peak_in_game ?? null })),
    topSellers: ids(featured.top_sellers?.items),
    newReleases: ids(featured.new_releases?.items),
    comingSoon: ids(featured.coming_soon?.items),
    specials: (featured.specials?.items || []).map((x) => ({ appid: x.id, discount: x.discount_percent || 0, price: x.final_price != null ? x.final_price / 100 : null })),
  };
  const all = [...new Set([...lists.mostPlayed.map((x) => x.appid), ...lists.topSellers, ...lists.newReleases, ...lists.comingSoon, ...lists.specials.map((x) => x.appid)])];

  // Players right now, for every game in any list (coming soon ones answer 0 / fail)
  const players = await pool(all, 12, async (appid) => {
    if (Date.now() > deadline) return null;
    const j = await getJson(`https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${appid}`, 8000);
    return j?.response?.result === 1 ? j.response.player_count : null;
  });
  const day = new Date().toISOString().slice(0, 10);
  const rankOf = new Map(lists.mostPlayed.map((x) => [x.appid, x.rank]));
  const stats = all.map((appid, i) => ({ appid, players: players[i] })).filter((x) => x.players != null);
  if (stats.length) {
    await client.batch(stats.map((s) => ({
      sql: `INSERT INTO "SteamStat" (appid, day, players, rank) VALUES (?, ?, ?, ?)
            ON CONFLICT(appid, day) DO UPDATE SET players = MAX(COALESCE("SteamStat".players, 0), excluded.players), rank = COALESCE(excluded.rank, "SteamStat".rank)`,
      args: [s.appid, day, s.players, rankOf.get(s.appid) ?? null],
    })), 'write');
  }

  // Store details for games we don't have yet or haven't refreshed lately (Steam allows ~200 calls / 5 min)
  const known = new Map();
  for (let i = 0; i < all.length; i += 200) {
    const chunk = all.slice(i, i + 200);
    const r = await client.execute({ sql: `SELECT appid, updatedAt FROM "SteamApp" WHERE appid IN (${chunk.map(() => '?').join(',')})`, args: chunk });
    r.rows.forEach((x) => known.set(Number(x.appid), Date.parse(x.updatedAt)));
  }
  const stale = all.filter((a) => !known.has(a) || Date.now() - known.get(a) > DETAILS_MAX_AGE_MS).slice(0, 90);
  const details = (await pool(stale, 5, (appid) => (Date.now() > deadline ? null : fetchDetails(appid)))).filter(Boolean);
  const now = new Date().toISOString();
  const rows = details.map((d) => d.skip
    ? { sql: 'INSERT INTO "SteamApp" (appid, name, updatedAt) VALUES (?, NULL, ?) ON CONFLICT(appid) DO UPDATE SET updatedAt = excluded.updatedAt', args: [d.appid, now] }
    : {
      sql: `INSERT INTO "SteamApp" (appid, name, image, developer, publisher, genres, price, isFree, releaseDate, comingSoon, reviews, metacritic, shortDescription, updatedAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(appid) DO UPDATE SET name = excluded.name, image = excluded.image, developer = excluded.developer, publisher = excluded.publisher,
              genres = excluded.genres, price = excluded.price, isFree = excluded.isFree, releaseDate = excluded.releaseDate, comingSoon = excluded.comingSoon,
              reviews = excluded.reviews, metacritic = excluded.metacritic, shortDescription = excluded.shortDescription, updatedAt = excluded.updatedAt`,
      args: [d.appid, d.name, d.image, d.developer, d.publisher, d.genres, d.price, d.isFree, d.releaseDate, d.comingSoon, d.reviews, d.metacritic, d.shortDescription, now],
    });
  if (rows.length) await client.batch(rows, 'write');
  await setState(client, 'steam.lists', JSON.stringify(lists));
  const res = { games: all.length, players: stats.length, details: details.length, detailsLeft: stale.length - details.length };
  log(`[Steam] ${res.games} games, players for ${res.players}, details for ${res.details}`);
  return res;
}

module.exports = { steamSnapshot, steamDue, fetchDetails, SCHEMA };
