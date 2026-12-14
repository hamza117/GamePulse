import gplayModule from 'google-play-scraper';
import prisma from '@/lib/prisma';
import { ensureSchema } from '@/lib/ensureSchema';
import { appPath, dbKeyFor } from '@/lib/appKey';

const gplay = gplayModule.default || gplayModule;

// Ad networks from app-ads.txt: the public file (IAB standard) where a developer lists every ad
// network allowed to sell its ad space. It sits at the root of the developer website that the store
// listing links to. DIRECT = the developer's own account with that network; RESELLER = sold through
// a partner (mostly exchanges plugged into a mediation platform).
export const NETWORKS = {
  'google.com': 'Google AdMob / Ad Manager',
  'facebook.com': 'Meta Audience Network',
  'applovin.com': 'AppLovin',
  'unity3d.com': 'Unity Ads',
  'unity.com': 'Unity Ads',
  'is.com': 'ironSource',
  'ironsrc.com': 'ironSource',
  'vungle.com': 'Liftoff Monetize (Vungle)',
  'liftoff.io': 'Liftoff',
  'mintegral.com': 'Mintegral',
  'pangleglobal.com': 'Pangle',
  'bytedance.com': 'Pangle',
  'chartboost.com': 'Chartboost',
  'inmobi.com': 'InMobi',
  'adcolony.com': 'AdColony',
  'fyber.com': 'DT Exchange (Fyber)',
  'inner-active.com': 'DT Exchange (Fyber)',
  'digitalturbine.com': 'Digital Turbine',
  'moloco.com': 'Moloco',
  'bidmachine.io': 'BidMachine',
  'amazon-adsystem.com': 'Amazon Publisher Services',
  'aps.amazon.com': 'Amazon Publisher Services',
  'yandex.com': 'Yandex Ads',
  'yandex.ru': 'Yandex Ads',
  'mytarget.ru': 'myTarget (VK)',
  'vk.com': 'myTarget (VK)',
  'smaato.com': 'Smaato',
  'pubmatic.com': 'PubMatic',
  'rubiconproject.com': 'Magnite',
  'magnite.com': 'Magnite',
  'openx.com': 'OpenX',
  'verve.com': 'Verve',
  'pubnative.net': 'Verve (PubNative)',
  'startapp.com': 'Start.io',
  'start.io': 'Start.io',
  'bigo.sg': 'Bigo Ads',
  'kidoz.net': 'Kidoz',
  'superawesome.tv': 'SuperAwesome',
  'tapjoy.com': 'Tapjoy',
  'sigmob.com': 'Sigmob',
  'yahoo.com': 'Yahoo',
  'indexexchange.com': 'Index Exchange',
  'xandr.com': 'Microsoft Xandr',
  'appnexus.com': 'Microsoft Xandr',
  'triplelift.com': 'TripleLift',
  'smartadserver.com': 'Equativ',
  'equativ.com': 'Equativ',
  'criteo.com': 'Criteo',
  'ogury.co': 'Ogury',
  'ogury.com': 'Ogury',
  'hyprmx.com': 'HyprMX',
  'adview.com': 'AdView',
  'loopme.com': 'LoopMe',
  'mobilefuse.com': 'MobileFuse',
  'sharethrough.com': 'Sharethrough',
  'sonobi.com': 'Sonobi',
  'contextual.media.net': 'Media.net',
  'media.net': 'Media.net',
  'gumgum.com': 'GumGum',
  'adform.com': 'Adform',
  'improvedigital.com': 'Improve Digital',
  'onetag.com': 'OneTag',
  'yieldmo.com': 'Yieldmo',
  'admixer.net': 'Admixer',
  'mobfox.com': 'MobFox',
  'unruly.co': 'Unruly',
  'freewheel.tv': 'FreeWheel',
  'spotx.tv': 'Magnite',
  'spotxchange.com': 'Magnite',
  'beachfront.com': 'Beachfront',
  'tremorhub.com': 'Magnite',
  'adtelligent.com': 'Adtelligent',
  'kargo.com': 'Kargo',
  'line.me': 'LINE Ads',
  'kakao.com': 'Kakao AdFit',
  'mobvista.com': 'Mintegral',
};
// Platforms that decide which network fills each ad (mediation); a DIRECT line from one hints which is used
const MEDIATION = { 'applovin.com': 'AppLovin MAX', 'is.com': 'ironSource LevelPlay', 'ironsrc.com': 'ironSource LevelPlay', 'google.com': 'Google AdMob' };

const cache = new Map();
const TTL = 24 * 3600 * 1000;

const hostOf = (url) => {
  try {
    return new URL(/^https?:\/\//.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
};
// example.com from help.example.com (also handles co.uk-style endings)
const rootOf = (host) => {
  const p = host.split('.');
  const two = p.slice(-2).join('.');
  return /^(co|com|org|net|ac|gov)\.[a-z]{2}$/.test(two) ? p.slice(-3).join('.') : two;
};

async function fetchText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (GamePulse app-ads.txt reader)' }, redirect: 'follow', signal: AbortSignal.timeout(10000) });
  if (!r.ok) return null;
  const type = r.headers.get('content-type') || '';
  if (type.includes('html')) return null; // a "not found" page served as 200
  const t = await r.text();
  return t.length > 3_000_000 ? t.slice(0, 3_000_000) : t;
}

export function parseAppAds(text) {
  const nets = new Map();
  let lines = 0;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line || line.includes('=')) continue;
    const [domain, , rel] = line.split(',').map((s) => s.trim().toLowerCase());
    if (!domain || !rel || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) continue;
    lines++;
    const name = NETWORKS[domain] || domain;
    if (!nets.has(name)) nets.set(name, { name, known: !!NETWORKS[domain], direct: 0, reseller: 0, domains: new Set() });
    const n = nets.get(name);
    if (rel.startsWith('direct')) n.direct++;
    else n.reseller++;
    n.domains.add(domain);
  }
  const list = Array.from(nets.values()).map((n) => ({ ...n, domains: [...n.domains] }));
  const mediation = [...new Set(
    Object.entries(MEDIATION).filter(([d]) => list.some((n) => n.domains.includes(d) && n.direct > 0)).map(([, m]) => m)
  )];
  return {
    lines,
    networks: list.sort((a, b) => Number(b.known) - Number(a.known) || b.direct - a.direct || b.reseller - a.reseller),
    directCount: list.filter((n) => n.direct > 0).length,
    mediation,
  };
}

// app-ads.txt for a developer website: the site's host first, then its root domain
export async function getAppAdsForWebsite(website) {
  const host = hostOf(website);
  if (!host) return null;
  const hit = cache.get(host);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  let data = null;
  for (const h of [...new Set([host, rootOf(host)])]) {
    const text = await fetchText(`https://${h}/app-ads.txt`).catch(() => null);
    if (text && /,\s*(direct|reseller)/i.test(text)) {
      data = { domain: h, url: `https://${h}/app-ads.txt`, ...parseAppAds(text) };
      break;
    }
  }
  data = data || { domain: host, url: null, lines: 0, networks: [], directCount: 0, mediation: [] };
  cache.set(host, { at: Date.now(), data });
  return data;
}

// The developer website of an app: saved one first, else the store listing (then saved for next time)
export async function getAppWebsite(store, id) {
  await ensureSchema();
  const g = await prisma.game.findUnique({
    where: { appId: dbKeyFor(store, id) },
    select: { title: true, icon: true, appId: true, developer: { select: { id: true, name: true, website: true } } },
  });
  let website = g?.developer?.website || null;
  if (!website) {
    if (store === 'ios') {
      const j = await (await fetch(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(id)}&country=us`, { signal: AbortSignal.timeout(10000) })).json().catch(() => ({}));
      website = j.results?.[0]?.sellerUrl || null;
    } else {
      website = (await gplay.app({ appId: id, country: 'us' }).catch(() => null))?.developerWebsite || null;
    }
    if (website && g?.developer?.id) await prisma.developer.update({ where: { id: g.developer.id }, data: { website } }).catch(() => {});
  }
  return { website, app: g ? { title: g.title, icon: g.icon, path: appPath(store, g.appId), developer: g.developer?.name || '' } : null };
}

export async function getAppAdNetworks(store, id) {
  const { website, app } = await getAppWebsite(store, id);
  if (!website) return { website: null, app, ads: null };
  return { website, app, ads: await getAppAdsForWebsite(website) };
}

// Market view: which ad networks the top grossing game developers work with (DIRECT lines).
// Each developer's result is kept for a day in CrawlState 'adnetworks.devs'; a page view checks the
// developers that are missing or stale within a time budget, so the view fills in over a few visits.
const DEV_LIMIT = 60;
const BUDGET_MS = 22000;

function summarize(devs) {
  const withFile = devs.filter((d) => d.lines > 0);
  const counts = new Map();
  for (const d of withFile) {
    for (const name of d.any) {
      if (!counts.has(name)) counts.set(name, { name, direct: 0, any: 0, publishers: [] });
      const c = counts.get(name);
      c.any++;
      if (d.direct.includes(name)) {
        c.direct++;
        if (c.publishers.length < 8) c.publishers.push(d.dev);
      }
    }
  }
  const mediation = new Map();
  withFile.forEach((d) => d.mediation.forEach((m) => mediation.set(m, (mediation.get(m) || 0) + 1)));
  return {
    checked: devs.length,
    withFile: withFile.length,
    networks: [...counts.values()].sort((a, b) => b.direct - a.direct || b.any - a.any),
    mediation: [...mediation].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    developers: devs
      .map((d) => ({ dev: d.dev, devId: d.devId, game: d.game, icon: d.icon, path: d.path, domain: d.domain, lines: d.lines, direct: d.direct.length, mediation: d.mediation }))
      .sort((a, b) => b.direct - a.direct),
  };
}

export async function getAdNetworkStats() {
  await ensureSchema();
  const saved = await prisma.$queryRawUnsafe(`SELECT value FROM "CrawlState" WHERE key = 'adnetworks.devs'`);
  const state = saved[0]?.value ? JSON.parse(saved[0].value) : { at: null, devs: {} };
  const fresh = (d) => d && Date.now() - Date.parse(d.at) < TTL;

  // The developers of the top grossing games (one game each), refreshed with the state
  let top = state.top;
  if (!top || !state.at || Date.now() - Date.parse(state.at) > TTL) {
    const games = await prisma.$queryRawUnsafe(
      `SELECT g.appId, g.title, g.icon, d.id AS devId, d.name AS dev, d.website
         FROM "Game" g JOIN "Developer" d ON d.id = g.developerId JOIN "Category" c ON c.id = g.categoryId
        WHERE g.deletedAt IS NULL AND g.estMonthlyRevenue IS NOT NULL AND (c.playStoreId LIKE 'GAME%' OR c.playStoreId LIKE 'IOS_GAME%')
        ORDER BY g.estMonthlyRevenue DESC LIMIT 200`
    );
    const byDev = new Map();
    for (const g of games) if (!byDev.has(g.devId) && byDev.size < DEV_LIMIT) byDev.set(g.devId, { appId: g.appId, title: g.title, icon: g.icon, devId: g.devId, dev: g.dev, website: g.website });
    top = [...byDev.values()];
    state.top = top;
    state.at = new Date().toISOString();
  }

  const todo = top.filter((g) => !fresh(state.devs[g.devId]));
  const deadline = Date.now() + BUDGET_MS;
  let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (i < todo.length && Date.now() < deadline) {
      const g = todo[i++];
      const ios = String(g.appId).startsWith('ios:');
      const id = ios ? String(g.appId).slice(4) : g.appId;
      const r = await (g.website ? getAppAdsForWebsite(g.website).then((ads) => ({ ads })) : getAppAdNetworks(ios ? 'ios' : 'android', id)).catch(() => null);
      if (!r) continue;
      const ads = r.ads || { lines: 0, networks: [], mediation: [], domain: null };
      const known = ads.networks.filter((n) => n.known);
      state.devs[g.devId] = {
        at: new Date().toISOString(),
        dev: g.dev, devId: g.devId, game: g.title, icon: g.icon, path: appPath(ios ? 'ios' : 'android', g.appId),
        domain: ads.domain, lines: ads.lines, mediation: ads.mediation,
        direct: known.filter((n) => n.direct > 0).map((n) => n.name),
        any: known.map((n) => n.name),
      };
    }
  }));
  if (todo.length) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "CrawlState" (key, value, updatedAt) VALUES ('adnetworks.devs', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
      JSON.stringify(state),
      new Date().toISOString()
    );
  }
  const devs = top.map((g) => state.devs[g.devId]).filter(Boolean);
  const pending = top.length - devs.filter(fresh).length;
  return { at: state.at, pending, ...summarize(devs) };
}
