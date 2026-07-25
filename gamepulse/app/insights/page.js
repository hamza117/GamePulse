'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpDown, TrendingUp, Flame, Star, Download, Gamepad2, X, Search, Globe, ChevronRight } from 'lucide-react';
import { RankChart, DownloadChart } from '@/components/GrowthChart';
import { getResizedImage } from '@/lib/image';

export default function InsightsDashboard() {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Table State
  const [sortConfig, setSortConfig] = useState({ key: 'insights.trendingScore', direction: 'desc' });
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('us');
  
  const countries = [
    { id: 'us', label: '🇺🇸 US' },
    { id: 'gb', label: '🇬🇧 UK' },
    { id: 'ca', label: '🇨🇦 Canada' },
    { id: 'au', label: '🇦🇺 Australia' },
    { id: 'in', label: '🇮🇳 India' },
    { id: 'pk', label: '🇵🇰 Pakistan' },
    { id: 'de', label: '🇩🇪 Germany' },
    { id: 'fr', label: '🇫🇷 France' },
    { id: 'br', label: '🇧🇷 Brazil' },
    { id: 'jp', label: '🇯🇵 Japan' },
    { id: 'kr', label: '🇰🇷 South Korea' },
    { id: 'mx', label: '🇲🇽 Mexico' },
    { id: 'ru', label: '🇷🇺 Russia' },
    { id: 'tr', label: '🇹🇷 Turkey' },
    { id: 'it', label: '🇮🇹 Italy' },
    { id: 'es', label: '🇪🇸 Spain' },
    { id: 'id', label: '🇮🇩 Indonesia' },
    { id: 'ng', label: '🇳🇬 Nigeria' },
    { id: 'eg', label: '🇪🇬 Egypt' },
    { id: 'za', label: '🇿🇦 South Africa' }
  ];
  const [selectedCategory, setSelectedCategory] = useState('GAME');
  
  const categories = [
    { id: 'GAME', label: '🎮 All Games' },
    { id: 'CUSTOM_ROBLOX', label: '🟩 Roblox Style' },
    { id: 'GAME_ACTION', label: '⚔️ Action' },
    { id: 'GAME_ADVENTURE', label: '🗺️ Adventure' },
    { id: 'GAME_ARCADE', label: '👾 Arcade' },
    { id: 'GAME_BOARD', label: '🎲 Board' },
    { id: 'GAME_CARD', label: '🃏 Card' },
    { id: 'GAME_CASINO', label: '🎰 Casino' },
    { id: 'GAME_CASUAL', label: '☕ Casual' },
    { id: 'GAME_EDUCATIONAL', label: '📚 Educational' },
    { id: 'GAME_MUSIC', label: '🎵 Music' },
    { id: 'GAME_PUZZLE', label: '🧩 Puzzle' },
    { id: 'GAME_RACING', label: '🏎️ Racing' },
    { id: 'GAME_ROLE_PLAYING', label: '🎭 RPG' },
    { id: 'GAME_SIMULATION', label: '🏗️ Simulation' },
    { id: 'GAME_SPORTS', label: '⚽ Sports' },
    { id: 'GAME_STRATEGY', label: '♟️ Strategy' },
    { id: 'GAME_TRIVIA', label: '❓ Trivia' },
    { id: 'GAME_WORD', label: '🔤 Word' }
  ];
  
  // Drawer State
  const [selectedGame, setSelectedGame] = useState(null);

  useEffect(() => {
    fetchInsights();
  }, [selectedCountry, selectedCategory]);

  const fetchInsights = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/insights?country=${selectedCountry}&category=${selectedCategory}&num=100&collection=TOP_FREE`);
      if (!res.ok) throw new Error('Failed to fetch insights');
      const data = await res.json();
      setGames(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (key) => {
    let direction = 'desc';
    if (sortConfig.key === key && sortConfig.direction === 'desc') {
      direction = 'asc';
    }
    setSortConfig({ key, direction });
  };

  // Helper to safely get nested object values
  const getNestedValue = (obj, path) => {
    return path.split('.').reduce((acc, part) => acc && acc[part], obj);
  };

  const sortedGames = [...games]
    .filter(game => game.title.toLowerCase().includes(searchTerm.toLowerCase()) || game.developer.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => {
      const aVal = getNestedValue(a, sortConfig.key);
      const bVal = getNestedValue(b, sortConfig.key);
      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });

  // KPI Aggregations
  const avgTrending = games.length ? Math.round(games.reduce((acc, g) => acc + g.insights.trendingScore, 0) / games.length) : 0;
  const total24hDl = games.reduce((acc, g) => acc + g.insights.downloads24h, 0);
  const explodingCount = games.filter(g => g.insights.trendingScore >= 90).length;
  const avgDlGrowth = games.length ? (games.reduce((acc, g) => acc + g.insights.dlGrowth24h, 0) / games.length).toFixed(1) : 0;

  return (
    <div className="container animate-fade-in" style={{ paddingTop: '40px', paddingBottom: '60px', position: 'relative' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '32px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', marginBottom: '16px', textDecoration: 'none', fontWeight: 600 }}>
            <ArrowLeft size={16} /> Back to Live Charts
          </Link>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 800, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: '12px' }}>
            Trending Games <span className="gradient-text">Insights</span> <Flame className="gradient-text" size={32} />
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginTop: '8px' }}>
            Advanced analytics & AI intelligence for the fastest growing titles.
          </p>
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--bg-panel)', padding: '8px 16px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
            <Gamepad2 size={18} color="var(--text-secondary)" />
            <select 
              value={selectedCategory} 
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', fontWeight: 'bold', cursor: 'pointer' }}
            >
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--bg-panel)', padding: '8px 16px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
            <Globe size={18} color="var(--text-secondary)" />
            <select 
              value={selectedCountry} 
              onChange={(e) => setSelectedCountry(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', fontWeight: 'bold', cursor: 'pointer' }}
            >
              {countries.map(c => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--bg-panel)', padding: '8px 16px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-color)' }}>
            <Search size={18} color="var(--text-secondary)" />
            <input 
              type="text" 
              placeholder="Search game or publisher..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', width: '200px' }}
            />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '40px' }}>
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600, marginBottom: '8px' }}>Avg Trending Score</div>
          <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: 'var(--accent-color)' }}>{avgTrending}</div>
        </div>
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600, marginBottom: '8px' }}>Total 24h Downloads (Top 100)</div>
          <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#10b981' }}>{total24hDl.toLocaleString()}</div>
        </div>
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600, marginBottom: '8px' }}>Avg 24h Growth</div>
          <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#3b82f6' }}>{avgDlGrowth}%</div>
        </div>
        <div className="glass-panel" style={{ padding: '24px' }}>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600, marginBottom: '8px' }}>Exploding Games</div>
          <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#ef4444' }}>{explodingCount}</div>
        </div>
      </div>

      {/* Data Table */}
      <div className="glass-panel" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '100px', textAlign: 'center' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '50%', border: '3px solid var(--border-color)', borderTopColor: 'var(--accent-color)', animation: 'spin 1s linear infinite', margin: '0 auto' }}></div>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        ) : error ? (
          <div style={{ padding: '40px', color: '#ff4d4d', textAlign: 'center' }}>{error}</div>
        ) : (
          <table style={{ width: '100%', minWidth: '1200px', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'rgba(255,255,255,0.02)' }}>
                <th style={{ padding: '16px', textAlign: 'left', cursor: 'pointer' }} onClick={() => handleSort('title')}>
                  Game <ArrowUpDown size={14} style={{ opacity: 0.5, marginLeft: '4px' }} />
                </th>
                <th style={{ padding: '16px', textAlign: 'left', cursor: 'pointer' }} onClick={() => handleSort('insights.trendingScore')}>
                  Score <ArrowUpDown size={14} style={{ opacity: 0.5, marginLeft: '4px' }} />
                </th>
                <th style={{ padding: '16px', textAlign: 'left', cursor: 'pointer' }} onClick={() => handleSort('insights.rankChange')}>
                  Rank <ArrowUpDown size={14} style={{ opacity: 0.5, marginLeft: '4px' }} />
                </th>
                <th style={{ padding: '16px', textAlign: 'left', cursor: 'pointer' }} onClick={() => handleSort('insights.downloads24h')}>
                  DLs (24h) <ArrowUpDown size={14} style={{ opacity: 0.5, marginLeft: '4px' }} />
                </th>
                <th style={{ padding: '16px', textAlign: 'left', cursor: 'pointer' }} onClick={() => handleSort('insights.dlGrowth24h')}>
                  Growth % <ArrowUpDown size={14} style={{ opacity: 0.5, marginLeft: '4px' }} />
                </th>
                <th style={{ padding: '16px', textAlign: 'left', cursor: 'pointer' }} onClick={() => handleSort('insights.estRevenue')}>
                  Est Rev <ArrowUpDown size={14} style={{ opacity: 0.5, marginLeft: '4px' }} />
                </th>
                <th style={{ padding: '16px', textAlign: 'left' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {sortedGames.map((game, i) => (
                <tr 
                  key={game.appId} 
                  onClick={() => setSelectedGame(game)}
                  style={{ 
                    borderBottom: '1px solid rgba(255,255,255,0.05)', 
                    cursor: 'pointer',
                    transition: 'background 0.2s',
                    background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)'
                  }}
                  onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
                  onMouseOut={e => e.currentTarget.style.background = i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)'}
                >
                  <td style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <img src={getResizedImage(game.icon, '=s512')} referrerPolicy="no-referrer" alt="" style={{ width: '48px', height: '48px', borderRadius: '12px' }} />
                      <div>
                        <div style={{ fontWeight: 'bold', maxWidth: '250px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{game.title}</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{game.developer}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '16px', fontWeight: 'bold', color: game.insights.trendingScore >= 80 ? 'var(--accent-color)' : 'inherit' }}>
                    {game.insights.trendingScore}
                  </td>
                  <td style={{ padding: '16px' }}>
                    #{game.insights.currentRank}
                    {game.insights.rankChange !== 0 && (
                      <span style={{ marginLeft: '8px', fontSize: '0.8rem', color: game.insights.rankChange > 0 ? '#10b981' : '#ef4444' }}>
                        {game.insights.rankChange > 0 ? '▲' : '▼'} {Math.abs(game.insights.rankChange)}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '16px', fontFamily: 'monospace', fontSize: '1.1rem' }}>
                    {game.insights.downloads24h.toLocaleString()}
                  </td>
                  <td style={{ padding: '16px', color: game.insights.dlGrowth24h > 0 ? '#10b981' : '#ef4444', fontWeight: 'bold' }}>
                    {game.insights.dlGrowth24h > 0 ? '+' : ''}{game.insights.dlGrowth24h.toFixed(1)}%
                  </td>
                  <td style={{ padding: '16px', color: '#10b981' }}>
                    {game.insights.estRevenue > 0 ? `$${game.insights.estRevenue.toLocaleString()}` : 'N/A'}
                  </td>
                  <td style={{ padding: '16px' }}>
                    <span style={{ 
                      padding: '4px 8px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 600,
                      background: game.insights.trendingScore >= 90 ? 'rgba(239, 68, 68, 0.2)' : 
                                  game.insights.trendingScore >= 75 ? 'rgba(59, 130, 246, 0.2)' : 'rgba(255,255,255,0.1)',
                      color: game.insights.trendingScore >= 90 ? '#ef4444' : 
                             game.insights.trendingScore >= 75 ? '#3b82f6' : 'var(--text-primary)'
                    }}>
                      {game.insights.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Detail Drawer Side Panel */}
      {selectedGame && (
        <>
          {/* Overlay */}
          <div 
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)', zIndex: 1000 }}
            onClick={() => setSelectedGame(null)}
          />
          {/* Drawer */}
          <div 
            style={{ 
              position: 'fixed', top: 0, right: 0, bottom: 0, width: '100%', maxWidth: '600px', 
              background: 'var(--bg-main)', borderLeft: '1px solid var(--border-color)', zIndex: 1001,
              overflowY: 'auto', boxShadow: '-10px 0 40px rgba(0,0,0,0.5)', padding: '32px',
              animation: 'slideLeft 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
          >
            <style>{`
              @keyframes slideLeft {
                from { transform: translateX(100%); }
                to { transform: translateX(0); }
              }
            `}</style>
            
            <button 
              onClick={() => setSelectedGame(null)}
              style={{ position: 'absolute', top: '24px', right: '24px', background: 'var(--bg-panel)', border: '1px solid var(--border-color)', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-primary)' }}
            >
              <X size={20} />
            </button>

            {/* Header */}
            <div style={{ display: 'flex', gap: '20px', marginBottom: '32px' }}>
              <img src={getResizedImage(selectedGame.icon, '=s512')} referrerPolicy="no-referrer" alt="" style={{ width: '100px', height: '100px', borderRadius: '24px' }} />
              <div>
                <h2 style={{ fontSize: '1.8rem', lineHeight: 1.2, marginBottom: '8px', paddingRight: '40px' }}>{selectedGame.title}</h2>
                <div style={{ color: 'var(--accent-color)', fontWeight: 600, marginBottom: '8px' }}>{selectedGame.developer}</div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {selectedGame.insights.badges.map(b => (
                    <span key={b.label} style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 8px', borderRadius: '4px', fontSize: '0.8rem' }}>{b.label}</span>
                  ))}
                </div>
              </div>
            </div>

            {/* AI Insights */}
            <div style={{ background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.1), rgba(59, 130, 246, 0.1))', border: '1px solid rgba(139, 92, 246, 0.3)', borderRadius: '16px', padding: '24px', marginBottom: '32px' }}>
              <h3 style={{ fontSize: '1.2rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#8b5cf6' }}>
                <Flame size={20} /> AI Trending Analysis
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
                <p><strong style={{ color: 'var(--text-primary)' }}>Why it's trending:</strong> {selectedGame.insights.aiInsights.whyTrending}</p>
                <p><strong style={{ color: 'var(--text-primary)' }}>Acquisition Driver:</strong> {selectedGame.insights.aiInsights.drivingDownloads}</p>
                <p><strong style={{ color: 'var(--text-primary)' }}>Trajectory:</strong> {selectedGame.insights.aiInsights.trajectory}</p>
                <p><strong style={{ color: 'var(--text-primary)' }}>Risk factor:</strong> {selectedGame.insights.aiInsights.risk}</p>
                <p><strong style={{ color: 'var(--text-primary)' }}>Recommendation:</strong> {selectedGame.insights.aiInsights.recommendation}</p>
              </div>
            </div>

            {/* Key Metrics Grid */}
            <h3 style={{ fontSize: '1.2rem', marginBottom: '16px' }}>Performance Metrics</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '32px' }}>
              <div className="glass-panel" style={{ padding: '16px' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Downloads (24h)</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{selectedGame.insights.downloads24h.toLocaleString()}</div>
                <div style={{ fontSize: '0.85rem', color: selectedGame.insights.dlGrowth24h > 0 ? '#10b981' : '#ef4444' }}>
                  {selectedGame.insights.dlGrowth24h > 0 ? '▲' : '▼'} {Math.abs(selectedGame.insights.dlGrowth24h).toFixed(1)}% vs yesterday
                </div>
              </div>
              <div className="glass-panel" style={{ padding: '16px' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Downloads (7d)</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{selectedGame.insights.downloads7d.toLocaleString()}</div>
              </div>
              <div className="glass-panel" style={{ padding: '16px' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Est Revenue (Monthly)</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#10b981' }}>
                  {selectedGame.insights.estRevenue > 0 ? `$${selectedGame.insights.estRevenue.toLocaleString()}` : 'N/A'}
                </div>
              </div>
              <div className="glass-panel" style={{ padding: '16px' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Current Rank</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>#{selectedGame.insights.currentRank}</div>
                <div style={{ fontSize: '0.85rem', color: selectedGame.insights.rankChange > 0 ? '#10b981' : '#ef4444' }}>
                  {selectedGame.insights.rankChange > 0 ? '▲' : '▼'} {Math.abs(selectedGame.insights.rankChange)} spots
                </div>
              </div>
            </div>

            {/* Charts */}
            <h3 style={{ fontSize: '1.2rem', marginBottom: '16px' }}>Download Velocity (30 Days)</h3>
            <div className="glass-panel" style={{ padding: '16px', marginBottom: '32px' }}>
              <DownloadChart data={selectedGame.insights.charts.downloadHistory} />
            </div>

            <h3 style={{ fontSize: '1.2rem', marginBottom: '16px' }}>Rank History (30 Days)</h3>
            <div className="glass-panel" style={{ padding: '16px', marginBottom: '32px' }}>
              <RankChart data={selectedGame.insights.charts.rankingHistory} />
            </div>
            
            {/* Action */}
            <Link href={`/app/${selectedGame.appId}`} className="btn-primary" style={{ display: 'block', textAlign: 'center', padding: '16px', fontSize: '1.1rem', textDecoration: 'none' }}>
              View Full App Details <ChevronRight size={18} style={{ verticalAlign: 'middle', marginLeft: '4px' }} />
            </Link>

          </div>
        </>
      )}

    </div>
  );
}
