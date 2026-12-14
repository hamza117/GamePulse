import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink } from 'lucide-react';
import { getAppDetail } from '@/lib/appDetail';
import { TAGS } from '@/lib/releaseFeed';
import { compact, money, fullNumber, shortDate, ago } from '@/lib/format';
import AppHistoryChart from '@/components/AppHistoryChart';
import AppRowList from '@/components/AppRowList';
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
            <dt>Tracked since</dt><dd>{shortDate(app.firstSeen)}</dd>
            {app.developer?.appCount != null && (<><dt>Developer apps</dt><dd><Link href={app.developer.path}>{app.developer.appCount} {app.developer.appCount === 1 ? 'app' : 'apps'}</Link></dd></>)}
          </dl>
        </section>
      </div>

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
