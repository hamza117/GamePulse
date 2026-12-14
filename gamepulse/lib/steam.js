import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { createBulkStore } from '@/scripts/lib/bulkStore.cjs';
import { steamSnapshot, steamDue, fetchDetails } from '@/scripts/lib/steam.cjs';

// Steam pages read what scripts/lib/steam.cjs saved (the 5-minute cron refreshes it every 3 hours).
// If nothing was saved yet, or it is very old, the page takes a snapshot itself.
export const TABS = {
  played: 'Most played',
  sellers: 'Top sellers',
  new: 'New releases',
  upcoming: 'Coming soon',
  specials: 'On sale',
};
// Rough sales from review counts ("Boxleiter" method: about 30 sales per review). Paid games only.
export const SALES_PER_REVIEW = 30;

async function readLists() {
  const r = await prisma.$queryRawUnsafe(`SELECT value FROM "CrawlState" WHERE key = 'steam.lists'`);
  return r[0]?.value ? JSON.parse(r[0].value) : null;
}

async function snapshotNow() {
  const store = createBulkStore();
  try {
    if (await steamDue(store.client)) await steamSnapshot(store.client, { deadline: Date.now() + 25000 });
  } finally {
    store.close();
  }
}

const num = (v) => (v == null ? null : Number(v));
const toGame = (r) => ({
  appid: Number(r.appid),
  name: r.name,
  image: r.image,
  developer: r.developer,
  publisher: r.publisher,
  genres: r.genres ? String(r.genres).split(', ') : [],
  price: num(r.price),
  isFree: !!Number(r.isFree),
  releaseDate: r.releaseDate,
  comingSoon: !!Number(r.comingSoon),
  reviews: num(r.reviews),
  metacritic: num(r.metacritic),
  shortDescription: r.shortDescription,
  players: num(r.players),
  players7: num(r.players7),
  estSales: r.price > 0 && r.reviews ? Number(r.reviews) * SALES_PER_REVIEW : null,
  estGross: r.price > 0 && r.reviews ? Number(r.reviews) * SALES_PER_REVIEW * Number(r.price) : null,
});

export async function getSteamList(tab) {
  await ensureSchema();
  let lists = await readLists();
  if (!lists || Date.now() - Date.parse(lists.at) > 12 * 3600 * 1000) {
    await snapshotNow().catch(() => {});
    lists = await readLists();
  }
  if (!lists) return { at: null, rows: [] };
  const order =
    tab === 'sellers' ? lists.topSellers.map((appid) => ({ appid }))
      : tab === 'new' ? lists.newReleases.map((appid) => ({ appid }))
        : tab === 'upcoming' ? lists.comingSoon.map((appid) => ({ appid }))
          : tab === 'specials' ? lists.specials
            : lists.mostPlayed;
  const ids = order.map((x) => Number(x.appid));
  if (!ids.length) return { at: lists.at, rows: [] };
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const rows = await prisma.$queryRawUnsafe(
    `SELECT a.*,
       (SELECT players FROM "SteamStat" s WHERE s.appid = a.appid ORDER BY day DESC LIMIT 1) AS players,
       (SELECT players FROM "SteamStat" s WHERE s.appid = a.appid AND day <= ? ORDER BY day DESC LIMIT 1) AS players7
     FROM "SteamApp" a WHERE a.appid IN (${ids.join(',')}) AND a.name IS NOT NULL`,
    weekAgo
  );
  const byId = new Map(rows.map((r) => [Number(r.appid), toGame(r)]));
  return {
    at: lists.at,
    rows: order
      .map((x, i) => {
        const g = byId.get(Number(x.appid));
        return g ? { ...g, position: x.rank || i + 1, lastWeekRank: x.lastWeekRank ?? null, peak: x.peak ?? null, discount: x.discount ?? null, salePrice: x.price ?? null } : null;
      })
      .filter(Boolean),
  };
}

export async function getSteamGame(appid) {
  await ensureSchema();
  const id = Number(appid);
  if (!Number.isInteger(id) || id <= 0) return null;
  const [rows, history, live] = await Promise.all([
    prisma.$queryRawUnsafe(`SELECT * FROM "SteamApp" WHERE appid = ? AND name IS NOT NULL`, id),
    prisma.$queryRawUnsafe(`SELECT day, players, rank FROM "SteamStat" WHERE appid = ? ORDER BY day DESC LIMIT 120`, id),
    fetch(`https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${id}`, { signal: AbortSignal.timeout(8000) })
      .then((r) => r.json())
      .then((j) => (j?.response?.result === 1 ? j.response.player_count : null))
      .catch(() => null),
  ]);
  let row = rows[0];
  if (!row) {
    const d = await fetchDetails(id).catch(() => null);
    if (!d || d.skip) return null;
    row = d;
  }
  const g = toGame({ ...row, players: live });
  return {
    ...g,
    history: history.map((h) => ({ day: h.day, players: num(h.players), rank: num(h.rank) })).reverse(),
    peak: history.length ? Math.max(...history.map((h) => Number(h.players) || 0)) : null,
  };
}
