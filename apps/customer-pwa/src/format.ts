const SPECIAL_LABELS: Record<string, string> = {
  novara_owned: 'Novara-Owned',
  independent_driver: 'Independent Driver',
  third_party_fleet: 'Third-Party Fleet',
  debit_card: 'Debit Card',
  bank_transfer: 'Bank Transfer',
  promo_credits: 'Promo Credits',
  cash: 'Cash',
  wallet: 'Novara Wallet',
  corporate: 'Corporate',
  terminal_ops: 'Terminal Ops',
  fleet_partner: 'Fleet Partner',
  admin: 'Admin',
  customer: 'Customer',
  driver: 'Driver',
  drivers_license: "Driver's Licence",
  government_id: 'Government ID',
  vehicle_registration: 'Vehicle Registration',
  vehicle_insurance: 'Vehicle Insurance',
  vehicle_photo: 'Vehicle Photo',
  profile_photo: 'Profile Photo',
  xl: 'Novara XL',
  no_driver_available: 'No Driver Available',
  searching_for_driver: 'Searching for Driver',
  driver_assigned: 'Driver Assigned',
  driver_approaching: 'Driver Approaching',
  driver_arrived: 'Driver Arrived',
  waiting_for_passenger: 'Waiting for Passenger',
  passenger_verified: 'PIN Verified',
  ride_in_progress: 'In Progress',
  ride_completed: 'Completed',
  payment_pending: 'Payment Pending'
};

export function formatLabel(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (!str) return '—';
  const lower = str.toLowerCase();
  if (SPECIAL_LABELS[lower]) return SPECIAL_LABELS[lower];
  return lower
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function formatDateTime(iso: unknown): string {
  const str = String(iso ?? '').trim();
  if (!str) return 'Scheduled';
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleString('en-NG', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}
