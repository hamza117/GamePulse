'use client';

import { useRouter } from 'next/navigation';
import styles from './detail.module.css';

// Category dropdown for /top-charts (changes the URL)
export default function ChartCategorySelect({ options, value, baseQuery }) {
  const router = useRouter();
  return (
    <select
      className={styles.select}
      value={value}
      onChange={(e) => {
        const q = new URLSearchParams(baseQuery);
        q.set('cat', e.target.value);
        router.push(`/top-charts?${q.toString()}`);
      }}
    >
      {options.map((o) => (
        <option key={o.key} value={o.key}>{o.label}</option>
      ))}
    </select>
  );
}
