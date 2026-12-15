import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import path from 'path';
import fs from 'fs';

function resolveDatabaseUrl() {
  if (process.env.TURSO_DATABASE_URL) {
    return process.env.TURSO_DATABASE_URL;
  }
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
const adapter = new PrismaLibSql({
  url: dbUrl,
  ...(process.env.TURSO_AUTH_TOKEN ? { authToken: process.env.TURSO_AUTH_TOKEN } : {}),
});

const globalForPrisma = globalThis;

// SQL_LOG=<file>: append every query (for measuring database reads during local tests)
function createClient() {
  if (!process.env.SQL_LOG) return new PrismaClient({ adapter });
  const client = new PrismaClient({ adapter, log: [{ emit: 'event', level: 'query' }] });
  client.$on('query', (e) => fs.appendFileSync(process.env.SQL_LOG, JSON.stringify({ sql: e.query, params: e.params }) + '\n'));
  return client;
}

const prisma = globalForPrisma.prisma || createClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
