'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trash2, RefreshCw } from 'lucide-react';
import styles from './detail.module.css';

// Keyword rank tracking kept in this browser: each entry is (keyword, app); one rank reading per day.
const KEY = 'gp.kwmonitor';
const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};
const save = (list) => localStorage.setItem(KEY, JSON.stringify(list));
const today = () => new Date().toISOString().slice(0, 10);

function AppPicker({ value, onChange }) {
  const [q, setQ] = useState('');
  const [apps, setApps] = useState([]);
  useEffect(() => {
    if (q.trim().length < 2) return setApps([]);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((j) => setApps(j.apps || []))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);
  if (value)
    return (
      <button type="button" className={styles.tab} onClick={() => onChange(null)} title="Change app">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={value.icon} alt="" width={16} height={16} style={{ borderRadius: 4, verticalAlign: -3, marginRight: 6 }} />
        {value.title} ({value.store === 'ios' ? 'iOS' : 'Play'}) ✕
      </button>
    );
  return (
    <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
      <input className={styles.select} style={{ width: '100%' }} placeholder="App: name, ID or store link" value={q} onChange={(e) => setQ(e.target.value)} />
      {apps.length > 0 && (
        <div className={styles.section} style={{ position: 'absolute', top: '110%', left: 0, right: 0, zIndex: 20, padding: 6, maxHeight: 300, overflow: 'auto' }}>
          {apps.map((a) => (
            <div key={a.key} className={styles.row} style={{ cursor: 'pointer' }} onClick={() => { onChange(a); setQ(''); setApps([]); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.rowIcon} src={a.icon} alt="" width={40} height={40} />
              <div className={styles.rowBody}>
                <div className={styles.rowTitle}>{a.title}</div>
                <div className={styles.rowMeta}>{a.store === 'ios' ? 'iOS' : 'Play'} · {a.developer}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function KeywordMonitor() {
  const [list, setList] = useState([]);
  const [kw, setKw] = useState('');
  const [app, setApp] = useState(null);
  const [busy, setBusy] = useState({});

  useEffect(() => setList(read()), []);

  const update = (fn) =>
    setList((prev) => {
      const next = fn(prev);
      save(next);
      return next;
    });

  const check = async (entry, force = false) => {
    if (!force && entry.history.at(-1)?.day === today()) return;
    setBusy((b) => ({ ...b, [entry.id]: true }));
    try {
      const r = await fetch(`/api/keyword-rank?q=${encodeURIComponent(entry.keyword)}&app=${encodeURIComponent(entry.app.key)}`).then((x) => x.json());
      if (!r.error)
        update((prev) =>
          prev.map((e) =>
            e.id === entry.id
              ? { ...e, checked: r.checked, history: [...e.history.filter((h) => h.day !== today()), { day: today(), rank: r.rank }].slice(-90) }
              : e
          )
        );
    } finally {
      setBusy((b) => ({ ...b, [entry.id]: false }));
    }
  };

  // Check every entry once a day when the page is opened
  useEffect(() => {
    list.forEach((e) => check(e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length]);

  const add = (e) => {
    e.preventDefault();
    const keyword = kw.trim().toLowerCase();
    if (!keyword || !app) return;
    const entry = { id: Math.random().toString(36).slice(2, 10), keyword, app: { key: app.key, title: app.title, icon: app.icon, store: app.store, path: app.path }, history: [] };
    update((prev) => [entry, ...prev]);
    setKw('');
  };

  return (
    <>
      <form className={styles.filters} onSubmit={add} style={{ alignItems: 'center' }}>
        <input className={styles.select} style={{ minWidth: 200 }} placeholder="Keyword, e.g. block puzzle" value={kw} onChange={(e) => setKw(e.target.value)} />
        <AppPicker value={app} onChange={setApp} />
        <button type="submit" className={styles.btn} disabled={!kw.trim() || !app}>Track</button>
      </form>

      <section className={styles.section}>
        {list.length === 0 ? (
          <div className={styles.empty}>Add a keyword and an app to start tracking where the app ranks in store search. Tracked keywords are kept in this browser and re-checked once a day when you open this page.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr><th>Keyword</th><th>App</th><th className={styles.num}>Rank today</th><th className={styles.num}>Change</th><th className={styles.num}>Best</th><th>History</th><th></th></tr>
              </thead>
              <tbody>
                {list.map((e) => {
                  const h = e.history;
                  const now = h.at(-1);
                  const prev = h.at(-2);
                  const ranks = h.map((x) => x.rank).filter(Boolean);
                  const best = ranks.length ? Math.min(...ranks) : null;
                  const delta = now?.rank && prev?.rank ? prev.rank - now.rank : null;
                  return (
                    <tr key={e.id}>
                      <td><Link href={`/keywords?q=${encodeURIComponent(e.keyword)}`}>{e.keyword}</Link></td>
                      <td>
                        <Link href={e.app.path || '#'} className={styles.appCell} style={{ minWidth: 160 }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img className={styles.rowIcon} src={e.app.icon} alt="" width={40} height={40} />
                          <span className={styles.rowBody}>
                            <span className={styles.rowTitle} style={{ display: 'block' }}>{e.app.title}</span>
                            <span className={styles.subText}>{e.app.store === 'ios' ? 'App Store' : 'Google Play'}</span>
                          </span>
                        </Link>
                      </td>
                      <td className={styles.num} style={{ fontWeight: 800 }}>
                        {busy[e.id] ? '…' : now ? (now.rank ? `#${now.rank}` : `not in top ${e.checked || 100}`) : '—'}
                      </td>
                      <td className={`${styles.num} ${delta > 0 ? styles.up : delta < 0 ? styles.down : ''}`}>{delta ? (delta > 0 ? `▲ ${delta}` : `▼ ${-delta}`) : '—'}</td>
                      <td className={styles.num}>{best ? `#${best}` : '—'}</td>
                      <td className={styles.muted} style={{ fontSize: 12 }}>
                        {h.slice(-7).map((x) => `${x.day.slice(5)}: ${x.rank ? '#' + x.rank : '–'}`).join(' · ')}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button type="button" className={styles.tab} aria-label="Check again" onClick={() => check(e, true)}><RefreshCw size={13} /></button>{' '}
                        <button type="button" className={styles.tab} aria-label="Stop tracking" onClick={() => update((prev) => prev.filter((x) => x.id !== e.id))}><Trash2 size={13} /></button>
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
