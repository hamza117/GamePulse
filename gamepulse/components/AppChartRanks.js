import Link from 'next/link';
import { getAppChartRanks, getAppCountryRanks } from '@/lib/charts';
import { shortDate } from '@/lib/format';
import styles from '@/components/detail.module.css';

// "Chart positions" on an app page (server component, streamed inside Suspense)
export default async function AppChartRanks({ dbKey }) {
  const [charts, countries] = await Promise.all([getAppChartRanks(dbKey).catch(() => []), getAppCountryRanks(dbKey).catch(() => [])]);
  if (!charts.length && !countries.length) return null;
  return (
    <>
    {countries.length > 0 && (
      <section className={styles.section}>
        <div className={styles.sectionHead}><h2 className={styles.h2}>Ranks by country</h2><span className={styles.muted}>Latest game charts outside the US</span></div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Country</th><th>Chart</th><th className={styles.num}>Rank</th><th>Date</th></tr></thead>
            <tbody>
              {countries.slice(0, 40).map((c) => (
                <tr key={c.chart}>
                  <td>{c.countryName}</td>
                  <td><Link href={c.href}>{c.label}</Link></td>
                  <td className={styles.num}><strong>#{c.rank}</strong></td>
                  <td>{shortDate(c.day)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )}
    {charts.length > 0 && (
    <section className={styles.section}>
      <div className={styles.sectionHead}><h2 className={styles.h2}>Chart positions (US)</h2><span className={styles.muted}>Last 30 days</span></div>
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
    )}
    </>
  );
}
