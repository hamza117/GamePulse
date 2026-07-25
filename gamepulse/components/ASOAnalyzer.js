'use client';
import { Target, CheckCircle2, XCircle, AlertTriangle, Key } from 'lucide-react';

export default function ASOAnalyzer({ app }) {
  if (!app) return null;

  const extractKeywords = (text) => {
    if (!text) return [];
    // Remove HTML tags
    const cleanText = text.replace(/<[^>]*>?/gm, ' ').toLowerCase();
    
    const stopWords = new Set(['the', 'and', 'to', 'of', 'a', 'in', 'is', 'that', 'for', 'it', 'with', 'as', 'are', 'on', 'you', 'your', 'this', 'play', 'game', 'can', 'be', 'by', 'an', 'or', 'at', 'all', 'from', 'more', 'up', 'will', 'we', 'about', 'out', 'new', 'have']);
    const words = cleanText.match(/\b[a-z]{3,}\b/g) || [];
    
    const frequency = {};
    words.forEach(w => {
      if (!stopWords.has(w)) {
        frequency[w] = (frequency[w] || 0) + 1;
      }
    });

    const sorted = Object.entries(frequency).sort((a, b) => b[1] - a[1]);
    return sorted.slice(0, 10).map(([word, count]) => ({ word, count }));
  };

  const getAsoScore = () => {
    let score = 100;
    const checks = [];

    // Title Check
    if (app.title.length > 30) {
      score -= 10;
      checks.push({ type: 'warning', text: `Title is ${app.title.length} chars. Optimal is under 30 for max visibility.`, id: 'title' });
    } else {
      checks.push({ type: 'success', text: 'Title length is perfectly optimized.', id: 'title' });
    }

    // Media Check
    if (!app.video) {
      score -= 15;
      checks.push({ type: 'error', text: 'Missing promotional video. Video increases conversion by up to 20%.', id: 'video' });
    } else {
      checks.push({ type: 'success', text: 'Has promotional video trailer.', id: 'video' });
    }

    if (!app.screenshots || app.screenshots.length < 5) {
      score -= 10;
      checks.push({ type: 'warning', text: `Only ${app.screenshots?.length || 0} screenshots. Aim for 5-8 to show gameplay fully.`, id: 'screenshots' });
    } else {
      checks.push({ type: 'success', text: `${app.screenshots.length} screenshots included.`, id: 'screenshots' });
    }

    // Description density (rough check for 'game', 'play' etc)
    const descLength = app.description?.length || 0;
    if (descLength < 500) {
      score -= 15;
      checks.push({ type: 'error', text: 'Description is too short. Google indexes descriptions for keywords. Use 2,000+ chars ideally.', id: 'desc' });
    } else {
      checks.push({ type: 'success', text: 'Description length is good for keyword indexing.', id: 'desc' });
    }

    // Update Frequency
    if (app.updated) {
      const daysSinceUpdate = (new Date() - new Date(app.updated)) / (1000 * 60 * 60 * 24);
      if (daysSinceUpdate > 180) {
        score -= 20;
        checks.push({ type: 'error', text: `Last updated ${Math.floor(daysSinceUpdate)} days ago. Algorithms heavily penalize outdated apps.`, id: 'update' });
      } else {
        checks.push({ type: 'success', text: 'App is actively maintained and recently updated.', id: 'update' });
      }
    }

    return { score: Math.max(0, score), checks };
  };

  const { score, checks } = getAsoScore();
  const topKeywords = extractKeywords(app.description);

  let scoreColor = 'var(--text-primary)';
  if (score >= 80) scoreColor = '#00cc66';
  else if (score >= 60) scoreColor = '#ffaa00';
  else scoreColor = '#ff4d4d';

  return (
    <div className="glass-panel" style={{ padding: '32px' }}>
      <h3 style={{ fontSize: '1.5rem', marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Target size={20} className="gradient-text" /> App Store Optimization (ASO)
      </h3>
      
      <div style={{ display: 'flex', alignItems: 'center', gap: '24px', marginBottom: '32px' }}>
        <div style={{ position: 'relative', width: '120px', height: '120px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg viewBox="0 0 36 36" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
            <path
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              fill="none"
              stroke="var(--bg-main)"
              strokeWidth="3"
            />
            <path
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              fill="none"
              stroke={scoreColor}
              strokeWidth="3"
              strokeDasharray={`${score}, 100`}
            />
          </svg>
          <div style={{ position: 'absolute', fontSize: '1.8rem', fontWeight: 'bold', color: scoreColor }}>
            {score}
          </div>
        </div>
        <div>
          <h4 style={{ fontSize: '1.2rem', marginBottom: '8px' }}>Optimization Score</h4>
          <p style={{ color: 'var(--text-secondary)' }}>
            This score evaluates metadata, media, and update frequency to determine how well this app is optimized for organic store discovery.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {checks.map(check => (
          <div key={check.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', background: 'var(--bg-main)', padding: '16px', borderRadius: 'var(--radius-md)' }}>
            {check.type === 'success' && <CheckCircle2 size={20} color="#00cc66" style={{ flexShrink: 0 }} />}
            {check.type === 'warning' && <AlertTriangle size={20} color="#ffaa00" style={{ flexShrink: 0 }} />}
            {check.type === 'error' && <XCircle size={20} color="#ff4d4d" style={{ flexShrink: 0 }} />}
            <div style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
              {check.text}
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: '32px', borderTop: '1px solid var(--border-color)', paddingTop: '32px' }}>
        <h4 style={{ fontSize: '1.2rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Key size={18} className="gradient-text" /> Extracted Organic Keywords
        </h4>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {topKeywords.map((kw, idx) => (
            <div key={kw.word} style={{ 
              background: idx < 3 ? 'rgba(139, 92, 246, 0.15)' : 'var(--bg-main)', 
              border: idx < 3 ? '1px solid rgba(139, 92, 246, 0.5)' : '1px solid var(--border-color)',
              padding: '6px 12px', 
              borderRadius: '16px', 
              fontSize: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <span style={{ fontWeight: 'bold' }}>{kw.word}</span>
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>x{kw.count}</span>
            </div>
          ))}
          {topKeywords.length === 0 && <div style={{ color: 'var(--text-secondary)' }}>No keywords extracted.</div>}
        </div>
      </div>
    </div>
  );
}
