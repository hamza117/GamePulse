"use client";

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import HistoricalChart from '@/components/HistoricalChart';
import styles from './DeveloperDetails.module.css';

export default function DeveloperAnalytics({ params }) {
  const resolvedParams = use(params);
  const developerId = resolvedParams.id;
  
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/developer/${developerId}`)
      .then(async (res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return { error: 'Failed to load developer analytics' };
        }
        return res.json();
      })
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((err) => {
        setData({ error: 'Failed to load developer analytics' });
        setLoading(false);
      });
  }, [developerId]);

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
        <Link href="/" className={styles.backLink}>← Return Home</Link>
      </div>
    );
  }

  const { developer, stats, topGames, recentReleases, publishers } = data;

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
              {developer.name.charAt(0)}
            </div>
            <div className={styles.profileInfo}>
              <h1 className={styles.profileName}>{developer.name}</h1>
              <div className={styles.profileMeta}>
                {developer.website && (
                  <a href={developer.website} target="_blank" rel="noreferrer" className={styles.profileLink}>
                    🌐 {developer.website}
                  </a>
                )}
                {developer.email && (
                  <a href={`mailto:${developer.email}`} className={styles.profileLink}>
                    ✉️ {developer.email}
                  </a>
                )}
                <span>📅 Joined {new Date(developer.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.mainContent}>
        {/* KPI Cards */}
        <div className={styles.kpiGrid}>
          <div className={styles.kpiCard}>
            <p className={styles.kpiLabel}>Total Games</p>
            <p className={styles.kpiValue}>{stats.totalGames}</p>
          </div>
          <div className={styles.kpiCard}>
            <p className={styles.kpiLabel}>Total Downloads</p>
            <p className={`${styles.kpiValue} ${styles.kpiValueGradientGreen}`}>
              {formatNumber(stats.totalDownloads)}+
            </p>
          </div>
          <div className={styles.kpiCard}>
            <p className={styles.kpiLabel}>Average Rating</p>
            <div className={styles.kpiValueRow}>
              <p className={`${styles.kpiValue} ${styles.kpiValueYellow}`}>{stats.averageRating}</p>
              <p className={styles.kpiValueSub}>/ 5.0</p>
            </div>
          </div>
          <div className={styles.kpiCard}>
            <p className={styles.kpiLabel}>Growth Score</p>
            <div className={styles.kpiValueRow}>
              <p className={`${styles.kpiValue} ${styles.kpiValueIndigo}`}>{stats.growthScore}</p>
              <span className={styles.kpiBadge}>Trend Velocity</span>
            </div>
          </div>
        </div>

        <div className={styles.columns}>
          {/* Main Column */}
          <div className={styles.columnLeft}>
            {/* Top Games */}
            <div className={styles.panel}>
              <h2 className={styles.panelTitle}>Top Performing Games</h2>
              <div className={styles.listContainer}>
                {topGames.map((game, i) => (
                  <Link href={`/app/${game.appId}`} key={game.id} className={styles.listItem}>
                    <div className={styles.listItemRank}>{i + 1}</div>
                    <img src={game.icon} alt={game.title} className={styles.listItemIcon} />
                    <div className={styles.listItemInfo}>
                      <h3 className={styles.listItemTitle}>{game.title}</h3>
                      <p className={styles.listItemSub}>★ {game.score?.toFixed(1) || 'N/A'}</p>
                    </div>
                    <div className={styles.listItemRight}>
                      <p className={styles.metricGreen}>{formatNumber(game.installs)}+</p>
                      <p className={styles.metricLabel}>Downloads</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Ranking History Summary */}
            <div className={styles.panel}>
              <h2 className={styles.panelTitle}>Recent Ranking Activity</h2>
              <div className={styles.rankingContainer}>
                {data.games.flatMap(g => g.rankingHistory).length > 0 ? (
                  <>
                    {data.games.flatMap(g => g.rankingHistory)
                      .sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                      .slice(0, 10)
                      .map((rh, i) => {
                        const targetGame = data.games.find(g => g.id === rh.gameId);
                        return (
                          <div key={i} className={styles.rankingItem}>
                            <div className={styles.rankingItemLeft}>
                              <span className={styles.rankingItemTitle}>{targetGame?.title}</span>
                              <span className={styles.rankingItemDivider}>|</span>
                              <span className={styles.rankingItemCollection}>{rh.collection}</span>
                            </div>
                            <div className={styles.rankingItemRight}>
                              <span className={styles.rankingItemRank}>#{rh.rank}</span>
                              <p className={styles.rankingItemDate}>{new Date(rh.date).toLocaleDateString()}</p>
                            </div>
                          </div>
                        )
                      })}
                  </>
                ) : (
                  <p className={styles.emptyText}>No ranking history available for this developer's portfolio yet.</p>
                )}
              </div>
            </div>

            {/* Historical Charts */}
            <HistoricalChart target="developer" id={developer.id} title="Developer Portfolio Trajectory" defaultMetric="downloads" isLiveScraped={data.isLiveScraped} />
            
          </div>

          {/* Sidebar */}
          <div className={styles.columnRight}>
            {/* Publisher Associations */}
            <div className={styles.panel}>
              <h2 className={styles.panelTitleSmall}>Publisher Associations</h2>
              {publishers.length > 0 ? (
                <div className={styles.sidebarList}>
                  {publishers.map(pub => (
                    <Link href={`/publisher/${encodeURIComponent(pub.name)}`} key={pub.id} className={styles.sidebarPubItem}>
                        <p className={styles.sidebarPubTitle}>{pub.name}</p>
                        {pub.marketShare && <p className={styles.sidebarPubShare}>Market Share: {pub.marketShare}%</p>}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className={styles.emptyText}>This developer self-publishes their titles.</p>
              )}
            </div>

            {/* Recent Releases */}
            <div className={styles.panel}>
              <h2 className={styles.panelTitleSmall}>Recent Releases</h2>
              <div className={styles.sidebarList}>
                {recentReleases.map(game => (
                  <Link href={`/app/${game.appId}`} key={game.id} className={styles.sidebarGameItem}>
                      <img src={game.icon} alt="" className={styles.sidebarGameIcon} />
                      <div>
                        <p className={styles.sidebarGameTitle}>{game.title}</p>
                        <p className={styles.sidebarGameDate}>{new Date(game.releasedAt).toLocaleDateString()}</p>
                      </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
