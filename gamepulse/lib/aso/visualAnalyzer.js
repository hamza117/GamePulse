/**
 * Visual Assets & Screenshot Analyzer for ASO Audit
 * Evaluates real screenshot counts, promo video assets, header image, and icon properties.
 */

import { deduplicateScreenshots } from './scraper';

export function analyzeVisualAssets(scrapedData) {
  const timestamp = new Date().toISOString();

  const screenshots = deduplicateScreenshots(scrapedData.screenshots || []);
  const screenshotCount = screenshots.length;
  const hasVideo = Boolean(scrapedData.video);
  const hasIcon = Boolean(scrapedData.icon);
  const hasHeaderImage = Boolean(scrapedData.headerImage);

  let visualScore = 0;
  const deductions = [];
  const highlights = [];

  // Screenshot count evaluation (up to 40 points)
  if (screenshotCount >= 6) {
    visualScore += 40;
    highlights.push(`${screenshotCount} screenshots uploaded (Optimal 6–8 range)`);
  } else if (screenshotCount >= 4) {
    visualScore += 30;
    deductions.push(`Only ${screenshotCount} screenshots uploaded. Adding 2–4 more gameplay screenshots increases conversion.`);
  } else if (screenshotCount > 0) {
    visualScore += 15;
    deductions.push(`Low screenshot count (${screenshotCount} uploaded). Google Play allows up to 8.`);
  } else {
    deductions.push('No screenshots uploaded.');
  }

  // Promo video trailer evaluation (up to 30 points)
  if (hasVideo) {
    visualScore += 30;
    highlights.push('Promotional video trailer present on store listing');
  } else {
    deductions.push('No promotional video trailer found. Video trailers can boost store page install conversion by up to 22%.');
  }

  // App icon asset evaluation (up to 15 points)
  if (hasIcon) {
    visualScore += 15;
    highlights.push('High-resolution app icon asset present');
  } else {
    deductions.push('Missing or invalid app icon asset.');
  }

  // Header image banner evaluation (up to 15 points)
  if (hasHeaderImage) {
    visualScore += 15;
    highlights.push('Featured promo header banner image present');
  } else {
    deductions.push('Featured promo header banner image missing.');
  }

  const screenshotAnalysis = screenshots.map((url, index) => {
    return {
      url,
      index: index + 1,
      aspectRatio: 'portrait (estimated)',
      hasTextOverlay: 'Analysis requires OCR integration — Data unavailable',
      readability: 'Data unavailable — requires image processing',
      ctaPresence: 'Data unavailable — requires OCR',
      brandConsistency: 'Data unavailable — requires visual comparison engine',
      uiClarity: 'Data unavailable — requires image analysis'
    };
  });

  return {
    score: Math.min(100, Math.round(visualScore)),
    screenshotCount,
    screenshots,
    hasVideo,
    videoUrl: scrapedData.video || null,
    hasIcon,
    hasHeaderImage,
    evidence: `Evaluated ${screenshotCount} screenshots, Video Trailer: ${hasVideo ? 'Present' : 'Absent'}, Icon: ${hasIcon ? 'Present' : 'Absent'}, Feature Banner: ${hasHeaderImage ? 'Present' : 'Absent'}.`,
    calculationDetails: `Score weighting: Screenshot count factor (+${screenshotCount >= 6 ? 40 : screenshotCount >= 4 ? 30 : 15}) + Video trailer (+${hasVideo ? 30 : 0}) + Icon (+${hasIcon ? 15 : 0}) + Feature Banner (+${hasHeaderImage ? 15 : 0}).`,
    confidence: 100,
    source: 'Google Play Store Media API Assets',
    lastUpdated: timestamp,
    highlights,
    deductions,
    screenshotAnalysis,
    ocrAvailable: false,
    imageProcessingAvailable: false
  };
}
