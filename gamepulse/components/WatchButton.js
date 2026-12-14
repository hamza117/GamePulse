'use client';

import { useEffect, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, Plus } from 'lucide-react';
import { readLists, onListsChange, toggleInList, createList } from '@/lib/watchlist';
import styles from './detail.module.css';

// "Save" button on app pages: add the app to one or more lists (stored in this browser)
export default function WatchButton({ app }) {
  const [lists, setLists] = useState([]);
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    setLists(readLists());
    return onListsChange(setLists);
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const saved = lists.some((l) => l.items.some((i) => i.key === app.key));
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" className={styles.btnGhost} onClick={() => setOpen((o) => !o)}>
        <Icon size={15} /> {saved ? 'Saved' : 'Save'}
      </button>
      {open && (
        <div className={styles.section} style={{ position: 'absolute', left: 0, top: '115%', zIndex: 30, minWidth: 220, padding: 10 }}>
          {lists.map((l) => (
            <label key={l.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '5px 4px', fontSize: 13, cursor: 'pointer' }}>
              <input type="checkbox" checked={l.items.some((i) => i.key === app.key)} onChange={() => toggleInList(l.id, app)} />
              {l.name} <span className={styles.muted}>({l.items.length})</span>
            </label>
          ))}
          <button
            type="button"
            className={styles.tab}
            style={{ marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}
            onClick={() => {
              const name = window.prompt('Name of the new list');
              if (name) toggleInList(createList(name).id, app);
            }}
          >
            <Plus size={13} /> New list
          </button>
          <div style={{ marginTop: 8, fontSize: 12 }}>
            <a href="/lists">Open my lists →</a>
          </div>
        </div>
      )}
    </div>
  );
}
