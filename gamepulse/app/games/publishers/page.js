import Link from 'next/link';
import { getGamePublishers } from '@/lib/gameStats';
import { compact, money, ago } from '@/lib/format';
import GameIcons from '@/components/GameIcons';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Top Game Publishers | GamePulse',
  description: 'Mobile game publishers ranked by estimated monthly revenue, with downloads, number of games and their biggest hits.',
};

const SORTS = { revenue: 'Revenue', downloads: 'Downloads', daily: 'Installs/day', games: 'Games', new90: 'New games' };

export default async function GamePublishersPage({ searchParams }) {
  const sp = await searchParams;
  const sort = Object.keys(SORTS).includes(sp.sort) ? sp.sort : 'revenue';
  const { at, publishers } = await getGamePublishers();
  const rows = [...publishers].sort((a, b) => b[sort] - a[sort]).slice(0, 200);

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Top Game Publishers</h1>
      <p className={styles.lead}>
        Game publishers on Google Play and the App Store, ranked by GamePulse&apos;s estimates across all their games. Recomputed daily{at ? ` (last: ${ago(at)})` : ''}.
      </p>
      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Rank by</span>
          {Object.entries(SORTS).map(([k, l]) => (
            <Link key={k} className={sort === k ? styles.tabActive : styles.tab} href={k === 'revenue' ? '/games/publishers' : `/games/publishers?sort=${k}`}>{l}</Link>
          ))}
        </div>
      </div>
      <section className={styles.section}>
        {rows.length === 0 ? (
          <div className={styles.empty}>No publisher statistics yet. They are computed once a day by the crawler.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>#</th><th>Publisher</th><th className={styles.num}>Games</th><th className={styles.num}>Revenue/mo</th><th className={styles.num}>Downloads/mo</th>
                  <th className={styles.num}>Installs/day</th><th className={styles.num}>Ratings</th><th className={styles.num}>New (90d)</th><th>Biggest games</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => (
                  <tr key={p.id}>
                    <td className={styles.rankCell}>{i + 1}</td>
                    <td>
                      <Link href={p.path} className={styles.rowTitle}>{p.name}</Link>
                      <span className={styles.subText} style={{ display: 'block' }}>
                        {[p.android ? `${p.android} on Google Play` : null, p.ios ? `${p.ios} on the App Store` : null].filter(Boolean).join(' · ')}
                      </span>
                    </td>
                    <td className={styles.num}>{compact(p.games)}</td>
                    <td className={styles.num}>{money(p.revenue)}</td>
                    <td className={styles.num}>~{compact(p.downloads)}</td>
                    <td className={styles.num}>{p.daily ? compact(p.daily) : '—'}</td>
                    <td className={styles.num}>{compact(p.ratings)}</td>
                    <td className={styles.num}>{p.new90 || '—'}</td>
                    <td><GameIcons apps={p.hits} /></td>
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
