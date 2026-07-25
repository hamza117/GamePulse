const Database = require('better-sqlite3');
const db = new Database('../gamepulse.db');

try {
  const prismaDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
  console.log('Prisma Date (ISO Z):', prismaDate);
  
  const sample = '2026-07-18T20:32:18.382+00:00';
  console.log('DB Date (+00:00):', sample);
  
  const res = db.prepare('SELECT ? >= ? as isGreater').get(sample, prismaDate);
  console.log('Is DB Date >= Prisma Date?', res.isGreater === 1);
  
} catch (err) {
  console.error(err);
}
