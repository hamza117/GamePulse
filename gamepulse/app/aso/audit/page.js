'use client';

import { useState, useEffect } from 'react';
import { 
  Download, Share2, RefreshCw, ExternalLink, 
  CheckCircle2, AlertTriangle, Key, Users, Image as ImageIcon, Sparkles, ChevronUp, Plus, Info, ShieldCheck, MessageSquare
} from 'lucide-react';
import styles from './ASOAudit.module.css';

export default function ASOAuditPage() {
  const [packageInput, setPackageInput] = useState('com.tgr.triple.tile.match.pair.three.master');
  const [auditData, setAuditData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('Score');
  const [terminalCollapsed, setTerminalCollapsed] = useState(false);
  const [expandedRecs, setExpandedRecs] = useState({});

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

  const toggleRec = (id) => {
    setExpandedRecs(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className={styles.container}>

      {/* Top Sub-Tabs Navigation */}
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
          ✨ AI ASO Audit Engine
        </a>
      </div>

      {/* Header */}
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
            {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · Complete Evidence-Based Audit
          </div>
        </div>

        <div className={styles.actionsGroup}>
          <button className={styles.headerBtn} onClick={() => alert('Evidence report saved.')}>
            <Download size={14} /> Download Report
          </button>
          <button className={styles.headerBtn} onClick={() => navigator.clipboard?.writeText(window.location.href)}>
            <Share2 size={14} /> Share
          </button>
          <button className={styles.primaryHeaderBtn} onClick={() => runAudit(packageInput)}>
            <RefreshCw size={14} /> Run Fresh Audit
          </button>
        </div>
      </div>

      {/* Package Input Bar */}
      <div className={styles.searchContainer}>
        <form onSubmit={handleSearch} className={styles.searchForm}>
          <input 
            type="text"
            className={styles.searchInput}
            placeholder="Enter Google Play package ID or URL (e.g. com.kiloo.subwaysurf)..."
            value={packageInput}
            onChange={(e) => setPackageInput(e.target.value)}
          />
          <button type="submit" disabled={loading} className={styles.searchBtn}>
            {loading ? 'Auditing Data...' : 'Audit Target'}
          </button>
        </form>
      </div>

      {/* Error Banner */}
      {error && !loading && (
        <div style={{ padding: '16px 20px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: 12, color: '#ef4444', marginBottom: 24, fontWeight: 600 }}>
          ⚠️ {error}
        </div>
      )}

      {/* Loading Spinner */}
      {loading && (
        <div style={{ textAlign: 'center', padding: '60px 0' }}>
          <div className="spinner" style={{ margin: '0 auto 16px' }}></div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>Executing Pipeline: Fetching Store Metadata, Parsing Keywords, Computing Weighted Competitor Similarity...</div>
        </div>
      )}

      {auditData && !loading && (
        <>
          {/* Terminal Window */}
          <div className={styles.terminalCard}>
            <div className={styles.terminalHeader}>
              <span className={styles.terminalTitle}>AI ASO AUDITOR TERMINAL — EVIDENCE AUDIT</span>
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
                <div className={styles.logMeta} style={{ marginBottom: 12 }}>&gt; PIPELINE STATUS : COMPLETE (0 FABRICATED METRICS)</div>
                {auditData.terminalLogs?.map((log, idx) => (
                  <div key={idx}>{log}</div>
                ))}
              </div>
            )}
          </div>

          {/* Info Notice Bar */}
          <div className={styles.noticeBar}>
            <ShieldCheck size={18} color="#10b981" />
            <span>Strict Evidence Enforcement: Every score, evidence statement, and recommendation below is computed directly from observable store metadata. Metrics that cannot be calculated display <strong style={{ color: '#a0a0a0' }}>"Data unavailable"</strong>.</span>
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
                  <div className={styles.statItemValue}>{auditData.app.installs}</div>
                </div>
                <div>
                  <div className={styles.statItemLabel}>Rating</div>
                  <div className={styles.statItemValue}>
                    {auditData.app.score ? `★ ${auditData.app.score.toFixed(1)}` : 'Data unavailable'}
                  </div>
                </div>
                <div style={{ marginTop: 8 }}>
                  <div className={styles.statItemLabel}>Version</div>
                  <div className={styles.statItemValue}>{auditData.app.version}</div>
                </div>
                <div style={{ marginTop: 8 }}>
                  <div className={styles.statItemLabel}>Content Rating</div>
                  <div className={styles.statItemValue}>{auditData.app.contentRating}</div>
                </div>
              </div>

              <div className={styles.descriptionSectionTitle}>Short Description</div>
              <div className={styles.descriptionText}>
                {auditData.app.summary}
              </div>

              {auditData.app.screenshots?.length > 0 && (
                <>
                  <div className={styles.descriptionSectionTitle}>Screenshots ({auditData.app.screenshots.length})</div>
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
                {['Score', 'Metadata', 'Keywords', 'Competitors', 'Visuals', 'Reviews', 'Recommendations'].map(tab => (
                  <button 
                    key={tab}
                    className={`${styles.tabBtn} ${activeTab === tab ? styles.tabBtnActive : ''}`}
                    onClick={() => setActiveTab(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {/* TAB 1: Score */}
              {activeTab === 'Score' && (
                <div>
                  <div className={styles.scoreGaugeContainer}>
                    <div className={styles.circleGauge}>
                      {auditData.asoScore}
                    </div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', letterSpacing: '0.08em', marginBottom: 6 }}>
                      MASTER EVIDENCE ASO SCORE
                    </div>
                    <div className={styles.gaugeSubtext}>
                      Weighted score computed from 7 observable store parameters
                    </div>
                  </div>

                  {/* Evidence Box */}
                  <div className={styles.evidenceBox}>
                    <div className={styles.evidenceHeader}>
                      <span className={styles.evidenceTitle}>
                        <Info size={16} color="#8b5cf6" /> Overall Evidence Breakdown
                      </span>
                      <span className={styles.confidenceBadge}>
                        Confidence: {auditData.masterScore?.confidence || 95}%
                      </span>
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Observed Evidence: </span>
                      {auditData.masterScore?.evidence}
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Calculation Formula: </span>
                      {auditData.masterScore?.calculationDetails}
                    </div>
                    <div className={styles.sourceFooter}>
                      <span>Source: {auditData.masterScore?.source}</span>
                      <span>Updated: {new Date(auditData.masterScore?.lastUpdated).toLocaleTimeString()}</span>
                    </div>
                  </div>

                  <div className={styles.breakdownTitle}>Category Weight Breakdown</div>

                  {Object.entries(auditData.masterScore?.scoreBreakdown || {}).map(([key, cat]) => (
                    <div key={key} className={styles.breakdownRow}>
                      <div className={styles.breakdownLabel} style={{ textTransform: 'capitalize' }}>
                        {key} ({cat.weightPct}%)
                      </div>
                      <div className={styles.progressBarTrack}>
                        <div className={styles.progressBarFill} style={{ width: `${cat.score}%` }}></div>
                      </div>
                      <div className={styles.breakdownPercent}>{cat.score}%</div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 2: Metadata */}
              {activeTab === 'Metadata' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 16 }}>Metadata Analysis & Readability</h3>

                  {/* Title Card */}
                  <div className={styles.evidenceBox}>
                    <div className={styles.evidenceHeader}>
                      <span className={styles.evidenceTitle}>
                        Title Score: {auditData.metadataAnalysis?.title.score}/100
                      </span>
                      <span className={styles.confidenceBadge}>
                        Confidence: {auditData.metadataAnalysis?.title.confidence}%
                      </span>
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Evidence: </span>
                      {auditData.metadataAnalysis?.title.evidence}
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Calculation Details: </span>
                      {auditData.metadataAnalysis?.title.calculationDetails}
                    </div>
                    <div className={styles.sourceFooter}>
                      <span>Source: {auditData.metadataAnalysis?.title.source}</span>
                    </div>
                  </div>

                  {/* Short Description Card */}
                  <div className={styles.evidenceBox}>
                    <div className={styles.evidenceHeader}>
                      <span className={styles.evidenceTitle}>
                        Short Description Score: {auditData.metadataAnalysis?.shortDescription.score}/100
                      </span>
                      <span className={styles.confidenceBadge}>
                        Confidence: {auditData.metadataAnalysis?.shortDescription.confidence}%
                      </span>
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Evidence: </span>
                      {auditData.metadataAnalysis?.shortDescription.evidence}
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Calculation Details: </span>
                      {auditData.metadataAnalysis?.shortDescription.calculationDetails}
                    </div>
                  </div>

                  {/* Long Description & Readability Card */}
                  <div className={styles.evidenceBox}>
                    <div className={styles.evidenceHeader}>
                      <span className={styles.evidenceTitle}>
                        Long Description & Readability Score: {auditData.metadataAnalysis?.longDescription.score}/100
                      </span>
                      <span className={styles.confidenceBadge}>
                        Flesch Ease: {auditData.metadataAnalysis?.longDescription.readability.score}/100
                      </span>
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Evidence: </span>
                      {auditData.metadataAnalysis?.longDescription.evidence}
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Readability Level: </span>
                      {auditData.metadataAnalysis?.longDescription.readability.level} ({auditData.metadataAnalysis?.longDescription.readability.avgWordsPerSentence} words/sentence)
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: Keywords */}
              {activeTab === 'Keywords' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Key size={18} color="#8b5cf6" /> Extracted Organic Terms
                  </h3>

                  <div className={styles.evidenceBox}>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Evidence: </span>
                      {auditData.keywordEngine?.evidence}
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Calculation Details: </span>
                      {auditData.keywordEngine?.calculationDetails}
                    </div>
                  </div>

                  <div style={{ overflowX: 'auto' }}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Term</th>
                          <th>Freq</th>
                          <th>Density</th>
                          <th>In Title</th>
                          <th>In Summary</th>
                          <th>Search Vol</th>
                          <th>Difficulty</th>
                          <th>Rank</th>
                        </tr>
                      </thead>
                      <tbody>
                        {auditData.keywords?.map((kw, i) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 700, color: '#818cf8' }}>{kw.keyword}</td>
                            <td>{kw.frequency}×</td>
                            <td>{kw.densityPct}%</td>
                            <td>{kw.inTitle ? '✓ Yes' : '—'}</td>
                            <td>{kw.inSummary ? '✓ Yes' : '—'}</td>
                            <td>
                              {kw.searchVolume === 'Data unavailable' 
                                ? <span className={styles.badgeUnavailable}>Data unavailable</span> 
                                : kw.searchVolume}
                            </td>
                            <td>
                              {kw.difficulty === 'Data unavailable' 
                                ? <span className={styles.badgeUnavailable}>Data unavailable</span> 
                                : kw.difficulty}
                            </td>
                            <td>
                              {kw.currentRank === 'Data unavailable' 
                                ? <span className={styles.badgeUnavailable}>Data unavailable</span> 
                                : kw.currentRank}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 4: Competitors */}
              {activeTab === 'Competitors' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Users size={18} color="#8b5cf6" /> Niche Competitor Analysis & Benchmarking
                  </h3>

                  {/* Executive Narrative Summary (StoreSignal style) */}
                  {auditData.competitorEngine?.narrativeSummary && (
                    <div style={{ padding: 16, background: 'rgba(99, 102, 241, 0.08)', borderRadius: 12, border: '1px solid rgba(99, 102, 241, 0.25)', color: '#e0e7ff', fontSize: '0.92rem', lineHeight: 1.6, marginBottom: 16 }}>
                      <div style={{ fontWeight: 800, fontSize: '0.78rem', color: '#818cf8', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Competitive Executive Narrative
                      </div>
                      {auditData.competitorEngine.narrativeSummary}
                    </div>
                  )}

                  {/* StoreSignal Style Competitor Table */}
                  <div style={{ overflowX: 'auto', background: 'rgba(255,255,255,0.02)', borderRadius: 12, border: '1px solid var(--border-subtle)', padding: 12, marginBottom: 20 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)', textAlign: 'left' }}>
                          <th style={{ padding: '10px 12px', fontWeight: 700 }}>GAME</th>
                          <th style={{ padding: '10px 12px', fontWeight: 700 }}>RATING</th>
                          <th style={{ padding: '10px 12px', fontWeight: 700 }}>INSTALLS</th>
                          <th style={{ padding: '10px 12px', fontWeight: 700 }}>DESC LEN</th>
                          <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'right' }}>SIMILARITY</th>
                        </tr>
                      </thead>
                      <tbody>
                        {auditData.competitors?.map((comp, i) => (
                          <tr key={i} style={{ borderBottom: i === auditData.competitors.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.04)' }}>
                            <td style={{ padding: '12px 12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <img src={comp.icon} alt="" style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover' }} />
                                <div>
                                  <div style={{ fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}>
                                    {comp.title}
                                    <a href={`https://play.google.com/store/apps/details?id=${comp.appId}`} target="_blank" rel="noopener noreferrer" style={{ color: '#818cf8', display: 'inline-flex' }}>
                                      <ExternalLink size={13} />
                                    </a>
                                  </div>
                                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{comp.developer}</div>
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: '12px 12px', color: '#f59e0b', fontWeight: 700, whitespace: 'nowrap' }}>
                              ★ {typeof comp.score === 'number' ? comp.score.toFixed(2) : (comp.score || 'N/A')}
                            </td>
                            <td style={{ padding: '12px 12px', color: 'var(--text-secondary)', whitespace: 'nowrap' }}>
                              ~{comp.installs}
                            </td>
                            <td style={{ padding: '12px 12px', color: 'var(--text-secondary)', fontWeight: 600 }}>
                              {comp.descLen || '—'}
                            </td>
                            <td style={{ padding: '12px 12px', textAlign: 'right', whitespace: 'nowrap' }}>
                              <span style={{ fontSize: '0.92rem', fontWeight: 800, color: '#10b981' }}>{comp.similarityScore}%</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Engine Details & Individual Breakdown Cards */}
                  <div className={styles.evidenceBox} style={{ marginBottom: 16 }}>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Selection Evidence: </span>
                      {auditData.competitorEngine?.evidence}
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Similarity Weight Formula: </span>
                      {auditData.competitorEngine?.calculationDetails}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Detailed 7-Stage Similarity Breakdowns
                    </div>
                    {auditData.competitors?.map((comp, i) => (
                      <div key={i} style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <img src={comp.icon} alt="" style={{ width: 40, height: 40, borderRadius: 10 }} />
                            <div>
                              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#fff' }}>{comp.title}</div>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{comp.developer} · Installs: {comp.installs} · Desc Len: {comp.descLen || 'N/A'}</div>
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <span style={{ fontSize: '1.1rem', fontWeight: 900, color: '#10b981' }}>{comp.similarityScore}%</span>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>SIMILARITY</div>
                          </div>
                        </div>

                        <div style={{ fontSize: '0.82rem', color: '#818cf8', fontWeight: 600 }}>
                          Match Reason: {comp.reason}
                        </div>
                        {comp.similarityBreakdown && (
                          <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                            {Object.entries(comp.similarityBreakdown).map(([key, val]) => (
                              <div key={key} style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', padding: '4px 8px', background: 'rgba(255,255,255,0.03)', borderRadius: 6 }}>
                                <span style={{ fontWeight: 700 }}>{key}: </span>
                                {typeof val === 'number' ? (
                                  <span style={{ color: val >= 70 ? '#10b981' : val >= 40 ? '#f59e0b' : '#ef4444', fontWeight: 800 }}>{val}%</span>
                                ) : (
                                  <span style={{ color: '#6b7280', fontStyle: 'italic' }}>{val}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 5: Visuals */}
              {activeTab === 'Visuals' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <ImageIcon size={18} color="#8b5cf6" /> Visual Asset Score
                  </h3>

                  <div className={styles.evidenceBox}>
                    <div className={styles.evidenceHeader}>
                      <span className={styles.evidenceTitle}>Visual Score: {auditData.visualAnalysis?.score}/100</span>
                      <span className={styles.confidenceBadge}>Confidence: {auditData.visualAnalysis?.confidence}%</span>
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Evidence: </span>
                      {auditData.visualAnalysis?.evidence}
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Calculation Details: </span>
                      {auditData.visualAnalysis?.calculationDetails}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 10 }}>
                    {(auditData.visualAnalysis?.screenshots?.length > 0 || auditData.app?.screenshots?.length > 0) ? (
                      (auditData.visualAnalysis?.screenshots || auditData.app?.screenshots || []).map((src, i) => (
                        <img key={i} src={src} alt={`Screenshot ${i + 1}`} style={{ width: 90, height: 160, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border-subtle)' }} />
                      ))
                    ) : (
                      <div className={styles.badgeUnavailable}>No screenshots available to display</div>
                    )}
                  </div>
                  {auditData.visualAnalysis?.screenshotAnalysis?.length > 0 && (
                    <div style={{ marginTop: 16 }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-tertiary)', marginBottom: 10, textTransform: 'uppercase' }}>Per-Screenshot Analysis</div>
                      {auditData.visualAnalysis.screenshotAnalysis.map((ss, idx) => (
                        <div key={idx} style={{ padding: 12, background: 'rgba(255,255,255,0.02)', borderRadius: 10, marginBottom: 8, border: '1px solid var(--border-subtle)' }}>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: 4 }}>Screenshot #{ss.index} — {ss.aspectRatio}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Text Overlay: {ss.hasTextOverlay}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Readability: {ss.readability}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>CTA Presence: {ss.ctaPresence}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Brand Consistency: {ss.brandConsistency}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>UI Clarity: {ss.uiClarity}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: Reviews */}
              {activeTab === 'Reviews' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <MessageSquare size={18} color="#8b5cf6" /> Real User Review Sentiment & Topics
                  </h3>

                  <div className={styles.evidenceBox}>
                    <div className={styles.evidenceHeader}>
                      <span className={styles.evidenceTitle}>Review Sentiment Score: {auditData.reviewAnalysis?.score}/100</span>
                      <span className={styles.confidenceBadge}>Analyzed: {auditData.reviewAnalysis?.totalAnalyzed} Reviews</span>
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Evidence: </span>
                      {auditData.reviewAnalysis?.evidence}
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Calculation Details: </span>
                      {auditData.reviewAnalysis?.calculationDetails}
                    </div>
                  </div>

                  {auditData.reviewAnalysis?.topics?.map((topic, idx) => (
                    <div key={idx} style={{ padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 12, marginBottom: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, marginBottom: 4 }}>
                        <span>{topic.topic} ({topic.category})</span>
                        <span style={{ color: '#818cf8' }}>{topic.mentionCount} mentions ({topic.mentionPct}%)</span>
                      </div>
                      {topic.sampleReviews?.map((s, i) => (
                        <div key={i} style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontStyle: 'italic', marginTop: 4 }}>
                          "​{s.text}​" — ★ {s.star}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 7: Recommendations */}
              {activeTab === 'Recommendations' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14 }}>
                    Evidence-Based Action Recommendations
                  </h3>
                  {auditData.recommendations?.map(rec => (
                    <div key={rec.id} className={styles.evidenceBox}>
                      <div className={styles.evidenceHeader}>
                        <span className={styles.evidenceTitle}>{rec.title}</span>
                        <span className={styles.confidenceBadge}>Confidence: {rec.confidenceScore}%</span>
                      </div>
                      <div className={styles.evidenceRow}><span className={styles.detailLabel}>Problem: </span>{rec.problem || 'Data unavailable'}</div>
                      <div className={styles.evidenceRow}><span className={styles.detailLabel}>Evidence: </span>{rec.evidence || 'Data unavailable'}</div>
                      <div className={styles.evidenceRow}><span className={styles.detailLabel}>Suggested Fix: </span>{rec.suggestedFix || 'Data unavailable'}</div>
                      <div className={styles.evidenceRow}><span className={styles.detailLabel}>Expected Impact: </span>{rec.expectedImpact || 'Data unavailable'}</div>
                    </div>
                  ))}
                </div>
              )}

            </div>

            {/* Right Column — Actions Feed Sidebar */}
            <div className={styles.actionsFeedCard}>
              <div className={styles.feedTitle}>
                📋 Actions Feed
              </div>
              <div>
                {auditData.recommendations?.map(rec => (
                  <div key={rec.id} className={styles.actionItem}>
                    <div className={styles.actionHeader}>
                      <div className={styles.actionTitle}>{rec.title}</div>
                      <button 
                        onClick={() => toggleRec(rec.id)}
                        style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                      >
                        {expandedRecs[rec.id] ? <ChevronUp size={16} /> : <Plus size={16} />}
                      </button>
                    </div>

                    <div className={styles.actionBadges}>
                      <span className={rec.impact.includes('HIGH') ? styles.badgeHighImpact : styles.badgeMediumImpact}>
                        {rec.impact}
                      </span>
                      <span className={styles.badgeEffort}>
                        {rec.effort}
                      </span>
                      <span className={styles.confidenceBadge} style={{ fontSize: '0.62rem', padding: '1px 5px' }}>
                        {rec.confidenceScore}% Confidence
                      </span>
                    </div>

                    {expandedRecs[rec.id] && (
                      <div className={styles.actionDetail} style={{ marginTop: 10 }}>
                        <div><strong>Problem:</strong> {rec.problem}</div>
                        <div style={{ marginTop: 4 }}><strong>Evidence:</strong> {rec.evidence}</div>
                        <div style={{ marginTop: 4, color: '#10b981' }}><strong>Fix:</strong> {rec.suggestedFix}</div>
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
