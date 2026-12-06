'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Moon, Sun, Menu, X } from 'lucide-react';
import styles from './Sidebar.module.css';

const navTree = [
  {
    id: 'home',
    label: 'Home',
    href: '/',
    icon: Home,
    color: '#a855f7',
  },
];

function SidebarContent() {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState('dark');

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

  const renderNavLinks = (isMobile) => (
    <div className={styles.navSection} style={{ gap: 4 }}>
      {navTree.map((item) => {
        const Icon = item.icon;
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
