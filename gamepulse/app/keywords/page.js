import { Suspense } from 'react';
import Link from 'next/link';
import { getKeywordReport, getAutocompletes, normalizeKeyword } from '@/lib/keywords';
import { compact, money } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function generateMetadata({ searchParams }) {
  const kw = normalizeKeyword((await searchParams).q);
  return {
    title: kw ? `"${kw}" keyword research | GamePulse` : 'Keyword Research | GamePulse',
    description: 'See which apps rank for a keyword on Google Play and the App Store, how established they are, and related searches.',
  };
}

const EXAMPLES = ['puzzle games', 'ai chat', 'photo editor', 'idle rpg', 'habit tracker', 'merge games'];

function Difficulty({ value }) {
  const color = value >= 70 ? 'var(--accent-rose)' : value >= 40 ? '#fbbf24' : 'var(--accent-emerald)';
  const label = value >= 70 ? 'Hard' : value >= 40 ? 'Medium' : 'Easy';
  return (
    <span style={{ color, fontWeight: 800 }}>
      {value}/100 · {label}
    </span>
  );
}

function StoreBlock({ title, data }) {
  const s = data.stats;
  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <h2 className={styles.h2}>{title}</h2>
        <span className={styles.muted}>Top {data.rows.length} search results (US)</span>
      </div>
      {data.rows.length === 0 ? (
        <div className={styles.empty}>The store returned no results for this keyword.</div>
      ) : (
        <>
          <div className={styles.stats} style={{ marginBottom: 14 }}>
            <div className={styles.stat}><div className={styles.statLabel}>Difficulty</div><div className={styles.statValue} style={{ fontSize: 16 }}><Difficulty value={s.difficulty} /></div></div>
            <div className={styles.stat}><div className={styles.statLabel}>Median ratings, top 10</div><div className={styles.statValue}>{compact(s.medianRatings)}</div></div>
            <div className={styles.stat}><div className={styles.statLabel}>Keyword in title, top 10</div><div className={styles.statValue}>{s.titleMatches}/10</div></div>
            <div className={styles.stat}><div className={styles.statLabel}>Avg rating, top 10</div><div className={styles.statValue}>{s.avgScore ? `${s.avgScore.toFixed(2)} ★` : '—'}</div></div>
            <div className={styles.stat}><div className={styles.statLabel}>Games in top 10</div><div className={styles.statValue}>{s.games}/10</div></div>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>#</th><th>App</th><th>Category</th><th className={styles.num}>Ratings</th><th className={styles.num}>Rating</th>
                  <th className={styles.num}>Installs</th><th className={styles.num}>Installs/day</th><th className={styles.num}>Revenue/mo</th></tr>
              </thead>
              <tbody>
                {data.rows.map((r) => {
                  const inner = (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className={styles.rowIcon} src={r.icon} alt="" loading="lazy" width={40} height={40} />
                      <span className={styles.rowBody}>
                        <span className={styles.rowTitle} style={{ display: 'block' }}>{r.title}</span>
                        <span className={styles.subText}>{r.developer}</span>
                      </span>
                    </>
                  );
                  return (
                    <tr key={r.key}>
                      <td className={styles.rankCell}>{r.rank}</td>
                      <td>{r.internal ? <Link href={r.path} className={styles.appCell}>{inner}</Link> : <a href={r.path} target="_blank" rel="noreferrer" className={styles.appCell}>{inner}</a>}</td>
                      <td>{r.category}</td>
                      <td className={styles.num}>{r.ratings != null ? compact(r.ratings) : '—'}</td>
                      <td className={styles.num}>{r.score > 0 ? `${r.score.toFixed(1)} ★` : '—'}</td>
                      <td className={styles.num}>{r.installs ? `${r.installsEstimated ? '~' : ''}${compact(r.installs)}` : '—'}</td>
                      <td className={styles.num}>{r.dailyInstalls != null ? compact(r.dailyInstalls) : '—'}</td>
                      <td className={styles.num}>{money(r.revenue)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

async function Autocompletes({ q }) {
  const groups = await getAutocompletes(q);
  if (!groups.length) return null;
  const total = groups.reduce((n, g) => n + g.terms.length, 0);
  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <h2 className={styles.h2}>Autocompletes A–Z</h2>
        <span className={styles.muted}>{total} long-tail searches Google Play suggests for “{q} a…z”</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 12 }}>
        {groups.map((g) => (
          <div key={g.letter}>
            <div className={styles.filterLabel} style={{ marginBottom: 6 }}>{q} {g.letter}…</div>
            {g.terms.map((t) => (
              <div key={t} style={{ fontSize: 13, padding: '3px 0' }}>
                <Link href={`/keywords?q=${encodeURIComponent(t)}`}>{t}</Link>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export default async function KeywordsPage({ searchParams }) {
  const q = normalizeKeyword((await searchParams).q);
  const report = q ? await getKeywordReport(q) : null;

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Keyword Research</h1>
      <p className={styles.lead}>
        Type a search term to see which apps rank for it on Google Play and the App Store right now, how hard it is to compete
        (difficulty is based on how many ratings the top 10 apps have), and what people also search for.
      </p>

      <form className={styles.filters} action="/keywords" method="get" style={{ alignItems: 'center' }}>
        <input name="q" defaultValue={q} placeholder="e.g. puzzle games" className={styles.select} style={{ flex: 1, minWidth: 220, fontSize: 14, padding: '9px 12px' }} />
        <button type="submit" className={styles.btn}>Analyze</button>
        {!q && (
          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>Try</span>
            {EXAMPLES.map((e) => (
              <Link key={e} className={styles.tab} href={`/keywords?q=${encodeURIComponent(e)}`}>{e}</Link>
            ))}
          </div>
        )}
      </form>

      {q && !report && <div className={styles.section}><div className={styles.empty}>Type at least 2 characters.</div></div>}
      {report && (
        <>
          {report.suggestions.length > 0 && (
            <section className={styles.section}>
              <div className={styles.sectionHead}><h2 className={styles.h2}>People also search for</h2><span className={styles.muted}>Google Play autocomplete</span></div>
              <div className={styles.filterGroup}>
                {report.suggestions.map((s) => (
                  <Link key={s} className={styles.tab} href={`/keywords?q=${encodeURIComponent(s)}`}>{s}</Link>
                ))}
              </div>
            </section>
          )}
          <StoreBlock title="Google Play" data={report.play} />
          <StoreBlock title="App Store" data={report.ios} />
          <Suspense fallback={<section className={styles.section}><div className={styles.empty}>Collecting A–Z autocompletes…</div></section>}>
            <Autocompletes q={report.keyword} />
          </Suspense>
        </>
      )}
    </div>
  );
}
