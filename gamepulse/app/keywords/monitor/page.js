import KeywordMonitor from '@/components/KeywordMonitor';
import styles from '@/components/detail.module.css';

export const metadata = {
  title: 'Keyword Monitor | GamePulse',
  description: 'Track where an app ranks in Google Play and App Store search for the keywords you care about.',
};

export default function KeywordMonitorPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Keyword Monitor</h1>
      <p className={styles.lead}>
        Track where an app ranks in live store search (US) for a keyword: the first ~30 Google Play results (all Google shows) and the App Store top 200. Ranks are checked
        once a day when you open this page and kept in this browser.
      </p>
      <KeywordMonitor />
    </div>
  );
}
