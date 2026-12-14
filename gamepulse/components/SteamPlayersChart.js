'use client';

import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { compact } from '@/lib/format';

// Players per day (the most seen in each day's readings)
export default function SteamPlayersChart({ data }) {
  return (
    <div style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="steamFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.15)" vertical={false} />
          <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} tickFormatter={(d) => d.slice(5)} minTickGap={24} />
          <YAxis tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} width={52} tickFormatter={compact} />
          <Tooltip
            contentStyle={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, fontSize: 12 }}
            formatter={(v) => [Number(v).toLocaleString('en-US'), 'Players']}
          />
          <Area type="monotone" dataKey="players" stroke="#60a5fa" strokeWidth={2} fill="url(#steamFill)" isAnimationActive={false} dot={data.length < 3} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
