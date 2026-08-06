'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, Download, Trophy, Search } from 'lucide-react';
import AppCard from '@/components/AppCard';
import styles from './Market.module.css';

export default function MarketOverview() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  
  const [category, setCategory] = useState('GAME');
  
  useEffect(() => {
    fetchMarketData();
  }, [category]);

  const fetchMarketData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/market?category=${category}&collection=TOP_FREE`);
      if (!res.ok) throw new Error('Failed to fetch market data');
      const d = await res.json();
      setData(d);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  return (
    <div className={styles.container}>
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <div className={styles.heroContent}>
          <h1 className={styles.heroTitle}>
            <Globe size={48} color="var(--accent-indigo)" /> Market Overview
          </h1>
          <p className={styles.heroSubtitle}>
            Analyze macro-trends, total downloads, and top publishers across entire categories in real-time.
          </p>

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
        </div>
      </header>

      <div className={styles.selectWrapper}>
        <div className={styles.modeToggle}>
          <button 
            className={`${styles.modeToggleBtn} ${category === 'GAME' ? styles.modeToggleBtnActive : ''}`} 
            onClick={() => setCategory('GAME')}
          >Games</button>
          <button 
            className={`${styles.modeToggleBtn} ${category === 'APPLICATION' ? styles.modeToggleBtnActive : ''}`} 
            onClick={() => setCategory('APPLICATION')}
          >Apps</button>
        </div>
      </div>

      {loading && (
        <div className={styles.loadingState}>
          <div className="spinner" style={{ margin: '0 auto' }}></div>
        </div>
      )}
      
      {error && <div className={styles.errorState}>{error}</div>}

      {data && !loading && (
        <div className={styles.dashboard}>
          <div>
            <h3 className={styles.sectionTitle}>
              {category === 'GAME' ? 'Top Games in Category' : 'Top Apps in Category'}
            </h3>
            <div className={styles.gamesGrid}>
              {data.apps.map(app => (
                <AppCard key={app.appId} app={app} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
