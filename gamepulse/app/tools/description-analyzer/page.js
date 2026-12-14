import { getAppDetail } from '@/lib/appDetail';
import DescriptionAnalyzer from '@/components/DescriptionAnalyzer';
import styles from '@/components/detail.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Description Analyzer | GamePulse',
  description: 'Keyword density of an app store description: top words and phrases, and whether title words appear.',
};

export default async function DescriptionAnalyzerPage({ searchParams }) {
  const sp = await searchParams;
  const m = typeof sp.app === 'string' ? sp.app.match(/^(ios|android):(.+)$/) : null;
  const app = m ? await getAppDetail(m[1], m[2]) : null;
  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Description Analyzer</h1>
      <p className={styles.lead}>
        Paste a store description (yours or a competitor&apos;s) to see which words and phrases it repeats most, their density, and whether
        the title&apos;s keywords appear in it. Open it from any app page to load that app&apos;s description.
      </p>
      <DescriptionAnalyzer key={app?.appId || 'blank'} initialTitle={app?.title || ''} initialText={app?.description || ''} />
    </div>
  );
}
