// Review insights: the newest store reviews of one app (Google Play up to ~500, App Store up to 500
// from Apple's US reviews feed), summarised: rating trend by week, rating by version, what people
// complain about and praise (themes + recurring phrases), and the developer's reply rate (Play).
// Fetched live and cached for 6 hours per app.
const gplay = require('google-play-scraper').default || require('google-play-scraper');

const cache = new Map();
const TTL = 6 * 3600 * 1000;

// Themes game reviews talk about. A review counts once per theme.
export const THEMES = [
  { key: 'ads', label: 'Ads', re: /\bads?\b|advert|commercials?\b/ },
  { key: 'bugs', label: 'Crashes & bugs', re: /crash|bug|glitch|freez|not working|doesn'?t work|does not work|broken|stuck|black screen|won'?t (load|open|start)/ },
  { key: 'performance', label: 'Lag & performance', re: /\blag|laggy|slow|battery|overheat|loading|load time|\bfps\b|storage/ },
  { key: 'money', label: 'Pay to win & prices', re: /pay to win|p2w|pay2win|expensive|overpriced|greedy|cash grab|money|purchase|subscription|refund|scam|price/ },
  { key: 'difficulty', label: 'Difficulty', re: /too hard|impossible|difficult|rigged|unfair|too easy|unbeatable|cheat/ },
  { key: 'energy', label: 'Energy & waiting', re: /\benergy|\blives\b|waiting|wait for|timer|stamina|cooldown/ },
  { key: 'connection', label: 'Connection & account', re: /connect|internet|offline|server|log ?in|sign ?in|account|lost (my )?progress|progress (was )?lost/ },
  { key: 'updates', label: 'Updates & changes', re: /\bupdate|new version|changed|since the|used to be/ },
  { key: 'content', label: 'Levels & content', re: /\blevels?\b|content|boring|repetitive|same thing|more levels|variety/ },
  { key: 'fun', label: 'Fun & addictive', re: /\bfun\b|addict|love (it|this|the)|enjoy|relax|great game|best game|awesome|amazing|favorite|favourite/ },
  { key: 'visuals', label: 'Graphics & sound', re: /graphic|visual|sound|music|beautiful|design|animation|art style/ },
  { key: 'controls', label: 'Controls', re: /control|touch|swipe|button|joystick|tap/ },
];

const STOP = new Set(('a an and are as at be but by can do for from get got has have how i if in into is it its just like make more most my no not ' +
  'now of on one or our out so some than that the their them then there these they this to up us was we what when which who will with you your all ' +
  'also any about over only very way well while each every other own same such too s t don\'t it\'s i\'m i\'ve can\'t won\'t game games play ' +
  'playing played app me am been would could should really even much many still keep keeps time times').split(' '));

function phrases(texts, limit = 12) {
  const counts = new Map();
  for (const t of texts) {
    const w = String(t).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
    const seen = new Set();
    for (let i = 0; i + 2 <= w.length; i++) {
      const g = w.slice(i, i + 2);
      if (STOP.has(g[0]) || STOP.has(g[1]) || g.some((x) => x.length < 3 || /^\d+$/.test(x))) continue;
      seen.add(g.join(' '));
    }
    seen.forEach((p) => counts.set(p, (counts.get(p) || 0) + 1));
  }
  return Array.from(counts, ([phrase, count]) => ({ phrase, count }))
    .filter((p) => p.count >= 3)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

async function playReviews(appId) {
  const out = [];
  let token;
  for (let page = 0; page < 3 && out.length < 500; page++) {
    const r = await gplay.reviews({ appId, sort: gplay.sort.NEWEST, num: 200, paginate: true, nextPaginationToken: token, country: 'us', lang: 'en' });
    const data = r.data || r;
    data.forEach((x) => out.push({ score: x.score, date: x.date, version: x.version || null, text: x.text || '', title: x.title || '', replied: !!x.replyText }));
    token = r.nextPaginationToken;
    if (!token || !data.length) break;
  }
  return out;
}

async function iosReviews(bundleId) {
  const lk = await (await fetch(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(bundleId)}&country=us`, { signal: AbortSignal.timeout(12000) })).json();
  const id = lk.results?.[0]?.trackId;
  if (!id) return null;
  const pages = await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      fetch(`https://itunes.apple.com/us/rss/customerreviews/page=${i + 1}/id=${id}/sortby=mostrecent/json`, { signal: AbortSignal.timeout(15000) })
        .then((r) => r.json())
        .then((j) => j.feed?.entry || [])
        .catch(() => [])
    )
  );
  return pages.flat().filter((e) => e['im:rating']).map((e) => ({
    score: Number(e['im:rating'].label),
    date: e.updated?.label,
    version: e['im:version']?.label || null,
    text: e.content?.label || '',
    title: e.title?.label || '',
    replied: null,
  }));
}

const excerpt = (r) => {
  const t = `${r.title ? r.title + '. ' : ''}${r.text}`.replace(/\s+/g, ' ').trim();
  return t.length > 170 ? t.slice(0, 167).replace(/\s+\S*$/, '') + '…' : t;
};

export async function getReviewInsights(store, appId) {
  const key = `${store}:${appId}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;

  const reviews = store === 'ios' ? await iosReviews(appId) : await playReviews(appId).catch(() => null);
  if (!reviews) return null;
  const valid = reviews.filter((r) => r.score >= 1 && r.score <= 5 && r.date).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const neg = valid.filter((r) => r.score <= 2);
  const pos = valid.filter((r) => r.score >= 4);
  const avg = (list) => (list.length ? list.reduce((s, r) => s + r.score, 0) / list.length : null);

  // Average rating per week (newest 12 weeks in the sample)
  const weekOf = (d) => {
    const t = new Date(d);
    t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
    return t.toISOString().slice(0, 10);
  };
  const weeks = new Map();
  valid.forEach((r) => {
    const w = weekOf(r.date);
    if (!weeks.has(w)) weeks.set(w, []);
    weeks.get(w).push(r);
  });
  const byWeek = Array.from(weeks, ([week, list]) => ({ week, count: list.length, avg: avg(list) }))
    .sort((a, b) => a.week.localeCompare(b.week))
    .slice(-12);

  // Average rating per version (newest first), only versions with 5+ reviews
  const versions = new Map();
  valid.forEach((r) => {
    if (!r.version) return;
    if (!versions.has(r.version)) versions.set(r.version, { version: r.version, list: [], latest: r.date });
    versions.get(r.version).list.push(r);
  });
  const byVersion = Array.from(versions.values())
    .filter((v) => v.list.length >= 5)
    .sort((a, b) => String(b.latest).localeCompare(String(a.latest)))
    .slice(0, 8)
    .map((v) => ({ version: v.version, count: v.list.length, avg: avg(v.list), negative: v.list.filter((r) => r.score <= 2).length / v.list.length }));

  const themes = THEMES.map((t) => {
    const n = neg.filter((r) => t.re.test(`${r.title} ${r.text}`.toLowerCase()));
    const p = pos.filter((r) => t.re.test(`${r.title} ${r.text}`.toLowerCase()));
    return {
      key: t.key,
      label: t.label,
      negative: n.length,
      negativeShare: neg.length ? n.length / neg.length : 0,
      positive: p.length,
      positiveShare: pos.length ? p.length / pos.length : 0,
      complaint: n.find((r) => r.text.length > 40 && r.text.length < 400) || n[0] || null,
      praise: p.find((r) => r.text.length > 40 && r.text.length < 400) || p[0] || null,
    };
  });

  const replied = store === 'android' ? valid.filter((r) => r.replied).length : null;
  const data = {
    store,
    count: valid.length,
    from: valid.length ? valid[valid.length - 1].date : null,
    to: valid.length ? valid[0].date : null,
    avg: avg(valid),
    stars: [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: valid.filter((r) => r.score === s).length })),
    negative: neg.length,
    positive: pos.length,
    replyRate: replied == null || !valid.length ? null : replied / valid.length,
    byWeek,
    byVersion,
    complaints: themes.filter((t) => t.negative > 0 && t.key !== 'fun').sort((a, b) => b.negative - a.negative).map((t) => ({ ...t, example: t.complaint ? excerpt(t.complaint) : null })),
    praise: themes.filter((t) => t.positive > 0).sort((a, b) => b.positive - a.positive).map((t) => ({ ...t, example: t.praise ? excerpt(t.praise) : null })),
    negativePhrases: phrases(neg.map((r) => `${r.title} ${r.text}`)),
    positivePhrases: phrases(pos.map((r) => `${r.title} ${r.text}`)),
    latest: valid.slice(0, 15).map((r) => ({ score: r.score, date: r.date, version: r.version, text: excerpt(r) })),
  };
  cache.set(key, { at: Date.now(), data });
  return data;
}
