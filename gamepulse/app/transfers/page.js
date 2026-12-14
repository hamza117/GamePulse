import Link from 'next/link';
import { getTransfers } from '@/lib/transfers';
import { compact, shortDate } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Ownership Transfers | GamePulse',
  description: 'Apps and games that moved to a new publisher or developer account: who bought what, and when.',
};

export default async function TransfersPage({ searchParams }) {
  const sp = await searchParams;
  const store = ['ios', 'android'].includes(sp.store) ? sp.store : 'all';
  const rows = await getTransfers({ store });

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Ownership Transfers</h1>
      <p className={styles.lead}>
        Apps that changed hands: GamePulse re-reads every app regularly, and when the store lists a different developer than
        before, the move shows up here (acquisitions, publishing deals, account moves).
      </p>
      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Store</span>
          {[['all', 'All'], ['android', 'Google Play'], ['ios', 'App Store']].map(([k, l]) => (
            <Link key={k} className={store === k ? styles.tabActive : styles.tab} href={k === 'all' ? '/transfers' : `/transfers?store=${k}`}>{l}</Link>
          ))}
        </div>
      </div>
      <section className={styles.section}>
        {rows.length === 0 ? (
          <div className={styles.empty}>No transfers detected yet. Detection started on Dec 14, 2026 and fills in as the daily refresh re-reads apps.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>App</th><th>From</th><th></th><th>To</th><th className={styles.num}>Installs</th><th className={styles.num}>Ratings</th><th>Detected</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <Link href={r.path} className={styles.appCell}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className={styles.rowIcon} src={r.icon} alt="" loading="lazy" width={40} height={40} />
                        <span className={styles.rowBody}>
                          <span className={styles.rowTitle} style={{ display: 'block' }}>{r.title}</span>
                          <span className={styles.subText}>{r.store === 'ios' ? 'iOS' : 'Play'} · {r.category}</span>
                        </span>
                      </Link>
                    </td>
                    <td><Link href={r.from.path}>{r.from.name}</Link></td>
                    <td className={styles.muted}>→</td>
                    <td><Link href={r.to.path}>{r.to.name}</Link></td>
                    <td className={styles.num}>{r.installs ? `${r.installsEstimated ? '~' : ''}${compact(r.installs)}` : '—'}</td>
                    <td className={styles.num}>{compact(r.ratings)}</td>
                    <td>{shortDate(r.detectedAt)}</td>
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
