'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, SlidersHorizontal, Share2, RotateCcw, Zap, Flame, DollarSign, Download, Star, Sparkles, Check } from 'lucide-react';
import styles from './FilterBar.module.css';

export default function FilterBar({ onFilterChange }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // State for all 28+ filters
  const [filters, setFilters] = useState({
    keyword: '',
    released: '',      // 'today', 'week', 'month'
    updated: '',       // 'today', 'week'
    isBreakout: '',    // 'true'
    sortBy: 'trending',// 'trending', 'revenue', 'downloads', 'growth', 'highestRated', 'lowestRated', 'highestReviews', 'lowestReviews', 'breakoutScore'
    genre: 'All',
    subGenre: 'All',
    country: 'ALL',
    developer: 'All',
    publisher: 'All',
    priceType: 'all',  // 'free', 'paid'
    minPrice: '',
    maxPrice: '',
    containsAds: '',   // 'true'
    containsIAP: '',   // 'true'
    gameplay: '',      // 'offline', 'online'
    earlyAccess: ''    // 'true'
  });

  const [showDrawer, setShowDrawer] = useState(false);
  const [copied, setCopied] = useState(false);

  // Initialize filters from URL or localStorage on mount
  useEffect(() => {
    const paramsObj = {};
    searchParams.forEach((val, key) => {
      paramsObj[key] = val;
    });

    let initialFilters = { ...filters };

    // Check if URL has filters
    if (Object.keys(paramsObj).length > 0) {
      initialFilters = { ...initialFilters, ...paramsObj };
    } else {
      // Fallback to localStorage memory
      try {
        const saved = localStorage.getItem('gamepulse_filters');
        if (saved) {
          const parsed = JSON.parse(saved);
          initialFilters = { ...initialFilters, ...parsed };
        }
      } catch (e) { /* ignore */ }
    }

    setFilters(initialFilters);
    if (onFilterChange) onFilterChange(initialFilters);
  }, []);

  // Update URL & localStorage whenever filters change
  const applyFilters = useCallback((newFilters) => {
    setFilters(newFilters);

    // Save to localStorage memory
    try {
      localStorage.setItem('gamepulse_filters', JSON.stringify(newFilters));
    } catch (e) { /* ignore */ }

    // Build URL Query String
    const params = new URLSearchParams();
    Object.entries(newFilters).forEach(([key, value]) => {
      if (value && value !== 'All' && value !== 'ALL' && value !== 'all') {
        params.set(key, value);
      }
    });

    const queryString = params.toString();
    const newUrl = queryString ? `/?${queryString}` : '/';
    router.push(newUrl, { scroll: false });

    if (onFilterChange) {
      onFilterChange(newFilters);
    }
  }, [router, onFilterChange]);

  const toggleChip = (key, val) => {
    const nextVal = filters[key] === val ? '' : val;
    applyFilters({ ...filters, [key]: nextVal });
  };

  const handleSelectChange = (key, val) => {
    applyFilters({ ...filters, [key]: val });
  };

  const clearAllFilters = () => {
    const reset = {
      keyword: '',
      released: '',
      updated: '',
      isBreakout: '',
      sortBy: 'trending',
      genre: 'All',
      subGenre: 'All',
      country: 'ALL',
      developer: 'All',
      publisher: 'All',
      priceType: 'all',
      minPrice: '',
      maxPrice: '',
      containsAds: '',
      containsIAP: '',
      gameplay: '',
      earlyAccess: ''
    };
    applyFilters(reset);
  };

  const copyShareableUrl = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Preset Filter Chips definitions
  const chips = [
    { label: '🔥 Trending', key: 'sortBy', val: 'trending' },
    { label: '⚡ Breakout', key: 'isBreakout', val: 'true' },
    { label: '🚀 Released Today', key: 'released', val: 'today' },
    { label: '📅 Released This Week', key: 'released', val: 'week' },
    { label: '🗓️ Released This Month', key: 'released', val: 'month' },
    { label: '🔄 Updated Today', key: 'updated', val: 'today' },
    { label: '🔄 Updated This Week', key: 'updated', val: 'week' },
    { label: '💰 Top Revenue', key: 'sortBy', val: 'revenue' },
    { label: '📥 Top Downloads', key: 'sortBy', val: 'downloads' },
    { label: '📈 Fastest Growth', key: 'sortBy', val: 'growth' },
    { label: '⭐ Highest Rated', key: 'sortBy', val: 'highestRated' },
    { label: '⭐ Lowest Rated', key: 'sortBy', val: 'lowestRated' },
    { label: '💬 Highest Reviews', key: 'sortBy', val: 'highestReviews' },
    { label: '💬 Lowest Reviews', key: 'sortBy', val: 'lowestReviews' },
    { label: '🎁 Free', key: 'priceType', val: 'free' },
    { label: '💎 Paid', key: 'priceType', val: 'paid' },
    { label: '📺 Contains Ads', key: 'containsAds', val: 'true' },
    { label: '💳 Contains IAP', key: 'containsIAP', val: 'true' },
    { label: '🔌 Offline', key: 'gameplay', val: 'offline' },
    { label: '🌐 Online', key: 'gameplay', val: 'online' },
    { label: '🎮 Early Access', key: 'earlyAccess', val: 'true' }
  ];

  // Active filter count calculation
  const activeCount = Object.entries(filters).filter(([k, v]) => {
    if (k === 'sortBy' && v === 'trending') return false;
    return v && v !== 'All' && v !== 'ALL' && v !== 'all';
  }).length;

  return (
    <div className={styles.filterContainer}>
      {/* Top Bar (Search + Controls) */}
      <div className={styles.topRow}>
        <div className={styles.searchBox}>
          <Search size={18} color="#94a3b8" />
          <input
            type="text"
            placeholder="Instant search by title, keyword, description..."
            value={filters.keyword}
            onChange={(e) => applyFilters({ ...filters, keyword: e.target.value })}
            className={styles.searchInput}
          />
        </div>

        <div className={styles.actionRow}>
          <button 
            className={styles.actionBtn}
            onClick={() => setShowDrawer(!showDrawer)}
          >
            <SlidersHorizontal size={16} />
            Filters {activeCount > 0 && `(${activeCount})`}
          </button>

          <button 
            className={styles.actionBtn}
            onClick={copyShareableUrl}
            title="Copy shareable filter URL"
          >
            {copied ? <Check size={16} color="#34d399" /> : <Share2 size={16} />}
            {copied ? 'Copied!' : 'Share URL'}
          </button>
        </div>
      </div>

      {/* Preset Chips Scroll */}
      <div className={styles.chipsScroll}>
        {chips.map((c, i) => {
          const isActive = filters[c.key] === c.val;
          return (
            <button
              key={i}
              className={`${styles.chip} ${isActive ? styles.chipActive : ''}`}
              onClick={() => toggleChip(c.key, c.val)}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {/* Advanced Filter Drawer */}
      {showDrawer && (
        <div className={styles.drawer}>
          {/* Genre */}
          <div className={styles.selectGroup}>
            <label className={styles.selectLabel}>Genre</label>
            <select 
              value={filters.genre}
              onChange={(e) => handleSelectChange('genre', e.target.value)}
              className={styles.selectBox}
            >
              <option value="All">All Genres</option>
              <option value="Action">Action</option>
              <option value="Arcade">Arcade</option>
              <option value="Casual">Casual</option>
              <option value="Puzzle">Puzzle</option>
              <option value="RPG">RPG</option>
              <option value="Strategy">Strategy</option>
              <option value="Simulation">Simulation</option>
              <option value="Sports">Sports</option>
              <option value="Racing">Racing</option>
              <option value="Productivity">Productivity</option>
            </select>
          </div>

          {/* Sub Genre */}
          <div className={styles.selectGroup}>
            <label className={styles.selectLabel}>Sub Genre</label>
            <select 
              value={filters.subGenre}
              onChange={(e) => handleSelectChange('subGenre', e.target.value)}
              className={styles.selectBox}
            >
              <option value="All">All Sub Genres</option>
              <option value="hypercasual">Hypercasual</option>
              <option value="sandbox">Sandbox / Block</option>
              <option value="battle royale">Battle Royale</option>
              <option value="gacha">Gacha / Anime</option>
              <option value="idle">Idle Clicker</option>
              <option value="match 3">Match-3</option>
            </select>
          </div>

          {/* Country */}
          <div className={styles.selectGroup}>
            <label className={styles.selectLabel}>Country Store</label>
            <select 
              value={filters.country}
              onChange={(e) => handleSelectChange('country', e.target.value)}
              className={styles.selectBox}
            >
              <option value="ALL">Global (All Countries)</option>
              <option value="US">United States (US)</option>
              <option value="GB">United Kingdom (GB)</option>
              <option value="JP">Japan (JP)</option>
              <option value="DE">Germany (DE)</option>
              <option value="KR">South Korea (KR)</option>
              <option value="FR">France (FR)</option>
              <option value="CA">Canada (CA)</option>
            </select>
          </div>

          {/* Sort By */}
          <div className={styles.selectGroup}>
            <label className={styles.selectLabel}>Sort Ranking By</label>
            <select 
              value={filters.sortBy}
              onChange={(e) => handleSelectChange('sortBy', e.target.value)}
              className={styles.selectBox}
            >
              <option value="trending">🔥 Trend Score</option>
              <option value="breakoutScore">⚡ Breakout Score</option>
              <option value="revenue">💰 Top Estimated Revenue</option>
              <option value="downloads">📥 Top Downloads</option>
              <option value="growth">📈 Fastest Growth %</option>
              <option value="highestRated">⭐ Highest Rated</option>
              <option value="lowestRated">⭐ Lowest Rated</option>
              <option value="highestReviews">💬 Highest Reviews</option>
              <option value="lowestReviews">💬 Lowest Reviews</option>
              <option value="newest">🚀 Newest Released</option>
            </select>
          </div>
        </div>
      )}

      {/* Active Badges Summary Bar */}
      {activeCount > 0 && (
        <div className={styles.activeBadgeBar}>
          {Object.entries(filters).map(([k, v]) => {
            if (!v || v === 'All' || v === 'ALL' || v === 'all') return null;
            if (k === 'sortBy' && v === 'trending') return null;

            return (
              <span key={k} className={styles.activeBadge}>
                {k}: {v}
                <span className={styles.removeBadge} onClick={() => handleSelectChange(k, k === 'sortBy' ? 'trending' : '')}>×</span>
              </span>
            );
          })}

          <button className={styles.clearAllBtn} onClick={clearAllFilters}>
            Clear All ({activeCount})
          </button>
        </div>
      )}
    </div>
  );
}
