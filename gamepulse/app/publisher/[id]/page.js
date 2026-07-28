"use client";

import { useEffect, useState, use } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import styles from './PublisherDetails.module.css';

const HistoricalChart = dynamic(() => import('@/components/HistoricalChart'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '320px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(15, 23, 42, 0.4)', borderRadius: '12px' }}>
      <div className="spinner"></div>
    </div>
  )
});

export default function PublisherAnalytics({ params }) {
  const resolvedParams = use(params);
  const publisherId = decodeURIComponent(resolvedParams.id);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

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
        console.error(err);
        setData({ error: 'Failed to load publisher analytics' });
        setLoading(false);
      });
  }, [publisherId]);

  if (loading) {
    return (
      <div className={styles.loadingScreen}>
        <div className={styles.spinner}></div>
        <p style={{ color: '#94a3b8', fontWeight: 600 }}>Calculating Advanced Publisher Analytics...</p>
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
    publisher,
    stats,
    topGenres,
    topCountries,
    highestRevenueGame,
    fastestGrowingGame,
    highestRatedGame,
    publisherTimeline,
    monthlyReleases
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
      {/* Header Banner */}
      <div className={styles.header}>
        <div className={styles.headerContent}>
          <Link href="/" className={styles.backLink}>
            ← Back to Dashboard
          </Link>
          
          <div className={styles.profileRow}>
            <div className={styles.profileLeft}>
              <div className={styles.profileAvatar}>
                {publisher.name.charAt(0)}
              </div>
              <div>
                <div className={styles.profileTitleRow}>
                  <h1 className={styles.profileName}>{publisher.name}</h1>
                  <span className={styles.rankBadge}>Top #{stats.publisherRanking} Global</span>
                </div>
                <div className={styles.profileMeta}>
                  <span>🏢 Enterprise Publisher</span>
                  <span>📊 {publisher.marketShare}% Market Share</span>
                  <span>📈 {stats.growthTrend}</span>
                </div>
              </div>
            </div>

            {/* 1. Publisher Score Ring Badge */}
            <div className={styles.scoreBadgeContainer}>
              <div className={styles.scoreRing} style={{ '--score-pct': stats.publisherScore }}>
                <div className={styles.scoreInner}>
                  {stats.publisherScore}
                </div>
              </div>
              <div className={styles.scoreLabel}>
                <span className={styles.scoreTitle}>Publisher Score</span>
                <span className={styles.scoreSub}>
                  {stats.publisherScore >= 80 ? '👑 Major Global Leader' : stats.publisherScore >= 60 ? '🔥 Premier Publisher' : '📈 Expanding Enterprise'}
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
            <span className={styles.kpiSub}>Portfolio Size</span>
          </div>

          {/* 3. Total Downloads */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Total Downloads</span>
            <span className={`${styles.kpiValue} ${styles.kpiGreen}`}>{formatNumber(stats.totalDownloads)}+</span>
            <span className={styles.kpiSub}>Lifetime Downloads</span>
          </div>

          {/* 4. Total Revenue */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Total Revenue</span>
            <span className={`${styles.kpiValue} ${styles.kpiPurple}`}>{formatCurrency(stats.totalRevenue)}</span>
            <span className={styles.kpiSub}>Estimated Lifetime Earnings</span>
          </div>

          {/* 6. Average Revenue */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Average Revenue</span>
            <span className={`${styles.kpiValue} ${styles.kpiPurple}`}>{formatCurrency(stats.averageRevenue)}</span>
            <span className={styles.kpiSub}>Per Game Revenue</span>
          </div>

          {/* 7. Average Downloads */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Average Downloads</span>
            <span className={`${styles.kpiValue} ${styles.kpiCyan}`}>{formatNumber(stats.averageDownloads)}+</span>
            <span className={styles.kpiSub}>Per Game Installs</span>
          </div>

          {/* 9. Revenue Growth */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Revenue Growth</span>
            <span className={`${styles.kpiValue} ${styles.kpiGreen}`}>
              {stats.revenueGrowthPct > 0 ? `+${stats.revenueGrowthPct}%` : `${stats.revenueGrowthPct}%`}
            </span>
            <span className={styles.kpiSub}>30-Day Revenue Delta</span>
          </div>

          {/* 10. Download Growth */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Download Growth</span>
            <span className={`${styles.kpiValue} ${styles.kpiGreen}`}>
              {stats.downloadGrowthPct > 0 ? `+${stats.downloadGrowthPct}%` : `${stats.downloadGrowthPct}%`}
            </span>
            <span className={styles.kpiSub}>30-Day Install Velocity</span>
          </div>

          {/* 18. Growth Trend Status */}
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Growth Trend</span>
            <span className={`${styles.kpiValue} ${styles.kpiPink}`} style={{ fontSize: '1.2rem' }}>
              {stats.growthTrend.split('(')[0]}
            </span>
            <span className={styles.kpiSub}>Current Trajectory Status</span>
          </div>
        </div>

        {/* Highlights Grid (Highest Revenue, Fastest Growing, Highest Rated Games) */}
        <div className={styles.highlightsGrid}>
          {/* 12. Highest Revenue Game */}
          {highestRevenueGame && (
            <div className={styles.highlightCard}>
              <div className={styles.highlightTitle}>
                💰 Highest Revenue Game
              </div>
              <Link href={`/app/${highestRevenueGame.appId}`} className={styles.highlightGameRow}>
                <img src={highestRevenueGame.icon} alt="" className={styles.highlightIcon} />
                <div>
                  <h4 className={styles.highlightName}>{highestRevenueGame.title}</h4>
                  <div className={styles.highlightMeta} style={{ color: '#c084fc' }}>
                    {formatCurrency(highestRevenueGame.estimatedRevenue)} Est. Revenue • {formatNumber(highestRevenueGame.installs)}+ Installs
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* 11. Fastest Growing Game */}
          {fastestGrowingGame && (
            <div className={styles.highlightCard}>
              <div className={styles.highlightTitle}>
                ⚡ Fastest Growing Game
              </div>
              <Link href={`/app/${fastestGrowingGame.appId}`} className={styles.highlightGameRow}>
                <img src={fastestGrowingGame.icon} alt="" className={styles.highlightIcon} />
                <div>
                  <h4 className={styles.highlightName}>{fastestGrowingGame.title}</h4>
                  <div className={styles.highlightMeta} style={{ color: '#f472b6' }}>
                    Trend Score: {fastestGrowingGame.trendScore}/100 • {formatNumber(fastestGrowingGame.installs)}+ Installs
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* 13. Highest Rated Game */}
          {highestRatedGame && (
            <div className={styles.highlightCard}>
              <div className={styles.highlightTitle}>
                ⭐ Highest Rated Game
              </div>
              <Link href={`/app/${highestRatedGame.appId}`} className={styles.highlightGameRow}>
                <img src={highestRatedGame.icon} alt="" className={styles.highlightIcon} />
                <div>
                  <h4 className={styles.highlightName}>{highestRatedGame.title}</h4>
                  <div className={styles.highlightMeta} style={{ color: '#fbbf24' }}>
                    ★ {highestRatedGame.score ? Number(highestRatedGame.score).toFixed(1) : '5.0'} Rating • {formatNumber(highestRatedGame.installs)}+ Installs
                  </div>
                </div>
              </Link>
            </div>
          )}
        </div>

        {/* Portfolio Insight Tiles */}
        <div className={styles.insightsGrid}>
          {/* 5. Top Genres */}
          <div className={styles.insightTile}>
            <span className={styles.insightLabel}>Top Genres</span>
            <div className={styles.countryTags}>
              {topGenres.map(g => (
                <span key={g.name} className={styles.countryTag}>
                  {g.name} ({g.count})
                </span>
              ))}
            </div>
          </div>

          {/* 8. Publishing Frequency */}
          <div className={styles.insightTile}>
            <span className={styles.insightLabel}>Publishing Frequency</span>
            <span className={styles.insightVal}>{stats.publishingFrequency}</span>
          </div>

          {/* 16. Top Countries */}
          <div className={styles.insightTile}>
            <span className={styles.insightLabel}>Top Countries</span>
            <div className={styles.countryTags}>
              {topCountries.map(c => (
                <span key={c} className={styles.countryTag}>
                  🌐 {c}
                </span>
              ))}
            </div>
          </div>

          {/* 17. Monthly Releases */}
          <div className={styles.insightTile}>
            <span className={styles.insightLabel}>Monthly Release Velocity</span>
            <span className={styles.insightVal}>
              {monthlyReleases.length > 0 ? `${monthlyReleases.length} Active Months` : 'Consistent Pipeline'}
            </span>
          </div>
        </div>

        {/* 15. Historical Portfolio Trajectory */}
        <div className={styles.panel}>
          <HistoricalChart 
            target="publisher" 
            id={publisher.id} 
            title="Publisher Portfolio Historical Trajectory" 
            defaultMetric="downloads" 
          />
        </div>

        {/* 14. Publisher Release Timeline */}
        <div className={styles.panel}>
          <h3 className={styles.panelTitle}>🚀 Publisher Release Timeline</h3>
          <div className={styles.timeline}>
            {publisherTimeline.slice(-10).reverse().map(item => (
              <Link href={`/app/${item.appId}`} key={item.id} className={styles.timelineItem}>
                <div className={styles.timelineDot}></div>
                <div className={styles.timelineLeft}>
                  <img src={item.icon} alt="" className={styles.timelineIcon} />
                  <div>
                    <div className={styles.timelineTitle}>{item.title}</div>
                    <div className={styles.timelineDate}>{item.genre} • Released {item.date}</div>
                  </div>
                </div>
                <div className={styles.timelineRight}>
                  {formatNumber(item.installs)}+ Installs
                </div>
              </Link>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
