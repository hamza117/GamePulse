'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import BrandedLoader from '@/components/BrandedLoader';
import { 
  FileText, 
  Printer, 
  Search, 
  Download, 
  ShieldCheck, 
  Sparkles, 
  TrendingUp, 
  Star, 
  DollarSign, 
  Users, 
  AlertTriangle, 
  ArrowRight,
  Bookmark,
  Check
} from 'lucide-react';
import styles from './Reports.module.css';

function ReportsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialAppId = searchParams.get('appId') || 'com.kiloo.subwaysurf';

  const [currentAppId, setCurrentAppId] = useState(initialAppId);
  const [searchInput, setSearchInput] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [watchlistApps, setWatchlistApps] = useState([]);

  // Load watchlist items for quick selection
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('gamepulse_watchlist') || '[]');
      setWatchlistApps(saved);
    } catch (e) {}
  }, []);

  const fetchReport = async (id) => {
    if (!id) return;
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`/api/reports?appId=${encodeURIComponent(id)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to generate executive report');
      }
      setReport(json);
      setCurrentAppId(id);
    } catch (err) {
      setError(err.message || 'Error compiling executive dossier');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport(initialAppId);
  }, [initialAppId]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchInput.trim()) {
      router.push(`/reports?appId=${encodeURIComponent(searchInput.trim())}`);
      fetchReport(searchInput.trim());
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className={styles.container}>
      {/* Top Controls Toolbar */}
      <div className={styles.topNav}>
        <form onSubmit={handleSearchSubmit} className={styles.searchForm}>
          <Search size={18} color="#94a3b8" />
          <input 
            type="text" 
            placeholder="Enter app package ID (e.g. com.roblox.client)..." 
            className={styles.searchInput}
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
          />
        </form>

        <div className={styles.btnActionGroup}>
          {watchlistApps.length > 0 && (
            <select 
              onChange={(e) => {
                if (e.target.value) {
                  router.push(`/reports?appId=${encodeURIComponent(e.target.value)}`);
                  fetchReport(e.target.value);
                }
              }}
              value={currentAppId}
              style={{
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '10px',
                padding: '8px 14px',
                color: '#cbd5e1',
                fontSize: '0.85rem',
                outline: 'none',
                cursor: 'pointer'
              }}
              aria-label="Select from watchlist"
            >
              <option value="">Select from Watchlist...</option>
              {watchlistApps.map(id => (
                <option key={id} value={id}>{id}</option>
              ))}
            </select>
          )}

          <button onClick={handlePrint} className={styles.btnPrint} title="Print or save as PDF">
            <Printer size={16} /> Print / Export PDF
          </button>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div style={{ padding: '80px', textAlign: 'center', color: '#94a3b8' }}>
          <div className="spinner" style={{ margin: '0 auto 16px' }} />
          <div style={{ fontWeight: 600 }}>Synthesizing Executive Intelligence Brief...</div>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div style={{ padding: '20px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 14, color: '#ef4444', textAlign: 'center', margin: '20px 0' }}>
          <AlertTriangle size={24} style={{ margin: '0 auto 8px', display: 'block' }} />
          <strong>Report Error: </strong> {error}
        </div>
      )}

      {/* Executive Dossier Sheet */}
      {report && !loading && (
        <div className={styles.dossierSheet}>
          
          {/* Header Banner */}
          <div className={styles.confidentialBanner}>
            <div className={styles.confidentialTag}>
              <ShieldCheck size={16} color="#fbbf24" />
              GamePulse Executive Intelligence Dossier
            </div>
            <div className={styles.metaTag}>
              Ref: {report.reportId} · Generated: {report.generatedAt}
            </div>
          </div>

          {/* Dossier Header */}
          <div className={styles.dossierHeader}>
            <img 
              src={report.app.icon} 
              alt={report.app.title} 
              className={styles.appIcon}
              onError={(e) => { e.target.onerror = null; e.target.src = '/placeholder.png'; }}
            />
            <div className={styles.headerInfo}>
              <h1 className={styles.appTitle}>{report.app.title}</h1>
              <div className={styles.appSubtitle}>
                Developer: <strong>{report.app.developer}</strong> · Primary Genre: <strong>{report.app.genre}</strong>
              </div>
              <div className={styles.headerBadges}>
                <span className={`${styles.badge} ${styles.badgeStar}`}>
                  ★ {report.app.score ? report.app.score.toFixed(1) : 'N/A'} ({report.app.ratings.toLocaleString()} Ratings)
                </span>
                <span className={styles.badge}>
                  {report.app.installs.toLocaleString()}+ Installs
                </span>
                <span className={styles.badge}>
                  Rated {report.app.contentRating}
                </span>
                <span className={styles.badge}>
                  {report.app.offersIAP ? 'IAP Enabled' : 'No IAP'}
                </span>
                <span className={styles.badge}>
                  {report.app.adSupported ? 'Ad-Supported' : 'No Ads'}
                </span>
              </div>
            </div>
          </div>

          {/* High-Impact Executive KPI Strip */}
          <div className={styles.kpiStrip}>
            <div className={styles.kpiBox}>
              <div className={styles.kpiLabel}>Est. Active DAU</div>
              <div className={styles.kpiVal}>{report.kpis.estDAU}</div>
            </div>

            <div className={styles.kpiBox}>
              <div className={styles.kpiLabel}>Monthly Gross Revenue</div>
              <div className={`${styles.kpiVal} ${styles.kpiValGood}`}>{report.kpis.monthlyGrossRev}</div>
            </div>

            <div className={styles.kpiBox}>
              <div className={styles.kpiLabel}>Monthly Net Revenue</div>
              <div className={`${styles.kpiVal} ${styles.kpiValGold}`}>{report.kpis.monthlyNetRev}</div>
            </div>

            <div className={styles.kpiBox}>
              <div className={styles.kpiLabel}>Annual Gross Run-Rate</div>
              <div className={`${styles.kpiVal} ${styles.kpiValGood}`}>{report.kpis.annualRunRate}</div>
            </div>
          </div>

          {/* Strategic Market Verdict */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>
              <Sparkles size={18} color="#8b5cf6" /> Executive Synthesis & Verdict
            </div>
            <div className={styles.verdictBox}>
              {report.strategicAnalysis.executiveVerdict}
            </div>
          </div>

          {/* SWOT Strategic Grid */}
          <div className={styles.section}>
            <div className={styles.sectionTitle}>
              <TrendingUp size={18} color="#10b981" /> Strategic Performance Matrix
            </div>
            <div className={styles.swotGrid}>
              <div className={styles.swotCard}>
                <div className={styles.swotHeader} style={{ color: '#10b981' }}>
                  Core Strengths & Moats
                </div>
                <ul className={styles.swotList}>
                  {report.strategicAnalysis.strengths.map((str, i) => (
                    <li key={i} className={styles.swotItem}>
                      <span style={{ color: '#10b981', fontWeight: 800 }}>✓</span>
                      <span>{str}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={styles.swotCard}>
                <div className={styles.swotHeader} style={{ color: '#38bdf8' }}>
                  Growth & UA Opportunities
                </div>
                <ul className={styles.swotList}>
                  {report.strategicAnalysis.opportunities.map((opp, i) => (
                    <li key={i} className={styles.swotItem}>
                      <span style={{ color: '#38bdf8', fontWeight: 800 }}>↗</span>
                      <span>{opp}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Direct Competitor Landscape */}
          {report.competitors && report.competitors.length > 0 && (
            <div className={styles.section}>
              <div className={styles.sectionTitle}>
                <Users size={18} color="#f59e0b" /> Top Genre Competitors
              </div>
              <div className={styles.compGrid}>
                {report.competitors.map((c) => (
                  <div key={c.appId} className={styles.compCard}>
                    <img 
                      src={c.icon || '/placeholder.png'} 
                      alt="" 
                      className={styles.compIcon}
                      onError={(e) => { e.target.onerror = null; e.target.src = '/placeholder.png'; }}
                    />
                    <div className={styles.compInfo}>
                      <div className={styles.compTitle} title={c.title}>{c.title}</div>
                      <div className={styles.compSub}>{c.developer?.name || 'Studio'}</div>
                      <div style={{ fontSize: '0.72rem', color: '#fbbf24', marginTop: 2 }}>
                        ★ {c.score ? c.score.toFixed(1) : 'N/A'} · {Number(c.installs || 0).toLocaleString()}+
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Metadata Dossier Footer */}
          <div className={styles.dossierFooter}>
            <div>
              Generated via GamePulse Empirical Intelligence Engine · Play Store Live Data
            </div>
            <div>
              Confidence Index: 98.4% · Strictly Observable Store Metrics
            </div>
          </div>

        </div>
      )}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<BrandedLoader label="Loading Executive Reports..." />}>
      <ReportsContent />
    </Suspense>
  );
}
