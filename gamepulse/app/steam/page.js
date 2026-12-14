import Link from 'next/link';
import { getSteamList, TABS } from '@/lib/steam';
import { compact, shortDate, ago } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata = {
  title: 'Steam Charts | GamePulse',
  description: 'Steam’s most played games with live player counts, top sellers, new releases, upcoming games and sales.',
};

const price = (g) => (g.isFree ? 'Free' : g.price != null ? `$${g.price.toFixed(2)}` : '—');

export default async function SteamPage({ searchParams }) {
  const sp = await searchParams;
  const tab = Object.keys(TABS).includes(sp.tab) ? sp.tab : 'played';
  const { at, rows } = await getSteamList(tab);
  const played = tab === 'played';

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Steam Charts</h1>
      <p className={styles.lead}>
        PC games on Steam: the 100 most played games with how many people are playing right now, plus the store&apos;s top sellers, new
        releases, upcoming games and current sales. Refreshed every 3 hours{at ? `, last ${ago(at)}` : ''}.
      </p>
      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          {Object.entries(TABS).map(([k, l]) => (
            <Link key={k} className={tab === k ? styles.tabActive : styles.tab} href={k === 'played' ? '/steam' : `/steam?tab=${k}`}>{l}</Link>
          ))}
        </div>
      </div>
      <section className={styles.section}>
        {rows.length === 0 ? (
          <div className={styles.empty}>No Steam data yet. It is read every 3 hours; check back soon.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>#</th><th>Game</th>
                  {tab !== 'upcoming' && <th className={styles.num}>Playing now</th>}
                  {played && <th className={styles.num}>Daily peak</th>}
                  {tab !== 'upcoming' && <th className={styles.num}>vs 7 days ago</th>}
                  <th>Genres</th><th className={styles.num}>Price</th>
                  {tab !== 'upcoming' && <th className={styles.num} title={`Paid games: Steam recommendations × 30 (rough)`}>Est. sales</th>}
                  <th>Release</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((g) => {
                  const move = played && g.lastWeekRank ? g.lastWeekRank - g.position : null;
                  const change = g.players != null && g.players7 ? (g.players - g.players7) / g.players7 : null;
                  return (
                    <tr key={g.appid}>
                      <td className={styles.muted}>
                        {g.position}
                        {move ? <span style={{ marginLeft: 6, fontSize: 11, color: move > 0 ? '#4ade80' : '#f87171' }}>{move > 0 ? `▲${move}` : `▼${-move}`}</span> : null}
                      </td>
                      <td>
                        <Link href={`/steam/${g.appid}`} className={styles.appCell}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={g.image || '/logo.svg'} alt="" loading="lazy" width={92} height={43} style={{ borderRadius: 4, objectFit: 'cover' }} />
                          <span className={styles.rowBody}>
                            <span className={styles.rowTitle} style={{ display: 'block' }}>{g.name}</span>
                            <span className={styles.subText}>{g.developer}</span>
                          </span>
                        </Link>
                      </td>
                      {tab !== 'upcoming' && <td className={styles.num}><strong>{g.players != null ? compact(g.players) : '—'}</strong></td>}
                      {played && <td className={styles.num}>{g.peak != null ? compact(g.peak) : '—'}</td>}
                      {tab !== 'upcoming' && (
                        <td className={styles.num} style={{ color: change == null ? undefined : change >= 0 ? '#4ade80' : '#f87171' }}>
                          {change == null ? '—' : `${change >= 0 ? '+' : ''}${Math.round(change * 100)}%`}
                        </td>
                      )}
                      <td className={styles.subText}>{g.genres.slice(0, 3).join(', ')}</td>
                      <td className={styles.num}>
                        {g.discount ? <><span style={{ color: '#4ade80' }}>-{g.discount}%</span> {g.salePrice != null ? `$${g.salePrice.toFixed(2)}` : ''}</> : price(g)}
                      </td>
                      {tab !== 'upcoming' && <td className={styles.num}>{g.estSales ? compact(g.estSales) : '—'}</td>}
                      <td>{/^\d{4}-\d\d-\d\d$/.test(g.releaseDate || '') ? shortDate(g.releaseDate) : g.releaseDate || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className={styles.muted} style={{ fontSize: 12 }}>
        &quot;vs 7 days ago&quot; compares with GamePulse&apos;s own readings, so it fills in after a week. Sales estimates use the common
        rule of thumb of about 30 sales per Steam review; treat them as an order of magnitude. Gross revenue ≈ sales × price, before discounts, refunds and Steam’s cut.
      </p>
    </div>
  );
}
