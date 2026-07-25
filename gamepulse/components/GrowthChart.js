'use client';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, AreaChart, Area } from 'recharts';

export function RankChart({ data }) {
  if (!data || data.length === 0) return null;
  return (
    <div style={{ height: '200px', width: '100%' }}>
      <ResponsiveContainer>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
          <XAxis dataKey="day" hide />
          {/* Rank is better when smaller (closer to 1), so we reverse the Y-axis */}
          <YAxis domain={['dataMin', 'dataMax']} reversed hide />
          <Tooltip 
            contentStyle={{ backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border-color)', borderRadius: '8px' }}
            formatter={(value) => [`#${value}`, 'Rank']}
            labelFormatter={() => ''}
          />
          <Line type="monotone" dataKey="rank" stroke="var(--accent-color)" strokeWidth={3} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DownloadChart({ data }) {
  if (!data || data.length === 0) return null;
  return (
    <div style={{ height: '200px', width: '100%' }}>
      <ResponsiveContainer>
        <AreaChart data={data}>
          <defs>
            <linearGradient id="colorDl" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
              <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
          <XAxis dataKey="day" hide />
          <YAxis hide />
          <Tooltip 
            contentStyle={{ backgroundColor: 'var(--bg-panel)', border: '1px solid var(--border-color)', borderRadius: '8px' }}
            formatter={(value) => [value.toLocaleString(), 'Downloads']}
            labelFormatter={() => ''}
          />
          <Area type="monotone" dataKey="downloads" stroke="#10b981" fillOpacity={1} fill="url(#colorDl)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
