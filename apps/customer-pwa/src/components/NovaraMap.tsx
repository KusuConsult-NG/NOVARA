import React from 'react';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  kind: 'pickup' | 'destination' | 'stop' | 'driver' | 'nearby' | 'landmark';
  stale?: boolean;
}

interface Props {
  city: string;
  markers: MapMarker[];
  height?: number;
  onSelectPoint?: (lat: number, lng: number) => void;
}

const CITY_BOUNDS: Record<string, { minLat: number; maxLat: number; minLng: number; maxLng: number }> = {
  Jos: { minLat: 9.61, maxLat: 10.0, minLng: 8.80, maxLng: 8.98 },
  Abuja: { minLat: 8.97, maxLat: 9.14, minLng: 7.23, maxLng: 7.55 }
};

export const NovaraMap: React.FC<Props> = ({ city, markers, height = 280, onSelectPoint }) => {
  const bounds = CITY_BOUNDS[city] || CITY_BOUNDS.Jos;
  const W = 640;
  const H = 340;

  const project = (lat: number, lng: number) => {
    const x = ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * (W - 60) + 30;
    const y = H - (((lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * (H - 60) + 30);
    return { x: Math.max(18, Math.min(W - 18, x)), y: Math.max(18, Math.min(H - 18, y)) };
  };

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onSelectPoint) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = ((e.clientX - rect.left) / rect.width) * W;
    const ry = ((e.clientY - rect.top) / rect.height) * H;
    const lng = bounds.minLng + ((rx - 30) / (W - 60)) * (bounds.maxLng - bounds.minLng);
    const lat = bounds.minLat + ((H - ry - 30) / (H - 60)) * (bounds.maxLat - bounds.minLat);
    onSelectPoint(Number(lat.toFixed(5)), Number(lng.toFixed(5)));
  };

  const pickup = markers.find((m) => m.kind === 'pickup');
  const dest = markers.find((m) => m.kind === 'destination');
  const driver = markers.find((m) => m.kind === 'driver');

  return (
    <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', border: '1px solid #CBD5E1', background: '#E8F0F8' }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height, display: 'block', cursor: onSelectPoint ? 'crosshair' : 'default' }}
        onClick={handleClick}
        role="img"
        aria-label={`Interactive map of ${city}`}
      >
        {/* Subtle road grid */}
        <defs>
          <pattern id="nvGrid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#D2DFEE" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#nvGrid)" />
        {/* Major arterial road hints */}
        <path d="M 40 280 Q 240 180 580 70" fill="none" stroke="#CBD5E1" strokeWidth="8" strokeLinecap="round" />
        <path d="M 90 60 Q 320 190 540 290" fill="none" stroke="#CBD5E1" strokeWidth="6" strokeLinecap="round" />

        {/* Active route line */}
        {pickup && dest && (() => {
          const p1 = project(pickup.lat, pickup.lng);
          const p2 = project(dest.lat, dest.lng);
          return (
            <line
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="#0A2540"
              strokeWidth="4"
              strokeDasharray="8 6"
            />
          );
        })()}

        {/* Driver approach line */}
        {driver && pickup && (() => {
          const d1 = project(driver.lat, driver.lng);
          const p1 = project(pickup.lat, pickup.lng);
          return <line x1={d1.x} y1={d1.y} x2={p1.x} y2={p1.y} stroke="#00A86B" strokeWidth="3" />;
        })()}

        {/* Markers */}
        {markers.map((m) => {
          const { x, y } = project(m.lat, m.lng);
          const color =
            m.kind === 'pickup'
              ? '#00A86B'
              : m.kind === 'destination'
              ? '#D93025'
              : m.kind === 'driver'
              ? m.stale
                ? '#F5A623'
                : '#0A2540'
              : m.kind === 'nearby'
              ? '#0EA5E9'
              : '#64748B';
          const r = m.kind === 'nearby' ? 5 : m.kind === 'landmark' ? 4 : 8;
          return (
            <g key={m.id}>
              <circle cx={x} cy={y} r={r} fill={color} stroke="#fff" strokeWidth="2.5" />
              {m.kind !== 'nearby' && (
                <text x={x + 11} y={y + 4} fontSize="11" fontWeight="600" fill="#0F172A">
                  {m.label.slice(0, 26)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div
        style={{
          position: 'absolute',
          top: 8,
          left: 10,
          background: 'rgba(10,37,64,0.88)',
          color: '#fff',
          padding: '3px 9px',
          borderRadius: 6,
          fontSize: '0.75rem',
          fontWeight: 600
        }}
      >
        {city} Service Map {onSelectPoint ? '· Click map to drop pin' : ''}
      </div>
    </div>
  );
};
