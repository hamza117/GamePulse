import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSteamGame } from '@/lib/steam';
import SteamPlayersChart from '@/components/SteamPlayersChart';
import { compact, money, shortDate, fullNumber } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { appid } = await params;
  const g = await getSteamGame(appid).catch(() => null);
  return { title: g ? `${g.name} – Steam players and sales | GamePulse` : 'Steam game | GamePulse' };
}

export default async function SteamGamePage({ params }) {
  const { appid } = await params;
  const g = await getSteamGame(appid);
  if (!g) notFound();
  const release = /^\d{4}-\d\d-\d\d$/.test(g.releaseDate || '') ? shortDate(g.releaseDate) : g.releaseDate || '—';
  return (
    <div className={styles.page}>
      <p className={styles.muted} style={{ marginBottom: 8 }}><Link href="/steam">← Steam Charts</Link></p>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start', marginBottom: 18 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {g.image && <img src={g.image} alt="" width={300} height={140} style={{ borderRadius: 10, objectFit: 'cover', maxWidth: '100%' }} />}
        <div style={{ flex: 1, minWidth: 240 }}>
          <h1 className={styles.h1} style={{ marginBottom: 4 }}>{g.name}</h1>
          <p className={styles.muted}>{g.developer}{g.publisher && g.publisher !== g.developer ? ` · published by ${g.publisher}` : ''}</p>
          <p className={styles.lead} style={{ marginTop: 8 }}>{g.shortDescription}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {g.genres.map((x) => <span key={x} className={styles.pill}>{x}</span>)}
          </div>
          <a className={styles.btnGhost} href={`https://store.steampowered.com/app/${g.appid}/`} target="_blank" rel="noopener noreferrer">Open on Steam</a>
        </div>
      </div>
      <div className={styles.stats}>
        <div className={styles.stat}><div className={styles.statLabel}>Playing now</div><div className={styles.statValue}>{g.players != null ? fullNumber(g.players) : '—'}</div></div>
        <div className={styles.stat}><div className={styles.statLabel}>Best day seen</div><div className={styles.statValue}>{g.peak ? fullNumber(g.peak) : '—'}</div><div className={styles.statHint}>Since GamePulse started reading</div></div>
        <div className={styles.stat}><div className={styles.statLabel}>Price</div><div className={styles.statValue}>{g.isFree ? 'Free' : g.price != null ? `$${g.price.toFixed(2)}` : '—'}</div></div>
        <div className={styles.stat}><div className={styles.statLabel}>Release</div><div className={styles.statValue} style={{ fontSize: 18 }}>{release}</div></div>
        <div className={styles.stat}><div className={styles.statLabel}>Steam reviews</div><div className={styles.statValue}>{g.reviews != null ? compact(g.reviews) : '—'}</div></div>
        {g.estSales && (
          <div className={styles.stat}><div className={styles.statLabel}>Est. sales</div><div className={styles.statValue}>~{compact(g.estSales)}</div><div className={styles.statHint}>Gross ~{money(g.estGross)} (reviews × 30)</div></div>
        )}
        {g.metacritic && <div className={styles.stat}><div className={styles.statLabel}>Metacritic</div><div className={styles.statValue}>{g.metacritic}</div></div>}
      </div>
      <section className={styles.section}>
        <div className={styles.sectionHead}><h2 className={styles.h2}>Players per day</h2><span className={styles.muted}>Most players seen in each day&apos;s readings</span></div>
        {g.history.length ? <SteamPlayersChart data={g.history} /> : <div className={styles.empty}>No player history yet. GamePulse reads the most played games every 3 hours.</div>}
      </section>
    </div>
  );
}
