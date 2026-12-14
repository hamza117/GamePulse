import Link from 'next/link';
import { getTrending, readTrendingParams, MODES } from '@/lib/trending';
import { compact, money, shortDate } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Trending Apps & Games | GamePulse',
  description: 'Apps and games growing fastest right now: installs per day, ratings growth and hot new releases.',
};

export default async function TrendingPage({ searchParams }) {
  const p = readTrendingParams(await searchParams);
  const rows = await getTrending(p);
  const q = (change) => {
    const next = { ...p, ...change };
    const s = new URLSearchParams();
    if (next.mode !== 'installs') s.set('mode', next.mode);
    if (next.store !== 'all') s.set('store', next.store);
    if (next.type !== 'all') s.set('type', next.type);
    const str = s.toString();
    return '/trending' + (str ? `?${str}` : '');
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Trending</h1>
      <p className={styles.lead}>{MODES[p.mode].hint}. Built from the daily snapshots GamePulse takes of every app.</p>

      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>List</span>
          {Object.entries(MODES).map(([k, m]) => (
            <Link key={k} className={p.mode === k ? styles.tabActive : styles.tab} href={q({ mode: k })}>{m.label}</Link>
          ))}
        </div>
        {p.mode !== 'installs' && (
          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>Store</span>
            {[['all', 'All'], ['android', 'Google Play'], ['ios', 'App Store']].map(([k, l]) => (
              <Link key={k} className={p.store === k ? styles.tabActive : styles.tab} href={q({ store: k })}>{l}</Link>
            ))}
          </div>
        )}
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Type</span>
          {[['all', 'All'], ['games', 'Games'], ['apps', 'Apps']].map(([k, l]) => (
            <Link key={k} className={p.type === k ? styles.tabActive : styles.tab} href={q({ type: k })}>{l}</Link>
          ))}
        </div>
      </div>

      <section className={styles.section}>
        {rows.length === 0 ? (
          <div className={styles.empty}>Nothing to show yet. Growth needs at least two daily snapshots of an app, so this fills in as the crawler keeps running.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>#</th><th>App</th><th>Category</th><th className={styles.num}>Installs/day</th><th className={styles.num}>Ratings/day</th>
                  <th className={styles.num}>Growth 7d</th><th className={styles.num}>Installs</th><th className={styles.num}>Revenue/mo</th><th>Released</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td className={styles.rankCell}>{r.rank}</td>
                    <td>
                      <Link href={r.path} className={styles.appCell}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className={styles.rowIcon} src={r.icon} alt="" loading="lazy" width={40} height={40} />
                        <span className={styles.rowBody}>
                          <span className={styles.rowTitle} style={{ display: 'block' }}>{r.title}</span>
                          <span className={styles.subText}>{r.store === 'ios' ? 'iOS' : 'Play'} · {r.developer}</span>
                        </span>
                      </Link>
                    </td>
                    <td>{r.category}</td>
                    <td className={styles.num}>{r.dailyInstalls != null ? compact(r.dailyInstalls) : '—'}</td>
                    <td className={styles.num}>{r.dailyRatings != null ? compact(Math.round(r.dailyRatings)) : '—'}</td>
                    <td className={`${styles.num} ${r.growth > 0 ? styles.up : ''}`}>{r.growth != null ? `+${r.growth.toFixed(1)}%` : '—'}</td>
                    <td className={styles.num}>{r.installs ? `${r.installsEstimated ? '~' : ''}${compact(r.installs)}` : '—'}</td>
                    <td className={styles.num}>{money(r.estMonthlyRevenue)}</td>
                    <td>{shortDate(r.releasedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
