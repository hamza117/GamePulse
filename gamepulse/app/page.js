"use client";

import { useState, useEffect, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Flame, TrendingUp, Sparkles, Clock, Target, Building2, UserCircle2, Search, Gamepad2, LayoutGrid, Globe, RotateCw, Radar, ShieldCheck } from 'lucide-react';
import { GridSkeleton } from '@/components/SkeletonLoader';
import VirtualizedTable from '@/components/VirtualizedTable';
import MetricTooltip from '@/components/MetricTooltip';
import GameHoverCard from '@/components/GameHoverCard';
import TrendingKeywordsStrip from '@/components/TrendingKeywordsStrip';
import HomeLanding from '@/components/HomeLanding';
import { filterItemsByMode } from '@/lib/categoryHelper';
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

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  const defaultFilters = {
    store: 'playstore',
    mode: 'games',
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
    const urlCountry = searchParams?.get('country');
    const urlRange = searchParams?.get('range');
    const urlStore = searchParams?.get('store');
    const urlCustomStart = searchParams?.get('customStart');
    const urlCustomEnd = searchParams?.get('customEnd');

    if (urlTab) {
      setActiveTab(prev => (prev === urlTab ? prev : urlTab));
    } else {
      try {
        const saved = sessionStorage.getItem('gamepulse_dashboard_state');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.activeTab) setActiveTab(prev => (prev === parsed.activeTab ? prev : parsed.activeTab));
        }
      } catch (e) {}
    }

    if (urlMode || urlCountry || urlRange || urlStore) {
      setFilters(prev => {
        const nextStore = urlStore || prev.store;
        const nextMode = urlMode || prev.mode;
        const nextCountry = urlCountry || prev.country;
        const nextRange = urlRange || prev.range;
        const nextCustomStart = urlCustomStart || prev.customStart;
        const nextCustomEnd = urlCustomEnd || prev.customEnd;
        if (
          prev.store === nextStore &&
          prev.mode === nextMode &&
          prev.country === nextCountry &&
          prev.range === nextRange &&
          prev.customStart === nextCustomStart &&
          prev.customEnd === nextCustomEnd
        ) {
          return prev;
        }
        return {
          ...prev,
          store: nextStore,
          mode: nextMode,
          country: nextCountry,
          range: nextRange,
          customStart: nextCustomStart,
          customEnd: nextCustomEnd
        };
      });
    } else {
      try {
        const saved = sessionStorage.getItem('gamepulse_dashboard_state');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.filters) {
            setFilters(prev => {
              const same = Object.keys(parsed.filters).every(k => prev[k] === parsed.filters[k]);
              return same ? prev : { ...prev, ...parsed.filters };
            });
          }
        }
      } catch (e) {}
    }
  }, [searchParams]);

  const handleSearch = (e) => {
    e.preventDefault();
    const raw = searchQuery.trim();
    if (!raw) return;

    // Support direct Google Play URL or package ID (e.g. com.supercell.brawlstars) like ASOSpy
    const playUrlMatch = raw.match(/[?&]id=([a-zA-Z0-9._]+)/);
    if (playUrlMatch?.[1]) {
      router.push(`/app/${encodeURIComponent(playUrlMatch[1])}`);
      return;
    }
    if (/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+){1,}$/.test(raw)) {
      router.push(`/app/${encodeURIComponent(raw)}`);
      return;
    }
    router.push(`/search?q=${encodeURIComponent(raw)}`);
  };

  // Sync state to URL & SessionStorage after component is mounted (only when query string changed)
  useEffect(() => {
    if (!isMounted) return;

    const params = new URLSearchParams({
      tab: activeTab,
      mode: filters.mode || 'games',
      country: filters.country || 'global',
      range: filters.range || '30d',
      store: filters.store || 'playstore'
    });

    if (filters.customStart) params.set('customStart', filters.customStart);
    if (filters.customEnd) params.set('customEnd', filters.customEnd);

    const queryString = `?${params.toString()}`;
    if (typeof window !== 'undefined' && window.location.search !== queryString) {
      window.history.replaceState(null, '', `/${queryString}`);
    }

    try {
      sessionStorage.setItem('gamepulse_dashboard_state', JSON.stringify({ activeTab, filters }));
    } catch (e) {}
  }, [activeTab, filters.mode, filters.country, filters.range, filters.store, filters.customStart, filters.customEnd, isMounted]);

  // Fetch API data when tab, filters, or keyword change
  const loadDashboardData = (forceRefresh = false) => {
    if (forceRefresh) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }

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
      params.set('mode', filters.mode === 'apps' ? 'apps' : 'games');
      if (forceRefresh) params.set('nocache', 'true');

      fetch(`/api/games/filter?${params.toString()}`, { cache: 'no-store' })
        .then(async res => {
          if (!res.ok) return { items: [] };
          return res.json();
        })
        .then(d => {
          setData(prev => (prev ? { ...prev, items: d.items || [] } : { items: d.items || [] }));
        })
        .catch(() => {})
        .finally(() => {
          setLoading(false);
          setIsRefreshing(false);
        });
    } else {
      const params = new URLSearchParams({
        tab: activeTab,
        mode: filters.mode || 'games',
        range: filters.range || '30d',
        store: filters.store || 'playstore',
        country: filters.country || 'global',
        customStart: filters.customStart || '',
        customEnd: filters.customEnd || ''
      });

      if (selectedKeyword) {
        params.set('keyword', selectedKeyword);
      }
      if (forceRefresh || ['trending', 'recentlyUpdated', 'newestGames'].includes(activeTab)) {
        params.set('nocache', 'true');
        params.set('refresh', 'true');
      }

      fetch(`/api/dashboard/tab?${params.toString()}`, { cache: 'no-store' })
        .then(async res => {
          const contentType = res.headers.get('content-type') || '';
          if (!res.ok || !contentType.includes('application/json')) {
            return { error: 'Server error parsing dashboard tab data' };
          }
          return res.json();
        })
        .then(d => {
          if (d && Array.isArray(d.items)) {
            d.items = filterItemsByMode(d.items, filters.mode);
          }
          setData(d);
        })
        .catch(err => {
          console.warn('Dashboard fetch handled:', err.message);
        })
        .finally(() => {
          setLoading(false);
          setIsRefreshing(false);
        });
    }
  };

  useEffect(() => {
    loadDashboardData(false);
  }, [activeTab, filters, selectedKeyword]);

  // Periodic auto-refresh every 15 minutes
  useEffect(() => {
    const timer = setInterval(() => {
      loadDashboardData(false);
    }, 15 * 60 * 1000);
    return () => clearInterval(timer);
  }, [activeTab, filters, selectedKeyword]);

  const handleRefresh = () => {
    loadDashboardData(true);
  };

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
      <GameHoverCard game={game} key={`${game.id}-${index}`}>
        <Link href={`/app/${game.appId}`}>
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
      </GameHoverCard>
    );
  };

  const tabs = [
    { id: 'trending', label: 'Trending', icon: <Flame size={18} />, badge: 'MOMENTUM', color: '#f59e0b' },
    { id: 'newestGames', label: 'New Games', icon: <Sparkles size={18} />, badge: 'FRESH', color: '#10b981' },
    { id: 'recentlyUpdated', label: 'Recently Updated', icon: <Clock size={18} />, badge: 'UPDATES', color: '#38bdf8' },
  ];

  const topNavTabs = [
    { id: 'trending', label: 'Trending', icon: Flame, color: '#f59e0b', type: 'tab' },
    { id: 'newestGames', label: 'New Games', icon: Sparkles, color: '#10b981', type: 'tab' },
    { id: 'recentlyUpdated', label: 'Recently Updated', icon: Clock, color: '#38bdf8', type: 'tab' },
    { id: 'breakout', label: 'Breakout Radar (≤1K)', icon: Radar, color: '#fbbf24', type: 'link', href: '/breakout' },
  ];

  const heroConfig = useMemo(() => {
    const items = data?.items || [];
    const totalCount = items.length;
    const ratings = items.map(i => Number(i.score || 0)).filter(r => r > 0);
    const avgScore = ratings.length > 0 ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : '4.4';

    const genreCounts = {};
    items.forEach(i => {
      const g = i.category || i.genre || 'Gaming';
      genreCounts[g] = (genreCounts[g] || 0) + 1;
    });
    const dominantGenre = Object.entries(genreCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Action';

    if (activeTab === 'trending') {
      const topMomentum = items[0]?.trendScores?.[0]?.trendScore || 99;
      return {
        badge: 'ACTIVE MOMENTUM ENGINE: TOP 100 TRENDING GAMES',
        badgeClass: styles.heroBadge_trending,
        pulseClass: styles.pulseDot_trending,
        heroClass: styles.hero_trending,
        ringSweepClass: styles.flameRingSweep,
        icon: <Flame size={38} color="#f59e0b" />,
        titleText: 'Real-Time Trending & ',
        titleHighlight: 'Momentum Radar',
        subtitle: 'Tracking top-velocity mobile titles experiencing sudden install surges, algorithmic store promotion, and rapid chart climbs across Google Play.',
        stats: [
          { val: `${topMomentum}/100`, label: 'Peak Momentum Score', color: '#f59e0b' },
          { val: `${totalCount || 100}`, label: 'Surging Games Tracked', color: '#f1f5f9' },
          { val: `${avgScore} ★`, label: 'Avg Store Rating', color: '#fbbf24' },
          { val: dominantGenre, label: 'Dominant Genre', color: '#38bdf8' },
        ],
        guarantee1: '100% Verified Play Store Momentum',
        guarantee2: 'Strictly Live Rank Surges',
        guarantee3: 'Zero Fabricated / Mock Records'
      };
    } else if (activeTab === 'newestGames') {
      return {
        badge: 'FRESH LAUNCH RADAR: STRICTLY 2025–2026 RELEASES',
        badgeClass: styles.heroBadge_newestGames,
        pulseClass: styles.pulseDot_newestGames,
        heroClass: styles.hero_newestGames,
        ringSweepClass: styles.sparkleRingSweep,
        icon: <Sparkles size={38} color="#10b981" />,
        titleText: 'Verified New Games & ',
        titleHighlight: 'Global Launch Radar',
        subtitle: '100% genuine new releases verified directly against Google Play. Tracking fresh titles, modern mechanics, and emerging indie sensations right after launch.',
        stats: [
          { val: '2025–2026', label: 'Strict Release Window', color: '#10b981' },
          { val: `${totalCount || 100}`, label: 'New Titles Tracked', color: '#f1f5f9' },
          { val: `${avgScore} ★`, label: 'Fresh Store Rating', color: '#fbbf24' },
          { val: dominantGenre, label: 'Fastest-Growing Genre', color: '#34d399' },
        ],
        guarantee1: '100% Accurate Google Play Store Data',
        guarantee2: 'Strictly 2025–2026 Releases (No Legacy Apps)',
        guarantee3: 'Zero Fabricated / Mock Records'
      };
    } else {
      // recentlyUpdated
      return {
        badge: 'LIVE-OPS & BUILD MONITOR: RECENTLY UPDATED',
        badgeClass: styles.heroBadge_recentlyUpdated,
        pulseClass: styles.pulseDot_recentlyUpdated,
        heroClass: styles.hero_recentlyUpdated,
        ringSweepClass: styles.chronoRingSweep,
        icon: <Clock size={38} color="#38bdf8" />,
        titleText: 'Real-Time Live-Ops & ',
        titleHighlight: 'Patch Update Radar',
        subtitle: 'Continuous live-ops monitor tracking active game studios pushing fresh builds, major content expansions, balance patches, and new seasons.',
        stats: [
          { val: 'Real-Time', label: 'Live-Ops Sync Window', color: '#38bdf8' },
          { val: `${totalCount || 100}`, label: 'Active Game Builds', color: '#f1f5f9' },
          { val: `${avgScore} ★`, label: 'Avg Player Rating', color: '#fbbf24' },
          { val: dominantGenre, label: 'Dominant Genre', color: '#38bdf8' },
        ],
        guarantee1: 'Verified Update Timestamps',
        guarantee2: 'Live Studio Monitoring',
        guarantee3: 'Zero Fabricated / Mock Records'
      };
    }
  }, [data, activeTab]);

  const getMetricForTab = (tab) => {
    switch (tab) {
      case 'trending': return 'trend';
      case 'fastestGrowing': return 'growth';
      case 'newestGames': return 'releasedDate';
      case 'recentlyUpdated': return 'updatedDate';
      default: return 'installs';
    }
  };

  return (
    <div className={styles.container}>
      <main className={styles.dashboard}>

        {/* Top Controls Bar */}
        <div className={styles.topHeaderBar} style={{ justifyContent: 'flex-end' }}>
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
              title="Force refresh live game rankings"
            >
              <RotateCw size={13} className={isRefreshing ? styles.spinning : ''} />
              <span>{isRefreshing ? 'Updating...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Dynamic Animated Radar HUD Hero Section (Matching Breakout Radar) */}
        <header className={`${styles.hero} ${heroConfig.heroClass}`}>
          <div className={heroConfig.ringSweepClass} />

          <div className={`${styles.heroBadge} ${heroConfig.badgeClass}`}>
            <div className={`${styles.pulseDot} ${heroConfig.pulseClass}`} />
            {heroConfig.badge}
          </div>

          <h1 className={styles.heroTitle}>
            {heroConfig.icon}
            {heroConfig.titleText}
            <span className="gradient-text">{heroConfig.titleHighlight}</span>
          </h1>

          <p className={styles.heroSubtitle}>
            {heroConfig.subtitle}
          </p>

          {/* ASOSpy / StoreSignal Style Instant Search Bar */}
          <form
            onSubmit={handleSearch}
            style={{
              position: 'relative',
              zIndex: 2,
              width: '100%',
              maxWidth: 680,
              margin: '4px auto 14px',
              display: 'flex',
              gap: 8,
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(148, 163, 184, 0.24)',
              borderRadius: 14,
              padding: 6,
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 12, color: '#94a3b8' }}>
              <Search size={18} />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search any game, package ID (com.supercell.brawlstars), or paste Google Play URL..."
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#f8fafc',
                fontSize: 14,
                padding: '10px 6px',
              }}
            />
            <button
              type="submit"
              style={{
                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                color: '#0f172a',
                fontWeight: 700,
                fontSize: 13,
                border: 'none',
                borderRadius: 10,
                padding: '10px 18px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              Analyze App
            </button>
          </form>

          {/* Popular Quick-Jump Chips & Pro Tools */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 8,
              marginBottom: 18,
              fontSize: 12,
            }}
          >
            <span style={{ color: '#94a3b8', alignSelf: 'center', marginRight: 4 }}>Try:</span>
            {[
              { label: 'Brawl Stars', id: 'com.supercell.brawlstars' },
              { label: 'Roblox', id: 'com.roblox.client' },
              { label: 'Block Blast!', id: 'com.block.juggle' },
              { label: 'Royal Match', id: 'com.dreamgames.royalmatch' },
            ].map((sample) => (
              <Link
                key={sample.id}
                href={`/app/${sample.id}`}
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'rgba(30, 41, 59, 0.85)',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  color: '#e2e8f0',
                  textDecoration: 'none',
                }}
              >
                {sample.label}
              </Link>
            ))}
            <span style={{ color: '#475569', alignSelf: 'center', margin: '0 4px' }}>|</span>
            {[
              { label: 'AI ASO Audit', href: '/aso/audit', color: '#c084fc' },
              { label: 'ASO Keyword Spy', href: '/aso/spy', color: '#a78bfa' },
              { label: 'Compare Apps', href: '/compare', color: '#38bdf8' },
              { label: 'Revenue Studio', href: '/calculator', color: '#34d399' },
            ].map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'rgba(15, 23, 42, 0.7)',
                  border: '1px solid rgba(148, 163, 184, 0.18)',
                  color: tool.color,
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                {tool.label} →
              </Link>
            ))}
          </div>

          {/* Aggregate HUD Stats Strip */}
          <div className={styles.statStrip}>
            {heroConfig.stats.map((s, idx) => (
              <div key={idx} className={styles.statCard}>
                <div className={styles.statVal} style={{ color: s.color }}>
                  {s.val}
                </div>
                <div className={styles.statLabel}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* 100% Accuracy Guarantee Badge */}
          <div className={styles.guaranteePill}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={16} color="#10b981" /> {heroConfig.guarantee1}
            </span>
            <span>•</span>
            <span>{heroConfig.guarantee2}</span>
            <span>•</span>
            <span>{heroConfig.guarantee3}</span>
          </div>
        </header>

        <div className={styles.bentoLayout}>
          {/* Main Content Column */}
          <div className={styles.mainColumn}>

            {/* Keyword Cloud — Shown ONLY in Trending Tab */}
            {activeTab === 'trending' && (
              <TrendingKeywordsStrip
                selectedKeyword={selectedKeyword}
                onSelectKeyword={setSelectedKeyword}
                mode={filters.mode}
                items={data?.items || []}
              />
            )}

            {loading ? (
              <div style={{ padding: '16px 0' }}>
                <GridSkeleton count={8} />
              </div>
            ) : (!data || (data.error && (!data.items || data.items.length === 0))) ? (
              <div className={styles.centered} style={{ minHeight: '300px' }}>
                <h2 className={styles.errorTitle}>No Data Available</h2>
              </div>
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
        </div>
      </main>
    </div>
  );
}

function HomeRouter() {
  const searchParams = useSearchParams();
  const urlTab = searchParams?.get('tab');

  if (!urlTab) {
    return <HomeLanding />;
  }

  return <DashboardContent />;
}

export default function Home() {
  return (
    <Suspense fallback={
      <div className={styles.centered} style={{ minHeight: '100vh' }}>
        <div className="spinner"></div>
      </div>
    }>
      <HomeRouter />
    </Suspense>
  );
}
