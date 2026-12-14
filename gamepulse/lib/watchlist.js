'use client';

// App lists kept in this browser (localStorage), like asospy's "App Lists" but without an account.
// Each saved app remembers its installs and ratings at the time it was added, so the lists page can
// show how much it grew since.
const KEY = 'gp.lists';
const EVENT = 'gp-lists';

export function readLists() {
  if (typeof window === 'undefined') return [];
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (Array.isArray(data?.lists) && data.lists.length) return data.lists;
  } catch {}
  return [{ id: 'default', name: 'My watchlist', items: [] }];
}

export function writeLists(lists) {
  localStorage.setItem(KEY, JSON.stringify({ lists }));
  window.dispatchEvent(new Event(EVENT));
}

export function onListsChange(fn) {
  const h = () => fn(readLists());
  window.addEventListener(EVENT, h);
  window.addEventListener('storage', h);
  return () => {
    window.removeEventListener(EVENT, h);
    window.removeEventListener('storage', h);
  };
}

export function toggleInList(listId, app) {
  const lists = readLists().map((l) => {
    if (l.id !== listId) return l;
    const has = l.items.some((i) => i.key === app.key);
    return {
      ...l,
      items: has
        ? l.items.filter((i) => i.key !== app.key)
        : [...l.items, { key: app.key, title: app.title, icon: app.icon, store: app.store, addedAt: new Date().toISOString(), installs0: app.installs || 0, ratings0: app.ratings || 0 }],
    };
  });
  writeLists(lists);
}

export function createList(name) {
  const list = { id: Math.random().toString(36).slice(2, 10), name: name.trim().slice(0, 60) || 'New list', items: [] };
  writeLists([...readLists(), list]);
  return list;
}
