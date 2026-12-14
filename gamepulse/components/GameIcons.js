import Link from 'next/link';

// A row of small game icons linking to their pages (used in genre and publisher tables)
export default function GameIcons({ apps, size = 28 }) {
  if (!apps?.length) return <span style={{ color: 'var(--muted, #8b95a7)' }}>—</span>;
  return (
    <span style={{ display: 'inline-flex', gap: 6 }}>
      {apps.map((a) => (
        <Link key={a.key} href={a.path} title={a.title}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.icon} alt={a.title} width={size} height={size} loading="lazy" style={{ borderRadius: 7, display: 'block' }} />
        </Link>
      ))}
    </span>
  );
}
