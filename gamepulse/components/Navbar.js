'use client';

import { useState, useEffect, useRef } from 'react';
import { Bell, Moon, Sun, Check, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './Navbar.module.css';

export default function Navbar() {
  const pathname = usePathname();
  const [showNotifications, setShowNotifications] = useState(false);
  const [hasUnread, setHasUnread] = useState(true);
  const [theme, setTheme] = useState('dark');
  const dropdownRef = useRef(null);
  
  const alerts = [
    { id: 1, text: "🚨 Roblox just dropped 2 spots in Top Grossing!", time: "10 mins ago" },
    { id: 2, text: "📈 Subway Surfers downloads spiked by 14% today.", time: "2 hours ago" },
    { id: 3, text: "🚀 Daily Radar updated with 18 new breakout games.", time: "4 hours ago" },
    { id: 4, text: "⚠️ New Negative Reviews detected for Candy Crush.", time: "6 hours ago" },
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

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAsRead = () => {
    setHasUnread(false);
  };

  return (
    <nav className={styles.navbar}>
      <Link href="/" className={styles.brand}>
        Game<span className={styles.brandHighlight}>Pulse</span>
      </Link>
      
      <div className={styles.navLinks}>
        <Link 
          href="/watchlist" 
          className={`${styles.navLink} ${pathname === '/watchlist' ? styles.navLinkActive : ''}`}
        >
          My Watchlist
        </Link>
        <Link 
          href="/market" 
          className={`${styles.navLink} ${pathname === '/market' ? styles.navLinkActive : ''}`}
        >
          Market Overview
        </Link>
        <Link 
          href="/rankings" 
          className={`${styles.navLink} ${pathname === '/rankings' ? styles.navLinkActive : ''}`}
        >
          Global Rankings
        </Link>
        <Link 
          href="/compare" 
          className={`${styles.navLink} ${pathname === '/compare' ? styles.navLinkActive : ''}`}
        >
          Compare Apps
        </Link>
        <Link 
          href="/aso" 
          className={`${styles.navLink} ${pathname === '/aso' ? styles.navLinkActive : ''}`}
        >
          ASO Intelligence
        </Link>
      </div>

      <div className={styles.spacer}></div>
      
      <div className={styles.actions} ref={dropdownRef}>
        
        {/* Notification Bell Button */}
        <div style={{ position: 'relative' }}>
          <button 
            onClick={() => {
              setShowNotifications(!showNotifications);
            }}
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

        {/* Dark / Light Theme Toggle Button */}
        <button 
          onClick={toggleTheme}
          className={styles.iconBtn}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle Theme"
        >
          {theme === 'dark' ? <Moon size={20} /> : <Sun size={20} color="#f59e0b" />}
        </button>

      </div>
    </nav>
  );
}
