import Link from 'next/link';
import { search } from '@/lib/search';
import { getLocalization } from '@/lib/localization';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;
export const metadata = {
  title: 'Localization Hub | GamePulse',
  description: 'Which languages an App Store app supports, and which languages the top grossing apps cover that it does not.',
};

export default async function LocalizationPage({ searchParams }) {
  const sp = await searchParams;
  let bundle = typeof sp.app === 'string' && sp.app.startsWith('ios:') ? sp.app.slice(4) : null;
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  let notice = null;
  if (!bundle && q) {
    const found = await search(q);
    const ios = (found.apps || []).find((a) => a.store === 'ios');
    if (ios) bundle = ios.key.slice(4);
    else notice = (found.apps || []).length ? 'Only App Store apps can be checked: Google Play does not publish the languages an app supports.' : 'No app found.';
  }
  const data = bundle ? await getLocalization(bundle) : null;
  if (bundle && !data) notice = 'Apple did not return this app (it may not be in the US App Store).';

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Localization Hub</h1>
      <p className={styles.lead}>
        See which languages an App Store app is available in, and which languages most top grossing apps of its kind support that it
        does not, the usual first step when planning localization.
      </p>
      <form className={styles.filters} action="/tools/localization" method="get" style={{ alignItems: 'center' }}>
        <input name="q" defaultValue={q} placeholder="App Store app: name, bundle ID or apps.apple.com link" className={styles.select} style={{ flex: 1, minWidth: 220, fontSize: 14, padding: '9px 12px' }} />
        <button type="submit" className={styles.btn}>Check</button>
      </form>
      {notice && <div className={styles.section}><div className={styles.empty}>{notice}</div></div>}
      {data && (
        <>
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <Link href={data.app.path} className={styles.appCell}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={styles.rowIcon} src={data.app.icon} alt="" width={40} height={40} />
                <span className={styles.rowBody}>
                  <span className={styles.rowTitle} style={{ display: 'block' }}>{data.app.title}</span>
                  <span className={styles.subText}>{data.app.developer}</span>
                </span>
              </Link>
              <span className={styles.muted}>
                {data.app.sizeMb ? `${data.app.sizeMb} MB · ` : ''}iOS {data.app.minOs}+ · {data.app.devices} device models
              </span>
            </div>
            <div className={styles.filterLabel} style={{ marginBottom: 8 }}>{data.app.languages.length} languages</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {data.app.languages.map((l) => <span key={l.code} className={styles.pill}>{l.name}</span>)}
            </div>
          </section>

          {data.missing.length > 0 && (
            <section className={styles.section}>
              <div className={styles.sectionHead}>
                <h2 className={styles.h2}>Languages to consider</h2>
                <span className={styles.muted}>Supported by many top grossing {data.peerType}, missing here</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {data.missing.map((l) => (
                  <span key={l.code} className={styles.pillTag}>{l.name} · {Math.round(l.share * 100)}% of top apps</span>
                ))}
              </div>
            </section>
          )}

          {data.peers.length > 0 && (
            <section className={styles.section}>
              <div className={styles.sectionHead}><h2 className={styles.h2}>Top grossing {data.peerType}: languages supported</h2></div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <tbody>
                    {data.peers.map((p) => (
                      <tr key={p.path}>
                        <td>
                          <Link href={p.path} className={styles.appCell}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img className={styles.rowIcon} src={p.icon} alt="" loading="lazy" width={40} height={40} />
                            <span className={styles.rowTitle}>{p.title}</span>
                          </Link>
                        </td>
                        <td className={styles.num}>{p.languages} languages</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
