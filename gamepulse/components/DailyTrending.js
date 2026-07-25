import Link from 'next/link';
import { Flame, Download, Star } from 'lucide-react';

export default function DailyTrending({ app }) {
  if (!app) return null;

  return (
    <div style={{ marginBottom: '40px' }}>
      <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Flame size={24} color="#ff4d4d" /> Daily Breakout Game
      </h2>
      
      <Link href={`/app/${encodeURIComponent(app.appId)}`} style={{ textDecoration: 'none', color: 'inherit' }}>
        <div className="glass-panel" style={{ 
          display: 'flex', 
          overflow: 'hidden',
          transition: 'transform 0.2s, box-shadow 0.2s',
          cursor: 'pointer',
        }}
        onMouseOver={(e) => {
          e.currentTarget.style.transform = 'translateY(-4px)';
          e.currentTarget.style.boxShadow = '0 12px 40px rgba(0,0,0,0.5)';
        }}
        onMouseOut={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
          e.currentTarget.style.boxShadow = '0 8px 32px rgba(0,0,0,0.3)';
        }}
        >
          {app.headerImage && (
            <div style={{ width: '40%', minHeight: '250px', backgroundImage: `url(${app.headerImage})`, backgroundSize: 'cover', backgroundPosition: 'center' }}></div>
          )}
          
          <div style={{ padding: '32px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ display: 'flex', gap: '24px', alignItems: 'center', marginBottom: '16px' }}>
              <img src={app.icon} alt={app.title} style={{ width: '80px', height: '80px', borderRadius: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }} />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <span style={{ background: '#ff4d4d', color: 'white', padding: '2px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase' }}>
                    Trending #1
                  </span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Released: {app.released || 'Recently'}</span>
                </div>
                <h3 style={{ fontSize: '2rem', fontWeight: 800, margin: 0, lineHeight: 1.1 }}>{app.title}</h3>
                <p style={{ color: 'var(--accent-color)', margin: '4px 0 0 0', fontWeight: 600 }}>{app.developer}</p>
              </div>
            </div>
            
            <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', lineHeight: 1.5, marginBottom: '24px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {app.summary}
            </p>
            
            <div style={{ display: 'flex', gap: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Star size={20} fill="#FFD700" color="#FFD700" />
                <span style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{app.scoreText || '4.5'}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Download size={20} color="var(--text-secondary)" />
                <span style={{ fontWeight: 'bold', fontSize: '1.1rem' }}>{app.installs}</span>
              </div>
              <div style={{ marginLeft: 'auto' }}>
                <span className="btn-primary" style={{ padding: '8px 24px', fontSize: '0.9rem' }}>Analyze Data</span>
              </div>
            </div>
          </div>
        </div>
      </Link>
    </div>
  );
}
