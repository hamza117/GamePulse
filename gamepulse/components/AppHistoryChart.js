'use client';

import { useMemo, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { compact } from '@/lib/format';
import styles from './detail.module.css';

// History of one app from its daily snapshots: total installs (Google Play), new installs per day,
// rating count, new ratings per day, and star rating.
const METRICS = {
  installs: { label: 'Installs', field: 'installs', play: true },
  dailyInstalls: { label: 'Installs / day', field: 'installs', diff: true, play: true },
  ratings: { label: 'Ratings', field: 'ratings' },
  dailyRatings: { label: 'Ratings / day', field: 'ratings', diff: true },
  score: { label: 'Star rating', field: 'score' },
};

export default function AppHistoryChart({ history, store }) {
  const available = Object.entries(METRICS).filter(([, m]) => store !== 'ios' || !m.play);
  const [metric, setMetric] = useState(available[0][0]);
  const m = METRICS[metric];

  const data = useMemo(() => {
    const rows = history.filter((h) => h[m.field] != null);
    if (!m.diff) return rows.map((h) => ({ day: h.day, value: h[m.field] }));
    const out = [];
    for (let i = 1; i < rows.length; i++) {
      const days = Math.max(1, Math.round((new Date(rows[i].day) - new Date(rows[i - 1].day)) / 864e5));
      out.push({ day: rows[i].day, value: Math.max(0, Math.round((rows[i][m.field] - rows[i - 1][m.field]) / days)) });
    }
    return out;
  }, [history, m]);

  return (
    <div>
      <div className={styles.sectionHead}>
        <h2 className={styles.h2}>History</h2>
        <div className={styles.tabs}>
          {available.map(([key, x]) => (
            <button key={key} type="button" className={key === metric ? styles.tabActive : styles.tab} onClick={() => setMetric(key)}>
              {x.label}
            </button>
          ))}
        </div>
      </div>
      {data.length < 2 ? (
        <div className={styles.empty}>
          Not enough history yet. GamePulse saves a snapshot of every app each day it is crawled, so this chart fills in over the next few days.
        </div>
      ) : (
        <div style={{ width: '100%', height: 280 }}>
          <ResponsiveContainer>
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="histFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#d4a853" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#d4a853" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} tickFormatter={(d) => d.slice(5)} minTickGap={24} />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }}
                width={52}
                domain={metric === 'score' ? [(min) => Math.max(0, Math.floor(min * 10 - 1) / 10), 5] : ['auto', 'auto']}
                tickFormatter={(v) => (metric === 'score' ? v.toFixed(1) : compact(v))}
              />
              <Tooltip
                contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: 'var(--text-secondary)' }}
                formatter={(v) => [metric === 'score' ? Number(v).toFixed(2) + ' ★' : Number(v).toLocaleString('en-US'), m.label]}
              />
              <Area type="monotone" dataKey="value" stroke="#d4a853" strokeWidth={2} fill="url(#histFill)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
