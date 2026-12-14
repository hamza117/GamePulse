'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Search, RotateCw, Download, Columns3,
  Table2, LayoutGrid, Grid3X3, ArrowDown, ArrowUp, ExternalLink, X, Plus
} from 'lucide-react';
import BrandedLoader from '@/components/BrandedLoader';

function formatCompact(num) {
  const n = Number(num || 0);
  if (n <= 0) return '—';
  if (n >= 1_000_000_000_000) return (n / 1_000_000_000_000).toFixed(2) + 't';
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(2) + 'b';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'm';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return n.toLocaleString();
}

function formatExactDate(iso, fallbackRaw) {
  if (!iso) return fallbackRaw || '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return fallbackRaw || '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatRelativeTooltip(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const diffMs = Date.now() - d.getTime();
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} months ago`;
  return `${Math.floor(months / 12)} years ago`;
}

const DEFAULT_COLUMNS = {
  rank: true,
  appType: true,
  installs: true,
  dailyInstalls: true,
  dailyRatings: true,
  growth: true,
  estDownloads: true,
  estRevenue: true,
  rating: true,
  ratings: true,
  reviews: true,
  category: true,
  price: true,
  iap: true,
  version: true,
  released: true,
  updated: true,
  links: true,
};

const COLUMN_LABELS = [
  ['rank', '#'],
  ['appType', 'Type (Game/App)'],
  ['installs', 'Installs'],
  ['dailyInstalls', 'Daily Installs'],
  ['dailyRatings', 'New Ratings / Day'],
  ['growth', 'Growth (7d)'],
  ['estDownloads', 'Est. Downloads / Month'],
  ['estRevenue', 'Est. Revenue / Month'],
  ['rating', 'Score'],
  ['ratings', 'Ratings'],
  ['reviews', 'Reviews'],
  ['category', 'Category'],
  ['price', 'Price'],
  ['iap', 'IAP'],
  ['version', 'Version'],
  ['released', 'Released'],
  ['updated', 'Updated'],
  ['links', 'Store Link'],
];

const FILTER_DEFS = [
  { key: 'status', label: 'Release Status', desc: 'Out now or pre-order' },
  { key: 'price', label: 'Price', desc: 'Free or paid apps' },
  { key: 'category', label: 'Category', desc: 'Filter by app or game category' },
  { key: 'iap', label: 'In-App Purchases', desc: 'Apps with in-app purchases' },
  { key: 'ads', label: 'Ad Support', desc: 'Apps with ad support' },
  { key: 'contentRating', label: 'Content Rating', desc: 'Filter by age/content rating' },
  { key: 'ratingRange', label: 'Rating Range', desc: 'Min / max store star rating' },
  { key: 'reviewRange', label: 'Review Range', desc: 'Min / max review count' },
  { key: 'installRange', label: 'Install Count Range', desc: 'Min / max total installs' },
];

export default function AppMarketExplorerPage() {
  const [store, setStore] = useState('all');
  const [appType, setAppType] = useState('all'); // all | games | apps
  const [keyword, setKeyword] = useState('');
  const [searchIn, setSearchIn] = useState('title');
  // Most-downloaded first, so the first screen is apps with real numbers
  const [sortBy, setSortBy] = useState('downloads');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState('table'); // table | grid | gallery
  const [columns, setColumns] = useState(DEFAULT_COLUMNS);

  // Active filter values
  const [status, setStatus] = useState('live'); // live | preorder | all
  const [price, setPrice] = useState('all');
  const [category, setCategory] = useState('all');
  const [iap, setIap] = useState('all');
  const [ads, setAds] = useState('all');
  const [contentRating, setContentRating] = useState('all');
  const [minRating, setMinRating] = useState('');
  const [maxRating, setMaxRating] = useState('');
  const [minReviews, setMinReviews] = useState('');
  const [maxReviews, setMaxReviews] = useState('');
  const [minInstalls, setMinInstalls] = useState('');
  const [maxInstalls, setMaxInstalls] = useState('');

  // Popovers
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [filterSearch, setFilterSearch] = useState('');
  const [activeFilterPanel, setActiveFilterPanel] = useState(null);
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);

  // Data
  const [data, setData] = useState({ items: [], categories: [], contentRatings: [], summary: {}, totalCount: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Read filters from the URL once (homepage search and "See all" links open the Explorer pre-filtered)
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const pick = (key, allowed, set) => {
      const v = q.get(key);
      if (v && (!allowed || allowed.includes(v))) set(v);
    };
    pick('store', ['all', 'ios', 'android'], setStore);
    pick('type', ['all', 'games', 'apps'], setAppType);
    pick('keyword', null, setKeyword);
    pick('category', null, setCategory);
    pick('status', ['live', 'preorder', 'all'], setStatus);
    pick('searchIn', ['title', 'summary', 'description', 'developer', 'appId'], setSearchIn);
    pick('sortBy', ['updated', 'released', 'installs', 'dailyInstalls', 'dailyRatings', 'growth', 'downloads', 'revenue', 'score', 'ratings', 'reviews', 'publisher'], setSortBy);
    pick('sortDir', ['asc', 'desc'], setSortDir);
    setReady(true);
  }, []);

  const filterRef = useRef(null);
  const colRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (filterRef.current && !filterRef.current.contains(e.target)) setShowFilterMenu(false);
      if (colRef.current && !colRef.current.contains(e.target)) setShowColumnsMenu(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const fetchData = useCallback((forceRefresh = false, targetPage = page) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);

    const params = new URLSearchParams({
      store,
      type: appType,
      keyword,
      searchIn,
      sortBy,
      sortDir,
      status,
      price,
      category,
      iap,
      ads,
      contentRating,
      minRating,
      maxRating,
      minReviews,
      maxReviews,
      minInstalls,
      maxInstalls,
      page: String(targetPage),
      limit: '30',
    });
    if (forceRefresh) params.set('refresh', 'true');

    fetch(`/api/explorer?${params.toString()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        setData(json);
      })
      .catch(() => {})
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, [store, appType, keyword, searchIn, sortBy, sortDir, status, price, category, iap, ads, contentRating, minRating, maxRating, minReviews, maxReviews, minInstalls, maxInstalls, page]);

  useEffect(() => {
    if (!ready) return;
    setPage(1);
    fetchData(false, 1);
  }, [ready, store, appType, sortBy, sortDir, status, price, category, iap, ads, contentRating]);

  const handlePageChange = (newPage) => {
    setPage(newPage);
    fetchData(false, newPage);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchData(false, 1);
  };

  const handleExportCsv = () => {
    const rows = data.items || [];
    if (rows.length === 0) return;
    const headers = ['#', 'Store', 'Type', 'App Name', 'App ID', 'Publisher', 'Installs', 'Daily Installs', 'New Ratings/Day', 'Growth 7d %', 'Est. Downloads/Month', 'Est. Revenue/Month USD', 'Score', 'Ratings', 'Reviews', 'Category', 'Price', 'IAP', 'Version', 'Released', 'Updated', 'URL'];
    const csvLines = [
      headers.join(','),
      ...rows.map((r, i) => [
        (page - 1) * 30 + i + 1,
        r.storeLabel,
        r.appType === 'games' ? 'Game' : 'App',
        `"${String(r.title || '').replace(/"/g, '""')}"`,
        r.appId,
        `"${String(r.developer || '').replace(/"/g, '""')}"`,
        `"${r.installsText}"`,
        r.dailyInstalls ?? '',
        r.dailyRatings ?? '',
        r.ratingsGrowth7d ?? '',
        r.estMonthlyDownloads ?? '',
        r.estMonthlyRevenue ?? '',
        r.score ? r.score.toFixed(2) : 0,
        r.ratings,
        r.reviews,
        `"${String(r.category || '').replace(/"/g, '""')}"`,
        r.priceText,
        r.offersIAP ? 'Yes' : 'No',
        r.version,
        formatExactDate(r.releasedAt, r.releasedRaw),
        formatExactDate(r.updatedAt),
        r.url,
      ].join(',')),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gamepulse-explorer-${store}-${appType}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const storeBreadcrumb = store === 'ios' ? 'App Store' : store === 'android' ? 'Google Play' : 'All Stores';
  const summaryLabel = store === 'ios' ? 'Subtitle' : store === 'android' ? 'Summary' : 'Subtitle / Summary';

  const activeChips = [];
  if (appType !== 'all') activeChips.push({ key: 'type', label: `Type: ${appType === 'games' ? 'Games' : 'Apps'}`, clear: () => setAppType('all') });
  if (status !== 'live') activeChips.push({ key: 'status', label: status === 'preorder' ? 'Pre-orders only' : 'Including pre-orders', clear: () => setStatus('live') });
  if (price !== 'all') activeChips.push({ key: 'price', label: `Price: ${price}`, clear: () => setPrice('all') });
  if (category !== 'all') activeChips.push({ key: 'category', label: `Category: ${category}`, clear: () => setCategory('all') });
  if (iap !== 'all') activeChips.push({ key: 'iap', label: `IAP: ${iap}`, clear: () => setIap('all') });
  if (ads !== 'all') activeChips.push({ key: 'ads', label: `Ads: ${ads}`, clear: () => setAds('all') });
  if (contentRating !== 'all') activeChips.push({ key: 'contentRating', label: `Rating: ${contentRating}`, clear: () => setContentRating('all') });
  if (minRating || maxRating) activeChips.push({ key: 'ratingRange', label: `Score: ${minRating || '0'}–${maxRating || '5'}`, clear: () => { setMinRating(''); setMaxRating(''); } });
  if (minReviews || maxReviews) activeChips.push({ key: 'reviewRange', label: `Reviews: ${minReviews || '0'}–${maxReviews || '∞'}`, clear: () => { setMinReviews(''); setMaxReviews(''); } });
  if (minInstalls || maxInstalls) activeChips.push({ key: 'installRange', label: `Installs: ${minInstalls || '0'}–${maxInstalls || '∞'}`, clear: () => { setMinInstalls(''); setMaxInstalls(''); } });

  return (
    <div style={{ width: '100%', maxWidth: '100%', margin: 0, padding: '18px 16px 64px', color: '#f8fafc', boxSizing: 'border-box' }}>
      {/* Header & Breadcrumb */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 6px' }}>App Market Explorer</h1>
          <div style={{ fontSize: 13, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Link href="/" style={{ color: '#94a3b8', textDecoration: 'none' }}>Home</Link>
            <span>•</span>
            <span>{storeBreadcrumb}</span>
            <span>•</span>
            <span style={{ color: '#e2e8f0' }}>100% Live Store Data ({data.totalCount || 0} loaded)</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchData(true, 1)}
          disabled={refreshing || loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            borderRadius: 10,
            background: '#1C252E',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            color: '#e2e8f0',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <RotateCw size={14} />
          <span>{refreshing ? 'Syncing...' : 'Refresh Live'}</span>
        </button>
      </div>

      {/* Search & Sort Bar */}
      <form
        onSubmit={handleSearchSubmit}
        style={{
          display: 'grid',
          gridTemplateColumns: '140px 135px 1fr 150px 165px 40px auto',
          gap: 10,
          alignItems: 'end',
          marginBottom: 14,
        }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#94a3b8' }}>
          <span>Stores</span>
          <select
            value={store}
            onChange={(e) => setStore(e.target.value)}
            style={{ background: '#1C252E', color: '#f8fafc', border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 9, padding: '9px 10px', fontSize: 13 }}
          >
            <option value="all">All Stores</option>
            <option value="ios">App Store</option>
            <option value="android">Google Play</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#94a3b8' }}>
          <span>Type</span>
          <select
            value={appType}
            onChange={(e) => setAppType(e.target.value)}
            style={{ background: '#1C252E', color: '#f8fafc', border: '1px solid rgba(139, 92, 246, 0.45)', borderRadius: 9, padding: '9px 10px', fontSize: 13, fontWeight: 600 }}
          >
            <option value="all">Apps &amp; Games</option>
            <option value="games">Games Only</option>
            <option value="apps">Apps Only</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#94a3b8' }}>
          <span>Search Keyword</span>
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="e.g. ai chat, puzzle, tycoon"
            style={{ background: '#1C252E', color: '#f8fafc', border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 9, padding: '9px 12px', fontSize: 13, outline: 'none' }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#94a3b8' }}>
          <span>Search In</span>
          <select
            value={searchIn}
            onChange={(e) => setSearchIn(e.target.value)}
            style={{ background: '#1C252E', color: '#f8fafc', border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 9, padding: '9px 10px', fontSize: 13 }}
          >
            <option value="title">Title</option>
            <option value="summary">{summaryLabel}</option>
            <option value="description">Description</option>
            <option value="developer">Publisher</option>
            <option value="appId">App ID</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#94a3b8' }}>
          <span>Sort By</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={{ background: '#1C252E', color: '#f8fafc', border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 9, padding: '9px 10px', fontSize: 13 }}
          >
            <option value="updated">Last Updated</option>
            <option value="released">Release Date</option>
            <option value="installs">Total Installs</option>
            <option value="dailyInstalls">Daily Installs</option>
            <option value="dailyRatings">New Ratings / Day</option>
            <option value="growth">Growth (7d)</option>
            <option value="downloads">Est. Downloads / Month</option>
            <option value="revenue">Est. Revenue / Month</option>
            <option value="score">Store Score</option>
            <option value="ratings">Rating Count</option>
            <option value="reviews">Review Count</option>
            <option value="publisher">Publisher</option>
          </select>
        </label>

        <button
          type="button"
          onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
          title={sortDir === 'desc' ? 'Descending' : 'Ascending'}
          style={{ height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1C252E', border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 9, color: '#e2e8f0', cursor: 'pointer' }}
        >
          {sortDir === 'desc' ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
        </button>

        <button
          type="submit"
          style={{ height: 38, padding: '0 18px', display: 'inline-flex', alignItems: 'center', gap: 6, background: 'linear-gradient(135deg, #8b5cf6, #6366f1)', color: '#fff', border: 'none', borderRadius: 9, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
        >
          <Search size={14} /> Search
        </button>
      </form>

      {/* Filter Bar & Table Toolbar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <div ref={filterRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowFilterMenu((s) => !s)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 9, background: '#1C252E', border: '1px solid rgba(139, 92, 246, 0.45)', color: '#f8fafc', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
            >
              <Plus size={14} color="#a855f7" /> Add Filter ({FILTER_DEFS.length})
            </button>

            {showFilterMenu && (
              <div style={{ position: 'absolute', top: '110%', left: 0, width: 300, zIndex: 50, background: '#1C252E', border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 12, padding: 12, boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}>
                <input
                  type="text"
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  placeholder="Search filters..."
                  style={{ width: '100%', background: '#141A21', color: '#f8fafc', border: '1px solid rgba(148, 163, 184, 0.2)', borderRadius: 8, padding: '7px 10px', fontSize: 12, marginBottom: 8, outline: 'none' }}
                />
                <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {FILTER_DEFS.filter((f) => f.label.toLowerCase().includes(filterSearch.toLowerCase())).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => { setActiveFilterPanel(f.key); setShowFilterMenu(false); }}
                      style={{ textAlign: 'left', padding: '8px 10px', borderRadius: 8, background: 'transparent', border: 'none', color: '#f8fafc', cursor: 'pointer' }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{f.label}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{f.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {activeChips.map((chip) => (
            <span key={chip.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, background: 'rgba(139, 92, 246, 0.16)', border: '1px solid rgba(139, 92, 246, 0.4)', color: '#e9d5ff', fontSize: 12, fontWeight: 600 }}>
              {chip.label}
              <button type="button" onClick={chip.clear} style={{ background: 'none', border: 'none', color: '#e9d5ff', cursor: 'pointer', padding: 0, display: 'flex' }}><X size={13} /></button>
            </span>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', background: '#1C252E', borderRadius: 9, border: '1px solid rgba(148, 163, 184, 0.2)', padding: 2 }}>
            {[
              { id: 'table', icon: Table2, label: 'Table' },
              { id: 'grid', icon: LayoutGrid, label: 'Grid' },
              { id: 'gallery', icon: Grid3X3, label: 'Gallery' },
            ].map((v) => {
              const Icon = v.icon;
              const active = viewMode === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewMode(v.id)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 7, border: 'none', background: active ? 'rgba(139, 92, 246, 0.25)' : 'transparent', color: active ? '#f8fafc' : '#94a3b8', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                >
                  <Icon size={14} /> {v.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 9, background: '#1C252E', border: '1px solid rgba(148, 163, 184, 0.2)', color: '#e2e8f0', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
          >
            <Download size={14} /> Export CSV
          </button>

          {viewMode === 'table' && (
            <div ref={colRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setShowColumnsMenu((s) => !s)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 9, background: '#1C252E', border: '1px solid rgba(148, 163, 184, 0.2)', color: '#e2e8f0', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >
                <Columns3 size={14} /> Columns
              </button>

              {showColumnsMenu && (
                <div style={{ position: 'absolute', top: '110%', right: 0, width: 220, zIndex: 50, background: '#1C252E', border: '1px solid rgba(148, 163, 184, 0.25)', borderRadius: 12, padding: 12, boxShadow: '0 20px 50px rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {COLUMN_LABELS.map(([key, label]) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                      <input type="checkbox" checked={Boolean(columns[key])} onChange={() => setColumns((prev) => ({ ...prev, [key]: !prev[key] }))} />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Filter Config Panel */}
      {activeFilterPanel && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '12px 16px', borderRadius: 12, background: '#1C252E', border: '1px solid rgba(139, 92, 246, 0.4)', marginBottom: 14, fontSize: 13 }}>
          {activeFilterPanel === 'price' && (
            <>
              <span>Price:</span>
              <select value={price} onChange={(e) => setPrice(e.target.value)} style={{ background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 10px' }}>
                <option value="all">All</option>
                <option value="free">Free</option>
                <option value="paid">Paid</option>
              </select>
            </>
          )}
          {activeFilterPanel === 'status' && (
            <>
              <span>Release Status:</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 10px' }}>
                <option value="live">Out now</option>
                <option value="preorder">Pre-order only</option>
                <option value="all">All</option>
              </select>
            </>
          )}
          {activeFilterPanel === 'category' && (
            <>
              <span>Category:</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 10px' }}>
                <option value="all">All Categories</option>
                {(data.categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </>
          )}
          {activeFilterPanel === 'iap' && (
            <>
              <span>In-App Purchases:</span>
              <select value={iap} onChange={(e) => setIap(e.target.value)} style={{ background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 10px' }}>
                <option value="all">All</option>
                <option value="yes">Has IAP</option>
                <option value="no">No IAP</option>
              </select>
            </>
          )}
          {activeFilterPanel === 'ads' && (
            <>
              <span>Ad Support:</span>
              <select value={ads} onChange={(e) => setAds(e.target.value)} style={{ background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 10px' }}>
                <option value="all">All</option>
                <option value="yes">Contains Ads</option>
                <option value="no">No Ads</option>
              </select>
            </>
          )}
          {activeFilterPanel === 'contentRating' && (
            <>
              <span>Content Rating:</span>
              <select value={contentRating} onChange={(e) => setContentRating(e.target.value)} style={{ background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 10px' }}>
                <option value="all">All</option>
                {(data.contentRatings || []).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </>
          )}
          {activeFilterPanel === 'ratingRange' && (
            <>
              <span>Score (0–5):</span>
              <input type="number" step="0.1" placeholder="Min" value={minRating} onChange={(e) => setMinRating(e.target.value)} style={{ width: 80, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <input type="number" step="0.1" placeholder="Max" value={maxRating} onChange={(e) => setMaxRating(e.target.value)} style={{ width: 80, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <button type="button" onClick={() => fetchData(false, 1)} style={{ padding: '5px 12px', borderRadius: 7, background: '#8b5cf6', color: '#fff', border: 'none', cursor: 'pointer' }}>Apply</button>
            </>
          )}
          {activeFilterPanel === 'reviewRange' && (
            <>
              <span>Reviews:</span>
              <input type="number" placeholder="Min" value={minReviews} onChange={(e) => setMinReviews(e.target.value)} style={{ width: 100, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <input type="number" placeholder="Max" value={maxReviews} onChange={(e) => setMaxReviews(e.target.value)} style={{ width: 100, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <button type="button" onClick={() => fetchData(false, 1)} style={{ padding: '5px 12px', borderRadius: 7, background: '#8b5cf6', color: '#fff', border: 'none', cursor: 'pointer' }}>Apply</button>
            </>
          )}
          {activeFilterPanel === 'installRange' && (
            <>
              <span>Installs:</span>
              <input type="number" placeholder="Min" value={minInstalls} onChange={(e) => setMinInstalls(e.target.value)} style={{ width: 110, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <input type="number" placeholder="Max" value={maxInstalls} onChange={(e) => setMaxInstalls(e.target.value)} style={{ width: 110, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <button type="button" onClick={() => fetchData(false, 1)} style={{ padding: '5px 12px', borderRadius: 7, background: '#8b5cf6', color: '#fff', border: 'none', cursor: 'pointer' }}>Apply</button>
            </>
          )}
          <button type="button" onClick={() => setActiveFilterPanel(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>Close</button>
        </div>
      )}

      {/* Results Body */}
      {loading ? (
        <BrandedLoader label="Fetching 100% live App Store & Google Play data..." />
      ) : (data.items || []).length === 0 ? (
        <div style={{ textAlign: 'center', padding: '64px 20px', color: '#94a3b8', background: '#1C252E', borderRadius: 14 }}>
          No apps matched your filters. Try adjusting your search or clearing filters.
        </div>
      ) : viewMode === 'table' ? (
        <div style={{ overflowX: 'auto', borderRadius: 14, border: '1px solid rgba(148, 163, 184, 0.16)', background: '#1C252E' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.15)', color: '#94a3b8', textAlign: 'left', fontSize: 11 }}>
                {columns.rank && <th style={{ padding: '12px 12px' }}>#</th>}
                <th style={{ padding: '12px 8px' }}></th>
                <th style={{ padding: '12px 12px' }}>App</th>
                {columns.appType && <th style={{ padding: '12px 10px' }}>Type</th>}
                {columns.installs && <th style={{ padding: '12px 12px' }}>Installs</th>}
                {columns.dailyInstalls && <th style={{ padding: '12px 12px' }} title="Google Play installs per day over the last ~7 days, from daily snapshots">Daily Installs</th>}
                {columns.dailyRatings && <th style={{ padding: '12px 12px' }} title="New ratings per day over the last ~7 days (both stores)">Ratings / Day</th>}
                {columns.growth && <th style={{ padding: '12px 12px' }} title="Rating-count growth over the last ~7 days">Growth 7d</th>}
                {columns.estDownloads && <th style={{ padding: '12px 12px' }} title="GamePulse estimate. App Store: US downloads, modeled from ratings">Downloads/mo <span style={{ color: '#64748b', fontWeight: 400 }}>est.</span></th>}
                {columns.estRevenue && <th style={{ padding: '12px 12px' }} title="GamePulse estimate of gross monthly revenue (USD): downloads x revenue per download">Revenue/mo <span style={{ color: '#64748b', fontWeight: 400 }}>est.</span></th>}
                {columns.rating && <th style={{ padding: '12px 12px' }}>Score</th>}
                {columns.ratings && <th style={{ padding: '12px 12px' }}>Ratings</th>}
                {columns.reviews && <th style={{ padding: '12px 12px' }}>Reviews</th>}
                {columns.category && <th style={{ padding: '12px 12px' }}>Category</th>}
                {columns.price && <th style={{ padding: '12px 12px' }}>Price</th>}
                {columns.iap && <th style={{ padding: '12px 10px' }}>IAP</th>}
                {columns.version && <th style={{ padding: '12px 10px' }}>Version</th>}
                {columns.released && <th style={{ padding: '12px 12px' }}>Released</th>}
                {columns.updated && <th style={{ padding: '12px 12px' }}>Updated</th>}
                {columns.links && <th style={{ padding: '12px 10px' }}></th>}
              </tr>
            </thead>
            <tbody>
              {data.items.map((item, idx) => (
                <tr key={item.id} style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.08)' }}>
                  {columns.rank && <td style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700 }}>{(page - 1) * 30 + idx + 1}</td>}
                  <td style={{ padding: '10px 8px' }}>
                    <div style={{ position: 'relative', width: 38, height: 38 }}>
                      <img src={item.icon} alt="" width={38} height={38} style={{ borderRadius: 9, objectFit: 'cover' }} />
                      <span title={item.storeLabel} style={{ position: 'absolute', right: -3, bottom: -3, fontSize: 9, fontWeight: 800, padding: '1px 4px', borderRadius: 4, background: item.store === 'ios' ? '#0ea5e9' : '#10b981', color: '#fff' }}>
                        {item.store === 'ios' ? 'iOS' : 'GP'}
                      </span>
                    </div>
                  </td>
                  <td style={{ padding: '10px 12px', maxWidth: 230 }}>
                    <a href={item.path || item.url} style={{ display: 'block', fontWeight: 600, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: 'none' }}>{item.title}</a>
                    <div style={{ fontSize: 11, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.developer}</div>
                  </td>
                  {columns.appType && (
                    <td style={{ padding: '10px 10px' }}>
                      <span style={{ padding: '2px 7px', borderRadius: 6, fontSize: 11, fontWeight: 700, background: item.appType === 'games' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(56, 189, 248, 0.15)', color: item.appType === 'games' ? '#fbbf24' : '#38bdf8' }}>
                        {item.appType === 'games' ? 'Game' : 'App'}
                      </span>
                    </td>
                  )}
                  {columns.installs && <td style={{ padding: '10px 12px', color: '#34d399', fontWeight: 600, whiteSpace: 'nowrap' }} title={item.installsText}>{item.realInstalls ? formatCompact(item.realInstalls) : item.store === 'ios' && item.estInstalls ? <span title="GamePulse estimate of US App Store downloads, modeled from ratings" style={{ color: '#a7f3d0' }}>~{formatCompact(item.estInstalls)} <span style={{ color: '#64748b', fontWeight: 400, fontSize: 11 }}>est.</span></span> : item.installsText}</td>}
                  {columns.dailyInstalls && <td style={{ padding: '10px 12px', color: '#34d399', whiteSpace: 'nowrap' }}>{item.dailyInstalls != null ? (item.dailyInstalls > 0 ? '+' + formatCompact(item.dailyInstalls) : '0') : '—'}</td>}
                  {columns.dailyRatings && <td style={{ padding: '10px 12px', color: '#cbd5e1', whiteSpace: 'nowrap' }}>{item.dailyRatings != null ? (item.dailyRatings > 0 ? '+' + formatCompact(Math.round(item.dailyRatings)) : '0') : '—'}</td>}
                  {columns.growth && <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', color: item.ratingsGrowth7d > 0 ? '#34d399' : item.ratingsGrowth7d < 0 ? '#f87171' : '#94a3b8' }}>{item.ratingsGrowth7d != null ? (item.ratingsGrowth7d > 0 ? '+' : '') + item.ratingsGrowth7d.toFixed(1) + '%' : '—'}</td>}
                  {columns.estDownloads && <td style={{ padding: '10px 12px', color: '#cbd5e1', whiteSpace: 'nowrap' }}>{item.estMonthlyDownloads != null ? '~' + formatCompact(item.estMonthlyDownloads) : '—'}</td>}
                  {columns.estRevenue && <td style={{ padding: '10px 12px', color: '#f9a8d4', fontWeight: 600, whiteSpace: 'nowrap' }}>{item.estMonthlyRevenue != null ? (item.estMonthlyRevenue > 0 ? '~$' + formatCompact(item.estMonthlyRevenue) : '$0') : '—'}</td>}
                  {columns.rating && <td style={{ padding: '10px 12px', color: '#fbbf24' }}>{item.score ? item.score.toFixed(2) : '—'}</td>}
                  {columns.ratings && <td style={{ padding: '10px 12px', color: '#cbd5e1' }}>{formatCompact(item.ratings)}</td>}
                  {columns.reviews && <td style={{ padding: '10px 12px', color: '#cbd5e1' }}>{formatCompact(item.reviews)}</td>}
                  {columns.category && <td style={{ padding: '10px 12px', color: '#cbd5e1', whiteSpace: 'nowrap' }}>{item.category}</td>}
                  {columns.price && <td style={{ padding: '10px 12px', color: item.free ? '#34d399' : '#fbbf24' }}>{item.priceText}</td>}
                  {columns.iap && <td style={{ padding: '10px 10px', color: '#94a3b8' }}>{item.offersIAP ? 'Yes' : 'No'}</td>}
                  {columns.version && <td style={{ padding: '10px 10px', color: '#94a3b8', maxWidth: 90, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.version}</td>}
                  {columns.released && (
                    <td style={{ padding: '10px 12px', color: '#e2e8f0', whiteSpace: 'nowrap' }} title={formatRelativeTooltip(item.releasedAt)}>
                      {formatExactDate(item.releasedAt, item.releasedRaw)}
                      {item.status === 'Pre-order' && (
                        <span style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 5, fontSize: 10.5, fontWeight: 700, background: 'rgba(192, 132, 252, 0.16)', color: '#c084fc' }}>
                          Pre-order
                        </span>
                      )}
                    </td>
                  )}
                  {columns.updated && (
                    <td style={{ padding: '10px 12px', color: '#94a3b8', whiteSpace: 'nowrap' }} title={formatRelativeTooltip(item.updatedAt)}>
                      {formatExactDate(item.updatedAt)}
                    </td>
                  )}
                  {columns.links && (
                    <td style={{ padding: '10px 10px' }}>
                      <a href={item.url} target="_blank" rel="noreferrer" title="Open in Store" style={{ color: '#94a3b8' }}><ExternalLink size={15} /></a>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : viewMode === 'grid' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
          {data.items.map((item) => (
            <a key={item.id} href={item.path || item.url} style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16, borderRadius: 14, background: '#1C252E', border: '1px solid rgba(148, 163, 184, 0.16)', textDecoration: 'none', color: '#f8fafc' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ position: 'relative', width: 48, height: 48, flexShrink: 0 }}>
                  <img src={item.icon} alt="" width={48} height={48} style={{ borderRadius: 11, objectFit: 'cover' }} />
                  <span style={{ position: 'absolute', right: -3, bottom: -3, fontSize: 9, fontWeight: 800, padding: '1px 4px', borderRadius: 4, background: item.store === 'ios' ? '#0ea5e9' : '#10b981', color: '#fff' }}>
                    {item.store === 'ios' ? 'iOS' : 'GP'}
                  </span>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>by {item.developer}</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                <div><span style={{ color: '#64748b' }}>Installs:</span> <strong style={{ color: '#34d399' }}>{item.installsText}</strong></div>
                <div><span style={{ color: '#64748b' }}>Score:</span> <strong style={{ color: '#fbbf24' }}>{item.score ? item.score.toFixed(2) : '—'}</strong></div>
                <div><span style={{ color: '#64748b' }}>Released:</span> <span>{formatExactDate(item.releasedAt, item.releasedRaw)}</span></div>
                <div><span style={{ color: '#64748b' }}>Category:</span> <span>{item.category}</span></div>
              </div>
            </a>
          ))}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 16 }}>
          {data.items.map((item) => (
            <a key={item.id} href={item.path || item.url} title={`${item.title} (${item.storeLabel})`} style={{ position: 'relative', display: 'block', aspectRatio: '1 / 1', borderRadius: 20, overflow: 'hidden', border: '1px solid rgba(148, 163, 184, 0.2)', background: '#1C252E' }}>
              <img src={item.icon} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <span style={{ position: 'absolute', right: 6, bottom: 6, fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 6, background: item.store === 'ios' ? '#0ea5e9' : '#10b981', color: '#fff' }}>
                {item.store === 'ios' ? 'iOS' : 'GP'}
              </span>
            </a>
          ))}
        </div>
      )}

      {/* Pagination + Summary Bar */}
      {!loading && (data.items || []).length > 0 && (
        <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {data.totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => handlePageChange(page - 1)}
                style={{ padding: '7px 14px', borderRadius: 8, background: '#1C252E', border: '1px solid rgba(148, 163, 184, 0.2)', color: page <= 1 ? '#475569' : '#f8fafc', cursor: page <= 1 ? 'default' : 'pointer' }}
              >
                Previous
              </button>
              <span style={{ fontSize: 13, color: '#94a3b8' }}>
                Page <strong style={{ color: '#f8fafc' }}>{page}</strong> of <strong style={{ color: '#f8fafc' }}>{data.totalPages}</strong> ({data.totalCount} total)
              </span>
              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => handlePageChange(page + 1)}
                style={{ padding: '7px 14px', borderRadius: 8, background: '#1C252E', border: '1px solid rgba(148, 163, 184, 0.2)', color: page >= data.totalPages ? '#475569' : '#f8fafc', cursor: page >= data.totalPages ? 'default' : 'pointer' }}
              >
                Next
              </button>
            </div>
          )}

          <div style={{ padding: '12px 16px', borderRadius: 12, background: '#1C252E', border: '1px solid rgba(148, 163, 184, 0.16)', display: 'flex', flexWrap: 'wrap', gap: 20, fontSize: 12, color: '#94a3b8' }}>
            <span>TOTAL MATCHED: <strong style={{ color: '#f8fafc' }}>{data.summary?.totalApps || 0} Apps</strong></span>
            <span>INSTALLS (GOOGLE PLAY): <strong style={{ color: '#34d399' }}>{formatCompact(data.summary?.totalInstalls)}</strong></span>
            <span>RATINGS: <strong style={{ color: '#e2e8f0' }}>{formatCompact(data.summary?.totalRatings)}</strong></span>
            <span>REVIEWS: <strong style={{ color: '#e2e8f0' }}>{formatCompact(data.summary?.totalReviews)}</strong></span>
            <span>PAID: <strong style={{ color: '#fbbf24' }}>{data.summary?.paidCount || 0}</strong></span>
          </div>
        </div>
      )}
    </div>
  );
}
