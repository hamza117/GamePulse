import React from 'react';

export default function BrandedLoader({ label = 'Loading App Intelligence...' }) {
  return (
    <div
      style={{
        minHeight: '75vh',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 24,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '10px 18px',
          borderRadius: 16,
          background: 'rgba(28, 37, 46, 0.75)',
          border: '1px solid rgba(148, 163, 184, 0.16)',
          boxShadow: '0 14px 36px rgba(0, 0, 0, 0.35)',
        }}
      >
        <img
          src="/logo.svg"
          alt="GamePulse"
          width={36}
          height={36}
          style={{ borderRadius: 9 }}
        />
        <span
          style={{
            fontSize: 22,
            fontWeight: 900,
            color: '#f8fafc',
            letterSpacing: '-0.02em',
          }}
        >
          Game<span style={{ color: '#f59e0b' }}>Pulse</span>
        </span>
      </div>

      <div className="spinner" />

      {label && (
        <p style={{ fontSize: 13, color: '#94a3b8', margin: 0, fontWeight: 500 }}>
          {label}
        </p>
      )}
    </div>
  );
}
