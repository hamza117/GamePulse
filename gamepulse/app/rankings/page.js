"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Globe2, TrendingUp, TrendingDown, Minus, Trophy, Download, RotateCw, Clock } from 'lucide-react';
import { exportToCSV } from '@/lib/export';
import styles from './Rankings.module.css';

function formatTimeAgo(isoString) {
  if (!isoString) return 'just now';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export default function Rankings() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [country, setCountry] = useState('us');
  const [collection, setCollection] = useState('TOP_FREE');

  const countries = [
    { id: 'global', label: '🌐 Global' },
    { id: 'us', label: '🇺🇸 United States' },
    { id: 'gb', label: '🇬🇧 United Kingdom' },
    { id: 'ca', label: '🇨🇦 Canada' },
    { id: 'au', label: '🇦🇺 Australia' },
    { id: 'in', label: '🇮🇳 India' },
    { id: 'de', label: '🇩🇪 Germany' },
    { id: 'fr', label: '🇫🇷 France' },
    { id: 'br', label: '🇧🇷 Brazil' },
    { id: 'jp', label: '🇯🇵 Japan' },
    { id: 'kr', label: '🇰🇷 South Korea' }
  ];

  const collections = [
    { id: 'TOP_FREE', label: 'Top Free' },
    { id: 'TRENDING', label: 'Trending' },
    { id: 'FASTEST_GROWING', label: 'Fastest Growing' },
    { id: 'MOST_DOWNLOADED', label: 'Most Downloaded' },
    { id: 'RECENTLY_UPDATED', label: 'Recently Updated' },
    { id: 'TOP_PAID', label: 'Top Paid' },
    { id: 'GROSSING', label: 'Top Grossing' }
  ];

  const loadRankings = (forceRefresh = false) => {
    if (forceRefresh) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    const refreshParam = forceRefresh ? '&refresh=true' : '';
    fetch(`/api/rankings?country=${encodeURIComponent(country)}&collection=${encodeURIComponent(collection)}${refreshParam}`)
      .then(async res => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return { error: 'Failed to load rankings (server error).' };
        }
        return res.json();
      })
      .then(d => {
        if (d.error) {
          setError(d.error);
        } else {
          setData(d);
          setError(null);
        }
      })
      .catch(() => {
        setError('Failed to load rankings.');
      })
      .finally(() => {
        setLoading(false);
        setIsRefreshing(false);
      });
  };

  useEffect(() => {
    loadRankings(false);
  }, [country, collection]);

  // Periodic auto-refresh every 15 minutes
  useEffect(() => {
    const timer = setInterval(() => {
      loadRankings(false);
    }, 15 * 60 * 1000);
    return () => clearInterval(timer);
  }, [country, collection]);

  const handleRefresh = () => {
    loadRankings(true);
  };

  return (
    <div className={styles.container}>
      
      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <div className={styles.radarRingSweep} />
        <div className={styles.heroContent}>
          <h1 className={styles.heroTitle}>
            <Globe2 size={48} color="var(--accent-fuchsia)" /> Global Leaderboards
          </h1>
          <p className={styles.heroSubtitle}>
            Track real-time app store rankings and historical movement across every territory.
          </p>
        </div>
      </header>

      {/* Controls */}
      <div className={styles.controlsWrapper}>
        <div className={styles.controlGroup}>
          <span className={styles.controlLabel}>Territory</span>
          <select 
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className={styles.controlSelect}
          >
            {countries.map(c => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </div>

        <div className={styles.divider}></div>

        <div className={styles.controlGroup}>
          <span className={styles.controlLabel}>Chart</span>
          <select 
            value={collection}
            onChange={(e) => setCollection(e.target.value)}
            className={styles.controlSelect}
          >
            {collections.map(c => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>

      <main className={styles.mainContent}>
        {/* Board */}
        {loading ? (
          <div className={styles.loadingState}>
            <div className="spinner" style={{ margin: '0 auto' }}></div>
          </div>
        ) : error ? (
          <div className={styles.errorState}>
            <p className={styles.errorTitle}>{error}</p>
            <p className={styles.errorSub}>Try selecting a different territory or chart type.</p>
          </div>
        ) : (
          <div className={styles.boardContainer}>
            <div className={styles.boardHeader}>
              <div>
                <h2 className={styles.boardTitle}>
                  <Trophy className="text-yellow-400" size={24} color="var(--accent-yellow)" />
                  Top {data?.rankings?.length || 100} Games — {countries.find(c => c.id === country)?.label}
                </h2>
                <p className={styles.boardDate}>
                  {collections.find(c => c.id === collection)?.label} · Updated: {new Date(data.date).toLocaleDateString()}
                </p>
              </div>

              <div className={styles.headerActions}>
                {data?.updatedAt && (
                  <div className={styles.timeBadge} title={`Last updated: ${new Date(data.updatedAt).toLocaleString()}`}>
                    <Clock size={12} />
                    <span>Updated {formatTimeAgo(data.updatedAt)}</span>
                  </div>
                )}

                <button
                  onClick={handleRefresh}
                  disabled={isRefreshing || loading}
                  className={`${styles.refreshBtn} ${isRefreshing ? styles.refreshBtnActive : ''}`}
                  title="Force refresh live leaderboards from store"
                >
                  <RotateCw size={13} className={isRefreshing ? styles.spinning : ''} />
                  <span>{isRefreshing ? 'Updating...' : 'Refresh'}</span>
                </button>

                <button 
                  onClick={() => {
                    const exportData = (data.rankings || []).map(r => ({
                      rank: r.currentRank,
                      title: r.game.title,
                      appId: r.game.appId,
                      developer: r.game.developer,
                      rating: r.game.score,
                      trendScore: r.game.trendScore
                    }));
                    exportToCSV(exportData, `rankings_${country}_${collection}.csv`);
                  }}
                  className="btn-primary"
                  style={{ padding: '8px 16px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={14} /> Export CSV
                </button>
              </div>
            </div>

            <div className={styles.boardList}>
              {(data.rankings || []).map((row) => (
                <Link href={`/app/${row.game.appId}`} key={`${row.game.id}-${row.currentRank}`} className={styles.row}>
                  <div className={styles.rankCol}>
                    <span className={`${styles.rank} ${row.currentRank <= 3 ? styles.topRank : ''}`}>
                      {row.currentRank}
                    </span>
                    <div className={styles.movementCol}>
                      {row.status === 'UP' && (
                        <span className={`${styles.movement} ${styles.up}`}>
                          <TrendingUp size={12} /> {row.movement}
                        </span>
                      )}
                      {row.status === 'DOWN' && (
                        <span className={`${styles.movement} ${styles.down}`}>
                          <TrendingDown size={12} /> {Math.abs(row.movement)}
                        </span>
                      )}
                      {row.status === 'SAME' && (
                        <span className={`${styles.movement} ${styles.same}`}>
                          <Minus size={12} />
                        </span>
                      )}
                      {row.status === 'NEW' && (
                        <span className={`${styles.movement} ${styles.newBadge}`}>
                          NEW
                        </span>
                      )}
                    </div>
                  </div>

                  <div className={styles.appIconWrapper}>
                    <img src={row.game.icon} alt={row.game.title} className={styles.appIcon} loading="lazy" />
                  </div>

                  <div className={styles.appInfo}>
                    <h3 className={styles.appTitle}>{row.game.title}</h3>
                    <p className={styles.appDev}>{row.game.developer || 'Unknown Developer'}</p>
                  </div>

                  <div className={styles.appMeta}>
                    {row.game.score ? (
                      <div className={styles.scoreBadge}>★ {Number(row.game.score).toFixed(1)}</div>
                    ) : null}
                    {row.game.trendScore > 0 && (
                      <div className={styles.trendScoreBadge}>Score: {row.game.trendScore}</div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
