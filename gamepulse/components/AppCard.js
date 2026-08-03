'use client';
import { useState, useEffect } from 'react';
import { Star, Download, Bookmark, Zap } from 'lucide-react';
import Link from 'next/link';
import { getResizedImage } from '@/lib/image';

export default function AppCard({ app }) {
  const [isWatched, setIsWatched] = useState(false);

  useEffect(() => {
    const watchlist = JSON.parse(localStorage.getItem('gamepulse_watchlist') || '[]');
    setIsWatched(watchlist.includes(app.appId));
  }, [app.appId]);

  const toggleWatchlist = (e) => {
    e.preventDefault(); // Prevent navigating to app details
    const watchlist = JSON.parse(localStorage.getItem('gamepulse_watchlist') || '[]');
    let newWatchlist;
    if (watchlist.includes(app.appId)) {
      newWatchlist = watchlist.filter(id => id !== app.appId);
      setIsWatched(false);
    } else {
      newWatchlist = [...watchlist, app.appId];
      setIsWatched(true);
    }
    localStorage.setItem('gamepulse_watchlist', JSON.stringify(newWatchlist));
    window.dispatchEvent(new Event('watchlist_updated'));
  };

  const formatInstalls = (installs) => {
    if (!installs) return 'N/A';
    if (typeof installs === 'number') {
      if (installs > 1000000) return (installs / 1000000).toFixed(1) + 'M+';
      if (installs > 1000) return (installs / 1000).toFixed(1) + 'K+';
    }
    return installs;
  };

  const appId = app.appId || app.id || '';
  const devName = typeof app.developer === 'object' 
    ? (app.developer?.name || app.developerName || 'Unknown') 
    : (app.developer || app.developerName || 'Unknown');

  return (
    <Link href={`/app/${encodeURIComponent(appId)}`}>
      <div className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', height: '100%', cursor: 'pointer', animation: 'fadeIn 0.5s ease forwards', position: 'relative' }}>
        
        {app.viabilityScore ? (
          <div 
            title={`Market Viability Index: ${app.viabilityScore}/100 — ${app.viabilityLabel}`}
            style={{
              position: 'absolute',
              top: '12px',
              left: '12px',
              background: app.viabilityScore >= 85 ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : app.viabilityScore >= 75 ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)' : 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
              color: '#ffffff',
              padding: '3px 9px',
              borderRadius: '6px',
              fontSize: '0.72rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              boxShadow: '0 2px 10px rgba(0,0,0,0.4)',
              zIndex: 2
            }}
          >
            <Zap size={12} fill="#ffffff" />
            <span>{app.viabilityLabel || '🔥 Breakout Winner'}</span>
            <span style={{ opacity: 0.85, fontSize: '0.68rem' }}>({app.viabilityScore})</span>
          </div>
        ) : app.isBreakout ? (
          <div 
            title={app.breakoutReason || 'Breakout hit: High growth across downloads, reviews & rankings'}
            style={{
              position: 'absolute',
              top: '12px',
              left: '12px',
              background: 'linear-gradient(135deg, #f43f5e 0%, #ef4444 100%)',
              color: '#ffffff',
              padding: '2px 8px',
              borderRadius: '6px',
              fontSize: '0.7rem',
              fontWeight: 800,
              letterSpacing: '0.05em',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              boxShadow: '0 0 12px rgba(244, 63, 94, 0.6)',
              zIndex: 2
            }}
          >
            <Zap size={12} fill="#ffffff" />
            BREAKOUT {app.breakoutScore ? `(${app.breakoutScore})` : ''}
          </div>
        ) : null}

        <button 
          onClick={toggleWatchlist}
          style={{ position: 'absolute', top: '12px', right: '12px', background: 'transparent', border: 'none', cursor: 'pointer', color: isWatched ? '#10b981' : 'var(--text-secondary)', zIndex: 2 }}
        >
          <Bookmark size={24} fill={isWatched ? '#10b981' : 'none'} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px', marginTop: app.isBreakout ? '16px' : '0' }}>
          <img 
            src={getResizedImage(app.icon, '=s512')} 
            alt={app.title || ''} 
            referrerPolicy="no-referrer"
            style={{ width: '64px', height: '64px', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }} 
          />
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <h3 style={{ margin: '0 0 4px 0', fontSize: '1.1rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {app.title || 'Untitled App'}
            </h3>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {devName}
            </p>
          </div>
        </div>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#FFD700' }}>
            <Star size={16} fill="currentColor" />
            <span style={{ fontSize: '0.9rem', color: 'var(--text-primary)', fontWeight: 'bold' }}>
              {app.scoreText || app.score?.toFixed(1) || 'N/A'}
            </span>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-secondary)' }}>
            <Download size={16} />
            <span style={{ fontSize: '0.9rem' }}>
              {formatInstalls(app.installs)}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
