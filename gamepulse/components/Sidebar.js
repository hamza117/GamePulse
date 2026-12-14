'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Megaphone, ScanSearch, Monitor, MessageSquareText, Rocket, Gamepad2, Shapes, Building2, Home, Compass, Database, Radar, Trophy, TrendingUp, GitCompare, KeyRound, BarChart3, History, ListChecks, Search, ArrowLeftRight, Type, Crosshair, Wrench, FileText, Languages, Trash2, Moon, Sun, Menu, X, ChevronRight, ChevronDown } from 'lucide-react';
import styles from './Sidebar.module.css';
import GlobalSearch from './GlobalSearch';

const navTree = [
  { id: 'home', label: 'Home', href: '/', icon: Home, color: '#a855f7' },
  {
    id: 'explore',
    label: 'Explore',
    icon: Compass,
    color: '#38bdf8',
    children: [
      { id: 'explorer', label: 'App Market Explorer', href: '/app-market-explorer', icon: Database, color: '#38bdf8' },
      { id: 'store-search', label: 'Real-Time Store Search', href: '/store-search', icon: Search, color: '#38bdf8' },
      { id: 'charts', label: 'Top Charts', href: '/top-charts', icon: Trophy, color: '#f472b6' },
      { id: 'trending', label: 'Trending', href: '/trending', icon: TrendingUp, color: '#34d399' },
      { id: 'radar', label: 'Release Radar', href: '/release-radar', icon: Radar, color: '#fbbf24' },
      { id: 'updates', label: 'Updates Timeline', href: '/updates', icon: History, color: '#fb923c' },
      { id: 'transfers', label: 'Ownership Transfers', href: '/transfers', icon: ArrowLeftRight, color: '#f87171' },
    ],
  },
  {
    id: 'games',
    label: 'Games',
    icon: Gamepad2,
    color: '#4ade80',
    children: [
      { id: 'genres', label: 'Game Genres', href: '/games/genres', icon: Shapes, color: '#4ade80' },
      { id: 'publishers', label: 'Top Game Publishers', href: '/games/publishers', icon: Building2, color: '#4ade80' },
      { id: 'soft-launch', label: 'Soft Launch Tracker', href: '/games/soft-launch', icon: Rocket, color: '#4ade80' },
      { id: 'steam', label: 'Steam Charts', href: '/steam', icon: Monitor, color: '#4ade80' },
    ],
  },
  { id: 'lists', label: 'App Lists', href: '/lists', icon: ListChecks, color: '#f472b6' },
  { id: 'compare', label: 'Compare', href: '/compare', icon: GitCompare, color: '#60a5fa' },
  {
    id: 'keyword',
    label: 'Keywords',
    icon: KeyRound,
    color: '#a78bfa',
    children: [
      { id: 'kw-research', label: 'Keyword Research', href: '/keywords', icon: KeyRound, color: '#a78bfa' },
      { id: 'kw-auto', label: 'Keyword Autocompletes', href: '/keywords/autocompletes', icon: Type, color: '#a78bfa' },
      { id: 'kw-monitor', label: 'Keyword Monitor', href: '/keywords/monitor', icon: Crosshair, color: '#a78bfa' },
      { id: 'kw-inspector', label: 'Keyword Inspector', href: '/keywords/inspector', icon: ScanSearch, color: '#a78bfa' },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    icon: Wrench,
    color: '#fbbf24',
    children: [
      { id: 'desc', label: 'Description Analyzer', href: '/tools/description-analyzer', icon: FileText, color: '#fbbf24' },
      { id: 'l10n', label: 'Localization Hub', href: '/tools/localization', icon: Languages, color: '#fbbf24' },
      { id: 'reviews', label: 'Review Insights', href: '/tools/reviews', icon: MessageSquareText, color: '#fbbf24' },
      { id: 'ads', label: 'Ad Network Intelligence', href: '/tools/ad-networks', icon: Megaphone, color: '#fbbf24' },
    ],
  },
  {
    id: 'statistics',
    label: 'Statistics',
    icon: BarChart3,
    color: '#22d3ee',
    children: [
      { id: 'stats', label: 'Store Comparison', href: '/store-stats', icon: BarChart3, color: '#22d3ee' },
      { id: 'removals', label: 'App Removal Stats', href: '/stats/removals', icon: Trash2, color: '#22d3ee' },
    ],
  },
];

// Which group holds the current page (opened automatically)
const groupOf = (path) => navTree.find((g) => g.children?.some((c) => c.href === path))?.id;

function SidebarContent() {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState('dark');
  const [openGroups, setOpenGroups] = useState(() => ({ [groupOf(pathname) || 'explore']: true }));

  useEffect(() => {
    const g = groupOf(pathname);
    if (g) setOpenGroups((prev) => (prev[g] ? prev : { ...prev, [g]: true }));
  }, [pathname]);

  useEffect(() => {
    const savedTheme = localStorage.getItem('gamepulse_theme') || 'dark';
    setTheme(savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    localStorage.setItem('gamepulse_theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
  };

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const toggleGroup = (id) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderNavLinks = (isMobile) => (
    <div className={styles.navSection} style={{ gap: 4 }}>
      {navTree.map((item) => {
        const Icon = item.icon;
        if (item.children) {
          const isOpen = !!openGroups[item.id];
          const hasActiveChild = item.children.some((c) => pathname === c.href);
          return (
            <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <button
                type="button"
                onClick={() => toggleGroup(item.id)}
                className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${hasActiveChild ? styles.navLinkActive : ''}`}
                style={{ width: '100%', background: isOpen ? 'rgba(30, 41, 59, 0.45)' : 'transparent', border: 'none', cursor: 'pointer', justifyContent: 'space-between', textAlign: 'left' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className={styles.navIcon}><Icon size={18} color={hasActiveChild || isOpen ? item.color : '#94a3b8'} /></div>
                  <span>{item.label}</span>
                </span>
                {isOpen ? <ChevronDown size={15} color="#94a3b8" /> : <ChevronRight size={15} color="#64748b" />}
              </button>
              {isOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginLeft: 20, paddingLeft: 12, borderLeft: '1px solid rgba(148, 163, 184, 0.2)', marginTop: 2, marginBottom: 4 }}>
                  {item.children.map((child) => {
                    const ChildIcon = child.icon;
                    const active = pathname === child.href;
                    const activeClass = isMobile ? styles.mobileNavLinkActive : styles.navLinkActive;
                    return (
                      <Link
                        key={child.id}
                        href={child.href}
                        className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${active ? activeClass : ''}`}
                        style={{ padding: '7px 10px', fontSize: 13 }}
                        onClick={isMobile ? closeMobileMenu : undefined}
                      >
                        <div className={styles.navIcon}><ChildIcon size={15} color={active ? child.color : '#94a3b8'} /></div>
                        <span>{child.label}</span>
                        {active && <span className={styles.activeLiveDot} style={{ background: child.color }} />}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }

        const active = pathname === item.href;
        const activeClass = isMobile ? styles.mobileNavLinkActive : styles.navLinkActive;
        return (
          <Link
            key={item.id}
            href={item.href}
            className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${active ? activeClass : ''}`}
            onClick={isMobile ? closeMobileMenu : undefined}
          >
            <div className={styles.navIcon}>
              <Icon size={18} color={active ? item.color : '#94a3b8'} />
            </div>
            <span>{item.label}</span>
            {active && (
              <span
                className={styles.activeLiveDot}
                style={{ background: item.color }}
              />
            )}
          </Link>
        );
      })}
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className={styles.sidebar}>
        <div className={styles.sidebarHeader}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="/logo.svg" alt="GamePulse" width={28} height={28} style={{ borderRadius: 7 }} />
            <span>Game<span className={styles.brandHighlight}>Pulse</span></span>
          </Link>
        </div>

        <div style={{ padding: '0 12px 8px' }}>
          <GlobalSearch />
        </div>

        <nav className={styles.sidebarNav}>
          {renderNavLinks(false)}
        </nav>

        <div className={styles.sidebarFooter}>
          <button className={styles.footerBtn} onClick={toggleTheme} aria-label="Toggle Theme">
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <div className={styles.mobileTopBar}>
        <Link href="/" className={styles.mobileBrand} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="/logo.svg" alt="GamePulse" width={24} height={24} style={{ borderRadius: 6 }} />
          <span>Game<span className={styles.brandHighlight}>Pulse</span></span>
        </Link>
        <button
          className={styles.hamburger}
          onClick={() => setIsMobileMenuOpen(true)}
          aria-label="Open menu"
        >
          <Menu size={24} />
        </button>
      </div>

      {/* Mobile Drawer Overlay */}
      {isMobileMenuOpen && (
        <div className={styles.drawerOverlay} onClick={closeMobileMenu}>
          <div className={styles.drawerContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.drawerHeader}>
              <Link href="/" className={styles.mobileBrand} onClick={closeMobileMenu}>
                Game<span className={styles.brandHighlight}>Pulse</span>
              </Link>
              <button className={styles.closeBtn} onClick={closeMobileMenu} aria-label="Close menu">
                <X size={24} />
              </button>
            </div>
            <div style={{ padding: '0 16px 12px' }}>
              <GlobalSearch onNavigate={closeMobileMenu} />
            </div>
            <nav className={styles.mobileNav}>
              {renderNavLinks(true)}
            </nav>
            <div className={styles.mobileFooter}>
              <button className={styles.mobileFooterBtn} onClick={toggleTheme}>
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function Sidebar() {
  return (
    <Suspense fallback={<aside className={styles.sidebar} />}>
      <SidebarContent />
    </Suspense>
  );
}
