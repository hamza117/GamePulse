// Game-focused discovery. GamePulse is about games, but the stores' "every app" sources (Apple's
// new-app sitemap, Google's Play sitemap) are about 80% non-games. These lanes only look where games are:
//
// App Store
//   - Search, games only (genreId=6014): up to 200 games per keyword, full records, no lookup needed.
//   - Genre charts: top free / paid / grossing for every game genre (Puzzle, Action, ...) in many
//     countries, 100 each. US charts are also saved as Top Charts ("ios:GAME_PUZZLE:TOP_FREE_IOS").
//   - Developers: every game by developers whose games we already know.
// Google Play
//   - Game charts of every game category in many countries (the US ones are already crawled).
// Other countries' charts are saved in ChartList (one row per chart per day) for Top Charts by country.
//   - Search with game keywords, and similar games / developer pages of the games we know.
//
// Each lane keeps a cursor in CrawlState ("games.ios", "games.play") and continues next run.
const gplay = require('google-play-scraper').default || require('google-play-scraper');
const { pool, sleep, fetchWithRetry, savePlayDetails, iosRecord } = require('./discovery.cjs');

const GAME_KEYWORDS = [
  'puzzle', 'match 3', 'merge', 'idle', 'tycoon', 'simulator', 'runner', 'word', 'block puzzle', 'sort puzzle',
  'arcade', 'rpg', 'strategy', 'casual', 'hyper casual', 'shooter', 'fps', 'battle royale', 'moba', 'racing',
  'car', 'drift', 'parking', 'truck', 'bike', 'football', 'soccer', 'basketball', 'cricket', 'golf', 'tennis',
  'baseball', 'boxing', 'wrestling', 'fighting', 'ninja', 'zombie', 'survival', 'horror', 'escape room',
  'hidden object', 'mystery', 'detective', 'adventure', 'platformer', 'roguelike', 'dungeon', 'card game',
  'solitaire', 'poker', 'slots', 'casino', 'bingo', 'mahjong', 'chess', 'checkers', 'sudoku', 'crossword',
  'word search', 'trivia', 'quiz', 'jigsaw', 'coloring', 'color by number', 'drawing', 'tower defense',
  'city builder', 'farm', 'cooking', 'restaurant', 'cafe', 'hotel', 'makeover', 'home design', 'decorate',
  'dress up', 'fashion', 'makeup', 'hair salon', 'pet', 'dog', 'cat', 'horse', 'dinosaur', 'dragon', 'monster',
  'anime', 'gacha', 'idle rpg', 'auto battler', 'card battler', 'deck building', 'tactics', 'war', 'army',
  'tank', 'plane', 'flight', 'space', 'sci-fi', 'pirate', 'medieval', 'kingdom', 'empire', 'civilization',
  'mmorpg', 'open world', 'sandbox', 'craft', 'block craft', 'pixel', 'retro', 'music game', 'rhythm',
  'piano', 'dance', 'bubble shooter', 'brick breaker', 'snake', 'io game', 'stack', 'knife', 'archery',
  'sniper', 'gun', 'hunting', 'fishing', 'ball', 'physics', 'draw line', 'brain teaser', 'logic',
  'tile match', 'triple match', 'screw puzzle', 'nuts and bolts', 'water sort', 'ball sort', 'hexa',
  'bus jam', 'traffic', 'parking jam', 'car sort', 'goods sort', 'jam', 'knit', 'yarn', 'wool', 'pin pull',
  'satisfying', 'asmr', 'relaxing', 'cleaning', 'organize', 'life simulator', 'school', 'police', 'prison',
  'mafia', 'gangster', 'heist', 'robot', 'mech', 'superhero', 'stickman', 'ragdoll', 'obby', 'parkour',
  'multiplayer', 'party game', 'kids game', 'toddler', 'learning game', 'math game', 'spelling', 'family game',
  'board game', 'ludo', 'dominoes', 'uno', 'spades', 'hearts', 'rummy', 'blackjack', 'roulette', 'lottery',
  'scratch', 'coin', 'merge dragons', 'match factory', 'royal match', 'candy', 'fruit', 'jewel', 'gem',
  'hero', 'legend', 'clash', 'arena', 'pvp', 'battle', 'guild', 'raid', 'idle clicker', 'clicker', 'incremental',
  'story game', 'choices', 'visual novel', 'romance', 'otome', 'dating sim', 'interactive story',
];

// App Store game genre IDs (feeds 7007 Dice and 7008 Educational are empty)
const IOS_GENRE_FEEDS = {
  6014: 'games',
  7001: 'ACTION', 7002: 'ADVENTURE', 7003: 'CASUAL', 7004: 'BOARD', 7005: 'CARD', 7006: 'CASINO', 7009: 'FAMILY',
  7011: 'MUSIC', 7012: 'PUZZLE', 7013: 'RACING', 7014: 'ROLE_PLAYING', 7015: 'SIMULATION', 7016: 'SPORTS',
  7017: 'STRATEGY', 7018: 'TRIVIA', 7019: 'WORD',
};
const IOS_LISTS = { topfreeapplications: 'TOP_FREE_IOS', toppaidapplications: 'TOP_PAID_IOS', topgrossingapplications: 'TOP_GROSSING_IOS' };
// US first: its charts are saved as Top Charts. The rest find games popular elsewhere that are also in the US store.
const COUNTRIES = ['us', 'gb', 'ca', 'au', 'de', 'fr', 'jp', 'kr', 'br', 'mx', 'in', 'it', 'es', 'tr', 'id', 'ph', 'th', 'vn', 'sa', 'nl'];
const IOS_FEEDS = COUNTRIES.flatMap((country) =>
  Object.keys(IOS_GENRE_FEEDS).flatMap((genre) => Object.keys(IOS_LISTS).map((list) => ({ country, genre, list })))
);

const PLAY_GAME_CATEGORIES = Object.values(gplay.category).filter((c) => /^GAME/.test(c));
const PLAY_FEEDS = COUNTRIES.filter((c) => c !== 'us').flatMap((country) =>
  PLAY_GAME_CATEGORIES.flatMap((category) => [gplay.collection.TOP_FREE, gplay.collection.GROSSING].map((collection) => ({ country, category, collection })))
);

const isIosGame = (a) => String(a.primaryGenreId) === '6014' || (a.genreIds || []).includes('6014');

async function readState(store, key) {
  try {
    return JSON.parse((await store.getState(key)) || '{}');
  } catch {
    return {};
  }
}

// Apple allows roughly 20 calls a minute per IP and shares that with the other iOS lanes, so this
// lane makes one call at a time with a pause in between.
async function appleJson(url) {
  const text = await fetchWithRetry(url);
  return JSON.parse(text);
}

async function crawlIosGames(store, { deadline = Infinity, pauseMs = 3500, log = console.log } = {}) {
  const state = await readState(store, 'games.ios');
  const res = { searches: 0, feeds: 0, developers: 0, found: 0, saved: 0, changed: 0, errors: 0 };
  const saveRecords = async (apps) => {
    const records = apps.filter((a) => a && a.wrapperType === 'software' && a.trackName && isIosGame(a)).map(iosRecord);
    res.found += records.length;
    const r = await store.upsertApps(records);
    res.saved += r.saved;
    res.changed += r.changed;
  };
  const step = async (fn) => {
    try {
      await fn();
    } catch (e) {
      res.errors++;
      if (res.errors <= 3) log(`[iOS games] ${e.message}`);
    }
    await sleep(pauseMs);
  };
  const timeLeft = () => Date.now() < deadline && res.errors < 15;

  // Round-robin until the deadline: one genre chart, one games search, one developer
  let kw = Number(state.kw || 0);
  let feed = Number(state.feed || 0);
  let dev = Number(state.dev || 0);
  let devList = null;
  while (timeLeft()) {
    // Genre chart (one RSS call + one lookup)
    await step(async () => {
      const f = IOS_FEEDS[feed % IOS_FEEDS.length];
      feed++;
      const j = await appleJson(`https://itunes.apple.com/${f.country}/rss/${f.list}/limit=100/genre=${f.genre}/json`);
      const entries = (j.feed && j.feed.entry) || [];
      const ids = entries.map((e) => e.id && e.id.attributes && e.id.attributes['im:id']).filter(Boolean);
      if (!ids.length) return;
      await sleep(pauseMs);
      const l = await appleJson(`https://itunes.apple.com/lookup?id=${ids.join(',')}&country=us&entity=software`);
      await saveRecords(l.results || []);
      // Charting abroad but not in the US store: soft launch (or a regional game)
      if (f.country !== 'us') {
        const inUs = new Set((l.results || []).map((a) => String(a.trackId)));
        const g = IOS_GENRE_FEEDS[f.genre];
        const missing = entries
          .map((e, i) => ({ e, rank: i + 1, id: e.id.attributes['im:id'], bundle: e.id.attributes['im:bundleId'] }))
          .filter((x) => x.id && x.bundle && !inUs.has(String(x.id)))
          .map(({ e, rank, id, bundle }) => ({
            appId: `ios:${bundle}`,
            store: 'ios',
            title: e['im:name'] && e['im:name'].label,
            icon: ((e['im:image'] || []).slice(-1)[0] || {}).label,
            developer: e['im:artist'] && e['im:artist'].label,
            genre: g === 'games' ? 'Games' : g.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()),
            url: `https://apps.apple.com/${f.country}/app/id${id}`,
            releasedAt: e['im:releaseDate'] && e['im:releaseDate'].label ? String(e['im:releaseDate'].label).slice(0, 10) : null,
            country: f.country,
            rank,
          }));
        await store.saveSoftLaunch(missing).catch((err) => log(`[iOS games] soft launches not saved: ${err.message}`));
      }
      const bundles = entries.map((e) => e.id.attributes['im:bundleId']).filter(Boolean).map((b) => `ios:${b}`);
      const g = IOS_GENRE_FEEDS[f.genre];
      const key = `ios:${g === 'games' ? 'games' : `GAME_${g}`}:${IOS_LISTS[f.list]}`;
      if (f.country === 'us') await store.saveChartRanks(key, bundles).catch(() => {});
      else await store.saveChartList(`${key}:${f.country}`, bundles).catch(() => {});
      res.feeds++;
    });
    if (!timeLeft()) break;
    // Games-only search
    await step(async () => {
      const term = GAME_KEYWORDS[kw % GAME_KEYWORDS.length];
      kw++;
      const j = await appleJson(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=software&genreId=6014&limit=200&country=us`);
      await saveRecords(j.results || []);
      res.searches++;
    });
    if (!timeLeft()) break;
    // Every game of a developer we know (biggest game developers first)
    await step(async () => {
      if (!devList) {
        const rs = await store.client.execute(`
          SELECT d.name, SUM(g.ratingCount) AS r FROM "Game" g
          JOIN "Category" c ON c.id = g.categoryId JOIN "Developer" d ON d.id = g.developerId
          WHERE substr(c.playStoreId, 1, 8) = 'IOS_GAME' AND g.deletedAt IS NULL AND g.ratingCount > 0
          GROUP BY d.id ORDER BY r DESC LIMIT 3000`);
        devList = rs.rows.map((r) => String(r.name));
      }
      if (!devList.length) return;
      const name = devList[dev % devList.length];
      dev++;
      const j = await appleJson(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&attribute=softwareDeveloper&entity=software&limit=200&country=us`);
      await saveRecords(j.results || []);
      res.developers++;
    });
  }
  await store.setState('games.ios', JSON.stringify({ kw: kw % GAME_KEYWORDS.length, feed: feed % IOS_FEEDS.length, dev }));
  return res;
}

async function crawlPlayGames(store, { deadline = Infinity, concurrency = 12, log = console.log } = {}) {
  const state = await readState(store, 'games.play');
  const res = { charts: 0, searches: 0, seeds: 0, candidates: 0, known: 0, saved: 0, notFound: 0, errors: 0 };
  const save = async (ids) => {
    const r = await savePlayDetails(store, ids, { concurrency, deadline });
    res.candidates += ids.length;
    for (const k of ['known', 'saved', 'notFound', 'errors']) res[k] += r[k];
    return r;
  };
  let chart = Number(state.chart || 0);
  let kw = Number(state.kw || 0);
  let seed = Number(state.seed || 0);
  let seeds = null;
  while (Date.now() < deadline) {
    // Game charts in other countries: 3 at a time
    const feeds = Array.from({ length: 3 }, (_, i) => PLAY_FEEDS[(chart + i) % PLAY_FEEDS.length]);
    chart += feeds.length;
    const lists = await pool(feeds, 3, (f) => gplay.list({ ...f, num: 200 }).catch(() => []));
    const listed = await save(lists.flat().filter(Boolean).map((a) => a.appId).filter(Boolean));
    // Charting abroad but not in the US store (details 404 in the US): soft launch or regional game.
    // Only when the save step got through every app, so an unfinished run doesn't look like 404s.
    if (listed.complete && listed.notFound > 0) {
      const known = await store.existingAppIds(lists.flat().filter(Boolean).map((a) => a.appId).filter(Boolean));
      const missing = [];
      feeds.forEach((f, i) =>
        (lists[i] || []).forEach((a, k) => {
          if (a && a.appId && !known.has(a.appId))
            missing.push({ appId: a.appId, store: 'android', title: a.title, icon: a.icon, developer: a.developer,
              genre: f.category.replace(/^GAME_?/, '').replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase()) || 'Games',
              url: `https://play.google.com/store/apps/details?id=${a.appId}&gl=${f.country.toUpperCase()}`, country: f.country, rank: k + 1 });
        })
      );
      await store.saveSoftLaunch(missing).catch((err) => log(`[Play games] soft launches not saved: ${err.message}`));
    }
    for (let i = 0; i < feeds.length; i++) {
      const ids = (lists[i] || []).map((a) => a && a.appId).filter(Boolean);
      if (ids.length) await store.saveChartList(`play:${feeds[i].category}:${feeds[i].collection}:${feeds[i].country}`, ids).catch(() => {});
    }
    res.charts += feeds.length;
    if (Date.now() > deadline) break;

    // Game keywords: 4 searches (about 30 results each)
    const terms = Array.from({ length: 4 }, (_, i) => `${GAME_KEYWORDS[(kw + i) % GAME_KEYWORDS.length]} game`);
    kw += terms.length;
    const found = await pool(terms, 4, (term) => gplay.search({ term, num: 100, country: 'us' }).catch(() => []));
    await save(found.flat().filter(Boolean).map((a) => a.appId).filter(Boolean));
    res.searches += terms.length;
    if (Date.now() > deadline) break;

    // Similar games and developer pages of known games, most popular first
    if (!seeds) {
      const rs = await store.client.execute(`
        SELECT g.appId, d.name AS developer FROM "Game" g
        JOIN "Category" c ON c.id = g.categoryId JOIN "Developer" d ON d.id = g.developerId
        WHERE c.playStoreId LIKE 'GAME%' AND g.deletedAt IS NULL
        ORDER BY g.ratingCount DESC LIMIT 5000`);
      seeds = rs.rows;
    }
    if (seeds.length) {
      const picked = Array.from({ length: 4 }, (_, i) => seeds[(seed + i) % seeds.length]);
      seed += picked.length;
      const more = await pool(picked, 4, async (s) => [
        ...(await gplay.similar({ appId: s.appId, country: 'us' }).catch(() => [])),
        ...(await gplay.developer({ devId: s.developer, num: 100, country: 'us' }).catch(() => [])),
      ]);
      await save(more.flat().filter(Boolean).map((a) => a.appId).filter(Boolean));
      res.seeds += picked.length;
    }
  }
  await store.setState('games.play', JSON.stringify({ chart: chart % PLAY_FEEDS.length, kw: kw % GAME_KEYWORDS.length, seed }));
  return res;
}

module.exports = { crawlIosGames, crawlPlayGames, GAME_KEYWORDS, IOS_FEEDS, PLAY_FEEDS };
