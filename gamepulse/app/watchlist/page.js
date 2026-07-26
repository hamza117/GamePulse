'use client';
import { useState, useEffect } from 'react';
import { Bookmark, AlertCircle, ArrowRight, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import AppCard from '@/components/AppCard';
import styles from './Watchlist.module.css';

export default function WatchlistPage() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchWatchlist = async () => {
    setLoading(true);
    const watchlist = JSON.parse(localStorage.getItem('gamepulse_watchlist') || '[]');
    if (watchlist.length === 0) {
      setApps([]);
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/watchlist?appIds=${watchlist.join(',')}`);
      if (!res.ok) throw new Error('Failed to fetch watchlist');
      const data = await res.json();
      setApps(data.apps || []);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchWatchlist();
    window.addEventListener('watchlist_updated', fetchWatchlist);
    return () => window.removeEventListener('watchlist_updated', fetchWatchlist);
  }, []);

  return (
    <div className={styles.container}>

      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <h1 className={styles.heroTitle}>
          <Bookmark size={36} color="#10b981" fill="rgba(16,185,129,0.2)" />
          My <span className="gradient-text">Watchlist</span>
        </h1>
        <p className={styles.heroSubtitle}>
          Track download velocity and rank changes for your favourite games and apps in real time.
        </p>
      </header>

      {/* Stats Strip */}
      {!loading && apps.length > 0 && (
        <div className={styles.statsStrip}>
          <div className={styles.statPill}>
            <Bookmark size={14} color="#10b981" />
            <span className={styles.statPillValue}>{apps.length}</span>
            {apps.length === 1 ? 'App Tracked' : 'Apps Tracked'}
          </div>
          <div className={styles.statPill}>
            <TrendingUp size={14} color="#6366f1" />
            Live Data
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
          <div className="spinner"></div>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className={styles.errorBox}>{error}</div>
      )}

      {/* Empty State */}
      {!loading && apps.length === 0 && !error && (
        <div className={styles.emptyState}>
          <AlertCircle size={52} className={styles.emptyIcon} color="#6366f1" style={{ margin: '0 auto 20px', opacity: 0.5, display: 'block' }} />
          <h3 className={styles.emptyTitle}>Your watchlist is empty</h3>
          <p className={styles.emptySubtitle}>
            Click the bookmark icon on any game or app card to start tracking it here.
          </p>
          <Link href="/" className={styles.emptyAction}>
            Browse Top Games <ArrowRight size={16} />
          </Link>
        </div>
      )}

      {/* App Grid */}
      {!loading && apps.length > 0 && (
        <div className={styles.grid}>
          {apps.map((app, index) => (
            <div key={app.appId} style={{ animationDelay: `${index * 0.05}s` }}>
              <AppCard app={app} />
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
