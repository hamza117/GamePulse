"use strict";
"use client";

import { useState, useRef, useEffect } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import styles from './FilterBar.module.css';

const GAME_CATEGORIES = [
  "All Games", "Action", "Adventure", "Arcade", "Board", "Card", 
  "Casual", "Educational", "Hypercasual", "Music", "Puzzle", "Racing", 
  "Roblox Style", "Role Playing", "Simulation", "Sports", "Strategy", "Trivia", "Word"
];

const APP_CATEGORIES = [
  "All Apps", "Art & Design", "Auto & Vehicles", "Beauty", "Books & Reference",
  "Business", "Comics", "Communication", "Education", "Entertainment", "Events",
  "Finance", "Food & Drink", "Health & Fitness", "House & Home", "Lifestyle",
  "Maps & Navigation", "Medical", "Music & Audio", "News & Magazines", "Parenting",
  "Personalization", "Photography", "Productivity", "Shopping", "Social", "Sports",
  "Tools", "Travel & Local", "Video Players & Editors", "Weather"
];

const ALL_CATEGORIES = [
  "All", "Action", "Adventure", "Arcade", "Art & Design", "Auto & Vehicles", "Beauty",
  "Board", "Books & Reference", "Business", "Card", "Casual", "Comics", "Communication",
  "Education", "Educational", "Entertainment", "Events", "Finance", "Food & Drink",
  "Health & Fitness", "House & Home", "Hypercasual", "Lifestyle", "Maps & Navigation",
  "Medical", "Music", "Music & Audio", "News & Magazines", "Parenting", "Personalization",
  "Photography", "Productivity", "Puzzle", "Racing", "Roblox Style", "Role Playing", "Shopping",
  "Simulation", "Social", "Sports", "Strategy", "Tools", "Travel & Local", "Trivia",
  "Video Players & Editors", "Weather", "Word"
];

const COUNTRIES = [
  { code: 'global', name: 'Global' },
  { code: 'pk', name: 'Pakistan' },
  { code: 'us', name: 'United States' },
  { code: 'gb', name: 'United Kingdom' },
  { code: 'de', name: 'Germany' },
  { code: 'jp', name: 'Japan' },
  { code: 'br', name: 'Brazil' },
  { code: 'in', name: 'India' },
  { code: 'ae', name: 'United Arab Emirates' },
  { code: 'sa', name: 'Saudi Arabia' },
  { code: 'eg', name: 'Egypt' },
  { code: 'tr', name: 'Turkey' },
  { code: 'vn', name: 'Vietnam' },
  { code: 'kr', name: 'South Korea' },
  { code: 'fr', name: 'France' },
  { code: 'ca', name: 'Canada' },
  { code: 'au', name: 'Australia' },
  { code: 'sg', name: 'Singapore' },
  { code: 'my', name: 'Malaysia' },
  { code: 'mx', name: 'Mexico' },
  { code: 'es', name: 'Spain' },
  { code: 'it', name: 'Italy' },
  { code: 'id', name: 'Indonesia' },
  { code: 'th', name: 'Thailand' },
  { code: 'ph', name: 'Philippines' },
  { code: 'nl', name: 'Netherlands' },
  { code: 'pl', name: 'Poland' },
  { code: 'se', name: 'Sweden' },
  { code: 'no', name: 'Norway' },
  { code: 'dk', name: 'Denmark' },
  { code: 'fi', name: 'Finland' },
  { code: 'ch', name: 'Switzerland' },
  { code: 'at', name: 'Austria' },
  { code: 'be', name: 'Belgium' },
  { code: 'pt', name: 'Portugal' },
  { code: 'ng', name: 'Nigeria' },
  { code: 'za', name: 'South Africa' },
  { code: 'ar', name: 'Argentina' },
  { code: 'co', name: 'Colombia' },
  { code: 'tw', name: 'Taiwan' },
  { code: 'hk', name: 'Hong Kong' }
];

export default function FilterBar({ onApply, totalItems = 0, initialFilters }) {
  const [store, setStore] = useState(initialFilters?.store || 'playstore');
  const [mode, setMode] = useState(initialFilters?.mode || 'games');
  const [category, setCategory] = useState(initialFilters?.category || 'All Games');
  const [country, setCountry] = useState(initialFilters?.country || 'global');
  const [range, setRange] = useState(initialFilters?.range || '30d');
  
  // Custom range
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Dropdown states
  const [openDropdown, setOpenDropdown] = useState(null);
  const filterBarRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (filterBarRef.current && !filterBarRef.current.contains(event.target)) {
        setOpenDropdown(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Auto-apply: fire onApply whenever any filter value changes
  const applyFilters = (overrides = {}) => {
    setOpenDropdown(null);
    const newFilters = {
      store,
      mode,
      category,
      country,
      range,
      customStart,
      customEnd,
      ...overrides
    };
    onApply(newFilters);
  };

  const handleApply = () => {
    applyFilters();
  };

  const handleModeSelect = (newMode) => {
    setMode(newMode);
    const newCategory = newMode === 'games' ? 'All Games' : newMode === 'apps' ? 'All Apps' : 'All';
    setCategory(newCategory);
    setOpenDropdown(null);
    applyFilters({ mode: newMode, category: newCategory });
  };

  const handleCategorySelect = (newCategory) => {
    setCategory(newCategory);
    setOpenDropdown(null);
    applyFilters({ category: newCategory });
  };

  const DEFAULTS = { store: 'playstore', mode: 'games', category: 'All Games', country: 'global', range: '30d' };

  const isFiltersModified = store !== DEFAULTS.store || mode !== DEFAULTS.mode || category !== DEFAULTS.category || country !== DEFAULTS.country || range !== DEFAULTS.range;

  const handleReset = () => {
    setStore(DEFAULTS.store);
    setMode(DEFAULTS.mode);
    setCategory(DEFAULTS.category);
    setCountry(DEFAULTS.country);
    setRange(DEFAULTS.range);
    setCustomStart('');
    setCustomEnd('');
    setOpenDropdown(null);
    onApply({ ...DEFAULTS, customStart: '', customEnd: '' });
  };

  const getRangeLabel = () => {
    switch(range) {
      case '1d': return 'Yesterday';
      case '7d': return 'Last 7 days';
      case '30d': return 'Last 30 days';
      case 'this_month': return 'This month';
      case 'last_month': return 'Last month';
      case 'all': return 'All Time';
      case 'custom': return 'Custom';
      default: return 'Date Range';
    }
  };

  const getCountryName = (code) => {
    return COUNTRIES.find(c => c.code === code)?.name || 'United States';
  };

  return (
    <div className={styles.filterBarContainer} ref={filterBarRef}>
      <span className={styles.filtersLabel}>FILTERS</span>
      
      {/* Store Dropdown */}
      <div className={styles.dropdownContainer}>
        <button 
          className={styles.dropdownTrigger}
          onClick={() => setOpenDropdown(openDropdown === 'store' ? null : 'store')}
        >
          <span className={styles.iconStore}>
            {/* Play store icon SVG simplified */}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{marginRight: '6px'}}>
              <path d="M4 3.5L20 12L4 20.5V3.5Z" fill="#34A853" />
              <path d="M4 3.5L12 12L4 20.5" fill="#4285F4" />
              <path d="M4 3.5L20 12L12 12" fill="#FBBC04" />
              <path d="M4 20.5L20 12L12 12" fill="#EA4335" />
            </svg>
          </span>
          Google Play
          <ChevronDown className={styles.chevron} />
        </button>
      </div>

      {/* Mode Dropdown */}
      <div className={styles.dropdownContainer}>
        <button 
          className={`${styles.dropdownTrigger} ${openDropdown === 'mode' ? styles.dropdownTriggerActive : ''}`}
          onClick={() => setOpenDropdown(openDropdown === 'mode' ? null : 'mode')}
        >
          {mode === 'games' ? 'Games' : mode === 'apps' ? 'Apps' : 'All'}
          <ChevronDown className={styles.chevron} />
        </button>
        {openDropdown === 'mode' && (
          <div className={styles.dropdownMenu}>
            <button className={`${styles.menuItem} ${mode === 'games' ? styles.menuItemActive : ''}`} onClick={() => handleModeSelect('games')}>Games</button>
            <button className={`${styles.menuItem} ${mode === 'apps' ? styles.menuItemActive : ''}`} onClick={() => handleModeSelect('apps')}>Apps</button>
            <button className={`${styles.menuItem} ${mode === 'all' ? styles.menuItemActive : ''}`} onClick={() => handleModeSelect('all')}>All</button>
          </div>
        )}
      </div>

      {/* Category Dropdown */}
      <div className={styles.dropdownContainer}>
        <button 
          className={`${styles.dropdownTrigger} ${openDropdown === 'category' ? styles.dropdownTriggerActive : ''}`}
          onClick={() => setOpenDropdown(openDropdown === 'category' ? null : 'category')}
        >
          {category}
          <ChevronDown className={styles.chevron} />
        </button>
        {openDropdown === 'category' && (
          <div className={styles.dropdownMenu}>
            {(mode === 'apps' ? APP_CATEGORIES : GAME_CATEGORIES).map(cat => (
              <button 
                key={cat} 
                className={`${styles.menuItem} ${category === cat ? styles.menuItemActive : ''}`}
                onClick={() => handleCategorySelect(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Country Dropdown */}
      <div className={styles.dropdownContainer}>
        <button 
          className={`${styles.dropdownTrigger} ${openDropdown === 'country' ? styles.dropdownTriggerActive : ''}`}
          onClick={() => setOpenDropdown(openDropdown === 'country' ? null : 'country')}
        >
          <span className={styles.countryCode}>{country}</span> {getCountryName(country)}
          <ChevronDown className={styles.chevron} />
        </button>
        {openDropdown === 'country' && (
          <div className={styles.dropdownMenu} style={{minWidth: '220px'}}>
            {COUNTRIES.map(c => (
              <button 
                key={c.code} 
                className={`${styles.menuItem} ${country === c.code ? styles.menuItemActive : ''}`}
                onClick={() => { setCountry(c.code); setOpenDropdown(null); }}
              >
                <span className={styles.countryCode}>{c.code}</span> {c.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Date Navigation */}
      <div className={styles.dateNavBtns}>
        <button className={styles.dateNavBtn}><ChevronLeft size={16} /></button>
        
        {/* Date Range Dropdown */}
        <div className={styles.dropdownContainer}>
          <button 
            className={`${styles.dropdownTrigger} ${openDropdown === 'date' ? styles.dropdownTriggerActive : ''}`}
            onClick={() => setOpenDropdown(openDropdown === 'date' ? null : 'date')}
            style={{ borderRadius: '4px' }}
          >
            {getRangeLabel()}
            <ChevronDown className={styles.chevron} />
          </button>
          {openDropdown === 'date' && (
            <div className={styles.dateRangePicker}>
              <div className={styles.dateSectionTitle}>QUICK RANGES</div>
              <div className={styles.quickRanges}>
                <button className={`${styles.quickRangeBtn} ${range === '1d' ? styles.quickRangeBtnActive : ''}`} onClick={() => setRange('1d')}>Yesterday</button>
                <button className={`${styles.quickRangeBtn} ${range === '7d' ? styles.quickRangeBtnActive : ''}`} onClick={() => setRange('7d')}>Last 7 days</button>
                <button className={`${styles.quickRangeBtn} ${range === '30d' ? styles.quickRangeBtnActive : ''}`} onClick={() => setRange('30d')}>Last 30 days</button>
                <button className={`${styles.quickRangeBtn} ${range === 'this_month' ? styles.quickRangeBtnActive : ''}`} onClick={() => setRange('this_month')}>This month</button>
                <button className={`${styles.quickRangeBtn} ${range === 'last_month' ? styles.quickRangeBtnActive : ''}`} onClick={() => setRange('last_month')}>Last month</button>
                <button className={`${styles.quickRangeBtn} ${range === 'all' ? styles.quickRangeBtnActive : ''}`} onClick={() => setRange('all')}>All Time</button>
              </div>

              <div className={styles.dateSectionTitle}>CUSTOM RANGE</div>
              <div className={styles.customRangeInputs}>
                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>Start</label>
                  <input 
                    type="date" 
                    className={styles.dateInput} 
                    value={customStart}
                    onChange={(e) => { setCustomStart(e.target.value); setRange('custom'); }}
                  />
                </div>
                <div className={styles.inputGroup}>
                  <label className={styles.inputLabel}>End</label>
                  <input 
                    type="date" 
                    className={styles.dateInput} 
                    value={customEnd}
                    onChange={(e) => { setCustomEnd(e.target.value); setRange('custom'); }}
                  />
                </div>
              </div>

              <div className={styles.dateActions}>
                <button className={styles.btnText} onClick={() => { setRange('30d'); setCustomStart(''); setCustomEnd(''); }}>Clear</button>
                <button className={styles.btnSecondary} onClick={() => setOpenDropdown(null)}>Close</button>
                <button className={styles.btnPrimary} onClick={() => { setOpenDropdown(null); handleApply(); }}>Apply</button>
              </div>
            </div>
          )}
        </div>
        
        <button className={styles.dateNavBtn}><ChevronRight size={16} /></button>
      </div>

      <div className={styles.spacer}></div>
      
      <span className={styles.showingText}>Showing {totalItems} items for {country.toUpperCase()}</span>
      <button 
        className={`${styles.resetButton} ${!isFiltersModified ? styles.resetButtonDisabled : ''}`} 
        onClick={handleReset} 
        title="Reset all filters"
      >
        <RotateCcw size={14} /> RESET
      </button>
      <button className={styles.applyButton} onClick={handleApply}>APPLY</button>
    </div>
  );
}
