import { NextResponse } from 'next/server';
import { search } from '@/lib/search';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const result = await search(request.nextUrl.searchParams.get('q'));
    return NextResponse.json(result, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
  } catch (e) {
    console.error('[search]', e.message);
    return NextResponse.json({ error: 'Search failed', apps: [], developers: [] }, { status: 500 });
  }
}
