import ListsView from '@/components/ListsView';
import styles from '@/components/detail.module.css';

export const metadata = {
  title: 'My Lists | GamePulse',
  description: 'Follow apps and games in your own lists and see how they grow.',
};

export default function ListsPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>My Lists</h1>
      <p className={styles.lead}>Apps and games you saved, with their latest numbers and how much they grew since you saved them.</p>
      <ListsView />
    </div>
  );
}
