'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Gamepad2, TrendingUp, Layers, Star, Sparkles } from 'lucide-react';
import styles from './Genres.module.css';

export default function GenreTaxonomyPage() {
  const [genres, setGenres] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/genres')
      .then(async res => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          return { genres: [] };
        }
        return res.json();
      })
      .then(data => {
        setGenres(data.genres || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className={styles.container}>
      
      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <h1 className={styles.title}>
          <Gamepad2 size={36} color="#ec4899" />
          Sub-Genre Taxonomy <span className="gradient-text">Matrix</span>
        </h1>
        <p className={styles.subtitle}>
          Granular categorisation tracking market share, growth velocity, average user ratings, and breakout category leaders.
        </p>
      </header>

      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center' }}>
          <div className="spinner" style={{ margin: '0 auto' }}></div>
        </div>
      ) : (
        <div className={styles.grid}>
          {genres.map(genre => (
            <div key={genre.id} className={styles.card}>
              
              <div className={styles.cardTitle}>
                <span>{genre.name}</span>
                <span className={styles.velocityBadge}>
                  <TrendingUp size={12} style={{ display: 'inline', marginRight: '4px' }} />
                  {genre.marketVelocity}
                </span>
              </div>

              {genre.topGame && (
                <Link href={`/app/${genre.topGame.appId}`} className={styles.topGameBox}>
                  <img src={genre.topGame.icon} alt="" className={styles.gameIcon} onError={(e) => { e.target.onerror = null; e.target.src = '/placeholder.png'; }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.72rem', color: '#ec4899', fontWeight: 'bold', textTransform: 'uppercase' }}>
                      Category Leader
                    </div>
                    <div className={styles.gameTitle}>{genre.topGame.title}</div>
                    <div className={styles.gameDev}>{genre.topGame.developer}</div>
                  </div>
                </Link>
              )}

              <div className={styles.metaRow}>
                <span>★ {genre.avgRating} Avg Rating</span>
                <span style={{ color: '#a5b4fc', fontWeight: 'bold' }}>{genre.totalGames} Games Tracked</span>
              </div>

            </div>
          ))}
        </div>
      )}

    </div>
  );
}
