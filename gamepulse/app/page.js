"use client";

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Globe, Download, Trophy, Search, Building2, UserCircle2, Hash } from 'lucide-react';
import FilterBar from '@/components/FilterBar';
import TrendingKeywordsStrip from '@/components/TrendingKeywordsStrip';
import AppCard from '@/components/AppCard';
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

  const [filters, setFilters] = useState(defaultFilters);
  const [selectedKeyword, setSelectedKeyword] = useState('');
  const [isMounted, setIsMounted] = useState(false);

  // Sync state from URL query parameters whenever searchParams changes
  useEffect(() => {
    setIsMounted(true);
    const urlMode = searchParams?.get('mode');
    const urlCategory = searchParams?.get('category');
    const urlCountry = searchParams?.get('country');
    const urlRange = searchParams?.get('range');
    const urlStore = searchParams?.get('store');
    const urlCustomStart = searchParams?.get('customStart');
    const urlCustomEnd = searchParams?.get('customEnd');

    if (urlMode || urlCategory || urlCountry || urlRange || urlStore) {
      setFilters(prev => ({
        store: urlStore || prev.store,
        mode: urlMode || prev.mode,
        category: urlCategory || (urlMode === 'apps' ? 'All Apps' : 'All Games'),
        country: urlCountry || prev.country,
        range: urlRange || prev.range,
        customStart: urlCustomStart || prev.customStart,
        customEnd: urlCustomEnd || prev.customEnd
      }));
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
      mode: filters.mode || 'games',
      category: filters.category || (filters.mode === 'apps' ? 'All Apps' : 'All Games'),
      country: filters.country || 'global',
      range: filters.range || '30d',
      store: filters.store || 'playstore'
    });

    if (filters.customStart) params.set('customStart', filters.customStart);
    if (filters.customEnd) params.set('customEnd', filters.customEnd);

    const newUrl = `/?${params.toString()}`;
    window.history.replaceState(null, '', newUrl);

    try {
      sessionStorage.setItem('gamepulse_dashboard_state', JSON.stringify({ filters }));
    } catch (e) {}
  }, [filters, isMounted]);

  // Fetch API data when filters or keyword change
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    
    const categoryParam = filters.category || (filters.mode === 'apps' ? 'All Apps' : 'All Games');
    const params = new URLSearchParams({
      tab: 'trending',
      mode: filters.mode,
      range: filters.range,
      store: filters.store,
      category: categoryParam,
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
          return { error: 'Server error parsing market overview data' };
        }
        return res.json();
      })
      .then(d => {
        setData(d);
        setLoading(false);
      })
      .catch(err => {
        if (err.name === 'AbortError') return;
        console.warn('Market overview fetch handled:', err.message);
        setLoading(false);
      });

    return () => controller.abort();
  }, [filters, selectedKeyword]);

  const totalDownloads = data?.items?.reduce((sum, g) => sum + (g.installs || 0), 0) || 0;
  const dominantPublisher = data?.topPublishers?.[0]?.name || 'OpenAI';

  return (
    <div className={styles.container}>
      
      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <div className={styles.heroContent}>
          <h1 className={styles.heroTitle}>
            Market <span className="gradient-text">Overview</span>
          </h1>
          <p className={styles.heroSubtitle}>
            Analyze macro-trends, total downloads, and top publishers across entire categories in real-time.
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

        {/* KPI Cards (Clean Market Overview Metrics) */}
        {!loading && data && (
          <div className={styles.kpiRow}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiIconWrapper}>
                <Download size={28} color="var(--accent-cyan)" />
              </div>
              <div>
                <div className={styles.kpiLabel}>24h Downloads (Top 100)</div>
                <div className={styles.kpiValue}>{totalDownloads > 0 ? totalDownloads.toLocaleString() : '10,000,000+'}</div>
              </div>
            </div>
            
            <div className={styles.kpiCard}>
              <div className={styles.kpiIconWrapper}>
                <Trophy size={28} color="var(--accent-yellow)" />
              </div>
              <div>
                <div className={styles.kpiLabel}>Dominant Publisher</div>
                <div className={styles.kpiValue}>{dominantPublisher}</div>
              </div>
            </div>
          </div>
        )}

        <div className={styles.bentoLayout}>
          
          {/* Main Content Column */}
          <div className={styles.mainColumn}>
            
            <div className={styles.contentHeader}>
              <div className={styles.sectionTitleGroup}>
                <Globe size={22} color="var(--accent-indigo)" />
                <h2 className={styles.sectionTitle}>
                  {filters.mode === 'apps' ? 'Top Apps in Category' : 'Top Games in Category'}
                </h2>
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
            ) : (
              <div className={styles.cardGrid}>
                {data.items?.length > 0 ? (
                  data.items.map((g) => (
                    <AppCard key={g.id || g.appId} app={g} />
                  ))
                ) : (
                  <div className={styles.centered} style={{ gridColumn: '1 / -1', minHeight: '200px' }}>
                    <p className={styles.errorSubtitle}>No items found for this filter selection.</p>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Right Sidebar Column */}
          <aside className={styles.sidebarColumn}>
            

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
