// Number and date formatting shared by the app, developer and chart pages
export function compact(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return '0';
  const a = Math.abs(v);
  const s = a >= 1e9 ? (a / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(1) + 'K' : String(Math.round(a));
  return (v < 0 ? '-' : '') + s.replace(/\.0(?=[KMB])/, '');
}
export const money = (n) => (n == null ? '—' : '$' + compact(n));
export const fullNumber = (n) => (n == null ? '—' : Math.round(Number(n)).toLocaleString('en-US'));
export function shortDate(isoDate) {
  if (!isoDate) return '—';
  return new Date(isoDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}
export function ago(isoDate) {
  if (!isoDate) return '';
  const days = Math.floor((Date.now() - new Date(isoDate).getTime()) / 864e5);
  if (days < 1) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  if (days < 365) return `${Math.round(days / 30)} months ago`;
  return `${(days / 365).toFixed(1).replace(/\.0$/, '')} years ago`;
}
