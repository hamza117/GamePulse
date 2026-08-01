'use client';

import { useState, useEffect } from 'react';
import { 
  Target, Download, Share2, RefreshCw, ExternalLink, 
  CheckCircle2, AlertTriangle, XCircle, Key, Users, Image as ImageIcon, Sparkles, ChevronDown, ChevronUp, Plus
} from 'lucide-react';
import styles from './ASOAudit.module.css';

export default function ASOAuditPage() {
  const [packageInput, setPackageInput] = useState('com.tgr.triple.tile.match.pair.three.master');
  const [auditData, setAuditData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('Score');
  const [terminalCollapsed, setTerminalCollapsed] = useState(false);
  const [expandedActions, setExpandedActions] = useState({});

  const runAudit = (pkg) => {
    setLoading(true);
    setError('');
    fetch(`/api/aso-audit?appId=${encodeURIComponent(pkg)}`)
      .then(async res => {
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || 'Failed to complete ASO Audit');
        }
        return res.json();
      })
      .then(data => {
        setAuditData(data);
        setLoading(false);
      })
      .catch(err => {
        setError(err.message || 'Error running ASO Audit');
        setLoading(false);
      });
  };

  useEffect(() => {
    runAudit(packageInput);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (packageInput.trim()) {
      runAudit(packageInput.trim());
    }
  };

  const toggleActionDetail = (id) => {
    setExpandedActions(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className={styles.container}>

      {/* Navigation Sub-Tabs */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 28 }}>
        <a href="/aso" style={{
          padding: '10px 24px', borderRadius: 100, fontWeight: 700, fontSize: '0.92rem',
          background: 'rgba(255, 255, 255, 0.05)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)', transition: 'all 0.2s'
        }}>
          ASO Intelligence
        </a>
        <a href="/aso/audit" style={{
          padding: '10px 24px', borderRadius: 100, fontWeight: 700, fontSize: '0.92rem',
          background: 'linear-gradient(135deg, #a855f7, #6366f1)', color: '#fff', boxShadow: '0 4px 14px rgba(168, 85, 247, 0.3)'
        }}>
          ✨ AI ASO Audit
        </a>
      </div>

      {/* Top Header */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.headerTitle}>
            <Sparkles size={24} color="#8b5cf6" />
            ASO Audit · {auditData?.app?.title || 'Store Listing Audit'}
            {auditData?.app?.url && (
              <a href={auditData.app.url} target="_blank" rel="noreferrer" className={styles.headerBtn} style={{ padding: '4px 8px', fontSize: '0.75rem', color: '#10b981' }}>
                Play Store <ExternalLink size={12} />
              </a>
            )}
          </h1>
          <div className={styles.headerSubtitle}>
            {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · Complete
          </div>
        </div>

        <div className={styles.actionsGroup}>
          <button className={styles.headerBtn} onClick={() => alert('Report download generated.')}>
            <Download size={14} /> Download report
          </button>
          <button className={styles.headerBtn} onClick={() => navigator.clipboard?.writeText(window.location.href)}>
            <Share2 size={14} /> Share
          </button>
          <button className={styles.primaryHeaderBtn} onClick={() => runAudit(packageInput)}>
            <RefreshCw size={14} /> Regenerate (1 credit)
          </button>
        </div>
      </div>

      {/* Package Search Form */}
      <div className={styles.searchContainer}>
        <form onSubmit={handleSearch} className={styles.searchForm}>
          <input 
            type="text"
            className={styles.searchInput}
            placeholder="Enter package name (e.g. com.kiloo.subwaysurf)..."
            value={packageInput}
            onChange={(e) => setPackageInput(e.target.value)}
          />
          <button type="submit" disabled={loading} className={styles.searchBtn}>
            {loading ? 'Auditing...' : 'Audit Package'}
          </button>
        </form>
      </div>

      {/* Error state */}
      {error && !loading && (
        <div style={{ padding: '16px 20px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: 12, color: '#ef4444', marginBottom: 24, fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div style={{ textAlign: 'center', padding: '60px 0' }}>
          <div className="spinner" style={{ margin: '0 auto 16px' }}></div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>Analyzing Play Store Listing & Extracting Keyword Signals...</div>
        </div>
      )}

      {auditData && !loading && (
        <>
          {/* Terminal Log Window */}
          <div className={styles.terminalCard}>
            <div className={styles.terminalHeader}>
              <span className={styles.terminalTitle}>AI ASO AUDITOR TERMINAL - COMPLETE</span>
              <button 
                className={styles.collapseBtn}
                onClick={() => setTerminalCollapsed(!terminalCollapsed)}
              >
                {terminalCollapsed ? 'expand' : 'collapse'}
              </button>
            </div>
            {!terminalCollapsed && (
              <div className={styles.terminalBody}>
                <div className={styles.logMeta}>&gt; TARGET : {auditData.app.title} ({auditData.app.appId})</div>
                <div className={styles.logMeta} style={{ marginBottom: 12 }}>&gt; STATUS : COMPLETE</div>
                {auditData.terminalLogs?.map((log, idx) => (
                  <div key={idx}>
                    {log}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Info notice bar */}
          <div className={styles.noticeBar}>
            <span style={{ fontSize: '1rem' }}>👁️</span>
            <span>We're watching this listing. Publish changes on Google Play and we'll measure what happens automatically. No setup needed.</span>
          </div>

          {/* Main 3-Column Layout */}
          <div className={styles.layoutGrid}>

            {/* Left Column — App Card */}
            <div className={styles.appCard}>
              <div className={styles.appCardHeader}>
                {auditData.app.icon && (
                  <img src={auditData.app.icon} alt="" className={styles.appIcon} />
                )}
                <div>
                  <div className={styles.appTitle}>{auditData.app.title}</div>
                  <div className={styles.appCategory}>{auditData.app.developer} · {auditData.app.genre}</div>
                </div>
              </div>

              <div className={styles.appButtons}>
                <a href={auditData.app.url} target="_blank" rel="noreferrer" className={styles.btnPlayStore}>
                  View on Google Play <ExternalLink size={12} />
                </a>
                <a href={`/app/${auditData.app.appId}`} className={styles.btnStoreSignal}>
                  Open in GamePulse <ExternalLink size={12} />
                </a>
              </div>

              <div className={styles.statsGrid}>
                <div>
                  <div className={styles.statItemLabel}>Installs</div>
                  <div className={styles.statItemValue}>{auditData.app.installs || '100K+'}</div>
                </div>
                <div>
                  <div className={styles.statItemLabel}>Rating</div>
                  <div className={styles.statItemValue}>★ {auditData.app.score?.toFixed(1) || '4.5'}</div>
                </div>
                <div style={{ marginTop: 8 }}>
                  <div className={styles.statItemLabel}>Released</div>
                  <div className={styles.statItemValue}>{auditData.app.released}</div>
                </div>
                <div style={{ marginTop: 8 }}>
                  <div className={styles.statItemLabel}>Reviews</div>
                  <div className={styles.statItemValue}>{auditData.app.reviews?.toLocaleString() || 'N/A'}</div>
                </div>
              </div>

              <div className={styles.descriptionSectionTitle}>Short Description</div>
              <div className={styles.descriptionText}>
                {auditData.app.summary || auditData.app.description}
              </div>

              {auditData.app.screenshots?.length > 0 && (
                <>
                  <div className={styles.descriptionSectionTitle}>Screenshots</div>
                  <div className={styles.screenshotsPreview}>
                    {auditData.app.screenshots.map((src, i) => (
                      <img key={i} src={src} alt="" className={styles.screenshotThumb} />
                    ))}
                  </div>
                </>
              )}

              <div className={styles.descriptionSectionTitle} style={{ marginTop: 16 }}>Full Description</div>
              <div className={styles.descriptionText}>
                {auditData.app.description}
              </div>
            </div>

            {/* Middle Column — Tabbed Results */}
            <div className={styles.centerContent}>
              <div className={styles.tabBar}>
                {['Score', 'Metadata', 'Keywords', 'Competitors', 'Visuals', 'New ASO'].map(tab => (
                  <button 
                    key={tab}
                    className={`${styles.tabBtn} ${activeTab === tab ? styles.tabBtnActive : ''}`}
                    onClick={() => setActiveTab(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {/* Tab 1: Score */}
              {activeTab === 'Score' && (
                <div>
                  <div className={styles.scoreGaugeContainer}>
                    <div className={styles.circleGauge}>
                      {auditData.asoScore}
                    </div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', letterSpacing: '0.08em', marginBottom: 6 }}>
                      ASO SCORE
                    </div>
                    <div className={styles.gaugeSubtext}>
                      Score may shift · keyword tracking refreshing
                    </div>
                  </div>

                  <div className={styles.executiveSummaryCard}>
                    <div className={styles.summaryHeader}>Executive Summary</div>
                    <div className={styles.summaryContent}>
                      {auditData.executiveSummary}
                    </div>
                  </div>

                  <div className={styles.breakdownTitle}>Score Breakdown</div>
                  
                  <div className={styles.breakdownRow}>
                    <div className={styles.breakdownLabel}>Metadata</div>
                    <div className={styles.progressBarTrack}>
                      <div className={styles.progressBarFill} style={{ width: `${auditData.scoreBreakdown.metadata}%` }}></div>
                    </div>
                    <div className={styles.breakdownPercent}>{auditData.scoreBreakdown.metadata}%</div>
                  </div>

                  <div className={styles.breakdownRow}>
                    <div className={styles.breakdownLabel}>Keyword presence</div>
                    <div className={styles.progressBarTrack}>
                      <div className={styles.progressBarFill} style={{ width: `${auditData.scoreBreakdown.keywordPresence}%` }}></div>
                    </div>
                    <div className={styles.breakdownPercent}>{auditData.scoreBreakdown.keywordPresence}%</div>
                  </div>

                  <div className={styles.breakdownRow}>
                    <div className={styles.breakdownLabel}>Competitor delta</div>
                    <div className={styles.progressBarTrack}>
                      <div className={styles.progressBarFill} style={{ width: `${auditData.scoreBreakdown.competitorDelta}%` }}></div>
                    </div>
                    <div className={styles.breakdownPercent}>{auditData.scoreBreakdown.competitorDelta}%</div>
                  </div>

                  <div className={styles.breakdownRow}>
                    <div className={styles.breakdownLabel}>Install / chart trajectory</div>
                    <div className={styles.progressBarTrack}>
                      <div className={styles.progressBarFill} style={{ width: `${auditData.scoreBreakdown.installTrajectory}%` }}></div>
                    </div>
                    <div className={styles.breakdownPercent}>{auditData.scoreBreakdown.installTrajectory}%</div>
                  </div>
                </div>
              )}

              {/* Tab 2: Metadata */}
              {activeTab === 'Metadata' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 16 }}>Store Listing Metadata Audit</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {auditData.checks?.map((chk, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, background: 'rgba(255,255,255,0.03)', borderRadius: 10 }}>
                        {chk.type === 'success' ? <CheckCircle2 size={18} color="#10b981" /> : <AlertTriangle size={18} color="#f59e0b" />}
                        <span style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>{chk.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 3: Keywords */}
              {activeTab === 'Keywords' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Key size={18} color="#8b5cf6" /> Indexed Organic Keywords
                  </h3>
                  <div style={{ overflowX: 'auto' }}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Keyword</th>
                          <th>Freq</th>
                          <th>Est. Monthly Volume</th>
                          <th>Difficulty</th>
                          <th>Est. Rank</th>
                        </tr>
                      </thead>
                      <tbody>
                        {auditData.keywords?.map((kw, i) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 700, color: '#818cf8' }}>{kw.keyword}</td>
                            <td>{kw.frequency}×</td>
                            <td style={{ color: '#10b981', fontWeight: 700 }}>{kw.estVolume.toLocaleString()}</td>
                            <td>
                              <span style={{
                                background: kw.difficulty >= 70 ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)',
                                color: kw.difficulty >= 70 ? '#ef4444' : '#10b981',
                                padding: '2px 8px', borderRadius: 4, fontWeight: 700, fontSize: '0.78rem'
                              }}>
                                {kw.difficulty}/100
                              </span>
                            </td>
                            <td style={{ color: '#38bdf8', fontWeight: 700 }}>#{kw.estRank}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 4: Competitors */}
              {activeTab === 'Competitors' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Users size={18} color="#8b5cf6" /> Direct Market Competitors
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
                    {auditData.competitors?.map((comp, i) => (
                      <div key={i} style={{ padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                          <img src={comp.icon} alt="" style={{ width: 36, height: 36, borderRadius: 8 }} />
                          <div>
                            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 140 }}>{comp.title}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{comp.developer}</div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          <span>Rating: ★ {comp.score?.toFixed(1) || 'N/A'}</span>
                          <span>{comp.installs}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 5: Visuals */}
              {activeTab === 'Visuals' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ImageIcon size={18} color="#8b5cf6" /> Visual Asset Optimization
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12 }}>
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>Store Screenshots ({auditData.app.screenshots?.length || 0})</div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 12 }}>Google Play allows up to 8 screenshots. Having at least 6 high-contrast gameplay shots maximizes conversion.</div>
                      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 6 }}>
                        {auditData.app.screenshots?.map((s, idx) => (
                          <img key={idx} src={s} alt="" style={{ width: 80, height: 140, borderRadius: 8, objectFit: 'cover' }} />
                        ))}
                      </div>
                    </div>
                    <div style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12 }}>
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>Promo Video Trailer</div>
                      <div style={{ fontSize: '0.85rem', color: auditData.app.video ? '#10b981' : '#f59e0b' }}>
                        {auditData.app.video ? '✓ Promo video trailer detected on store listing.' : '⚠️ No promo video trailer present. Adding a video trailer can increase store page conversions by 20%+.'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 6: New ASO */}
              {activeTab === 'New ASO' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 16 }}>Proposed Store Copy Refresh</h3>
                  <div style={{ padding: 16, background: 'rgba(99, 102, 241, 0.05)', border: '1px dashed #6366f1', borderRadius: 12 }}>
                    <div style={{ fontWeight: 800, color: '#818cf8', marginBottom: 8 }}>Optimized Title Concept:</div>
                    <div style={{ fontSize: '0.95rem', color: '#fff', fontWeight: 700, marginBottom: 14 }}>
                      {auditData.app.title.substring(0, 24)} - Match 3D
                    </div>
                    <div style={{ fontWeight: 800, color: '#818cf8', marginBottom: 8 }}>Optimized Short Description Concept:</div>
                    <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                      Match triple tiles, clear challenging levels, and train your brain with addictive 3D puzzle action!
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column — Actions Feed */}
            <div className={styles.actionsFeedCard}>
              <div className={styles.feedTitle}>
                📋 Actions feed
              </div>
              <div>
                {auditData.actionsFeed?.map(action => (
                  <div key={action.id} className={styles.actionItem}>
                    <div className={styles.actionHeader}>
                      <div className={styles.actionTitle}>{action.title}</div>
                      <button 
                        onClick={() => toggleActionDetail(action.id)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                      >
                        {expandedActions[action.id] ? <ChevronUp size={16} /> : <Plus size={16} />}
                      </button>
                    </div>

                    <div className={styles.actionBadges}>
                      <span className={action.impact.includes('HIGH') ? styles.badgeHighImpact : styles.badgeMediumImpact}>
                        {action.impact}
                      </span>
                      <span className={styles.badgeEffort}>
                        {action.effort}
                      </span>
                    </div>

                    {expandedActions[action.id] && (
                      <div className={styles.actionDetail} style={{ marginTop: 10 }}>
                        {action.detail}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

          </div>
        </>
      )}

    </div>
  );
}
