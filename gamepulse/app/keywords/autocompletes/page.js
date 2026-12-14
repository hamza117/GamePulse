import Link from 'next/link';
import { getAutocompletes, getKeywordReport, normalizeKeyword } from '@/lib/keywords';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata = {
  title: 'Keyword Autocompletes | GamePulse',
  description: 'Every search Google Play suggests for a keyword, from a to z: find long-tail keywords for ASO.',
};

export default async function AutocompletesPage({ searchParams }) {
  const q = normalizeKeyword((await searchParams).q);
  const [groups, report] = q ? await Promise.all([getAutocompletes(q), getKeywordReport(q)]) : [[], null];
  const base = report?.suggestions || [];
  const total = groups.reduce((n, g) => n + g.terms.length, 0) + base.length;

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Keyword Autocompletes</h1>
      <p className={styles.lead}>
        What Google Play suggests as people type your keyword, then your keyword followed by each letter a–z. These are real searches
        people make, the usual source of long-tail keywords.
      </p>
      <form className={styles.filters} action="/keywords/autocompletes" method="get" style={{ alignItems: 'center' }}>
        <input name="q" defaultValue={q} placeholder="e.g. word game" className={styles.select} style={{ flex: 1, minWidth: 220, fontSize: 14, padding: '9px 12px' }} />
        <button type="submit" className={styles.btn}>Get suggestions</button>
      </form>
      {q && (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 className={styles.h2}>{total} suggestions for “{q}”</h2>
            <Link className={styles.tab} href={`/keywords?q=${encodeURIComponent(q)}`}>Analyze “{q}” →</Link>
          </div>
          {base.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div className={styles.filterLabel} style={{ marginBottom: 6 }}>{q}…</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {base.map((t) => <Link key={t} className={styles.tab} href={`/keywords?q=${encodeURIComponent(t)}`}>{t}</Link>)}
              </div>
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 14 }}>
            {groups.map((g) => (
              <div key={g.letter}>
                <div className={styles.filterLabel} style={{ marginBottom: 6 }}>{q} {g.letter}…</div>
                {g.terms.map((t) => (
                  <div key={t} style={{ fontSize: 13, padding: '3px 0' }}><Link href={`/keywords?q=${encodeURIComponent(t)}`}>{t}</Link></div>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
