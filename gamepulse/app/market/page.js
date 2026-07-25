'use client';
import { useState, useEffect } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { Globe, DollarSign, Download, Trophy } from 'lucide-react';
import AppCard from '@/components/AppCard';
import styles from './Market.module.css';

const COLORS = ['#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#ef4444'];

export default function MarketOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [category, setCategory] = useState('ALL');
  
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
            Analyze macro-trends, total revenue, and top publishers across entire categories in real-time.
          </p>
        </div>
      </header>

      <div className={styles.selectWrapper}>
        <div className={styles.modeToggle}>
          <button 
            className={`${styles.modeToggleBtn} ${category === 'ALL' ? styles.modeToggleBtnActive : ''}`} 
            onClick={() => setCategory('ALL')}
          >All</button>
          <button 
            className={`${styles.modeToggleBtn} ${category === 'GAME' ? styles.modeToggleBtnActive : ''}`} 
            onClick={() => setCategory('GAME')}
          >Games</button>
          <button 
            className={`${styles.modeToggleBtn} ${category === 'APPLICATION' ? styles.modeToggleBtnActive : ''}`} 
            onClick={() => setCategory('APPLICATION')}
          >Apps</button>
        </div>

        <select 
          value={category} 
          onChange={(e) => setCategory(e.target.value)}
          className={styles.categorySelect}
        >
          <option value="ALL">All Categories</option>
          <option disabled>─── Games ───</option>
          <option value="GAME">All Games</option>
          <option value="GAME_ACTION">Action</option>
          <option value="GAME_SIMULATION">Simulation</option>
          <option value="GAME_STRATEGY">Strategy</option>
          <option disabled>─── Apps ───</option>
          <option value="APPLICATION">All Apps</option>
          <option value="BUSINESS">Business</option>
          <option value="SOCIAL">Social</option>
          <option value="DATING">Dating</option>
        </select>
      </div>

      {loading && (
        <div className={styles.loadingState}>
          <div className="spinner" style={{ margin: '0 auto' }}></div>
        </div>
      )}
      
      {error && <div className={styles.errorState}>{error}</div>}

      {data && !loading && (
        <div className={styles.dashboard}>
          
          <div className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiIconWrapper}>
                <DollarSign size={32} color="var(--accent-emerald)" />
              </div>
              <div className={styles.kpiLabel}>Est. Monthly Revenue</div>
              <div className={styles.kpiValue}>${data.totalRevenue.toLocaleString()}</div>
            </div>
            
            <div className={styles.kpiCard}>
              <div className={styles.kpiIconWrapper}>
                <Download size={32} color="var(--accent-cyan)" />
              </div>
              <div className={styles.kpiLabel}>24h Downloads (Top 100)</div>
              <div className={styles.kpiValue}>{data.totalDownloads.toLocaleString()}</div>
            </div>
            
            <div className={styles.kpiCard}>
              <div className={styles.kpiIconWrapper}>
                <Trophy size={32} color="var(--accent-yellow)" />
              </div>
              <div className={styles.kpiLabel}>Dominant Publisher</div>
              <div className={styles.kpiValue} title={data.topPublishers[0]?.name || 'N/A'}>
                {data.topPublishers[0]?.name || 'N/A'}
              </div>
            </div>
          </div>

          <div className={styles.chartCard}>
            <h3 className={styles.chartTitle}>Revenue Market Share (Top Publishers)</h3>
            <div className={styles.chartContainer}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie 
                    data={data.topPublishers} 
                    dataKey="revenue" 
                    nameKey="name" 
                    cx="50%" 
                    cy="50%" 
                    outerRadius={140} 
                    innerRadius={80}
                    paddingAngle={2}
                    label
                  >
                    {data.topPublishers.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(val) => `$${val.toLocaleString()}`} 
                    contentStyle={{ background: 'var(--bg-panel)', border: '1px solid var(--border-subtle)', borderRadius: '12px' }} 
                  />
                  <Legend verticalAlign="bottom" height={36}/>
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <h3 className={styles.sectionTitle}>Top Apps in Category</h3>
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
