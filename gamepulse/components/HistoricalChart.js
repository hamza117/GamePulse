"use client";

import { useState, useEffect } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import styles from './HistoricalChart.module.css';

export default function HistoricalChart({ target = 'game', id, title, defaultMetric = 'downloads', isLiveScraped = false }) {
  const [data, setData] = useState([]);
  const [metric, setMetric] = useState(defaultMetric);
  const [range, setRange] = useState('30d');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/history?target=${target}&id=${id}&metric=${metric}&range=${range}`, { signal: controller.signal })
      .then(async res => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return [];
        }
        return res.json();
      })
      .then(d => {
        if (Array.isArray(d)) {
          setData(d);
        } else {
          console.error("API returned error or invalid format:", d);
          setData([]);
        }
        setLoading(false);
      })
      .catch(err => {
        if (err.name === 'AbortError') return;
        console.error(err);
        setLoading(false);
      });

    return () => controller.abort();
  }, [target, id, metric, range]);

  const formatYAxis = (num) => {
    if (num >= 1000000000) return (num / 1000000000).toFixed(1) + 'B';
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num;
  };

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className={styles.tooltip}>
          <p className={styles.tooltipDate}>{label}</p>
          <p className={styles.tooltipValue} style={{ color: payload[0].stroke }}>
            {payload[0].value.toLocaleString()}
          </p>
        </div>
      );
    }
    return null;
  };

  const color = metric === 'downloads' ? '#10b981' : 
                metric === 'trendScore' ? '#d946ef' : 
                metric === 'growth' ? '#06b6d4' : '#6366f1';

  return (
    <div className={styles.chartContainer}>
      <div className={styles.chartHeader}>
        <h3 className={styles.chartTitle}>{title}</h3>
        
        <div className={styles.controls}>
          <select 
            value={metric} 
            onChange={(e) => setMetric(e.target.value)}
            className={styles.selectBox}
          >
            <option value="downloads">Downloads</option>
            <option value="ratings">Avg Rating</option>
            <option value="reviews">Review Count</option>
            {target === 'game' && <option value="trendScore">Trend Score</option>}
            {target === 'game' && <option value="growth">Growth Velocity</option>}
          </select>
          
          <div className={styles.rangeGroup}>
            {['7d', '30d', '90d', '1y', 'all'].map(r => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`${styles.rangeBtn} ${range === r ? styles.rangeBtnActive : ''}`}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.chartArea}>
        {loading ? (
          <div className={styles.emptyState}>
            <div className="spinner"></div>
          </div>
        ) : isLiveScraped ? (
          <div className={styles.emptyState}>
            Historical trajectory is currently being compiled for this newly discovered profile. Check back tomorrow!
          </div>
        ) : data.length === 0 ? (
          <div className={styles.emptyState}>
            No historical data available for this range
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {metric === 'ratings' ? (
              <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id={`color-${metric}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="date" stroke="#6b7280" fontSize={10} tickMargin={10} minTickGap={30} />
                <YAxis domain={[0, 5]} stroke="#6b7280" fontSize={10} tickFormatter={(v) => v.toFixed(1)} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="value" stroke="#f59e0b" strokeWidth={3} fillOpacity={1} fill={`url(#color-${metric})`} />
              </AreaChart>
            ) : (
              <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id={`color-${metric}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={color} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={color} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="date" stroke="#6b7280" fontSize={10} tickMargin={10} minTickGap={30} />
                <YAxis stroke="#6b7280" fontSize={10} tickFormatter={formatYAxis} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="value" stroke={color} strokeWidth={3} fillOpacity={1} fill={`url(#color-${metric})`} />
              </AreaChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
