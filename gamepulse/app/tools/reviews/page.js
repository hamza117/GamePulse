import Link from 'next/link';
import { search } from '@/lib/search';
import { getReviewInsights } from '@/lib/reviews';
import { getAppDetail } from '@/lib/appDetail';
import { appPath } from '@/lib/appKey';
import { shortDate } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata = {
  title: 'Review Insights | GamePulse',
  description: 'What players complain about and praise in a game’s newest reviews, its rating trend by week and by version.',
};

const pct = (x) => `${Math.round(x * 100)}%`;
const stars = (x) => (x == null ? '—' : `${x.toFixed(2)} ★`);
const tone = (avg) => (avg == null ? undefined : avg >= 4 ? '#4ade80' : avg >= 3 ? '#fbbf24' : '#f87171');

function Bar({ value, color }) {
  return (
    <span style={{ display: 'inline-block', width: 120, height: 8, borderRadius: 4, background: 'rgba(128,128,128,0.18)', verticalAlign: 'middle' }}>
      <span style={{ display: 'block', width: `${Math.min(100, value * 100)}%`, height: '100%', borderRadius: 4, background: color }} />
    </span>
  );
}

function Themes({ title, list, share, color, empty }) {
  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}><h2 className={styles.h2}>{title}</h2></div>
      {list.length === 0 ? (
        <div className={styles.empty}>{empty}</div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th>Theme</th><th>Share of reviews</th><th>Example</th></tr></thead>
            <tbody>
              {list.slice(0, 8).map((t) => (
                <tr key={t.key}>
                  <td style={{ whiteSpace: 'nowrap' }}><strong>{t.label}</strong></td>
                  <td style={{ whiteSpace: 'nowrap' }}><Bar value={t[share]} color={color} /> {pct(t[share])}</td>
                  <td className={styles.subText} style={{ fontStyle: 'italic' }}>{t.example ? `“${t.example}”` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default async function ReviewsPage({ searchParams }) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  let key = typeof sp.app === 'string' && /^(ios|android):.+/.test(sp.app) ? sp.app : null;
  let notice = null;
  if (!key && q) {
    const found = await search(q);
    key = (found.apps || [])[0]?.key || null;
    if (!key) notice = 'No app found.';
  }
  let data = null;
  let app = null;
  if (key) {
    const [, store, id] = key.match(/^(ios|android):(.+)$/);
    [data, app] = await Promise.all([
      getReviewInsights(store, id).catch(() => null),
      getAppDetail(store, id).catch(() => null),
    ]);
    if (!data || !data.count) notice = 'The store returned no reviews for this app.';
    app = app ? { title: app.title, icon: app.icon, developer: app.developer?.name || app.developer || '', path: appPath(store, id), score: app.score } : null;
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Review Insights</h1>
      <p className={styles.lead}>
        Reads up to 500 of a game&apos;s newest US reviews and shows what players complain about and praise, how its rating moves week
        by week, and how each version was received.
      </p>
      <form className={styles.filters} action="/tools/reviews" method="get" style={{ alignItems: 'center' }}>
        <input name="q" defaultValue={q} placeholder="Game or app: name, package / bundle ID or store link" className={styles.select} style={{ flex: 1, minWidth: 220, fontSize: 14, padding: '9px 12px' }} />
        <button type="submit" className={styles.btn}>Analyze</button>
      </form>
      {notice && <div className={styles.section}><div className={styles.empty}>{notice}</div></div>}
      {data && data.count > 0 && (
        <>
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              {app ? (
                <Link href={app.path} className={styles.appCell}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className={styles.rowIcon} src={app.icon} alt="" width={40} height={40} />
                  <span className={styles.rowBody}>
                    <span className={styles.rowTitle} style={{ display: 'block' }}>{app.title}</span>
                    <span className={styles.subText}>{data.store === 'ios' ? 'App Store' : 'Google Play'} · {app.developer}</span>
                  </span>
                </Link>
              ) : <span />}
              <span className={styles.muted}>{data.count} reviews, {shortDate(data.from)} – {shortDate(data.to)}</span>
            </div>
            <div className={styles.stats} style={{ marginBottom: 0 }}>
              <div className={styles.stat}><div className={styles.statLabel}>Recent average</div><div className={styles.statValue} style={{ color: tone(data.avg) }}>{stars(data.avg)}</div></div>
              {app?.score > 0 && <div className={styles.stat}><div className={styles.statLabel}>All-time rating</div><div className={styles.statValue}>{stars(app.score)}</div></div>}
              <div className={styles.stat}><div className={styles.statLabel}>Negative (1–2 ★)</div><div className={styles.statValue}>{pct(data.negative / data.count)}</div></div>
              <div className={styles.stat}><div className={styles.statLabel}>Positive (4–5 ★)</div><div className={styles.statValue}>{pct(data.positive / data.count)}</div></div>
              {data.replyRate != null && <div className={styles.stat}><div className={styles.statLabel}>Developer replies</div><div className={styles.statValue}>{pct(data.replyRate)}</div></div>}
            </div>
            <div style={{ marginTop: 14, display: 'grid', gap: 4 }}>
              {data.stars.map((s) => (
                <div key={s.stars} style={{ fontSize: 13 }}>
                  <span style={{ display: 'inline-block', width: 34 }}>{s.stars} ★</span>
                  <Bar value={s.count / data.count} color={s.stars >= 4 ? '#4ade80' : s.stars === 3 ? '#fbbf24' : '#f87171'} />{' '}
                  <span className={styles.muted}>{s.count}</span>
                </div>
              ))}
            </div>
          </section>

          <Themes title="What players complain about" list={data.complaints} share="negativeShare" color="#f87171" empty="Too few negative reviews to find themes." />
          <Themes title="What players like" list={data.praise} share="positiveShare" color="#4ade80" empty="Too few positive reviews to find themes." />

          {(data.negativePhrases.length > 0 || data.positivePhrases.length > 0) && (
            <section className={styles.section}>
              <div className={styles.sectionHead}><h2 className={styles.h2}>Recurring phrases</h2><span className={styles.muted}>Number of reviews using them</span></div>
              {[['In negative reviews', data.negativePhrases], ['In positive reviews', data.positivePhrases]].map(([label, list]) => list.length > 0 && (
                <div key={label} style={{ marginBottom: 12 }}>
                  <div className={styles.filterLabel} style={{ marginBottom: 6 }}>{label}</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {list.map((p) => <span key={p.phrase} className={styles.pill}>{p.phrase} · {p.count}</span>)}
                  </div>
                </div>
              ))}
            </section>
          )}

          <section className={styles.section}>
            <div className={styles.sectionHead}><h2 className={styles.h2}>Rating by week</h2></div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr><th>Week of</th><th className={styles.num}>Reviews</th><th className={styles.num}>Average</th></tr></thead>
                <tbody>
                  {data.byWeek.slice().reverse().map((w) => (
                    <tr key={w.week}><td>{shortDate(w.week)}</td><td className={styles.num}>{w.count}</td><td className={styles.num} style={{ color: tone(w.avg) }}>{stars(w.avg)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {data.byVersion.length > 0 && (
            <section className={styles.section}>
              <div className={styles.sectionHead}><h2 className={styles.h2}>Rating by version</h2><span className={styles.muted}>Versions with 5+ reviews, newest first</span></div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead><tr><th>Version</th><th className={styles.num}>Reviews</th><th className={styles.num}>Average</th><th className={styles.num}>Negative</th></tr></thead>
                  <tbody>
                    {data.byVersion.map((v) => (
                      <tr key={v.version}><td>{v.version}</td><td className={styles.num}>{v.count}</td><td className={styles.num} style={{ color: tone(v.avg) }}>{stars(v.avg)}</td><td className={styles.num}>{pct(v.negative)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className={styles.section}>
            <div className={styles.sectionHead}><h2 className={styles.h2}>Newest reviews</h2></div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <tbody>
                  {data.latest.map((r, i) => (
                    <tr key={i}>
                      <td style={{ whiteSpace: 'nowrap', color: tone(r.score) }}>{'★'.repeat(r.score)}</td>
                      <td>{r.text}</td>
                      <td className={styles.muted} style={{ whiteSpace: 'nowrap' }}>{shortDate(r.date)}{r.version ? ` · v${r.version}` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
