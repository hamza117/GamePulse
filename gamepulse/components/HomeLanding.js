'use client';

import React from 'react';
import styles from './HomeLanding.module.css';

export default function HomeLanding() {
  return (
    <div className={styles.pageWrap}>
      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '40px 24px' }}>
        <section className={styles.hero}>
          <div className={styles.radarRing} />
          <div className={styles.heroGlow} />

          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 14px',
              borderRadius: 999,
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.28)',
              fontSize: 12,
              fontWeight: 700,
              color: '#34d399',
              letterSpacing: '0.06em',
              marginBottom: 18,
            }}
          >
            <span className={styles.liveDot} />
            CLEAN SLATE • READY TO BUILD STEP BY STEP
          </div>

          <h1
            className={`${styles.fadeUp} ${styles.delay1}`}
            style={{
              position: 'relative',
              zIndex: 2,
              fontSize: 'clamp(2.2rem, 5vw, 3.6rem)',
              fontWeight: 800,
              lineHeight: 1.15,
              margin: '0 auto 18px',
              maxWidth: 780,
              color: '#ffffff',
            }}
          >
            Welcome to{' '}
            <span className={styles.shimmerText}>GamePulse</span>
          </h1>

          <p
            style={{
              position: 'relative',
              zIndex: 2,
              fontSize: 16,
              lineHeight: 1.6,
              color: '#94a3b8',
              maxWidth: 560,
              margin: '0 auto',
            }}
          >
            All old tabs and old database records have been cleared. Tell me which tab you want to
            implement first and we will build and verify it step by step.
          </p>
        </section>
      </div>
    </div>
  );
}
