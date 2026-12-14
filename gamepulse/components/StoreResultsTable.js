import Link from 'next/link';
import { compact, money } from '@/lib/format';
import styles from './detail.module.css';

// Ranked store search results (live Google Play / App Store search), used by store search and keyword pages
export default function StoreResultsTable({ rows }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr><th>#</th><th>App</th><th>Category</th><th className={styles.num}>Ratings</th><th className={styles.num}>Rating</th>
            <th className={styles.num}>Installs</th><th className={styles.num}>Installs/day</th><th className={styles.num}>Revenue/mo</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const inner = (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={styles.rowIcon} src={r.icon} alt="" loading="lazy" width={40} height={40} />
                <span className={styles.rowBody}>
                  <span className={styles.rowTitle} style={{ display: 'block' }}>{r.title}</span>
                  <span className={styles.subText}>{r.developer}</span>
                </span>
              </>
            );
            return (
              <tr key={r.key}>
                <td className={styles.rankCell}>{r.rank}</td>
                <td>{r.internal ? <Link href={r.path} className={styles.appCell}>{inner}</Link> : <a href={r.path} target="_blank" rel="noreferrer" className={styles.appCell}>{inner}</a>}</td>
                <td>{r.category}</td>
                <td className={styles.num}>{r.ratings != null ? compact(r.ratings) : '—'}</td>
                <td className={styles.num}>{r.score > 0 ? `${r.score.toFixed(1)} ★` : '—'}</td>
                <td className={styles.num}>{r.installs ? `${r.installsEstimated ? '~' : ''}${compact(r.installs)}` : '—'}</td>
                <td className={styles.num}>{r.dailyInstalls != null ? compact(r.dailyInstalls) : '—'}</td>
                <td className={styles.num}>{money(r.revenue)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
