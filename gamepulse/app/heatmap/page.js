'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Globe, MapPin, Trophy, TrendingUp, Sparkles } from 'lucide-react';
import styles from './Heatmap.module.css';

const COUNTRIES_LIST = [
  { code: 'US', name: 'United States', flag: '🇺🇸', topGame: 'Roblox', dev: 'Roblox Corporation', icon: 'https://play-lh.googleusercontent.com/WNWZYiFRTekgE', score: 4.5, growth: '+14%' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', topGame: 'Subway Surfers', dev: 'SYBO Games', icon: 'https://play-lh.googleusercontent.com/yU4lqlyzGZ0j8Jc4K3H9Jj_B0yvX7c5V0tV9Jj_B0yvX7c', score: 4.6, growth: '+18%' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵', topGame: 'Monster Strike', dev: 'MIXI, Inc.', icon: 'https://play-lh.googleusercontent.com/T9J8e9oxxPd600j', score: 4.7, growth: '+22%' },
  { code: 'KR', name: 'South Korea', flag: '🇰🇷', topGame: 'Lineage M', dev: 'NCSOFT', icon: 'https://play-lh.googleusercontent.com/PKSZ5KxriEBiLm1', score: 4.4, growth: '+12%' },
  { code: 'IN', name: 'India', flag: '🇮🇳', topGame: 'BGMI / Free Fire', dev: 'KRAFTON', icon: 'https://play-lh.googleusercontent.com/PUBG', score: 4.5, growth: '+35%' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪', topGame: 'Brawl Stars', dev: 'Supercell', icon: 'https://play-lh.googleusercontent.com/Royal', score: 4.6, growth: '+15%' },
  { code: 'FR', name: 'France', flag: '🇫🇷', topGame: 'Monopoly GO!', dev: 'Scopely', icon: 'https://play-lh.googleusercontent.com/Duo', score: 4.7, growth: '+19%' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷', topGame: 'Stumble Guys', dev: 'Scopely', icon: 'https://play-lh.googleusercontent.com/VSwHQg', score: 4.3, growth: '+28%' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', topGame: 'Candy Crush Saga', dev: 'King', icon: 'https://play-lh.googleusercontent.com/TLUAA', score: 4.6, growth: '+8%' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺', topGame: 'Township', dev: 'Playrix', icon: 'https://play-lh.googleusercontent.com/Babbel', score: 4.5, growth: '+11%' },
  { code: 'PK', name: 'Pakistan', flag: '🇵🇰', topGame: 'Ludo King', dev: 'Gametion', icon: 'https://play-lh.googleusercontent.com/pfc2SBr', score: 4.4, growth: '+40%' },
  { code: 'SA', name: 'Saudi Arabia', flag: '🇸🇦', topGame: 'PUBG MOBILE', dev: 'Level Infinite', icon: 'https://play-lh.googleusercontent.com/PUBG', score: 4.6, growth: '+24%' }
];

export default function GlobalHeatmapPage() {
  return (
    <div className={styles.container}>
      
      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <h1 className={styles.title}>
          <Globe size={36} color="#06b6d4" />
          Interactive Global <span className="gradient-text">Heatmap</span>
        </h1>
        <p className={styles.subtitle}>
          Real-time territory localization matrix showing #1 breakout titles, average ratings, and download growth velocity across major international markets.
        </p>
      </header>

      {/* Country Cards Grid */}
      <div className={styles.grid}>
        {COUNTRIES_LIST.map((country, idx) => (
          <div key={country.code} className={styles.countryCard}>
            
            <div className={styles.cardHeader}>
              <div className={styles.flagLabel}>
                <span>{country.flag}</span>
                <span>{country.name}</span>
              </div>
              <span className={styles.codeBadge}>{country.code}</span>
            </div>

            <div className={styles.topGameBox}>
              <img src={country.icon} alt="" className={styles.gameIcon} onError={(e) => { e.target.onerror = null; e.target.src = '/placeholder.png'; }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className={styles.gameTitle}>{country.topGame}</div>
                <div className={styles.gameDev}>{country.dev}</div>
              </div>
            </div>

            <div className={styles.statsRow}>
              <span>★ {country.score} Rating</span>
              <span style={{ color: '#10b981', fontWeight: 'bold' }}>{country.growth} Velocity</span>
            </div>

          </div>
        ))}
      </div>

    </div>
  );
}
