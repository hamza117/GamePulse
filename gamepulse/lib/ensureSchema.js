import prisma from '@/lib/prisma';
import { SCHEMA as STEAM_SCHEMA } from '@/scripts/lib/steam.cjs';

// Columns added after the database was first created. Prisma selects every column it knows about,
// so they must exist before any Game query runs. SQLite/Turso has no "ADD COLUMN IF NOT EXISTS",
// so we read the table's columns and add only the missing ones. Runs once per server instance.
// Keep in sync with scripts/lib/bulkStore.cjs (the crawler runs the same check).
const GAME_COLUMNS = [
  ['realInstalls', 'BIGINT'],
  ['dailyInstalls', 'INTEGER'],
  ['dailyRatings', 'REAL'],
  ['ratingsGrowth7d', 'REAL'],
  ['metricsUpdatedAt', 'DATETIME'],
  ['estInstalls', 'BIGINT'],
  ['estMonthlyDownloads', 'INTEGER'],
  ['estMonthlyRevenue', 'INTEGER'],
];
const DEVELOPER_COLUMNS = [
  ['appCount', 'INTEGER'],
  ['bestInstalls', 'BIGINT'],
  ['firstReleasedAt', 'DATETIME'],
  ['tags', 'TEXT'],
];
const INDEXES = [
  'CREATE INDEX IF NOT EXISTS "Game_dailyInstalls_idx" ON "Game"("dailyInstalls" DESC)',
  'CREATE INDEX IF NOT EXISTS "Game_dailyRatings_idx" ON "Game"("dailyRatings" DESC)',
  'CREATE INDEX IF NOT EXISTS "Game_estMonthlyRevenue_idx" ON "Game"("estMonthlyRevenue" DESC)',
  'CREATE INDEX IF NOT EXISTS "Game_estMonthlyDownloads_idx" ON "Game"("estMonthlyDownloads" DESC)',
  'CREATE INDEX IF NOT EXISTS "Game_ratingsGrowth7d_idx" ON "Game"("ratingsGrowth7d" DESC)',
  // Case-insensitive name lookups for search ("title LIKE 'abc%'" can use these)
  'CREATE INDEX IF NOT EXISTS "Game_title_nocase_idx" ON "Game"("title" COLLATE NOCASE)',
  'CREATE INDEX IF NOT EXISTS "Developer_name_nocase_idx" ON "Developer"("name" COLLATE NOCASE)',
  // Store chart positions per day: chart key like "play:GAME_PUZZLE:TOP_FREE" or "ios:games:TOP_FREE_IOS"
  'CREATE TABLE IF NOT EXISTS "ChartRank" ("chart" TEXT NOT NULL, "day" TEXT NOT NULL, "rank" INTEGER NOT NULL, "appId" TEXT NOT NULL, PRIMARY KEY ("chart", "day", "appId"))',
  'CREATE INDEX IF NOT EXISTS "ChartRank_chart_day_rank_idx" ON "ChartRank"("chart", "day", "rank")',
  'CREATE INDEX IF NOT EXISTS "ChartRank_appId_idx" ON "ChartRank"("appId", "day")',
  // Apps that moved to another developer account (acquisitions / transfers), detected when re-saved
  'CREATE TABLE IF NOT EXISTS "AppTransfer" ("id" TEXT NOT NULL PRIMARY KEY, "appId" TEXT NOT NULL, "fromDeveloperId" TEXT NOT NULL, "toDeveloperId" TEXT NOT NULL, "detectedAt" DATETIME NOT NULL)',
  'CREATE INDEX IF NOT EXISTS "AppTransfer_detectedAt_idx" ON "AppTransfer"("detectedAt" DESC)',
  // Charts of other countries: one row per chart per day, the app keys in rank order (",a,b,c,"),
  // which keeps 20 countries' charts cheap in database writes. Key: "<store>:<category>:<list>:<country>"
  'CREATE TABLE IF NOT EXISTS "ChartList" ("chart" TEXT NOT NULL, "day" TEXT NOT NULL, "ids" TEXT NOT NULL, PRIMARY KEY ("chart", "day"))',
  'CREATE INDEX IF NOT EXISTS "ChartList_day_idx" ON "ChartList"("day")',
  // Games charting in other countries that the US store doesn't have (soft launches, regional games).
  // countries: ",ph,ca,"; firstSeen / lastSeen: YYYY-MM-DD. Once the game shows up in "Game" (US store)
  // the site lists it as gone global.
  'CREATE TABLE IF NOT EXISTS "SoftLaunch" ("appId" TEXT NOT NULL PRIMARY KEY, "store" TEXT NOT NULL, "title" TEXT, "icon" TEXT, "developer" TEXT, "genre" TEXT, "url" TEXT, "countries" TEXT NOT NULL, "bestRank" INTEGER, "releasedAt" TEXT, "firstSeen" TEXT NOT NULL, "lastSeen" TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS "SoftLaunch_lastSeen_idx" ON "SoftLaunch"("lastSeen")',
  // Steam (filled by scripts/lib/steam.cjs)
  ...STEAM_SCHEMA,
];

let ready = null;

export function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      for (const [table, columns] of [['Game', GAME_COLUMNS], ['Developer', DEVELOPER_COLUMNS]]) {
        const cols = await prisma.$queryRawUnsafe(`PRAGMA table_info("${table}")`);
        const have = new Set(cols.map((c) => c.name));
        for (const [name, type] of columns) {
          if (have.has(name)) continue;
          try {
            await prisma.$executeRawUnsafe(`ALTER TABLE "${table}" ADD COLUMN "${name}" ${type}`);
          } catch (e) {
            // Another instance may have added it at the same moment
            if (!/duplicate column/i.test(e.message)) throw e;
          }
        }
      }
      for (const sql of INDEXES) await prisma.$executeRawUnsafe(sql);
    })().catch((e) => {
      ready = null; // retry on the next request
      throw e;
    });
  }
  return ready;
}
