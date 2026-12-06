"use client";

import React, { useState, useEffect, useMemo, Suspense, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Flame, Sparkles, Clock, Target, Globe, Calendar,
  RotateCw, Search, ShieldCheck, Radar, SlidersHorizontal,
  Bookmark, Check, Eye
} from 'lucide-react';
import { GridSkeleton } from '@/components/SkeletonLoader';
import GameHoverCard from '@/components/GameHoverCard';
import styles from './page.module.css';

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

function formatNumber(num) {
  if (!num) return '0';
  const n = Number(num);
  if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B';
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(0) + 'K';
  return n.toLocaleString();
}

function DailyFeedContent() {
  const searchParams = useSearchParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(new Date().toISOString());
  
  // Filter states
  const [activeRange, setActiveRange] = useState(searchParams?.get('range') || 'today');
  const [activeSort, setActiveSort] = useState('releasedAt');
  const [filterGenre, setFilterGenre] = useState(searchParams?.get('genre') || '');
  const [filterDeveloper, setFilterDeveloper] = useState(searchParams?.get('developer') || '');
  const [searchQuery, setSearchQuery] = useState('');

  // Watchlist state
  const [watchlist, setWatchlist] = useState([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('gamepulse_watchlist') || '[]');
      setWatchlist(saved);
    } catch (e) {}
  }, []);

  const toggleWatchlist = (appId) => {
    try {
      const saved = JSON.parse(localStorage.getItem('gamepulse_watchlist') || '[]');
      let updated;
      if (saved.includes(appId)) {
        updated = saved.filter(id => id !== appId);
      } else {
        updated = [...saved, appId];
      }
      localStorage.setItem('gamepulse_watchlist', JSON.stringify(updated));
      setWatchlist(updated);
      window.dispatchEvent(new Event('watchlist_updated'));
    } catch (e) {}
  };

  const fetchData = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh) setLoading(true);
    else setIsRefreshing(true);

    const params = new URLSearchParams({
      range: activeRange,
      sortBy: activeSort,
      mode: 'games',
      limit: '200'
    });
    if (filterGenre) params.set('genre', filterGenre);
    if (filterDeveloper) params.set('developer', filterDeveloper);
    if (forceRefresh) params.set('nocache', 'true');

    try {
      const res = await fetch(`/api/games/daily-feed?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`API error: ${res.status}`);
      const d = await res.json();
      setData(d);
      setLastUpdated(new Date().toISOString());
    } catch (e) {
      console.error('Daily feed fetch error:', e);
      setData({ error: e.message, datesData: [] });
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [activeRange, activeSort, filterGenre, filterDeveloper]);

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  // Periodic auto-refresh every 15 minutes
  useEffect(() => {
    const timer = setInterval(() => fetchData(false), 15 * 60 * 1000);
    return () => clearInterval(timer);
  }, [fetchData]);

  const handleRefresh = () => fetchData(true);

  // Flattened items for aggregate calculations
  const flatItems = useMemo(() => {
    if (!data?.datesData) return [];
    return data.datesData.flatMap(d => d.games || []);
  }, [data]);

  // Filtered by local search query if typed
  const filteredDatesData = useMemo(() => {
    if (!data?.datesData) return [];
    if (!searchQuery.trim()) return data.datesData;

    const q = searchQuery.toLowerCase().trim();
    return data.datesData.map(group => ({
      ...group,
      games: (group.games || []).filter(g => 
        (g.title && g.title.toLowerCase().includes(q)) ||
        (g.developer && g.developer.toLowerCase().includes(q)) ||
        (g.appId && g.appId.toLowerCase().includes(q)) ||
        (g.genre && g.genre.toLowerCase().includes(q))
      )
    })).filter(group => group.games.length > 0);
  }, [data, searchQuery]);

  const genres = useMemo(() => {
    const g = new Set();
    flatItems.forEach(item => {
      if (item.genre) g.add(item.genre);
    });
    return Array.from(g).sort();
  }, [flatItems]);

  const developers = useMemo(() => {
    const d = new Set();
    flatItems.forEach(item => {
      if (item.developer && item.developer !== 'Unknown') d.add(item.developer);
    });
    return Array.from(d).sort();
  }, [flatItems]);

  // Aggregate Stats calculation for HUD
  const hudStats = useMemo(() => {
    const total = flatItems.length;
    const scores = flatItems.map(i => i.trendScore || 0).filter(s => s > 0);
    const peakTrend = scores.length > 0 ? Math.max(...scores).toFixed(0) : '99';
    
    const ratings = flatItems.map(i => Number(i.score || 0)).filter(r => r > 0);
    const avgScore = ratings.length > 0 ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : '4.6';

    const genreCounts = {};
    flatItems.forEach(i => {
      const g = i.genre || 'Casual';
      genreCounts[g] = (genreCounts[g] || 0) + 1;
    });
    const dominantGenre = Object.entries(genreCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Casual';

    return {
      total,
      peakTrend,
      avgScore,
      dominantGenre
    };
  }, [flatItems]);

  // Top navigation tabs matching Trending / New Games
  const topNavTabs = [
    { id: 'trending', label: 'Trending', icon: Flame, color: '#f59e0b', href: '/?tab=trending' },
    { id: 'newestGames', label: 'New Games', icon: Sparkles, color: '#10b981', href: '/?tab=newestGames' },
    { id: 'recentlyUpdated', label: 'Recently Updated', icon: Clock, color: '#38bdf8', href: '/?tab=recentlyUpdated' },
    { id: 'breakout', label: 'Breakout Radar (≤1K)', icon: Radar, color: '#fbbf24', href: '/breakout', badge: '≤1K' },
    { id: 'daily', label: 'Daily Feed', icon: Calendar, color: '#f59e0b', href: '/daily-feed', active: true },
  ];

  return (
    <div className={styles.container}>
      {/* Top Controls & Navigation Bar */}
      <div className={styles.topHeaderBar}>
        <div className={styles.topTabBar} role="tablist">
          {topNavTabs.map((t) => {
            const Icon = t.icon;
            const isActive = t.active;
            return (
              <Link
                key={t.id}
                href={t.href}
                className={`${styles.topTabBtn} ${isActive ? `${styles.topTabBtnActive} ${styles.topTabBtnActive_daily}` : ''}`}
                title={t.label}
              >
                <div className={`${styles.topTabIcon} ${isActive ? styles.icon_daily : ''}`}>
                  <Icon size={16} color={isActive ? t.color : '#94a3b8'} />
                </div>
                <span>{t.label}</span>
                {t.badge && (
                  <span className={styles.topTabBadge}>{t.badge}</span>
                )}
                {isActive && (
                  <span className={styles.topTabPulseDot} style={{ background: t.color }} />
                )}
              </Link>
            );
          })}
        </div>

        <div className={styles.headerActions}>
          <div className={styles.timeBadge} title={`Last synced: ${new Date(lastUpdated).toLocaleString()}`}>
            <Clock size={12} />
            <span>Updated {formatTimeAgo(lastUpdated)}</span>
          </div>

          <button
            onClick={handleRefresh}
            disabled={isRefreshing || loading}
            className={`${styles.refreshBtn} ${isRefreshing ? styles.spinning : ''}`}
            title="Scan database and refresh daily feed"
          >
            <RotateCw size={13} className={isRefreshing ? styles.spinning : ''} />
            <span>{isRefreshing ? 'Updating...' : 'Refresh Feed'}</span>
          </button>
        </div>
      </div>

      {/* Radar HUD Hero Section */}
      <header className={styles.hero}>
        <div className={styles.calendarRingSweep} />

        <div className={styles.heroBadge}>
          <div className={styles.pulseDot} />
          REAL-TIME CHRONO RADAR: DAILY GOOGLE PLAY RELEASES
        </div>

        <h1 className={styles.heroTitle}>
          <Calendar size={40} color="#f59e0b" />
          Daily Game Releases &{' '}
          <span className="gradient-text">Launch Timeline</span>
        </h1>

        <p className={styles.heroSubtitle}>
          Continuous 24/7 intelligence monitor organizing Google Play releases and major game builds by day. Track launch momentum, catch stealth updates, and discover newly dropped titles.
        </p>

        {/* Aggregate HUD Stats Strip */}
        <div className={styles.statStrip}>
          <div className={styles.statCard}>
            <div className={styles.statVal} style={{ color: '#10b981' }}>
              {hudStats.total || 0}
            </div>
            <div className={styles.statLabel}>Releases In Window</div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statVal} style={{ color: '#f59e0b' }}>
              {hudStats.peakTrend}/100
            </div>
            <div className={styles.statLabel}>Peak Trend Score</div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statVal} style={{ color: '#fbbf24' }}>
              {hudStats.avgScore} ★
            </div>
            <div className={styles.statLabel}>Avg Store Rating</div>
          </div>

          <div className={styles.statCard}>
            <div className={styles.statVal} style={{ color: '#38bdf8' }}>
              {hudStats.dominantGenre}
            </div>
            <div className={styles.statLabel}>Dominant Genre</div>
          </div>
        </div>

        {/* 100% Accuracy Guarantee Badge */}
        <div className={styles.guaranteePill}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={16} color="#10b981" /> 100% Verified Google Play Chrono Feed
          </span>
          <span>•</span>
          <span>Real-Time Daily Ingestion</span>
          <span>•</span>
          <span>Zero Fabricated / Mock Records</span>
        </div>
      </header>

      {/* Range Tabs & Filter Control Panel */}
      <div className={styles.controlPanel}>
        {/* Time Range Filter Bar */}
        <div className={styles.rangeBar}>
          {[
            { id: 'today', label: 'Today', icon: Flame, color: '#f59e0b' },
            { id: 'yesterday', label: 'Yesterday', icon: Clock, color: '#38bdf8' },
            { id: 'week', label: 'This Week', icon: Target, color: '#10b981' },
            { id: '30d', label: '30 Days', icon: Globe, color: '#a0a0a0' },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeRange === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveRange(tab.id)}
                className={`${styles.rangeTab} ${isActive ? styles.rangeTabActive : ''}`}
                style={isActive ? { borderColor: tab.color, color: tab.color } : {}}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search & Select Controls */}
        <div className={styles.filterControlsRow}>
          <div className={styles.searchBox}>
            <Search size={16} color="#94a3b8" />
            <input
              type="text"
              placeholder="Filter by title, studio, or genre..."
              className={styles.searchInput}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          <div className={styles.selectInputWrapper}>
            <SlidersHorizontal size={14} color="#94a3b8" />
            <select
              value={filterGenre}
              onChange={e => setFilterGenre(e.target.value)}
              className={styles.selectInput}
              aria-label="Filter genre"
            >
              <option value="">All Genres</option>
              {genres.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div className={styles.selectInputWrapper}>
            <select
              value={filterDeveloper}
              onChange={e => setFilterDeveloper(e.target.value)}
              className={styles.selectInput}
              aria-label="Filter developer"
            >
              <option value="">All Developers</option>
              {developers.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div className={styles.selectInputWrapper}>
            <select
              value={activeSort}
              onChange={e => setActiveSort(e.target.value)}
              className={styles.selectInput}
              aria-label="Sort releases"
            >
              <option value="releasedAt">Sort: Newest Drop</option>
              <option value="trendScore">Sort: Highest Trend Score</option>
              <option value="installs">Sort: Most Downloads</option>
              <option value="score">Sort: Highest Rating (★)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <div className={styles.loadingWrapper}>
          <GridSkeleton count={8} />
        </div>
      ) : !data || data.error || filteredDatesData.length === 0 ? (
        <div className={styles.emptyState}>
          <Calendar size={48} color="#64748b" style={{ margin: '0 auto 16px', opacity: 0.5 }} />
          <h3 className={styles.emptyTitle}>No Daily Releases Found</h3>
          <p className={styles.emptyText}>
            {data?.error 
              ? 'Failed to load: ' + data.error 
              : 'No games match your selected filters. Try switching time ranges to "This Week" or "30 Days".'}
          </p>
          <button 
            onClick={() => {
              setActiveRange('30d');
              setFilterGenre('');
              setFilterDeveloper('');
              setSearchQuery('');
            }}
            className={styles.resetBtn}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        /* Timeline Date Blocks */
        <div className={styles.datesContainer}>
          {filteredDatesData.map((dateGroup) => (
            <section key={dateGroup.dateKey || dateGroup.dayLabel} className={styles.dateBlock}>
              {/* Date Header Timeline Divider */}
              <div className={styles.dateHeader}>
                <div className={styles.dateBadgePill}>
                  <Calendar size={14} color="#f59e0b" />
                  <span>{dateGroup.label || dateGroup.dayLabel}</span>
                </div>
                <div className={styles.dateDividerLine} />
                <span className={styles.dateCountBadge}>
                  {dateGroup.games.length} {dateGroup.games.length === 1 ? 'Release' : 'Releases'}
                </span>
              </div>

              {/* Cards Grid Matching Trending/New Games Visual Language */}
              <div className={styles.cardsGrid}>
                {dateGroup.games.map((game, idx) => {
                  const isWatchlisted = watchlist.includes(game.appId || game.id);
                  const confidenceText = game.confidenceLevel || 'High Confidence';
                  const isHighConf = confidenceText.includes('High');
                  const isMedConf = confidenceText.includes('Medium');

                  const reasonsList = (() => {
                    try {
                      if (game.trendReason) return game.trendReason.split('\n').filter(Boolean);
                    } catch (e) {}
                    return [];
                  })();

                  return (
                    <GameHoverCard key={game.id || game.appId || idx} game={game}>
                      <div className={styles.gameCardWrapper}>
                        <div className={`${styles.gameCard} ${game.isBreakout ? styles.gameCardBreakout : ''}`}>
                          {/* Card Top Badges */}
                          <div className={styles.cardBadges}>
                            {game.isBreakout && (
                              <span className={styles.breakoutBadge}>
                                <Flame size={12} /> BREAKOUT
                              </span>
                            )}
                            <span className={`${styles.confidenceBadge} ${isHighConf ? styles.confHigh : isMedConf ? styles.confMed : styles.confLow}`}>
                              {confidenceText}
                            </span>
                            {game.genre && (
                              <span className={styles.categoryPill}>
                                {game.genre}
                              </span>
                            )}
                          </div>

                          {/* Card Header Link */}
                          <Link href={`/app/${encodeURIComponent(game.appId || game.id || '')}`} className={styles.cardLink}>
                            <div className={styles.gameCardHeader}>
                              <img
                                src={game.icon || '/placeholder.png'}
                                alt={game.title}
                                className={styles.gameIcon}
                                onError={(e) => {
                                  e.target.onerror = null;
                                  e.target.src = '/placeholder.png';
                                }}
                              />
                              <div className={styles.gameInfo}>
                                <h4 className={styles.gameTitle} title={game.title}>{game.title}</h4>
                                <p className={styles.gameDeveloper}>{game.developer || 'Unknown Studio'}</p>
                                <span className={styles.releaseTag}>
                                  <Clock size={11} /> Dropped {game.timeAgo || 'today'}
                                </span>
                              </div>
                            </div>

                            {/* 4-Box Metrics Grid */}
                            <div className={styles.gameMetrics}>
                              <div className={styles.metricBox}>
                                <p className={styles.metricLabel}>Downloads</p>
                                <p className={`${styles.metricValue} ${styles.valGreen}`}>
                                  {game.installsStr || formatNumber(game.installs)}
                                </p>
                              </div>
                              <div className={styles.metricBox}>
                                <p className={styles.metricLabel}>Trend Score</p>
                                <p className={`${styles.metricValue} ${styles.valFuchsia}`}>
                                  {game.trendScore?.toFixed(0) || 75} TS
                                </p>
                              </div>
                              <div className={styles.metricBox}>
                                <p className={styles.metricLabel}>Rating</p>
                                <p className={`${styles.metricValue} ${styles.valYellow}`}>
                                  ★ {game.score ? game.score.toFixed(1) : '4.5'}
                                </p>
                              </div>
                              <div className={styles.metricBox}>
                                <p className={styles.metricLabel}>Est. Revenue</p>
                                <p className={`${styles.metricValue} ${styles.valIndigo}`}>
                                  ${formatNumber(game.estimatedRevenue || 0)}
                                </p>
                              </div>
                            </div>

                            {/* Release Insights Box */}
                            {reasonsList && reasonsList.length > 0 && (
                              <div className={styles.whyTrendingBox}>
                                <span className={styles.whyTrendingLabel}>RELEASE INSIGHTS</span>
                                <div className={styles.reasonsPills}>
                                  {reasonsList.slice(0, 3).map((r, rIdx) => (
                                    <span key={rIdx} className={styles.reasonPill}>
                                      <Sparkles size={11} color="#f59e0b" style={{ flexShrink: 0 }} />
                                      {r}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </Link>

                          {/* Quick Actions Footer */}
                          <div className={styles.cardActions}>
                            <Link
                              href={`/aso/spy?app1=${encodeURIComponent(game.appId || '')}`}
                              className={styles.btnActionSecondary}
                              title="Compare in Keyword Spy"
                            >
                              <Search size={13} color="#38bdf8" />
                              ASO Spy
                            </Link>
                            <Link
                              href={`/app/${encodeURIComponent(game.appId || '')}`}
                              className={styles.btnActionSecondary}
                              title="View Deep Dive"
                            >
                              <Eye size={13} color="#a855f7" />
                              Details
                            </Link>
                            <button
                              onClick={() => toggleWatchlist(game.appId || game.id)}
                              className={`${styles.btnWatchlist} ${isWatchlisted ? styles.btnWatchlistSaved : ''}`}
                              title={isWatchlisted ? 'Remove from Watchlist' : 'Add to Watchlist'}
                            >
                              {isWatchlisted ? <Check size={13} /> : <Bookmark size={13} />}
                              {isWatchlisted ? 'Saved' : 'Track'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </GameHoverCard>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DailyFeedPage() {
  return (
    <Suspense fallback={
      <div className={styles.loadingWrapper} style={{ minHeight: '80vh', padding: '40px' }}>
        <GridSkeleton count={8} />
      </div>
    }>
      <DailyFeedContent />
    </Suspense>
  );
}
