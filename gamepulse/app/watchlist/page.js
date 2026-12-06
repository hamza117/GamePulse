'use client';
import { useState, useEffect } from 'react';
import { 
  Bookmark, 
  AlertCircle, 
  ArrowRight, 
  TrendingUp, 
  Bell, 
  FileText, 
  Key, 
  Check, 
  Settings, 
  ChevronDown, 
  ChevronUp, 
  ShieldAlert 
} from 'lucide-react';
import Link from 'next/link';
import AppCard from '@/components/AppCard';
import styles from './Watchlist.module.css';

export default function WatchlistPage() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Custom Alert state
  const [showAlertPanel, setShowAlertPanel] = useState(false);
  const [alertSettings, setAlertSettings] = useState({
    ratingDrop: true,
    minRating: 4.2,
    installSurge: true,
    versionUpdate: true
  });
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    try {
      const savedAlerts = localStorage.getItem('gamepulse_watchlist_alerts');
      if (savedAlerts) {
        setAlertSettings(JSON.parse(savedAlerts));
      }
    } catch (e) {}
  }, []);

  const saveAlerts = (newSettings) => {
    setAlertSettings(newSettings);
    try {
      localStorage.setItem('gamepulse_watchlist_alerts', JSON.stringify(newSettings));
      window.dispatchEvent(new Event('watchlist_alerts_updated'));
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    } catch (e) {}
  };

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
          My <span className="gradient-text">Watchlist & Alerts</span>
        </h1>
        <p className={styles.heroSubtitle}>
          Track download velocity, configure real-time alert triggers, and generate 1-click executive intelligence dossiers for your tracked portfolio.
        </p>
      </header>

      {/* Stats & Alert Configuration Strip */}
      {!loading && apps.length > 0 && (
        <div className={styles.statsStrip}>
          <div className={styles.statPill}>
            <Bookmark size={14} color="#10b981" />
            <span className={styles.statPillValue}>{apps.length}</span>
            {apps.length === 1 ? 'App Tracked' : 'Apps Tracked'}
          </div>

          <div className={styles.statPill}>
            <TrendingUp size={14} color="#6366f1" />
            Live Data Feed
          </div>

          <button 
            onClick={() => setShowAlertPanel(!showAlertPanel)}
            className={styles.btnAlertConfig}
          >
            <Bell size={14} />
            Alert Engine ({alertSettings.ratingDrop || alertSettings.installSurge || alertSettings.versionUpdate ? 'Active' : 'Off'})
            {showAlertPanel ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      )}

      {/* Alert Configuration Drawer */}
      {showAlertPanel && (
        <div className={styles.alertBox}>
          <div className={styles.alertBoxHeader}>
            <div className={styles.alertBoxTitle}>
              <Bell size={18} color="#fbbf24" />
              Custom Portfolio Alert Triggers
            </div>
            {savedSuccess && (
              <span style={{ color: '#10b981', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                <Check size={14} /> Rules Synced
              </span>
            )}
          </div>

          <div className={styles.alertGrid}>
            <div className={styles.alertItem}>
              <div>
                <div className={styles.alertItemTitle}>Rating Drop Threshold</div>
                <div className={styles.alertItemSub}>
                  Notify if rating drops below ★ {alertSettings.minRating}
                </div>
              </div>
              <div className={styles.alertToggleRow}>
                <input 
                  type="number" 
                  step="0.1" 
                  min="3.0" 
                  max="4.9" 
                  value={alertSettings.minRating}
                  onChange={(e) => saveAlerts({ ...alertSettings, minRating: parseFloat(e.target.value) || 4.0 })}
                  style={{ width: '60px', padding: '4px 8px', borderRadius: '6px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', fontSize: '0.8rem' }}
                />
                <label className={styles.switch}>
                  <input 
                    type="checkbox" 
                    checked={alertSettings.ratingDrop}
                    onChange={(e) => saveAlerts({ ...alertSettings, ratingDrop: e.target.checked })}
                  />
                  <span className={styles.sliderRound}></span>
                </label>
              </div>
            </div>

            <div className={styles.alertItem}>
              <div>
                <div className={styles.alertItemTitle}>Install Surge Spike</div>
                <div className={styles.alertItemSub}>
                  Trigger alert when download velocity climbs +25%
                </div>
              </div>
              <div className={styles.alertToggleRow}>
                <span style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 700 }}>Velocity Monitor</span>
                <label className={styles.switch}>
                  <input 
                    type="checkbox" 
                    checked={alertSettings.installSurge}
                    onChange={(e) => saveAlerts({ ...alertSettings, installSurge: e.target.checked })}
                  />
                  <span className={styles.sliderRound}></span>
                </label>
              </div>
            </div>

            <div className={styles.alertItem}>
              <div>
                <div className={styles.alertItemTitle}>Major Version Release</div>
                <div className={styles.alertItemSub}>
                  Notify immediately when a new store build or APK goes live
                </div>
              </div>
              <div className={styles.alertToggleRow}>
                <span style={{ fontSize: '0.75rem', color: '#38bdf8', fontWeight: 700 }}>Version Monitor</span>
                <label className={styles.switch}>
                  <input 
                    type="checkbox" 
                    checked={alertSettings.versionUpdate}
                    onChange={(e) => saveAlerts({ ...alertSettings, versionUpdate: e.target.checked })}
                  />
                  <span className={styles.sliderRound}></span>
                </label>
              </div>
            </div>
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
            Click the bookmark icon on any game card or Early Breakout radar item to start tracking it with real-time alert triggers.
          </p>
          <Link href="/breakout" className={styles.emptyAction}>
            Explore Breakout Radar <ArrowRight size={16} />
          </Link>
        </div>
      )}

      {/* App Grid with Executive Dossier & ASO Quick Actions */}
      {!loading && apps.length > 0 && (
        <div className={styles.grid}>
          {apps.map((app, index) => (
            <div key={app.appId} className={styles.watchItemWrapper} style={{ animationDelay: `${index * 0.05}s` }}>
              <AppCard app={app} />
              <div className={styles.cardActionRow}>
                <Link 
                  href={`/reports?appId=${encodeURIComponent(app.appId)}`}
                  className={`${styles.btnCardAction} ${styles.btnCardActionPrimary}`}
                  title="Generate Executive Intelligence Dossier"
                >
                  <FileText size={13} /> Dossier
                </Link>

                <Link 
                  href={`/aso/spy?app1=${encodeURIComponent(app.appId)}`}
                  className={styles.btnCardAction}
                  title="Spy on Competitor Keywords"
                >
                  <Key size={13} color="#8b5cf6" /> ASO Spy
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
