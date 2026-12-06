'use client';
import styles from './SkeletonLoader.module.css';

export function Skeleton({ width = '100%', height = '20px', borderRadius = '8px', style = {} }) {
  return (
    <div 
      className={styles.skeleton} 
      style={{ width, height, borderRadius, ...style }}
    />
  );
}

export function CardSkeleton() {
  return (
    <div className={styles.cardSkeleton}>
      <div className={styles.cardHeader}>
        <Skeleton width="56px" height="56px" borderRadius="12px" />
        <div className={styles.textGroup}>
          <Skeleton width="70%" height="18px" />
          <Skeleton width="40%" height="14px" />
        </div>
      </div>
      <div className={styles.metricsSkeleton}>
        <Skeleton width="35%" height="24px" />
        <Skeleton width="35%" height="24px" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 10 }) {
  return (
    <div className={styles.grid}>
      {Array.from({ length: count }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  );
}
