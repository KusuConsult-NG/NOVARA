const API_BASE = import.meta.env.VITE_API_URL || '';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'customer' | 'driver' | 'admin' | 'terminal_ops' | 'fleet_partner';
  preferredCity: string;
  isGuest?: boolean;
}

export interface LoyaltySummary {
  enrolled: boolean;
  isGuest: boolean;
  completedPaidRides: number;
  stampsInCycle: number;
  ridesUntilFreeRide: number;
  freeRideCredits: number;
}

export function getToken(): string | null {
  return localStorage.getItem('novara_token');
}

export function setSession(token: string, user: AuthUser): void {
  localStorage.setItem('novara_token', token);
  localStorage.setItem('novara_user', JSON.stringify(user));
  window.dispatchEvent(new CustomEvent('novara:session'));
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem('novara_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  localStorage.removeItem('novara_token');
  localStorage.removeItem('novara_user');
  window.dispatchEvent(new CustomEvent('novara:session'));
}

export async function api<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined)
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }

  // Automatically persist guest session when a guest rider books without registering
  const maybeGuest = data as { guestToken?: string; guestUser?: AuthUser };
  if (maybeGuest.guestToken && maybeGuest.guestUser) {
    setSession(maybeGuest.guestToken, maybeGuest.guestUser);
  }

  return data as T;
}

export async function downloadCsv(path: string, filename: string): Promise<void> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { headers });
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
