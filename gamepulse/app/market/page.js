'use client';
import { useState, useEffect } from 'react';
import { Globe, Download, Trophy } from 'lucide-react';
import AppCard from '@/components/AppCard';
import styles from './Market.module.css';

export default function MarketOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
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
