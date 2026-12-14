import Link from 'next/link';
import { compact } from '@/lib/format';
import styles from './detail.module.css';

// Compact grid of apps linking to their GamePulse pages
export default function AppRowList({ apps, showDeveloper = false }) {
  if (!apps?.length) return <div className={styles.empty}>Nothing here yet.</div>;
  return (
    <div className={styles.list}>
      {apps.map((a) => (
        <Link key={a.key} href={a.path} className={styles.row}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.rowIcon} src={a.icon} alt="" loading="lazy" width={40} height={40} />
          <div className={styles.rowBody}>
            <div className={styles.rowTitle}>{a.title}</div>
            <div className={styles.rowMeta}>
              <span>{a.store === 'ios' ? 'iOS' : 'Play'}</span>
              {showDeveloper && a.developer && <span>{a.developer}</span>}
              {a.installs > 0 && <span>{a.installsEstimated ? '~' : ''}{compact(a.installs)} installs</span>}
              {a.score > 0 && <span>{a.score.toFixed(1)} ★</span>}
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
