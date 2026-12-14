import { getCompareApps } from '@/lib/appDetail';
import CompareView from '@/components/CompareView';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Compare Apps | GamePulse',
  description: 'Compare up to four apps or games side by side: installs, ratings, growth and revenue estimates.',
};

export default async function ComparePage({ searchParams }) {
  const sp = await searchParams;
  const keys = String(sp.apps || '')
    .split(',')
    .map((k) => decodeURIComponent(k.trim()))
    .filter(Boolean);
  const apps = await getCompareApps(keys);
  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Compare</h1>
      <p className={styles.lead}>Put up to four apps or games side by side. History comes from the daily snapshots GamePulse takes of each app.</p>
      <CompareView apps={apps} />
    </div>
  );
}
