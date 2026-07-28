'use client';

export default function Sparkline({ data = [10, 15, 12, 18, 24, 20, 28], color = '#10b981', width = 60, height = 20 }) {
  if (!data || data.length < 2) {
    data = [10, 14, 12, 18, 22, 26, 30]; // default ascending trend
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  // Build SVG path points
  const points = data.map((val, idx) => {
    const x = (idx / (data.length - 1)) * width;
    const y = height - ((val - min) / range) * (height - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  return (
    <svg width={width} height={height} style={{ overflow: 'visible', verticalAlign: 'middle', display: 'inline-block' }}>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}
