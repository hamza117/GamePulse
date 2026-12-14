'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { X, Plus } from 'lucide-react';
import { compact, money, shortDate } from '@/lib/format';
import styles from './detail.module.css';

const COLORS = ['#d4a853', '#60a5fa', '#34d399', '#f472b6'];
const METRICS = {
  installs: { label: 'Installs', field: 'installs' },
  dailyInstalls: { label: 'Installs / day', field: 'installs', diff: true },
  ratings: { label: 'Ratings', field: 'ratings' },
  dailyRatings: { label: 'Ratings / day', field: 'ratings', diff: true },
  score: { label: 'Star rating', field: 'score' },
};

function series(history, m) {
  const rows = history.filter((h) => h[m.field] != null);
  if (!m.diff) return rows.map((h) => [h.day, h[m.field]]);
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const days = Math.max(1, Math.round((new Date(rows[i].day) - new Date(rows[i - 1].day)) / 864e5));
    out.push([rows[i].day, Math.max(0, Math.round((rows[i][m.field] - rows[i - 1][m.field]) / days))]);
  }
  return out;
}

function AddApp({ onAdd, disabled }) {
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
  return (
    <div style={{ position: 'relative', minWidth: 260, flex: 1, maxWidth: 420 }}>
      <input
        className={styles.select}
        style={{ width: '100%' }}
        placeholder={disabled ? 'Up to 4 apps' : 'Add an app: name, ID or store link'}
        disabled={disabled}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {apps.length > 0 && (
        <div className={styles.section} style={{ position: 'absolute', top: '110%', left: 0, right: 0, zIndex: 20, padding: 6, maxHeight: 320, overflow: 'auto' }}>
          {apps.map((a) => (
            <div
              key={a.key}
              className={styles.row}
              style={{ cursor: 'pointer' }}
              onClick={() => {
                onAdd(a.key);
                setQ('');
                setApps([]);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={styles.rowIcon} src={a.icon} alt="" width={40} height={40} />
              <div className={styles.rowBody}>
                <div className={styles.rowTitle}>{a.title}</div>
                <div className={styles.rowMeta}>{a.store === 'ios' ? 'iOS' : 'Play'} · {a.developer}</div>
              </div>
              <Plus size={16} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CompareView({ apps }) {
  const router = useRouter();
  const [metric, setMetric] = useState('installs');
  const m = METRICS[metric];
  const setKeys = (keys) => router.push(keys.length ? `/compare?apps=${keys.map(encodeURIComponent).join(',')}` : '/compare');
  const keys = apps.map((a) => a.key);

  const data = useMemo(() => {
    const byDay = new Map();
    apps.forEach((a, i) => {
      for (const [day, v] of series(a.history, m)) {
        if (!byDay.has(day)) byDay.set(day, { day });
        byDay.get(day)['a' + i] = v;
      }
    });
    return Array.from(byDay.values()).sort((x, y) => x.day.localeCompare(y.day));
  }, [apps, m]);

  // Chart rank history: charts any of the apps were in; default = the one most of them share
  const charts = useMemo(() => {
    const m = new Map();
    apps.forEach((a) => (a.ranks || []).forEach((c) => {
      if (!m.has(c.chart)) m.set(c.chart, { chart: c.chart, label: c.label, apps: 0, best: 999 });
      const x = m.get(c.chart);
      x.apps++;
      x.best = Math.min(x.best, ...c.history.map((h) => h.rank));
    }));
    return Array.from(m.values()).sort((a, b) => b.apps - a.apps || a.best - b.best);
  }, [apps]);
  const [rankChart, setRankChart] = useState(null);
  const activeChart = charts.find((c) => c.chart === rankChart) || charts[0] || null;
  const rankData = useMemo(() => {
    if (!activeChart) return [];
    const byDay = new Map();
    apps.forEach((a, i) => {
      const c = (a.ranks || []).find((r) => r.chart === activeChart.chart);
      (c?.history || []).forEach((h) => {
        if (!byDay.has(h.day)) byDay.set(h.day, { day: h.day });
        byDay.get(h.day)['a' + i] = h.rank;
      });
    });
    return Array.from(byDay.values()).sort((x, y) => x.day.localeCompare(y.day));
  }, [apps, activeChart]);

  const rows = [
    ['Store', (a) => (a.store === 'ios' ? 'App Store' : 'Google Play')],
    ['Developer', (a) => (a.developerPath ? <Link href={a.developerPath}>{a.developer}</Link> : a.developer)],
    ['Category', (a) => a.category],
    ['Installs', (a) => (a.installs ? `${a.installsEstimated ? '~' : ''}${compact(a.installs)}` : '—')],
    ['Installs / day', (a) => (a.dailyInstalls != null ? compact(a.dailyInstalls) : '—')],
    ['Downloads / mo (est.)', (a) => (a.estMonthlyDownloads != null ? compact(a.estMonthlyDownloads) : '—')],
    ['Revenue / mo (est.)', (a) => money(a.estMonthlyRevenue)],
    ['Rating', (a) => (a.score > 0 ? `${a.score.toFixed(2)} ★` : '—')],
    ['Ratings', (a) => compact(a.ratings)],
    ['Ratings / day', (a) => (a.dailyRatings != null ? compact(Math.round(a.dailyRatings)) : '—')],
    ['Ratings growth 7d', (a) => (a.ratingsGrowth7d != null ? `${a.ratingsGrowth7d > 0 ? '+' : ''}${a.ratingsGrowth7d.toFixed(1)}%` : '—')],
    ['Price', (a) => (a.price > 0 ? `$${a.price.toFixed(2)}` : 'Free') + (a.offersIAP ? ' · IAP' : '')],
    ['Released', (a) => shortDate(a.releasedAt)],
    ['Last update', (a) => shortDate(a.lastUpdated)],
  ];

  return (
    <>
      <div className={styles.filters} style={{ alignItems: 'center' }}>
        {apps.map((a, i) => (
          <span key={a.key} className={styles.pill} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, padding: '5px 8px', borderColor: COLORS[i] }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.icon} alt="" width={20} height={20} style={{ borderRadius: 5 }} />
            {a.title}
            <button type="button" aria-label={`Remove ${a.title}`} onClick={() => setKeys(keys.filter((k) => k !== a.key))} style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer', padding: 0, display: 'flex' }}>
              <X size={14} />
            </button>
          </span>
        ))}
        <AddApp disabled={apps.length >= 4} onAdd={(k) => !keys.includes(k) && setKeys([...keys, k])} />
      </div>

      {apps.length === 0 ? (
        <div className={styles.section}>
          <div className={styles.empty}>Add two to four apps or games above to compare their installs, ratings, growth and revenue.</div>
        </div>
      ) : (
        <>
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className={styles.h2}>Chart ranks</h2>
              {charts.length > 1 && (
                <select className={styles.select} value={activeChart?.chart || ''} onChange={(e) => setRankChart(e.target.value)}>
                  {charts.map((c) => (
                    <option key={c.chart} value={c.chart}>{c.label} ({c.chart.startsWith('ios') ? 'App Store' : 'Google Play'})</option>
                  ))}
                </select>
              )}
            </div>
            {!activeChart ? (
              <div className={styles.empty}>None of these apps was in a US store chart in the last 30 days.</div>
            ) : (
              <>
                <div style={{ width: '100%', height: 280 }}>
                  <ResponsiveContainer>
                    <LineChart data={rankData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" vertical={false} />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} tickFormatter={(d) => d.slice(5)} minTickGap={24} />
                      <YAxis reversed allowDecimals={false} domain={[1, 'auto']} tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} width={40} tickFormatter={(v) => '#' + v} />
                      <Tooltip
                        contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, fontSize: 12 }}
                        formatter={(v, name) => ['#' + v, apps[Number(String(name).slice(1))]?.title]}
                      />
                      <Legend formatter={(name) => apps[Number(String(name).slice(1))]?.title} wrapperStyle={{ fontSize: 12 }} />
                      {apps.map((a, i) => (
                        <Line key={a.key} type="monotone" dataKey={'a' + i} stroke={COLORS[i]} strokeWidth={2} dot={rankData.length < 3} connectNulls={false} isAnimationActive={false} />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <p className={styles.muted} style={{ fontSize: 12, marginTop: 6 }}>
                  {activeChart.label}, US. A gap means the app was outside the chart that day.
                  {apps.filter((a) => !(a.ranks || []).some((r) => r.chart === activeChart.chart)).map((a) => ` ${a.title} was not in this chart.`).join('')}
                </p>
              </>
            )}
          </section>

          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className={styles.h2}>History</h2>
              <div className={styles.tabs}>
                {Object.entries(METRICS).map(([k, x]) => (
                  <button key={k} type="button" className={k === metric ? styles.tabActive : styles.tab} onClick={() => setMetric(k)}>{x.label}</button>
                ))}
              </div>
            </div>
            {data.length < 2 ? (
              <div className={styles.empty}>Not enough daily history yet for these apps.</div>
            ) : (
              <div style={{ width: '100%', height: 320 }}>
                <ResponsiveContainer>
                  <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} tickFormatter={(d) => d.slice(5)} minTickGap={24} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} width={52} domain={['auto', 'auto']} tickFormatter={(v) => (metric === 'score' ? v.toFixed(1) : compact(v))} />
                    <Tooltip
                      contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, fontSize: 12 }}
                      formatter={(v, name) => [metric === 'score' ? Number(v).toFixed(2) + ' ★' : Number(v).toLocaleString('en-US'), apps[Number(String(name).slice(1))]?.title]}
                    />
                    <Legend formatter={(name) => apps[Number(String(name).slice(1))]?.title} wrapperStyle={{ fontSize: 12 }} />
                    {apps.map((a, i) => (
                      <Line key={a.key} type="monotone" dataKey={'a' + i} stroke={COLORS[i]} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className={styles.section}>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th></th>
                    {apps.map((a, i) => (
                      <th key={a.key} style={{ borderBottom: `2px solid ${COLORS[i]}` }}>
                        <Link href={a.path} className={styles.appCell} style={{ minWidth: 160 }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img className={styles.rowIcon} src={a.icon} alt="" width={40} height={40} />
                          <span className={styles.rowTitle} style={{ textTransform: 'none', letterSpacing: 0, fontSize: 13 }}>{a.title}</span>
                        </Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, fn]) => (
                    <tr key={label}>
                      <td className={styles.muted}>{label}</td>
                      {apps.map((a) => (
                        <td key={a.key}>{fn(a)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
