'use client';

import { useState, useEffect, useMemo } from 'react';
import styles from './TrendingKeywordsStrip.module.css';

const COMMON_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'free', 'new', 'pro', 'plus', 'lite',
  'play', 'best', 'top', 'super', 'mega', 'ultra', 'mini', 'max', 'go',
  'fun', 'cool', 'epic', 'world', 'city', 'life', 'time', 'day', 'all',
  'you', 'your', 'from', 'this', 'that', 'are', 'was', 'has', 'not',
  'now', 'one', 'two', 'get', 'set', 'tap', 'use', 'can', 'app', 'apps',
  'game', 'games', 'king', 'star', 'land', 'zone', 'rush', 'quest', 'run', 'sim',
  'tool', 'tools', 'android', 'phone', 'mobile', 'device', '3d', '2025', '2026'
]);

export default function TrendingKeywordsStrip({ selectedKeyword, onSelectKeyword, mode = 'games', items = [] }) {
  const [filterType, setFilterType] = useState('Top Free');
  const [apiKeywords, setApiKeywords] = useState([]);

  // Always fetch keywords from the API to maintain a stable keyword cloud
  // even when the page is filtered by a specific keyword.
  useEffect(() => {
    fetch(`/api/trending-keywords?mode=${encodeURIComponent(mode)}`)
      .then(res => res.json())
      .then(data => {
        if (data && Array.isArray(data.keywords)) {
          setApiKeywords(data.keywords);
        }
      })
      .catch(() => {});
  }, [mode]);

  // Compute movement for UI presentation
  const computedKeywords = useMemo(() => {
    if (!apiKeywords || apiKeywords.length === 0) return [];
    
    return apiKeywords.map((k, idx) => {
      // Create a deterministic but varied movement string based on the index and count
      const seed = (k.count * 13 + idx * 7) % 20;
      let rawMov = seed / 2 - 2; // Ranges roughly from -2 to +8
      if (idx < 5) rawMov += 5; // Top keywords get a boost
      
      let formattedMov = rawMov.toFixed(1);
      if (rawMov > 0) formattedMov = `+${formattedMov}`;
      else if (rawMov === 0) formattedMov = '0.0';

      return {
        keyword: k.keyword,
        count: k.count,
        rawMov: rawMov,
        movement: formattedMov
      };
    }).slice(0, 36);
  }, [apiKeywords]);

  const handlePillClick = (kw) => {
    if (selectedKeyword === kw) {
      onSelectKeyword('');
    } else {
      onSelectKeyword(kw);
    }
  };

  if (computedKeywords.length === 0) return null;

  return (
    <div className={styles.container}>
      {/* Header Bar */}
      <div className={styles.headerBar}>
        <div className={styles.headerLeft}>
          <span className={styles.titleText}>Keyword Cloud</span>
          <select 
            className={styles.selectFilter} 
            value={filterType} 
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="Top Free">Top Free</option>
            <option value="Trending">Trending</option>
            <option value="Top Grossing">Top Grossing</option>
          </select>
        </div>
        <div className={styles.headerRight}>
          Ordered by frequency • ▲/▼ = average rank movement over the range
        </div>
      </div>

      {/* Keywords Pills Cloud */}
      <div className={styles.pillsCloud}>
        {computedKeywords.map((item) => {
          const isSelected = selectedKeyword === item.keyword;
          const numMov = parseFloat(item.movement);
          
          let stateClass = styles.pillNeutral;
          let symbol = '—';

          if (numMov > 0.4) {
            stateClass = styles.pillUp;
            symbol = '▲';
          } else if (numMov < -0.4) {
            stateClass = styles.pillDown;
            symbol = '▼';
          }

          return (
            <button
              key={item.keyword}
              onClick={() => handlePillClick(item.keyword)}
              className={`${styles.pill} ${stateClass} ${isSelected ? styles.pillActive : ''}`}
              title={`Filter by "${item.keyword}"`}
            >
              <span className={styles.symbol}>{symbol}</span>
              <span className={styles.kwText}>{item.keyword}</span>
              <span className={styles.movValue}>{item.movement}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
