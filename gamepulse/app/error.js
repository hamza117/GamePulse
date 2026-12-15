'use client'; // Error boundaries must be Client Components

import Link from 'next/link';
import styles from '@/components/detail.module.css';

// Shown inside the site layout when a page fails, most often because the database refused the query
// (for example when the database host's monthly quota is used up). Keeps the sidebar so visitors can
// still reach pages that don't need the database.
export default function ErrorPage({ unstable_retry }) {
  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Data is temporarily unavailable</h1>
      <p className={styles.lead}>
        This page couldn&apos;t load its data from the GamePulse database. It usually comes back on its own; please try again in a
        little while.
      </p>
      <div className={styles.filters} style={{ alignItems: 'center' }}>
        <button type="button" className={styles.btn} onClick={() => unstable_retry()}>Try again</button>
        <Link className={styles.btnGhost} href="/">Home</Link>
      </div>
    </div>
  );
}
