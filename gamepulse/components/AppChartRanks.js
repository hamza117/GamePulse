import Link from 'next/link';
import { getAppChartRanks } from '@/lib/charts';
import { shortDate } from '@/lib/format';
import styles from '@/components/detail.module.css';

// "Chart positions" on an app page (server component, streamed inside Suspense)
export default async function AppChartRanks({ dbKey }) {
  const charts = await getAppChartRanks(dbKey).catch(() => []);
  if (!charts.length) return null;
  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}><h2 className={styles.h2}>Chart positions</h2><span className={styles.muted}>US store charts, last 30 days</span></div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr><th>Chart</th><th className={styles.num}>Rank</th><th className={styles.num}>Change</th><th className={styles.num}>Best</th><th className={styles.num}>Days charted</th><th>Last seen</th></tr>
          </thead>
          <tbody>
            {charts.slice(0, 15).map((c) => (
              <tr key={c.chart}>
                <td><Link href={c.href}>{c.label}</Link></td>
                <td className={styles.num}><strong>#{c.rank}</strong></td>
                <td className={`${styles.num} ${c.change > 0 ? styles.up : c.change < 0 ? styles.down : ''}`}>
                  {c.change == null ? '—' : c.change > 0 ? `▲ ${c.change}` : c.change < 0 ? `▼ ${-c.change}` : '='}
                </td>
                <td className={styles.num}>#{c.best}</td>
                <td className={styles.num}>{c.days}</td>
                <td>{shortDate(c.day)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
