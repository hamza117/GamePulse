import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { getSoftLaunches, VIEWS, TEST_MARKETS } from '@/lib/softLaunch';
import { countryName } from '@/lib/charts';
import { shortDate } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Soft Launch Tracker | GamePulse',
  description: 'Mobile games in soft launch: charting in test markets like Canada, Australia and the Philippines before their worldwide release.',
};

const STORES = [['all', 'All stores'], ['android', 'Google Play'], ['ios', 'App Store']];

export default async function SoftLaunchPage({ searchParams }) {
  const sp = await searchParams;
  const view = Object.keys(VIEWS).includes(sp.view) ? sp.view : 'soft';
  const store = ['android', 'ios'].includes(sp.store) ? sp.store : 'all';
  const rows = await getSoftLaunches({ view, store });
  const q = (change) => {
    const next = { view, store, ...change };
    const s = new URLSearchParams();
    if (next.view !== 'soft') s.set('view', next.view);
    if (next.store !== 'all') s.set('store', next.store);
    const str = s.toString();
    return '/games/soft-launch' + (str ? `?${str}` : '');
  };
  const leads = {
    soft: `Games charting in common test markets (${TEST_MARKETS.map(countryName).join(', ')}) that are not in the US store yet. Studios test new games there before releasing them worldwide.`,
    global: 'Games GamePulse first saw abroad that are now out in the US store too: they finished their soft launch.',
    regional: 'Games charting only in markets that are not typical test markets (for example only Japan or Korea). Most are regional releases rather than soft launches.',
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Soft Launch Tracker</h1>
      <p className={styles.lead}>{leads[view]} Built from the game charts of 20 countries, read through the day.</p>
      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Show</span>
          {Object.entries(VIEWS).map(([k, l]) => (
            <Link key={k} className={view === k ? styles.tabActive : styles.tab} href={q({ view: k })}>{l}</Link>
          ))}
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Store</span>
          {STORES.map(([k, l]) => (
            <Link key={k} className={store === k ? styles.tabActive : styles.tab} href={q({ store: k })}>{l}</Link>
          ))}
        </div>
      </div>
      <section className={styles.section}>
        {rows.length === 0 ? (
          <div className={styles.empty}>Nothing here yet. The list fills in as the crawler reads other countries&apos; game charts during the day.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Game</th><th>Genre</th><th>Countries</th><th className={styles.num}>Best rank</th><th>Released</th>
                  <th>{view === 'global' ? 'In the US since' : 'First seen'}</th><th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const cell = (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className={styles.rowIcon} src={r.icon || '/logo.svg'} alt="" loading="lazy" width={40} height={40} />
                      <span className={styles.rowBody}>
                        <span className={styles.rowTitle} style={{ display: 'block' }}>{r.title}</span>
                        <span className={styles.subText}>{r.store === 'ios' ? 'App Store' : 'Google Play'} · {r.developer}</span>
                      </span>
                    </>
                  );
                  return (
                    <tr key={r.key}>
                      <td>{r.path ? <Link href={r.path} className={styles.appCell}>{cell}</Link> : <span className={styles.appCell}>{cell}</span>}</td>
                      <td>{r.genre}</td>
                      <td style={{ maxWidth: 260 }}>{r.countryNames.join(', ')}</td>
                      <td className={styles.num}>{r.bestRank ? `#${r.bestRank}` : '—'}</td>
                      <td>{shortDate(r.releasedAt)}</td>
                      <td>{shortDate(view === 'global' ? r.globalAt : r.firstSeen)}</td>
                      <td>
                        {r.url && (
                          <a href={r.url} target="_blank" rel="noopener noreferrer" title="Open in the store" aria-label="Open in the store">
                            <ExternalLink size={15} />
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
