const fs = require('fs');

const data = JSON.parse(fs.readFileSync('C:\\Users\\Hamza\\.gemini\\antigravity\\brain\\587b852f-053b-484f-a7bf-1b46fb55178e\\.system_generated\\steps\\154\\content.md', 'utf-8').split('---')[1].trim());
console.log("Number of items:", data.items.length);
console.log("Number of dailyRadarDates:", data.dailyRadarDates.length);
let emptyDates = 0;
let fullDates = 0;
for (const date of data.dailyRadarDates) {
  if (date.games.length === 0) emptyDates++;
  else fullDates++;
}
console.log(`Dates with 0 games: ${emptyDates}`);
console.log(`Dates with >0 games: ${fullDates}`);
