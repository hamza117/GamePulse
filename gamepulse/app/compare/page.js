'use client';

import { useState } from 'react';
import { 
  Search, 
  X, 
  TrendingUp, 
  Download, 
  Star, 
  DollarSign, 
  Activity, 
  Trophy, 
  Sparkles, 
  VsIcon, 
  Calendar, 
  ShoppingBag, 
  Tv, 
  Tag, 
  ShieldCheck, 
  BarChart3,
  Lightbulb,
  ArrowRight
} from 'lucide-react';
import { getResizedImage } from '@/lib/image';
import { RankChart, DownloadChart } from '@/components/GrowthChart';
import styles from './Compare.module.css';

const POPULAR_PRESETS = [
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
  },
  {
    name: 'Duolingo vs Babbel',
    app1: { appId: 'com.duolingo', title: 'Duolingo', developer: 'Duolingo', icon: 'https://play-lh.googleusercontent.com/Duo' },
    app2: { appId: 'com.babbel.mobile.android.en', title: 'Babbel', developer: 'Babbel', icon: 'https://play-lh.googleusercontent.com/Babbel' }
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
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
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
            <div className={styles.selectedDev}>{selectedApp.developer || 'App'}</div>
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
            padding: '12px 16px',
            borderRadius: '10px',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            background: 'rgba(0, 0, 0, 0.3)',
            color: '#ffffff',
            fontSize: '0.95rem'
          }}
        />
        <button 
          type="submit" 
          disabled={isSearching} 
          className="btn-primary" 
          style={{ padding: '0 18px', borderRadius: '10px', display: 'flex', alignItems: 'center' }}
        >
          {isSearching ? <div className="spinner-small" /> : <Search size={18} />}
        </button>
      </form>
      {results.length > 0 && (
        <div className="glass-panel" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 30, padding: '8px', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {results.map(r => (
            <div 
              key={r.appId} 
              onClick={() => { onSelect(r); setResults([]); setQuery(''); }}
              style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '8px 12px', borderRadius: '8px', cursor: 'pointer', background: 'rgba(255,255,255,0.05)' }}
            >
              <img src={r.icon || '/placeholder.png'} alt="" style={{ width: '32px', height: '32px', borderRadius: '8px' }} />
              <div style={{ fontSize: '0.9rem', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                <strong>{r.title}</strong>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{r.developer?.name || r.developer || r.appId}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ComparePage() {
  const [app1Basic, setApp1Basic] = useState(null);
  const [app2Basic, setApp2Basic] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runComparisonWith = async (id1, id2) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/compare?appId1=${encodeURIComponent(id1)}&appId2=${encodeURIComponent(id2)}`);
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        throw new Error('Failed to fetch comparison data (server error)');
      }
      const data = await res.json();
      setComparison(data);
      if (!app1Basic || app1Basic.appId !== id1) setApp1Basic(data.app1);
      if (!app2Basic || app2Basic.appId !== id2) setApp2Basic(data.app2);
    } catch (err) {
      setError(err.message || 'Comparison failed');
    }
    setLoading(false);
  };

  const handleRunComparison = () => {
    if (app1Basic && app2Basic) {
      runComparisonWith(app1Basic.appId, app2Basic.appId);
    }
  };

  const handlePresetSelect = (preset) => {
    setApp1Basic(preset.app1);
    setApp2Basic(preset.app2);
    runComparisonWith(preset.app1.appId, preset.app2.appId);
  };

  // Winner Helper
  const winner = comparison ? (
    (comparison.app1.insights?.trendingScore || 0) >= (comparison.app2.insights?.trendingScore || 0) 
      ? comparison.app1 
      : comparison.app2
  ) : null;

  return (
    <div className={styles.container}>
      
      {/* Hero Header */}
      <header className={styles.hero}>
        <div className={styles.heroGlow}></div>
        <h1 className={styles.title}>
          <Activity size={36} color="var(--accent-fuchsia)" />
          Head-to-Head <span className="gradient-text">Comparison</span>
        </h1>
        <p className={styles.subtitle}>
          Compare download velocity, revenue estimations, keyword ranking trajectory, and ASO metrics between mobile apps.
        </p>
      </header>

      {/* Preset Matchups */}
      <div className={styles.presetsContainer}>
        <div className={styles.presetsTitle}>
          <Sparkles size={16} /> Quick Matchups
        </div>
        <div className={styles.presetsList}>
          {POPULAR_PRESETS.map((preset, pIdx) => (
            <button key={pIdx} className={styles.presetBtn} onClick={() => handlePresetSelect(preset)}>
              <span>{preset.name}</span>
              <ArrowRight size={14} color="#818cf8" />
            </button>
          ))}
        </div>
      </div>

      {/* Selectors Area */}
      <div className={styles.selectorsGrid}>
        <div className={styles.vsBadgeCenter}>VS</div>
        
        <AppSearchAutocomplete 
          label="App 1" 
          selectedApp={app1Basic} 
          onSelect={(app) => { setApp1Basic(app); setComparison(null); }} 
          onClear={() => { setApp1Basic(null); setComparison(null); }} 
        />

        <AppSearchAutocomplete 
          label="App 2" 
          selectedApp={app2Basic} 
          onSelect={(app) => { setApp2Basic(app); setComparison(null); }} 
          onClear={() => { setApp2Basic(null); setComparison(null); }} 
        />
      </div>

      {/* Compare Action Button */}
      <div className={styles.compareActionArea}>
        <button 
          onClick={handleRunComparison} 
          disabled={!app1Basic || !app2Basic || loading}
          className={styles.compareBtn}
        >
          {loading ? (
            <>
              <div className="spinner-small" /> Analyzing Apps...
            </>
          ) : (
            <>
              <BarChart3 size={20} /> Compare Intelligence
            </>
          )}
        </button>
      </div>

      {error && (
        <div style={{ color: '#ef4444', textAlign: 'center', margin: '20px 0', fontWeight: 'bold' }}>
          {error}
        </div>
      )}

      {/* Comparison Results Area */}
      {comparison && (
        <div className={styles.resultsContainer}>
          
          {/* Winner Banner */}
          {winner && (
            <div className={styles.winnerBanner}>
              <h2 className={styles.winnerTitle}>
                <Trophy size={24} /> Market Velocity Winner: {winner.title}
              </h2>
              <div className={styles.winnerDesc}>
                {winner.title} leads with a Trending Score of{' '}
                <span className={styles.winnerScorePill}>
                  {winner.insights?.trendingScore || 0}/100
                </span>
              </div>
            </div>
          )}

          {/* Hero Cards Side-by-Side */}
          <div className={styles.heroComparisonGrid}>
            
            {/* App 1 Card */}
            <div className={styles.appHeroCard}>
              <img 
                src={comparison.app1.icon || '/placeholder.png'} 
                alt="" 
                className={styles.appHeroIcon} 
                onError={(e) => { e.target.onerror = null; e.target.src = '/placeholder.png'; }}
              />
              <div className={styles.appHeroInfo}>
                <h3 className={styles.appHeroTitle} title={comparison.app1.title}>{comparison.app1.title}</h3>
                <div className={styles.appHeroDev}>{comparison.app1.developer?.name || comparison.app1.developer}</div>
                <div className={styles.appHeroBadges}>
                  <span className={styles.heroTag} style={{ background: 'rgba(99, 102, 241, 0.2)', color: '#818cf8' }}>
                    ★ {comparison.app1.score?.toFixed(1) || 'N/A'}
                  </span>
                  <span className={styles.heroTag}>
                    {comparison.app1.genre || comparison.app1.category || 'App'}
                  </span>
                </div>
              </div>
            </div>

            {/* App 2 Card */}
            <div className={styles.appHeroCard}>
              <img 
                src={comparison.app2.icon || '/placeholder.png'} 
                alt="" 
                className={styles.appHeroIcon} 
                onError={(e) => { e.target.onerror = null; e.target.src = '/placeholder.png'; }}
              />
              <div className={styles.appHeroInfo}>
                <h3 className={styles.appHeroTitle} title={comparison.app2.title}>{comparison.app2.title}</h3>
                <div className={styles.appHeroDev}>{comparison.app2.developer?.name || comparison.app2.developer}</div>
                <div className={styles.appHeroBadges}>
                  <span className={styles.heroTag} style={{ background: 'rgba(99, 102, 241, 0.2)', color: '#818cf8' }}>
                    ★ {comparison.app2.score?.toFixed(1) || 'N/A'}
                  </span>
                  <span className={styles.heroTag}>
                    {comparison.app2.genre || comparison.app2.category || 'App'}
                  </span>
                </div>
              </div>
            </div>

          </div>

          {/* Detailed Side-by-Side Metrics Table */}
          <div className={styles.metricsCard}>
            <div className={styles.tableHeader}>
              <BarChart3 size={20} color="#6366f1" /> Feature & Performance Breakdown
            </div>
            
            <table className={styles.table}>
              <thead>
                <tr>
                  <th style={{ width: '30%' }}>Metric</th>
                  <th style={{ width: '35%' }}>{comparison.app1.title}</th>
                  <th style={{ width: '35%' }}>{comparison.app2.title}</th>
                </tr>
              </thead>
              <tbody>
                
                {/* Trending Score */}
                <tr>
                  <td>
                    <div className={styles.metricNameCol}>
                      <TrendingUp size={16} color="#38bdf8" /> Trending Score
                    </div>
                  </td>
                  <td className={(comparison.app1.insights?.trendingScore || 0) >= (comparison.app2.insights?.trendingScore || 0) ? styles.valWinner : ''}>
                    {comparison.app1.insights?.trendingScore || 0} / 100
                  </td>
                  <td className={(comparison.app2.insights?.trendingScore || 0) >= (comparison.app1.insights?.trendingScore || 0) ? styles.valWinner : ''}>
                    {comparison.app2.insights?.trendingScore || 0} / 100
                  </td>
                </tr>

                {/* 24h Downloads */}
                <tr>
                  <td>
                    <div className={styles.metricNameCol}>
                      <Download size={16} color="#10b981" /> Est. 24h Downloads
                    </div>
                  </td>
                  <td className={(comparison.app1.insights?.downloads24h || 0) >= (comparison.app2.insights?.downloads24h || 0) ? styles.valWinner : ''}>
                    {(comparison.app1.insights?.downloads24h || 0).toLocaleString()}
                  </td>
                  <td className={(comparison.app2.insights?.downloads24h || 0) >= (comparison.app1.insights?.downloads24h || 0) ? styles.valWinner : ''}>
                    {(comparison.app2.insights?.downloads24h || 0).toLocaleString()}
                  </td>
                </tr>

                {/* Monthly Revenue */}
                <tr>
                  <td>
                    <div className={styles.metricNameCol}>
                      <DollarSign size={16} color="#eab308" /> Est. Monthly Revenue
                    </div>
                  </td>
                  <td className={(comparison.app1.insights?.estRevenue || 0) >= (comparison.app2.insights?.estRevenue || 0) ? styles.valWinner : ''}>
                    ${(comparison.app1.insights?.estRevenue || 0).toLocaleString()}
                  </td>
                  <td className={(comparison.app2.insights?.estRevenue || 0) >= (comparison.app1.insights?.estRevenue || 0) ? styles.valWinner : ''}>
                    ${(comparison.app2.insights?.estRevenue || 0).toLocaleString()}
                  </td>
                </tr>

                {/* Rating & Reviews */}
                <tr>
                  <td>
                    <div className={styles.metricNameCol}>
                      <Star size={16} color="#f59e0b" /> Rating & Reviews
                    </div>
                  </td>
                  <td>
                    ★ {comparison.app1.score?.toFixed(1) || 'N/A'} ({(comparison.app1.ratings || comparison.app1.reviews || 0).toLocaleString()})
                  </td>
                  <td>
                    ★ {comparison.app2.score?.toFixed(1) || 'N/A'} ({(comparison.app2.ratings || comparison.app2.reviews || 0).toLocaleString()})
                  </td>
                </tr>

                {/* Installs */}
                <tr>
                  <td>
                    <div className={styles.metricNameCol}>
                      <Download size={16} color="#6366f1" /> Total Installs
                    </div>
                  </td>
                  <td>{comparison.app1.installs || comparison.app1.minInstalls?.toLocaleString() || '10M+'}</td>
                  <td>{comparison.app2.installs || comparison.app2.minInstalls?.toLocaleString() || '10M+'}</td>
                </tr>

                {/* Genre / Category */}
                <tr>
                  <td>
                    <div className={styles.metricNameCol}>
                      <Tag size={16} color="#ec4899" /> Category
                    </div>
                  </td>
                  <td>{comparison.app1.genre || comparison.app1.category || 'Casual'}</td>
                  <td>{comparison.app2.genre || comparison.app2.category || 'Casual'}</td>
                </tr>

                {/* In-App Purchases */}
                <tr>
                  <td>
                    <div className={styles.metricNameCol}>
                      <ShoppingBag size={16} color="#8b5cf6" /> In-App Purchases
                    </div>
                  </td>
                  <td>{comparison.app1.offersIAP !== false ? 'Yes (IAP Enabled)' : 'No'}</td>
                  <td>{comparison.app2.offersIAP !== false ? 'Yes (IAP Enabled)' : 'No'}</td>
                </tr>

                {/* Ad Supported */}
                <tr>
                  <td>
                    <div className={styles.metricNameCol}>
                      <Tv size={16} color="#06b6d4" /> Ad Supported
                    </div>
                  </td>
                  <td>{comparison.app1.adSupported ? 'Yes (Contains Ads)' : 'No Ads'}</td>
                  <td>{comparison.app2.adSupported ? 'Yes (Contains Ads)' : 'No Ads'}</td>
                </tr>

                {/* Release Date */}
                <tr>
                  <td>
                    <div className={styles.metricNameCol}>
                      <Calendar size={16} color="#a855f7" /> Release Date
                    </div>
                  </td>
                  <td>{comparison.app1.released || 'N/A'}</td>
                  <td>{comparison.app2.released || 'N/A'}</td>
                </tr>

              </tbody>
            </table>
          </div>

          {/* Side-by-Side Rank Charts */}
          <div className={styles.chartsGrid}>
            <div className={styles.chartCard}>
              <div className={styles.chartTitle}>
                <TrendingUp size={18} color="#6366f1" /> {comparison.app1.title} Rank History
              </div>
              <RankChart data={comparison.app1.insights?.charts?.rankingHistory} />
            </div>

            <div className={styles.chartCard}>
              <div className={styles.chartTitle}>
                <TrendingUp size={18} color="#d946ef" /> {comparison.app2.title} Rank History
              </div>
              <RankChart data={comparison.app2.insights?.charts?.rankingHistory} />
            </div>
          </div>

          {/* AI Strategic Insights Side-by-Side */}
          <div className={styles.insightsGrid}>
            
            <div className={styles.insightCard}>
              <div className={styles.insightTitle}>
                <Lightbulb size={18} color="#f59e0b" /> {comparison.app1.title} Growth Strategy
              </div>
              <p className={styles.insightText}>
                <strong>Why Trending:</strong> {comparison.app1.insights?.aiInsights?.whyTrending || 'Strong organic discovery.'}
              </p>
              <p className={styles.insightText}>
                <strong>UA Strategy:</strong> {comparison.app1.insights?.aiInsights?.drivingDownloads || 'Freemium optimization.'}
              </p>
              <p className={styles.insightText}>
                <strong>Recommendation:</strong> {comparison.app1.insights?.aiInsights?.recommendation || 'Optimize monetization funnels.'}
              </p>
            </div>

            <div className={styles.insightCard}>
              <div className={styles.insightTitle}>
                <Lightbulb size={18} color="#f59e0b" /> {comparison.app2.title} Growth Strategy
              </div>
              <p className={styles.insightText}>
                <strong>Why Trending:</strong> {comparison.app2.insights?.aiInsights?.whyTrending || 'Consistent acquisition.'}
              </p>
              <p className={styles.insightText}>
                <strong>UA Strategy:</strong> {comparison.app2.insights?.aiInsights?.drivingDownloads || 'Store feature placements.'}
              </p>
              <p className={styles.insightText}>
                <strong>Recommendation:</strong> {comparison.app2.insights?.aiInsights?.recommendation || 'Expand ad placements.'}
              </p>
            </div>

          </div>

        </div>
      )}
    </div>
  );
}
