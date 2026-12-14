import Link from 'next/link';
import { getStoreStats } from '@/lib/storeStats';
import { compact, money, ago } from '@/lib/format';
import { ReleasesChart, BucketChart } from '@/components/StatsCharts';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Store Statistics | GamePulse',
  description: 'Google Play vs App Store in numbers: apps, games, releases per month, prices, ratings, update activity and removed apps.',
};

const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');

export default async function StoreStatsPage() {
  const s = await getStoreStats();
  const { android: A, ios: I } = s.stores;
  const rows = [
    ['Apps & games tracked', compact(A.apps), compact(I.apps)],
    ['Games', `${compact(A.games)} (${pct(A.games, A.apps)})`, `${compact(I.games)} (${pct(I.games, I.apps)})`],
    ['Paid', `${compact(A.paid)} (${pct(A.paid, A.apps)})`, `${compact(I.paid)} (${pct(I.paid, I.apps)})`],
    ['In-app purchases', `${compact(A.iap)} (${pct(A.iap, A.apps)})`, 'Not published by Apple'],
    ['Contain ads', `${compact(A.ads)} (${pct(A.ads, A.apps)})`, 'Not published by Apple'],
    ['Average rating', A.avgScore ? `${A.avgScore.toFixed(2)} ★` : '—', I.avgScore ? `${I.avgScore.toFixed(2)} ★` : '—'],
    ['Ratings, total', compact(A.ratings), compact(I.ratings)],
    ['Installs, total', compact(A.installs), `~${compact(I.estInstalls)} (estimated)`],
    ['Revenue / month (est.)', money(A.revenue), money(I.revenue)],
    ['Removed from the store', `${compact(A.removed)} (${compact(A.removed30)} in the last 30 days)`, `${compact(I.removed)} (${compact(I.removed30)} in the last 30 days)`],
  ];

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Store Statistics</h1>
      <p className={styles.lead}>
        Google Play and the App Store compared across every app GamePulse tracks. Recomputed daily
        {s.at ? ` (last: ${ago(s.at)})` : ''}.
      </p>

      <section className={styles.section}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th></th><th>Google Play</th><th>App Store</th></tr>
            </thead>
            <tbody>
              {rows.map(([label, a, i]) => (
                <tr key={label}><td className={styles.muted}>{label}</td><td>{a}</td><td>{i}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}><h2 className={styles.h2}>New releases per month</h2><span className={styles.muted}>Apps we track, by release month</span></div>
        <ReleasesChart data={s.releases} />
      </section>

      <div className={styles.twoCol}>
        <section className={styles.section}>
          <div className={styles.sectionHead}><h2 className={styles.h2}>Price</h2></div>
          <BucketChart labels={['Free', '<$1', '$1–5', '$5–10', '$10+']} android={A.price} ios={I.price} />
        </section>
        <section className={styles.section}>
          <div className={styles.sectionHead}><h2 className={styles.h2}>Star rating</h2></div>
          <BucketChart labels={['None', '<3', '3–4', '4–4.5', '4.5+']} android={A.rating} ios={I.rating} />
        </section>
      </div>

      <section className={styles.section}>
        <div className={styles.sectionHead}><h2 className={styles.h2}>Last update</h2><span className={styles.muted}>How recently apps shipped a new version</span></div>
        <BucketChart labels={['< 30 days', '30–90 days', '3–12 months', '> 1 year']} android={A.updated} ios={I.updated} />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}><h2 className={styles.h2}>Categories</h2></div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr><th>Category</th><th>Store</th><th className={styles.num}>Apps</th><th className={styles.num}>Paid</th><th className={styles.num}>Avg rating</th>
                <th className={styles.num}>Ratings</th><th className={styles.num}>Installs</th><th className={styles.num}>Revenue/mo</th></tr>
            </thead>
            <tbody>
              {s.categories.map((c) => (
                <tr key={`${c.store}:${c.name}:${c.isGame}`}>
                  <td>{c.name}</td>
                  <td>{c.store === 'ios' ? 'App Store' : 'Google Play'}</td>
                  <td className={styles.num}>{c.apps.toLocaleString('en-US')}</td>
                  <td className={styles.num}>{pct(c.paid, c.apps)}</td>
                  <td className={styles.num}>{c.avgScore ? c.avgScore.toFixed(2) : '—'}</td>
                  <td className={styles.num}>{compact(c.ratings)}</td>
                  <td className={styles.num}>{c.installs ? `${c.store === 'ios' ? '~' : ''}${compact(c.installs)}` : '—'}</td>
                  <td className={styles.num}>{money(c.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}><h2 className={styles.h2}>Developers with the most apps</h2></div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>#</th><th>Developer</th><th className={styles.num}>Apps</th><th className={styles.num}>Ratings</th></tr></thead>
            <tbody>
              {s.developers.map((d, i) => (
                <tr key={d.path}>
                  <td className={styles.rankCell}>{i + 1}</td>
                  <td><Link href={d.path}>{d.name}</Link></td>
                  <td className={styles.num}>{d.apps}</td>
                  <td className={styles.num}>{compact(d.ratings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
