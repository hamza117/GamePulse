import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

import { cache } from '@/lib/cache';



export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Check DB (and time one round trip)
    const dbStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const dbPingMs = Date.now() - dbStart;
    // Only the hosting region from the DB host name (e.g. aws-ap-south-1), never the URL or token
    const dbHost = String(process.env.TURSO_DATABASE_URL || '').replace(/^\w+:\/\//, '').split(/[/?]/)[0];
    const dbRegion = (dbHost.match(/\.([a-z]+-[a-z0-9-]+)\.turso\.io$/) || [])[1] || (dbHost ? 'unknown' : 'local');
    
    // Check Cache/Redis
    const redisClient = cache.getClient();
    let cacheStatus = 'memory_fallback';
    if (redisClient) {
      await redisClient.ping();
      cacheStatus = 'connected';
    }

    // Measure memory usage
    const memoryUsage = process.memoryUsage();
    
    return NextResponse.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      services: {
        database: 'connected',
        dbRegion,
        dbPingMs,
        appRegion: process.env.VERCEL_REGION || 'local',
        cache: cacheStatus
      },
      metrics: {
        memory: {
          rss: Math.round(memoryUsage.rss / 1024 / 1024) + ' MB',
          heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024) + ' MB'
        },
        uptime: Math.round(process.uptime()) + ' seconds'
      }
    }, { status: 200 });

  } catch (error) {
    return NextResponse.json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    }, { status: 503 });
  }
}
