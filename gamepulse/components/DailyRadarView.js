"use client";

import Link from 'next/link';
import { 
  Globe, 
  Gamepad2, 
  Users, 
  MessageSquare, 
  Zap, 
  Trophy, 
  Star, 
  Filter, 
  Play, 
  Sparkles,
  Layers,
  Download,
  Target
} from 'lucide-react';
import GameHoverCard from '@/components/GameHoverCard';
import { exportToCSV } from '@/lib/export';
import styles from './DailyRadarView.module.css';

export default function DailyRadarView({ datesData }) {
  if (!datesData || !Array.isArray(datesData) || datesData.length === 0) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
        <p>No Daily Radar data available for the selected filters.</p>
      </div>
    );
  }

  const handleExportCSV = () => {
    const flattened = datesData.flatMap(d => (d.games || []).map(g => ({
      date: d.formattedDate,
      title: g.title,
      appId: g.appId,
      developer: g.developer?.name || g.developerName,
      country: g.countryCode,
      score: g.score,
      installs: g.installs
    })));
    exportToCSV(flattened, 'daily_radar_export.csv');
  };

  // Google Play Icon SVG
  const PlayStoreIcon = () => (
    <svg className={styles.storeIconSvg} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4.5 3.5L16.2 12L4.5 20.5V3.5Z" fill="#00C853" />
      <path d="M4.5 3.5L13.5 12.5L16.2 12L4.5 3.5Z" fill="#00E676" />
      <path d="M4.5 20.5L16.2 12L13.5 11.5L4.5 20.5Z" fill="#FF3D00" />
      <path d="M16.2 12L20.5 9.8C21.2 9.4 21.2 8.6 20.5 8.2L16.2 12Z" fill="#FFD600" />
    </svg>
  );

  // App Store Icon SVG
  const AppStoreIcon = () => (
    <svg className={styles.storeIconSvg} viewBox="0 0 24 24" fill="currentColor">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.32c.67-.82 1.13-1.97.99-3.12-1 .04-2.19.67-2.88 1.48-.6.71-1.12 1.88-.98 3 1.11.09 2.23-.55 2.87-1.36z" fill="#0284c7" />
    </svg>
  );

  return (
    <div className={styles.container}>
      <div className={styles.headerControls}>
        <div className={styles.headerInfo}>
          <Target color="#c9756b" size={20} />
          <div>
            <div className={styles.headerTitle}>Daily Discoveries Intelligence</div>
            <div className={styles.headerSubtitle}>
              Historical daily snapshot (past {datesData.length} days, 15-20 games per date)
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button 
            onClick={handleExportCSV}
            className={styles.badgePill}
            style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)', cursor: 'pointer' }}
          >
            <Download size={13} /> Export CSV
          </button>
          <div className={styles.badgePill} style={{ background: 'rgba(212, 168, 83, 0.15)', color: '#d4a853' }}>
            <Layers size={14} /> Live Timeline
          </div>
        </div>
      </div>

      {datesData.map((dateObj, dIdx) => (
        <div key={dateObj.dateKey || dIdx} className={styles.dateBlock}>
          
          {/* Left Date Sidebar */}
          <div className={styles.dateSidebar}>
            <span className={styles.dayOfWeek}>{dateObj.dayOfWeek}</span>
            <h3 className={styles.formattedDate}>{dateObj.formattedDate}</h3>
            <span className={styles.totalBadge}>
              {dateObj.totalCount || dateObj.games?.length || 0} total
            </span>

            <div className={styles.statsGrid}>
              <div className={styles.statsRow}>
                <div className={styles.statChip}>
                  <Globe size={13} color="#94a3b8" />
                  <span>{dateObj.stats?.countries || 0}</span>
                </div>
                <div className={styles.statChip}>
                  <Play size={13} color="#94a3b8" fill="#94a3b8" />
                  <span>{dateObj.stats?.storeCount || dateObj.games?.length || 0}</span>
                </div>
              </div>

              <div className={styles.statsRow}>
                <div className={styles.statChip}>
                  <Gamepad2 size={13} color="#94a3b8" />
                  <span>{dateObj.stats?.gamesCount || dateObj.games?.length || 0}</span>
                </div>
                <div className={styles.statChip}>
                  <Users size={13} color="#94a3b8" />
                  <span>0</span>
                </div>
              </div>

              <div className={styles.statusBadgesRow}>
                <div className={styles.badgePill}>
                  <MessageSquare size={10} color="#fbbf24" />
                  <span>{dateObj.stats?.commentsCount || 0}</span>
                </div>
                <div className={styles.badgePill}>
                  <Zap size={10} color="#38bdf8" />
                  <span>{dateObj.stats?.ratingAvg || 'N/A'}</span>
                </div>
                <div className={styles.badgePill}>
                  <Trophy size={10} color="#f43f5e" />
                  <span>{dIdx === 0 ? 'Top' : dIdx + 1}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Cards Grid */}
          <div className={styles.cardsGrid}>
            {dateObj.games && dateObj.games.map((game, gIdx) => {
              const countryCode = game.countryCode || 'GLOBAL';
              const isHighlight = dIdx === 0 && gIdx === 5; // Visual flourish matching "Project Eva" highlight in SS

              return (
                <GameHoverCard game={game} key={`${game.id || game.appId || gIdx}-${gIdx}`}>
                  <Link
                    href={`/app/${encodeURIComponent(game.appId || game.id || '')}`}
                    className={`${styles.miniCard} ${isHighlight ? styles.miniCardActive : ''}`}
                  >
                    <div className={styles.thumbWrapper}>
                      <img
                        src={game.icon || '/placeholder.png'}
                        alt={game.title}
                        className={styles.thumbImg}
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = 'https://play-lh.googleusercontent.com/s9XjK8n3P1=w240-h240';
                        }}
                      />
                      
                      {/* Country Badge (Only show if non-US country) */}
                      {countryCode && countryCode !== 'US' && countryCode !== 'GLOBAL' && (
                        <div className={styles.countryBadge}>
                          {countryCode}
                        </div>
                      )}

                      {/* Store Badge */}
                      <div className={styles.storeBadge}>
                        {game.store === 'appstore' ? <AppStoreIcon /> : <PlayStoreIcon />}
                      </div>
                    </div>

                    {/* Title */}
                    <h4 className={styles.gameTitle} title={game.title}>
                      {game.title}
                    </h4>

                    {/* Developer Row */}
                    <div className={styles.devRow}>
                      <div className={styles.devLeft}>
                        <Star size={11} fill="#eab308" color="#eab308" />
                        <span className={styles.devName} title={game.developer?.name || game.developerName}>
                          {game.developer?.name || game.developerName || 'Unknown'}
                        </span>
                      </div>
                      <Filter size={11} className={styles.filterIcon} />
                    </div>
                  </Link>
                </GameHoverCard>
              );
            })}
          </div>

        </div>
      ))}
    </div>
  );
}
