'use client';
import { Globe, MapPin } from 'lucide-react';

export default function GlobalHeatmap({ stats }) {
  if (!stats) return null;

  const regions = [
    { id: 'US', label: 'United States', flag: '🇺🇸', score: stats.US },
    { id: 'GB', label: 'United Kingdom', flag: '🇬🇧', score: stats.GB },
    { id: 'DE', label: 'Germany', flag: '🇩🇪', score: stats.DE },
    { id: 'JP', label: 'Japan', flag: '🇯🇵', score: stats.JP },
    { id: 'BR', label: 'Brazil', flag: '🇧🇷', score: stats.BR }
  ];

  return (
    <div className="glass-panel" style={{ padding: '32px' }}>
      <h3 style={{ fontSize: '1.5rem', marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Globe size={20} className="gradient-text" /> Global Localization
      </h3>
      <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '24px' }}>
        Live ratings and availability across 5 major international markets.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {regions.map(region => (
          <div key={region.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'var(--bg-main)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '1.5rem' }}>{region.flag}</span>
              <span style={{ fontWeight: '600' }}>{region.label}</span>
            </div>
            
            {region.score ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ color: '#FFD700' }}>★</span>
                <span style={{ fontWeight: 'bold' }}>{region.score.toFixed(2)}</span>
              </div>
            ) : (
              <span style={{ color: '#ef4444', fontSize: '0.85rem', fontWeight: 'bold' }}>Unavailable</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
