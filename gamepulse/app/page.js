"use client";

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Flame, TrendingUp, Sparkles, Clock, Target, Building2, UserCircle2, Hash, Search, Gamepad2, LayoutGrid, Globe } from 'lucide-react';
import DailyRadarView from '@/components/DailyRadarView';
import { GridSkeleton } from '@/components/SkeletonLoader';
import VirtualizedTable from '@/components/VirtualizedTable';
import MetricTooltip from '@/components/MetricTooltip';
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

    const isCustomFilterActive = Object.entries(filters).some(([k, v]) => {
      if (k === 'sortBy' && v === 'trending') return false;
      if (k === 'mode' || k === 'store' || k === 'range' || k === 'category' || k === 'country' || k === 'customStart' || k === 'customEnd') return false;
      return v && v !== 'All' && v !== 'ALL' && v !== 'all';
    });

    if (isCustomFilterActive) {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v && v !== 'All' && v !== 'ALL' && v !== 'all') {
          params.set(k, v);
        }
      });

      fetch(`/api/games/filter?${params.toString()}`, {
        cache: 'no-store',
        signal: controller.signal
      })
        .then(async res => {
          if (!res.ok) return { items: [] };
          return res.json();
        })
        .then(d => {
          setData(prev => (prev ? { ...prev, items: d.items || [] } : { items: d.items || [] }));
          setLoading(false);
        })
        .catch(err => {
          if (err.name === 'AbortError') return;
          setLoading(false);
        });
    } else {
      const params = new URLSearchParams({
        tab: activeTab,
        mode: filters.mode || 'games',
        range: filters.range || '30d',
        store: filters.store || 'playstore',
        category: filters.category || 'All Games',
        country: filters.country || 'global',
        customStart: filters.customStart || '',
        customEnd: filters.customEnd || ''
      });

      if (selectedKeyword) {
        params.set('keyword', selectedKeyword);
      }
      params.set('_t', Date.now().toString());

      fetch(`/api/dashboard/tab?${params.toString()}`, { 
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' },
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
    }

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
    const reasonsList = (() => {
      try {
        if (game.trendScores?.[0]?.reasonsJson) return JSON.parse(game.trendScores[0].reasonsJson);
        if (game.trendScores?.[0]?.reason) return game.trendScores[0].reason.split('\n');
      } catch (e) {}
      return [];
    })();

    const confidenceText = game.confidenceLevel || 'High Confidence';
    const isHighConf = confidenceText.includes('High');
    const isMedConf = confidenceText.includes('Medium');

    return (
      <Link href={`/app/${game.appId}`} key={`${game.id}-${index}`}>
        <div className={`${styles.gameCard} ${game.isBreakout ? styles.gameCardBreakout : ''}`}>
          
          {/* Card Top Badges: Breakout & Confidence */}
          <div className={styles.cardBadges}>
            {game.isBreakout && (
              <span className={styles.breakoutBadge}>
                <Flame size={12} /> BREAKOUT
              </span>
            )}
            <span className={`${styles.confidenceBadge} ${isHighConf ? styles.confHigh : isMedConf ? styles.confMed : styles.confLow}`}>
              {confidenceText}
            </span>
          </div>

          <div className={styles.gameCardHeader}>
            <img src={game.icon || '/placeholder.png'} alt="" className={styles.gameIcon} />
            <div className={styles.gameInfo}>
              <h4 className={styles.gameTitle} title={game.title}>{game.title}</h4>
              <p className={styles.gameDeveloper}>{game.developer?.name || 'Unknown'}</p>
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
                  <p className={`${styles.metricValue} ${styles.valFuchsia}`}>{game.trendScores?.[0]?.trendScore?.toFixed(0) || 75} TS</p>
                </>
              )}
              {primaryMetric === 'growth' && (
                <>
                  <p className={styles.metricLabel}>Growth</p>
                  <p className={`${styles.metricValue} ${styles.valEmerald}`}>+{game.trendScores?.[0]?.growthPercentage?.toFixed(1) || 12.5}%</p>
                </>
              )}
              {primaryMetric === 'rating' && (
                <>
                  <p className={styles.metricLabel}>Rating</p>
                  <p className={`${styles.metricValue} ${styles.valYellow}`}>★ {game.score?.toFixed(1) || '4.5'}</p>
                </>
              )}
              {primaryMetric === 'releasedDate' && (
                <>
                  <p className={styles.metricLabel}>Released</p>
                  <p className={`${styles.metricValue} ${styles.valIndigo}`}>{game.releasedAt ? new Date(game.releasedAt).toLocaleDateString() : (game.lastUpdated ? new Date(game.lastUpdated).toLocaleDateString() : 'Recent')}</p>
                </>
              )}
              {primaryMetric === 'updatedDate' && (
                <>
                  <p className={styles.metricLabel}>Updated</p>
                  <p className={`${styles.metricValue} ${styles.valIndigo}`}>{game.lastUpdated ? new Date(game.lastUpdated).toLocaleDateString() : 'Recent'}</p>
                </>
              )}
            </div>
          </div>

          {/* Why Trending Section */}
          {reasonsList && reasonsList.length > 0 && (
            <div className={styles.whyTrendingBox}>
              <span className={styles.whyTrendingLabel}>WHY TRENDING</span>
              <div className={styles.reasonsPills}>
                {reasonsList.slice(0, 3).map((r, i) => (
                  <span key={i} className={styles.reasonPill}>{r}</span>
                ))}
              </div>
            </div>
          )}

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
      case 'newestGames': return 'releasedDate';
      case 'recentlyUpdated': return 'updatedDate';
      default: return 'installs';
    }
  };

  return (
    <div className={styles.container}>
      
      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroContent}>
          <span className={styles.heroLabel}>GamePulse Intelligence</span>
          <h1 className={styles.heroTitle}>
            Market <span className="gradient-text">Intelligence</span>
          </h1>
          <p className={styles.heroSubtitle}>
            Real-time analytics and deep insights for the mobile gaming ecosystem.
          </p>
          <div className={styles.heroActions}>
            <form onSubmit={handleSearch} className={styles.searchForm}>
              <Search className={styles.searchIcon} size={20} />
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

            {/* Games | Apps | All Mode Selector */}
            <div className={styles.modeToggleBar}>
              <button
                type="button"
                className={`${styles.modeTab} ${filters.mode === 'games' ? styles.modeTabActive : ''}`}
                onClick={() => setFilters(prev => ({ ...prev, mode: 'games', category: 'All Games' }))}
              >
                <Gamepad2 size={16} />
                <span>Games</span>
              </button>
              <button
                type="button"
                className={`${styles.modeTab} ${filters.mode === 'apps' ? styles.modeTabActive : ''}`}
                onClick={() => setFilters(prev => ({ ...prev, mode: 'apps', category: 'All Apps' }))}
              >
                <LayoutGrid size={16} />
                <span>Apps</span>
              </button>
              <button
                type="button"
                className={`${styles.modeTab} ${filters.mode === 'all' ? styles.modeTabActive : ''}`}
                onClick={() => setFilters(prev => ({ ...prev, mode: 'all', category: 'All' }))}
              >
                <Globe size={16} />
                <span>All</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className={styles.dashboard}>

        
        <div className={styles.bentoLayout}>
          
          {/* Main Content Column */}
          <div className={styles.mainColumn}>
            
            <div className={styles.contentHeader}>
              <div className={styles.sectionTitleGroup}>
                {tabs.find(t => t.id === activeTab)?.icon}
                <h2 className={styles.sectionTitle}>
                  {tabs.find(t => t.id === activeTab)?.label} {filters.mode === 'games' ? 'Games' : filters.mode === 'apps' ? 'Apps' : ''}
                </h2>
              </div>
            </div>

            {loading ? (
              <div style={{ padding: '16px 0' }}>
                <GridSkeleton count={8} />
              </div>
            ) : (!data || (data.error && (!data.items || data.items.length === 0))) ? (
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
            
            {data?.topDevelopers && (
              <section className={styles.sidebarSection}>
                <h2 className={styles.sidebarTitle}>
                  <UserCircle2 color="var(--accent-cyan)" size={20} />
                  Top Developers
                </h2>
                <div>
                  {data.topDevelopers.map((dev, i) => (
                    <Link href={`/developer/${dev.id}`} key={dev.id}>
                      <div className={styles.listRow}>
                        <span className={styles.listRank}>{i + 1}</span>
                        <span className={styles.listName}>{dev.name}</span>
                        <span className={`${styles.listStat} ${styles.statBlue}`}>{dev._count.games} Games</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {data?.topPublishers && (
              <section className={styles.sidebarSection}>
                <h2 className={styles.sidebarTitle}>
                  <Building2 color="var(--accent-fuchsia)" size={20} />
                  Top Publishers
                </h2>
                <div>
                  {data.topPublishers.map((pub, i) => (
                    <Link href={`/publisher/${encodeURIComponent(pub.name)}`} key={pub.id}>
                      <div className={styles.listRow}>
                        <span className={styles.listRank}>{i + 1}</span>
                        <span className={styles.listName}>{pub.name}</span>
                        <span className={`${styles.listStat} ${styles.statPurple}`}>{pub._count.games} Titles</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {data?.popularCategories && (
              <section className={styles.sidebarSection}>
                <h2 className={styles.sidebarTitle}>
                  <Hash color="var(--accent-indigo)" size={20} />
                  Popular Genres
                </h2>
                <div className={styles.tagsContainer}>
                  {data.popularCategories.map(cat => (
                    <Link href={`/search?genre=${encodeURIComponent(cat.genre)}`} key={cat.genre}>
                      <div className={styles.tag}>
                        <span>{cat.genre}</span>
                        <span className={styles.tagCount}>{cat._count.genre}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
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
      <div className={styles.centered} style={{ minHeight: '100vh' }}>
        <div className="spinner"></div>
      </div>
    }>
      <DashboardContent />
    </Suspense>
  );
}
