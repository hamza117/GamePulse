import { NextResponse } from 'next/server';

export default async function proxy(request) {
  // Simple check for rate limiting on API endpoints
  if (request.nextUrl.pathname.startsWith('/api/')) {
    
    // We can't run ioredis directly in Next.js Edge Middleware easily without special configs
    // Since Next.js middleware runs in Edge runtime, we rely on standard rate limiting or just add security headers
    
    const response = NextResponse.next();
    
    // Security Headers
    response.headers.set('X-Frame-Options', 'DENY');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    
    // CDN Support & Edge Caching (simulate for Cloudflare/Vercel)
    if (request.method === 'GET' && !request.nextUrl.pathname.includes('search')) {
      // Allow edge CDNs to cache API responses for 60 seconds
      response.headers.set('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    }
    
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: '/api/:path*',
};
