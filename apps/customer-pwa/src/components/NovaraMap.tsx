import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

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

const CITY_CENTERS: Record<string, [number, number]> = {
  Jos: [9.8965, 8.8883],
  Abuja: [9.0643, 7.4565]
};

// Esri World Street Map (free keyless street tiles, CORS-enabled, no API key watermark or OSM 403 block)
export const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ||
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
export const TILE_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OpenStreetMap contributors';

export const NovaraMap: React.FC<Props> = ({ city, markers, height = 300, onSelectPoint }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectPoint);
  onSelectRef.current = onSelectPoint;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const center = CITY_CENTERS[city] || CITY_CENTERS.Jos;
    const map = L.map(containerRef.current, { zoomControl: true }).setView(center, 12);

    L.tileLayer(TILE_URL, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 18
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onSelectRef.current?.(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Keep tiles filling the container when the layout (grid/tabs) resizes the map.
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(containerRef.current);
    const settle = window.setTimeout(() => map.invalidateSize(), 250);

    return () => {
      ro.disconnect();
      window.clearTimeout(settle);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    const center = CITY_CENTERS[city] || CITY_CENTERS.Jos;
    mapRef.current.setView(center, 12);
  }, [city]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const pickup = markers.find((m) => m.kind === 'pickup');
    const dest = markers.find((m) => m.kind === 'destination');
    const driver = markers.find((m) => m.kind === 'driver');

    if (pickup && dest) {
      L.polyline(
        [
          [pickup.lat, pickup.lng],
          [dest.lat, dest.lng]
        ],
        { color: '#00B87C', weight: 4, opacity: 0.9 }
      ).addTo(group);
    }

    if (driver && pickup) {
      L.polyline(
        [
          [driver.lat, driver.lng],
          [pickup.lat, pickup.lng]
        ],
        { color: '#0EA5E9', weight: 3.5, dashArray: '6, 6' }
      ).addTo(group);
    }

    for (const m of markers) {
      const color =
        m.kind === 'pickup'
          ? '#00B87C'
          : m.kind === 'destination'
          ? '#E11D48'
          : m.kind === 'driver'
          ? m.stale
            ? '#64748B'
            : '#081B2D'
          : m.kind === 'nearby'
          ? '#0EA5E9'
          : '#475569';

      const radius = m.kind === 'nearby' ? 6 : m.kind === 'landmark' ? 5 : 9;
      const circle = L.circleMarker([m.lat, m.lng], {
        radius,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95
      }).addTo(group);

      if (m.kind !== 'nearby') {
        circle.bindTooltip(m.label, { direction: 'top', offset: [0, -6] });
      }
    }
  }, [markers]);

  return (
    <div className="nv-map" style={{ position: 'relative', borderRadius: 16, overflow: 'hidden', border: '1px solid #E2E8F0', isolation: 'isolate', zIndex: 0 }}>
      <div ref={containerRef} style={{ width: '100%', height }} aria-label={`Interactive street map of ${city}`} />
      <div
        style={{
          position: 'absolute',
          top: 8,
          right: 10,
          zIndex: 500,
          background: 'rgba(10,37,64,0.9)',
          color: '#fff',
          padding: '3px 9px',
          borderRadius: 6,
          fontSize: '0.74rem',
          fontWeight: 600,
          pointerEvents: 'none'
        }}
      >
        {city} Live Map {onSelectPoint ? '· Click to pin' : ''}
      </div>
    </div>
  );
};
