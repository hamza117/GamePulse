"use client";

import { useState, useEffect } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import styles from './HistoricalChart.module.css';

const CustomTooltip = ({ active, payload, label, metric }) => {
  const formatValueTooltip = (val) => {
    if (val == null) return 'N/A';
    if (metric === 'revenue') return `$${Number(val).toLocaleString()}`;
    if (metric === 'rating') return `${Number(val).toFixed(2)} ★`;
    if (metric === 'chartRank' || metric === 'categoryRank') return `#${val}`;
    return Number(val).toLocaleString();
  };

  const formatDailyGrowthTooltip = (growth) => {
    if (growth == null || growth === 0) return '0';
    const isRank = metric === 'chartRank' || metric === 'categoryRank';
    if (isRank) return growth > 0 ? `+${growth} positions` : `${growth} positions`;
    if (metric === 'revenue') return growth > 0 ? `+$${Math.abs(growth).toLocaleString()}` : `-$${Math.abs(growth).toLocaleString()}`;
    if (metric === 'rating') return growth > 0 ? `+${growth.toFixed(2)}★` : `${growth.toFixed(2)}★`;
    return growth > 0 ? `+${Number(growth).toLocaleString()}` : `${Number(growth).toLocaleString()}`;
  };

  if (active && payload && payload.length) {
    const point = payload[0].payload;
    const val = point.value;
    const dailyGrowth = point.dailyGrowth || 0;
    const pctGrowth = point.growthPercentage || 0;

    const isPositive = dailyGrowth > 0;
    const isNegative = dailyGrowth < 0;
    const badgeClass = isPositive ? styles.growthBadgePositive : isNegative ? styles.growthBadgeNegative : styles.growthBadgeNeutral;

    return (
      <div className={styles.tooltip}>
        <div className={styles.tooltipDate}>{label}</div>
        <div className={styles.tooltipValueRow}>
          <span className={styles.tooltipValue} style={{ color: payload[0].stroke }}>
            {formatValueTooltip(val)}
          </span>
        </div>
        <div className={styles.tooltipGrowthRow}>
          <span className={badgeClass}>
            Daily: {formatDailyGrowthTooltip(dailyGrowth)}
          </span>
          <span className={badgeClass}>
            {pctGrowth > 0 ? `+${pctGrowth}%` : `${pctGrowth}%`}
          </span>
        </div>
      </div>
    );
  }
  return null;
};

export default function HistoricalChart({ target = 'game', id, title = 'Interactive Analytics', defaultMetric = 'downloads', isLiveScraped = false }) {
  const [data, setData] = useState([]);
  const [metric, setMetric] = useState(defaultMetric);
  const [range, setRange] = useState('30d');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
    if (num == null) return '';
    if (metric === 'revenue') {
      if (num >= 1000000000) return '$' + (num / 1000000000).toFixed(1) + 'B';
      if (num >= 1000000) return '$' + (num / 1000000).toFixed(1) + 'M';
      if (num >= 1000) return '$' + (num / 1000).toFixed(0) + 'K';
      return '$' + num;
    }
    if (metric === 'rating') {
      return Number(num).toFixed(1);
    }
    if (metric === 'chartRank' || metric === 'categoryRank') {
      return '#' + num;
    }
    if (num >= 1000000000) return (num / 1000000000).toFixed(1) + 'B';
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(0) + 'K';
    return num;
  };

  const formatValueTooltip = (val) => {
    if (val == null) return 'N/A';
    if (metric === 'revenue') return `$${Number(val).toLocaleString()}`;
    if (metric === 'rating') return `${Number(val).toFixed(2)} ★`;
    if (metric === 'chartRank' || metric === 'categoryRank') return `#${val}`;
    return Number(val).toLocaleString();
  };

  const formatDailyGrowthTooltip = (growth) => {
    if (growth == null || growth === 0) return '0';
    const isRank = metric === 'chartRank' || metric === 'categoryRank';
    if (isRank) {
      return growth > 0 ? `+${growth} positions` : `${growth} positions`;
    }
    if (metric === 'revenue') {
      return growth > 0 ? `+$${Math.abs(growth).toLocaleString()}` : `-$${Math.abs(growth).toLocaleString()}`;
    }
    if (metric === 'rating') {
      return growth > 0 ? `+${growth.toFixed(2)}★` : `${growth.toFixed(2)}★`;
    }
    return growth > 0 ? `+${Number(growth).toLocaleString()}` : `${Number(growth).toLocaleString()}`;
  };

  // CustomTooltip removed from here

  const getColor = () => {
    switch (metric) {
      case 'downloads': return '#10b981'; // Emerald Green
      case 'revenue': return '#8b5cf6'; // Purple
      case 'reviews': return '#06b6d4'; // Cyan
      case 'rating': return '#f59e0b'; // Amber Gold
      case 'chartRank': return '#ec4899'; // Pink
      case 'categoryRank': return '#3b82f6'; // Blue
      case 'trendScore': return '#c9756b'; // Rose
      default: return '#d4a853';
    }
  };

  const strokeColor = getColor();
  const isRankMetric = metric === 'chartRank' || metric === 'categoryRank';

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
            <option value="downloads">Estimated Downloads</option>
            <option value="revenue">Estimated Revenue</option>
            <option value="reviews">Review Count</option>
            <option value="rating">Rating</option>
            <option value="chartRank">Chart Rank</option>
            <option value="categoryRank">Category Rank</option>
            {target === 'game' && <option value="trendScore">Trend Score</option>}
          </select>
          
          <div className={styles.rangeGroup}>
            {['24h', '7d', '30d', '90d', '1y'].map(r => (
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
            Historical trajectory is currently being compiled for this profile. Check back tomorrow!
          </div>
        ) : data.length === 0 ? (
          <div className={styles.emptyState}>
            No historical snapshot data available for this range
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id={`color-${metric}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.35}/>
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="date" stroke="#6b7280" fontSize={11} tickMargin={10} minTickGap={30} />
              <YAxis 
                stroke="#6b7280" 
                fontSize={11} 
                tickFormatter={formatYAxis} 
                reversed={isRankMetric}
                domain={isRankMetric ? ['dataMin - 1', 'dataMax + 1'] : metric === 'rating' ? [0, 5] : ['auto', 'auto']}
              />
              <Tooltip content={<CustomTooltip metric={metric} />} />
              <Area 
                type="monotone" 
                dataKey="value" 
                stroke={strokeColor} 
                strokeWidth={3} 
                fillOpacity={1} 
                fill={`url(#color-${metric})`}
                animationDuration={600}
                animationEasing="ease-in-out"
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
