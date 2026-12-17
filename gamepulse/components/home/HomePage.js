import Link from 'next/link';
import { Search, Database, Radar, TrendingUp, Users, ArrowRight, DollarSign } from 'lucide-react';
import styles from './Home.module.css';

function compact(n) {
  const v = Number(n || 0);
  if (v >= 1e9) return (v / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (v >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (v >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return v.toLocaleString('en-US');
}

function timeAgo(iso, now) {
  if (!iso) return '—';
  const hours = Math.floor((now - new Date(iso).getTime()) / 3600000);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return months < 12 ? `${months}mo ago` : `${Math.floor(months / 12)}y ago`;
}

function explorer(params) {
  return `/app-market-explorer?${new URLSearchParams(params).toString()}`;
}

function StoreBadge({ store }) {
  return (
    <span className={`${styles.storeBadge} ${store === 'ios' ? styles.ios : styles.android}`}>
      {store === 'ios' ? 'iOS' : 'GP'}
    </span>
  );
}

function ReleaseList({ title, store, items, now }) {
  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <div className={styles.panelTitle}>
          <StoreBadge store={store} />
          {title}
        </div>
        <Link className={styles.seeAll} href={explorer({ store, sortBy: 'released', sortDir: 'desc' })}>
          See all →
        </Link>
      </div>
      {items.length === 0 ? (
        <div className={styles.empty}>No releases collected yet — the crawler adds them every hour.</div>
      ) : (
        items.map((app) => (
          <a key={app.id} className={styles.row} href={app.path}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.icon} src={app.icon} alt="" loading="lazy" />
            <div style={{ minWidth: 0 }}>
              <div className={styles.rowTitle}>{app.title}</div>
              <div className={styles.rowMeta}>
                <span className={`${styles.tag} ${app.isGame ? styles.tagGame : styles.tagApp}`}>
                  {app.isGame ? 'Game' : 'App'}
                </span>
                {app.developer} · {app.category}
              </div>
            </div>
            <div className={styles.rowRight}>
              <span className={styles.rowRightStrong}>{timeAgo(app.releasedAt, now)}</span>
              {app.price > 0 ? `$${app.price.toFixed(2)}` : 'Free'}
            </div>
          </a>
        ))
      )}
    </div>
  );
}

function TopGrid({ title, subtitle, store, items, metric, href }) {
  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <div className={styles.panelTitle}>
            <StoreBadge store={store} />
            {title}
          </div>
          <div className={styles.sectionSub}>{subtitle}</div>
        </div>
        <Link className={styles.seeAll} href={href}>
          See all →
        </Link>
      </div>
      {items.length === 0 ? (
        <div className={styles.empty}>No data collected yet.</div>
      ) : (
        <div className={styles.tileGrid}>
          {items.map((app, i) => (
            <a key={app.id} className={styles.tile} href={app.path} title={app.title}>
              <span className={styles.rank}>{i + 1}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.tileIcon} src={app.icon} alt="" loading="lazy" />
              <span className={styles.tileTitle}>{app.title}</span>
              <span className={styles.tileMeta}>{metric(app)}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

const TOOLS = [
  {
    title: 'App Market Explorer',
    text: 'Search and filter every tracked app and game across both stores by category, price, rating, installs and release date.',
    href: '/app-market-explorer',
    icon: Database,
    color: '#38bdf8',
    live: true,
  },
  {
    title: 'Daily Release Radar',
    text: 'Every new game and app grouped by release day, with tags for hit makers, publishers and new developers.',
    href: '/release-radar',
    icon: Radar,
    color: '#d4a853',
    live: true,
  },
  {
    title: 'Daily Installs & Growth',
    text: 'Daily Google Play installs and new ratings per day in both stores, measured from daily snapshots. Sort the Explorer by growth.',
    href: '/app-market-explorer?sortBy=dailyInstalls&sortDir=desc',
    icon: TrendingUp,
    color: '#34d399',
    live: true,
  },
  {
    title: 'Revenue & iOS Install Estimates',
    text: 'Our own models: US App Store downloads from ratings, and monthly revenue for both stores.',
    href: '/app-market-explorer?type=games&sortBy=revenue&sortDir=desc',
    icon: DollarSign,
    color: '#f472b6',
    live: true,
  },
  {
    title: 'Publisher Tracking',
    text: 'Follow developers and studios and see their new launches as soon as they appear.',
    icon: Users,
    color: '#c084fc',
  },
];

export default function HomePage({ data }) {
  const { stats } = data;
  const now = data.updatedAt ? new Date(data.updatedAt).getTime() : 0;

  const statTiles = [
    ['Apps & games tracked', stats.total],
    ['App Store', stats.ios],
    ['Google Play', stats.android],
    ['Games', stats.games],
    ['Apps', stats.apps],
    ['Released this week', stats.newThisWeek],
  ];

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroGrid} />
        <div className={styles.heroInner}>
          <span className={styles.eyebrow}>
            <span className={styles.liveDot} />
            Live data · App Store + Google Play
          </span>
          <h1 className={styles.title}>
            Spot every new app & game <span className={styles.titleAccent}>the day it launches</span>
          </h1>
          <p className={styles.subtitle}>
            GamePulse collects real store data from Apple and Google every hour, so you can track new
            releases, top charts and rising competitors in one place.
          </p>

          <form className={styles.search} action="/app-market-explorer" method="get" role="search">
            <Search size={18} color="#64748b" style={{ alignSelf: 'center', marginLeft: 8 }} />
            <input
              className={styles.searchInput}
              name="keyword"
              placeholder="Search apps, games or keywords — e.g. puzzle, ai chat, tycoon"
              aria-label="Search apps and games"
            />
            <select className={styles.searchSelect} name="store" defaultValue="all" aria-label="Store">
              <option value="all">All stores</option>
              <option value="ios">App Store</option>
              <option value="android">Google Play</option>
            </select>
            <button className={styles.searchButton} type="submit">
              Search <ArrowRight size={15} />
            </button>
          </form>

          <div className={styles.quickLinks}>
            <Link className={styles.chip} href={explorer({ store: 'ios', type: 'games', sortBy: 'released', sortDir: 'desc' })}>
              🆕 New iOS games
            </Link>
            <Link className={styles.chip} href={explorer({ store: 'android', type: 'games', sortBy: 'released', sortDir: 'desc' })}>
              🆕 New Google Play games
            </Link>
            <Link className={styles.chip} href={explorer({ store: 'android', type: 'games', sortBy: 'installs', sortDir: 'desc' })}>
              📈 Most installed games
            </Link>
            <Link className={styles.chip} href={explorer({ type: 'apps', sortBy: 'ratings', sortDir: 'desc' })}>
              ⭐ Most rated apps
            </Link>
            <Link className={styles.chip} href={explorer({ keyword: 'puzzle' })}>
              🧩 Puzzle
            </Link>
          </div>
        </div>
      </section>

      {data.ok && (
      <div className={styles.stats}>
        {statTiles.map(([label, value]) => (
          <div key={label} className={styles.stat}>
            <div className={styles.statValue}>{compact(value)}</div>
            <div className={styles.statLabel}>{label}</div>
          </div>
        ))}
      </div>
      )}

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <div>
            <h2 className={styles.sectionTitle}>Just released</h2>
            <div className={styles.sectionSub}>The newest apps and games our crawler found in each store</div>
          </div>
          <Link className={styles.seeAll} href="/release-radar">
            Open Release Radar <ArrowRight size={14} />
          </Link>
        </div>
        <div className={styles.twoCol}>
          <ReleaseList title="App Store" store="ios" items={data.latestIos} now={now} />
          <ReleaseList title="Google Play" store="android" items={data.latestAndroid} now={now} />
        </div>
      </section>

      {(data.risingAndroid.length > 0 || data.risingIos.length > 0) && (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <div>
              <h2 className={styles.sectionTitle}>Growing fastest</h2>
              <div className={styles.sectionSub}>Measured from our daily snapshots over the last ~7 days</div>
            </div>
          </div>
          <div className={styles.twoCol}>
            <TopGrid
              title="Google Play"
              subtitle="Most installs per day"
              store="android"
              items={data.risingAndroid}
              metric={(a) => `+${compact(a.dailyInstalls)}/day`}
              href={explorer({ store: 'android', sortBy: 'dailyInstalls', sortDir: 'desc' })}
            />
            <TopGrid
              title="App Store"
              subtitle="Most new ratings per day"
              store="ios"
              items={data.risingIos}
              metric={(a) => `+${compact(Math.round(a.dailyRatings))} ratings/day`}
              href={explorer({ store: 'ios', sortBy: 'dailyRatings', sortDir: 'desc' })}
            />
          </div>
        </section>
      )}

      {(data.topEarningIos.length > 0 || data.topEarningAndroid.length > 0) && (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <div>
              <h2 className={styles.sectionTitle}>Top earning games <span className={styles.estTag}>estimated</span></h2>
              <div className={styles.sectionSub}>GamePulse revenue model: monthly downloads × revenue per download. Rough figures, best for comparing games.</div>
            </div>
          </div>
          <div className={styles.twoCol}>
            <TopGrid
              title="App Store (US)"
              subtitle="Est. monthly revenue"
              store="ios"
              items={data.topEarningIos}
              metric={(a) => `~${compact(a.estMonthlyRevenue)}/mo`}
              href={explorer({ store: 'ios', type: 'games', sortBy: 'revenue', sortDir: 'desc' })}
            />
            <TopGrid
              title="Google Play"
              subtitle="Est. monthly revenue"
              store="android"
              items={data.topEarningAndroid}
              metric={(a) => `~${compact(a.estMonthlyRevenue)}/mo`}
              href={explorer({ store: 'android', type: 'games', sortBy: 'revenue', sortDir: 'desc' })}
            />
          </div>
        </section>
      )}

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <div>
            <h2 className={styles.sectionTitle}>Biggest games right now</h2>
            <div className={styles.sectionSub}>{data.live ? 'Top free games, live from the stores' : 'Ranked by real store numbers'}</div>
          </div>
        </div>
        <div className={styles.twoCol}>
          <TopGrid
            title="App Store"
            subtitle={data.live ? 'Top free' : 'Most ratings'}
            store="ios"
            items={data.topIosGames}
            metric={(a) => (data.live ? a.developer : `★ ${a.score.toFixed(1)} · ${compact(a.ratings)}`)}
            href={explorer({ store: 'ios', type: 'games', sortBy: 'ratings', sortDir: 'desc' })}
          />
          <TopGrid
            title="Google Play"
            subtitle={data.live ? 'Top free' : 'Most installs'}
            store="android"
            items={data.topAndroidGames}
            metric={(a) => (data.live ? a.developer : `${compact(a.installs)}+ installs`)}
            href={explorer({ store: 'android', type: 'games', sortBy: 'installs', sortDir: 'desc' })}
          />
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <div>
            <h2 className={styles.sectionTitle}>Tools</h2>
            <div className={styles.sectionSub}>What you can do with GamePulse — more is being built step by step</div>
          </div>
        </div>
        <div className={styles.tools}>
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const body = (
              <>
                <div className={styles.toolIcon} style={{ background: `${tool.color}22` }}>
                  <Icon size={20} color={tool.color} />
                </div>
                <div className={styles.toolTitle}>{tool.title}</div>
                <div className={styles.toolText}>{tool.text}</div>
                <span className={`${styles.toolStatus} ${tool.live ? styles.statusLive : styles.statusSoon}`}>
                  {tool.live ? 'Open →' : 'Coming next'}
                </span>
              </>
            );
            return tool.live ? (
              <Link key={tool.title} className={styles.tool} href={tool.href}>
                {body}
              </Link>
            ) : (
              <div key={tool.title} className={styles.tool}>
                {body}
              </div>
            );
          })}
        </div>
      </section>

      <div className={styles.footnote}>
        Data comes straight from the App Store and Google Play (store charts, new-release feeds and app pages)
        and is refreshed every hour.
        {data.ok && data.updatedAt
          ? ` This page was built ${new Date(data.updatedAt).toUTCString().replace(' GMT', ' UTC')}.`
          : ' Live numbers are temporarily unavailable.'}
      </div>
    </div>
  );
}
