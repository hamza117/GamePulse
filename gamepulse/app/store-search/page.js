import Link from 'next/link';
import { getKeywordReport, normalizeKeyword } from '@/lib/keywords';
import StoreResultsTable from '@/components/StoreResultsTable';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata = {
  title: 'Real-Time Store Search | GamePulse',
  description: 'Search Google Play and the App Store live and see each result with installs, ratings and revenue estimates.',
};

export default async function StoreSearchPage({ searchParams }) {
  const sp = await searchParams;
  const q = normalizeKeyword(sp.q);
  const store = ['ios', 'android'].includes(sp.store) ? sp.store : 'all';
  const report = q ? await getKeywordReport(q) : null;
  const link = (s) => `/store-search?q=${encodeURIComponent(q)}${s === 'all' ? '' : `&store=${s}`}`;

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Real-Time Store Search</h1>
      <p className={styles.lead}>
        Searches Google Play and the App Store right now (US) and shows what a user would see, in store order, with our numbers for
        each app. Apps we did not know yet are added to GamePulse.
      </p>
      <form className={styles.filters} action="/store-search" method="get" style={{ alignItems: 'center' }}>
        <input name="q" defaultValue={q} placeholder="Search the stores, e.g. merge dragons" className={styles.select} style={{ flex: 1, minWidth: 220, fontSize: 14, padding: '9px 12px' }} />
        {store !== 'all' && <input type="hidden" name="store" value={store} />}
        <button type="submit" className={styles.btn}>Search</button>
        {q && (
          <div className={styles.filterGroup}>
            {[['all', 'Both stores'], ['android', 'Google Play'], ['ios', 'App Store']].map(([k, l]) => (
              <Link key={k} className={store === k ? styles.tabActive : styles.tab} href={link(k)}>{l}</Link>
            ))}
            <Link className={styles.tab} href={`/keywords?q=${encodeURIComponent(q)}`}>Keyword analysis →</Link>
          </div>
        )}
      </form>
      {report && (
        <>
          {store !== 'ios' && (
            <section className={styles.section}>
              <div className={styles.sectionHead}><h2 className={styles.h2}>Google Play</h2><span className={styles.muted}>{report.play.rows.length} results</span></div>
              {report.play.rows.length ? <StoreResultsTable rows={report.play.rows} /> : <div className={styles.empty}>No results.</div>}
            </section>
          )}
          {store !== 'android' && (
            <section className={styles.section}>
              <div className={styles.sectionHead}><h2 className={styles.h2}>App Store</h2><span className={styles.muted}>{report.ios.rows.length} results</span></div>
              {report.ios.rows.length ? <StoreResultsTable rows={report.ios.rows} /> : <div className={styles.empty}>No results.</div>}
            </section>
          )}
        </>
      )}
    </div>
  );
}
