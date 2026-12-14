import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDeveloperDetail } from '@/lib/appDetail';
import { TAGS } from '@/lib/releaseFeed';
import { compact, money, shortDate } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export async function generateMetadata({ params }) {
  const { id } = await params;
  const dev = await getDeveloperDetail(id).catch(() => null);
  return dev
    ? { title: `${dev.name} – apps, installs & revenue | GamePulse`, description: `All ${dev.totals.apps} apps and games by ${dev.name} with installs, growth and revenue estimates.` }
    : { title: 'Developer not found | GamePulse' };
}

export default async function DeveloperPage({ params }) {
  const { id } = await params;
  const dev = await getDeveloperDetail(id);
  if (!dev) notFound();
  const t = dev.totals;

  return (
    <div className={styles.page}>
      <nav className={styles.crumbs}>
        <Link href="/">Home</Link> / <Link href="/app-market-explorer">Explorer</Link> / <span>{dev.name}</span>
      </nav>

      <header className={styles.hero}>
        <div className={styles.heroIconRound}>{dev.name.slice(0, 1).toUpperCase()}</div>
        <div className={styles.heroBody}>
          <h1 className={styles.h1}>{dev.name}</h1>
          <div className={styles.sub}>
            <span>{plural(t.apps, 'app')}{t.games ? ` · ${plural(t.games, 'game')}` : ''}</span>
            {dev.firstReleasedAt && <span>First release {shortDate(dev.firstReleasedAt)}</span>}
            {dev.website && <a href={dev.website} target="_blank" rel="noopener noreferrer">Website</a>}
          </div>
          <div className={styles.pills}>
            {t.stores.map((s) => <span key={s} className={s === 'ios' ? styles.pillIos : styles.pillPlay}>{s === 'ios' ? 'App Store' : 'Google Play'}</span>)}
            {dev.tags.map((tag) => TAGS[tag] && <span key={tag} className={styles.pillTag} title={TAGS[tag].hint}>{TAGS[tag].label}</span>)}
          </div>
        </div>
      </header>

      <section className={styles.stats}>
        <div className={styles.stat}><div className={styles.statLabel}>Apps tracked</div><div className={styles.statValue}>{t.apps}</div></div>
        <div className={styles.stat}><div className={styles.statLabel}>Total installs</div><div className={styles.statValue}>{compact(t.installs)}</div><div className={styles.statHint}>Play + iOS estimates</div></div>
        <div className={styles.stat}><div className={styles.statLabel}>Installs / day</div><div className={styles.statValue}>{compact(t.dailyInstalls)}</div><div className={styles.statHint}>Google Play</div></div>
        <div className={styles.stat}><div className={styles.statLabel}>Ratings</div><div className={styles.statValue}>{compact(t.ratings)}</div></div>
        <div className={styles.stat}><div className={styles.statLabel}>Revenue / mo (est.)</div><div className={styles.statValue}>{money(t.revenue)}</div></div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}><h2 className={styles.h2}>Apps & games</h2><span className={styles.muted}>Newest first</span></div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>App</th><th>Store</th><th>Category</th><th className={styles.num}>Installs</th><th className={styles.num}>Installs/day</th>
                <th className={styles.num}>Rating</th><th className={styles.num}>Revenue/mo</th><th>Released</th>
              </tr>
            </thead>
            <tbody>
              {dev.apps.map((a) => (
                <tr key={a.key}>
                  <td>
                    <Link href={a.path} className={styles.row} style={{ padding: 0 }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className={styles.rowIcon} src={a.icon} alt="" loading="lazy" width={40} height={40} />
                      <span className={styles.rowTitle}>{a.title}</span>
                    </Link>
                  </td>
                  <td>{a.store === 'ios' ? 'iOS' : 'Play'}</td>
                  <td>{a.category}</td>
                  <td className={styles.num}>{a.installs ? `${a.installsEstimated ? '~' : ''}${compact(a.installs)}` : '—'}</td>
                  <td className={styles.num}>{a.dailyInstalls != null ? compact(a.dailyInstalls) : '—'}</td>
                  <td className={styles.num}>{a.score > 0 ? `${a.score.toFixed(1)} ★ (${compact(a.ratings)})` : '—'}</td>
                  <td className={styles.num}>{money(a.estMonthlyRevenue)}</td>
                  <td>{shortDate(a.releasedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
