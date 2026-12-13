import { NextResponse } from 'next/server';

// Opens an App Store page from a bundle ID.
// The database stores iOS apps by bundle ID only, so the numeric App Store id is looked up
// when the user clicks, instead of slowing down every Explorer page.
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const bundleId = (searchParams.get('bundleId') || '').trim();
  const title = (searchParams.get('title') || bundleId).trim();
  const fallback = `https://apps.apple.com/us/search?term=${encodeURIComponent(title)}`;
  if (!bundleId) return NextResponse.redirect(fallback, 302);

  try {
    const res = await fetch(
      `https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(bundleId)}&country=us`,
      { signal: AbortSignal.timeout(4000), next: { revalidate: 86400 } }
    );
    const json = await res.json();
    const app = (json.results || [])[0];
    if (app?.trackViewUrl || app?.trackId) {
      const target = app.trackViewUrl || `https://apps.apple.com/us/app/id${app.trackId}`;
      return NextResponse.redirect(target, {
        status: 302,
        headers: { 'Cache-Control': 'public, s-maxage=86400' },
      });
    }
  } catch (e) {
    console.error('[app-link] lookup failed:', e.message);
  }
  return NextResponse.redirect(fallback, 302);
}
