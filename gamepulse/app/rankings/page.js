"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Globe2, TrendingUp, TrendingDown, Minus, Trophy, Download } from 'lucide-react';
import { exportToCSV } from '@/lib/export';
import styles from './Rankings.module.css';

export default function Rankings() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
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

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/rankings?country=${country}&collection=${collection}`, { signal: controller.signal })
      .then(async res => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return { error: 'Failed to load rankings (server error).' };
        }
        return res.json();
      })
      .then(d => {
        if (d.error) setError(d.error);
        else {
          setData(d);
          setError(null);
        }
        setLoading(false);
      })
      .catch(err => {
        if (err.name === 'AbortError') return;
        setError('Failed to load rankings.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [country, collection]);

  return (
    <div className={styles.container}>
      
      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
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
                    {countries.find(c => c.id === country)?.label} - {collections.find(c => c.id === collection)?.label}
                  </h2>
                  <p className={styles.boardDate}>Updated: {new Date(data.date).toLocaleDateString()}</p>
                </div>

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

            <div className={styles.boardList}>
              {data.rankings.map((row) => (
                <Link href={`/app/${row.game.appId}`} key={row.game.id} className={styles.row}>
                  
                  {/* Rank Number */}
                  <div className={`${styles.rankNumber} ${row.currentRank <= 3 ? styles.rankTop3 : ''}`}>
                    {row.currentRank}
                  </div>

                  {/* Movement Indicator */}
                  <div className={styles.movement}>
                    {row.status === 'UP' && (
                      <div className={styles.moveUp}>
                        <TrendingUp size={14} strokeWidth={3} />
                        <span>{row.movement}</span>
                      </div>
                    )}
                    {row.status === 'DOWN' && (
                      <div className={styles.moveDown}>
                        <TrendingDown size={14} strokeWidth={3} />
                        <span>{Math.abs(row.movement)}</span>
                      </div>
                    )}
                    {row.status === 'SAME' && (
                      <div className={styles.moveSame}>
                        <Minus size={20} />
                      </div>
                    )}
                    {row.status === 'NEW' && (
                      <div className={styles.moveNew}>New</div>
                    )}
                  </div>

                  {/* App Info */}
                  <img src={row.game.icon} alt="" className={styles.appIcon} />
                  
                  <div className={styles.appInfo}>
                    <h3 className={styles.appTitle}>{row.game.title}</h3>
                    <p className={styles.appDev}>{row.game.developer}</p>
                  </div>

                  {/* KPIs */}
                  <div className={styles.kpis}>
                    <div className={styles.kpiGroup}>
                      <p className={styles.kpiLabel}>Rating</p>
                      <p className={styles.kpiValueRating}>★ {row.game.score?.toFixed(1) || 'N/A'}</p>
                    </div>
                    <div className={styles.kpiGroup}>
                      <p className={styles.kpiLabel}>Trend</p>
                      <p className={styles.kpiValueTrend}>{row.game.trendScore?.toFixed(0)} TS</p>
                    </div>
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
