"use client";

import { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search as SearchIcon, Filter, SlidersHorizontal, Loader2, ChevronRight, X, TrendingUp, User, Globe, Hash, Calendar } from 'lucide-react';
import GameHoverCard from '@/components/GameHoverCard';
import styles from './Search.module.css';

function SearchContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQuery);
  
  // Advanced Filters
  const [minDownloads, setMinDownloads] = useState('');
  const [minRating, setMinRating] = useState('');
  const [minGrowth, setMinGrowth] = useState('');
  const [publisher, setPublisher] = useState('');
  const [developer, setDeveloper] = useState('');
  const [genre, setGenre] = useState('');
  const [country, setCountry] = useState('');
  const [minReleaseDate, setMinReleaseDate] = useState('');
  const [maxReleaseDate, setMaxReleaseDate] = useState('');
  const [minUpdateDate, setMinUpdateDate] = useState('');
  const [maxUpdateDate, setMaxUpdateDate] = useState('');
  const [minTrendScore, setMinTrendScore] = useState('');
  
  const [results, setResults] = useState([]);
  const [autocompleteResults, setAutocompleteResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  
  const autocompleteRef = useRef(null);

  useEffect(() => {
    if (initialQuery && !hasSearched) {
      handleSearch();
    }
  }, [initialQuery]);

  useEffect(() => {
    if (query.length < 2) {
      setAutocompleteResults([]);
      return;
    }
    const delayDebounce = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}&autocomplete=true`);
        const data = await res.json();
        setAutocompleteResults(data);
      } catch (err) {
        console.error('Autocomplete error:', err);
      }
    }, 200);

    return () => clearTimeout(delayDebounce);
  }, [query]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (autocompleteRef.current && !autocompleteRef.current.contains(event.target)) {
        setAutocompleteResults([]);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function handleSearch(e) {
    if (e) e.preventDefault();
    setAutocompleteResults([]); 
    setIsLoading(true);
    setHasSearched(true);

    try {
      const params = new URLSearchParams();
      if (query) params.append('q', query);
      if (minDownloads) params.append('minDownloads', minDownloads);
      if (minRating) params.append('minRating', minRating);
      if (minGrowth) params.append('minGrowth', minGrowth);
      if (publisher) params.append('publisher', publisher);
      if (developer) params.append('developer', developer);
      if (genre) params.append('genre', genre);
      if (country) params.append('country', country);
      if (minReleaseDate) params.append('minReleaseDate', minReleaseDate);
      if (maxReleaseDate) params.append('maxReleaseDate', maxReleaseDate);
      if (minUpdateDate) params.append('minUpdateDate', minUpdateDate);
      if (maxUpdateDate) params.append('maxUpdateDate', maxUpdateDate);
      if (minTrendScore) params.append('minTrendScore', minTrendScore);

      const res = await fetch(`/api/search?${params.toString()}`);
      const data = await res.json();
      setResults(data);
    } catch (error) {
      console.error('Search error:', error);
    }
    setIsLoading(false);
  }

  const formatNumber = (num) => {
    if (!num) return '0';
    const n = Number(num);
    if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toLocaleString();
  };

  const hasActiveFilters = () => {
    return minDownloads || minRating || minGrowth || publisher || developer || genre || country || minReleaseDate || maxReleaseDate || minUpdateDate || maxUpdateDate || minTrendScore;
  };

  const clearFilters = () => {
    setMinDownloads(''); setMinRating(''); setMinGrowth(''); setPublisher(''); setDeveloper(''); setGenre(''); setCountry(''); setMinReleaseDate(''); setMaxReleaseDate(''); setMinUpdateDate(''); setMaxUpdateDate(''); setMinTrendScore('');
  };

  return (
    <div className={styles.searchContainer}>
      <div className={styles.heroSection}>
        <div className={styles.heroOverlay}></div>
        <div className={styles.heroContent}>
          <h1 className={styles.heroTitle}>
            Advanced <span className={styles.heroTitleHighlight}>Deep Search</span>
          </h1>
          <p className={styles.heroSubtitle}>
            Layer multiple constraints simultaneously. Search exactly what you want across millions of data points instantly.
          </p>
        </div>
      </div>

      <div className={styles.mainContent}>
        <div className={styles.formCard}>
          <form onSubmit={handleSearch}>
            
            <div className={styles.searchBarWrapper} ref={autocompleteRef}>
              <div className={styles.searchInputWrapper}>
                <SearchIcon className={styles.searchIcon} size={24} />
                <input 
                  type="text" 
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Search globally by keyword..."
                  className={styles.searchInput}
                />
                
                {autocompleteResults.length > 0 && (
                  <div className={styles.autocompleteDropdown}>
                    {autocompleteResults.map((item, idx) => (
                      <div key={item.id + idx} className={styles.autocompleteItem}>
                        {item.type === 'Developer' ? (
                          <Link href={`/developer/${item.id}`} className={styles.autocompleteLink}>
                            <div className={styles.autocompleteIconDeveloper}>
                              <User size={20} />
                            </div>
                            <div>
                              <p className={styles.autocompleteTitle}>{item.title}</p>
                              <p className={styles.autocompleteTypeDeveloper}>Developer</p>
                            </div>
                          </Link>
                        ) : (
                          <Link href={`/app/${item.appId}`} className={styles.autocompleteLink}>
                            <img src={item.icon} alt="" className={styles.autocompleteIconGame} />
                            <div>
                              <p className={styles.autocompleteTitle}>{item.title}</p>
                              <p className={styles.autocompleteSubtitle}>{item.developer}</p>
                            </div>
                            <span className={styles.autocompleteBadge}>Game</span>
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button 
                type="submit" 
                disabled={isLoading}
                className={styles.searchSubmitBtn}
              >
                {isLoading ? <Loader2 className="animate-spin" /> : 'Search'}
              </button>
            </div>

            <div className={styles.filterControls}>
              <button 
                type="button" 
                onClick={() => setShowFilters(!showFilters)}
                className={styles.filterToggleBtn}
              >
                <SlidersHorizontal size={18} />
                {showFilters ? 'Hide Multi-Filters' : 'Expand Multi-Filters'}
              </button>
              {hasActiveFilters() && (
                <button 
                  type="button"
                  onClick={clearFilters}
                  className={styles.clearFiltersBtn}
                >
                  <X size={14} /> Clear All
                </button>
              )}
            </div>

            {showFilters && (
              <div className={styles.filtersPanel}>
                <div className={styles.filtersGrid}>
                  {/* Basic Identifiers */}
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <Hash size={14}/> AI Genre
                    </label>
                    <input type="text" value={genre} onChange={e => setGenre(e.target.value)} placeholder="Action, RPG..." className={styles.filterInput} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <User size={14}/> Developer
                    </label>
                    <input type="text" value={developer} onChange={e => setDeveloper(e.target.value)} placeholder="Supercell, Zynga..." className={styles.filterInput} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <User size={14}/> Publisher
                    </label>
                    <input type="text" value={publisher} onChange={e => setPublisher(e.target.value)} placeholder="Tencent..." className={styles.filterInput} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <Globe size={14}/> Country
                    </label>
                    <input type="text" value={country} onChange={e => setCountry(e.target.value)} placeholder="US, UK, BR..." className={styles.filterInput} />
                  </div>

                  {/* Quantitative Metrics */}
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <TrendingUp size={14}/> Min Downloads
                    </label>
                    <input type="number" value={minDownloads} onChange={e => setMinDownloads(e.target.value)} placeholder="e.g. 1000000" className={styles.filterInput} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <TrendingUp size={14}/> Min Rating
                    </label>
                    <input type="number" step="0.1" value={minRating} onChange={e => setMinRating(e.target.value)} placeholder="e.g. 4.0" className={styles.filterInput} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <TrendingUp size={14}/> Min Growth %
                    </label>
                    <input type="number" value={minGrowth} onChange={e => setMinGrowth(e.target.value)} placeholder="e.g. 5" className={styles.filterInput} />
                  </div>
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <TrendingUp size={14}/> Min Trend Score
                    </label>
                    <input type="number" value={minTrendScore} onChange={e => setMinTrendScore(e.target.value)} placeholder="e.g. 50" className={styles.filterInput} />
                  </div>
                </div>

                {/* Dates */}
                <div className={styles.dateFiltersContainer}>
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <Calendar size={14}/> Release Date Range
                    </label>
                    <div className={styles.dateInputGroup}>
                      <input type="date" value={minReleaseDate} onChange={e => setMinReleaseDate(e.target.value)} className={styles.filterInput} />
                      <span className={styles.dateTo}>to</span>
                      <input type="date" value={maxReleaseDate} onChange={e => setMaxReleaseDate(e.target.value)} className={styles.filterInput} />
                    </div>
                  </div>
                  <div className={styles.filterGroup}>
                    <label className={styles.filterLabel}>
                      <Calendar size={14}/> Update Date Range
                    </label>
                    <div className={styles.dateInputGroup}>
                      <input type="date" value={minUpdateDate} onChange={e => setMinUpdateDate(e.target.value)} className={styles.filterInput} />
                      <span className={styles.dateTo}>to</span>
                      <input type="date" value={maxUpdateDate} onChange={e => setMaxUpdateDate(e.target.value)} className={styles.filterInput} />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>

        {hasSearched && (
          <div className={styles.resultsSection}>
            <div className={styles.resultsHeader}>
              <h3 className={styles.resultsTitle}>
                {isLoading ? 'Executing Matrix...' : `${results.length} Matches Found`}
              </h3>
              {!isLoading && results.length === 100 && <span className={styles.resultsCapped}>Capped at top 100 results.</span>}
            </div>
            
            {isLoading ? (
              <div className={styles.loaderContainer}>
                <Loader2 size={48} className={styles.loaderIcon} />
              </div>
            ) : results.length > 0 ? (
              <div className={styles.gamesGrid}>
                {results.map((app) => (
                  <GameHoverCard game={app} key={app.id}>
                    <Link href={`/app/${app.appId}`} className={styles.gameCardLink}>
                      <div className={styles.gameCard}>
                        <div className={styles.gameCardHeader}>
                          <img src={app.icon} alt={app.title} className={styles.gameIcon} />
                          <div className={styles.gameInfo}>
                            <h4 className={styles.gameTitle} title={app.title}>{app.title}</h4>
                            <p className={styles.gameDeveloper}>{app.developer}</p>
                            <p className={styles.gamePublisher}>Pub: {app.publisher}</p>
                          </div>
                        </div>
                        
                        <div className={styles.metricsGrid}>
                          <div className={styles.metricBox}>
                            <p className={styles.metricLabel}>Installs</p>
                            <p className={`${styles.metricValue} ${styles.metricInstalls}`}>{formatNumber(app.installs)}</p>
                          </div>
                          <div className={styles.metricBox}>
                            <p className={styles.metricLabel}>Growth</p>
                            <p className={`${styles.metricValue} ${styles.metricGrowth}`}>+{app.growthPercentage?.toFixed(1) || 0}%</p>
                          </div>
                          <div className={styles.metricBox}>
                            <p className={styles.metricLabel}>Rating</p>
                            <p className={`${styles.metricValue} ${styles.metricRating}`}>★ {app.score?.toFixed(1) || 'N/A'}</p>
                          </div>
                          <div className={styles.metricBox}>
                            <p className={styles.metricLabel}>Trend</p>
                            <p className={`${styles.metricValue} ${styles.metricTrend}`}>{app.trendScore?.toFixed(0) || 0} TS</p>
                          </div>
                        </div>

                        <div className={styles.gameTags}>
                          {app.genre && <span className={styles.tagGenre}>{app.genre}</span>}
                          {app.releasedAt && <span className={styles.tagDate}>Rel: {new Date(app.releasedAt).getFullYear()}</span>}
                          {app.lastUpdated && <span className={styles.tagDate}>Upd: {new Date(app.lastUpdated).toLocaleDateString()}</span>}
                        </div>
                      </div>
                    </Link>
                  </GameHoverCard>
                ))}
              </div>
            ) : (
              <div className={styles.noResults}>
                <div className={styles.noResultsIcon}>
                  <SearchIcon size={32} color="#6b7280" />
                </div>
                <h3 className={styles.noResultsTitle}>No Matches Found</h3>
                <p className={styles.noResultsText}>Try adjusting your advanced filters or expanding your search query.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={
      <div className={styles.loaderContainer} style={{ minHeight: '100vh', backgroundColor: '#0a0a0f', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 className={styles.loaderIcon} size={48} />
      </div>
    }>
      <SearchContent />
    </Suspense>
  );
}
