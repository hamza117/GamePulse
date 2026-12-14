import { NextResponse } from 'next/server';
import { getKeywordRank } from '@/lib/keywordRank';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// GET /api/keyword-rank?q=puzzle+games&app=android:com.foo  (or ios:<bundleId>)
export async function GET(request) {
  const sp = request.nextUrl.searchParams;
  const m = String(sp.get('app') || '').match(/^(ios|android):(.+)$/);
  if (!m) return NextResponse.json({ error: 'app must look like android:<package> or ios:<bundleId>' }, { status: 400 });
  try {
    const r = await getKeywordRank(m[1], sp.get('q'), m[2]);
    return NextResponse.json(r, { headers: { 'Cache-Control': 'public, s-maxage=3600' } });
  } catch (e) {
    return NextResponse.json({ error: 'The store did not answer, try again later.' }, { status: 502 });
  }
}
