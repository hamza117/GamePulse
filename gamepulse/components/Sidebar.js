'use client';

import React, { useState, useEffect, Suspense, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Bell, Moon, Sun, Check, Sparkles, Menu, X, Flame,
  TrendingUp, Target, Clock, BarChart3, Trophy,
  GitCompare, Bookmark
} from 'lucide-react';
import styles from './Sidebar.module.css';

const intelligenceLinks = [
  { id: 'trending', label: 'Trending', href: '/?tab=trending', icon: Flame, color: '#d4a853' },
  { id: 'fastestGrowing', label: 'Fastest Growing', href: '/?tab=fastestGrowing', icon: TrendingUp, color: '#5bb98c' },
  { id: 'dailyRadar', label: 'Daily Radar', href: '/?tab=dailyRadar', icon: Target, color: '#c9756b' },
  { id: 'newestGames', label: 'New Releases', href: '/?tab=newestGames', icon: Sparkles, color: '#6bb8c9' },
  { id: 'recentlyUpdated', label: 'Recently Updated', href: '/?tab=recentlyUpdated', icon: Clock, color: '#d4a853' },
];

const toolLinks = [
  { id: 'market', label: 'Market Overview', href: '/market', icon: BarChart3, color: '#a0a0a0' },
  { id: 'rankings', label: 'Global Rankings', href: '/rankings', icon: Trophy, color: '#a0a0a0' },
  { id: 'compare', label: 'Compare Apps', href: '/compare', icon: GitCompare, color: '#a0a0a0' },
  { id: 'asoAudit', label: 'AI ASO Audit', href: '/aso/audit', icon: Sparkles, color: '#a855f7' },
  { id: 'watchlist', label: 'My Watchlist', href: '/watchlist', icon: Bookmark, color: '#a0a0a0' },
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
    setTheme(savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);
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
    if (link.href.startsWith('/?tab=')) {
      return pathname === '/' && searchParams.get('tab') === link.id;
    }
    return pathname === link.href;
  };

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const currentMode = searchParams.get('mode') || 'games';

  const NavLinks = ({ isMobile }) => (
    <>
      <div className={styles.navSection}>
        <span className={styles.sectionLabel}>INTELLIGENCE</span>
        {intelligenceLinks.map(link => {
          const Icon = link.icon;
          const active = isActive(link);
          const href = link.href.startsWith('/?tab=') 
            ? `/?tab=${link.id}&mode=${currentMode}`
            : link.href;
          return (
            <Link 
              key={link.id} 
              href={href}
              className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${active ? styles.navLinkActive : ''}`}
              onClick={isMobile ? closeMobileMenu : undefined}
            >
              <div className={styles.navIcon}>
                <Icon size={18} color={active ? '#d4a853' : link.color} />
              </div>
              {link.label}
            </Link>
          );
        })}
      </div>
      
      <div className={styles.navSection}>
        <span className={styles.sectionLabel}>TOOLS</span>
        {toolLinks.map(link => {
          const Icon = link.icon;
          const active = isActive(link);
          return (
            <Link 
              key={link.id} 
              href={link.href}
              className={`${isMobile ? styles.mobileNavLink : styles.navLink} ${active ? styles.navLinkActive : ''}`}
              onClick={isMobile ? closeMobileMenu : undefined}
            >
              <div className={styles.navIcon}>
                <Icon size={18} color={active ? '#d4a853' : link.color} />
              </div>
              {link.label}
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
          <Link href="/">
            Game<span className={styles.brandHighlight}>Pulse</span>
          </Link>
        </div>
        
        <nav className={styles.sidebarNav}>
          <NavLinks isMobile={false} />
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
        <Link href="/" className={styles.mobileBrand}>
          Game<span className={styles.brandHighlight}>Pulse</span>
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
            <NavLinks isMobile={true} />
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
