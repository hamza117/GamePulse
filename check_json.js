const fs = require('fs');

const data = JSON.parse(fs.readFileSync('C:\\Users\\Hamza\\.gemini\\antigravity\\brain\\587b852f-053b-484f-a7bf-1b46fb55178e\\.system_generated\\steps\\175\\content.md', 'utf-8').split('---')[1].trim());

console.log("Total items:", data.items.length);
console.log("Radar dates count:", data.dailyRadarDates.length);

data.dailyRadarDates.forEach(d => {
  console.log(`${d.dateKey} (${d.formattedDate}): ${d.games.length} games`);
  if (d.games.length > 0) {
    console.log(`  Sample game: ${d.games[0].title}`);
  }
});
