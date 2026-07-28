"use client";

import { useEffect, useState, use } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import styles from './DeveloperDetails.module.css';

const HistoricalChart = dynamic(() => import('@/components/HistoricalChart'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '320px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(15, 23, 42, 0.4)', borderRadius: '12px' }}>
      <div className="spinner"></div>
    </div>
  )
});

export default function DeveloperAnalytics({ params }) {
  const resolvedParams = use(params);
  const developerId = resolvedParams.id;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('revenue'); // revenue, trending, newest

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
        console.error(err);
        setData({ error: 'Failed to load developer analytics' });
        setLoading(false);
      });
  }, [developerId]);

  if (loading) {
    return (
      <div className={styles.loadingScreen}>
        <div className={styles.spinner}></div>
        <p style={{ color: '#94a3b8', fontWeight: 600 }}>Calculating Developer Portfolio Analytics...</p>
      </div>
    );
  }

  if (data?.error) {
    return (
      <div className={styles.errorScreen}>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 800 }}>{data.error}</h1>
        <Link href="/" className={styles.backLink}>← Return Home</Link>
      </div>
    );
  }

  const {
    developer,
    stats,
    mostSuccessfulGame,
    fastestGrowingGame,
    topRevenueGames,
    topTrendingGames,
    newestReleases
  } = data;

  const formatNumber = (num) => {
    if (!num || num === 0) return '0';
    const n = Number(num);
    if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toLocaleString();
  };

  const formatCurrency = (num) => {
    if (!num || num === 0) return '$0';
    const n = Number(num);
    if (n >= 1000000000) return '$' + (n / 1000000000).toFixed(1) + 'B';
    if (n >= 1000000) return '$' + (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return '$' + (n / 1000).toFixed(0) + 'K';
    return '$' + n.toLocaleString();
  };

  return (
    <div className={styles.container}>
      {/* Header Profile Banner */}
      <div className={styles.header}>
        <div className={styles.headerContent}>
          <Link href="/" className={styles.backLink}>
            ← Back to Dashboard
          </Link>
          <div className={styles.profileRow}>
            <div className={styles.profileLeft}>
              <div className={styles.profileAvatar}>
                {developer.name.charAt(0)}
              </div>
              <div>
                <h1 className={styles.profileName}>{developer.name}</h1>
                <div className={styles.profileMeta}>
                  {developer.website && (
                    <a href={developer.website} target="_blank" rel="noreferrer" className={styles.profileLink}>
                      🌐 {developer.website.replace(/^https?:\/\//, '')}
                    </a>
                  )}
                  {developer.email && (
                    <a href={`mailto:${developer.email}`} className={styles.profileLink}>
                      ✉️ {developer.email}
                    </a>
                  )}
                  <span>📅 Active since {new Date(developer.createdAt).getFullYear()}</span>
                </div>
              </div>
            </div>

            {/* 1. Developer Score Ring Badge */}
            <div className={styles.scoreBadgeContainer}>
              <div className={styles.scoreRing} style={{ '--score-pct': stats.developerScore }}>
                <div className={styles.scoreInner}>
                  {stats.developerScore}
                </div>
              </div>
              <div className={styles.scoreLabel}>
                <span className={styles.scoreTitle}>Developer Score</span>
                <span className={styles.scoreSub}>
                  {stats.developerScore >= 80 ? '👑 Tier 1 Elite' : stats.developerScore >= 60 ? '🔥 High Performer' : '📈 Growing Studio'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.mainContent}>
        {/* KPI Grid (8 Key Metrics) */}
        <div className={styles.kpiGrid}>
          {/* 2. Total Games */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Total Games</span>
            <span className={styles.kpiValue}>{stats.totalGames}</span>
            <span className={styles.kpiSub}>Active Portfolio</span>
          </div>

          {/* 3. Total Estimated Downloads */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Total Downloads</span>
            <span className={`${styles.kpiValue} ${styles.kpiGreen}`}>{formatNumber(stats.totalDownloads)}+</span>
            <span className={styles.kpiSub}>Cumulative Reach</span>
          </div>

          {/* 4. Total Estimated Revenue */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Total Revenue</span>
            <span className={`${styles.kpiValue} ${styles.kpiPurple}`}>{formatCurrency(stats.totalRevenue)}</span>
            <span className={styles.kpiSub}>Estimated Net Earnings</span>
          </div>

          {/* 5. Average Rating */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Average Rating</span>
            <span className={`${styles.kpiValue} ${styles.kpiAmber}`}>{stats.averageRating} ★</span>
            <span className={styles.kpiSub}>Out of 5.0</span>
          </div>

          {/* 6. Average Review Count */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Average Reviews</span>
            <span className={`${styles.kpiValue} ${styles.kpiCyan}`}>{formatNumber(stats.averageReviewCount)}</span>
            <span className={styles.kpiSub}>Reviews per Game</span>
          </div>

          {/* 7. Average Downloads per Game */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Avg Downloads / Game</span>
            <span className={styles.kpiValue}>{formatNumber(stats.averageDownloadsPerGame)}+</span>
            <span className={styles.kpiSub}>Per Title Output</span>
          </div>

          {/* 13. Average Revenue per Month */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Avg Revenue / Month</span>
            <span className={`${styles.kpiValue} ${styles.kpiPurple}`}>{formatCurrency(stats.averageRevenuePerMonth)}</span>
            <span className={styles.kpiSub}>Monthly Run-Rate</span>
          </div>

          {/* 15. Monthly Growth */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Monthly Growth</span>
            <span className={`${styles.kpiValue} ${styles.kpiGreen}`}>
              {stats.monthlyGrowthPct > 0 ? `+${stats.monthlyGrowthPct}%` : `${stats.monthlyGrowthPct}%`}
            </span>
            <span className={styles.kpiSub}>30-Day Portfolio Trajectory</span>
          </div>
        </div>

        {/* Highlight Cards (Most Successful & Fastest Growing Games) */}
        <div className={styles.highlightsGrid}>
          {/* 8. Most Successful Game */}
          {mostSuccessfulGame && (
            <div className={styles.highlightCard}>
              <div className={styles.highlightTitle}>
                🏆 Most Successful Game
              </div>
              <Link href={`/app/${mostSuccessfulGame.appId}`} className={styles.highlightGameRow}>
                <img src={mostSuccessfulGame.icon} alt="" className={styles.highlightIcon} />
                <div>
                  <h4 className={styles.highlightName}>{mostSuccessfulGame.title}</h4>
                  <div className={styles.highlightMeta}>
                    {formatNumber(mostSuccessfulGame.installs)}+ Downloads • {formatCurrency(mostSuccessfulGame.estimatedRevenue)} Est. Revenue
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* 9. Fastest Growing Game */}
          {fastestGrowingGame && (
            <div className={styles.highlightCard}>
              <div className={styles.highlightTitle}>
                ⚡ Fastest Growing Game
              </div>
              <Link href={`/app/${fastestGrowingGame.appId}`} className={styles.highlightGameRow}>
                <img src={fastestGrowingGame.icon} alt="" className={styles.highlightIcon} />
                <div>
                  <h4 className={styles.highlightName}>{fastestGrowingGame.title}</h4>
                  <div className={styles.highlightMeta} style={{ color: '#c084fc' }}>
                    Trend Score: {fastestGrowingGame.trendScore}/100 • {formatNumber(fastestGrowingGame.installs)}+ Installs
                  </div>
                </div>
              </Link>
            </div>
          )}
        </div>

        {/* Portfolio Insight Tiles */}
        <div className={styles.insightsGrid}>
          {/* 10. Most Downloaded Genre */}
          <div className={styles.insightTile}>
            <span className={styles.insightLabel}>Most Downloaded Genre</span>
            <span className={styles.insightVal}>{stats.mostDownloadedGenre}</span>
          </div>

          {/* 11. Most Released Genre */}
          <div className={styles.insightTile}>
            <span className={styles.insightLabel}>Most Released Genre</span>
            <span className={styles.insightVal}>{stats.mostReleasedGenre}</span>
          </div>

          {/* 12. Publishing Frequency */}
          <div className={styles.insightTile}>
            <span className={styles.insightLabel}>Publishing Frequency</span>
            <span className={styles.insightVal}>{stats.publishingFrequency}</span>
          </div>

          {/* 14. Countries Published */}
          <div className={styles.insightTile}>
            <span className={styles.insightLabel}>Countries Published</span>
            <span className={styles.insightVal}>{stats.countriesPublishedStr}</span>
          </div>
        </div>

        {/* 16. Historical Growth Chart (Interactive Trajectory) */}
        <div className={styles.panel}>
          <HistoricalChart 
            target="developer" 
            id={developer.id} 
            title="Portfolio Trajectory & Historical Growth" 
            defaultMetric="downloads" 
          />
        </div>

        {/* Segmented Game Tables (17, 18, 19) */}
        <div className={styles.panel}>
          <div className={styles.tabsRow}>
            {/* 18. Top Revenue Games */}
            <button 
              className={`${styles.tabBtn} ${activeTab === 'revenue' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('revenue')}
            >
              💰 Top Revenue Games ({topRevenueGames.length})
            </button>

            {/* 19. Top Trending Games */}
            <button 
              className={`${styles.tabBtn} ${activeTab === 'trending' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('trending')}
            >
              🔥 Top Trending Games ({topTrendingGames.length})
            </button>

            {/* 17. Newest Releases */}
            <button 
              className={`${styles.tabBtn} ${activeTab === 'newest' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('newest')}
            >
              🚀 Newest Releases ({newestReleases.length})
            </button>
          </div>

          <div className={styles.gamesTable}>
            {(activeTab === 'revenue' ? topRevenueGames : activeTab === 'trending' ? topTrendingGames : newestReleases).map((game, idx) => (
              <Link href={`/app/${game.appId}`} key={game.id} className={styles.gameRow}>
                <div className={styles.gameRowLeft}>
                  <span className={styles.gameRowRank}>{idx + 1}</span>
                  <img src={game.icon} alt="" className={styles.gameRowIcon} />
                  <div>
                    <h4 className={styles.gameRowTitle}>{game.title}</h4>
                    <span className={styles.gameRowMeta}>
                      {game.genre} • ★ {game.score ? Number(game.score).toFixed(1) : '4.0'}
                    </span>
                  </div>
                </div>

                <div className={styles.gameRowRight}>
                  {activeTab === 'revenue' && (
                    <div>
                      <div className={`${styles.gameMetric} ${styles.gameMetricPurple}`}>{formatCurrency(game.estimatedRevenue)}</div>
                      <div className={styles.kpiSub}>Est. Revenue</div>
                    </div>
                  )}

                  {activeTab === 'trending' && (
                    <div>
                      <div className={`${styles.gameMetric} ${styles.gameMetricGreen}`}>Score: {game.trendScore}/100</div>
                      <div className={styles.kpiSub}>{game.trendReason || 'High Trajectory'}</div>
                    </div>
                  )}

                  {activeTab === 'newest' && (
                    <div>
                      <div className={styles.gameMetric}>{game.releasedAt ? new Date(game.releasedAt).toLocaleDateString() : 'Recent'}</div>
                      <div className={styles.kpiSub}>Release Date</div>
                    </div>
                  )}

                  <div>
                    <div className={styles.gameMetric}>{formatNumber(game.installs)}+</div>
                    <div className={styles.kpiSub}>Downloads</div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
