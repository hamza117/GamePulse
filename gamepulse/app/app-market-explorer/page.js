'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Search, RotateCw, SlidersHorizontal, Download, Columns3,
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

function formatMoney(num) {
  const n = Number(num || 0);
  if (n <= 0) return '—';
  if (n >= 1_000_000_000) return '$' + (n / 1_000_000_000).toFixed(1) + 'b';
  if (n >= 1_000_000) return '$' + (n / 1_000_000).toFixed(1) + 'm';
  if (n >= 1_000) return '$' + (n / 1_000).toFixed(1) + 'k';
  return '$' + n.toLocaleString();
}

function formatRelativeDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const diffMs = Date.now() - d.getTime();
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}

const DEFAULT_COLUMNS = {
  rank: true,
  installs: true,
  dailyInstalls: true,
  lMonthInstalls: true,
  lMonthRevenue: true,
  rating: true,
  reviews: true,
  category: true,
  price: true,
  status: true,
  released: true,
  updated: true,
  links: true,
};

const COLUMN_LABELS = [
  ['rank', '#'],
  ['installs', 'Installs'],
  ['dailyInstalls', 'Daily Installs'],
  ['lMonthInstalls', 'L.Month Installs'],
  ['lMonthRevenue', 'L.Month Revenue'],
  ['rating', 'Rating'],
  ['reviews', 'Reviews'],
  ['category', 'Category'],
  ['price', 'Price'],
  ['status', 'Status'],
  ['released', 'Released'],
  ['updated', 'Updated'],
  ['links', 'Links'],
];

const FILTER_DEFS = [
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
  const [keyword, setKeyword] = useState('');
  const [searchIn, setSearchIn] = useState('title');
  const [sortBy, setSortBy] = useState('released');
  const [sortDir, setSortDir] = useState('desc');
  const [viewMode, setViewMode] = useState('table'); // table | grid | gallery
  const [columns, setColumns] = useState(DEFAULT_COLUMNS);

  // Active filter values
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
  const [data, setData] = useState({ items: [], categories: [], contentRatings: [], summary: {}, totalCount: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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

  const fetchData = useCallback((forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);

    const params = new URLSearchParams({
      store,
      keyword,
      searchIn,
      sortBy,
      sortDir,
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
      limit: '100',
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
  }, [store, keyword, searchIn, sortBy, sortDir, price, category, iap, ads, contentRating, minRating, maxRating, minReviews, maxReviews, minInstalls, maxInstalls]);

  useEffect(() => {
    fetchData(false);
  }, [store, sortBy, sortDir, price, category, iap, ads, contentRating]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchData(false);
  };

  const handleExportCsv = () => {
    const rows = data.items || [];
    if (rows.length === 0) return;
    const headers = ['#', 'Store', 'App Name', 'App ID', 'Publisher', 'Installs', 'Daily Installs', 'L.Month Installs', 'L.Month Revenue', 'Rating', 'Reviews', 'Category', 'Price', 'Status', 'Released', 'Updated', 'URL'];
    const csvLines = [
      headers.join(','),
      ...rows.map((r, i) => [
        i + 1,
        r.storeLabel,
        `"${String(r.title || '').replace(/"/g, '""')}"`,
        r.appId,
        `"${String(r.developer || '').replace(/"/g, '""')}"`,
        r.installs,
        r.dailyInstalls,
        r.lMonthInstalls,
        r.lMonthRevenue,
        r.score ? r.score.toFixed(2) : 0,
        r.reviews,
        `"${String(r.category || '').replace(/"/g, '""')}"`,
        r.priceText,
        r.status,
        r.releasedAt || '',
        r.updatedAt || '',
        r.url,
      ].join(',')),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gamepulse-explorer-${store}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const storeBreadcrumb = store === 'ios' ? 'App Store' : store === 'android' ? 'Google Play' : 'All Stores';
  const summaryLabel = store === 'ios' ? 'Subtitle' : store === 'android' ? 'Summary' : 'Subtitle / Summary';

  const activeChips = [];
  if (price !== 'all') activeChips.push({ key: 'price', label: `Price: ${price}`, clear: () => setPrice('all') });
  if (category !== 'all') activeChips.push({ key: 'category', label: `Category: ${category}`, clear: () => setCategory('all') });
  if (iap !== 'all') activeChips.push({ key: 'iap', label: `IAP: ${iap}`, clear: () => setIap('all') });
  if (ads !== 'all') activeChips.push({ key: 'ads', label: `Ads: ${ads}`, clear: () => setAds('all') });
  if (contentRating !== 'all') activeChips.push({ key: 'contentRating', label: `Rating: ${contentRating}`, clear: () => setContentRating('all') });
  if (minRating || maxRating) activeChips.push({ key: 'ratingRange', label: `Score: ${minRating || '0'}–${maxRating || '5'}`, clear: () => { setMinRating(''); setMaxRating(''); } });
  if (minReviews || maxReviews) activeChips.push({ key: 'reviewRange', label: `Reviews: ${minReviews || '0'}–${maxReviews || '∞'}`, clear: () => { setMinReviews(''); setMaxReviews(''); } });
  if (minInstalls || maxInstalls) activeChips.push({ key: 'installRange', label: `Installs: ${minInstalls || '0'}–${maxInstalls || '∞'}`, clear: () => { setMinInstalls(''); setMaxInstalls(''); } });

  return (
    <div style={{ maxWidth: 1380, margin: '0 auto', padding: '24px 24px 80px', color: '#f8fafc' }}>
      {/* Header & Breadcrumb */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: '0 0 6px' }}>App Market Explorer</h1>
          <div style={{ fontSize: 13, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Link href="/" style={{ color: '#94a3b8', textDecoration: 'none' }}>Home</Link>
            <span>•</span>
            <span>{storeBreadcrumb}</span>
            <span>•</span>
            <span style={{ color: '#e2e8f0' }}>App Market Explorer</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchData(true)}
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
          gridTemplateColumns: '160px 1fr 165px 180px 40px auto',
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
            style={{
              background: '#1C252E',
              color: '#f8fafc',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: 9,
              padding: '9px 10px',
              fontSize: 13,
            }}
          >
            <option value="all">All Stores</option>
            <option value="ios">App Store</option>
            <option value="android">Google Play</option>
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#94a3b8' }}>
          <span>Search Keyword</span>
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="e.g. ai chat, puzzle, tycoon"
            style={{
              background: '#1C252E',
              color: '#f8fafc',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: 9,
              padding: '9px 12px',
              fontSize: 13,
              outline: 'none',
            }}
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#94a3b8' }}>
          <span>Search In</span>
          <select
            value={searchIn}
            onChange={(e) => setSearchIn(e.target.value)}
            style={{
              background: '#1C252E',
              color: '#f8fafc',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: 9,
              padding: '9px 10px',
              fontSize: 13,
            }}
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
            style={{
              background: '#1C252E',
              color: '#f8fafc',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: 9,
              padding: '9px 10px',
              fontSize: 13,
            }}
          >
            <option value="released">Release Date</option>
            <option value="updated">Last Updated</option>
            <option value="ratings">Rating Count</option>
            <option value="installs">Total Installs</option>
            <option value="dailyInstalls">Daily Installs</option>
            <option value="lMonthInstalls">Last Month Installs</option>
            <option value="lMonthRevenue">Last Month Revenue</option>
            <option value="reviews">Review Count</option>
            <option value="publisher">Publisher</option>
          </select>
        </label>

        <button
          type="button"
          onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
          title={sortDir === 'desc' ? 'Descending' : 'Ascending'}
          style={{
            height: 38,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#1C252E',
            border: '1px solid rgba(148, 163, 184, 0.25)',
            borderRadius: 9,
            color: '#e2e8f0',
            cursor: 'pointer',
          }}
        >
          {sortDir === 'desc' ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
        </button>

        <button
          type="submit"
          style={{
            height: 38,
            padding: '0 18px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
            color: '#fff',
            border: 'none',
            borderRadius: 9,
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Search size={14} /> Search
        </button>
      </form>

      {/* Filter Bar & Table Toolbar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {/* Add Filter Popover */}
          <div ref={filterRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowFilterMenu((s) => !s)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 12px',
                borderRadius: 9,
                background: '#1C252E',
                border: '1px solid rgba(139, 92, 246, 0.45)',
                color: '#f8fafc',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Plus size={14} color="#a855f7" /> Add Filter ({FILTER_DEFS.length})
            </button>

            {showFilterMenu && (
              <div
                style={{
                  position: 'absolute',
                  top: '110%',
                  left: 0,
                  width: 300,
                  zIndex: 50,
                  background: '#1C252E',
                  border: '1px solid rgba(148, 163, 184, 0.25)',
                  borderRadius: 12,
                  padding: 12,
                  boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
                }}
              >
                <input
                  type="text"
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                  placeholder="Search filters..."
                  style={{
                    width: '100%',
                    background: '#141A21',
                    color: '#f8fafc',
                    border: '1px solid rgba(148, 163, 184, 0.2)',
                    borderRadius: 8,
                    padding: '7px 10px',
                    fontSize: 12,
                    marginBottom: 8,
                    outline: 'none',
                  }}
                />
                <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {FILTER_DEFS.filter((f) => f.label.toLowerCase().includes(filterSearch.toLowerCase())).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => {
                        setActiveFilterPanel(f.key);
                        setShowFilterMenu(false);
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'transparent',
                        border: 'none',
                        color: '#f8fafc',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{f.label}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{f.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Active Filter Chips */}
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 10px',
                borderRadius: 999,
                background: 'rgba(139, 92, 246, 0.16)',
                border: '1px solid rgba(139, 92, 246, 0.4)',
                color: '#e9d5ff',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {chip.label}
              <button
                type="button"
                onClick={chip.clear}
                style={{ background: 'none', border: 'none', color: '#e9d5ff', cursor: 'pointer', padding: 0, display: 'flex' }}
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>

        {/* Right Toolbar: View Mode + Export CSV + Columns */}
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
                  title={`${v.label} view`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '5px 10px',
                    borderRadius: 7,
                    border: 'none',
                    background: active ? 'rgba(139, 92, 246, 0.25)' : 'transparent',
                    color: active ? '#f8fafc' : '#94a3b8',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Icon size={14} /> {v.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 12px',
              borderRadius: 9,
              background: '#1C252E',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              color: '#e2e8f0',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Download size={14} /> Export CSV
          </button>

          {viewMode === 'table' && (
            <div ref={colRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setShowColumnsMenu((s) => !s)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 12px',
                  borderRadius: 9,
                  background: '#1C252E',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  color: '#e2e8f0',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Columns3 size={14} /> Columns
              </button>

              {showColumnsMenu && (
                <div
                  style={{
                    position: 'absolute',
                    top: '110%',
                    right: 0,
                    width: 220,
                    zIndex: 50,
                    background: '#1C252E',
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                    borderRadius: 12,
                    padding: 12,
                    boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  {COLUMN_LABELS.map(([key, label]) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(columns[key])}
                        onChange={() => setColumns((prev) => ({ ...prev, [key]: !prev[key] }))}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Filter Config Panel when a filter is picked from Add Filter */}
      {activeFilterPanel && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 12,
            padding: '12px 16px',
            borderRadius: 12,
            background: '#1C252E',
            border: '1px solid rgba(139, 92, 246, 0.4)',
            marginBottom: 14,
            fontSize: 13,
          }}
        >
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
              <button type="button" onClick={() => fetchData(false)} style={{ padding: '5px 12px', borderRadius: 7, background: '#8b5cf6', color: '#fff', border: 'none', cursor: 'pointer' }}>Apply</button>
            </>
          )}
          {activeFilterPanel === 'reviewRange' && (
            <>
              <span>Reviews:</span>
              <input type="number" placeholder="Min" value={minReviews} onChange={(e) => setMinReviews(e.target.value)} style={{ width: 100, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <input type="number" placeholder="Max" value={maxReviews} onChange={(e) => setMaxReviews(e.target.value)} style={{ width: 100, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <button type="button" onClick={() => fetchData(false)} style={{ padding: '5px 12px', borderRadius: 7, background: '#8b5cf6', color: '#fff', border: 'none', cursor: 'pointer' }}>Apply</button>
            </>
          )}
          {activeFilterPanel === 'installRange' && (
            <>
              <span>Installs:</span>
              <input type="number" placeholder="Min" value={minInstalls} onChange={(e) => setMinInstalls(e.target.value)} style={{ width: 110, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <input type="number" placeholder="Max" value={maxInstalls} onChange={(e) => setMaxInstalls(e.target.value)} style={{ width: 110, background: '#141A21', color: '#fff', border: '1px solid #334155', borderRadius: 7, padding: '5px 8px' }} />
              <button type="button" onClick={() => fetchData(false)} style={{ padding: '5px 12px', borderRadius: 7, background: '#8b5cf6', color: '#fff', border: 'none', cursor: 'pointer' }}>Apply</button>
            </>
          )}
          <button type="button" onClick={() => setActiveFilterPanel(null)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
            Close
          </button>
        </div>
      )}

      {/* Results Body */}
      {loading ? (
        <BrandedLoader label="Fetching live App Store & Google Play market data..." />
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
                {columns.installs && <th style={{ padding: '12px 12px' }}>Installs</th>}
                {columns.dailyInstalls && <th style={{ padding: '12px 12px' }}>Daily Installs</th>}
                {columns.lMonthInstalls && <th style={{ padding: '12px 12px' }}>L.Month Installs</th>}
                {columns.lMonthRevenue && <th style={{ padding: '12px 12px' }}>L.Month Revenue</th>}
                {columns.rating && <th style={{ padding: '12px 12px' }}>Rating</th>}
                {columns.reviews && <th style={{ padding: '12px 12px' }}>Reviews</th>}
                {columns.category && <th style={{ padding: '12px 12px' }}>Category</th>}
                {columns.price && <th style={{ padding: '12px 12px' }}>Price</th>}
                {columns.status && <th style={{ padding: '12px 12px' }}>Status</th>}
                {columns.released && <th style={{ padding: '12px 12px' }}>Released</th>}
                {columns.updated && <th style={{ padding: '12px 12px' }}>Updated</th>}
                {columns.links && <th style={{ padding: '12px 10px' }}></th>}
              </tr>
            </thead>
            <tbody>
              {data.items.map((item, idx) => (
                <tr key={item.id} style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.08)' }}>
                  {columns.rank && <td style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700 }}>{idx + 1}</td>}
                  <td style={{ padding: '10px 8px' }}>
                    <div style={{ position: 'relative', width: 38, height: 38 }}>
                      <img src={item.icon} alt="" width={38} height={38} style={{ borderRadius: 9, objectFit: 'cover' }} />
                      <span
                        title={item.storeLabel}
                        style={{
                          position: 'absolute',
                          right: -3,
                          bottom: -3,
                          fontSize: 9,
                          fontWeight: 800,
                          padding: '1px 4px',
                          borderRadius: 4,
                          background: item.store === 'ios' ? '#0ea5e9' : '#10b981',
                          color: '#fff',
                        }}
                      >
                        {item.store === 'ios' ? 'iOS' : 'GP'}
                      </span>
                    </div>
                  </td>
                  <td style={{ padding: '10px 12px', maxWidth: 240 }}>
                    <div style={{ fontWeight: 600, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.developer}
                    </div>
                  </td>
                  {columns.installs && <td style={{ padding: '10px 12px', color: '#34d399', fontWeight: 600 }}>{formatCompact(item.installs)}</td>}
                  {columns.dailyInstalls && <td style={{ padding: '10px 12px', color: '#38bdf8' }}>{formatCompact(item.dailyInstalls)}</td>}
                  {columns.lMonthInstalls && <td style={{ padding: '10px 12px', color: '#cbd5e1' }}>{formatCompact(item.lMonthInstalls)}</td>}
                  {columns.lMonthRevenue && <td style={{ padding: '10px 12px', color: '#fbbf24', fontWeight: 600 }}>{formatMoney(item.lMonthRevenue)}</td>}
                  {columns.rating && <td style={{ padding: '10px 12px', color: '#fbbf24' }}>{item.score ? item.score.toFixed(1) : '0'}</td>}
                  {columns.reviews && <td style={{ padding: '10px 12px', color: '#cbd5e1' }}>{formatCompact(item.reviews)}</td>}
                  {columns.category && <td style={{ padding: '10px 12px', color: '#cbd5e1' }}>{item.category}</td>}
                  {columns.price && <td style={{ padding: '10px 12px', color: item.free ? '#34d399' : '#fbbf24' }}>{item.priceText}</td>}
                  {columns.status && (
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11, background: 'rgba(16, 185, 129, 0.14)', color: '#34d399', fontWeight: 600 }}>
                        {item.status}
                      </span>
                    </td>
                  )}
                  {columns.released && <td style={{ padding: '10px 12px', color: '#94a3b8', whiteSpace: 'nowrap' }}>{formatRelativeDate(item.releasedAt)}</td>}
                  {columns.updated && <td style={{ padding: '10px 12px', color: '#94a3b8', whiteSpace: 'nowrap' }}>{formatRelativeDate(item.updatedAt)}</td>}
                  {columns.links && (
                    <td style={{ padding: '10px 10px' }}>
                      <a href={item.url} target="_blank" rel="noreferrer" title="Open in Store" style={{ color: '#94a3b8' }}>
                        <ExternalLink size={15} />
                      </a>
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
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                padding: 16,
                borderRadius: 14,
                background: '#1C252E',
                border: '1px solid rgba(148, 163, 184, 0.16)',
                textDecoration: 'none',
                color: '#f8fafc',
              }}
            >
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
                <div><span style={{ color: '#64748b' }}>Installs:</span> <strong style={{ color: '#34d399' }}>{formatCompact(item.installs)}</strong></div>
                <div><span style={{ color: '#64748b' }}>Daily:</span> <strong style={{ color: '#38bdf8' }}>{formatCompact(item.dailyInstalls)}</strong></div>
                <div><span style={{ color: '#64748b' }}>Age:</span> <span>{formatRelativeDate(item.releasedAt)}</span></div>
                <div><span style={{ color: '#64748b' }}>Category:</span> <span>{item.category}</span></div>
              </div>
            </a>
          ))}
        </div>
      ) : (
        /* Gallery (Icon-only Grid) */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 16 }}>
          {data.items.map((item) => (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              title={`${item.title} (${item.storeLabel})`}
              style={{
                position: 'relative',
                display: 'block',
                aspectRatio: '1 / 1',
                borderRadius: 20,
                overflow: 'hidden',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                background: '#1C252E',
              }}
            >
              <img src={item.icon} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <span
                style={{
                  position: 'absolute',
                  right: 6,
                  bottom: 6,
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '2px 6px',
                  borderRadius: 6,
                  background: item.store === 'ios' ? '#0ea5e9' : '#10b981',
                  color: '#fff',
                }}
              >
                {item.store === 'ios' ? 'iOS' : 'GP'}
              </span>
            </a>
          ))}
        </div>
      )}

      {/* Summary Bar */}
      {!loading && (data.items || []).length > 0 && (
        <div
          style={{
            marginTop: 16,
            padding: '12px 16px',
            borderRadius: 12,
            background: '#1C252E',
            border: '1px solid rgba(148, 163, 184, 0.16)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 20,
            fontSize: 12,
            color: '#94a3b8',
          }}
        >
          <span>TOTAL: <strong style={{ color: '#f8fafc' }}>{data.summary?.totalApps || 0} Apps</strong></span>
          <span>INSTALLS: <strong style={{ color: '#34d399' }}>{formatCompact(data.summary?.totalInstalls)}</strong></span>
          <span>DAILY INSTALLS: <strong style={{ color: '#38bdf8' }}>{formatCompact(data.summary?.totalDailyInstalls)}</strong></span>
          <span>L.MONTH INSTALLS: <strong style={{ color: '#e2e8f0' }}>{formatCompact(data.summary?.totalLMonthInstalls)}</strong></span>
          <span>L.MONTH REVENUE: <strong style={{ color: '#fbbf24' }}>{formatMoney(data.summary?.totalLMonthRevenue)}</strong></span>
          <span>RATING COUNT: <strong style={{ color: '#e2e8f0' }}>{formatCompact(data.summary?.totalRatings)}</strong></span>
          <span>REVIEWS: <strong style={{ color: '#e2e8f0' }}>{formatCompact(data.summary?.totalReviews)}</strong></span>
          <span>PAID: <strong style={{ color: '#fbbf24' }}>{data.summary?.paidCount || 0}</strong></span>
        </div>
      )}
    </div>
  );
}
