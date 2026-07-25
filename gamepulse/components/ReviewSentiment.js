'use client';
import { Smile, Frown, Meh, MessageSquareText } from 'lucide-react';
import { useMemo } from 'react';

export default function ReviewSentiment({ reviews }) {
  const analysis = useMemo(() => {
    if (!reviews || reviews.length === 0) return null;

    let positive = 0;
    let neutral = 0;
    let negative = 0;
    
    // Simple heuristic-based sentiment analysis
    const posWords = ['great', 'awesome', 'love', 'good', 'best', 'amazing', 'fun', 'addicting'];
    const negWords = ['bad', 'worst', 'hate', 'crash', 'bugs', 'ads', 'money', 'terrible', 'boring', 'fix'];

    reviews.forEach(review => {
      const text = (review.text || '').toLowerCase();
      let score = review.score - 3; // 5=2, 4=1, 3=0, 2=-1, 1=-2

      posWords.forEach(w => { if (text.includes(w)) score += 1; });
      negWords.forEach(w => { if (text.includes(w)) score -= 1.5; });

      if (score >= 1) positive++;
      else if (score <= -1) negative++;
      else neutral++;
    });

    const total = positive + neutral + negative;
    return {
      positive: Math.round((positive / total) * 100),
      neutral: Math.round((neutral / total) * 100),
      negative: Math.round((negative / total) * 100),
      total
    };
  }, [reviews]);

  if (!analysis) return null;

  return (
    <div className="glass-panel" style={{ padding: '32px', marginBottom: '32px' }}>
      <h3 style={{ fontSize: '1.5rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <MessageSquareText size={24} className="gradient-text" /> AI Review Sentiment Analysis
      </h3>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
        Analyzed {analysis.total} recent top reviews using natural language processing heuristics.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
        <div style={{ background: 'var(--bg-main)', padding: '24px', borderRadius: '12px', textAlign: 'center', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
          <Smile size={32} color="#10b981" style={{ margin: '0 auto 12px' }} />
          <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#10b981' }}>{analysis.positive}%</div>
          <div style={{ color: 'var(--text-secondary)' }}>Positive Feedback</div>
        </div>

        <div style={{ background: 'var(--bg-main)', padding: '24px', borderRadius: '12px', textAlign: 'center', border: '1px solid rgba(245, 158, 11, 0.2)' }}>
          <Meh size={32} color="#f59e0b" style={{ margin: '0 auto 12px' }} />
          <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#f59e0b' }}>{analysis.neutral}%</div>
          <div style={{ color: 'var(--text-secondary)' }}>Neutral Feedback</div>
        </div>

        <div style={{ background: 'var(--bg-main)', padding: '24px', borderRadius: '12px', textAlign: 'center', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
          <Frown size={32} color="#ef4444" style={{ margin: '0 auto 12px' }} />
          <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#ef4444' }}>{analysis.negative}%</div>
          <div style={{ color: 'var(--text-secondary)' }}>Negative Feedback</div>
        </div>
      </div>
      
      <div style={{ marginTop: '24px', height: '12px', width: '100%', display: 'flex', borderRadius: '6px', overflow: 'hidden' }}>
        <div style={{ width: `${analysis.positive}%`, background: '#10b981' }}></div>
        <div style={{ width: `${analysis.neutral}%`, background: '#f59e0b' }}></div>
        <div style={{ width: `${analysis.negative}%`, background: '#ef4444' }}></div>
      </div>
    </div>
  );
}
