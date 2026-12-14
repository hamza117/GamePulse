import Link from 'next/link';
import { getRemovalStats } from '@/lib/removals';
import { compact, shortDate } from '@/lib/format';
import { ReleasesChart } from '@/components/StatsCharts';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'App Removal Stats | GamePulse',
  description: 'Apps and games removed from Google Play and the App Store: how many per day, which categories, and which apps.',
};

export default async function RemovalsPage() {
  const s = await getRemovalStats();
  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>App Removal Stats</h1>
      <p className={styles.lead}>
        Apps that vanished from the US stores in the last 60 days (pulled by the developer or taken down by the store). Detected when
        the daily refresh can no longer find an app; tracking started on Dec 14, 2026.
      </p>
      <div className={styles.stats}>
        <div className={styles.stat}><div className={styles.statLabel}>Removed from Google Play</div><div className={styles.statValue}>{compact(s.totals.android)}</div></div>
        <div className={styles.stat}><div className={styles.statLabel}>Removed from the App Store</div><div className={styles.statValue}>{compact(s.totals.ios)}</div></div>
      </div>

      {s.perDay.length > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHead}><h2 className={styles.h2}>Removals per day</h2></div>
          <ReleasesChart data={s.perDay} />
        </section>
      )}

      {s.categories.length > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHead}><h2 className={styles.h2}>Categories with the most removals</h2></div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Category</th><th>Store</th><th className={styles.num}>Apps removed</th><th className={styles.num}>Their ratings</th></tr></thead>
              <tbody>
                {s.categories.map((c) => (
                  <tr key={c.store + c.name}><td>{c.name}</td><td>{c.store === 'ios' ? 'App Store' : 'Google Play'}</td><td className={styles.num}>{c.apps}</td><td className={styles.num}>{compact(c.ratings)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className={styles.section}>
        <div className={styles.sectionHead}><h2 className={styles.h2}>Recently removed</h2></div>
        {s.recent.length === 0 ? (
          <div className={styles.empty}>No removals detected yet.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>App</th><th>Category</th><th className={styles.num}>Installs</th><th className={styles.num}>Ratings</th><th>Released</th><th>Removed</th></tr></thead>
              <tbody>
                {s.recent.map((r) => (
                  <tr key={r.key}>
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
                    <td className={styles.num}>{r.installs ? `${r.installsEstimated ? '~' : ''}${compact(r.installs)}` : '—'}</td>
                    <td className={styles.num}>{compact(r.ratings)}</td>
                    <td>{shortDate(r.releasedAt)}</td>
                    <td>{shortDate(r.removedAt)}</td>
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
