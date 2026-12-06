'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import BrandedLoader from '@/components/BrandedLoader';
import { Globe, Search, ArrowUp, ArrowDown, Minus, ExternalLink, Sparkles, RotateCw, Clock } from 'lucide-react';
import styles from './Market.module.css';

const STORES = [
  { id: 'google-play', label: 'Google Play', color: '#3DDC84', badge: 'Android' },
  { id: 'app-store', label: 'App Store', color: '#FFFFFF', badge: 'iOS' },
  { id: 'amazon', label: 'Amazon', color: '#FF9900', badge: 'Amazon' },
  { id: 'roblox', label: 'Roblox', color: '#E2231A', badge: 'Roblox' },
  { id: 'steam', label: 'Steam', color: '#66C0F4', badge: 'Steam' }
];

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

function MarketContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialStore = searchParams.get('store') || 'google-play';
  const [activeStore, setActiveStore] = useState(initialStore);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filterText, setFilterText] = useState('');

  // Sync state if URL changes
  useEffect(() => {
    const urlStore = searchParams.get('store');
    if (urlStore && urlStore !== activeStore) {
      setActiveStore(urlStore);
    }
  }, [searchParams]);

  // Fetch store data
  const loadStoreData = (storeId, forceRefresh = false) => {
    if (forceRefresh) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');

    const refreshParam = forceRefresh ? '&refresh=true' : '';
    fetch(`/api/market?store=${encodeURIComponent(storeId)}${refreshParam}`)
      .then(async res => {
        if (!res.ok) throw new Error('Failed to fetch platform market data');
        return res.json();
      })
      .then(d => {
        setData(d);
      })
      .catch(err => {
        setError(err.message);
      })
      .finally(() => {
        setLoading(false);
        setIsRefreshing(false);
      });
  };

  useEffect(() => {
    loadStoreData(activeStore, false);
  }, [activeStore]);

  // Auto-refresh periodically every 15 minutes
  useEffect(() => {
    const timer = setInterval(() => {
      loadStoreData(activeStore, false);
    }, 15 * 60 * 1000);

    return () => clearInterval(timer);
  }, [activeStore]);

  const handleRefresh = () => {
    loadStoreData(activeStore, true);
  };

  const handleStoreChange = (storeId) => {
    if (storeId === activeStore) return;
    setActiveStore(storeId);
    setFilterText('');
    const newUrl = `/market?store=${encodeURIComponent(storeId)}`;
    window.history.replaceState(null, '', newUrl);
  };

  const activeStoreConfig = useMemo(() => {
    return STORES.find(s => s.id === activeStore) || STORES[0];
  }, [activeStore]);

  const filteredItems = useMemo(() => {
    if (!data || !Array.isArray(data.items)) return [];
    if (!filterText.trim()) return data.items;
    const q = filterText.toLowerCase();
    return data.items.filter(item => 
      (item.title && item.title.toLowerCase().includes(q)) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(q))
    );
  }, [data, filterText]);

  const renderMovement = (mov) => {
    if (!mov || mov === '0' || mov === '—') {
      return <span className={`${styles.movementPill} ${styles.movementNeutral}`}><Minus size={10} /></span>;
    }
    if (mov.startsWith('▲') || mov.startsWith('+')) {
      return (
        <span className={`${styles.movementPill} ${styles.movementPositive}`}>
          <ArrowUp size={10} /> {mov.replace(/[▲+]/g, '')}
        </span>
      );
    }
    if (mov.startsWith('▼') || mov.startsWith('-')) {
      return (
        <span className={`${styles.movementPill} ${styles.movementNegative}`}>
          <ArrowDown size={10} /> {mov.replace(/[▼-]/g, '')}
        </span>
      );
    }
    return <span className={`${styles.movementPill} ${styles.movementNeutral}`}>{mov}</span>;
  };

  return (
    <div className={styles.container}>
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <div className={styles.radarRingSweep} />
        <div className={styles.heroContent}>
          <h1 className={styles.heroTitle}>
            <Globe size={42} style={{ color: activeStoreConfig.color }} /> Market Overview
          </h1>
          <p className={styles.heroSubtitle}>
            Real-time top charts and platform intelligence across Google Play, App Store, Amazon, Roblox, and Steam.
          </p>

          {/* StoreSelector Tabs (StoreSignal Style) */}
          <div className={styles.storeTabsWrapper}>
            <div className={styles.storeTabsContainer} role="tablist">
              {STORES.map((store) => {
                const isActive = activeStore === store.id;
                return (
                  <button
                    key={store.id}
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleStoreChange(store.id)}
                    className={`${styles.storeTab} ${isActive ? styles.storeTabActive : ''}`}
                  >
                    <span 
                      className={styles.storeDot} 
                      style={{ 
                        backgroundColor: store.color,
                        boxShadow: isActive ? `0 0 10px ${store.color}` : 'none'
                      }} 
                    />
                    <span className={styles.storeLabel}>{store.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Controls / Metadata bar */}
      <div className={styles.controlsBar}>
        <div className={styles.chartMetaHeader}>
          <span 
            className={styles.chartTitleBadge}
            style={{ 
              backgroundColor: `${activeStoreConfig.color}1a`, 
              color: activeStoreConfig.color,
              border: `1px solid ${activeStoreConfig.color}40`
            }}
          >
            ● {activeStoreConfig.badge}
          </span>
          <h2 className={styles.chartTitleMain}>
            Top {data?.items?.length || 100} Games
          </h2>
        </div>

        <div className={styles.controlsRight}>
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
            title="Force refresh live store rankings from official sources"
          >
            <RotateCw size={13} className={isRefreshing ? styles.spinning : ''} />
            <span>{isRefreshing ? 'Updating...' : 'Refresh'}</span>
          </button>

          <div className={styles.searchBox}>
            <Search size={16} className={styles.searchIcon} />
            <input
              type="text"
              placeholder={`Filter ${activeStoreConfig.label} games...`}
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className={styles.searchInput}
            />
          </div>
        </div>
      </div>

      <main className={styles.mainContent}>
        {loading && (
          <div className={styles.loadingGrid}>
            {[...Array(12)].map((_, i) => (
              <div key={i} className={styles.skeletonCard} />
            ))}
          </div>
        )}

        {error && !loading && (
          <div className={styles.errorState}>
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && filteredItems.length === 0 && (
          <div className={styles.emptyState}>
            <p>No games matching "{filterText}" found on {activeStoreConfig.label}.</p>
          </div>
        )}

        {!loading && !error && filteredItems.length > 0 && (
          <div className={styles.gamesGrid}>
            {filteredItems.map((game) => {
              const rankClass = 
                game.rank === 1 ? styles.rankTop1 : 
                game.rank === 2 ? styles.rankTop2 : 
                game.rank === 3 ? styles.rankTop3 : '';

              const initial = (game.title || 'G').charAt(0).toUpperCase();
              const hasExternalLink = Boolean(game.link);

              const CardContent = (
                <div className={styles.gameCard}>
                  <div className={styles.cardTopRow}>
                    <div className={`${styles.rankBadge} ${rankClass}`}>
                      {game.rank}
                    </div>

                    <div className={styles.iconWrapper}>
                      {game.icon ? (
                        <img 
                          src={game.icon} 
                          alt={game.title} 
                          className={styles.gameIcon} 
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            e.currentTarget.parentElement.innerHTML = `<span class="${styles.initialIcon}">${initial}</span>`;
                          }}
                        />
                      ) : (
                        <span className={styles.initialIcon} style={{ color: activeStoreConfig.color }}>
                          {initial}
                        </span>
                      )}
                    </div>

                    <div className={styles.gameInfo}>
                      <h3 className={styles.gameTitle} title={game.title}>
                        {game.title}
                      </h3>
                      <p className={styles.gameSubtitle}>
                        {game.subtitle || activeStoreConfig.label}
                      </p>
                    </div>
                  </div>

                  <div className={styles.cardBottomRow}>
                    <div 
                      className={styles.platformPill}
                      style={{ color: activeStoreConfig.color }}
                    >
                      <span 
                        style={{ 
                          width: '6px', 
                          height: '6px', 
                          borderRadius: '50%', 
                          backgroundColor: activeStoreConfig.color 
                        }} 
                      />
                      {activeStoreConfig.badge}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {renderMovement(game.movement)}
                      {hasExternalLink && (
                        <ExternalLink size={13} style={{ color: '#64748b' }} />
                      )}
                    </div>
                  </div>
                </div>
              );

              if (hasExternalLink) {
                return (
                  <a 
                    key={`${game.store}-${game.rank}-${game.title}`}
                    href={game.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textDecoration: 'none' }}
                  >
                    {CardContent}
                  </a>
                );
              }

              return (
                <div key={`${game.store}-${game.rank}-${game.title}`}>
                  {CardContent}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default function MarketOverview() {
  return (
    <Suspense fallback={<BrandedLoader label="Loading Market Overview..." />}>
      <MarketContent />
    </Suspense>
  );
}
