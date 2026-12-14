import Link from 'next/link';
import { search } from '@/lib/search';
import { inspectApp } from '@/lib/keywordInspector';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata = {
  title: 'Keyword Inspector | GamePulse',
  description: 'Which searches a game or app ranks for in Google Play or the App Store, how hard each keyword is, and who leads it.',
};

const diffColor = (d) => (d == null ? undefined : d < 40 ? '#4ade80' : d < 70 ? '#fbbf24' : '#f87171');
const rankColor = (r) => (!r ? undefined : r <= 3 ? '#4ade80' : r <= 10 ? '#a3e635' : r <= 25 ? '#fbbf24' : undefined);

export default async function InspectorPage({ searchParams }) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  const extraRaw = typeof sp.kw === 'string' ? sp.kw : '';
  const extra = extraRaw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10);
  let key = typeof sp.app === 'string' && /^(ios|android):.+/.test(sp.app) ? sp.app : null;
  let notice = null;
  if (!key && q) {
    const found = await search(q);
    key = (found.apps || [])[0]?.key || null;
    if (!key) notice = 'No app found.';
  }
  let data = null;
  if (key) {
    const [, store, id] = key.match(/^(ios|android):(.+)$/);
    data = await inspectApp(store, id, extra).catch(() => null);
    if (!data) notice = 'This app is not in GamePulse yet. Open it once through search, then try again.';
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Keyword Inspector</h1>
      <p className={styles.lead}>
        Find the searches a game or app shows up for. GamePulse picks keywords from its title, category and description plus Google
        Play&apos;s autocomplete, searches each in the app&apos;s store (US) and shows where the app ranks, how hard the keyword is and who leads it.
      </p>
      <form className={styles.filters} action="/keywords/inspector" method="get" style={{ alignItems: 'center' }}>
        {key && <input type="hidden" name="app" value={key} />}
        {!key && <input name="q" defaultValue={q} placeholder="Game or app: name, package / bundle ID or store link" className={styles.select} style={{ flex: 2, minWidth: 220, fontSize: 14, padding: '9px 12px' }} />}
        <input name="kw" defaultValue={extraRaw} placeholder="Your own keywords, comma separated (optional)" className={styles.select} style={{ flex: 2, minWidth: 220, fontSize: 14, padding: '9px 12px' }} />
        <button type="submit" className={styles.btn}>Inspect</button>
        {key && <Link className={styles.btnGhost} href="/keywords/inspector">Other app</Link>}
      </form>
      {notice && <div className={styles.section}><div className={styles.empty}>{notice}</div></div>}
      {data && (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <Link href={data.app.path} className={styles.appCell}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.rowIcon} src={data.app.icon} alt="" width={40} height={40} />
              <span className={styles.rowBody}>
                <span className={styles.rowTitle} style={{ display: 'block' }}>{data.app.title}</span>
                <span className={styles.subText}>{data.app.store === 'ios' ? 'App Store' : 'Google Play'} · {data.app.category}</span>
              </span>
            </Link>
            <span className={styles.muted}>Ranks for {data.ranked} of {data.rows.length} keywords · top 10 for {data.top10}</span>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Keyword</th><th className={styles.num}>Rank</th><th className={styles.num}>Difficulty</th>
                  <th title="Google Play suggests this search, a sign people type it">Searched</th><th>From</th><th>#1 for this keyword</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.keyword}>
                    <td><Link href={`/keywords?q=${encodeURIComponent(r.keyword)}`}><strong>{r.keyword}</strong></Link></td>
                    <td className={styles.num} style={{ color: rankColor(r.rank) }}>
                      <strong>{r.rank ? `#${r.rank}` : r.checked ? `>${data.depth}` : '—'}</strong>
                    </td>
                    <td className={styles.num} style={{ color: diffColor(r.difficulty) }}>{r.difficulty ?? '—'}</td>
                    <td>{r.suggested == null ? '—' : r.suggested ? 'Yes' : 'No'}</td>
                    <td className={styles.subText}>{r.source}</td>
                    <td>
                      {r.leader && (
                        <Link href={r.leader.path} className={styles.appCell}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={r.leader.icon} alt="" width={24} height={24} style={{ borderRadius: 6 }} loading="lazy" />
                          <span className={styles.subText}>{r.leader.title}</span>
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.muted} style={{ fontSize: 12, marginTop: 10 }}>
            Difficulty 0–100 comes from how many ratings the top 10 apps for the keyword have (1M+ = 100). Google Play positions are read to
            #50, App Store to #100. Results are kept for 6 hours.
          </p>
        </section>
      )}
    </div>
  );
}
