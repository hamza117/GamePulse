'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search, Flame, Radar, Calendar, BarChart3, Trophy,
  GitCompare, Sparkles, Key, Calculator, ShieldCheck,
  ArrowRight, Clock, TrendingUp, Globe
} from 'lucide-react';

const POPULAR_APPS = [
  { label: 'Brawl Stars', id: 'com.supercell.brawlstars' },
  { label: 'Roblox', id: 'com.roblox.client' },
  { label: 'Block Blast!', id: 'com.block.juggle' },
  { label: 'Royal Match', id: 'com.dreamgames.royalmatch' },
  { label: 'Genshin Impact', id: 'com.miHoYo.GenshinImpact' },
];

const FEATURE_CARDS = [
  {
    title: 'Trending & Momentum Radar',
    desc: 'Track top-velocity mobile games experiencing install surges and chart climbs across Google Play.',
    href: '/?tab=trending',
    icon: Flame,
    color: '#f59e0b',
    badge: 'LIVE CHARTS',
  },
  {
    title: 'Breakout Radar (≤1K)',
    desc: 'Discover early micro-cap games, stealth soft launches, and hidden gems before they blow up.',
    href: '/breakout',
    icon: Radar,
    color: '#fbbf24',
    badge: 'EARLY ALPHA',
  },
  {
    title: 'AI ASO Audit & Keyword Spy',
    desc: 'Inspect any game’s keyword density, metadata health, and spy on competitor ASO strategies.',
    href: '/aso/spy',
    icon: Key,
    color: '#a855f7',
    badge: 'ASO SUITE',
  },
  {
    title: 'Compare Apps Side-by-Side',
    desc: 'Benchmark installs, ratings, update cadence, and estimated revenue between any two titles.',
    href: '/compare',
    icon: GitCompare,
    color: '#38bdf8',
    badge: 'BENCHMARK',
  },
  {
    title: 'Daily Releases & Patch Feed',
    desc: 'Chronological timeline of brand-new Google Play launches and live-ops studio updates.',
    href: '/daily-feed',
    icon: Calendar,
    color: '#10b981',
    badge: 'DAILY SYNC',
  },
  {
    title: 'Revenue & LTV Studio',
    desc: 'Model IAP + ad monetization, ARPPU, DAU, and 30-day revenue projections for any game.',
    href: '/calculator',
    icon: Calculator,
    color: '#34d399',
    badge: 'FINANCE',
  },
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
  const [loadingGames, setLoadingGames] = useState(true);

  useEffect(() => {
    fetch('/api/dashboard/tab?tab=trending&mode=games', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => {
        if (Array.isArray(d?.items)) {
          setTopGames(d.items.slice(0, 8));
        }
      })
      .catch(() => {})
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
    <div style={{ maxWidth: 1240, margin: '0 auto', padding: '32px 24px 64px' }}>
      {/* Hero Section */}
      <section
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 24,
          padding: '56px 32px 44px',
          background: 'radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.14), rgba(15, 23, 42, 0.96) 65%)',
          border: '1px solid rgba(148, 163, 184, 0.16)',
          textAlign: 'center',
          marginBottom: 40,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 14px',
            borderRadius: 999,
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: '#34d399',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.04em',
            marginBottom: 20,
          }}
        >
          <ShieldCheck size={15} />
          REAL-TIME GOOGLE PLAY MARKET & ASO INTELLIGENCE
        </div>

        <h1
          style={{
            fontSize: 'clamp(2rem, 4vw, 3.1rem)',
            fontWeight: 800,
            lineHeight: 1.15,
            color: '#f8fafc',
            maxWidth: 820,
            margin: '0 auto 16px',
          }}
        >
          Uncover Breakout Mobile Games &{' '}
          <span
            style={{
              background: 'linear-gradient(135deg, #fbbf24, #10b981, #38bdf8)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Winning ASO Strategies
          </span>
        </h1>

        <p
          style={{
            fontSize: 16,
            lineHeight: 1.6,
            color: '#94a3b8',
            maxWidth: 660,
            margin: '0 auto 28px',
          }}
        >
          Instant app store metrics, competitor keyword spying, soft-launch detection, and daily chart
          tracking across 6,800+ mobile games.
        </p>

        {/* ASOSpy / StoreSignal Style Search Bar */}
        <form
          onSubmit={handleSearch}
          style={{
            maxWidth: 700,
            margin: '0 auto 16px',
            display: 'flex',
            gap: 8,
            background: 'rgba(11, 17, 32, 0.92)',
            border: '1px solid rgba(148, 163, 184, 0.28)',
            borderRadius: 16,
            padding: 7,
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.4)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 14, color: '#94a3b8' }}>
            <Search size={19} />
          </div>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search game name, package ID (com.supercell.brawlstars), or paste Play Store URL..."
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#f8fafc',
              fontSize: 14,
              padding: '11px 8px',
            }}
          />
          <button
            type="submit"
            style={{
              background: 'linear-gradient(135deg, #f59e0b, #d97706)',
              color: '#0f172a',
              fontWeight: 700,
              fontSize: 14,
              border: 'none',
              borderRadius: 11,
              padding: '11px 22px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Analyze App
          </button>
        </form>

        {/* Quick-try chips */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 8,
            marginBottom: 32,
            fontSize: 12,
          }}
        >
          <span style={{ color: '#64748b', alignSelf: 'center' }}>Popular lookups:</span>
          {POPULAR_APPS.map((app) => (
            <Link
              key={app.id}
              href={`/app/${app.id}`}
              style={{
                padding: '5px 12px',
                borderRadius: 999,
                background: 'rgba(30, 41, 59, 0.85)',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                color: '#e2e8f0',
                textDecoration: 'none',
              }}
            >
              {app.label}
            </Link>
          ))}
        </div>

        {/* Live Platform Stats */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 12,
            maxWidth: 780,
            margin: '0 auto',
          }}
        >
          {[
            { val: '6,875+', label: 'Games Tracked', color: '#fbbf24' },
            { val: '6,620+', label: 'Studios Indexed', color: '#38bdf8' },
            { val: 'Live Sync', label: 'Google Play Data', color: '#34d399' },
            { val: '8 Pro Tools', label: 'ASO & Revenue Suite', color: '#c084fc' },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px solid rgba(148, 163, 184, 0.14)',
                borderRadius: 12,
                padding: '14px 12px',
              }}
            >
              <div style={{ fontSize: 20, fontWeight: 800, color: stat.color }}>{stat.val}</div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Intelligence Suite Grid */}
      <section style={{ marginBottom: 48 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 700, color: '#f8fafc', margin: 0 }}>
              Complete App Intelligence Suite
            </h2>
            <p style={{ fontSize: 13, color: '#94a3b8', margin: '4px 0 0' }}>
              Everything you need to research markets, spy on keywords, and spot breakout games early.
            </p>
          </div>
          <Link
            href="/?tab=trending"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              color: '#fbbf24',
              fontSize: 13,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Open Live Radar <ArrowRight size={15} />
          </Link>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 16,
          }}
        >
          {FEATURE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.title}
                href={card.href}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  padding: 20,
                  borderRadius: 16,
                  background: 'rgba(15, 23, 42, 0.75)',
                  border: '1px solid rgba(148, 163, 184, 0.15)',
                  textDecoration: 'none',
                  transition: 'border-color 0.2s ease',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'rgba(30, 41, 59, 0.9)',
                      border: `1px solid ${card.color}40`,
                    }}
                  >
                    <Icon size={19} color={card.color} />
                  </div>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '3px 8px',
                      borderRadius: 999,
                      background: `${card.color}1a`,
                      color: card.color,
                      letterSpacing: '0.04em',
                    }}
                  >
                    {card.badge}
                  </span>
                </div>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: '#f1f5f9', margin: 0 }}>{card.title}</h3>
                <p style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.5, margin: 0 }}>{card.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Top Trending Games Preview */}
      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 700, color: '#f8fafc', margin: 0 }}>
              Top Trending Games Right Now
            </h2>
            <p style={{ fontSize: 13, color: '#94a3b8', margin: '4px 0 0' }}>
              Live snapshot from Google Play — click any game for full ASO & revenue analytics.
            </p>
          </div>
          <Link
            href="/?tab=trending"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 10,
              background: 'rgba(245, 158, 11, 0.14)',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              color: '#fbbf24',
              fontSize: 13,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            View All 100 Games <ArrowRight size={15} />
          </Link>
        </div>

        {loadingGames ? (
          <div style={{ color: '#94a3b8', fontSize: 14, padding: '24px 0' }}>Loading trending games...</div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: 14,
            }}
          >
            {topGames.map((g) => (
              <Link
                key={g.appId}
                href={`/app/${g.appId}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 14,
                  borderRadius: 14,
                  background: 'rgba(15, 23, 42, 0.75)',
                  border: '1px solid rgba(148, 163, 184, 0.14)',
                  textDecoration: 'none',
                }}
              >
                <img
                  src={g.icon || '/logo.svg'}
                  alt={g.title}
                  width={48}
                  height={48}
                  style={{ borderRadius: 11, objectFit: 'cover', flexShrink: 0 }}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      color: '#f8fafc',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {g.title}
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                    {g.developer?.name || 'Studio'}
                  </div>
                  <div style={{ display: 'flex', gap: 10, fontSize: 11, marginTop: 4 }}>
                    <span style={{ color: '#34d399', fontWeight: 600 }}>{formatInstalls(g.installs)}</span>
                    <span style={{ color: '#fbbf24' }}>★ {Number(g.score || 4.4).toFixed(1)}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
