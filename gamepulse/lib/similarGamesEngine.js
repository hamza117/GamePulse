const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

function getPrismaInstance(customPrisma) {
  if (customPrisma) return customPrisma;
  if (global.prisma) return global.prisma;
  const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL || 'file:gamepulse.db' });
  return new PrismaClient({ adapter });
}

/**
 * Compares two games across 11 feature dimensions and computes Similarity Score (0 - 100%) with explanations
 */
function calculateGameSimilarity(gameA, gameB) {
  if (!gameA || !gameB || gameA.id === gameB.id) {
    return { similarityScore: 0, reasons: [] };
  }

  let totalScore = 0;
  const reasons = [];

  const aiA = gameA.aiAnalysis || {};
  const aiB = gameB.aiAnalysis || {};

  // 1. Genre Match (Weight: 20%)
  const genreA = aiA.genre || gameA.category?.name || 'Casual';
  const genreB = aiB.genre || gameB.category?.name || 'Casual';
  if (genreA && genreB && genreA.toLowerCase() === genreB.toLowerCase()) {
    totalScore += 20;
    reasons.push(`Same Genre (${genreA})`);
  }

  // 2. Subgenre Match (Weight: 15%)
  if (aiA.subGenre && aiB.subGenre && aiA.subGenre.toLowerCase() === aiB.subGenre.toLowerCase()) {
    totalScore += 15;
    reasons.push(`Matching Subgenre (${aiA.subGenre})`);
  }

  // 3. Core Gameplay / Mechanics (Weight: 15%)
  if (aiA.mechanics && aiB.mechanics) {
    const mechsA = new Set(aiA.mechanics.toLowerCase().split(/[\s,]+/));
    const mechsB = new Set(aiB.mechanics.toLowerCase().split(/[\s,]+/));
    const commonMechs = [...mechsA].filter(m => mechsB.has(m) && m.length > 3);
    if (commonMechs.length > 0) {
      const matchScore = Math.min(15, commonMechs.length * 5);
      totalScore += matchScore;
      reasons.push(`Shared Core Mechanics (${commonMechs.slice(0, 2).join(', ')})`);
    }
  }

  // 4. Art Style Match (Weight: 10%)
  if (aiA.artStyle && aiB.artStyle && aiA.artStyle.toLowerCase() === aiB.artStyle.toLowerCase()) {
    totalScore += 10;
    reasons.push(`Identical Art Style (${aiA.artStyle})`);
  }

  // 5. Tags / Keywords Overlap (Weight: 10%)
  if (aiA.keywords && aiB.keywords) {
    const tagsA = new Set(aiA.keywords.toLowerCase().split(/[\s,]+/));
    const tagsB = new Set(aiB.keywords.toLowerCase().split(/[\s,]+/));
    const commonTags = [...tagsA].filter(t => tagsB.has(t) && t.length > 3);
    if (commonTags.length > 0) {
      const tagScore = Math.min(10, commonTags.length * 2.5);
      totalScore += tagScore;
      reasons.push(`Matching Gameplay Tags (${commonTags.slice(0, 3).join(', ')})`);
    }
  }

  // 6. Monetization (Ads, IAP) (Weight: 10%)
  if (aiA.monetization && aiB.monetization && aiA.monetization.toLowerCase() === aiB.monetization.toLowerCase()) {
    totalScore += 10;
    reasons.push(`Matching Monetization (${aiA.monetization})`);
  }

  // 7. Developer Match (Weight: 10%)
  if (gameA.developerId && gameB.developerId && gameA.developerId === gameB.developerId) {
    totalScore += 10;
    reasons.push(`Same Developer`);
  }

  // 8. Player Audience Match (Weight: 4%)
  if (aiA.targetAudience && aiB.targetAudience && aiA.targetAudience.toLowerCase() === aiB.targetAudience.toLowerCase()) {
    totalScore += 4;
    reasons.push(`Target Audience (${aiA.targetAudience})`);
  }

  // 9. Session Length Match (Weight: 3%)
  if (aiA.sessionLength && aiB.sessionLength && aiA.sessionLength.toLowerCase() === aiB.sessionLength.toLowerCase()) {
    totalScore += 3;
    reasons.push(`Session Length (${aiA.sessionLength})`);
  }

  // 10. Difficulty Match (Weight: 3%)
  if (aiA.difficulty && aiB.difficulty && aiA.difficulty.toLowerCase() === aiB.difficulty.toLowerCase()) {
    totalScore += 3;
    reasons.push(`Difficulty Level (${aiA.difficulty})`);
  }

  // 11. Camera Type / Controls Alignment (Auxiliary 5%)
  if (aiA.cameraType && aiB.cameraType && aiA.cameraType.toLowerCase() === aiB.cameraType.toLowerCase()) {
    totalScore += 5;
    reasons.push(`Camera Perspective (${aiA.cameraType})`);
  }

  // Normalized final similarity score between 0 and 100%
  const similarityScore = Math.min(100, Math.max(15, Math.round(totalScore)));

  return {
    similarityScore,
    reasons,
    reason: reasons.join(' • ')
  };
}

/**
 * Computes and returns the top 20 non-duplicate similar games for a given game ID
 */
async function getTopSimilarGames(gameId, limit = 20, customPrismaClient = null) {
  const prisma = getPrismaInstance(customPrismaClient);

  // Fetch source game
  const sourceGame = await prisma.game.findFirst({
    where: { OR: [{ id: gameId }, { appId: gameId }] },
    include: {
      category: true,
      aiAnalysis: true,
      developer: true
    }
  });

  if (!sourceGame) {
    return [];
  }

  // Fetch candidate games in same/adjacent categories
  const candidateGames = await prisma.game.findMany({
    where: {
      id: { not: sourceGame.id },
      appId: { not: sourceGame.appId },
      deletedAt: null
    },
    include: {
      category: true,
      aiAnalysis: true,
      developer: true
    },
    take: 200
  });

  // Calculate similarity score for every candidate
  const scoredCandidates = candidateGames.map(candidate => {
    const sim = calculateGameSimilarity(sourceGame, candidate);
    return {
      targetGame: candidate,
      similarityScore: sim.similarityScore,
      reasons: sim.reasons,
      reason: sim.reason
    };
  });

  // Sort by similarity score descending
  scoredCandidates.sort((a, b) => b.similarityScore - a.similarityScore);

  // Deduplicate strictly by target game ID & appId
  const uniqueRecommendations = [];
  const seenIds = new Set();
  seenIds.add(sourceGame.id);
  seenIds.add(sourceGame.appId);

  for (const item of scoredCandidates) {
    const tId = item.targetGame.id;
    const tAppId = item.targetGame.appId;
    if (!seenIds.has(tId) && !seenIds.has(tAppId)) {
      seenIds.add(tId);
      seenIds.add(tAppId);
      uniqueRecommendations.push(item);
    }
    if (uniqueRecommendations.length >= limit) break;
  }

  // Persist top recommendations into SimilarGame table
  for (const rec of uniqueRecommendations) {
    try {
      await prisma.similarGame.upsert({
        where: {
          sourceGameId_targetGameId: {
            sourceGameId: sourceGame.id,
            targetGameId: rec.targetGame.id
          }
        },
        update: {
          similarityScore: rec.similarityScore,
          reason: rec.reason,
          reasonsJson: JSON.stringify(rec.reasons)
        },
        create: {
          sourceGameId: sourceGame.id,
          targetGameId: rec.targetGame.id,
          similarityScore: rec.similarityScore,
          reason: rec.reason,
          reasonsJson: JSON.stringify(rec.reasons)
        }
      });
    } catch (err) {
      // ignore constraint race conditions
    }
  }

  return uniqueRecommendations.map(r => ({
    id: r.targetGame.id,
    appId: r.targetGame.appId,
    title: r.targetGame.title,
    icon: r.targetGame.icon,
    developer: r.targetGame.developer?.name || 'Unknown',
    category: r.targetGame.category?.name || 'Casual',
    installs: r.targetGame.installs,
    score: r.targetGame.score,
    similarityScore: r.similarityScore,
    reasons: r.reasons,
    reason: r.reason
  }));
}

/**
 * Batch generates recommendations across all games in the database
 */
async function batchGenerateSimilarGames(limit = 20, customPrismaClient = null) {
  const prisma = getPrismaInstance(customPrismaClient);
  const games = await prisma.game.findMany({
    where: { deletedAt: null },
    select: { id: true, appId: true }
  });

  console.log(`[SIMILAR GAMES ENGINE] Computing recommendation graph for ${games.length} games...`);
  let processed = 0;

  for (const g of games) {
    try {
      await getTopSimilarGames(g.id, limit, prisma);
      processed++;
    } catch (e) {
      console.error(`[SIMILAR GAMES ENGINE] Error for ${g.appId}:`, e.message);
    }
  }

  console.log(`[SIMILAR GAMES ENGINE] Complete! Processed recommendations for ${processed} games.`);
  return processed;
}

module.exports = {
  calculateGameSimilarity,
  getTopSimilarGames,
  batchGenerateSimilarGames
};
