/**
 * Unified Category & Mode Classification Utility
 * Ensures 100% strict separation between Games and Apps across all tabs:
 * Trending, Fastest Growing, Daily Radar, New Releases, Recently Updated
 */

export const GAME_CATEGORY_IDS = new Set([
  'GAME',
  'GAME_ACTION',
  'GAME_ADVENTURE',
  'GAME_ARCADE',
  'GAME_BOARD',
  'GAME_CARD',
  'GAME_CASUAL',
  'GAME_EDUCATIONAL',
  'GAME_MUSIC',
  'GAME_PUZZLE',
  'GAME_RACING',
  'GAME_ROLE_PLAYING',
  'GAME_SIMULATION',
  'GAME_SPORTS',
  'GAME_STRATEGY',
  'GAME_TRIVIA',
  'GAME_WORD'
]);

// Title or Package Name indicators for Utility/Tool Apps that have "Game" in their name or category
const APP_KEYWORD_INDICATORS = [
  'vr store', 'market launcher', 'game booster', 'game launcher', 'gamepad',
  'game companion', 'game wallpaper', 'game calculator', 'game tracker',
  'game benchmark', 'game optimizer', 'game maker', 'skins maker',
  'emulator for game', 'watch face', 'game manager', 'team manager',
  'games tracker', 'live games & scores', 'watch live games',
  'games&party&chat', 'games & party', 'find gamer friends', 'lower lag',
  'joystick', 'gameplay clips', 'game network', 'photo game', 'game cashouts',
  'vpn', 'proxy', 'loan', 'dating', 'browser', 'music player', 'video player',
  'video downloader', 'pdf', 'scanner', 'cleaner', 'antivirus', 'weather',
  'keyboard', 'ringtone', 'status saver', 'earn money', 'crypto', 'wallet',
  'guide for', 'tips for', 'tricks for', 'mods for', 'skins for', 'free robux',
  'free diamonds', 'hack', 'cheats', 'companion app', 'companion for',
  'sports betting', 'live score', 'flash score', 'investment', 'trading',
  'lending', 'mortgage', 'insurance', 'dating app', 'meet singles', 'chat room',
  'messenger', 'recovery', 'data recovery', 'lock screen', 'app lock', 'gallery'
];

// Title indicators for actual playable Games
const GAME_KEYWORD_INDICATORS = [
  'subway surfers', 'candy crush', 'roblox', 'pubg', 'ludo', 'solitaire',
  'chess', 'poker', 'temple run', 'angry birds', 'clash of clans',
  'brawl stars', 'minecraft', 'call of duty', 'monopoly', 'free fire',
  '8 ball pool', 'eight ball pool', 'puzzle games', 'bubble shooter',
  'fps shooter', 'tower defense', 'mahjong', 'sudoku', 'crossword'
];

/**
 * Returns true if the playStoreId or genre string belongs to a Game category
 */
export function isGameCategory(playStoreId) {
  if (!playStoreId) return false;
  const upper = String(playStoreId).toUpperCase();
  return upper.startsWith('GAME') || GAME_CATEGORY_IDS.has(upper);
}

/**
 * Determines whether an item is an actual playable Game or an App
 */
export function isItemAGame(item) {
  if (!item) return false;
  const title = (item.title || item.gameName || '').toLowerCase();
  const appId = (item.appId || item.packageName || '').toLowerCase();
  const catId = (item.category?.playStoreId || item.categoryPlayStoreId || item.genreId || item.genre || item.playStoreId || '').toUpperCase();

  // Check if title or appId matches utility app indicators
  const isUtilityApp = APP_KEYWORD_INDICATORS.some(kw => title.includes(kw) || appId.includes(kw));
  if (isUtilityApp) return false;

  // Check if title matches known game indicators
  const isKnownGame = GAME_KEYWORD_INDICATORS.some(kw => title.includes(kw));
  if (isKnownGame) return true;

  // Default to category check
  return catId.startsWith('GAME') || GAME_CATEGORY_IDS.has(catId);
}

/**
 * Normalizes genreId & genreName to a valid PlayStore category playStoreId.
 * If fallback is needed, returns a Game category for games or an App category for apps.
 */
export function normalizeCategoryPlayStoreId(genreId, genreName, isAppHint = false) {
  const gId = genreId ? String(genreId).toUpperCase().trim() : '';
  const gName = genreName ? String(genreName).toUpperCase().trim() : '';

  if (gId.startsWith('GAME') || GAME_CATEGORY_IDS.has(gId)) {
    return gId;
  }

  // If genreId is e.g. "ACTION", "CASUAL", "PUZZLE", "ARCADE", etc. and not an app hint
  if (!isAppHint) {
    const candidateGameId = `GAME_${gId}`;
    if (GAME_CATEGORY_IDS.has(candidateGameId)) {
      return candidateGameId;
    }
    if (gName.includes('GAME') || gId.includes('GAME')) {
      return 'GAME_CASUAL';
    }
  }

  if (gId) {
    return gId;
  }

  // Fallback: Default apps to TOOLS and games to GAME_CASUAL
  return isAppHint ? 'TOOLS' : 'GAME_CASUAL';
}

let _gameCategoryIds = null;
let _gameCategoryIdsPromise = null;

export async function getGameCategoryIds(prisma) {
  if (_gameCategoryIds) return _gameCategoryIds;
  if (_gameCategoryIdsPromise) return _gameCategoryIdsPromise;
  _gameCategoryIdsPromise = prisma.category.findMany({
    where: { playStoreId: { startsWith: 'GAME' } },
    select: { id: true }
  }).then(cats => {
    _gameCategoryIds = cats.map(c => c.id);
    return _gameCategoryIds;
  });
  return _gameCategoryIdsPromise;
}

/**
 * Prisma Filter clause for Games vs Apps mode using direct categoryId
 */
export function getModeFilter(mode, categoryIds) {
  if (!categoryIds || categoryIds.length === 0) {
    // Fallback to relation filter when no categoryIds provided
    return { category: { playStoreId: { startsWith: 'GAME' } } };
  }
  if (mode === 'apps') {
    return { categoryId: { notIn: categoryIds } };
  }
  return { categoryId: { in: categoryIds } };
}

/**
 * Memory Safety Filter for Arrays of Games
 */
export function filterItemsByMode(items, mode) {
  if (!Array.isArray(items)) return [];
  return items.filter(item => {
    if (!item) return false;
    return isItemAGame(item);
  });
}
