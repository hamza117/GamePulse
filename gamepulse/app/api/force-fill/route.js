import { NextResponse } from 'next/server';
import { exec } from 'child_process';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    console.log('Forcing the force_fill_radar.js script directly...');
    
    return new Promise((resolve) => {
      exec('node scripts/force_fill_radar.js', { maxBuffer: 1024 * 1024 * 10 }, (error, stdout, stderr) => {
        if (error) {
          resolve(NextResponse.json({ success: false, error: error.message, stderr }));
        } else {
          resolve(NextResponse.json({ success: true, stdout }));
        }
      });
    });

  } catch (e) {
    return NextResponse.json({ success: false, error: e.message });
  }
}
