import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink } from 'lucide-react';
import { getAppDetail } from '@/lib/appDetail';
import { TAGS } from '@/lib/releaseFeed';
import { compact, money, fullNumber, shortDate, ago } from '@/lib/format';
import AppHistoryChart from '@/components/AppHistoryChart';
import AppRowList from '@/components/AppRowList';
import { Fragment, Suspense } from 'react';
import AppChartRanks from '@/components/AppChartRanks';
import { analyzeDescription } from '@/lib/textAnalysis';
import WatchButton from '@/components/WatchButton';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';

async function load(params) {
  const { store, id } = await params;
  if (store !== 'ios' && store !== 'android') return null;
  return getAppDetail(store, id);
}

export async function generateMetadata({ params }) {
  const app = await load(params).catch(() => null);
  if (!app) return { title: 'App not found | GamePulse' };
  return {
    title: `${app.title} – installs, revenue & growth | GamePulse`,
    description: `${app.title} by ${app.developer?.name || 'unknown developer'}: installs, daily installs, ratings history and revenue estimates.`,
  };
}

function Stat({ label, value, hint, tone }) {
  return (
    <div className={styles.stat}>
      <div className={styles.statLabel}>{label}</div>
      <div className={`${styles.statValue} ${tone ? styles[tone] : ''}`}>{value}</div>
      {hint && <div className={styles.statHint}>{hint}</div>}
    </div>
  );
}

export default async function AppPage({ params }) {
  const app = await load(params);
  if (!app) notFound();
  const ios = app.store === 'ios';
  const installs = ios ? app.estInstalls : app.realInstalls || app.installs;
  const growth = app.ratingsGrowth7d;

  return (
    <div className={styles.page}>
      <nav className={styles.crumbs}>
        <Link href="/">Home</Link> / <Link href="/app-market-explorer">Explorer</Link> / <span>{app.title}</span>
      </nav>

      {app.removedAt && (
        <div className={styles.section} style={{ borderColor: 'var(--accent-rose)', color: 'var(--accent-rose)', fontWeight: 600 }}>
          Removed from the store: no longer listed since {shortDate(app.removedAt)}. The numbers below are the last ones we saw.
        </div>
      )}

      <header className={styles.hero}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.heroIcon} src={app.icon} alt="" width={96} height={96} />
        <div className={styles.heroBody}>
          <h1 className={styles.h1}>{app.title}</h1>
          <div className={styles.sub}>
            {app.developer && <Link href={app.developer.path}>{app.developer.name}</Link>}
            <span>{app.category}</span>
            <span>{app.price > 0 ? `$${app.price.toFixed(2)}` : 'Free'}{app.offersIAP ? ' · In-app purchases' : ''}{app.adSupported ? ' · Ads' : ''}</span>
          </div>
          <div className={styles.pills}>
            <span className={ios ? styles.pillIos : styles.pillPlay}>{ios ? 'App Store' : 'Google Play'}</span>
            <span className={styles.pill}>{app.isGame ? 'Game' : 'App'}</span>
            {app.developer?.tags.map((t) => TAGS[t] && <span key={t} className={styles.pillTag} title={TAGS[t].hint}>{TAGS[t].label}</span>)}
          </div>
        </div>
        <div className={styles.actions}>
          <WatchButton app={{ key: `${app.store}:${app.appId}`, title: app.title, icon: app.icon, store: app.store, installs: (ios ? app.estInstalls : app.realInstalls || app.installs) || 0, ratings: app.ratings }} />
          <Link className={styles.btnGhost} href={`/compare?apps=${encodeURIComponent(`${app.store}:${app.appId}`)}`}>Compare</Link>
          <a className={styles.btn} href={app.storeUrl} target="_blank" rel="noopener noreferrer">
            Open in {ios ? 'App Store' : 'Google Play'} <ExternalLink size={14} />
          </a>
        </div>
      </header>

      <section className={styles.stats}>
        <Stat label={ios ? 'Installs (est.)' : 'Installs'} value={installs ? compact(installs) : '—'} hint={ios ? 'US, estimated from ratings' : installs ? fullNumber(installs) : null} />
        <Stat label="Installs / day" value={app.dailyInstalls != null ? compact(app.dailyInstalls) : '—'} hint={ios ? 'Not published by Apple' : 'last ~7 days'} />
        <Stat label="Downloads / mo (est.)" value={app.estMonthlyDownloads != null ? compact(app.estMonthlyDownloads) : '—'} />
        <Stat label="Revenue / mo (est.)" value={money(app.estMonthlyRevenue)} hint="gross, estimated" />
        <Stat label="Rating" value={app.score > 0 ? `${app.score.toFixed(2)} ★` : '—'} hint={`${fullNumber(app.ratings)} ratings`} />
        <Stat
          label="Ratings growth (7d)"
          value={growth != null ? `${growth > 0 ? '+' : ''}${growth.toFixed(1)}%` : '—'}
          hint={app.dailyRatings != null ? `${compact(app.dailyRatings)} new ratings / day` : null}
          tone={growth > 0 ? 'up' : growth < 0 ? 'down' : null}
        />
      </section>

      <section className={styles.section}>
        <AppHistoryChart history={app.history} store={app.store} />
      </section>

      <Suspense fallback={null}>
        <AppChartRanks dbKey={ios ? `ios:${app.appId}` : app.appId} />
      </Suspense>

      <div className={styles.grid2}>
        <section className={styles.section}>
          <div className={styles.sectionHead}><h2 className={styles.h2}>About</h2></div>
          <div className={styles.desc}>{app.description || 'No description.'}</div>
        </section>
        <section className={styles.section}>
          <div className={styles.sectionHead}><h2 className={styles.h2}>Details</h2></div>
          <dl className={styles.facts}>
            <dt>{ios ? 'Bundle ID' : 'Package'}</dt><dd>{app.appId}</dd>
            <dt>Released</dt><dd>{shortDate(app.releasedAt)} {app.releasedAt && <span className={styles.muted}>({ago(app.releasedAt)})</span>}</dd>
            <dt>Last update</dt><dd>{shortDate(app.lastUpdated)}</dd>
            {app.version && (<><dt>Version</dt><dd>{app.version}</dd></>)}
            {app.contentRating && (<><dt>Content rating</dt><dd>{app.contentRating}</dd></>)}
            <dt>Keywords</dt><dd><Link href={`/keywords/inspector?app=${encodeURIComponent(`${app.store}:${app.appId}`)}`}>Searches it ranks for →</Link></dd>
            <dt>Ad networks</dt><dd><Link href={`/tools/ad-networks?app=${encodeURIComponent(`${app.store}:${app.appId}`)}`}>From the developer’s app-ads.txt →</Link></dd>
            <dt>Reviews</dt><dd><Link href={`/tools/reviews?app=${encodeURIComponent(`${app.store}:${app.appId}`)}`}>Complaints, praise and rating trend →</Link></dd>
            {ios && (<><dt>Languages</dt><dd><Link href={`/tools/localization?app=${encodeURIComponent(`ios:${app.appId}`)}`}>See supported languages →</Link></dd></>)}
            <dt>Tracked since</dt><dd>{shortDate(app.firstSeen)}</dd>
            {app.developer?.appCount != null && (<><dt>Developer apps</dt><dd><Link href={app.developer.path}>{app.developer.appCount} {app.developer.appCount === 1 ? 'app' : 'apps'}</Link></dd></>)}
          </dl>
        </section>
      </div>

      {(() => {
        // Version history: the first day each version showed up in our daily snapshots
        const versions = [];
        for (const h of app.history) {
          if (h.version && h.version !== versions[versions.length - 1]?.version) versions.push({ version: h.version, day: h.day });
        }
        const a = analyzeDescription(app.description, app.title);
        if (!a && versions.length < 2) return null;
        return (
          <div className={styles.grid2}>
            {a && (
              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <h2 className={styles.h2}>Description keywords</h2>
                  <Link className={styles.muted} href={`/tools/description-analyzer?app=${encodeURIComponent(`${app.store}:${app.appId}`)}`}>{a.words} words · full analysis →</Link>
                </div>
                {[['Words', a.single], ['2-word phrases', a.double], ['3-word phrases', a.triple]].map(([label, list]) =>
                  list.length ? (
                    <div key={label} style={{ marginBottom: 12 }}>
                      <div className={styles.filterLabel} style={{ marginBottom: 6 }}>{label}</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {list.map((p) => (
                          <Link key={p.phrase} href={`/keywords?q=${encodeURIComponent(p.phrase)}`} className={styles.tab} title={`${p.density.toFixed(1)}% of the description`}>
                            {p.phrase} <span className={styles.muted}>×{p.count}</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ) : null
                )}
                {a.titleWords.length > 0 && (
                  <div className={styles.muted} style={{ fontSize: 12 }}>
                    Title words in the description: {a.titleWords.map((t) => `${t.word} ×${t.count}`).join(' · ')}
                  </div>
                )}
              </section>
            )}
            {versions.length >= 1 && (
              <section className={styles.section}>
                <div className={styles.sectionHead}><h2 className={styles.h2}>Version history</h2><span className={styles.muted}>As seen by GamePulse</span></div>
                <dl className={styles.facts}>
                  {versions.slice().reverse().slice(0, 15).map((v) => (
                    <Fragment key={v.version + v.day}>
                      <dt>{shortDate(v.day)}</dt>
                      <dd>{v.version}</dd>
                    </Fragment>
                  ))}
                </dl>
              </section>
            )}
          </div>
        );
      })()}

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 className={styles.h2}>More from {app.developer?.name || 'this developer'}</h2>
          {app.developer && <Link className={styles.muted} href={app.developer.path}>See all →</Link>}
        </div>
        <AppRowList apps={app.moreFromDeveloper} />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}><h2 className={styles.h2}>Similar in {app.category}</h2></div>
        <AppRowList apps={app.similar} showDeveloper />
      </section>
    </div>
  );
}
