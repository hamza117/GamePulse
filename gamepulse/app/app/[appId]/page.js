"use client";

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Star, Download, Gamepad2, Info, History, User, Building2, Flame, TrendingUp, Sparkles, Hash, Link as LinkIcon, Share2, Play, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { getResizedImage } from '@/lib/image';
import HistoricalChart from '@/components/HistoricalChart';
import AppCard from '@/components/AppCard';
import styles from './AppDetails.module.css';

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
      <div className={styles.loadingScreen}>
        <div className={styles.spinner}></div>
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
              <div className={styles.statCard}>
                <div className={styles.statLabel}><Flame size={16}/> Trend Score</div>
                <div className={`${styles.statValue} ${styles.statTrend}`}>{app.trendScore?.toFixed(0) || 0}</div>
              </div>
              <div className={styles.statCard}>
                <div className={styles.statLabel}><Gamepad2 size={16}/> Category</div>
                <div className={`${styles.statValue} ${styles.statCategory}`} title={app.genre}>{app.genre}</div>
              </div>
            </div>

            <div className={styles.actionsRow}>
              <a href={`https://play.google.com/store/apps/details?id=${app.appId}`} target="_blank" rel="noreferrer" className={styles.playStoreBtn}>
                <Share2 size={18} /> View on Google Play
              </a>
              <Link href={`/compare`} className={styles.compareActionBtn}>
                <Sparkles size={18} color="#d946ef" /> Compare App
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
            <h3 className={styles.sectionTitle}><Play color="#818cf8" /> Media & Screenshots</h3>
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
              {app.screenshots?.map((url, i) => (
                <img key={i} src={getResizedImage(url, '=w1024')} alt={`Screenshot ${i}`} className={styles.screenshotImage} />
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

            {/* AI Analysis */}
            {app.aiAnalysis && (
              <div className={`${styles.panel} ${styles.panelAi}`}>
                <div className={styles.aiGlow}></div>
                <h3 className={styles.sectionTitle}><Sparkles color="#e879f9" /> AI Deep Analysis</h3>
                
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
              <h3 className={styles.sectionTitle}><Info color="#818cf8" /> About this Game</h3>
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
              <h3 className={styles.sectionTitle}><History color="#60a5fa" /> Update History</h3>
              
              <div className={styles.historyList}>
                <div className={styles.historyRow}>
                  <span className={styles.historyLabel}>Released</span>
                  <span className={styles.historyValue}>{app.releasedAt ? new Date(app.releasedAt).toLocaleDateString() : 'Unknown'}</span>
                </div>
                <div className={styles.historyRow}>
                  <span className={styles.historyLabel}>Last Updated</span>
                  <span className={styles.historyValue}>{app.lastUpdated ? new Date(app.lastUpdated).toLocaleDateString() : 'Unknown'}</span>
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

        {/* Similar Games Graph Connection */}
        {app.similarGames && app.similarGames.length > 0 && (
          <div className={styles.similarSection}>
            <h3 className={styles.sectionTitle}><LinkIcon color="#818cf8" /> Similar & Competitor Games</h3>
            <div className={styles.similarGrid}>
              {app.similarGames.map(sim => (
                <Link href={`/app/${sim.appId}`} key={sim.id} className={styles.similarCardLink}>
                  <div className={styles.similarCard}>
                    <div className={styles.similarHeader}>
                      <img src={sim.icon} className={styles.similarIcon} alt=""/>
                      <div className={styles.similarInfo}>
                        <h4 className={styles.similarTitle}>{sim.title}</h4>
                        <p className={styles.similarDev}>{sim.developer}</p>
                      </div>
                    </div>
                    <div className={styles.similarFooter}>
                      <span className={styles.similarFooterLabel}>Match Accuracy</span>
                      <span className={styles.similarFooterValue}>{(sim.similarityScore * 100).toFixed(0)}%</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
