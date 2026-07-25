'use client';

import { useState, useEffect } from 'react';
import { Target, Search, Key, CheckCircle2, AlertTriangle, XCircle, TrendingUp, BarChart, Award } from 'lucide-react';
import styles from './ASO.module.css';

export default function ASOPage() {
  const [appIdInput, setAppIdInput] = useState('com.kiloo.subwaysurf');
  const [asoData, setAsoData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAsoData = (targetId) => {
    setLoading(true);
    setError('');
    fetch(`/api/aso?appId=${encodeURIComponent(targetId)}`)
      .then(async res => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return { error: 'Failed to fetch ASO intelligence (server returned HTML/error)' };
        }
        return res.json();
      })
      .then(data => {
        if (data.error) setError(data.error);
        else setAsoData(data);
        setLoading(false);
      })
      .catch(err => {
        setError('Failed to fetch ASO intelligence');
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchAsoData('com.kiloo.subwaysurf');
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (appIdInput.trim()) {
      fetchAsoData(appIdInput.trim());
    }
  };

  return (
    <div className={styles.container}>
      
      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <h1 className={styles.title}>
          <Target size={36} color="#a855f7" />
          ASO & Keyword <span className="gradient-text">Intelligence</span>
        </h1>
        <p className={styles.subtitle}>
          Analyze App Store Optimization (ASO) metadata scores, extract organic keywords, estimate search volumes, and track ranking positions.
        </p>
      </header>

      {/* Search Bar */}
      <div className={styles.searchSection}>
        <form onSubmit={handleSearch} className={styles.searchForm}>
          <input 
            type="text" 
            placeholder="Enter Play Store package name (e.g., com.roblox.client)..."
            value={appIdInput}
            onChange={(e) => setAppIdInput(e.target.value)}
            className={styles.searchInput}
          />
          <button type="submit" disabled={loading} className={styles.searchBtn}>
            {loading ? 'Analyzing...' : 'Analyze ASO'}
          </button>
        </form>
      </div>

      {error && (
        <div style={{ color: '#ef4444', textAlign: 'center', marginBottom: '24px', fontWeight: 'bold' }}>
          {error}
        </div>
      )}

      {asoData && (
        <div>
          
          {/* Score Card */}
          <div className={styles.scoreCard}>
            <div className={styles.scoreMeter}>
              {asoData.asoScore}
            </div>
            <div className={styles.scoreInfo}>
              <h2 className={styles.scoreTitle}>
                ASO Optimization Score - {asoData.app?.title}
              </h2>
              <p className={styles.scoreDesc}>
                Evaluated title length, promotional video assets, screenshot density, and search indexer coverage for organic store discovery.
              </p>
            </div>
          </div>

          {/* Audit Checks */}
          <div className={styles.checksGrid}>
            {asoData.checks.map((check, cIdx) => (
              <div key={cIdx} className={styles.checkRow}>
                {check.type === 'success' && <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0 }} />}
                {check.type === 'warning' && <AlertTriangle size={18} color="#f59e0b" style={{ flexShrink: 0 }} />}
                {check.type === 'error' && <XCircle size={18} color="#ef4444" style={{ flexShrink: 0 }} />}
                <span>{check.text}</span>
              </div>
            ))}
          </div>

          {/* Keywords Table */}
          <div className={styles.keywordsCard}>
            <h3 className={styles.tableTitle}>
              <Key size={20} color="#a855f7" /> Organic Keywords & Estimated Search Ranking
            </h3>

            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Keyword</th>
                  <th>Frequency in Listing</th>
                  <th>Est. Monthly Volume</th>
                  <th>Difficulty (1-100)</th>
                  <th>Estimated Rank</th>
                </tr>
              </thead>
              <tbody>
                {asoData.keywords.map((kw, kIdx) => (
                  <tr key={kIdx}>
                    <td style={{ fontWeight: 'bold', color: '#a5b4fc' }}>{kw.keyword}</td>
                    <td>{kw.frequency}x</td>
                    <td style={{ color: '#10b981', fontWeight: 'bold' }}>{kw.estVolume.toLocaleString()}</td>
                    <td>{kw.difficulty}/100</td>
                    <td style={{ color: '#38bdf8', fontWeight: 'bold' }}>#{kw.estRank}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </div>
      )}

    </div>
  );
}
