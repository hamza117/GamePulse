import { NextResponse } from 'next/server';
import { exec } from 'child_process';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    console.log('Spawning scrape_real_new_games.js in background...');
    const child = exec('node scripts/scrape_real_new_games.js && node scripts/force_fill_radar.js', { maxBuffer: 1024 * 1024 * 50 }, (error, stdout, stderr) => {
      if (error) {
        console.error('Scrape error:', error);
      }
      if (stderr) {
        console.error('Scrape stderr:', stderr);
      }
      console.log('Scrape stdout:', stdout);
    });

    child.unref(); // Let it run in background

    return NextResponse.json({
      success: true,
      message: 'Background scraping started! Check railway logs.'
    });
  } catch (e) {
    return NextResponse.json({ error: e.message });
  }
}
