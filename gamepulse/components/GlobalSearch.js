'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { compact } from '@/lib/format';
import styles from './GlobalSearch.module.css';

// Search box for the whole site (Ctrl+K / Cmd+K): app names, package / bundle IDs, store links, developers.
export default function GlobalSearch({ onNavigate }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [result, setResult] = useState({ apps: [], developers: [] });
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);

  const items = [...result.apps, ...result.developers];

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setResult({ apps: [], developers: [] });
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        const json = await res.json();
        setResult({ apps: json.apps || [], developers: json.developers || [] });
        setActive(0);
      } catch {
        /* aborted or offline */
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const close = useCallback(() => {
    setOpen(false);
    setQ('');
  }, []);

  const go = (item) => {
    if (!item) return;
    close();
    onNavigate?.();
    router.push(item.path);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') go(items[active]);
  };

  const renderItem = (item, i) =>
    item.type === 'app' ? (
      <div key={item.key} className={i === active ? styles.itemActive : styles.item} onMouseEnter={() => setActive(i)} onClick={() => go(item)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.icon} src={item.icon} alt="" width={36} height={36} />
        <div className={styles.itemBody}>
          <div className={styles.itemTitle}>{item.title}</div>
          <div className={styles.itemMeta}>
            {item.developer}
            {item.installs > 0 && ` · ${item.installsEstimated ? '~' : ''}${compact(item.installs)} installs`}
            {item.score > 0 && ` · ${item.score.toFixed(1)} ★`}
          </div>
        </div>
        <span className={item.store === 'ios' ? styles.storeIos : styles.storePlay}>{item.store === 'ios' ? 'iOS' : 'Play'}</span>
      </div>
    ) : (
      <div key={item.key} className={i === active ? styles.itemActive : styles.item} onMouseEnter={() => setActive(i)} onClick={() => go(item)}>
        <div className={styles.devIcon}>{item.name.slice(0, 1).toUpperCase()}</div>
        <div className={styles.itemBody}>
          <div className={styles.itemTitle}>{item.name}</div>
          <div className={styles.itemMeta}>Developer{item.appCount ? ` · ${item.appCount} ${item.appCount === 1 ? 'app' : 'apps'}` : ''}</div>
        </div>
      </div>
    );

  return (
    <>
      <button type="button" className={styles.trigger} onClick={() => setOpen(true)}>
        <Search size={15} /> <span style={{ whiteSpace: 'nowrap' }}>Search…</span>
        <span className={styles.kbd}>Ctrl K</span>
      </button>
      {open && (
        <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && close()}>
          <div className={styles.dialog} role="dialog" aria-label="Search">
            <div className={styles.inputRow}>
              <Search size={18} />
              <input
                ref={inputRef}
                className={styles.input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="App name, package / bundle ID, store link, or developer"
              />
              {loading && <span className={styles.kbd}>…</span>}
            </div>
            <div className={styles.results}>
              {q.trim().length < 2 ? (
                <div className={styles.hint}>
                  Type an app or game name, a package name like <b>com.supercell.clashofclans</b>, or paste a Google Play or App Store link.
                </div>
              ) : items.length === 0 && !loading ? (
                <div className={styles.hint}>No matches in GamePulse yet.</div>
              ) : (
                <>
                  {result.apps.length > 0 && <div className={styles.group}>Apps & games</div>}
                  {result.apps.map((a, i) => renderItem(a, i))}
                  {result.developers.length > 0 && <div className={styles.group}>Developers</div>}
                  {result.developers.map((d, i) => renderItem(d, result.apps.length + i))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
