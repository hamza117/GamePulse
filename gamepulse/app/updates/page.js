import Link from 'next/link';
import { getUpdates, readUpdatesParams, SIZES } from '@/lib/updates';
import { compact, ago } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'App Updates Timeline | GamePulse',
  description: 'Which apps and games shipped a new version most recently, on Google Play and the App Store.',
};

const dayLabel = (iso) => new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export default async function UpdatesPage({ searchParams }) {
  const p = readUpdatesParams(await searchParams);
  const rows = await getUpdates(p);
  const q = (change) => {
    const next = { ...p, ...change };
    const s = new URLSearchParams();
    if (next.store !== 'all') s.set('store', next.store);
    if (next.type !== 'all') s.set('type', next.type);
    if (next.size !== 'popular') s.set('size', next.size);
    const str = s.toString();
    return '/updates' + (str ? `?${str}` : '');
  };
  const days = [];
  for (const r of rows) {
    const d = r.updated.slice(0, 10);
    if (days[days.length - 1]?.day !== d) days.push({ day: d, items: [] });
    days[days.length - 1].items.push(r);
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Updates Timeline</h1>
      <p className={styles.lead}>Apps and games that shipped a new version most recently, newest first. Dates are the store&apos;s own update dates.</p>

      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Store</span>
          {[['all', 'All'], ['android', 'Google Play'], ['ios', 'App Store']].map(([k, l]) => (
            <Link key={k} className={p.store === k ? styles.tabActive : styles.tab} href={q({ store: k })}>{l}</Link>
          ))}
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Type</span>
          {[['all', 'All'], ['games', 'Games'], ['apps', 'Apps']].map(([k, l]) => (
            <Link key={k} className={p.type === k ? styles.tabActive : styles.tab} href={q({ type: k })}>{l}</Link>
          ))}
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Size</span>
          {Object.entries(SIZES).map(([k, s]) => (
            <Link key={k} className={p.size === k ? styles.tabActive : styles.tab} href={q({ size: k })}>{s.label}</Link>
          ))}
        </div>
      </div>

      {days.length === 0 && <div className={styles.section}><div className={styles.empty}>No updates found for these filters.</div></div>}
      {days.map((d) => (
        <section key={d.day} className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 className={styles.h2}>{dayLabel(d.day)}</h2>
            <span className={styles.muted}>{d.items.length} update{d.items.length === 1 ? '' : 's'}</span>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <tbody>
                {d.items.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <Link href={r.path} className={styles.appCell}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className={styles.rowIcon} src={r.icon} alt="" loading="lazy" width={40} height={40} />
                        <span className={styles.rowBody}>
                          <span className={styles.rowTitle} style={{ display: 'block' }}>{r.title}</span>
                          <span className={styles.subText}>{r.store === 'ios' ? 'iOS' : 'Play'} · {r.developer}{r.released ? ` · released ${ago(r.released)}` : ''}</span>
                        </span>
                      </Link>
                    </td>
                    <td>{r.version ? <span className={styles.pill}>v{r.version}</span> : '—'}</td>
                    <td>{r.category}</td>
                    <td className={styles.num} style={{ whiteSpace: 'nowrap' }}>{compact(r.ratings)} ratings</td>
                    <td className={styles.num} style={{ whiteSpace: 'nowrap' }}>{r.installs ? `${r.installsEstimated ? '~' : ''}${compact(r.installs)} installs` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
