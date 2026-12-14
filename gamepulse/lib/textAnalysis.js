// Keyword density of an app description (what ASO "description analyzers" show): the most used
// words and 2-3 word phrases, with how often they appear, ignoring common filler words.
const STOP = new Set(('a an and are as at be but by can do for from get has have how i if in into is it its just like make more ' +
  'most my new no not now of on one or our out so some than that the their them then there these they this to up us use ' +
  'was we what when which who will with you your all also any app apps about over only very way well while each every ' +
  "other own same such too s t don't it's you're we're can't won't etc via per").split(' '));

const words = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];

function topPhrases(list, n, limit) {
  const counts = new Map();
  for (let i = 0; i + n <= list.length; i++) {
    const gram = list.slice(i, i + n);
    if (STOP.has(gram[0]) || STOP.has(gram[n - 1]) || gram.some((w) => w.length < 2 || /^\d+$/.test(w))) continue;
    const key = gram.join(' ');
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Array.from(counts, ([phrase, count]) => ({ phrase, count, density: (count * n * 100) / Math.max(1, list.length) }))
    .filter((p) => (n === 1 ? p.count >= 2 : p.count >= 2))
    .sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase))
    .slice(0, limit);
}

export function analyzeDescription(description, title) {
  const list = words(description);
  if (list.length < 20) return null;
  const titleWords = Array.from(new Set(words(title).filter((w) => !STOP.has(w) && w.length > 1)));
  return {
    words: list.length,
    chars: String(description).length,
    unique: new Set(list).size,
    single: topPhrases(list, 1, 12),
    double: topPhrases(list, 2, 10),
    triple: topPhrases(list, 3, 8),
    titleWords: titleWords.map((w) => ({ word: w, count: list.filter((x) => x === w).length })),
  };
}
