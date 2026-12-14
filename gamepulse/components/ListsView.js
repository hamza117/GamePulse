'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trash2, Plus, GitCompare } from 'lucide-react';
import { readLists, writeLists, onListsChange, createList } from '@/lib/watchlist';
import { compact, money, shortDate } from '@/lib/format';
import styles from './detail.module.css';

const change = (now, then) => {
  if (!now || !then) return null;
  return now - then;
};

export default function ListsView() {
  const [lists, setLists] = useState(null);
  const [active, setActive] = useState('default');
  const [stats, setStats] = useState({});

  useEffect(() => {
    setLists(readLists());
    return onListsChange(setLists);
  }, []);

  const list = lists?.find((l) => l.id === active) || lists?.[0];
  const keys = list?.items.map((i) => i.key).join(',') || '';

  useEffect(() => {
    if (!keys) return;
    fetch(`/api/apps?keys=${encodeURIComponent(keys)}`)
      .then((r) => r.json())
      .then((j) => setStats(Object.fromEntries((j.apps || []).map((a) => [a.key, a]))))
      .catch(() => {});
  }, [keys]);

  if (!lists) return null;
  const update = (fn) => writeLists(lists.map((l) => (l.id === list.id ? fn(l) : l)));

  return (
    <>
      <div className={styles.filters} style={{ alignItems: 'center' }}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Lists</span>
          {lists.map((l) => (
            <button key={l.id} type="button" className={l.id === list.id ? styles.tabActive : styles.tab} onClick={() => setActive(l.id)}>
              {l.name} ({l.items.length})
            </button>
          ))}
          <button
            type="button"
            className={styles.tab}
            style={{ whiteSpace: 'nowrap' }}
            onClick={() => {
              const name = window.prompt('Name of the new list');
              if (name) setActive(createList(name).id);
            }}
          >
            <Plus size={13} style={{ verticalAlign: -2 }} /> New list
          </button>
        </div>
        {list.items.length >= 2 && (
          <Link className={styles.btnGhost} href={`/compare?apps=${list.items.slice(0, 4).map((i) => encodeURIComponent(i.key)).join(',')}`}>
            <GitCompare size={14} /> Compare first 4
          </Link>
        )}
        {list.id !== 'default' && (
          <button
            type="button"
            className={styles.btnGhost}
            onClick={() => {
              if (window.confirm(`Delete the list "${list.name}"?`)) {
                writeLists(lists.filter((l) => l.id !== list.id));
                setActive('default');
              }
            }}
          >
            <Trash2 size={14} /> Delete list
          </button>
        )}
      </div>

      <section className={styles.section}>
        {list.items.length === 0 ? (
          <div className={styles.empty}>
            This list is empty. Open any app and press <b>Save</b> to follow it here. Lists are kept in this browser.
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>App</th><th className={styles.num}>Installs</th><th className={styles.num}>Since saved</th><th className={styles.num}>Installs/day</th>
                  <th className={styles.num}>Ratings</th><th className={styles.num}>Since saved</th><th className={styles.num}>Rating</th>
                  <th className={styles.num}>Revenue/mo</th><th>Last update</th><th></th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((i) => {
                  const a = stats[i.key];
                  const di = change(a?.installs, i.installs0);
                  const dr = change(a?.ratings, i.ratings0);
                  return (
                    <tr key={i.key}>
                      <td>
                        <Link href={a?.path || `/app/${i.store}/${encodeURIComponent(i.key.split(':').slice(1).join(':'))}`} className={styles.appCell}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img className={styles.rowIcon} src={i.icon} alt="" width={40} height={40} />
                          <span className={styles.rowBody}>
                            <span className={styles.rowTitle} style={{ display: 'block' }}>{i.title}</span>
                            <span className={styles.subText}>
                              {i.store === 'ios' ? 'iOS' : 'Play'} · saved {shortDate(i.addedAt)}
                              {a?.removed ? ' · removed from store' : ''}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className={styles.num}>{a?.installs ? `${a.installsEstimated ? '~' : ''}${compact(a.installs)}` : '—'}</td>
                      <td className={`${styles.num} ${di > 0 ? styles.up : ''}`}>{di ? `+${compact(di)}` : '—'}</td>
                      <td className={styles.num}>{a?.dailyInstalls != null ? compact(a.dailyInstalls) : '—'}</td>
                      <td className={styles.num}>{a ? compact(a.ratings) : '—'}</td>
                      <td className={`${styles.num} ${dr > 0 ? styles.up : ''}`}>{dr ? `+${compact(dr)}` : '—'}</td>
                      <td className={styles.num}>{a?.score > 0 ? `${a.score.toFixed(1)} ★` : '—'}</td>
                      <td className={styles.num}>{money(a?.estMonthlyRevenue)}</td>
                      <td>{shortDate(a?.lastUpdated)}</td>
                      <td>
                        <button type="button" aria-label={`Remove ${i.title}`} className={styles.tab} onClick={() => update((l) => ({ ...l, items: l.items.filter((x) => x.key !== i.key) }))}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
