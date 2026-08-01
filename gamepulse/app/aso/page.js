'use client';

import { useState, useEffect } from 'react';
import { Target, Key, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import styles from './ASO.module.css';

export default function ASOPage() {
  const [appIdInput, setAppIdInput] = useState('com.kiloo.subwaysurf');
  const [asoData, setAsoData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAsoData = (targetId) => {
    setLoading(true);
    setError('');
    setAsoData(null);
    fetch(`/api/aso?appId=${encodeURIComponent(targetId)}`)
      .then(async res => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return { error: 'Failed to fetch ASO intelligence (server returned an error)' };
        }
        return res.json();
      })
      .then(data => {
        if (data.error) setError(data.error);
        else setAsoData(data);
        setLoading(false);
      })
      .catch(() => {
        setError('Failed to fetch ASO intelligence. Please check the package name and try again.');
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

      {/* Navigation Sub-Tabs */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 32 }}>
        <a href="/aso" style={{
          padding: '10px 24px', borderRadius: 100, fontWeight: 700, fontSize: '0.92rem',
          background: 'linear-gradient(135deg, #a855f7, #6366f1)', color: '#fff', boxShadow: '0 4px 14px rgba(168, 85, 247, 0.3)'
        }}>
          ASO Intelligence
        </a>
        <a href="/aso/audit" style={{
          padding: '10px 24px', borderRadius: 100, fontWeight: 700, fontSize: '0.92rem',
          background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)', transition: 'all 0.2s'
        }}>
          ✨ AI ASO Audit
        </a>
      </div>

      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <h1 className={styles.title}>
          <Target size={36} color="#a855f7" />
          ASO & Keyword <span className="gradient-text">Intelligence</span>
        </h1>
        <p className={styles.subtitle}>
          Analyze App Store Optimization scores, extract organic keywords, estimate search volumes, and track ranking positions for any Google Play app.
        </p>
      </header>

      {/* Search Bar */}
      <div className={styles.searchSection}>
        <form onSubmit={handleSearch} className={styles.searchForm}>
          <input
            type="text"
            placeholder="Enter Play Store package ID (e.g., com.roblox.client)..."
            value={appIdInput}
            onChange={(e) => setAppIdInput(e.target.value)}
            className={styles.searchInput}
          />
          <button type="submit" disabled={loading} className={styles.searchBtn}>
            {loading ? 'Analyzing...' : 'Analyze ASO'}
          </button>
        </form>
      </div>

      {/* Loading State */}
      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
          <div className="spinner"></div>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div style={{ color: '#ef4444', textAlign: 'center', marginBottom: '24px', fontWeight: 'bold', padding: '20px', background: 'rgba(239,68,68,0.08)', borderRadius: '12px', border: '1px solid rgba(239,68,68,0.2)' }}>
          {error}
        </div>
      )}

      {/* Results */}
      {asoData && !loading && (
        <div>

          {/* App Info Header */}
          {asoData.app && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px', padding: '16px 20px', background: 'rgba(18,22,34,0.5)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px' }}>
              {asoData.app.icon && <img src={asoData.app.icon} alt="" style={{ width: 52, height: 52, borderRadius: 12 }} />}
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.1rem', color: '#fff' }}>{asoData.app.title}</div>
                <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>{asoData.app.developer} Â· {asoData.app.genre}</div>
              </div>
              {asoData.app.score && (
                <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
                  <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#f59e0b' }}>â˜… {asoData.app.score.toFixed(1)}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Rating</div>
                </div>
              )}
            </div>
          )}

          {/* Score Card */}
          <div className={styles.scoreCard}>
            <div className={styles.scoreMeter}>
              {asoData.asoScore}
            </div>
            <div className={styles.scoreInfo}>
              <h2 className={styles.scoreTitle}>
                ASO Optimization Score
              </h2>
              <p className={styles.scoreDesc}>
                Evaluated title length, promotional video assets, screenshot density, rating, and search indexer coverage for organic store discovery.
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

            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Keyword</th>
                    <th>Frequency</th>
                    <th>Est. Monthly Volume</th>
                    <th>Difficulty (1â€“100)</th>
                    <th>Est. Rank</th>
                  </tr>
                </thead>
                <tbody>
                  {asoData.keywords.map((kw, kIdx) => (
                    <tr key={kIdx}>
                      <td style={{ fontWeight: 'bold', color: '#a5b4fc' }}>{kw.keyword}</td>
                      <td>{kw.frequency}Ã—</td>
                      <td style={{ color: '#10b981', fontWeight: 'bold' }}>{kw.estVolume?.toLocaleString() ?? 'â€”'}</td>
                      <td>
                        <span style={{
                          background: kw.difficulty >= 70 ? 'rgba(239,68,68,0.15)' : kw.difficulty >= 40 ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)',
                          color: kw.difficulty >= 70 ? '#ef4444' : kw.difficulty >= 40 ? '#f59e0b' : '#10b981',
                          padding: '2px 8px', borderRadius: 6, fontWeight: 700, fontSize: '0.85rem'
                        }}>
                          {kw.difficulty ?? 'â€”'}/100
                        </span>
                      </td>
                      <td style={{ color: '#38bdf8', fontWeight: 'bold' }}>#{kw.estRank ?? 'â€”'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
