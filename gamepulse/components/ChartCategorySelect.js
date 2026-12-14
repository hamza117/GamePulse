'use client';

import { useRouter } from 'next/navigation';
import styles from './detail.module.css';

// Dropdown for /top-charts (category or country; changes the URL)
export default function ChartCategorySelect({ options, value, baseQuery, param = 'cat' }) {
  const router = useRouter();
  return (
    <select
      className={styles.select}
      value={value}
      onChange={(e) => {
        const q = new URLSearchParams(baseQuery);
        q.set(param, e.target.value);
        router.push(`/top-charts?${q.toString()}`);
      }}
    >
      {options.map((o) => (
        <option key={o.key} value={o.key}>{o.label}</option>
      ))}
    </select>
  );
}
