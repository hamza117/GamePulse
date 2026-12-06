'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search, Flame, Radar, Calendar, BarChart3, Trophy,
  GitCompare, Sparkles, Key, Calculator, ArrowRight,
  ArrowUp, CheckCircle2, Smartphone, Globe, TrendingUp
} from 'lucide-react';

const POPULAR_APPS = [
  { label: 'Brawl Stars', id: 'com.supercell.brawlstars' },
  { label: 'Roblox', id: 'com.roblox.client' },
  { label: 'Block Blast!', id: 'com.block.juggle' },
  { label: 'Royal Match', id: 'com.dreamgames.royalmatch' },
];

function formatInstalls(num) {
  if (!num) return '10K+';
  const n = Number(num);
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + 'B+';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M+';
  if (n >= 1_000) return (n / 1_000).toFixed(0) + 'K+';
  return n.toLocaleString();
}

export default function HomeLanding() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [topGames, setTopGames] = useState([]);
  const [recentGames, setRecentGames] = useState([]);
  const [loadingGames, setLoadingGames] = useState(true);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch('/api/dashboard/tab?tab=trending&mode=games', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .catch(() => ({ items: [] })),
      fetch('/api/dashboard/tab?tab=recentlyUpdated&mode=games', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .catch(() => ({ items: [] })),
    ])
      .then(([trendData, recentData]) => {
        if (Array.isArray(trendData?.items)) setTopGames(trendData.items.slice(0, 6));
        if (Array.isArray(recentData?.items)) setRecentGames(recentData.items.slice(0, 4));
      })
      .finally(() => setLoadingGames(false));
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) return;

    const playUrlMatch = raw.match(/[?&]id=([a-zA-Z0-9._]+)/);
    if (playUrlMatch?.[1]) {
      router.push(`/app/${encodeURIComponent(playUrlMatch[1])}`);
      return;
    }
    if (/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+){1,}$/.test(raw)) {
      router.push(`/app/${encodeURIComponent(raw)}`);
      return;
    }
    router.push(`/search?q=${encodeURIComponent(raw)}`);
  };

  return (
    <div style={{ background: '#141A21', color: '#f8fafc', minHeight: '100vh' }}>
      {/* Sticky ASOSpy-style Top Search Header */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          backdropFilter: 'blur(12px)',
          background: 'rgba(20, 26, 33, 0.85)',
          borderBottom: '1px solid rgba(148, 163, 184, 0.12)',
          padding: '12px 24px',
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <form
            onSubmit={handleSearch}
            style={{
              flex: 1,
              minWidth: 260,
              maxWidth: 520,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: '#1C252E',
              border: '1px solid rgba(148, 163, 184, 0.18)',
              borderRadius: 10,
              padding: '6px 10px',
            }}
          >
            <Search size={16} color="#94a3b8" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by app name, ID, or store URL..."
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#f8fafc',
                fontSize: 13,
              }}
            />
            <span
              style={{
                fontSize: 11,
                color: '#94a3b8',
                background: 'rgba(148, 163, 184, 0.12)',
                padding: '2px 7px',
                borderRadius: 6,
                fontWeight: 600,
              }}
            >
              Ctrl K
            </span>
          </form>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Link
              href="/?tab=trending"
              style={{
                padding: '7px 14px',
                borderRadius: 9,
                background: 'rgba(148, 163, 184, 0.1)',
                color: '#e2e8f0',
                fontSize: 13,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Live Charts
            </Link>
            <Link
              href="/aso/spy"
              style={{
                padding: '7px 14px',
                borderRadius: 9,
                background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Launch ASO Spy
            </Link>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 24px' }}>
        {/* 1. HERO SECTION (ASOSpy Dotted Radial Grid + Gradient Headline) */}
        <section
          style={{
            position: 'relative',
            padding: '84px 16px 76px',
            textAlign: 'center',
            backgroundImage:
              'radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            borderRadius: 24,
            marginTop: 20,
          }}
        >
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: '#a855f7',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: 14,
            }}
          >
            Mobile Game & App Store Intelligence
          </div>

          <h1
            style={{
              fontSize: 'clamp(2.3rem, 5vw, 3.8rem)',
              fontWeight: 800,
              lineHeight: 1.12,
              margin: '0 auto 20px',
              maxWidth: 820,
              color: '#ffffff',
            }}
          >
            Discover powerful
            <br />
            App Intelligence &amp; ASO Tools with{' '}
            <span
              style={{
                background: 'linear-gradient(90deg, #f97316, #a855f7)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              GamePulse
            </span>
          </h1>

          <p
            style={{
              fontSize: 17,
              lineHeight: 1.6,
              color: '#94a3b8',
              maxWidth: 640,
              margin: '0 auto 30px',
            }}
          >
            Monitor live Google Play rankings, uncover ≤1K breakout games, spy on competitor
            keywords, and benchmark downloads &amp; revenue in seconds.
          </p>

          {/* Hero CTAs + Quick Try */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 28,
            }}
          >
            <Link
              href="/?tab=trending"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 24px',
                borderRadius: 12,
                background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
                color: '#fff',
                fontWeight: 700,
                fontSize: 14,
                textDecoration: 'none',
              }}
            >
              Explore Live Radar <ArrowRight size={16} />
            </Link>
            <Link
              href="/breakout"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 22px',
                borderRadius: 12,
                background: '#1C252E',
                border: '1px solid rgba(148, 163, 184, 0.22)',
                color: '#f8fafc',
                fontWeight: 600,
                fontSize: 14,
                textDecoration: 'none',
              }}
            >
              <Radar size={16} color="#fbbf24" /> Breakout Radar (≤1K)
            </Link>
          </div>

          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.1em',
              color: '#64748b',
              marginBottom: 10,
            }}
          >
            AVAILABLE FOR GOOGLE PLAY • QUICK LOOKUPS
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}>
            {POPULAR_APPS.map((app) => (
              <Link
                key={app.id}
                href={`/app/${app.id}`}
                style={{
                  padding: '6px 14px',
                  borderRadius: 999,
                  background: '#1C252E',
                  border: '1px solid rgba(148, 163, 184, 0.18)',
                  color: '#cbd5e1',
                  fontSize: 12,
                  textDecoration: 'none',
                }}
              >
                {app.label}
              </Link>
            ))}
          </div>
        </section>

        {/* 2. MARKET & APP INSIGHTS (2-Column Split: Visual Left, Copy Right) */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 48,
            alignItems: 'center',
            padding: '72px 0',
            borderTop: '1px dashed rgba(148, 163, 184, 0.14)',
          }}
        >
          {/* Left Visual Card */}
          <div
            style={{
              background: '#1C252E',
              border: '1px solid rgba(148, 163, 184, 0.16)',
              borderRadius: 20,
              padding: 24,
              boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#34d399' }}>LIVE MARKET SNAPSHOT</span>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>6,875+ Games Indexed</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                { label: 'Tracked Studios', val: '6,623+', color: '#38bdf8' },
                { label: 'History Snapshots', val: '4,411+', color: '#fbbf24' },
                { label: 'Ranking Records', val: '4,000+', color: '#a855f7' },
                { label: 'Micro-Cap Radars', val: '577 ≤1K', color: '#34d399' },
              ].map((m) => (
                <div
                  key={m.label}
                  style={{
                    background: '#141A21',
                    borderRadius: 12,
                    padding: 16,
                    border: '1px solid rgba(148, 163, 184, 0.1)',
                  }}
                >
                  <div style={{ fontSize: 22, fontWeight: 800, color: m.color }}>{m.val}</div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>{m.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Copy */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#a855f7', marginBottom: 8 }}>
              Market &amp; App Insights
            </div>
            <h2 style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.2, margin: '0 0 14px' }}>
              Understand the Mobile Game Landscape
            </h2>
            <p style={{ fontSize: 15, color: '#94a3b8', lineHeight: 1.6, marginBottom: 20 }}>
              Stop guessing which genres or mechanics are scaling. Inspect real store metrics,
              release velocity, and revenue benchmarks across every category.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                'Live Google Play download, rating & version sync',
                'Daily & monthly revenue estimates with ARPPU modeling',
                'Soft-launch & ≤1K micro-cap breakout detection',
                'Full studio & publisher portfolio tracking',
              ].map((bullet) => (
                <div key={bullet} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: '#cbd5e1' }}>
                  <CheckCircle2 size={17} color="#10b981" style={{ flexShrink: 0 }} />
                  <span>{bullet}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. PLATFORMS & TOOLS GRID (2-Column Split: Copy + 2x2 Buttons Left, Live App Grid Right) */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 48,
            alignItems: 'center',
            padding: '72px 0',
            borderTop: '1px dashed rgba(148, 163, 184, 0.14)',
          }}
        >
          {/* Left Copy & 2x2 Launcher Buttons */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#a855f7', marginBottom: 8 }}>
              Intelligence Suite
            </div>
            <h2 style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.2, margin: '0 0 14px' }}>
              Tools Built for Studios &amp; ASO Teams
            </h2>
            <p style={{ fontSize: 15, color: '#94a3b8', lineHeight: 1.6, marginBottom: 24 }}>
              Jump straight into live charts, compare competitors side by side, or run instant
              monetization and ASO audits.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                { label: 'Trending Radar', href: '/?tab=trending', icon: Flame, color: '#f59e0b' },
                { label: 'Global Rankings', href: '/rankings', icon: Trophy, color: '#fbbf24' },
                { label: 'Compare Apps', href: '/compare', icon: GitCompare, color: '#38bdf8' },
                { label: 'Revenue Studio', href: '/calculator', icon: Calculator, color: '#34d399' },
              ].map((btn) => {
                const Icon = btn.icon;
                return (
                  <Link
                    key={btn.label}
                    href={btn.href}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '13px 14px',
                      borderRadius: 12,
                      background: '#1C252E',
                      border: '1px solid rgba(148, 163, 184, 0.18)',
                      color: '#f8fafc',
                      fontSize: 13,
                      fontWeight: 600,
                      textDecoration: 'none',
                    }}
                  >
                    <Icon size={17} color={btn.color} />
                    <span>{btn.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Right Live Trending Cards Grid */}
          <div
            style={{
              background: '#1C252E',
              border: '1px solid rgba(148, 163, 184, 0.16)',
              borderRadius: 20,
              padding: 20,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#f8fafc' }}>Top Trending Games</span>
              <Link href="/?tab=trending" style={{ fontSize: 12, color: '#a855f7', textDecoration: 'none', fontWeight: 600 }}>
                View all 100 →
              </Link>
            </div>
            {loadingGames ? (
              <div style={{ color: '#94a3b8', fontSize: 13, padding: 20 }}>Loading live games...</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {topGames.map((g) => (
                  <Link
                    key={g.appId}
                    href={`/app/${g.appId}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: 10,
                      borderRadius: 12,
                      background: '#141A21',
                      border: '1px solid rgba(148, 163, 184, 0.12)',
                      textDecoration: 'none',
                    }}
                  >
                    <img
                      src={g.icon || '/logo.svg'}
                      alt={g.title}
                      width={40}
                      height={40}
                      style={{ borderRadius: 9, objectFit: 'cover', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: '#f8fafc',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {g.title}
                      </div>
                      <div style={{ fontSize: 11, color: '#34d399' }}>
                        {formatInstalls(g.installs)} • ★ {Number(g.score || 4.4).toFixed(1)}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 4. KEYWORD MONITOR & ASO INTELLIGENCE (2-Column Split: UI Preview Left, Copy Right) */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 48,
            alignItems: 'center',
            padding: '72px 0',
            borderTop: '1px dashed rgba(148, 163, 184, 0.14)',
          }}
        >
          {/* Left Light-Contrast UI Preview Card (ASOSpy Signature Style) */}
          <div
            style={{
              position: 'relative',
              background: '#f8fafc',
              color: '#0f172a',
              borderRadius: 20,
              padding: 22,
              boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>ASO Keyword Spy Overlap</span>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', background: '#ede9fe', padding: '3px 8px', borderRadius: 999 }}>
                LIVE EXTRACTION
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { kw: 'multiplayer battle', vol: '88', diff: '74' },
                { kw: 'brawl arena', vol: '81', diff: '62' },
                { kw: 'co-op action', vol: '76', diff: '55' },
                { kw: 'team pvp', vol: '72', diff: '49' },
              ].map((row) => (
                <div
                  key={row.kw}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    fontSize: 13,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{row.kw}</span>
                  <div style={{ display: 'flex', gap: 12, fontSize: 12 }}>
                    <span style={{ color: '#059669', fontWeight: 700 }}>Vol {row.vol}</span>
                    <span style={{ color: '#d97706', fontWeight: 700 }}>Diff {row.diff}</span>
                  </div>
                </div>
              ))}
            </div>
            <Link
              href="/aso/spy"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                marginTop: 16,
                padding: '9px 16px',
                borderRadius: 999,
                background: '#0f172a',
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              Keyword Spy <ArrowRight size={14} />
            </Link>
          </div>

          {/* Right Copy */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#a855f7', marginBottom: 8 }}>
              Keyword Monitor
            </div>
            <h2 style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.2, margin: '0 0 14px' }}>
              ASO Intelligence
            </h2>
            <p style={{ fontSize: 15, color: '#94a3b8', lineHeight: 1.6, marginBottom: 20 }}>
              Compare any two competitors side by side to uncover shared keywords, high-volume gaps,
              and AI-audited metadata improvements.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link
                href="/aso/audit"
                style={{
                  padding: '10px 18px',
                  borderRadius: 10,
                  background: '#1C252E',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  color: '#f8fafc',
                  fontSize: 13,
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                Run AI ASO Audit →
              </Link>
            </div>
          </div>
        </section>

        {/* 5. REAL-TIME DAILY FEED (2-Column Split: Copy Left, Live Daily Updates Right) */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 48,
            alignItems: 'center',
            padding: '72px 0',
            borderTop: '1px dashed rgba(148, 163, 184, 0.14)',
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#a855f7', marginBottom: 8 }}>
              Real-Time Store Sync
            </div>
            <h2 style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.2, margin: '0 0 14px' }}>
              Live Patch &amp; Release Radar
            </h2>
            <p style={{ fontSize: 15, color: '#94a3b8', lineHeight: 1.6, marginBottom: 20 }}>
              Every click on Recently Updated or Daily Feed syncs fresh version numbers, build
              dates, and store metrics straight from Google Play.
            </p>
            <Link
              href="/?tab=recentlyUpdated"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '11px 20px',
                borderRadius: 10,
                background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
                color: '#fff',
                fontSize: 13,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              View Recently Updated <ArrowRight size={15} />
            </Link>
          </div>

          <div
            style={{
              background: '#1C252E',
              border: '1px solid rgba(148, 163, 184, 0.16)',
              borderRadius: 20,
              padding: 20,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: '#38bdf8', marginBottom: 12 }}>
              Latest Synced Updates
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentGames.map((g) => (
                <Link
                  key={g.appId}
                  href={`/app/${g.appId}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: '#141A21',
                    border: '1px solid rgba(148, 163, 184, 0.12)',
                    textDecoration: 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <img
                      src={g.icon || '/logo.svg'}
                      alt={g.title}
                      width={34}
                      height={34}
                      style={{ borderRadius: 8, objectFit: 'cover' }}
                    />
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: '#f8fafc',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {g.title}
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: '#94a3b8', whiteSpace: 'nowrap' }}>
                    v{g.version || '1.0'}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 6. FOOTER (ASOSpy Multi-Column Footer) */}
        <footer
          style={{
            borderTop: '1px solid rgba(148, 163, 184, 0.14)',
            padding: '48px 0 64px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 32,
          }}
        >
          <div style={{ gridColumn: 'span 2', minWidth: 220 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <img src="/logo.svg" alt="GamePulse" width={28} height={28} style={{ borderRadius: 7 }} />
              <span style={{ fontSize: 18, fontWeight: 800, color: '#f8fafc' }}>
                Game<span style={{ color: '#f59e0b' }}>Pulse</span>
              </span>
            </div>
            <p style={{ fontSize: 13, color: '#64748b', maxWidth: 280, lineHeight: 1.6 }}>
              Real-time Google Play &amp; mobile game intelligence platform for studios, publishers,
              and ASO teams.
            </p>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc', marginBottom: 12 }}>EXPLORE</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <Link href="/?tab=trending" style={{ color: '#94a3b8', textDecoration: 'none' }}>Trending Games</Link>
              <Link href="/?tab=newestGames" style={{ color: '#94a3b8', textDecoration: 'none' }}>New Games</Link>
              <Link href="/?tab=recentlyUpdated" style={{ color: '#94a3b8', textDecoration: 'none' }}>Recently Updated</Link>
              <Link href="/breakout" style={{ color: '#94a3b8', textDecoration: 'none' }}>Breakout Radar</Link>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc', marginBottom: 12 }}>ASO &amp; TOOLS</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <Link href="/aso/audit" style={{ color: '#94a3b8', textDecoration: 'none' }}>AI ASO Audit</Link>
              <Link href="/aso/spy" style={{ color: '#94a3b8', textDecoration: 'none' }}>ASO Keyword Spy</Link>
              <Link href="/compare" style={{ color: '#94a3b8', textDecoration: 'none' }}>Compare Apps</Link>
              <Link href="/calculator" style={{ color: '#94a3b8', textDecoration: 'none' }}>Revenue Studio</Link>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#f8fafc', marginBottom: 12 }}>MARKETS</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <Link href="/market" style={{ color: '#94a3b8', textDecoration: 'none' }}>Market Overview</Link>
              <Link href="/rankings" style={{ color: '#94a3b8', textDecoration: 'none' }}>Global Rankings</Link>
              <Link href="/genres" style={{ color: '#94a3b8', textDecoration: 'none' }}>Genre Breakdown</Link>
              <Link href="/watchlist" style={{ color: '#94a3b8', textDecoration: 'none' }}>Alerts &amp; Watchlist</Link>
            </div>
          </div>
        </footer>
      </div>

      {/* Floating Back to Top Button (ASOSpy style) */}
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Back to top"
        style={{
          position: 'fixed',
          right: 24,
          bottom: 24,
          width: 44,
          height: 44,
          borderRadius: 999,
          border: 'none',
          background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          boxShadow: '0 8px 24px rgba(99, 102, 241, 0.45)',
          zIndex: 40,
        }}
      >
        <ArrowUp size={18} />
      </button>
    </div>
  );
}
