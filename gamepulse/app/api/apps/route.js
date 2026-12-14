import { NextResponse } from 'next/server';
import { getAppsByKeys } from '@/lib/appDetail';

export const dynamic = 'force-dynamic';

// GET /api/apps?keys=android:com.foo,ios:com.bar  -> current stats of those apps (watchlists)
export async function GET(request) {
  const keys = String(request.nextUrl.searchParams.get('keys') || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const apps = await getAppsByKeys(keys);
  return NextResponse.json({ apps }, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
}
