'use client';

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Star, Download, Flame, ExternalLink, Sparkles, TrendingUp, Calendar, Tag } from 'lucide-react';
import styles from './GameHoverCard.module.css';

export default function GameHoverCard({ game, children, disabled = false, wrapperStyle }) {
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [mounted, setMounted] = useState(false);
  
  const enterTimerRef = useRef(null);
  const leaveTimerRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      clearTimeout(enterTimerRef.current);
      clearTimeout(leaveTimerRef.current);
    };
  }, []);

  if (!game || disabled) {
    return <>{children}</>;
  }

  const calculatePosition = (targetElement) => {
    let el = targetElement || containerRef.current?.firstElementChild || containerRef.current;
    if (!el) return;

    let rect = el.getBoundingClientRect();
    
    // Safety check: if rect width/height is 0 (due to display: contents wrapper), search first non-zero child
    if (rect.width === 0 || rect.height === 0) {
      if (el.firstElementChild) {
        const childRect = el.firstElementChild.getBoundingClientRect();
        if (childRect.width > 0 && childRect.height > 0) {
          rect = childRect;
        }
      }
    }

    const cardWidth = 360;
    const cardHeight = 440;
    const padding = 16;

    // Position UNDER (below) the hovered game card, centered horizontally relative to item
    let top = rect.bottom + 8;
    let left = rect.left + (rect.width / 2) - (cardWidth / 2);

    // If showing under overflows bottom of viewport, place ABOVE the hovered game card
    if (top + cardHeight > window.innerHeight - padding) {
      const topAbove = rect.top - cardHeight - 8;
      if (topAbove >= padding) {
        top = topAbove;
      } else {
        top = Math.max(padding, window.innerHeight - cardHeight - padding);
      }
    }

    // Keep horizontal bounds cleanly within screen edges
    if (left + cardWidth > window.innerWidth - padding) {
      left = window.innerWidth - cardWidth - padding;
    }
    if (left < padding) {
      left = padding;
    }

    setPosition({ top, left });
  };

  const handleMouseEnter = (e) => {
    const currentTarget = e?.currentTarget;
    clearTimeout(leaveTimerRef.current);
    enterTimerRef.current = setTimeout(() => {
      calculatePosition(currentTarget);
      setIsVisible(true);
    }, 180);
  };

  const handleMouseLeave = () => {
    clearTimeout(enterTimerRef.current);
    leaveTimerRef.current = setTimeout(() => {
      setIsVisible(false);
    }, 200);
  };

  const formatInstalls = (val) => {
    if (!val) return '100K+';
    if (typeof val === 'string' && (val.includes('+') || val.includes('M') || val.includes('K') || val.includes('B'))) {
      return val;
    }
    const n = Number(val);
    if (isNaN(n)) return String(val);
    if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B+';
    if (n >= 1000000) return (n / 1000000).toFixed(0) + 'M+';
    if (n >= 1000) return (n / 1000).toFixed(0) + 'K+';
    return n.toLocaleString();
  };

  const scoreNum = Number(game.score);
  const ratingStr = !isNaN(scoreNum) && scoreNum > 0 ? scoreNum.toFixed(1) : '4.5';
  const installsStr = formatInstalls(game.installs);
  const categoryName = game.category?.name || game.genre?.name || (typeof game.genre === 'string' ? game.genre : 'Game');
  const developerName = game.developerName || game.developer?.name || (typeof game.developer === 'string' ? game.developer : 'Top Developer');
  const headerImg = game.headerImage || (Array.isArray(game.screenshots) ? game.screenshots[0] : null) || game.icon;

  const targetAppId = game.appId || game.packageName || game.id || '';

  // Extract screenshot gallery (up to 3)
  const screenshotUrls = (() => {
    if (Array.isArray(game.screenshots) && game.screenshots.length > 0) {
      return game.screenshots.slice(0, 3);
    }
    if (typeof game.screenshots === 'string') {
      try {
        const parsed = JSON.parse(game.screenshots);
        if (Array.isArray(parsed)) return parsed.slice(0, 3);
      } catch (e) {}
    }
    return [];
  })();

  const previewCardJSX = (
    <div
      className={styles.previewCard}
      style={{ top: `${position.top}px`, left: `${position.left}px` }}
      onMouseEnter={() => clearTimeout(leaveTimerRef.current)}
      onMouseLeave={handleMouseLeave}
    >
      {/* Banner Top */}
      <div className={styles.bannerContainer}>
        {headerImg && (
          <img src={headerImg} alt="" className={styles.bannerImg} />
        )}
        <div className={styles.bannerOverlay} />
        <div className={styles.bannerBadges}>
          <span className={styles.categoryBadge}>
            {categoryName}
          </span>
          <span className={styles.ratingBadge}>
            <Star size={12} fill="#fbbf24" color="#fbbf24" /> {ratingStr}
          </span>
        </div>
      </div>

      {/* Body Content */}
      <div className={styles.bodyContent}>
        <div className={styles.headerRow}>
          <img src={game.icon || '/placeholder.png'} alt="" className={styles.appIcon} />
          <div className={styles.titleMeta}>
            <h4 className={styles.appTitle} title={game.title}>{game.title}</h4>
            <p className={styles.developerName}>{developerName}</p>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className={styles.metricsGrid}>
          <div className={styles.metricItem}>
            <span className={styles.metricLabel}>Total Installs</span>
            <span className={`${styles.metricValue} ${styles.valGreen}`}>{installsStr}</span>
          </div>
          <div className={styles.metricItem}>
            <span className={styles.metricLabel}>Est. Revenue</span>
            <span className={`${styles.metricValue} ${styles.valPurple}`}>{game.estimatedRevenueMonthly || '$45K/mo'}</span>
          </div>
          <div className={styles.metricItem}>
            <span className={styles.metricLabel}>Momentum</span>
            <span className={`${styles.metricValue} ${styles.valAmber}`}>
              {game.isBreakout ? '🔥 Breakout' : (game.trendScore ? `${Math.round(Number(game.trendScore) || 80)} TS` : '⚡ Trending')}
            </span>
          </div>
          <div className={styles.metricItem}>
            <span className={styles.metricLabel}>Status</span>
            <span className={styles.metricValue}>{game.isFree !== false ? 'FREE (IAP)' : '$' + (game.price || '0.99')}</span>
          </div>
        </div>

        {/* Short Summary Description */}
        {(game.summary || game.description) && (
          <div className={styles.summaryText}>
            {game.summary || game.description}
          </div>
        )}

        {/* Screenshots Preview Row */}
        {screenshotUrls.length > 0 && (
          <div className={styles.screenshotsRow}>
            {screenshotUrls.map((url, idx) => (
              <img key={idx} src={url} alt={`Screenshot ${idx + 1}`} className={styles.screenshotThumb} />
            ))}
          </div>
        )}

        {/* Signal Tags */}
        <div className={styles.signalsRow}>
          {game.isBreakout && <span className={styles.signalTag}>🔥 Breakout Growth</span>}
          <span className={styles.signalTag}>⚡ Active Market Demand</span>
          <span className={styles.signalTag}>🎯 High CTR Signal</span>
        </div>

        {/* Quick Action Bar */}
        <div className={styles.actionRow}>
          <Link href={`/app/${encodeURIComponent(targetAppId)}`} className={styles.actionBtnPrimary}>
            <TrendingUp size={14} /> Full Analytics
          </Link>
          <Link href={`/aso/audit?appId=${encodeURIComponent(targetAppId)}`} className={styles.actionBtnSecondary}>
            <Sparkles size={14} color="#c084fc" /> ASO Audit
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{ display: 'contents', ...wrapperStyle }}
    >
      {children}
      {mounted && isVisible && createPortal(previewCardJSX, document.body)}
    </div>
  );
}
