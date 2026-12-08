export function Sparkline({ values, width = 640, height = 160 }: { values: number[]; width?: number; height?: number }) {
  if (values.length < 2) return <p className="text-sm text-muted">Not enough price history yet.</p>;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * width},${height - ((v - min) / span) * (height - 8) - 4}`).join(" ");
  const up = values[values.length - 1] >= values[0];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40" preserveAspectRatio="none" role="img" aria-label="Price chart">
      <polyline fill="none" stroke={up ? "var(--up)" : "var(--down)"} strokeWidth="2" vectorEffect="non-scaling-stroke" points={pts} />
    </svg>
  );
}
