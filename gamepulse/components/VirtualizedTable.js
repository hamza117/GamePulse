'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ArrowDownRight, Minus, Zap, Star } from 'lucide-react';
import Sparkline from './Sparkline';
import MetricTooltip from './MetricTooltip';
import styles from './VirtualizedTable.module.css';

export default function VirtualizedTable({ items = [] }) {
  const [displayCount, setDisplayCount] = useState(50);

  const formatNumber = (num) => {
    if (!num) return '0';
    const n = Number(num);
    if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toLocaleString();
  };

  const formatCurrency = (num) => {
    if (!num) return '$0';
    const n = Number(num);
    if (n >= 1000000000) return '$' + (n / 1000000000).toFixed(1) + 'B';
    if (n >= 1000000) return '$' + (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return '$' + (n / 1000).toFixed(0) + 'K';
    return '$' + n.toLocaleString();
  };

  const visibleItems = items.slice(0, displayCount);

  return (
    <div className={styles.tableWrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th className={styles.th} style={{ width: '50px' }}>#</th>
            <th className={styles.th}>Game Profile</th>
            <th className={styles.th}>
              <MetricTooltip title="Downloads" text="Cumulative estimated installs across app stores." />
            </th>
            <th className={styles.th}>
              <MetricTooltip title="Revenue" text="Net estimated revenue based on price & download velocity." />
            </th>
            <th className={styles.th}>
              <MetricTooltip title="Trend Score" text="Calculated 0-100 score weighing 35% Downloads, 25% Rank, 15% Reviews." />
            </th>
            <th className={styles.th}>
              <MetricTooltip title="Rating" text="Average user review rating out of 5.0." />
            </th>
          </tr>
        </thead>
        <tbody>
          {visibleItems.map((game, idx) => {
            const growth = game.growthPercentage || 0;
            const isPositive = growth > 0;
            const isNegative = growth < 0;

            const trendClass = isPositive ? styles.metricPositive : isNegative ? styles.metricNegative : styles.metricNeutral;
            const trendIcon = isPositive ? <ArrowUpRight size={14} /> : isNegative ? <ArrowDownRight size={14} /> : <Minus size={14} />;

            const sparklineColor = isPositive ? '#10b981' : isNegative ? '#f87171' : '#94a3b8';

            return (
              <tr key={game.id || idx} className={styles.tr}>
                <td className={styles.td} style={{ color: '#64748b', fontWeight: 800 }}>
                  {idx + 1}
                </td>
                <td className={styles.td}>
                  <Link href={`/app/${game.appId}`} className={styles.gameCell}>
                    <img src={game.icon} alt="" className={styles.icon} />
                    <div className={styles.titleGroup}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className={styles.title}>{game.title}</span>
                        {game.isBreakout && (
                          <span className={styles.breakoutBadge}>BREAKOUT</span>
                        )}
                      </div>
                      <span className={styles.dev}>{game.developer || 'Unknown Developer'}</span>
                    </div>
                  </Link>
                </td>

                {/* Downloads Column + Sparkline */}
                <td className={styles.td}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className={styles.metricPositive}>+{formatNumber(game.installs)}</span>
                    <Sparkline color="#10b981" width={40} height={16} />
                  </div>
                </td>

                {/* Revenue Column + Sparkline */}
                <td className={styles.td}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ color: '#c084fc' }}>{formatCurrency(game.estimatedRevenue)}</span>
                    <Sparkline color="#c084fc" width={40} height={16} />
                  </div>
                </td>

                {/* Trend Score Column + Sparkline */}
                <td className={styles.td}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className={trendClass}>
                      {trendIcon}
                      {game.trendScore?.toFixed(0) || 50} TS
                    </span>
                    <Sparkline color={sparklineColor} width={40} height={16} />
                  </div>
                </td>

                {/* Rating Column */}
                <td className={styles.td}>
                  <span style={{ color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Star size={14} fill="currentColor" />
                    {game.score ? Number(game.score).toFixed(1) : '4.5'}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {displayCount < items.length && (
        <div style={{ padding: '16px', textContent: 'center', textAlign: 'center' }}>
          <button
            onClick={() => setDisplayCount(prev => prev + 50)}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              color: '#ffffff',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '10px',
              padding: '8px 20px',
              fontSize: '0.85rem',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            Load More Games ({items.length - displayCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
