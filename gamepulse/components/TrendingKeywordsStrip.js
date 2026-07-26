'use client';

import { useState, useEffect, useRef } from 'react';
import { Flame } from 'lucide-react';
import styles from './TrendingKeywordsStrip.module.css';

export default function TrendingKeywordsStrip({ selectedKeyword, onSelectKeyword, mode = 'games' }) {
  const [keywords, setKeywords] = useState([]);
  const [loading, setLoading] = useState(true);
  const prevModeRef = useRef(null);

  useEffect(() => {
    // Clear keywords immediately on mode switch so stale pills don't linger
    if (prevModeRef.current !== null && prevModeRef.current !== mode) {
      setKeywords([]);
      // Also clear selected keyword when mode changes to avoid cross-mode filtering
      if (selectedKeyword) onSelectKeyword('');
    }
    prevModeRef.current = mode;

    setLoading(true);
    fetch(`/api/trending-keywords?mode=${encodeURIComponent(mode)}`)
      .then(res => res.json())
      .then(data => {
        setKeywords(data.keywords || []);
        setLoading(false);
      })
      .catch(() => {
        setKeywords([]);
        setLoading(false);
      });
  }, [mode]); // re-fetch whenever mode changes

  const handlePillClick = (kw) => {
    if (selectedKeyword === kw) {
      onSelectKeyword('');
    } else {
      onSelectKeyword(kw);
    }
  };

  const modeLabel = mode === 'apps' ? 'App' : mode === 'all' ? '' : 'Game';

  if (!loading && keywords.length === 0) return null;

  return (
    <div className={styles.container}>
      <div className={styles.headerLabel}>
        <Flame size={14} color="#f59e0b" />
        {modeLabel ? `Trending ${modeLabel} Keywords:` : 'Trending Keywords:'}
      </div>

      {loading ? (
        <span className={styles.changeText} style={{ opacity: 0.5, fontSize: '12px', padding: '4px 8px' }}>
          Loading…
        </span>
      ) : (
        keywords.map((item) => {
          const isSelected = selectedKeyword === item.keyword;
          return (
            <button
              key={item.keyword}
              onClick={() => handlePillClick(item.keyword)}
              className={`${styles.pill} ${styles.pillNeutral} ${isSelected ? styles.pillActive : ''}`}
              title={`Filter by "${item.keyword}" (appears in ${item.count} ${modeLabel.toLowerCase() || ''} titles)`}
            >
              <span>{item.keyword}</span>
              <span className={styles.changeText}>{item.count}</span>
            </button>
          );
        })
      )}
    </div>
  );
}
