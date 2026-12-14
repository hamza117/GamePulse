import Link from 'next/link';
import { search } from '@/lib/search';
import { getAppAdNetworks, getAdNetworkStats } from '@/lib/adNetworks';
import { developerPath } from '@/lib/appKey';
import { ago } from '@/lib/format';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const metadata = {
  title: 'Ad Network Intelligence | GamePulse',
  description: 'Which ad networks top mobile game developers work with, and the ad networks and mediation of any app, read from app-ads.txt.',
};

function Bar({ value }) {
  return (
    <span style={{ display: 'inline-block', width: 140, height: 8, borderRadius: 4, background: 'rgba(128,128,128,0.18)', verticalAlign: 'middle' }}>
      <span style={{ display: 'block', width: `${Math.min(100, value * 100)}%`, height: '100%', borderRadius: 4, background: '#a78bfa' }} />
    </span>
  );
}

export default async function AdNetworksPage({ searchParams }) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  let key = typeof sp.app === 'string' && /^(ios|android):.+/.test(sp.app) ? sp.app : null;
  let notice = null;
  if (!key && q) {
    const found = await search(q);
    key = (found.apps || [])[0]?.key || null;
    if (!key) notice = 'No app found.';
  }
  let one = null;
  if (key) {
    const [, store, id] = key.match(/^(ios|android):(.+)$/);
    one = await getAppAdNetworks(store, id).catch(() => null);
    if (!one?.website) notice = 'The store listing of this app links no developer website, so there is no app-ads.txt to read.';
    else if (!one.ads?.lines) notice = `No app-ads.txt found on ${one.ads?.domain || one.website}. The developer may not show ads, or keeps the file elsewhere.`;
  }
  const stats = key ? null : await getAdNetworkStats().catch(() => null);

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Ad Network Intelligence</h1>
      <p className={styles.lead}>
        Every developer that sells ad space lists its ad networks in a public <code>app-ads.txt</code> file on its website. GamePulse reads
        those files to show which networks the top grossing game developers use, or the networks of any app you look up.
      </p>
      <form className={styles.filters} action="/tools/ad-networks" method="get" style={{ alignItems: 'center' }}>
        <input name="q" defaultValue={q} placeholder="Game or app: name, package / bundle ID or store link" className={styles.select} style={{ flex: 1, minWidth: 220, fontSize: 14, padding: '9px 12px' }} />
        <button type="submit" className={styles.btn}>Look up</button>
        {key && <Link className={styles.btnGhost} href="/tools/ad-networks">Market view</Link>}
      </form>
      {notice && <div className={styles.section}><div className={styles.empty}>{notice}</div></div>}

      {one?.ads?.lines > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHead}>
            {one.app ? (
              <Link href={one.app.path} className={styles.appCell}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={styles.rowIcon} src={one.app.icon} alt="" width={40} height={40} />
                <span className={styles.rowBody}>
                  <span className={styles.rowTitle} style={{ display: 'block' }}>{one.app.title}</span>
                  <span className={styles.subText}>{one.app.developer}</span>
                </span>
              </Link>
            ) : <span />}
            <a className={styles.muted} href={one.ads.url} target="_blank" rel="noopener noreferrer">{one.ads.domain}/app-ads.txt · {one.ads.lines} lines</a>
          </div>
          <div className={styles.stats}>
            <div className={styles.stat}><div className={styles.statLabel}>Direct networks</div><div className={styles.statValue}>{one.ads.directCount}</div></div>
            <div className={styles.stat}><div className={styles.statLabel}>Ad systems listed</div><div className={styles.statValue}>{one.ads.networks.length}</div></div>
            <div className={styles.stat}><div className={styles.statLabel}>Likely mediation</div><div className={styles.statValue} style={{ fontSize: 16 }}>{one.ads.mediation.join(', ') || '—'}</div></div>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead><tr><th>Network</th><th className={styles.num}>Direct accounts</th><th className={styles.num}>Reseller lines</th><th>Domains</th></tr></thead>
              <tbody>
                {one.ads.networks.slice(0, 60).map((n) => (
                  <tr key={n.name}>
                    <td>{n.known ? <strong>{n.name}</strong> : n.name}</td>
                    <td className={styles.num}>{n.direct || '—'}</td>
                    <td className={styles.num}>{n.reseller || '—'}</td>
                    <td className={styles.subText}>{n.domains.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.muted} style={{ fontSize: 12, marginTop: 10 }}>
            Direct: the developer has its own account with the network. Reseller: the ad space is sold through a partner, usually an exchange
            connected to the mediation platform. The file covers all apps of the developer, not just this one.
          </p>
        </section>
      )}

      {stats && (
        <>
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className={styles.h2}>Networks of top grossing game developers</h2>
              <span className={styles.muted}>
                {stats.withFile} of {stats.checked} developers publish app-ads.txt
                {stats.pending > 0 ? ` · ${stats.pending} more being checked, reload in a moment` : ` · ${ago(stats.at)}`}
              </span>
            </div>
            {stats.networks.length === 0 ? (
              <div className={styles.empty}>No app-ads.txt files could be read yet.</div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead><tr><th>Network</th><th>Developers with a direct account</th><th className={styles.num}>Listed at all</th><th>For example</th></tr></thead>
                  <tbody>
                    {stats.networks.slice(0, 30).map((n) => (
                      <tr key={n.name}>
                        <td><strong>{n.name}</strong></td>
                        <td style={{ whiteSpace: 'nowrap' }}><Bar value={n.direct / Math.max(1, stats.withFile)} /> {n.direct} ({Math.round((n.direct / Math.max(1, stats.withFile)) * 100)}%)</td>
                        <td className={styles.num}>{n.any}</td>
                        <td className={styles.subText}>{n.publishers.slice(0, 4).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {stats.mediation.length > 0 && (
            <section className={styles.section}>
              <div className={styles.sectionHead}><h2 className={styles.h2}>Mediation hints</h2><span className={styles.muted}>Developers with a direct account on each platform</span></div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {stats.mediation.map((m) => <span key={m.name} className={styles.pill}>{m.name} · {m.count}</span>)}
              </div>
            </section>
          )}
          <section className={styles.section}>
            <div className={styles.sectionHead}><h2 className={styles.h2}>Developers checked</h2></div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead><tr><th>Developer</th><th>Top game</th><th className={styles.num}>Direct networks</th><th>Mediation hints</th><th>app-ads.txt</th></tr></thead>
                <tbody>
                  {stats.developers.map((d) => (
                    <tr key={d.devId}>
                      <td><Link href={developerPath(d.devId)}>{d.dev}</Link></td>
                      <td>
                        <Link href={d.path} className={styles.appCell}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={d.icon} alt="" width={24} height={24} style={{ borderRadius: 6 }} loading="lazy" />
                          <span className={styles.subText}>{d.game}</span>
                        </Link>
                      </td>
                      <td className={styles.num}>{d.lines ? d.direct : '—'}</td>
                      <td className={styles.subText}>{d.mediation.join(', ')}</td>
                      <td className={styles.subText}>{d.lines ? `${d.domain} · ${d.lines} lines` : 'not found'}</td>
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
