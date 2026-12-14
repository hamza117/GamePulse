import Link from 'next/link';
import { getGameGenres, STORES, readStore } from '@/lib/gameStats';
import { compact, money, shortDate, ago } from '@/lib/format';
import GameIcons from '@/components/GameIcons';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Game Genres: Market by Genre | GamePulse',
  description: 'Every mobile game genre compared: number of games, new releases, estimated downloads and revenue per month, top and breakout games.',
};

function AppTable({ apps, empty }) {
  if (!apps.length) return <div className={styles.empty}>{empty}</div>;
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr><th>#</th><th>Game</th><th className={styles.num}>Downloads/mo</th><th className={styles.num}>Revenue/mo</th><th className={styles.num}>Installs/day</th><th className={styles.num}>Ratings</th><th>Released</th></tr>
        </thead>
        <tbody>
          {apps.map((a, i) => (
            <tr key={a.key}>
              <td className={styles.rankCell}>{i + 1}</td>
              <td>
                <Link href={a.path} className={styles.appCell}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={styles.rowIcon} src={a.icon} alt="" loading="lazy" width={40} height={40} />
                  <span className={styles.rowBody}>
                    <span className={styles.rowTitle} style={{ display: 'block' }}>{a.title}</span>
                    <span className={styles.subText}>{a.store === 'ios' ? 'App Store' : 'Google Play'}</span>
                  </span>
                </Link>
              </td>
              <td className={styles.num}>{a.downloads != null ? `~${compact(a.downloads)}` : '—'}</td>
              <td className={styles.num}>{money(a.revenue)}</td>
              <td className={styles.num}>{a.daily != null ? compact(a.daily) : '—'}</td>
              <td className={styles.num}>{compact(a.ratings)}</td>
              <td>{shortDate(a.releasedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function GameGenresPage({ searchParams }) {
  const sp = await searchParams;
  const store = readStore(sp.store);
  const { at, total, genres } = await getGameGenres(store);
  const pick = typeof sp.genre === 'string' ? genres.find((g) => g.name === sp.genre) : null;
  const q = (change) => {
    const next = { store, genre: pick?.name, ...change };
    const s = new URLSearchParams();
    if (next.store !== 'all') s.set('store', next.store);
    if (next.genre) s.set('genre', next.genre);
    const str = s.toString();
    return '/games/genres' + (str ? `?${str}` : '');
  };
  const explorer = (name) => `/app-market-explorer?type=games&category=${encodeURIComponent(name)}&sortBy=downloads${store !== 'all' ? `&store=${store}` : ''}`;

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>{pick ? `${pick.name} games` : 'Game Genres'}</h1>
      <p className={styles.lead}>
        {pick
          ? `The ${pick.name.toLowerCase()} genre: its biggest games and the strongest new releases of the last 90 days.`
          : 'Every game genre side by side: how many games, how many are new, and estimated downloads and revenue per month.'}{' '}
        Downloads and revenue are GamePulse estimates. Recomputed daily{at ? ` (last: ${ago(at)})` : ''}.
      </p>

      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Store</span>
          {STORES.map(([k, l]) => (
            <Link key={k} className={store === k ? styles.tabActive : styles.tab} href={q({ store: k })}>{l}</Link>
          ))}
        </div>
        {pick && (
          <div className={styles.filterGroup}>
            <Link className={styles.tab} href={q({ genre: undefined })}>← All genres</Link>
            {pick.name !== 'Other' && <Link className={styles.tab} href={explorer(pick.name)}>Every {pick.name.toLowerCase()} game in the Explorer</Link>}
          </div>
        )}
      </div>

      {pick ? (
        <>
          <div className={styles.stats}>
            {[
              ['Games', compact(pick.games)],
              ['New in 30 days', compact(pick.new30)],
              ['Downloads / month', `~${compact(pick.downloads)}`],
              ['Revenue / month', money(pick.revenue)],
              ['Revenue per download', pick.rpd != null ? `$${pick.rpd.toFixed(2)}` : '—'],
              ['Average rating', pick.score ? `${pick.score.toFixed(2)} ★` : '—'],
            ].map(([label, value]) => (
              <div key={label} className={styles.stat}><div className={styles.statLabel}>{label}</div><div className={styles.statValue}>{value}</div></div>
            ))}
          </div>
          <section className={styles.section}>
            <div className={styles.sectionHead}><h2 className={styles.h2}>Biggest games</h2><span className={styles.muted}>By estimated downloads per month</span></div>
            <AppTable apps={pick.top} empty="No estimates for this genre yet." />
          </section>
          <section className={styles.section}>
            <div className={styles.sectionHead}><h2 className={styles.h2}>Breakout new games</h2><span className={styles.muted}>Released in the last 90 days</span></div>
            <AppTable apps={pick.breakout} empty="No new game in this genre has an estimate yet." />
          </section>
        </>
      ) : (
        <>
          <div className={styles.stats}>
            {[
              ['Games tracked', compact(total.games)],
              ['New in 30 days', compact(total.new30)],
              ['Downloads / month', `~${compact(total.downloads)}`],
              ['Revenue / month', money(total.revenue)],
            ].map(([label, value]) => (
              <div key={label} className={styles.stat}><div className={styles.statLabel}>{label}</div><div className={styles.statValue}>{value}</div></div>
            ))}
          </div>
          <section className={styles.section}>
            {genres.length === 0 ? (
              <div className={styles.empty}>No game statistics yet. They are computed once a day by the crawler.</div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Genre</th><th className={styles.num}>Games</th><th className={styles.num}>New 30d</th><th className={styles.num}>Downloads/mo</th>
                      <th className={styles.num}>Revenue/mo</th><th className={styles.num}>Rev/download</th><th className={styles.num}>Avg rating</th><th>Top games</th><th>Breakout new games</th>
                    </tr>
                  </thead>
                  <tbody>
                    {genres.map((g) => (
                      <tr key={g.name}>
                        <td><Link href={q({ genre: g.name })} className={styles.rowTitle}>{g.name}</Link></td>
                        <td className={styles.num}>{compact(g.games)}</td>
                        <td className={styles.num}>{compact(g.new30)}</td>
                        <td className={styles.num}>~{compact(g.downloads)}</td>
                        <td className={styles.num}>{money(g.revenue)}</td>
                        <td className={styles.num}>{g.rpd != null ? `$${g.rpd.toFixed(2)}` : '—'}</td>
                        <td className={styles.num}>{g.score ? g.score.toFixed(2) : '—'}</td>
                        <td><GameIcons apps={g.top.slice(0, 4)} /></td>
                        <td><GameIcons apps={g.breakout.slice(0, 4)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
