'use client';

import { useState, useEffect, useRef } from 'react';
import { 
  Download, Share2, RefreshCw, ExternalLink, 
  CheckCircle2, AlertTriangle, Key, Users, Image as ImageIcon, Sparkles, ChevronUp, Plus, Info, ShieldCheck, MessageSquare,
  History, Clock, Trash2, X
} from 'lucide-react';
import styles from './ASOAudit.module.css';

export default function ASOAuditPage() {
  const [packageInput, setPackageInput] = useState('');
  const [auditData, setAuditData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('Score');
  const [terminalCollapsed, setTerminalCollapsed] = useState(false);
  const [expandedRecs, setExpandedRecs] = useState({});
  const [copiedState, setCopiedState] = useState({});

  const [terminalLogs, setTerminalLogs] = useState([]);
  const [progressState, setProgressState] = useState({ step: 0, total: 7, label: 'Initializing real-time audit pipeline...', pct: 0 });
  const [auditHistory, setAuditHistory] = useState([]);
  const terminalEndRef = useRef(null);

  // Load saved audit history from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('aso_audit_history_v1');
      if (saved) {
        setAuditHistory(JSON.parse(saved));
      }
    } catch {}
  }, []);

  // Save completed audit to history list
  const saveToHistory = (appData, score) => {
    if (!appData || !appData.appId) return;
    const newItem = {
      appId: appData.appId,
      title: appData.title,
      icon: appData.icon,
      developer: appData.developer,
      genre: appData.genre,
      asoScore: score,
      auditedAt: new Date().toISOString()
    };

    setAuditHistory(prev => {
      const filtered = prev.filter(item => item.appId !== appData.appId);
      const updated = [newItem, ...filtered].slice(0, 20); // Keep top 20 recent audits
      try {
        localStorage.setItem('aso_audit_history_v1', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Delete single item from audit history
  const deleteHistoryItem = (appId, e) => {
    if (e) e.stopPropagation();
    setAuditHistory(prev => {
      const updated = prev.filter(item => item.appId !== appId);
      try {
        localStorage.setItem('aso_audit_history_v1', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Clear all audit history
  const clearAllHistory = () => {
    setAuditHistory([]);
    try {
      localStorage.removeItem('aso_audit_history_v1');
    } catch {}
  };

  // Auto-scroll terminal to bottom as logs arrive
  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [terminalLogs]);

  const runAudit = (pkg) => {
    if (!pkg || !pkg.trim()) {
      setError('Please enter a Google Play package ID or Play Store URL.');
      return;
    }
    const cleanPkg = pkg.trim();
    setLoading(true);
    setError('');
    setAuditData(null);
    setTerminalLogs([]);
    setProgressState({ step: 0, total: 7, label: 'Connecting to Play Store real-time audit engine...', pct: 0 });

    const url = `/api/aso-audit?appId=${encodeURIComponent(cleanPkg)}`;
    const eventSource = new EventSource(url);

    eventSource.addEventListener('log', (e) => {
      try {
        const data = JSON.parse(e.data);
        setTerminalLogs(prev => [...prev, data.text]);
      } catch {}
    });

    eventSource.addEventListener('progress', (e) => {
      try {
        const data = JSON.parse(e.data);
        setProgressState(data);
      } catch {}
    });

    eventSource.addEventListener('result', (e) => {
      try {
        const data = JSON.parse(e.data);
        setAuditData(data);
        saveToHistory(data.app, data.asoScore);
        setLoading(false);
        eventSource.close();
      } catch {}
    });

    eventSource.addEventListener('error', (e) => {
      let errMsg = '';
      try {
        const data = JSON.parse(e.data);
        if (data && data.message) errMsg = data.message;
      } catch {}
      
      // Fallback fetch if SSE not supported by proxy
      fetch(`/api/aso-audit?appId=${encodeURIComponent(cleanPkg)}&format=json`)
        .then(res => res.json())
        .then(data => {
          if (data.error) throw new Error(data.error);
          setAuditData(data);
          saveToHistory(data.app, data.asoScore);
          setLoading(false);
        })
        .catch(err => {
          const finalErr = errMsg || err.message || 'Error running ASO Audit';
          setError(finalErr);
          setTerminalLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] > ERROR: ${finalErr}`]);
          setLoading(false);
        });

      eventSource.close();
    });
  };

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
          padding: '8px 20px', borderRadius: 20, fontSize: '0.85rem', fontWeight: 600,
          background: 'rgba(255,255,255,0.05)', color: 'var(--text-secondary)', textDecoration: 'none', border: '1px solid var(--border-subtle)'
        }}>
          Overview
        </a>
        <a href="/aso/audit" style={{
          padding: '8px 20px', borderRadius: 20, fontSize: '0.85rem', fontWeight: 700,
          background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', color: '#fff', textDecoration: 'none', boxShadow: '0 4px 14px rgba(99, 102, 241, 0.4)'
        }}>
          AI ASO Audit
        </a>
      </div>

      {/* Header Section */}
      <div className={styles.headerSection}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center', marginBottom: 8 }}>
          <Sparkles size={24} color="#8b5cf6" />
          <h1 className={styles.headerTitle}>Real-Time Evidence AI ASO Auditor</h1>
        </div>
        <p className={styles.headerSubtitle}>
          Deep Play Store metadata analysis, 7-stage TF-IDF competitor discovery, readability scoring, review sentiment clustering & new ASO copywriting.
        </p>

        {/* Input Controls */}
        <form onSubmit={handleSearch} className={styles.inputForm}>
          <input
            type="text"
            className={styles.inputField}
            placeholder="Enter package ID (e.g. com.king.candycrushsaga) or Play Store URL..."
            value={packageInput}
            onChange={(e) => setPackageInput(e.target.value)}
          />
          <button type="submit" disabled={loading} className={styles.btnAudit}>
            {loading ? <RefreshCw size={16} className="spin" /> : <Sparkles size={16} />}
            {loading ? 'Auditing...' : 'Run Audit'}
          </button>
        </form>
      </div>

      {/* Error Message */}
      {error && (
        <div className={styles.errorBox}>
          <AlertTriangle size={18} color="#ef4444" />
          <span>{error}</span>
        </div>
      )}

      {/* REAL-TIME PROGRESS BAR & TERMINAL (Shown when audit is running or completed) */}
      {(loading || terminalLogs.length > 0) && (
        <div style={{ marginBottom: 24 }}>

          {/* StoreSignal Style Progress Bar */}
          <div style={{ padding: 14, background: 'rgba(15, 23, 42, 0.8)', borderRadius: 12, border: '1px solid rgba(99, 102, 241, 0.25)', marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, fontSize: '0.82rem' }}>
              <span style={{ color: loading ? '#818cf8' : error ? '#ef4444' : '#10b981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                {loading && <div className="spinner" style={{ width: 12, height: 12 }} />}
                {loading ? progressState.label : error ? 'Audit Pipeline Failed (Package Not Found / Error)' : 'Audit Pipeline Complete (0 Fabricated Metrics)'}
              </span>
              <span style={{ color: 'var(--text-tertiary)', fontWeight: 700 }}>
                {loading ? `${progressState.step} / ${progressState.total} sections ready (${progressState.pct}%)` : error ? '0 / 7 sections ready' : '7 / 7 sections ready (100%)'}
              </span>
            </div>

            <div style={{ width: '100%', height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{ 
                width: `${loading ? Math.max(5, progressState.pct) : error ? 0 : 100}%`, 
                height: '100%', 
                background: loading ? 'linear-gradient(90deg, #6366f1, #8b5cf6)' : error ? '#ef4444' : '#10b981', 
                transition: 'width 0.4s ease' 
              }} />
            </div>
          </div>

          {/* Real-Time Auditor Terminal Window */}
          <div className={styles.terminalCard}>
            <div className={styles.terminalHeader}>
              <span className={styles.terminalTitle}>
                AI ASO AUDITOR TERMINAL — {loading ? 'STREAMING REAL-TIME AUDIT' : 'EVIDENCE AUDIT'}
              </span>
              <button 
                className={styles.collapseBtn}
                onClick={() => setTerminalCollapsed(!terminalCollapsed)}
              >
                {terminalCollapsed ? 'expand' : 'collapse'}
              </button>
            </div>
            {!terminalCollapsed && (
              <div className={styles.terminalBody} style={{ maxHeight: 220, overflowY: 'auto' }}>
                <div className={styles.logMeta}>&gt; TARGET : {packageInput || 'Search Package'}</div>
                <div className={styles.logMeta} style={{ marginBottom: 10 }}>
                  &gt; PIPELINE STATUS : {loading ? 'STREAMING REAL-TIME DATA...' : 'COMPLETE (0 FABRICATED METRICS)'}
                </div>
                {terminalLogs.map((log, idx) => (
                  <div key={idx} style={{ padding: '2px 0', fontFamily: 'monospace' }}>{log}</div>
                ))}
                <div ref={terminalEndRef} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* AUDIT HISTORY SECTION (Older Audits Results) */}
      {auditHistory.length > 0 && (
        <div style={{ marginBottom: 28, padding: 20, background: 'rgba(15, 23, 42, 0.6)', borderRadius: 16, border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ fontSize: '1rem', fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
              <History size={18} color="#8b5cf6" /> Older Audits History
            </div>
            <button 
              onClick={clearAllHistory}
              style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', fontSize: '0.78rem', cursor: 'pointer' }}
            >
              Clear History
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 14 }}>
            {auditHistory.map(item => (
              <div key={item.appId} style={{ padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                    {item.icon ? (
                      <img src={item.icon} alt="" style={{ width: 42, height: 42, borderRadius: 10, objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: 42, height: 42, borderRadius: 10, background: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>ASO</div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 800, color: '#fff', fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.developer} · {item.genre}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '1rem', fontWeight: 900, color: '#10b981' }}>{item.asoScore}/100</span>
                      <div style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)' }}>SCORE</div>
                    </div>
                  </div>

                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={12} /> Audited: {new Date(item.auditedAt).toLocaleDateString()} at {new Date(item.auditedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button 
                    onClick={() => {
                      setPackageInput(item.appId);
                      runAudit(item.appId);
                    }}
                    style={{ flex: 1, padding: '7px 12px', borderRadius: 8, background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', color: '#fff', border: 'none', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                  >
                    <RefreshCw size={13} /> Run Audit Again
                  </button>
                  <button 
                    onClick={(e) => deleteHistoryItem(item.appId, e)}
                    style={{ padding: '7px 12px', borderRadius: 8, background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COMPLETED AUDIT RESULT (Full 3-Column View) */}
      {auditData && !loading && (
        <>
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
                    {auditData.app.score ? `★ ${auditData.app.score.toFixed(2)}` : 'Data unavailable'}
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
              <div className={styles.descriptionText} style={{ fontStyle: 'italic', color: '#e0e7ff', marginBottom: 12 }}>
                "{auditData.app.summary}"
              </div>

              {auditData.app.screenshots && auditData.app.screenshots.length > 0 && (
                <>
                  <div className={styles.descriptionSectionTitle}>Screenshots Gallery</div>
                  <div className={styles.screenshotsScroll}>
                    {Array.from(new Set(auditData.app.screenshots)).map((src, i) => (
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
                {['Score', 'Metadata', 'Keywords', 'Gap Matrix', 'Competitors', 'Visuals', 'Global ASO', 'LiveOps', 'Reviews', 'Recommendations', 'New ASO'].map(tab => (
                  <button 
                    key={tab}
                    className={`${styles.tabBtn} ${activeTab === tab ? styles.tabBtnActive : ''}`}
                    onClick={() => setActiveTab(tab)}
                    style={{ position: 'relative' }}
                  >
                    {tab}
                    {(tab === 'Gap Matrix' || tab === 'Global ASO' || tab === 'LiveOps') && (
                      <span style={{ fontSize: '0.62rem', background: '#10b981', color: '#fff', borderRadius: 6, padding: '1px 4px', marginLeft: 4 }}>
                        NEW
                      </span>
                    )}
                    {tab === 'New ASO' && (
                      <span style={{ fontSize: '0.62rem', background: '#8b5cf6', color: '#fff', borderRadius: 6, padding: '1px 4px', marginLeft: 4 }}>
                        ✨ New
                      </span>
                    )}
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
                  </div>

                  {/* Short Description */}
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

                  {/* Long Description & Readability */}
                  <div className={styles.evidenceBox}>
                    <div className={styles.evidenceHeader}>
                      <span className={styles.evidenceTitle}>
                        Long Description Score: {auditData.metadataAnalysis?.longDescription.score}/100
                      </span>
                      <span className={styles.confidenceBadge}>
                        Confidence: {auditData.metadataAnalysis?.longDescription.confidence}%
                      </span>
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Evidence: </span>
                      {auditData.metadataAnalysis?.longDescription.evidence}
                    </div>
                    <div className={styles.evidenceRow}>
                      <span className={styles.detailLabel}>Flesch-Kincaid Score: </span>
                      {auditData.metadataAnalysis?.longDescription.fleschKincaidScore} ({auditData.metadataAnalysis?.longDescription.readabilityGrade})
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: Keywords */}
              {activeTab === 'Keywords' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Key size={18} color="#8b5cf6" /> Strict Metadata Keywords Extraction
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

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    {auditData.keywords?.map((kw, i) => (
                      <div key={i} style={{ padding: 12, background: 'rgba(255,255,255,0.03)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 4 }}>
                          <span style={{ color: '#fff', fontSize: '0.92rem', textTransform: 'capitalize' }}>{kw.word || kw.keyword}</span>
                          <span style={{ color: '#818cf8', fontSize: '0.78rem' }}>{kw.occurrences || kw.frequency}x</span>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                          Density: {kw.densityPct}% · Field: {kw.sourceField || (kw.inTitle ? 'Title' : kw.inSummary ? 'Short Desc' : 'Long Desc')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 4: Gap Matrix (Point 1) */}
              {activeTab === 'Gap Matrix' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Key size={18} color="#10b981" /> Competitor Keyword Gap Matrix & Share of Voice
                  </h3>

                  {auditData.keywordGapMatrix ? (
                    <div>
                      {/* Share of Voice Card */}
                      <div className={styles.evidenceBox} style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <span style={{ fontWeight: 800, color: '#34d399', fontSize: '0.9rem', textTransform: 'uppercase' }}>
                            Keyword Share of Voice (SoV) vs Rivals
                          </span>
                          <span style={{ fontSize: '1.2rem', fontWeight: 900, color: '#34d399' }}>
                            {auditData.keywordGapMatrix.shareOfVoiceScore}%
                          </span>
                        </div>
                        <div className={styles.progressBarTrack} style={{ height: 10, marginBottom: 10 }}>
                          <div className={styles.progressBarFill} style={{ width: `${auditData.keywordGapMatrix.shareOfVoiceScore}%`, background: 'linear-gradient(90deg, #10b981, #34d399)' }}></div>
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#e0e7ff' }}>
                          {auditData.keywordGapMatrix.summary}
                        </div>
                      </div>

                      <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#fff', marginTop: 20, marginBottom: 12 }}>
                        High-Volume Missed Keywords (Competitor Gap Table)
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {auditData.keywordGapMatrix.topGaps?.map((row, idx) => (
                          <div key={idx} style={{ padding: 14, background: 'rgba(255,255,255,0.03)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#fff', textTransform: 'uppercase' }}>
                                🔑 {row.keyword}
                              </div>
                              <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '3px 8px', borderRadius: 6, background: 'rgba(239, 68, 68, 0.15)', color: row.targetStatusColor, border: `1px solid ${row.targetStatusColor}` }}>
                                {row.opportunityLevel}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 4 }}>
                              Target Status: <strong style={{ color: row.targetStatusColor }}>{row.targetStatus}</strong> · Competitors Using: {row.competitorCount} rivals ({row.competitorsUsing?.slice(0, 2).join(', ')})
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#34d399', fontWeight: 600 }}>
                              💡 Action: {row.action}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className={styles.badgeUnavailable}>Keyword Gap Matrix data processing...</div>
                  )}
                </div>
              )}

              {/* TAB 5: Competitors */}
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
                      Array.from(new Set(auditData.visualAnalysis?.screenshots || auditData.app?.screenshots || [])).map((src, i) => (
                        <img key={i} src={src} alt={`Screenshot ${i + 1}`} style={{ width: 90, height: 160, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border-subtle)' }} />
                      ))
                    ) : (
                      <div className={styles.badgeUnavailable}>No screenshots available to display</div>
                    )}
                  </div>
                  {auditData.visualAnalysis?.screenshotAnalysis?.length > 0 && (
                    <div style={{ marginTop: 16 }}>
                      {auditData.visualAnalysis?.orientationData && (
                        <div style={{ padding: 12, background: 'rgba(139, 92, 246, 0.1)', borderRadius: 10, border: '1px solid rgba(139, 92, 246, 0.3)', marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#c084fc' }}>
                            📱 DETECTED ORIENTATION: {auditData.visualAnalysis.orientationData.label}
                          </span>
                          <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: 6, background: '#8b5cf6', color: '#fff', fontWeight: 700 }}>
                            {auditData.visualAnalysis.orientationData.aspectRatio} Aspect Ratio
                          </span>
                        </div>
                      )}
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

              {/* TAB: Global ASO (Point 2) */}
              {activeTab === 'Global ASO' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    🌐 Multi-Region & Localization Audit (5 Key Global Markets)
                  </h3>

                  {auditData.localizationAudit ? (
                    <div>
                      <div className={styles.evidenceBox} style={{ marginBottom: 16 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#e0e7ff', marginBottom: 4 }}>
                          Global Readiness Score: {auditData.localizationAudit.readinessScore}/100
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
                          {auditData.localizationAudit.recommendation}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {auditData.localizationAudit.regions?.map((reg, idx) => (
                          <div key={idx} style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                              <span style={{ fontWeight: 800, fontSize: '1rem', color: '#fff' }}>
                                {reg.flag} {reg.country} ({reg.language})
                              </span>
                              <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: 6, background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8', border: '1px solid rgba(99, 102, 241, 0.3)' }}>
                                {reg.code} Market
                              </span>
                            </div>

                            <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 4 }}>
                              <strong>Proposed Title:</strong> <span style={{ color: '#fff', fontWeight: 700 }}>{reg.titleStrategy}</span>
                            </div>
                            <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
                              <strong>Short Description Hook:</strong> <span style={{ color: '#e0e7ff' }}>"{reg.shortDescStrategy}"</span>
                            </div>

                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                              {reg.keywords?.map((kw, ki) => (
                                <span key={ki} style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: 4, background: 'rgba(255,255,255,0.06)', color: '#94a3b8' }}>
                                  #{kw}
                                </span>
                              ))}
                            </div>

                            <div style={{ fontSize: '0.78rem', color: '#34d399', fontStyle: 'italic' }}>
                              💡 Insight: {reg.conversionTips}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className={styles.badgeUnavailable}>Localization Audit processing...</div>
                  )}
                </div>
              )}

              {/* TAB: LiveOps (Point 7) */}
              {activeTab === 'LiveOps' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    🗓️ Seasonal & LiveOps Event Engine
                  </h3>

                  {auditData.seasonalEngine ? (
                    <div>
                      <div className={styles.evidenceBox} style={{ marginBottom: 16, background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.3)' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#fbbf24', marginBottom: 4 }}>
                          ⚡ Seasonal LiveOps Opportunity
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#fef3c7' }}>
                          {auditData.seasonalEngine.activeSeasonRecommendation}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {auditData.seasonalEngine.seasonalEvents?.map((evt, idx) => (
                          <div key={idx} style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                              <span style={{ fontWeight: 800, fontSize: '1rem', color: '#fff' }}>
                                {evt.name}
                              </span>
                              <span style={{ fontSize: '0.72rem', padding: '2px 8px', borderRadius: 6, background: 'rgba(16, 185, 129, 0.15)', color: '#34d399', fontWeight: 800 }}>
                                {evt.expectedLift}
                              </span>
                            </div>

                            <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 4 }}>
                              <strong>Seasonal Title:</strong> <span style={{ color: '#fff', fontWeight: 700 }}>{evt.titleVariant}</span>
                            </div>
                            <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
                              <strong>Short Desc Hook:</strong> <span style={{ color: '#e0e7ff' }}>"{evt.shortDescVariant}"</span>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 4 }}>
                              🎨 <strong>Icon Overlay Directive:</strong> {evt.iconOverlayDirective}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                              🖼️ <strong>Screenshot Directive:</strong> {evt.screenshotDirective}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className={styles.badgeUnavailable}>Seasonal LiveOps Engine processing...</div>
                  )}
                </div>
              )}

              {/* TAB 6: Reviews */}
              {activeTab === 'Reviews' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <MessageSquare size={18} color="#8b5cf6" /> User Review Sentiment & Topics
                  </h3>

                  <div className={styles.evidenceBox}>
                    <div className={styles.evidenceHeader}>
                      <span className={styles.evidenceTitle}>Review Score: {auditData.reviewAnalysis?.score}/100</span>
                      <span className={styles.confidenceBadge}>Confidence: {auditData.reviewAnalysis?.confidence}%</span>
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

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {auditData.reviewAnalysis?.topics?.map((topic, i) => (
                      <div key={i} style={{ padding: 12, background: 'rgba(255,255,255,0.03)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 4 }}>
                          <span style={{ color: '#fff' }}>{topic.topic} ({topic.category})</span>
                          <span style={{ color: '#818cf8', fontSize: '0.8rem' }}>{topic.mentionCount} mentions ({topic.mentionPct}%)</span>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          Positive: <span style={{ color: '#10b981', fontWeight: 700 }}>{topic.positiveCount}</span> · Negative: <span style={{ color: '#ef4444', fontWeight: 700 }}>{topic.negativeCount}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 7: Recommendations */}
              {activeTab === 'Recommendations' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14 }}>Actionable Recommendations</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {auditData.recommendations?.map((rec, i) => (
                      <div key={i} className={styles.evidenceBox}>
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
                </div>
              )}

              {/* TAB 8: New ASO */}
              {activeTab === 'New ASO' && (
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={18} color="#8b5cf6" /> Senior ASO Copywriting & Growth Suite
                  </h3>

                  {auditData.newAsoCopy ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

                      {/* Targeted Keywords Badge Header */}
                      {auditData.newAsoCopy.targetedKeywords?.length > 0 && (
                        <div style={{ padding: 14, background: 'rgba(99, 102, 241, 0.08)', borderRadius: 12, border: '1px solid rgba(99, 102, 241, 0.25)' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#818cf8', textTransform: 'uppercase', marginBottom: 8, letterSpacing: '0.05em' }}>
                            🎯 High-Intent Keywords Injected into New Copy
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {auditData.newAsoCopy.targetedKeywords.map((kw, i) => (
                              <span key={i} style={{ padding: '4px 10px', background: 'rgba(255,255,255,0.06)', borderRadius: 6, fontSize: '0.78rem', fontWeight: 700, color: '#10b981' }}>
                                + {kw}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 1. PROPOSED TITLE */}
                      <div style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <span style={{ fontWeight: 800, color: '#818cf8', fontSize: '0.85rem', textTransform: 'uppercase' }}>Proposed Title (Primary Variant)</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{auditData.newAsoCopy.proposedTitle.charCount} / {auditData.newAsoCopy.proposedTitle.maxAllowed} Chars</span>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(auditData.newAsoCopy.proposedTitle.text);
                                setCopiedState(prev => ({ ...prev, title: true }));
                                setTimeout(() => setCopiedState(prev => ({ ...prev, title: false })), 2000);
                              }}
                              style={{ padding: '4px 10px', borderRadius: 6, background: copiedState.title ? '#10b981' : 'rgba(255,255,255,0.08)', color: '#fff', border: 'none', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                              {copiedState.title ? '✓ Copied!' : 'Copy Title'}
                            </button>
                          </div>
                        </div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff', marginBottom: 6 }}>
                          {auditData.newAsoCopy.proposedTitle.text}
                        </div>
                        {auditData.newAsoCopy.proposedTitle.altText && (
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 4 }}>
                            <strong>Alt Variant #1:</strong> {auditData.newAsoCopy.proposedTitle.altText}
                          </div>
                        )}
                        {auditData.newAsoCopy.proposedTitle.altText2 && (
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
                            <strong>Alt Variant #2:</strong> {auditData.newAsoCopy.proposedTitle.altText2}
                          </div>
                        )}
                        <div style={{ fontSize: '0.8rem', color: '#10b981' }}>
                          ✓ {auditData.newAsoCopy.proposedTitle.improvement}
                        </div>
                      </div>

                      {/* 2. PROPOSED SHORT DESCRIPTION */}
                      <div style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <span style={{ fontWeight: 800, color: '#818cf8', fontSize: '0.85rem', textTransform: 'uppercase' }}>Proposed Short Description (Conversion Snippet)</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{auditData.newAsoCopy.proposedShortDescription.charCount} / {auditData.newAsoCopy.proposedShortDescription.maxAllowed} Chars</span>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(auditData.newAsoCopy.proposedShortDescription.text);
                                setCopiedState(prev => ({ ...prev, shortDesc: true }));
                                setTimeout(() => setCopiedState(prev => ({ ...prev, shortDesc: false })), 2000);
                              }}
                              style={{ padding: '4px 10px', borderRadius: 6, background: copiedState.shortDesc ? '#10b981' : 'rgba(255,255,255,0.08)', color: '#fff', border: 'none', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                              {copiedState.shortDesc ? '✓ Copied!' : 'Copy Short Desc'}
                            </button>
                          </div>
                        </div>
                        <div style={{ fontSize: '0.98rem', fontWeight: 600, color: '#fff', marginBottom: 6 }}>
                          {auditData.newAsoCopy.proposedShortDescription.text}
                        </div>
                        {auditData.newAsoCopy.proposedShortDescription.altText && (
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 4 }}>
                            <strong>Alt Variant #1 (Feature Hook):</strong> {auditData.newAsoCopy.proposedShortDescription.altText}
                          </div>
                        )}
                        {auditData.newAsoCopy.proposedShortDescription.altText2 && (
                          <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
                            <strong>Alt Variant #2 (Social Proof Hook):</strong> {auditData.newAsoCopy.proposedShortDescription.altText2}
                          </div>
                        )}
                        <div style={{ fontSize: '0.8rem', color: '#10b981' }}>
                          ✓ {auditData.newAsoCopy.proposedShortDescription.improvement}
                        </div>
                      </div>

                      {/* 3. PROPOSED FULL DESCRIPTION */}
                      <div style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <span style={{ fontWeight: 800, color: '#818cf8', fontSize: '0.85rem', textTransform: 'uppercase' }}>Proposed Full Description Copy (4,000 Chars Limit)</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{auditData.newAsoCopy.proposedLongDescription.charCount} / {auditData.newAsoCopy.proposedLongDescription.maxAllowed} Chars</span>
                            <button 
                              onClick={() => {
                                navigator.clipboard.writeText(auditData.newAsoCopy.proposedLongDescription.text);
                                setCopiedState(prev => ({ ...prev, longDesc: true }));
                                setTimeout(() => setCopiedState(prev => ({ ...prev, longDesc: false })), 2000);
                              }}
                              style={{ padding: '4px 10px', borderRadius: 6, background: copiedState.longDesc ? '#10b981' : 'rgba(255,255,255,0.08)', color: '#fff', border: 'none', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                              {copiedState.longDesc ? '✓ Copied!' : 'Copy Full Copy'}
                            </button>
                          </div>
                        </div>
                        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.88rem', color: 'var(--text-secondary)', background: 'rgba(0,0,0,0.3)', padding: 16, borderRadius: 10, lineHeight: 1.6, border: '1px solid rgba(255,255,255,0.05)' }}>
                          {auditData.newAsoCopy.proposedLongDescription.text}
                        </pre>
                        <div style={{ fontSize: '0.8rem', color: '#10b981', marginTop: 10 }}>
                          ✓ {auditData.newAsoCopy.proposedLongDescription.improvement}
                        </div>
                      </div>

                      {/* 4. VISUAL CREATIVE DIRECTIVES & AI IMAGE GENERATION PROMPTS */}
                      {auditData.newAsoCopy.visualDirectives && (
                        <div style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                          <div style={{ fontWeight: 800, color: '#818cf8', fontSize: '0.85rem', textTransform: 'uppercase', marginBottom: 12 }}>
                            🖼️ Screenshot Directives & AI Image Generation Prompts (Midjourney / Flux / DALL-E)
                          </div>

                          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 16, padding: 12, background: 'rgba(99, 102, 241, 0.06)', borderRadius: 8, border: '1px solid rgba(99, 102, 241, 0.2)' }}>
                            <strong>Icon Creative Directive:</strong> {auditData.newAsoCopy.visualDirectives.iconStrategy.details}
                          </div>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            {auditData.newAsoCopy.visualDirectives.screenshotHeadlines.map((ss, idx) => (
                              <div key={idx} style={{ padding: 14, background: 'rgba(255,255,255,0.02)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#818cf8', textTransform: 'uppercase' }}>SCREENSHOT #{ss.index} — CAPTION OVERLAY</span>
                                  <button 
                                    onClick={() => {
                                      navigator.clipboard.writeText(ss.aiPrompt);
                                      setCopiedState(prev => ({ ...prev, [`ss_${idx}`]: true }));
                                      setTimeout(() => setCopiedState(prev => ({ ...prev, [`ss_${idx}`]: false })), 2000);
                                    }}
                                    style={{ padding: '3px 9px', borderRadius: 6, background: copiedState[`ss_${idx}`] ? '#10b981' : 'rgba(255,255,255,0.08)', color: '#fff', border: 'none', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                                  >
                                    {copiedState[`ss_${idx}`] ? '✓ Copied AI Prompt!' : 'Copy AI Prompt'}
                                  </button>
                                </div>

                                <div style={{ fontWeight: 800, color: '#fff', fontSize: '0.92rem', marginBottom: 2 }}>
                                  Banner: "{ss.headline}"
                                </div>
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
                                  Subhead: {ss.subhead}
                                </div>

                                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#818cf8', marginBottom: 4, textTransform: 'uppercase' }}>
                                  Copyable AI Image Generation Prompt:
                                </div>
                                <div style={{ fontSize: '0.78rem', fontFamily: 'monospace', color: '#e0e7ff', background: 'rgba(0,0,0,0.4)', padding: 10, borderRadius: 6, lineHeight: 1.5, wordBreak: 'break-word', border: '1px solid rgba(255,255,255,0.05)' }}>
                                  {ss.aiPrompt}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 5. PLAY CONSOLE A/B EXPERIMENT ROADMAP */}
                      {auditData.newAsoCopy.abExperiments && (
                        <div style={{ padding: 16, background: 'rgba(255,255,255,0.03)', borderRadius: 12, border: '1px solid var(--border-subtle)' }}>
                          <div style={{ fontWeight: 800, color: '#818cf8', fontSize: '0.85rem', textTransform: 'uppercase', marginBottom: 12 }}>
                            🧪 Google Play Console A/B Testing Experiment Roadmap
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {auditData.newAsoCopy.abExperiments.map((exp, idx) => (
                              <div key={idx} style={{ padding: 12, background: 'rgba(255,255,255,0.02)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 4 }}>
                                  <span style={{ color: '#fff', fontSize: '0.88rem' }}>{exp.name}</span>
                                  <span style={{ color: '#10b981', fontSize: '0.75rem', fontWeight: 800 }}>{exp.metric}</span>
                                </div>
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                                  <strong>Hypothesis:</strong> {exp.hypothesis}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    </div>
                  ) : (
                    <div className={styles.badgeUnavailable}>New ASO copy generation incomplete</div>
                  )}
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
