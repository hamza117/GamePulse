import Link from 'next/link';
import { getChart, getChartCategories, readChartParams, LISTS, COUNTRIES, countryName } from '@/lib/charts';
import { compact, money, shortDate } from '@/lib/format';
import ChartCategorySelect from '@/components/ChartCategorySelect';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Top Charts | GamePulse',
  description: 'Google Play and App Store top charts (free, paid, grossing) by category, with daily rank changes.',
};

function Move({ change }) {
  if (change == null) return null;
  if (change === 'new') return <span className={styles.moveNew}>NEW</span>;
  if (change > 0) return <span className={styles.moveUp}>▲ {change}</span>;
  if (change < 0) return <span className={styles.moveDown}>▼ {-change}</span>;
  return <span className={styles.moveSame}>–</span>;
}

export default async function TopChartsPage({ searchParams }) {
  const p = readChartParams(await searchParams);
  const [categories, chart] = await Promise.all([getChartCategories(p.store, p.list, p.country), getChart(p)]);
  const q = (change) => {
    const next = { ...p, ...change };
    return `/top-charts?${new URLSearchParams(next).toString()}`;
  };
  const catOptions = categories.some((c) => c.key === p.cat) ? categories : [{ key: p.cat, label: p.cat }, ...categories];

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Top Charts</h1>
      <p className={styles.lead}>
        The store charts as GamePulse reads them each day, with each app&apos;s move since the previous reading.
      </p>

      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Store</span>
          <Link className={p.store === 'play' ? styles.tabActive : styles.tab} href={q({ store: 'play', list: 'TOP_FREE', cat: 'GAME', country: p.country })}>Google Play</Link>
          <Link className={p.store === 'ios' ? styles.tabActive : styles.tab} href={q({ store: 'ios', list: 'TOP_FREE_IOS', cat: 'games', country: p.country })}>App Store</Link>
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Chart</span>
          {LISTS[p.store].map((l) => (
            <Link key={l.key} className={p.list === l.key ? styles.tabActive : styles.tab} href={q({ list: l.key })}>{l.label}</Link>
          ))}
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Category</span>
          <ChartCategorySelect options={catOptions} value={p.cat} baseQuery={{ store: p.store, list: p.list, country: p.country }} />
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Country</span>
          <ChartCategorySelect param="country" options={COUNTRIES} value={p.country} baseQuery={{ store: p.store, list: p.list, cat: p.cat }} />
        </div>
      </div>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 className={styles.h2}>{catOptions.find((c) => c.key === p.cat)?.label} · {LISTS[p.store].find((l) => l.key === p.list)?.label} · {countryName(p.country)}</h2>
          <span className={styles.muted}>
            {chart.live ? 'Live from the store · installs and revenue appear once GamePulse has saved this chart' : chart.day ? `Chart of ${shortDate(chart.day)}${chart.previousDay ? ` · moves vs ${shortDate(chart.previousDay)}` : ''}` : ''}
          </span>
        </div>
        {chart.rows.length === 0 ? (
          <div className={styles.empty}>
            No reading of this chart yet. The crawler saves each chart once a day; check back after its next run.
            {p.country !== 'us' && ' Other countries have game charts only (top free and top grossing on Google Play).'}
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>#</th><th></th><th>App</th><th>Category</th><th className={styles.num}>Installs</th>
                  <th className={styles.num}>Installs/day</th><th className={styles.num}>Rating</th><th className={styles.num}>Revenue/mo</th>
                </tr>
              </thead>
              <tbody>
                {chart.rows.map((r) => (
                  <tr key={r.key}>
                    <td className={styles.rankCell}>{r.rank}</td>
                    <td><Move change={r.change} /></td>
                    <td>
                      <Link href={r.path} className={styles.appCell}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className={styles.rowIcon} src={r.icon} alt="" loading="lazy" width={40} height={40} />
                        <span className={styles.rowBody}>
                          <span className={styles.rowTitle} style={{ display: 'block' }}>{r.title}</span>
                          <span className={styles.subText}>{r.developer}</span>
                        </span>
                      </Link>
                    </td>
                    <td>{r.category || '—'}</td>
                    <td className={styles.num}>{r.installs ? `${r.installsEstimated ? '~' : ''}${compact(r.installs)}` : '—'}</td>
                    <td className={styles.num}>{r.dailyInstalls != null ? compact(r.dailyInstalls) : '—'}</td>
                    <td className={styles.num}>{r.score > 0 ? `${r.score.toFixed(1)} ★` : '—'}</td>
                    <td className={styles.num}>{money(r.estMonthlyRevenue)}</td>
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
