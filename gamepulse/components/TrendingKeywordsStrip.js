'use client';

import { useState, useEffect } from 'react';
import { Flame } from 'lucide-react';
import styles from './TrendingKeywordsStrip.module.css';

export default function TrendingKeywordsStrip({ selectedKeyword, onSelectKeyword }) {
  const [keywords, setKeywords] = useState([]);

  useEffect(() => {
    fetch('/api/trending-keywords')
      .then(res => res.json())
      .then(data => setKeywords(data.keywords || []))
      .catch(() => setKeywords([]));
  }, []);

  const handlePillClick = (kw) => {
    if (selectedKeyword === kw) {
      onSelectKeyword('');
    } else {
      onSelectKeyword(kw);
    }
  };

  if (keywords.length === 0) return null;

  return (
    <div className={styles.container}>
      <div className={styles.headerLabel}>
        <Flame size={14} color="#f59e0b" /> Trending Keywords:
      </div>

      {keywords.map((item) => {
        const isSelected = selectedKeyword === item.keyword;

        return (
          <button
            key={item.keyword}
            onClick={() => handlePillClick(item.keyword)}
            className={`${styles.pill} ${styles.pillNeutral} ${isSelected ? styles.pillActive : ''}`}
            title={`Filter by "${item.keyword}" (${item.count} games)`}
          >
            <span>{item.keyword}</span>
            <span className={styles.changeText}>{item.count}</span>
          </button>
        );
      })}
    </div>
  );
}
