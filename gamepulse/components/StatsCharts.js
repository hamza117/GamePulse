'use client';

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { compact } from '@/lib/format';

const tip = { background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, fontSize: 12 };
const axis = { fontSize: 11, fill: 'var(--text-tertiary)' };

// Releases per month (stacked by store)
export function ReleasesChart({ data }) {
  return (
    <div style={{ width: '100%', height: 280 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" vertical={false} />
          <XAxis dataKey="month" tick={axis} tickFormatter={(m) => m.slice(2)} minTickGap={12} />
          <YAxis tick={axis} width={48} tickFormatter={compact} />
          <Tooltip contentStyle={tip} formatter={(v, k) => [Number(v).toLocaleString('en-US'), k === 'ios' ? 'App Store' : 'Google Play']} />
          <Legend formatter={(k) => (k === 'ios' ? 'App Store' : 'Google Play')} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="android" stackId="a" fill="#34d399" isAnimationActive={false} />
          <Bar dataKey="ios" stackId="a" fill="#60a5fa" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Side-by-side share of apps per bucket (e.g. price or rating ranges), in % of each store
export function BucketChart({ labels, android, ios }) {
  const ta = android.reduce((a, b) => a + b, 0) || 1;
  const ti = ios.reduce((a, b) => a + b, 0) || 1;
  const data = labels.map((label, i) => ({ label, android: (android[i] / ta) * 100, ios: (ios[i] / ti) * 100, na: android[i], ni: ios[i] }));
  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" vertical={false} />
          <XAxis dataKey="label" tick={axis} interval={0} />
          <YAxis tick={axis} width={40} tickFormatter={(v) => `${Math.round(v)}%`} />
          <Tooltip
            contentStyle={tip}
            formatter={(v, k, p) => [`${Number(v).toFixed(1)}% (${(k === 'ios' ? p.payload.ni : p.payload.na).toLocaleString('en-US')})`, k === 'ios' ? 'App Store' : 'Google Play']}
          />
          <Legend formatter={(k) => (k === 'ios' ? 'App Store' : 'Google Play')} wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="android" fill="#34d399" radius={[3, 3, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="ios" fill="#60a5fa" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
