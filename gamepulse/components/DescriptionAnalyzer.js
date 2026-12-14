'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { analyzeDescription } from '@/lib/textAnalysis';
import styles from './detail.module.css';

// Live keyword analysis of any store description (pasted, or loaded from an app)
export default function DescriptionAnalyzer({ initialTitle = '', initialText = '' }) {
  const [title, setTitle] = useState(initialTitle);
  const [text, setText] = useState(initialText);
  const a = useMemo(() => analyzeDescription(text, title), [text, title]);
  const limit = 4000; // both stores cap descriptions at 4,000 characters

  return (
    <>
      <section className={styles.section}>
        <input className={styles.select} style={{ width: '100%', marginBottom: 10, fontSize: 14, padding: '9px 12px' }} placeholder="App title (optional, to check title words)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea
          className={styles.select}
          style={{ width: '100%', minHeight: 220, fontSize: 13, lineHeight: 1.5, padding: 12, resize: 'vertical' }}
          placeholder="Paste a store description here"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className={styles.muted} style={{ marginTop: 6, fontSize: 12, color: text.length > limit ? 'var(--accent-rose)' : undefined }}>
          {text.length.toLocaleString('en-US')} / {limit.toLocaleString('en-US')} characters{a ? ` · ${a.words} words · ${a.unique} different words` : ''}
        </div>
      </section>

      {!a ? (
        <div className={styles.section}><div className={styles.empty}>Paste at least 20 words to see the analysis.</div></div>
      ) : (
        <>
          <div className={styles.grid2}>
            {[['Top words', a.single], ['2-word phrases', a.double], ['3-word phrases', a.triple]].map(([label, list]) => (
              <section key={label} className={styles.section}>
                <div className={styles.sectionHead}><h2 className={styles.h2}>{label}</h2></div>
                {list.length === 0 ? (
                  <div className={styles.muted}>None repeated.</div>
                ) : (
                  <table className={styles.table}>
                    <thead><tr><th>Phrase</th><th className={styles.num}>Count</th><th className={styles.num}>Density</th></tr></thead>
                    <tbody>
                      {list.map((p) => (
                        <tr key={p.phrase}>
                          <td><Link href={`/keywords?q=${encodeURIComponent(p.phrase)}`}>{p.phrase}</Link></td>
                          <td className={styles.num}>{p.count}</td>
                          <td className={`${styles.num} ${p.density > 3 ? styles.down : ''}`}>{p.density.toFixed(1)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            ))}
            {a.titleWords.length > 0 && (
              <section className={styles.section}>
                <div className={styles.sectionHead}><h2 className={styles.h2}>Title words in the description</h2></div>
                <table className={styles.table}>
                  <tbody>
                    {a.titleWords.map((t) => (
                      <tr key={t.word}><td>{t.word}</td><td className={`${styles.num} ${t.count === 0 ? styles.down : ''}`}>{t.count === 0 ? 'missing' : `×${t.count}`}</td></tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </div>
          <p className={styles.muted} style={{ fontSize: 12 }}>
            Density above ~3% (in red) can read as keyword stuffing. Google Play indexes the description for search; the App Store does not
            (it uses the title, subtitle and keyword field).
          </p>
        </>
      )}
    </>
  );
}
