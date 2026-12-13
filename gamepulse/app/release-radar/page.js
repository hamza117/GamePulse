import Link from 'next/link';
import { Radar, Star, Building2, Sparkles } from 'lucide-react';
import { getReleaseFeed, readFeedParams, TAGS, DAY_OPTIONS } from '@/lib/releaseFeed';
import styles from './radar.module.css';

export const metadata = {
  title: 'Release Radar | GamePulse',
  description: 'Every new app and game released on the App Store and Google Play, day by day, with developer tags.',
};

const TAG_ICONS = { hit: Star, publisher: Building2, new: Sparkles };

function compact(n) {
  if (!n || n <= 0) return '0';
  if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
}

function dayLabel(day) {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const date = new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
  if (day === today) return `Today · ${date}`;
  if (day === yesterday) return `Yesterday · ${date}`;
  return date;
}

function href(p, change) {
  const next = { ...p, ...change };
  const q = new URLSearchParams();
  if (next.store !== 'all') q.set('store', next.store);
  if (next.type !== 'games') q.set('type', next.type);
  if (next.tags.length) q.set('tags', next.tags.join(','));
  if (next.days !== 7) q.set('days', String(next.days));
  if (next.page > 1) q.set('page', String(next.page));
  const s = q.toString();
  return '/release-radar' + (s ? `?${s}` : '');
}

function Chip({ active, to, children, title }) {
  return (
    <Link href={to} title={title} className={`${styles.chip} ${active ? styles.chipActive : ''}`} scroll={false}>
      {children}
    </Link>
  );
}

function AppCard({ a }) {
  return (
    <a className={styles.card} href={a.url} target="_blank" rel="noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={styles.icon} src={a.icon} alt="" loading="lazy" width={56} height={56} />
      <div className={styles.body}>
        <div className={styles.titleRow}>
          <span className={styles.title}>{a.title}</span>
          <span className={a.store === 'ios' ? styles.storeIos : styles.storePlay}>{a.store === 'ios' ? 'App Store' : 'Google Play'}</span>
        </div>
        <div className={styles.dev}>
          {a.developer}
          {a.developerApps > 1 && <span className={styles.devApps}> · {a.developerApps} apps</span>}
        </div>
        {a.tags.length > 0 && (
          <div className={styles.tags}>
            {a.tags.map((t) => {
              const Icon = TAG_ICONS[t];
              return (
                <span key={t} className={`${styles.tag} ${styles['tag_' + t]}`} title={TAGS[t].hint}>
                  <Icon size={11} /> {TAGS[t].label}
                </span>
              );
            })}
          </div>
        )}
        <div className={styles.meta}>
          <span>{a.category}</span>
          <span>{a.price > 0 ? `$${a.price.toFixed(2)}` : a.offersIAP ? 'Free · IAP' : 'Free'}</span>
          {a.ratings > 0 && (
            <span>
              ★ {a.score.toFixed(1)} ({compact(a.ratings)})
            </span>
          )}
          {a.installs > 0 && <span>{compact(a.installs)} installs</span>}
          {a.estInstalls > 0 && <span title="GamePulse estimate of US downloads">~{compact(a.estInstalls)} US downloads (est.)</span>}
        </div>
      </div>
    </a>
  );
}

export default async function ReleaseRadarPage({ searchParams }) {
  const p = readFeedParams(await searchParams);
  let feed = null;
  try {
    feed = await getReleaseFeed(p);
  } catch (e) {
    console.error('[release-radar]', e);
  }

  const toggleTag = (t) => (p.tags.includes(t) ? p.tags.filter((x) => x !== t) : [...p.tags, t]);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.badge}>
          <Radar size={14} /> Release Radar
        </div>
        <h1 className={styles.h1}>New releases, day by day</h1>
        <p className={styles.lead}>
          Every new app and game our crawler finds on the App Store and Google Play. Use the developer tags to spot launches from proven hit makers and
          big publishers, or from brand-new studios.
        </p>
      </header>

      <div className={styles.filters}>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Store</span>
          {[
            ['all', 'All'],
            ['ios', 'App Store'],
            ['android', 'Google Play'],
          ].map(([v, l]) => (
            <Chip key={v} active={p.store === v} to={href(p, { store: v, page: 1 })}>
              {l}
            </Chip>
          ))}
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Type</span>
          {[
            ['games', 'Games'],
            ['apps', 'Apps'],
            ['all', 'Both'],
          ].map(([v, l]) => (
            <Chip key={v} active={p.type === v} to={href(p, { type: v, page: 1 })}>
              {l}
            </Chip>
          ))}
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Developer</span>
          {Object.entries(TAGS).map(([t, { label, hint }]) => {
            const Icon = TAG_ICONS[t];
            return (
              <Chip key={t} active={p.tags.includes(t)} to={href(p, { tags: toggleTag(t), page: 1 })} title={hint}>
                <Icon size={12} /> {label}
              </Chip>
            );
          })}
        </div>
        <div className={styles.filterGroup}>
          <span className={styles.filterLabel}>Period</span>
          {DAY_OPTIONS.map((d) => (
            <Chip key={d} active={p.days === d} to={href(p, { days: d, page: 1 })}>
              {d} days
            </Chip>
          ))}
        </div>
      </div>

      {!feed && <div className={styles.empty}>Release data is temporarily unavailable. Please try again in a minute.</div>}

      {feed && (
        <>
          <div className={styles.summary}>
            {feed.total.toLocaleString()} release{feed.total === 1 ? '' : 's'} in the last {p.days} days
            {p.tags.length > 0 && ` from ${p.tags.map((t) => TAGS[t].label.toLowerCase() + 's').join(' or ')}`}
          </div>

          {feed.total === 0 && <div className={styles.empty}>No releases match these filters yet. Try a longer period or fewer tags.</div>}

          {feed.groups.map((g) => (
            <section key={g.day} className={styles.day}>
              <h2 className={styles.dayTitle}>
                {dayLabel(g.day)} <span className={styles.dayCount}>{g.items.length}</span>
              </h2>
              <div className={styles.grid}>
                {g.items.map((a) => (
                  <AppCard key={a.id} a={a} />
                ))}
              </div>
            </section>
          ))}

          {feed.hasMore && (
            <div className={styles.more}>
              <Link className={styles.moreBtn} href={href(p, { page: p.page + 1 })} scroll={false}>
                Show more ({(feed.total - feed.shown).toLocaleString()} left)
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
