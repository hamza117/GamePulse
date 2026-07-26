'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { 
  Bell, Moon, Sun, Check, Sparkles, Menu, X, ChevronDown,
  Flame, TrendingUp, Target, Clock, BarChart3, Trophy, GitCompare, Bookmark 
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import styles from './Navbar.module.css';

function NavbarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showIntelMenu, setShowIntelMenu] = useState(false);
  const [hasUnread, setHasUnread] = useState(true);
  const [theme, setTheme] = useState('dark');
  const [mobileOpen, setMobileOpen] = useState(false);
  
  const dropdownRef = useRef(null);
  const intelMenuRef = useRef(null);

  const currentTab = (pathname === '/' && searchParams?.get('tab')) ? searchParams.get('tab') : 'trending';

  const alerts = [
    { id: 1, text: "🚨 Roblox just dropped 2 spots in Top Grossing!", time: "10 mins ago" },
    { id: 2, text: "📈 Subway Surfers downloads spiked by 14% today.", time: "2 hours ago" },
    { id: 3, text: "🚀 Daily Radar updated with 18 new breakout games.", time: "4 hours ago" },
    { id: 4, text: "⚠️ New Negative Reviews detected for Candy Crush.", time: "6 hours ago" },
  ];

  const intelligenceLinks = [
    { href: '/?tab=trending', tabId: 'trending', label: 'Trending', icon: <Flame size={15} color="#f59e0b" /> },
    { href: '/?tab=fastestGrowing', tabId: 'fastestGrowing', label: 'Fastest Growing', icon: <TrendingUp size={15} color="#10b981" /> },
    { href: '/?tab=dailyRadar', tabId: 'dailyRadar', label: 'Daily Radar', icon: <Target size={15} color="#a855f7" /> },
    { href: '/?tab=newestGames', tabId: 'newestGames', label: 'New Releases', icon: <Sparkles size={15} color="#38bdf8" /> },
    { href: '/?tab=recentlyUpdated', tabId: 'recentlyUpdated', label: 'Recently Updated', icon: <Clock size={15} color="#6366f1" /> },
  ];

  const activeIntelLink = intelligenceLinks.find(l => l.tabId === currentTab) || intelligenceLinks[0];

  const toolLinks = [
    { href: '/market', label: 'Market Overview', icon: <BarChart3 size={15} /> },
    { href: '/rankings', label: 'Global Rankings', icon: <Trophy size={15} /> },
    { href: '/compare', label: 'Compare Apps', icon: <GitCompare size={15} /> },
    { href: '/aso', label: 'ASO Intelligence', icon: <Target size={15} /> },
    { href: '/watchlist', label: 'My Watchlist', icon: <Bookmark size={15} /> },
  ];

  // Load and apply theme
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

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
      if (intelMenuRef.current && !intelMenuRef.current.contains(event.target)) {
        setShowIntelMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close mobile menu & dropdowns on route change
  useEffect(() => {
    setMobileOpen(false);
    setShowIntelMenu(false);
  }, [pathname, searchParams]);

  const handleMarkAsRead = () => {
    setHasUnread(false);
  };

  return (
    <>
      <nav className={styles.navbar}>
        <Link href="/" className={styles.brand}>
          Game<span className={styles.brandHighlight}>Pulse</span>
        </Link>

        {/* Single Intelligence Dropdown Button */}
        <div className={styles.intelDropdownContainer} ref={intelMenuRef}>
          <button
            onClick={() => setShowIntelMenu(prev => !prev)}
            className={`${styles.intelDropdownBtn} ${pathname === '/' ? styles.intelDropdownBtnActive : ''}`}
            title="Switch Dashboard View"
          >
            <span className={styles.navIcon}>{activeIntelLink.icon}</span>
            <span>{activeIntelLink.label}</span>
            <ChevronDown size={14} className={`${styles.chevron} ${showIntelMenu ? styles.chevronRotated : ''}`} />
          </button>

          {showIntelMenu && (
            <div className={styles.intelDropdownMenu}>
              <div className={styles.dropdownHeaderLabel}>MARKET INTELLIGENCE VIEWS</div>
              {intelligenceLinks.map(link => {
                const isActive = pathname === '/' && currentTab === link.tabId;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`${styles.intelMenuItem} ${isActive ? styles.intelMenuItemActive : ''}`}
                    onClick={() => setShowIntelMenu(false)}
                  >
                    <span className={styles.navIcon}>{link.icon}</span>
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className={styles.groupDivider} />

        {/* Tools & Analytics Pages */}
        <div className={styles.navLinks}>
          {toolLinks.map(link => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`${styles.navLink} ${isActive ? styles.navLinkActive : ''}`}
              >
                <span className={styles.navIcon}>{link.icon}</span>
                <span>{link.label}</span>
              </Link>
            );
          })}
        </div>

        <div className={styles.spacer} />

        <div className={styles.actions} ref={dropdownRef}>

          {/* Notification Bell */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className={styles.iconBtn}
              title="Notifications & Watchlist Alerts"
              aria-label="Notifications"
            >
              <Bell size={20} />
              {hasUnread && <span className={styles.badge} />}
            </button>

            {showNotifications && (
              <div className={styles.dropdown}>
                <div className={styles.dropdownHeader}>
                  <h4 className={styles.dropdownTitle}>
                    <Sparkles size={14} color="#818cf8" /> Market Alerts
                  </h4>
                  {hasUnread && (
                    <button onClick={handleMarkAsRead} className={styles.markReadBtn}>
                      <Check size={12} /> Mark read
                    </button>
                  )}
                </div>
                <div className={styles.alertList}>
                  {alerts.map(alert => (
                    <div key={alert.id} className={styles.alertItem}>
                      <div className={styles.alertText}>{alert.text}</div>
                      <div className={styles.alertTime}>{alert.time}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className={styles.iconBtn}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle Theme"
          >
            {theme === 'dark' ? <Moon size={20} /> : <Sun size={20} color="#f59e0b" />}
          </button>

          {/* Hamburger — mobile only */}
          <button
            className={styles.hamburger}
            onClick={() => setMobileOpen(o => !o)}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>

      {/* Mobile Nav Drawer */}
      <div className={`${styles.mobileMenu} ${mobileOpen ? styles.mobileMenuOpen : ''}`}>
        <div className={styles.mobileCategoryTitle}>MARKET INTELLIGENCE VIEWS</div>
        {intelligenceLinks.map(link => {
          const isActive = pathname === '/' && currentTab === link.tabId;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`${styles.mobileNavLink} ${isActive ? styles.mobileNavLinkActive : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              <span style={{ display: 'inline-flex', marginRight: 10 }}>{link.icon}</span>
              {link.label}
            </Link>
          );
        })}

        <div className={styles.mobileCategoryTitle} style={{ marginTop: 16 }}>TOOLS & ANALYTICS</div>
        {toolLinks.map(link => {
          const isActive = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`${styles.mobileNavLink} ${isActive ? styles.mobileNavLinkActive : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              <span style={{ display: 'inline-flex', marginRight: 10 }}>{link.icon}</span>
              {link.label}
            </Link>
          );
        })}
      </div>
    </>
  );
}

export default function Navbar() {
  return (
    <Suspense fallback={
      <nav className={styles.navbar}>
        <Link href="/" className={styles.brand}>
          Game<span className={styles.brandHighlight}>Pulse</span>
        </Link>
      </nav>
    }>
      <NavbarInner />
    </Suspense>
  );
}


