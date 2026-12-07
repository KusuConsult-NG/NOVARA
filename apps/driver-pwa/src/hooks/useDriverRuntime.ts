import { useEffect, useRef, useState } from 'react';
import { driverApi, getDriverToken } from '../api';

export interface DriverRuntimeState {
  wakeLockState: 'active' | 'inactive' | 'unsupported';
  gpsState: 'tracking_foreground' | 'stopped' | 'permission_denied' | 'unsupported' | 'suspended_background';
  lastPosition: { lat: number; lng: number; accuracyMeters: number; recordedAt: string } | null;
  lastHeartbeatAt: string | null;
  isOffline: boolean;
  reconnecting: boolean;
}

/**
 * Manages honest foreground-only GPS tracking, Screen Wake Lock API, heartbeat monitoring,
 * browser suspension warnings, and network reconnection recovery (Mandatory PWA Architecture + Section 48).
 * Never simulates background GPS tracking.
 */
export function useDriverRuntime(isOnline: boolean, hasActiveRide: boolean, onReconnect?: () => void) {
  const [state, setState] = useState<DriverRuntimeState>({
    wakeLockState: 'wakeLock' in navigator ? 'inactive' : 'unsupported',
    gpsState: 'geolocation' in navigator ? 'stopped' : 'unsupported',
    lastPosition: null,
    lastHeartbeatAt: null,
    isOffline: !navigator.onLine,
    reconnecting: false
  });

  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const activeTrackingNeeded = isOnline || hasActiveRide;

  // 1. Network connectivity & reconnection recovery
  useEffect(() => {
    const handleOffline = () => setState((s) => ({ ...s, isOffline: true }));
    const handleOnline = () => {
      setState((s) => ({ ...s, isOffline: false, reconnecting: true }));
      onReconnect?.();
      setTimeout(() => setState((s) => ({ ...s, reconnecting: false })), 1500);
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [onReconnect]);

  // 2. Screen Wake Lock API while Online or on Active Ride
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;

    const acquire = async () => {
      if (!activeTrackingNeeded || document.visibilityState !== 'visible') return;
      try {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
        setState((s) => ({ ...s, wakeLockState: 'active' }));
        wakeLockRef.current.addEventListener('release', () => {
          setState((s) => ({ ...s, wakeLockState: 'inactive' }));
        });
      } catch {
        setState((s) => ({ ...s, wakeLockState: 'inactive' }));
      }
    };

    const release = async () => {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // ignore
        }
        wakeLockRef.current = null;
      }
      setState((s) => ({ ...s, wakeLockState: 'inactive' }));
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquire();
      } else if (activeTrackingNeeded) {
        // Honest disclosure: browser backgrounding pauses reliable GPS/Wake Lock
        setState((s) => ({ ...s, gpsState: 'suspended_background', wakeLockState: 'inactive' }));
      }
    };

    if (activeTrackingNeeded) {
      acquire();
    } else {
      release();
    }

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [activeTrackingNeeded]);

  // 3. Foreground GPS tracking (stops immediately when offline & no active ride)
  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    if (!activeTrackingNeeded || !getDriverToken()) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setState((s) => ({ ...s, gpsState: 'stopped' }));
      return;
    }

    let lastSentMs = 0;
    setState((s) => ({ ...s, gpsState: 'tracking_foreground' }));

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        if (now - lastSentMs < 5000) return; // low-bandwidth throttling (max 1 update / 5s)
        lastSentMs = now;
        const payload = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy || 15),
          heading: pos.coords.heading ?? undefined,
          speedMps: pos.coords.speed ?? undefined,
          recordedAt: new Date(pos.timestamp).toISOString()
        };
        setState((s) => ({ ...s, gpsState: 'tracking_foreground', lastPosition: payload }));
        try {
          await driverApi('/api/driver/location', { method: 'POST', body: JSON.stringify(payload) });
        } catch {
          // backend will reject if stale or offline; handled cleanly
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setState((s) => ({ ...s, gpsState: 'permission_denied' }));
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [activeTrackingNeeded]);

  // 4. Heartbeat loop every 25s while online
  useEffect(() => {
    if (!activeTrackingNeeded || !getDriverToken()) return;
    const sendHeartbeat = async () => {
      try {
        const res = await driverApi<{ serverTime: string }>('/api/driver/heartbeat', { method: 'POST' });
        setState((s) => ({ ...s, lastHeartbeatAt: res.serverTime }));
      } catch {
        // ignore transient network failure
      }
    };
    sendHeartbeat();
    const id = window.setInterval(sendHeartbeat, 25_000);
    return () => window.clearInterval(id);
  }, [activeTrackingNeeded]);

  return state;
}
