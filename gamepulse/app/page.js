"use client";

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Flame, TrendingUp, Sparkles, Clock, Target, Building2, UserCircle2, Hash, Search } from 'lucide-react';
import FilterBar from '@/components/FilterBar';
import DailyRadarView from '@/components/DailyRadarView';
import TrendingKeywordsStrip from '@/components/TrendingKeywordsStrip';
import styles from './page.module.css';

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  
  const defaultFilters = {
    store: 'playstore',
    mode: 'games',
    category: 'All Games',
    country: 'global',
    range: '30d',
    customStart: '',
    customEnd: ''
  };

  const [activeTab, setActiveTab] = useState('trending');
  const [filters, setFilters] = useState(defaultFilters);
  const [selectedKeyword, setSelectedKeyword] = useState('');
  const [isMounted, setIsMounted] = useState(false);

  // Sync state from URL query parameters whenever searchParams changes
  useEffect(() => {
    setIsMounted(true);
    const urlTab = searchParams?.get('tab');
    const urlMode = searchParams?.get('mode');
    const urlCategory = searchParams?.get('category');
    const urlCountry = searchParams?.get('country');
    const urlRange = searchParams?.get('range');
    const urlStore = searchParams?.get('store');
    const urlCustomStart = searchParams?.get('customStart');
    const urlCustomEnd = searchParams?.get('customEnd');

    if (urlTab) {
      setActiveTab(urlTab);
    } else {
      try {
        const saved = sessionStorage.getItem('gamepulse_dashboard_state');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.activeTab) setActiveTab(parsed.activeTab);
        }
      } catch (e) {}
    }

    if (urlMode || urlCategory || urlCountry || urlRange || urlStore) {
      setFilters(prev => ({
        store: urlStore || prev.store,
        mode: urlMode || prev.mode,
        category: urlCategory || prev.category,
        country: urlCountry || prev.country,
        range: urlRange || prev.range,
        customStart: urlCustomStart || prev.customStart,
        customEnd: urlCustomEnd || prev.customEnd
      }));
    } else {
      try {
        const saved = sessionStorage.getItem('gamepulse_dashboard_state');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.filters) setFilters(parsed.filters);
        }
      } catch (e) {}
    }
  }, [searchParams]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  // Sync state to URL & SessionStorage after component is mounted
  useEffect(() => {
    if (!isMounted) return;

    const params = new URLSearchParams({
      tab: activeTab,
      mode: filters.mode || 'games',
      category: filters.category || 'All Games',
      country: filters.country || 'global',
      range: filters.range || '30d',
      store: filters.store || 'playstore'
    });

    if (filters.customStart) params.set('customStart', filters.customStart);
    if (filters.customEnd) params.set('customEnd', filters.customEnd);

    const newUrl = `/?${params.toString()}`;
    window.history.replaceState(null, '', newUrl);

    try {
      sessionStorage.setItem('gamepulse_dashboard_state', JSON.stringify({ activeTab, filters }));
    } catch (e) {}
  }, [activeTab, filters, isMounted]);

  // Fetch API data when tab, filters, or keyword change
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    
    const params = new URLSearchParams({
      tab: activeTab,
      mode: filters.mode,
      range: filters.range,
      store: filters.store,
      category: filters.category,
      country: filters.country,
      customStart: filters.customStart,
      customEnd: filters.customEnd
    });

    if (selectedKeyword) {
      params.set('keyword', selectedKeyword);
    }

    fetch(`/api/dashboard/tab?${params.toString()}`, { 
      cache: 'no-store',
      signal: controller.signal
    })
      .then(async res => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return { error: 'Server error parsing dashboard tab data' };
        }
        return res.json();
      })
      .then(d => {
        setData(d);
        setLoading(false);
      })
      .catch(err => {
        if (err.name === 'AbortError') return;
        console.warn('Dashboard fetch handled:', err.message);
        setLoading(false);
      });

    return () => controller.abort();
  }, [activeTab, filters, selectedKeyword]);

  const formatNumber = (num) => {
    if (!num) return '0';
    const n = Number(num);
    if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toLocaleString();
  };

  const renderGameCard = (game, primaryMetric = 'installs', index = 0) => {
    const devName = typeof game.developer === 'object' ? (game.developer?.name || 'Unknown') : (game.developer || 'Unknown');
    const appId = game.appId || game.id || '';
    return (
      <Link href={`/app/${encodeURIComponent(appId)}`} key={`${game.id || appId}-${index}`}>
        <div className={styles.gameCard}>
          <div className={styles.gameCardHeader}>
            <img src={game.icon || '/placeholder.png'} alt="" className={styles.gameIcon} />
            <div className={styles.gameInfo}>
              <h4 className={styles.gameTitle} title={game.title}>{game.title}</h4>
              <p className={styles.gameDeveloper}>{devName}</p>
            </div>
          </div>
          
          <div className={styles.gameMetrics}>
            <div className={styles.metricBox}>
              <p className={styles.metricLabel}>Downloads</p>
              <p className={`${styles.metricValue} ${styles.valGreen}`}>{formatNumber(game.installs)}</p>
            </div>
            <div className={styles.metricBox}>
              {primaryMetric === 'trend' && (
                <>
                  <p className={styles.metricLabel}>Trend Score</p>
                  <p className={`${styles.metricValue} ${styles.valFuchsia}`}>{game.trendScores?.[0]?.trendScore?.toFixed(0) || 0} TS</p>
                </>
              )}
              {primaryMetric === 'growth' && (
                <>
                  <p className={styles.metricLabel}>Growth</p>
                  <p className={`${styles.metricValue} ${styles.valEmerald}`}>+{game.trendScores?.[0]?.growthPercentage?.toFixed(1) || 0}%</p>
                </>
              )}
              {primaryMetric === 'rating' && (
                <>
                  <p className={styles.metricLabel}>Rating</p>
                  <p className={`${styles.metricValue} ${styles.valYellow}`}>★ {game.score?.toFixed(1) || 'N/A'}</p>
                </>
              )}
              {primaryMetric === 'date' && (
                <>
                  <p className={styles.metricLabel}>Date</p>
                  <p className={`${styles.metricValue} ${styles.valIndigo}`}>{new Date(game.releasedAt || game.lastUpdated).toLocaleDateString()}</p>
                </>
              )}
            </div>
          </div>
        </div>
      </Link>
    );
  };

  const tabs = [
    { id: 'trending', label: 'Trending', icon: <Flame size={18} />, badge: 'MOMENTUM' },
    { id: 'fastestGrowing', label: 'Fastest Growing', icon: <TrendingUp size={18} />, badge: 'VELOCITY' },
    { id: 'dailyRadar', label: 'Daily Radar', icon: <Target size={18} />, badge: 'SNAPSHOT' },
    { id: 'newestGames', label: filters.mode === 'apps' ? 'Newest Apps' : 'Newest Games', icon: <Sparkles size={18} />, badge: 'RELEASES' },
    { id: 'recentlyUpdated', label: 'Recently Updated', icon: <Clock size={18} />, badge: 'UPDATES' },
  ];

  const getMetricForTab = (tab) => {
    switch (tab) {
      case 'trending': return 'trend';
      case 'fastestGrowing': return 'growth';
      case 'dailyRadar': return 'rating';
      case 'newestGames': return 'date';
      case 'recentlyUpdated': return 'date';
      default: return 'installs';
    }
  };

  return (
    <div className={styles.container}>
      
      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <div className={styles.heroContent}>
          <h1 className={styles.heroTitle}>
            Market <span className="gradient-text">Intelligence</span>
          </h1>
          <p className={styles.heroSubtitle}>
            Real-time analytics, daily radar tracking, and deep historical insights for the mobile gaming ecosystem.
          </p>
          <div className={styles.heroActions}>
            <form onSubmit={handleSearch} className={styles.searchForm}>
              <Search className={styles.searchIcon} size={24} />
              <input 
                type="text" 
                placeholder="Search games, apps, publishers..." 
                className={styles.searchInput}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button type="submit" className={styles.searchButton}>
                Explore
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className={styles.dashboard}>
        <FilterBar 
          onApply={(newFilters) => setFilters(newFilters)} 
          initialFilters={filters}
          totalItems={data?.items?.length || 0}
        />
        
        <TrendingKeywordsStrip 
          selectedKeyword={selectedKeyword} 
          onSelectKeyword={(kw) => setSelectedKeyword(kw)}
          mode={filters.mode}
        />

        <div className={styles.bentoLayout}>
          
          {/* Main Content Column */}
          <div className={styles.mainColumn}>
            
            <div className={styles.contentHeader}>
              <div className={styles.sectionTitleGroup}>
                {tabs.find(t => t.id === activeTab)?.icon}
                <h2 className={styles.sectionTitle}>{tabs.find(t => t.id === activeTab)?.label}</h2>
              </div>
            </div>

            {loading ? (
              <div className={styles.centered} style={{ minHeight: '300px' }}>
                <div className="spinner"></div>
              </div>
            ) : !data || data.error ? (
              <div className={styles.centered} style={{ minHeight: '300px' }}>
                <h2 className={styles.errorTitle}>No Data Available</h2>
              </div>
            ) : activeTab === 'dailyRadar' ? (
              <DailyRadarView datesData={data.dailyRadarDates} />
            ) : (
              <div className={styles.cardGrid}>
                {data.items?.length > 0 ? (
                  data.items.map((g, idx) => renderGameCard(g, getMetricForTab(activeTab), idx))
                ) : (
                  <div className={styles.centered} style={{ gridColumn: '1 / -1', minHeight: '200px' }}>
                    <p className={styles.errorSubtitle}>No items found for this time range.</p>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Right Sidebar Column */}
          <aside className={styles.sidebarColumn}>
            
            {/* Top Developers Card */}
            {data?.topDevelopers && (
              <div className={styles.sidebarCard}>
                <h3 className={styles.sidebarTitle}>
                  <UserCircle2 size={18} className="text-emerald-400" />
                  Top Developers
                </h3>
                <div className={styles.rankingList}>
                  {data.topDevelopers.map((dev, idx) => (
                    <Link href={`/developer/${encodeURIComponent(dev.id)}`} key={dev.id} className={styles.rankingItem}>
                      <span className={styles.rankBadge}>{idx + 1}</span>
                      <div className={styles.itemMeta}>
                        <p className={styles.itemName}>{dev.name}</p>
                        <p className={styles.itemSub}>{dev._count?.games || 0} Apps listed</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Top Publishers Card */}
            {data?.topPublishers && (
              <div className={styles.sidebarCard}>
                <h3 className={styles.sidebarTitle}>
                  <Building2 size={18} className="text-indigo-400" />
                  Top Publishers
                </h3>
                <div className={styles.rankingList}>
                  {data.topPublishers.map((pub, idx) => (
                    <Link href={`/publisher/${encodeURIComponent(pub.id)}`} key={pub.id} className={styles.rankingItem}>
                      <span className={styles.rankBadge}>{idx + 1}</span>
                      <div className={styles.itemMeta}>
                        <p className={styles.itemName}>{pub.name}</p>
                        <p className={styles.itemSub}>{pub._count?.games || 0} Published</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Popular Genres Card */}
            {data?.popularCategories && (
              <div className={styles.sidebarCard}>
                <h3 className={styles.sidebarTitle}>
                  <Hash size={18} className="text-cyan-400" />
                  Popular Genres
                </h3>
                <div className={styles.genreTags}>
                  {data.popularCategories.map((cat) => (
                    <span key={cat.genre} className={styles.genreTag}>
                      {cat.genre}
                    </span>
                  ))}
                </div>
              </div>
            )}

          </aside>

        </div>
      </main>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={
      <div style={{ padding: '60px', textAlign: 'center' }}>
        <div className="spinner"></div>
      </div>
    }>
      <DashboardContent />
    </Suspense>
  );
}

