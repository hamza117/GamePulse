'use client';

import React, { useState, useEffect, Suspense, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Bell, Moon, Sun, Check, Sparkles, Menu, X, Flame, Home,
  TrendingUp, Target, Clock, BarChart3, Trophy,
  GitCompare, Bookmark, Radar, Key, Calculator, FileText, Calendar
} from 'lucide-react';
import styles from './Sidebar.module.css';

const intelligenceLinks = [
  { id: 'home', label: 'Home', href: '/', icon: Home, color: '#38bdf8' },
  { id: 'trending', label: 'Trending', href: '/?tab=trending', icon: Flame, color: '#d4a853' },
  { id: 'newestGames', label: 'New Games', href: '/?tab=newestGames', icon: Sparkles, color: '#10b981' },
  { id: 'recentlyUpdated', label: 'Recently Updated', href: '/?tab=recentlyUpdated', icon: Clock, color: '#d4a853' },
  { id: 'breakout', label: 'Breakout Radar (≤1K)', href: '/breakout', icon: Radar, color: '#f59e0b' },
  { id: 'daily', label: 'Daily Feed', href: '/daily-feed', icon: Calendar, color: '#f59e0b' },
];

const toolLinks = [
  { id: 'market', label: 'Market Overview', href: '/market', icon: BarChart3, color: '#a0a0a0' },
  { id: 'rankings', label: 'Global Rankings', href: '/rankings', icon: Trophy, color: '#a0a0a0' },
  { id: 'compare', label: 'Compare Apps', href: '/compare', icon: GitCompare, color: '#a0a0a0' },
  { id: 'asoAudit', label: 'AI ASO Audit', href: '/aso/audit', icon: Sparkles, color: '#a855f7' },
  { id: 'asoSpy', label: 'ASO Keyword Spy', href: '/aso/spy', icon: Key, color: '#8b5cf6' },
  { id: 'calculator', label: 'Revenue & LTV Studio', href: '/calculator', icon: Calculator, color: '#10b981' },
  { id: 'reports', label: 'Executive Reports', href: '/reports', icon: FileText, color: '#38bdf8' },
  { id: 'watchlist', label: 'My Watchlist & Alerts', href: '/watchlist', icon: Bookmark, color: '#a0a0a0' },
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
  const notifRef = useRef(null);

  useEffect(() => {
    const savedTheme = localStorage.getItem('gamepulse_theme') || 'dark';
    // eslint-disable-next-line react-hooks/set-state-in-effect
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

  const markAllRead = () => {
    setNotifications([]);
  };

  const isActive = (link) => {
    if (link.href === '/') {
      return pathname === '/' && !searchParams.get('tab');
    }
    if (link.href.startsWith('/?tab=')) {
      return pathname === '/' && searchParams.get('tab') === link.id;
    }
    return pathname === link.href;
  };

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const currentMode = searchParams.get('mode') || 'games';

  const renderNavLinks = (isMobile) => (
    <>
      <div className={styles.navSection}>
        <span className={styles.sectionLabel}>INTELLIGENCE</span>
        {intelligenceLinks.map(link => {
          const Icon = link.icon;
          const active = isActive(link);
          const href = link.href.startsWith('/?tab=') 
            ? `/?tab=${link.id}&mode=${currentMode}`
            : link.href;
          const activeClass = isMobile ? styles.mobileNavLinkActive : styles.navLinkActive;
          const activeModifier = styles[`navLinkActive_${link.id}`] || '';
          return (
            <Link 
              key={link.id} 
              href={href}
              className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${active ? `${activeClass} ${activeModifier}` : ''}`}
              onClick={isMobile ? closeMobileMenu : undefined}
            >
              <div className={`${styles.navIcon} ${styles[`icon_${link.id}`]}`}>
                <Icon size={18} color={active ? (link.color || '#d4a853') : link.color} />
              </div>
              <span>{link.label}</span>
              {active && (
                <span 
                  className={styles.activeLiveDot} 
                  style={{ background: link.color || '#d4a853' }} 
                />
              )}
            </Link>
          );
        })}
      </div>
      
      <div className={styles.navSection}>
        <span className={styles.sectionLabel}>TOOLS</span>
        {toolLinks.map(link => {
          const Icon = link.icon;
          const active = isActive(link);
          const activeClass = isMobile ? styles.mobileNavLinkActive : styles.navLinkActive;
          const activeModifier = styles[`navLinkActive_${link.id}`] || '';
          return (
            <Link 
              key={link.id} 
              href={link.href}
              className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${active ? `${activeClass} ${activeModifier}` : ''}`}
              onClick={isMobile ? closeMobileMenu : undefined}
            >
              <div className={`${styles.navIcon} ${styles[`icon_${link.id}`]}`}>
                <Icon size={18} color={active ? (link.color || '#d4a853') : link.color} />
              </div>
              <span>{link.label}</span>
              {active && (
                <span 
                  className={styles.activeLiveDot} 
                  style={{ background: link.color || '#d4a853' }} 
                />
              )}
            </Link>
          );
        })}
      </div>
    </>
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
              {notifications.length > 0 && <span className={styles.badge} />}
            </button>
            
            {showNotifications && (
              <div className={styles.dropdown}>
                <div className={styles.dropdownHeader}>
                  <h4>Notifications</h4>
                  {notifications.length > 0 && (
                    <button className={styles.markReadBtn} onClick={markAllRead}>
                      <Check size={14} /> Mark all read
                    </button>
                  )}
                </div>
                <div className={styles.dropdownBody}>
                  {notifications.length === 0 ? (
                    <div className={styles.emptyNotif}>No new notifications</div>
                  ) : (
                    notifications.map(notif => (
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

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <>
          <div className={styles.mobileOverlay} onClick={closeMobileMenu} />
          <div className={`${styles.mobileDrawer} ${styles.mobileDrawerOpen}`}>
            {renderNavLinks(true)}
            <div className={styles.sidebarFooter}>
              <button className={styles.footerBtn} onClick={toggleTheme} aria-label="Toggle Theme">
                {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
              </button>
              <button 
                className={styles.hamburger} 
                onClick={closeMobileMenu}
                aria-label="Close menu"
                style={{ marginLeft: 'auto' }}
              >
                <X size={24} />
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export default function Sidebar() {
  return (
    <Suspense fallback={<div className={styles.sidebarFallback}>Loading...</div>}>
      <SidebarContent />
    </Suspense>
  );
}
