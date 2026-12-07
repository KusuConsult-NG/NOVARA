import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface StopPoint {
  stop_type: string;
  address: string;
  lat: number;
  lng: number;
}

interface Props {
  stops: StopPoint[];
  driverLat?: number | null;
  driverLng?: number | null;
  height?: number;
}

export const DriverRouteMap: React.FC<Props> = ({ stops, driverLat, driverLng, height = 220 }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const groupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const first = stops[0] || { lat: 9.8965, lng: 8.8883 };
    const map = L.map(ref.current, { zoomControl: true }).setView([first.lat, first.lng], 13);
    L.tileLayer(
      import.meta.env.VITE_MAP_TILE_URL ||
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri &mdash; OpenStreetMap contributors',
        maxZoom: 18
      }
    ).addTo(map);
    groupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      groupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = groupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    const coords: Array<[number, number]> = [];
    for (const s of stops) {
      coords.push([s.lat, s.lng]);
      L.circleMarker([s.lat, s.lng], {
        radius: 8,
        color: '#fff',
        weight: 2,
        fillColor: s.stop_type === 'pickup' ? '#00A86B' : '#DC2626',
        fillOpacity: 0.95
      })
        .bindTooltip(`${s.stop_type.toUpperCase()}: ${s.address}`)
        .addTo(group);
    }

    if (coords.length >= 2) {
      L.polyline(coords, { color: '#00B87C', weight: 4, opacity: 0.9 }).addTo(group);
    }

    if (driverLat && driverLng) {
      coords.push([driverLat, driverLng]);
      L.circleMarker([driverLat, driverLng], {
        radius: 9,
        color: '#fff',
        weight: 2.5,
        fillColor: '#0EA5E9',
        fillOpacity: 1
      })
        .bindTooltip('Your Vehicle')
        .addTo(group);
    }

    if (coords.length > 0) {
      map.fitBounds(L.latLngBounds(coords), { padding: [30, 30], maxZoom: 15 });
    }
  }, [stops, driverLat, driverLng]);

  return (
    <div style={{ borderRadius: 16, overflow: 'hidden', border: '1px solid #E2E8F0', isolation: 'isolate', position: 'relative', zIndex: 0 }}>
      <div ref={ref} style={{ width: '100%', height }} aria-label="Active ride route map" />
    </div>
  );
};
