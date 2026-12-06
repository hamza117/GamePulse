'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { 
  Key, 
  Search, 
  X, 
  Sparkles, 
  ArrowRight, 
  Download, 
  TrendingUp, 
  ShieldCheck, 
  AlertCircle, 
  Check, 
  BarChart3, 
  ExternalLink,
  Layers,
  Award
} from 'lucide-react';
import styles from './AsoSpy.module.css';

const POPULAR_MATCHUPS = [
  {
    name: 'Subway Surfers vs Temple Run 2',
    app1: { appId: 'com.kiloo.subwaysurf', title: 'Subway Surfers', developer: 'SYBO Games', icon: 'https://play-lh.googleusercontent.com/yU4lqlyzGZ0j8Jc4K3H9Jj_B0yvX7c5V0tV9Jj_B0yvX7c' },
    app2: { appId: 'com.imangi.templerun2', title: 'Temple Run 2', developer: 'Imangi Studios', icon: 'https://play-lh.googleusercontent.com/4W6sK4N5g8G0e' }
  },
  {
    name: 'Roblox vs Minecraft',
    app1: { appId: 'com.roblox.client', title: 'Roblox', developer: 'Roblox Corporation', icon: 'https://play-lh.googleusercontent.com/WNWZYiFRTekgE' },
    app2: { appId: 'com.mojang.minecraftpe', title: 'Minecraft', developer: 'Mojang', icon: 'https://play-lh.googleusercontent.com/VSwHQg' }
  },
  {
    name: 'Candy Crush vs Royal Match',
    app1: { appId: 'com.king.candycrushsaga', title: 'Candy Crush Saga', developer: 'King', icon: 'https://play-lh.googleusercontent.com/TLUAA' },
    app2: { appId: 'com.dreamgames.royalmatch', title: 'Royal Match', developer: 'Dream Games', icon: 'https://play-lh.googleusercontent.com/Royal' }
  },
  {
    name: 'PUBG Mobile vs Free Fire',
    app1: { appId: 'com.tencent.ig', title: 'PUBG MOBILE', developer: 'Level Infinite', icon: 'https://play-lh.googleusercontent.com/PUBG' },
    app2: { appId: 'com.dts.freefireth', title: 'Free Fire', developer: 'Garena', icon: 'https://play-lh.googleusercontent.com/FreeFire' }
  }
];

function AppSearchAutocomplete({ label, onSelect, selectedApp, onClear }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setIsSearching(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}&country=us`);
      if (res.ok) {
        const data = await res.json();
        setResults(Array.isArray(data) ? data.slice(0, 5) : []);
      }
    } catch (err) {
      console.error(err);
    }
    setIsSearching(false);
  };

  if (selectedApp) {
    return (
      <div className={styles.searchBoxCard}>
        <span className={styles.searchLabel}>{label}</span>
        <div className={styles.selectedCard}>
          <img 
            src={selectedApp.icon || '/placeholder.png'} 
            alt={selectedApp.title} 
            className={styles.selectedIcon} 
            onError={(e) => { e.target.onerror = null; e.target.src = '/placeholder.png'; }}
          />
          <div className={styles.selectedInfo}>
            <div className={styles.selectedTitle}>{selectedApp.title}</div>
            <div className={styles.selectedDev}>{selectedApp.developer?.name || selectedApp.developer || selectedApp.appId}</div>
          </div>
          <button onClick={onClear} className={styles.clearBtn} title="Remove app">
            <X size={16} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.searchBoxCard} style={{ position: 'relative' }}>
      <label className={styles.searchLabel}>{label}</label>
      <form onSubmit={handleSearch} style={{ display: 'flex', gap: '8px' }}>
        <input 
          type="text" 
          placeholder="Search app or paste package ID..." 
          value={query}
          onChange={e => setQuery(e.target.value)}
          style={{
            flex: 1,
            padding: '10px 14px',
            borderRadius: '10px',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            background: 'rgba(0, 0, 0, 0.35)',
            color: '#ffffff',
            fontSize: '0.9rem',
            outline: 'none'
          }}
        />
        <button 
          type="submit" 
          disabled={isSearching} 
          className="btn-primary" 
          style={{ padding: '0 16px', borderRadius: '10px', display: 'flex', alignItems: 'center' }}
        >
          {isSearching ? <div className="spinner-small" /> : <Search size={16} />}
        </button>
      </form>
      {results.length > 0 && (
        <div className="glass-panel" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 30, padding: '8px', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {results.map(r => (
            <div 
              key={r.appId} 
              onClick={() => { onSelect(r); setResults([]); setQuery(''); }}
              style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '8px', cursor: 'pointer', background: 'rgba(255,255,255,0.05)' }}
            >
              <img src={r.icon || '/placeholder.png'} alt="" style={{ width: '32px', height: '32px', borderRadius: '8px' }} />
              <div style={{ fontSize: '0.85rem', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                <strong>{r.title}</strong>
                <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{r.developer?.name || r.developer || r.appId}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AsoSpyContent() {
  const searchParams = useSearchParams();
  const initialApp1 = searchParams.get('app1') || searchParams.get('appId1');
  const initialApp2 = searchParams.get('app2') || searchParams.get('appId2');

  const [app1, setApp1] = useState(null);
  const [app2, setApp2] = useState(null);
  const [spyData, setSpyData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Table state
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'shared', 'app1', 'app2'
  const [tableSearch, setTableSearch] = useState('');

  const runAnalysis = async (id1, id2) => {
    if (!id1 || !id2) return;
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`/api/aso/spy?appId1=${encodeURIComponent(id1)}&appId2=${encodeURIComponent(id2)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to inspect keywords');
      }
      setSpyData(json);
      if (!app1 || app1.appId !== json.app1.appId) setApp1(json.app1);
      if (!app2 || app2.appId !== json.app2.appId) setApp2(json.app2);
    } catch (err) {
      setError(err.message || 'Competitor keyword analysis failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialApp1 && initialApp2) {
      runAnalysis(initialApp1, initialApp2);
    } else if (initialApp1) {
      setApp1({ appId: initialApp1, title: initialApp1, developer: 'Selected Target', icon: '/placeholder.png' });
    }
  }, [initialApp1, initialApp2]);

  const handleMatchupPreset = (preset) => {
    setApp1(preset.app1);
    setApp2(preset.app2);
    runAnalysis(preset.app1.appId, preset.app2.appId);
  };

  const handleRunSpy = () => {
    if (app1?.appId && app2?.appId) {
      runAnalysis(app1.appId, app2.appId);
    }
  };

  // CSV Export
  const exportCsv = () => {
    if (!spyData) return;
    const headers = ['Keyword', 'Category', 'App1_Count', 'App1_Density_Pct', 'App2_Count', 'App2_Density_Pct', 'Est_Search_Volume', 'Difficulty', 'Winner'];
    const rows = (spyData.allKeywords || []).map(k => [
      `"${k.term.replace(/"/g, '""')}"`,
      `"${k.type}"`,
      k.count1,
      k.density1,
      k.count2,
      k.density2,
      k.volume,
      k.difficulty,
      `"${k.opportunityWinner}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `aso_keyword_spy_${spyData.app1.title}_vs_${spyData.app2.title}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filter table data
  let tableKeywords = [];
  if (spyData) {
    if (activeTab === 'shared') tableKeywords = spyData.sharedKeywords || [];
    else if (activeTab === 'app1') tableKeywords = spyData.app1Exclusive || [];
    else if (activeTab === 'app2') tableKeywords = spyData.app2Exclusive || [];
    else tableKeywords = spyData.allKeywords || [];

    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase();
      tableKeywords = tableKeywords.filter(k => k.term.toLowerCase().includes(q));
    }
  }

  return (
    <div className={styles.container}>
      {/* Sub-Nav Switcher */}
      <div className={styles.subTabs}>
        <Link href="/aso" className={styles.subTabLink}>
          Overview
        </Link>
        <Link href="/aso/audit" className={styles.subTabLink}>
          AI ASO Audit
        </Link>
        <Link href="/aso/spy" className={`${styles.subTabLink} ${styles.subTabActive}`}>
          Competitor Keyword Spy
        </Link>
      </div>

      {/* Header */}
      <header className={styles.hero}>
        <div className={styles.heroBadge}>
          <Key size={14} /> Competitive ASO Intelligence
        </div>
        <h1 className={styles.heroTitle}>
          <Key size={38} color="#8b5cf6" />
          Competitor <span className="gradient-text">Keyword Spy</span>
        </h1>
        <p className={styles.heroSubtitle}>
          Perform side-by-side keyword gap analysis between any two apps. Discover shared organic battlegrounds, uncover competitor keyword voids, and identify high-volume ranking opportunities.
        </p>
      </header>

      {/* Preset Matchups */}
      <div className={styles.presetsWrapper}>
        <div className={styles.presetsTitle}>
          <Sparkles size={14} color="#fbbf24" /> Quick Competitive Matchups
        </div>
        <div className={styles.presetsList}>
          {POPULAR_MATCHUPS.map((preset, idx) => (
            <button key={idx} className={styles.presetBtn} onClick={() => handleMatchupPreset(preset)}>
              <span>{preset.name}</span>
              <ArrowRight size={13} color="#8b5cf6" />
            </button>
          ))}
        </div>
      </div>

      {/* App Selectors */}
      <div className={styles.searchGrid}>
        <AppSearchAutocomplete 
          label="App 1 (Your App / Primary)" 
          selectedApp={app1} 
          onSelect={(app) => { setApp1(app); setSpyData(null); }} 
          onClear={() => { setApp1(null); setSpyData(null); }} 
        />

        <div className={styles.vsBadge}>VS</div>

        <AppSearchAutocomplete 
          label="App 2 (Competitor / Rival)" 
          selectedApp={app2} 
          onSelect={(app) => { setApp2(app); setSpyData(null); }} 
          onClear={() => { setApp2(null); setSpyData(null); }} 
        />
      </div>

      {/* Action CTA */}
      <div className={styles.actionRow}>
        <button 
          onClick={handleRunSpy} 
          disabled={!app1 || !app2 || loading} 
          className={styles.spyBtn}
        >
          {loading ? (
            <>
              <div className="spinner-small" /> Analyzing Battleground Keywords...
            </>
          ) : (
            <>
              <Key size={18} /> Run Keyword Spy Intelligence
            </>
          )}
        </button>
      </div>

      {/* Error State */}
      {error && (
        <div style={{ padding: '16px 20px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 12, color: '#ef4444', marginBottom: 24, textAlign: 'center' }}>
          <AlertCircle size={18} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6 }} />
          {error}
        </div>
      )}

      {/* Results Dossier */}
      {spyData && (
        <div>
          {/* Overview 3-Card Grid */}
          <div className={styles.overviewGrid}>
            {/* App 1 Brief */}
            <div className={styles.appBriefCard}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <img src={spyData.app1.icon} alt="" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover' }} />
                <div>
                  <div style={{ fontWeight: 800, color: '#fff', fontSize: '0.95rem' }}>{spyData.app1.title}</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{spyData.app1.developer} · {spyData.app1.genre}</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, background: 'rgba(0,0,0,0.2)', padding: 10, borderRadius: 8 }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase' }}>Keywords</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff' }}>{spyData.app1.totalKeywords}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase' }}>Title ASO Score</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#10b981' }}>{spyData.app1.titleOptimizationScore}%</div>
                </div>
              </div>
            </div>

            {/* Overlap Center Gauge */}
            <div className={styles.overlapGaugeCard}>
              <div className={styles.overlapPercent}>{spyData.intelligence.overlapIndex}%</div>
              <div className={styles.overlapLabel}>Keyword Overlap Index</div>
              <p className={styles.tacticalText}>
                {spyData.intelligence.tacticalSummary}
              </p>
            </div>

            {/* App 2 Brief */}
            <div className={styles.appBriefCard}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <img src={spyData.app2.icon} alt="" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover' }} />
                <div>
                  <div style={{ fontWeight: 800, color: '#fff', fontSize: '0.95rem' }}>{spyData.app2.title}</div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{spyData.app2.developer} · {spyData.app2.genre}</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, background: 'rgba(0,0,0,0.2)', padding: 10, borderRadius: 8 }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase' }}>Keywords</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff' }}>{spyData.app2.totalKeywords}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase' }}>Title ASO Score</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#10b981' }}>{spyData.app2.titleOptimizationScore}%</div>
                </div>
              </div>
            </div>
          </div>

          {/* Table Toolbar */}
          <div className={styles.tableToolbar}>
            <div className={styles.tabsRow}>
              <button 
                className={`${styles.tabBtn} ${activeTab === 'all' ? styles.tabBtnActive : ''}`}
                onClick={() => setActiveTab('all')}
              >
                All Battleground <span className={styles.tabCount}>{spyData.allKeywords?.length || 0}</span>
              </button>

              <button 
                className={`${styles.tabBtn} ${activeTab === 'shared' ? styles.tabBtnActive : ''}`}
                onClick={() => setActiveTab('shared')}
              >
                Shared Head-to-Head <span className={styles.tabCount}>{spyData.sharedKeywords?.length || 0}</span>
              </button>

              <button 
                className={`${styles.tabBtn} ${activeTab === 'app1' ? styles.tabBtnActive : ''}`}
                onClick={() => setActiveTab('app1')}
              >
                {spyData.app1.title} Exclusives <span className={styles.tabCount}>{spyData.app1Exclusive?.length || 0}</span>
              </button>

              <button 
                className={`${styles.tabBtn} ${activeTab === 'app2' ? styles.tabBtnActive : ''}`}
                onClick={() => setActiveTab('app2')}
                style={{ borderColor: activeTab === 'app2' ? '#10b981' : 'rgba(16,185,129,0.3)', color: activeTab === 'app2' ? '#fff' : '#34d399' }}
              >
                Opportunity Gaps (App 2) <span className={styles.tabCount}>{spyData.app2Exclusive?.length || 0}</span>
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input 
                type="text" 
                placeholder="Filter keywords..." 
                value={tableSearch}
                onChange={e => setTableSearch(e.target.value)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  background: 'rgba(0,0,0,0.3)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#fff',
                  fontSize: '0.8rem',
                  outline: 'none'
                }}
              />
              <button onClick={exportCsv} className={styles.csvBtn}>
                <Download size={14} /> Export CSV
              </button>
            </div>
          </div>

          {/* Keyword Intelligence Table */}
          <div className={styles.tableCard}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th style={{ width: '24%' }}>Keyword Term</th>
                  <th style={{ width: '14%' }}>Source / Type</th>
                  <th style={{ width: '14%' }}>{spyData.app1.title}</th>
                  <th style={{ width: '14%' }}>{spyData.app2.title}</th>
                  <th style={{ width: '14%' }}>Est. Volume</th>
                  <th style={{ width: '10%' }}>Difficulty</th>
                  <th style={{ width: '10%' }}>Winner</th>
                </tr>
              </thead>
              <tbody>
                {tableKeywords.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
                      No keywords match your search or filter.
                    </td>
                  </tr>
                ) : (
                  tableKeywords.map((kw, i) => (
                    <tr key={i}>
                      <td>
                        <div className={styles.kwTerm}>
                          <Key size={12} color="#818cf8" />
                          <span style={{ textTransform: 'capitalize' }}>{kw.term}</span>
                        </div>
                      </td>
                      <td>
                        <span className={styles.kwTypeTag}>{kw.type}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: kw.count1 > 0 ? 700 : 400, color: kw.count1 > 0 ? '#fff' : '#64748b' }}>
                          {kw.count1}x <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>({kw.density1}%)</span>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: kw.count2 > 0 ? 700 : 400, color: kw.count2 > 0 ? '#fff' : '#64748b' }}>
                          {kw.count2}x <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>({kw.density2}%)</span>
                        </div>
                      </td>
                      <td>
                        <div className={styles.volumeBarTrack}>
                          <div className={styles.volumeBarFill} style={{ width: `${kw.volume}%` }} />
                        </div>
                        <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{kw.volume}</span>
                      </td>
                      <td>
                        <span style={{ 
                          fontSize: '0.75rem', 
                          fontWeight: 700,
                          color: kw.difficulty > 70 ? '#ef4444' : kw.difficulty > 45 ? '#f59e0b' : '#10b981'
                        }}>
                          {kw.difficulty}/100
                        </span>
                      </td>
                      <td>
                        <span className={styles.winnerPill}>{kw.opportunityWinner}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AsoSpyPage() {
  return (
    <Suspense fallback={<div style={{ padding: '80px', textAlign: 'center', color: '#94a3b8' }}><div className="spinner" /></div>}>
      <AsoSpyContent />
    </Suspense>
  );
}
