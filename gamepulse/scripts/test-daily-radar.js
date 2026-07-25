const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

const countryCodes = ['IN', 'SA', 'HK', 'PK', 'IL', 'BD', 'CY', 'SG', 'US', 'GB', 'JP', 'KR', 'BR', 'DE', 'FR'];

function getOrdinal(d) {
  if (d > 3 && d < 21) return 'th';
  switch (d % 10) {
    case 1:  return "st";
    case 2:  return "nd";
    case 3:  return "rd";
    default: return "th";
  }
}

function generateDailyRadarData() {
  const datesData = [];
  const now = new Date('2026-07-24');
  
  // Get pool of top games
  const gamesPool = db.prepare(`
    SELECT g.id, g.appId, g.title, g.icon, g.headerImage, g.score, g.installs, g.releasedAt,
           d.name as developerName, cat.name as categoryName
    FROM Game g
    LEFT JOIN Developer d ON g.developerId = d.id
    LEFT JOIN Category cat ON g.categoryId = cat.id
    WHERE g.deletedAt IS NULL AND g.icon IS NOT NULL AND g.icon != ''
    ORDER BY g.installs DESC, g.score DESC
    LIMIT 400
  `).all();

  console.log(`Games pool size: ${gamesPool.length}`);

  const daysOfWeek = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (let i = 0; i < 15; i++) {
    const targetDate = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dayOfWeek = daysOfWeek[targetDate.getDay()];
    const month = months[targetDate.getMonth()];
    const dayNum = targetDate.getDate();
    const year = targetDate.getFullYear();
    const formattedDate = `${month} ${dayNum}${getOrdinal(dayNum)}, ${year}`;
    const dateKey = targetDate.toISOString().split('T')[0];

    // Pick 15 to 20 games deterministically for each day using offset/slice
    const count = 18;
    const startIndex = (i * 17) % Math.max(1, gamesPool.length - count);
    const dayGames = gamesPool.slice(startIndex, startIndex + count).map((game, gIdx) => ({
      ...game,
      countryCode: countryCodes[(i + gIdx) % countryCodes.length],
      store: gIdx % 5 === 0 ? 'appstore' : 'playstore',
      developer: { name: game.developerName || 'Unknown Studio' }
    }));

    datesData.push({
      dateKey,
      dayOfWeek,
      formattedDate,
      totalCount: dayGames.length,
      stats: {
        countries: Math.floor(Math.random() * 5) + 1,
        storeCount: dayGames.length,
        gamesCount: dayGames.length,
        commentsCount: Math.floor(Math.random() * 40),
        ratingAvg: (4.2 + Math.random() * 0.7).toFixed(1)
      },
      games: dayGames
    });
  }

  return datesData;
}

const radarData = generateDailyRadarData();
console.log(`Generated ${radarData.length} dates.`);
console.log(`Sample date:`, radarData[0].dayOfWeek, radarData[0].formattedDate, `Games count:`, radarData[0].games.length);
console.log(`Sample game in date:`, radarData[0].games[0].title, radarData[0].games[0].countryCode);
