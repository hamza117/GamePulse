"use client";

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import HistoricalChart from '@/components/HistoricalChart';
import styles from './PublisherDetails.module.css';

export default function PublisherAnalytics({ params }) {
  const resolvedParams = use(params);
  
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Safely decode ID or Name
  const publisherId = decodeURIComponent(resolvedParams.id);

  useEffect(() => {
    fetch(`/api/publisher/${encodeURIComponent(publisherId)}`)
      .then(async (res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return { error: 'Failed to load publisher analytics' };
        }
        return res.json();
      })
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((err) => {
        setData({ error: 'Failed to load publisher analytics' });
        setLoading(false);
      });
  }, [publisherId]);

  if (loading) {
    return (
      <div className={styles.loadingScreen}>
        <div className={styles.spinner}></div>
      </div>
    );
  }

  if (data?.error) {
    return (
      <div className={styles.errorScreen}>
        <h1 className={styles.errorTitle}>{data.error}</h1>
        <Link href="/" className={styles.errorLink}>← Return Home</Link>
      </div>
    );
  }

  const { publisher, stats, bestPerformingGames, recentGames } = data;

  const formatNumber = (num) => {
    if (!num) return '0';
    const n = Number(num);
    if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toLocaleString();
  };

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerOverlay}></div>
        <div className={styles.headerContent}>
          <Link href="/" className={styles.backLink}>
            ← Back to Home
          </Link>
          <div className={styles.profileRow}>
            <div className={styles.profileAvatar}>
              {publisher.name.charAt(0)}
            </div>
            <div className={styles.profileInfo}>
              <div className={styles.profileTitleRow}>
                <h1 className={styles.profileName}>{publisher.name}</h1>
                <span className={styles.rankBadge}>
                  Top #{stats.publisherRanking} Global
                </span>
              </div>
              <div className={styles.profileMeta}>
                <span>🏢 Verified Publisher Enterprise</span>
                {publisher.marketShare && <span>📈 {publisher.marketShare}% Est. Market Share</span>}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.mainContent}>
        {/* KPI Grid */}
        <div className={styles.kpiGrid}>
          <div className={styles.kpiCard}>
            <p className={styles.kpiLabel}>Portfolio Size</p>
            <p className={styles.kpiValue}>{stats.portfolioSize} <span className={styles.kpiValueSub}>Games</span></p>
          </div>
          
          <div className={styles.kpiCard}>
            <div className={styles.kpiCardAccentGreen}></div>
            <p className={styles.kpiLabel}>Lifetime Downloads</p>
            <p className={`${styles.kpiValue} ${styles.kpiValueGradientGreen}`}>
              {formatNumber(stats.downloads)}+
            </p>
          </div>

          <div className={styles.kpiCard}>
            <p className={styles.kpiLabel}>Avg. Rating</p>
            <p className={`${styles.kpiValue} ${styles.kpiValueYellow}`}>{stats.ratings} <span className={styles.kpiValueSub}>/ 5</span></p>
          </div>

          <div className={styles.kpiCard}>
            <p className={styles.kpiLabel}>Avg. Growth Rate</p>
            <p className={`${styles.kpiValue} ${styles.kpiValueIndigo}`}>{stats.averageGrowth}% <span className={styles.kpiValueSub}>Daily</span></p>
          </div>

          <div className={styles.kpiCard}>
            <div className={styles.kpiCardAccentFuchsia}></div>
            <p className={styles.kpiLabel}>Publisher Growth</p>
            <div className={styles.kpiValueGrowthRow}>
              <span className={styles.kpiArrow}>↑</span>
              <p className={styles.kpiValue}>
                {formatNumber(stats.publisherGrowth)}
              </p>
            </div>
            <p className={styles.kpiSubText}>New Installs / 24h</p>
          </div>
        </div>

        <div className={styles.columns}>
          {/* Best Performing Games */}
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Best Performing Games</h2>
              <span className={styles.panelBadge}>By Trend Score</span>
            </div>
            
            <div className={styles.listContainer}>
              {bestPerformingGames.map((game, i) => (
                <Link href={`/app/${game.appId}`} key={game.id} className={styles.listItem}>
                  <div className={styles.listItemRank}>{i + 1}</div>
                  <img src={game.icon} alt={game.title} className={styles.listItemIcon} />
                  <div className={styles.listItemInfo}>
                    <h3 className={styles.listItemTitle}>{game.title}</h3>
                    <div className={styles.listItemMetricsRow}>
                      <span className={styles.metricYellow}>★ {game.score?.toFixed(1) || 'N/A'}</span>
                      <span className={styles.metricGreen}>{formatNumber(game.installs)} Installs</span>
                    </div>
                  </div>
                  <div className={styles.listItemRight}>
                    <span className={styles.trendBadge}>
                      {game.trendScore.toFixed(0)} TS
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Recent Games */}
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Recent Releases</h2>
              <span className={styles.panelBadge}>Chronological</span>
            </div>
            
            <div className={styles.listContainer}>
              {recentGames.map((game) => (
                <Link href={`/app/${game.appId}`} key={game.id} className={styles.listItem}>
                  <img src={game.icon} alt={game.title} className={styles.listItemIconSmall} />
                  <div className={styles.listItemInfo}>
                    <h3 className={styles.listItemTitle}>{game.title}</h3>
                    <p className={styles.metricGray}>
                      Released {new Date(game.releasedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
                    </p>
                  </div>
                  <div className={styles.listItemRight}>
                    <span className={styles.statusLabel}>Status</span>
                    <p className={styles.statusLive}>Live</p>
                  </div>
                </Link>
              ))}
              {recentGames.length === 0 && (
                <div className={styles.emptyState}>
                  No release dates on record for this publisher.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Publisher Historical Chart */}
        <div className={styles.chartContainer}>
          <HistoricalChart target="publisher" id={publisher.id} title="Publisher Portfolio Trajectory" defaultMetric="downloads" isLiveScraped={data.isLiveScraped} />
        </div>
      </div>
    </div>
  );
}
