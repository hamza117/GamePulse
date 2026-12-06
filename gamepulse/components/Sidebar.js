'use client';

import React, { useState, useEffect, Suspense, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Bell, Moon, Sun, Check, Sparkles, Menu, X, Flame, Home,
  TrendingUp, Target, Clock, BarChart3, Trophy, ChevronRight, ChevronDown,
  GitCompare, Bookmark, Radar, Key, Calculator, FileText, Calendar,
  Compass, Layers, Wrench, LineChart
} from 'lucide-react';
import styles from './Sidebar.module.css';

const navTree = [
  {
    id: 'home',
    label: 'Home',
    href: '/',
    icon: Home,
    color: '#a855f7',
  },
  {
    id: 'explore',
    label: 'Explore',
    icon: Compass,
    color: '#f59e0b',
    children: [
      { id: 'trending', label: 'Trending', href: '/?tab=trending', icon: Flame, color: '#f59e0b' },
      { id: 'newestGames', label: 'New Games', href: '/?tab=newestGames', icon: Sparkles, color: '#10b981' },
      { id: 'recentlyUpdated', label: 'Recently Updated', href: '/?tab=recentlyUpdated', icon: Clock, color: '#38bdf8' },
      { id: 'breakout', label: 'Breakout Radar (≤1K)', href: '/breakout', icon: Radar, color: '#fbbf24' },
      { id: 'daily', label: 'Daily Feed', href: '/daily-feed', icon: Calendar, color: '#f59e0b' },
    ],
  },
  {
    id: 'marketGroup',
    label: 'Market & Charts',
    icon: LineChart,
    color: '#38bdf8',
    children: [
      { id: 'market', label: 'Market Overview', href: '/market', icon: BarChart3, color: '#38bdf8' },
      { id: 'rankings', label: 'Global Rankings', href: '/rankings', icon: Trophy, color: '#fbbf24' },
      { id: 'genres', label: 'Genre Breakdown', href: '/genres', icon: Layers, color: '#34d399' },
      { id: 'heatmap', label: 'Market Heatmap', href: '/heatmap', icon: TrendingUp, color: '#f59e0b' },
    ],
  },
  {
    id: 'compare',
    label: 'Compare Apps',
    href: '/compare',
    icon: GitCompare,
    color: '#38bdf8',
  },
  {
    id: 'keywordGroup',
    label: 'ASO & Keywords',
    icon: Key,
    color: '#a855f7',
    children: [
      { id: 'asoAudit', label: 'AI ASO Audit', href: '/aso/audit', icon: Sparkles, color: '#a855f7' },
      { id: 'asoSpy', label: 'ASO Keyword Spy', href: '/aso/spy', icon: Key, color: '#8b5cf6' },
      { id: 'asoOverview', label: 'ASO Workbench', href: '/aso', icon: Target, color: '#c084fc' },
    ],
  },
  {
    id: 'toolsGroup',
    label: 'Tools & Reports',
    icon: Wrench,
    color: '#10b981',
    children: [
      { id: 'calculator', label: 'Revenue & LTV Studio', href: '/calculator', icon: Calculator, color: '#10b981' },
      { id: 'reports', label: 'Executive Reports', href: '/reports', icon: FileText, color: '#38bdf8' },
      { id: 'insights', label: 'AI Insights', href: '/insights', icon: Sparkles, color: '#fbbf24' },
    ],
  },
  {
    id: 'watchlist',
    label: 'Alerts & Watchlist',
    href: '/watchlist',
    icon: Bookmark,
    color: '#f59e0b',
  },
];

const alertsData = [
  { id: 1, title: 'New Trending App', message: 'Genshin Impact is trending in top 10 grossing.', time: '10m ago' },
  { id: 2, title: 'Update Released', message: 'Call of Duty Mobile v2.0 is out.', time: '1h ago' },
  { id: 3, title: 'Watchlist Alert', message: 'Minecraft hit #1 in paid category.', time: '3h ago' },
  { id: 4, title: 'Server Maintenance', message: 'Scheduled maintenance in 2 days.', time: '1d ago' },
];

function SidebarContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState('dark');
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState(alertsData);
  const [openGroups, setOpenGroups] = useState({ explore: true });
  const notifRef = useRef(null);

  const isActive = (link) => {
    if (!link.href) return false;
    if (link.href === '/') {
      return pathname === '/' && !searchParams.get('tab');
    }
    if (link.href.startsWith('/?tab=')) {
      return pathname === '/' && searchParams.get('tab') === link.id;
    }
    return pathname === link.href;
  };

  // Auto-expand the parent group whose child is currently active
  useEffect(() => {
    const activeParent = navTree.find(
      (item) => item.children && item.children.some((child) => isActive(child))
    );
    if (activeParent) {
      setOpenGroups((prev) => ({ ...prev, [activeParent.id]: true }));
    }
  }, [pathname, searchParams]);

  useEffect(() => {
    const savedTheme = localStorage.getItem('gamepulse_theme') || 'dark';
    setTheme(savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);

    const loadAlerts = () => {
      try {
        const watchlist = JSON.parse(localStorage.getItem('gamepulse_watchlist') || '[]');
        const alertsConfig = JSON.parse(localStorage.getItem('gamepulse_watchlist_alerts') || '{}');
        if (watchlist.length > 0) {
          const dynamicAlerts = [
            {
              id: 'wl-1',
              title: 'Watchlist Live Feed',
              message: `Monitoring ${watchlist.length} tracked apps (${alertsConfig.ratingDrop ? 'Rating' : ''} ${alertsConfig.installSurge ? '• Velocity' : ''} ${alertsConfig.versionUpdate ? '• Builds' : ''})`,
              time: 'Just now'
            },
            ...alertsData
          ];
          setNotifications(dynamicAlerts);
        }
      } catch (e) {}
    };

    loadAlerts();
    window.addEventListener('watchlist_alerts_updated', loadAlerts);
    window.addEventListener('watchlist_updated', loadAlerts);
    return () => {
      window.removeEventListener('watchlist_alerts_updated', loadAlerts);
      window.removeEventListener('watchlist_updated', loadAlerts);
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    localStorage.setItem('gamepulse_theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
  };

  const toggleGroup = (groupId) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const markAllRead = () => {
    setNotifications([]);
  };

  const closeMobileMenu = () => setIsMobileMenuOpen(false);
  const currentMode = searchParams.get('mode') || 'games';

  const renderNavLinks = (isMobile) => (
    <div className={styles.navSection} style={{ gap: 4 }}>
      {navTree.map((item) => {
        const Icon = item.icon;
        if (item.children) {
          const isOpen = !!openGroups[item.id];
          const hasActiveChild = item.children.some((c) => isActive(c));
          return (
            <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <button
                type="button"
                onClick={() => toggleGroup(item.id)}
                className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${
                  hasActiveChild ? styles.navLinkActive : ''
                }`}
                style={{
                  width: '100%',
                  background: isOpen ? 'rgba(30, 41, 59, 0.45)' : 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  justifyContent: 'space-between',
                  textAlign: 'left',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className={styles.navIcon}>
                    <Icon size={18} color={hasActiveChild || isOpen ? item.color : '#94a3b8'} />
                  </div>
                  <span>{item.label}</span>
                </span>
                {isOpen ? (
                  <ChevronDown size={15} color="#94a3b8" />
                ) : (
                  <ChevronRight size={15} color="#64748b" />
                )}
              </button>

              {isOpen && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                    marginLeft: 20,
                    paddingLeft: 12,
                    borderLeft: '1px solid rgba(148, 163, 184, 0.2)',
                    marginTop: 2,
                    marginBottom: 4,
                  }}
                >
                  {item.children.map((child) => {
                    const ChildIcon = child.icon;
                    const active = isActive(child);
                    const href = child.href.startsWith('/?tab=')
                      ? `/?tab=${child.id}&mode=${currentMode}`
                      : child.href;
                    const activeClass = isMobile ? styles.mobileNavLinkActive : styles.navLinkActive;
                    const activeModifier = styles[`navLinkActive_${child.id}`] || '';
                    return (
                      <Link
                        key={child.id}
                        href={href}
                        className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${
                          active ? `${activeClass} ${activeModifier}` : ''
                        }`}
                        style={{ padding: '7px 10px', fontSize: 13 }}
                        onClick={isMobile ? closeMobileMenu : undefined}
                      >
                        <div className={`${styles.navIcon} ${styles[`icon_${child.id}`]}`}>
                          <ChildIcon size={15} color={active ? child.color : '#94a3b8'} />
                        </div>
                        <span>{child.label}</span>
                        {active && (
                          <span
                            className={styles.activeLiveDot}
                            style={{ background: child.color || '#d4a853' }}
                          />
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }

        const active = isActive(item);
        const activeClass = isMobile ? styles.mobileNavLinkActive : styles.navLinkActive;
        const activeModifier = styles[`navLinkActive_${item.id}`] || '';
        return (
          <Link
            key={item.id}
            href={item.href}
            className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${
              active ? `${activeClass} ${activeModifier}` : ''
            }`}
            onClick={isMobile ? closeMobileMenu : undefined}
          >
            <div className={`${styles.navIcon} ${styles[`icon_${item.id}`]}`}>
              <Icon size={18} color={active ? item.color : '#94a3b8'} />
            </div>
            <span>{item.label}</span>
            {active && (
              <span
                className={styles.activeLiveDot}
                style={{ background: item.color || '#d4a853' }}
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

        <nav className={styles.sidebarNav}>
          {renderNavLinks(false)}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.notifWrapper} ref={notifRef}>
            <button
              className={styles.footerBtn}
              onClick={() => setShowNotifications(!showNotifications)}
              aria-label="Notifications"
            >
              <Bell size={20} />
              {notifications.length > 0 && (
                <span className={styles.badge}>{notifications.length}</span>
              )}
            </button>

            {showNotifications && (
              <div className={styles.popover}>
                <div className={styles.popoverHeader}>
                  <span>Notifications</span>
                  {notifications.length > 0 && (
                    <button className={styles.markReadBtn} onClick={markAllRead}>
                      <Check size={14} /> Mark all read
                    </button>
                  )}
                </div>
                <div className={styles.popoverList}>
                  {notifications.length === 0 ? (
                    <div className={styles.emptyNotif}>No new notifications</div>
                  ) : (
                    notifications.map((notif) => (
                      <div key={notif.id} className={styles.alertItem}>
                        <div className={styles.alertTitle}>{notif.title}</div>
                        <div className={styles.alertDesc}>{notif.message}</div>
                        <div className={styles.alertTime}>{notif.time}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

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
