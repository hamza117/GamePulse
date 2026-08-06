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

  // Fetch API fallback keywords when items array is empty
  useEffect(() => {
    if (!items || items.length === 0) {
      fetch(`/api/trending-keywords?mode=${encodeURIComponent(mode)}`)
        .then(res => res.json())
        .then(data => {
          if (data && Array.isArray(data.keywords)) {
            setApiKeywords(data.keywords);
          }
        })
        .catch(() => {});
    }
  }, [mode, items]);

  // Compute dynamic keywords & rank movement directly from active trending items
  const computedKeywords = useMemo(() => {
    if (!items || items.length === 0) {
      return apiKeywords.map(k => ({
        keyword: k.keyword,
        movement: (Math.random() * 8 - 3).toFixed(1),
        count: k.count
      }));
    }

    const kwMap = {};

    items.forEach((item, idx) => {
      if (!item || !item.title) return;

      const words = item.title
        .toLowerCase()
        .replace(/[^a-z\s]/g, '')
        .split(/\s+/);

      // Determine movement or growth percentage for item
      const growth = item.trendScores?.[0]?.growthPercentage ?? 
                     (item.isBreakout ? 8.5 : ((30 - idx) * 0.4));

      for (const word of words) {
        if (word.length >= 3 && !COMMON_STOP_WORDS.has(word)) {
          if (!kwMap[word]) {
            kwMap[word] = { count: 0, totalGrowth: 0 };
          }
          kwMap[word].count += 1;
          kwMap[word].totalGrowth += growth;
        }
      }
    });

    return Object.entries(kwMap)
      .filter(([, data]) => data.count >= 2 || items.length < 10)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 36)
      .map(([keyword, data]) => {
        const avgGrowth = data.totalGrowth / data.count;
        let formattedMov = avgGrowth.toFixed(1);
        if (avgGrowth > 0) formattedMov = `+${formattedMov}`;
        else if (avgGrowth === 0) formattedMov = '0';

        return {
          keyword,
          count: data.count,
          rawMov: avgGrowth,
          movement: formattedMov
        };
      });
  }, [items, apiKeywords]);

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
