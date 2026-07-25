'use client';

import { useState } from 'react';
import { Flame } from 'lucide-react';
import styles from './TrendingKeywordsStrip.module.css';

export const TRENDING_KEYWORDS_DATA = [
  { keyword: 'puzzle', change: -2.5, type: 'neutral', icon: '─' },
  { keyword: 'block', change: -0.2, type: 'neutral', icon: '─' },
  { keyword: 'color', change: -0.8, type: 'neutral', icon: '─' },
  { keyword: 'sort', change: -10.4, type: 'down', icon: '▼' },
  { keyword: 'blast', change: -3.1, type: 'down', icon: '▼' },
  { keyword: 'merge', change: -1.3, type: 'neutral', icon: '─' },
  { keyword: 'word', change: -14.0, type: 'down', icon: '▼' },
  { keyword: 'solitaire', change: +0.7, type: 'neutral', icon: '─' },
  { keyword: 'match', change: +5.8, type: 'up', icon: '▲' },
  { keyword: 'coin', change: +3.6, type: 'up', icon: '▲' },
  { keyword: 'master', change: -0.6, type: 'neutral', icon: '─' },
  { keyword: 'escape', change: +8.0, type: 'up', icon: '▲' },
  { keyword: 'mahjong', change: +1.8, type: 'neutral', icon: '─' },
  { keyword: 'soccer', change: +7.7, type: 'up', icon: '▲' },
  { keyword: 'magic', change: -1.8, type: 'neutral', icon: '─' },
  { keyword: 'tiles', change: +8.0, type: 'up', icon: '▲' },
  { keyword: 'battle', change: -4.3, type: 'down', icon: '▼' },
  { keyword: 'war', change: -3.0, type: 'down', icon: '▼' },
  { keyword: 'search', change: -9.7, type: 'down', icon: '▼' },
  { keyword: 'talking', change: +12.3, type: 'up', icon: '▲' },
  { keyword: 'brain', change: +1.3, type: 'neutral', icon: '─' },
  { keyword: 'royal', change: +8.0, type: 'up', icon: '▲' },
  { keyword: 'mobile', change: +2.3, type: 'neutral', icon: '─' },
  { keyword: 'piano', change: +8.3, type: 'up', icon: '▲' },
  { keyword: 'craft', change: +3.7, type: 'up', icon: '▲' },
  { keyword: 'clash', change: +13.3, type: 'up', icon: '▲' },
  { keyword: 'perfect', change: -2.3, type: 'neutral', icon: '─' },
  { keyword: 'out', change: +6.5, type: 'up', icon: '▲' },
  { keyword: 'number', change: +2.7, type: 'neutral', icon: '─' },
  { keyword: 'card', change: +9.0, type: 'up', icon: '▲' },
  { keyword: 'pok', change: +7.3, type: 'up', icon: '▲' },
  { keyword: 'mon', change: +7.3, type: 'up', icon: '▲' },
  { keyword: 'crush', change: -1.0, type: 'neutral', icon: '─' },
  { keyword: 'hidden', change: +11.0, type: 'up', icon: '▲' },
  { keyword: 'asmr', change: -13.0, type: 'down', icon: '▼' },
  { keyword: 'adventure', change: +3.3, type: 'up', icon: '▲' },
  { keyword: 'ball', change: +15.3, type: 'up', icon: '▲' },
  { keyword: 'music', change: +7.3, type: 'up', icon: '▲' },
  { keyword: 'survival', change: +6.5, type: 'up', icon: '▲' },
  { keyword: 'sniper', change: -19.5, type: 'down', icon: '▼' }
];

export default function TrendingKeywordsStrip({ selectedKeyword, onSelectKeyword }) {
  const handlePillClick = (kw) => {
    if (selectedKeyword === kw) {
      onSelectKeyword(''); // Clear filter if already selected
    } else {
      onSelectKeyword(kw);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.headerLabel}>
        <Flame size={14} color="#f59e0b" /> Daily Trending Keywords:
      </div>

      {TRENDING_KEYWORDS_DATA.map((item) => {
        const isSelected = selectedKeyword === item.keyword;
        let pillStyleClass = styles.pillNeutral;
        if (item.type === 'up') pillStyleClass = styles.pillUp;
        if (item.type === 'down') pillStyleClass = styles.pillDown;

        const formattedChange = item.change > 0 ? `+${item.change}` : `${item.change}`;

        return (
          <button
            key={item.keyword}
            onClick={() => handlePillClick(item.keyword)}
            className={`${styles.pill} ${pillStyleClass} ${isSelected ? styles.pillActive : ''}`}
            title={`Filter by keyword "${item.keyword}" (Daily change: ${formattedChange}%)`}
          >
            <span className={styles.icon}>{item.icon}</span>
            <span>{item.keyword}</span>
            <span className={styles.changeText}>{formattedChange}</span>
          </button>
        );
      })}
    </div>
  );
}
