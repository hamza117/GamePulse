import { PrismaClient } from '@prisma/client';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import path from 'path';
import fs from 'fs';

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }
  
  const cwdDb = path.join(process.cwd(), 'gamepulse.db');
  const parentDb = path.join(process.cwd(), '..', 'gamepulse.db');

  if (fs.existsSync(cwdDb)) {
    return `file:${cwdDb}`;
  }
  if (fs.existsSync(parentDb)) {
    return `file:${parentDb}`;
  }
  return 'file:./gamepulse.db';
}

const dbUrl = resolveDatabaseUrl();
const cleanDbUrl = dbUrl.replace(/^file:/, '');
const adapter = new PrismaBetterSqlite3({ url: cleanDbUrl });

const globalForPrisma = globalThis;

const prisma = globalForPrisma.prisma || new PrismaClient({ adapter });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
