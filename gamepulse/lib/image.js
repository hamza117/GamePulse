export function getResizedImage(url, size) {
  if (!url) return '';
  if (url.includes('googleusercontent.com')) {
    return url.split('=')[0] + size;
  }
  return url;
}
