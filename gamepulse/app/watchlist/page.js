'use client';
import { useState, useEffect } from 'react';
import { Bookmark, AlertCircle } from 'lucide-react';
import AppCard from '@/components/AppCard';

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
    <div className="container animate-fade-in" style={{ paddingTop: '60px', paddingBottom: '60px' }}>
      <header style={{ textAlign: 'center', marginBottom: '40px' }}>
        <h1 style={{ fontSize: '2.5rem', fontWeight: 800, marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
          <Bookmark size={36} className="gradient-text" fill="#10b981" /> My Watchlist
        </h1>
        <p style={{ fontSize: '1.1rem', color: 'var(--text-secondary)' }}>Keep track of the download velocity and rank changes of your favorite games.</p>
      </header>

      {error && <div style={{ textAlign: 'center', color: '#ff4d4d' }}>{error}</div>}

      {!loading && apps.length === 0 && !error && (
        <div className="glass-panel" style={{ padding: '60px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          <AlertCircle size={48} style={{ margin: '0 auto 16px', opacity: 0.5 }} />
          <h3>Your watchlist is empty</h3>
          <p>Click the bookmark icon on any game card to track it here.</p>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '24px' }}>
        {apps.map((app, index) => (
          <div key={app.appId} style={{ animationDelay: `${index * 0.05}s` }}>
            <AppCard app={app} />
          </div>
        ))}
      </div>
    </div>
  );
}
