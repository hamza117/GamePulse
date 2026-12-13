import { NextResponse } from 'next/server';

export default async function proxy(request) {
  const response = NextResponse.next();

  // Strict Security Headers
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('X-XSS-Protection', '1; mode=block');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // CDN Support & Edge Caching for GET API routes
  if (request.nextUrl.pathname.startsWith('/api/')) {
    // /api/explorer sets its own Cache-Control (5 min CDN cache, no-store on ?refresh=true)
    const setsOwnCache = request.nextUrl.pathname.startsWith('/api/explorer');
    // /api/cron/* must run on every call, never come from a cache
    const isCron = request.nextUrl.pathname.startsWith('/api/cron/');
    if (isCron) {
      response.headers.set('Cache-Control', 'no-store');
    } else if (request.method === 'GET' && !request.nextUrl.pathname.includes('search') && !setsOwnCache) {
      response.headers.set('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    }
  }

  return response;
}

export const config = {
  matcher: '/:path*',
};
