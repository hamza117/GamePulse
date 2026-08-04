/**
 * Orientation Detector for App Store Screenshots & Prompts
 * Accurately determines if a game/app is Landscape (16:9) or Portrait (9:16).
 */

export function detectOrientation(scrapedData) {
  const genre = (scrapedData.genre || '').toLowerCase();
  const title = (scrapedData.title || '').toLowerCase();
  const desc = (scrapedData.description || '').toLowerCase();
  const fullText = `${genre} ${title} ${desc}`;

  // Explicit Landscape Genres
  const landscapeGenres = [
    'racing', 'action', 'simulation', 'sports', 'role playing', 'rpg',
    'strategy', 'fighting', 'flight', 'vehicle', 'moba', 'mmorpg',
    'arcade flight', 'fps', 'shooter'
  ];

  // Explicit Landscape Keywords in text
  const landscapeKeywords = [
    'landscape', 'widescreen', 'steering wheel', 'cockpit', 'gamepad',
    'console graphics', 'open world', 'drift', 'side-scroller', 'horizontal'
  ];

  // Check screenshots if available
  let screenshotOrientation = null;
  if (scrapedData.screenshots && scrapedData.screenshots.length > 0) {
    const urls = scrapedData.screenshots.join(' ').toLowerCase();
    if (urls.includes('land') || urls.includes('w1920-h1080') || urls.includes('w1280-h720')) {
      screenshotOrientation = 'landscape';
    } else if (urls.includes('port') || urls.includes('h1920-w1080') || urls.includes('h1280-w720')) {
      screenshotOrientation = 'portrait';
    }
  }

  let isLandscape = false;

  if (screenshotOrientation === 'landscape') {
    isLandscape = true;
  } else if (screenshotOrientation === 'portrait') {
    isLandscape = false;
  } else {
    // Fallback to genre & keyword detection
    const isLandscapeGenre = landscapeGenres.some(g => genre.includes(g));
    const isLandscapeKeyword = landscapeKeywords.some(k => fullText.includes(k));
    isLandscape = isLandscapeGenre || isLandscapeKeyword;
  }

  return {
    isLandscape,
    orientation: isLandscape ? 'landscape' : 'portrait',
    aspectRatio: isLandscape ? '16:9' : '9:16',
    label: isLandscape ? '16:9 Widescreen Landscape' : '9:16 Vertical Portrait',
    frameDirective: isLandscape
      ? 'Widescreen 16:9 horizontal panoramic game view, top/bottom caption bar tuned for landscape mobile gaming'
      : 'Vertical 9:16 mobile device frame, top header caption banner with high contrast typography'
  };
}
