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

/**
 * Returns true if the playStoreId or genre string belongs to a Game category
 */
export function isGameCategory(playStoreId) {
  if (!playStoreId) return false;
  const upper = String(playStoreId).toUpperCase();
  return upper.startsWith('GAME') || GAME_CATEGORY_IDS.has(upper);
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

/**
 * Prisma Filter clause for Games vs Apps mode
 */
export function getModeFilter(mode) {
  if (mode === 'apps') {
    return { category: { NOT: { playStoreId: { startsWith: 'GAME' } } } };
  }
  return { category: { playStoreId: { startsWith: 'GAME' } } };
}

/**
 * Memory Safety Filter for Arrays of Games/Apps
 */
export function filterItemsByMode(items, mode) {
  if (!Array.isArray(items)) return [];
  const isAppMode = mode === 'apps';
  return items.filter(item => {
    if (!item) return false;
    const catId = item.category?.playStoreId || item.categoryPlayStoreId || item.genre || item.playStoreId || '';
    const isGame = isGameCategory(catId);
    return isAppMode ? !isGame : isGame;
  });
}
