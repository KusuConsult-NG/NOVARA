const API_BASE = import.meta.env.VITE_API_URL || '';

export interface DriverUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  preferredCity: string;
}

export function getDriverToken(): string | null {
  return localStorage.getItem('novara_driver_token');
}

export function setDriverSession(token: string, user: DriverUser): void {
  localStorage.setItem('novara_driver_token', token);
  localStorage.setItem('novara_driver_user', JSON.stringify(user));
}

export function getStoredDriver(): DriverUser | null {
  const raw = localStorage.getItem('novara_driver_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DriverUser;
  } catch {
    return null;
  }
}

export function clearDriverSession(): void {
  localStorage.removeItem('novara_driver_token');
  localStorage.removeItem('novara_driver_user');
}

export async function driverApi<T = Record<string, unknown>>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getDriverToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined)
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}
