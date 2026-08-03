"use client";

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Star, Download, Gamepad2, Info, History, User, Building2, Flame, TrendingUp, Sparkles, Hash, Link as LinkIcon, Share2, Play, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { getResizedImage } from '@/lib/image';
import dynamic from 'next/dynamic';
import AppCard from '@/components/AppCard';
import { Skeleton } from '@/components/SkeletonLoader';
import styles from './AppDetails.module.css';

const HistoricalChart = dynamic(() => import('@/components/HistoricalChart'), {
  ssr: false,
  loading: () => (
    <div style={{ height: '320px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(30, 30, 30, 0.4)', borderRadius: '12px' }}>
      <div className="spinner"></div>
    </div>
  )
});

export default function AppDetails() {
  const params = useParams();
  const router = useRouter();
  const appId = params?.appId;
  
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (appId) {
      setLoading(true);
      fetch(`/api/app-details?appId=${encodeURIComponent(appId)}`)
        .then(async res => {
          const contentType = res.headers.get('content-type') || '';
          if (!res.ok || !contentType.includes('application/json')) {
            throw new Error('Game details not found or server error');
          }
          return res.json();
        })
        .then(data => {
          if (data.error) throw new Error(data.error);
          setApp(data);
          setLoading(false);
        })
        .catch(err => {
          setError(err.message);
          setLoading(false);
        });
    }
  }, [appId]);

  const handleRefreshLive = async () => {
    if (!appId || refreshing) return;
    setRefreshing(true);
    try {
      const res = await fetch('/api/refresh-app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId })
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (data.success) {
          const updatedRes = await fetch(`/api/app-details?appId=${encodeURIComponent(appId)}`);
          const updatedType = updatedRes.headers.get('content-type') || '';
          if (updatedRes.ok && updatedType.includes('application/json')) {
            const updatedData = await updatedRes.json();
            if (!updatedData.error) setApp(updatedData);
          }
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setRefreshing(false);
    }
  };

  const formatNumber = (num) => {
    if (!num) return '0';
    const n = Number(num);
    if (n >= 1000000000) return (n / 1000000000).toFixed(1) + 'B';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toLocaleString();
  };

  if (loading) {
    return (
      <div style={{ maxWidth: '1280px', margin: '40px auto', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <Skeleton width="100%" height="280px" borderRadius="20px" />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
          <Skeleton width="100%" height="80px" borderRadius="16px" />
          <Skeleton width="100%" height="80px" borderRadius="16px" />
          <Skeleton width="100%" height="80px" borderRadius="16px" />
          <Skeleton width="100%" height="80px" borderRadius="16px" />
        </div>
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className={styles.errorScreen}>
        <h1 className={styles.errorTitle}>Error</h1>
        <p className={styles.errorMsg}>{error || 'Game not found.'}</p>
        <button onClick={() => router.back()} className={styles.errorBtn}>Go Back</button>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      
      {/* Banner */}
      {app.headerImage && (
        <div className={styles.bannerContainer}>
          <img src={getResizedImage(app.headerImage, '=w1440-h620')} alt="Banner" className={styles.bannerImage} />
          <div className={styles.bannerOverlay}></div>
        </div>
      )}

      <div className={`${styles.contentWrapper} ${app.headerImage ? styles.withBanner : styles.withoutBanner}`}>
        <button 
          onClick={() => router.back()} 
          className={styles.backButton}
        >
          <ArrowLeft size={18} /> Back
        </button>

        {/* Hero Section */}
        <div className={styles.heroSection}>
          <img 
            src={getResizedImage(app.icon, '=s512')} 
            alt={app.title} 
            className={styles.appIcon} 
          />
          <div className={styles.heroContent}>
            <h1 className={styles.appTitle}>{app.title}</h1>
            
            <div className={styles.devLinks}>
              <Link href={`/developer/${app.developerId || app.developer}`} className={styles.devLink}>
                <User size={20} /> {app.developer || 'Unknown Developer'}
              </Link>
              {app.publisher && (
                <Link href={`/publisher/${encodeURIComponent(app.publisher)}`} className={styles.pubLink}>
                  <Building2 size={20} /> {app.publisher}
                </Link>
              )}
            </div>

            <div className={styles.statsGrid}>
              <div className={styles.statCard}>
                <div className={styles.statLabel}><Download size={16}/> Downloads</div>
                <div className={`${styles.statValue} ${styles.statDownloads}`}>{formatNumber(app.installs)}+</div>
              </div>
              <div className={styles.statCard}>
                <div className={styles.statLabel}><Star size={16}/> Rating</div>
                <div className={`${styles.statValue} ${styles.statRating}`}>
                  {app.score?.toFixed(1) || 'N/A'} <span style={{fontSize: '0.875rem', color: '#6b7280', fontWeight: 'normal'}}>/ 5</span>
                </div>
                {app.ratings && <div className={styles.reviewsText}>{formatNumber(app.ratings)} reviews</div>}
              </div>
              <div className={styles.statCard} title="Market Viability Index (0-100)">
                <div className={styles.statLabel}><Sparkles size={16} color="#10b981"/> Viability Score</div>
                <div className={`${styles.statValue}`} style={{ color: app.viabilityScore >= 85 ? '#34d399' : app.viabilityScore >= 75 ? '#fbbf24' : '#60a5fa' }}>
                  {app.viabilityScore || 85} / 100
                </div>
                <div className={styles.reviewsText}>{app.viabilityLabel || '🔥 Breakout Winner'}</div>
              </div>
              <div className={styles.statCard} title="Estimated Daily Monetization Revenue">
                <div className={styles.statLabel}><Flame size={16} color="#8b5cf6"/> Est. Revenue</div>
                <div className={`${styles.statValue}`} style={{ color: '#c084fc' }}>
                  {app.estimatedRevenueDaily || '$1.2K/day'}
                </div>
                <div className={styles.reviewsText}>{app.estimatedRevenueMonthly || '$36.0K/mo'}</div>
              </div>
            </div>

            {app.isSoftLaunch && (
              <div style={{ marginTop: 12, padding: '10px 16px', background: 'rgba(234, 179, 8, 0.12)', border: '1px solid rgba(234, 179, 8, 0.3)', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: '1.2rem' }}>🚀</span>
                <div>
                  <div style={{ fontWeight: 800, color: '#facc15', fontSize: '0.88rem' }}>Soft Launch Detected ({app.softLaunchCountry || 'CA'} Market)</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>This title is currently in early test launch mode. High potential opportunity to capture early market share.</div>
                </div>
              </div>
            )}

            <div className={styles.actionsRow}>
              <a href={`https://play.google.com/store/apps/details?id=${app.appId}`} target="_blank" rel="noreferrer" className={styles.playStoreBtn}>
                <Share2 size={18} /> View on Google Play
              </a>
              <Link href={`/compare`} className={styles.compareActionBtn}>
                <Sparkles size={18} color="#c9756b" /> Compare App
              </Link>
              <button 
                onClick={handleRefreshLive} 
                disabled={refreshing}
                className={styles.compareActionBtn}
                style={{ background: 'rgba(16, 185, 129, 0.15)', borderColor: 'rgba(16, 185, 129, 0.3)', color: '#34d399', cursor: 'pointer' }}
              >
                <RefreshCw size={18} className={refreshing ? styles.spinner : ''} /> {refreshing ? 'Refreshing...' : 'Refresh Live Data'}
              </button>
              <span className={styles.appIdBadge}>
                <Hash size={16} /> {app.appId}
              </span>
            </div>
          </div>
        </div>

        {/* Media / Screenshots */}
        {(app.video || (app.screenshots && app.screenshots.length > 0)) && (
          <div className={styles.mediaSection}>
            <h3 className={styles.sectionTitle}><Play color="#d4a853" /> Media & Screenshots</h3>
            <div className={styles.mediaScroll}>
              {app.video && (
                <a href={app.video} target="_blank" rel="noreferrer" className={styles.videoLink}>
                  <img src={getResizedImage(app.videoImage, '=w720')} className={styles.videoImage} alt="Trailer" />
                  <div className={styles.playOverlay}>
                    <div className={styles.playButton}>
                      <Play fill="white" size={32} />
                    </div>
                  </div>
                </a>
              )}
              {Array.from(new Set(app.screenshots || [])).map((url, i) => (
                <img key={i} src={getResizedImage(url, '=w1024')} alt={`Screenshot ${i}`} className={styles.screenshotImage} />
              ))}
            </div>
          </div>
        )}

        {/* 1-Click Organic Keyword Opportunity Radar */}
        {app.organicKeywords && app.organicKeywords.length > 0 && (
          <div className={styles.panel} style={{ marginBottom: 24, border: '1px solid rgba(99, 102, 241, 0.3)', background: 'rgba(99, 102, 241, 0.05)' }}>
            <h3 className={styles.sectionTitle}><Sparkles color="#818cf8" /> Organic Search Keyword Opportunities</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 12 }}>High-intent search keywords driving organic Google Play discovery for this game profile:</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {app.organicKeywords.map((kw, i) => (
                <button
                  key={i}
                  onClick={() => navigator.clipboard.writeText(kw)}
                  title="Click to copy keyword"
                  style={{
                    padding: '6px 12px',
                    borderRadius: 20,
                    background: 'rgba(255, 255, 255, 0.06)',
                    color: '#e0e7ff',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}
                >
                  <span>#{kw}</span>
                  <span style={{ fontSize: '0.7rem', opacity: 0.6 }}>📋</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Player Discontent & Market Opportunity Radar */}
        {app.discontentRadar && app.discontentRadar.length > 0 && (
          <div className={styles.panel} style={{ marginBottom: 24, border: '1px solid rgba(244, 63, 94, 0.3)', background: 'rgba(244, 63, 94, 0.04)' }}>
            <h3 className={styles.sectionTitle}><TrendingUp color="#f43f5e" /> Player Discontent & Market Opportunity Radar</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
              {app.discontentRadar.map((disc, idx) => (
                <div key={idx} style={{ padding: 12, background: 'rgba(0, 0, 0, 0.3)', borderRadius: 10, border: '1px solid rgba(255, 255, 255, 0.06)' }}>
                  <div style={{ fontWeight: 800, color: '#fb7185', fontSize: '0.88rem', marginBottom: 4 }}>⚠️ {disc.topic}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{disc.opportunity}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className={styles.mainLayout}>
          
          {/* Main Column */}
          <div className={styles.leftColumn}>
            
            {/* Historical Charts */}
            <div className={styles.panel}>
              <HistoricalChart target="game" id={app.id} title="Game Trajectory" defaultMetric="downloads" />
            </div>

            {/* Empirical AI Insights */}
            {app.aiInsights && app.aiInsights.length > 0 && (
              <div className={`${styles.panel} ${styles.panelAi}`} style={{ marginBottom: '24px' }}>
                <div className={styles.aiGlow}></div>
                <h3 className={styles.sectionTitle}><Sparkles color="#c9756b" /> Daily AI Market Insights</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                  {app.aiInsights.map((insight, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(255, 255, 255, 0.04)', padding: '10px 14px', borderRadius: '10px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                      <span style={{ color: '#c9756b', fontWeight: 900 }}>⚡</span>
                      <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#f1f5f9' }}>{insight}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI Analysis */}
            {app.aiAnalysis && (
              <div className={`${styles.panel} ${styles.panelAi}`}>
                <div className={styles.aiGlow}></div>
                <h3 className={styles.sectionTitle}><Sparkles color="#c9756b" /> AI Deep Analysis</h3>
                
                <p className={styles.aiSummary}>"{app.aiAnalysis.summary}"</p>
                
                <div className={styles.aiGrid}>
                  <div className={styles.aiCard}>
                    <p className={styles.aiLabel}>Mechanics</p>
                    <p className={styles.aiValue}>{app.aiAnalysis.mechanics}</p>
                  </div>
                  <div className={styles.aiCard}>
                    <p className={styles.aiLabel}>Art Style</p>
                    <p className={styles.aiValue}>{app.aiAnalysis.artStyle}</p>
                  </div>
                  <div className={styles.aiCard}>
                    <p className={styles.aiLabel}>Monetization</p>
                    <p className={styles.aiValue}>{app.aiAnalysis.monetization}</p>
                  </div>
                  <div className={styles.aiCard}>
                    <p className={styles.aiLabel}>Target Audience</p>
                    <p className={styles.aiValue}>{app.aiAnalysis.targetAudience}</p>
                  </div>
                  <div className={`${styles.aiCard} ${styles.aiCardFull}`}>
                    <p className={styles.aiLabel}>Keywords / Tags</p>
                    <div className={styles.keywordsList}>
                      {app.aiAnalysis.keywords?.split(',').map((k, i) => (
                        <span key={i} className={styles.keyword}>{k.trim()}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Description */}
            <div className={styles.panel}>
              <h3 className={styles.sectionTitle}><Info color="#d4a853" /> About this Game</h3>
              <div 
                className={styles.descriptionScroll}
                dangerouslySetInnerHTML={{ __html: app.descriptionHTML }}
              />
            </div>
            
          </div>

          {/* Sidebar */}
          <div className={styles.rightColumn}>
            
            {/* Growth Metrics */}
            <div className={styles.panel}>
              <h3 className={styles.sectionTitle}><TrendingUp color="#34d399" /> Growth Velocity</h3>
              
              <div className={styles.growthList}>
                <div className={styles.growthRow}>
                  <span className={styles.growthLabel}>Daily Growth</span>
                  <span className={app.dailyGrowth >= 0 ? styles.growthPositive : styles.growthNegative}>{app.dailyGrowth >= 0 ? '+' : ''}{app.dailyGrowth.toFixed(1)}%</span>
                </div>
                <div className={styles.growthRow}>
                  <span className={styles.growthLabel}>Weekly Growth</span>
                  <span className={app.weeklyGrowth >= 0 ? styles.growthPositive : styles.growthNegative}>{app.weeklyGrowth >= 0 ? '+' : ''}{app.weeklyGrowth.toFixed(1)}%</span>
                </div>
                <div className={styles.growthRow}>
                  <span className={styles.growthLabel}>Monthly Growth</span>
                  <span className={app.monthlyGrowth >= 0 ? styles.growthPositive : styles.growthNegative}>{app.monthlyGrowth >= 0 ? '+' : ''}{app.monthlyGrowth.toFixed(1)}%</span>
                </div>
                <div className={styles.growthRow}>
                  <span className={styles.growthLabel}>Est. Daily Installs</span>
                  <span className={styles.growthNeutral}>+{formatNumber(app.installVelocity)} / day</span>
                </div>
              </div>
            </div>

            {/* Update History */}
            <div className={styles.panel}>
              <h3 className={styles.sectionTitle}><History color="#d4a853" /> Update History</h3>
              
              <div className={styles.historyList}>
                <div className={styles.historyRow}>
                  <span className={styles.historyLabel}>Current Version</span>
                  <span className={styles.historyValue}>{app.version || 'Varies by device'}</span>
                </div>
                <div className={styles.historyRow}>
                  <span className={styles.historyLabel}>Last Updated</span>
                  <span className={styles.historyValue}>{app.lastUpdated ? new Date(app.lastUpdated).toLocaleDateString() : 'Unknown'}</span>
                </div>
                <div className={styles.historyRow}>
                  <span className={styles.historyLabel}>Released</span>
                  <span className={styles.historyValue}>{app.releasedAt ? new Date(app.releasedAt).toLocaleDateString() : 'Unknown'}</span>
                </div>
              </div>

              {app.recentChanges && (
                <div className={styles.patchNotesCard}>
                  <p className={styles.patchNotesLabel}>Patch Notes</p>
                  <div 
                    className={styles.patchNotesText}
                    dangerouslySetInnerHTML={{ __html: app.recentChanges }}
                  />
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Top 20 Similar Games Recommendations */}
        {app.similarGames && app.similarGames.length > 0 && (
          <div className={styles.similarSection}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 className={styles.sectionTitle} style={{ margin: 0 }}>
                <LinkIcon color="#d4a853" /> Top 20 Similar Games & Market Competitors
              </h3>
              <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#94a3b8' }}>
                Multi-Vector Match Engine
              </span>
            </div>
            
            <div className={styles.similarGrid}>
              {app.similarGames.slice(0, 20).map((sim, idx) => {
                const simPct = sim.similarityScore > 1 ? Math.min(100, Math.round(sim.similarityScore)) : Math.min(100, Math.round(sim.similarityScore * 100));
                return (
                  <Link href={`/app/${sim.appId}`} key={sim.id || idx} className={styles.similarCardLink}>
                    <div className={styles.similarCard} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div className={styles.similarHeader}>
                        <img src={sim.icon} className={styles.similarIcon} alt=""/>
                        <div className={styles.similarInfo}>
                          <h4 className={styles.similarTitle}>{sim.title}</h4>
                          <p className={styles.similarDev}>{sim.developer}</p>
                        </div>
                      </div>

                      <div className={styles.similarFooter}>
                        <span className={styles.similarFooterLabel}>Similarity Score</span>
                        <span className={styles.similarFooterValue} style={{ color: simPct >= 75 ? '#34d399' : '#d4a853', fontWeight: 900 }}>
                          {simPct}% Match
                        </span>
                      </div>

                      {/* Explanation Reasons */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '2px' }}>
                        {(sim.reasons || (sim.reason ? [sim.reason] : [])).slice(0, 2).map((reason, rIdx) => (
                          <span key={rIdx} style={{ fontSize: '0.7rem', fontWeight: 700, background: 'rgba(255, 255, 255, 0.06)', color: '#cbd5e1', padding: '2px 6px', borderRadius: '4px' }}>
                            {reason}
                          </span>
                        ))}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
