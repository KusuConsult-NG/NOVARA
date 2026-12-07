-- =============================================================================
-- NOVARA TRANSPORT — UNIFIED MOBILITY & RIDE-HAILING PLATFORM
-- PostgreSQL 16 + PostGIS Production Schema (PRD Sections 36–67)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- Shared Identity & Authentication (Customer, Driver, Admin, Terminal, Fleet)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'driver', 'admin', 'terminal_ops', 'fleet_partner')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
  preferred_city TEXT DEFAULT 'Jos',
  is_guest BOOLEAN NOT NULL DEFAULT FALSE,
  completed_paid_rides INT NOT NULL DEFAULT 0,
  free_ride_credits INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Operating Models (Section 37)
CREATE TABLE IF NOT EXISTS operating_models (
  code TEXT PRIMARY KEY CHECK (code IN ('novara_owned', 'independent_driver', 'third_party_fleet')),
  name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Fleet Partners (Section 56, 62)
CREATE TABLE IF NOT EXISTS fleet_partners (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_user_id UUID NOT NULL REFERENCES users(id),
  company_name TEXT NOT NULL,
  rc_number TEXT,
  city TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  commission_override_pct NUMERIC(5,2),
  bank_name TEXT,
  bank_account_number TEXT,
  bank_account_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Driver Profiles & Onboarding (Section 44)
CREATE TABLE IF NOT EXISTS driver_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  operating_model TEXT NOT NULL REFERENCES operating_models(code),
  fleet_partner_id UUID REFERENCES fleet_partners(id),
  residential_address TEXT,
  profile_photo_url TEXT,
  government_id_number TEXT,
  drivers_license_number TEXT,
  drivers_license_expiry DATE,
  bank_name TEXT,
  bank_account_number TEXT,
  bank_account_name TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  preferred_city TEXT NOT NULL DEFAULT 'Jos',
  onboarding_status TEXT NOT NULL DEFAULT 'application_submitted' CHECK (
    onboarding_status IN (
      'application_submitted', 'under_review', 'additional_info_required',
      'approved', 'rejected', 'suspended', 'inactive'
    )
  ),
  rating_avg NUMERIC(3,2) NOT NULL DEFAULT 5.00,
  rating_count INT NOT NULL DEFAULT 0,
  completed_rides INT NOT NULL DEFAULT 0,
  commission_balance_limit_ngn NUMERIC(12,2) NOT NULL DEFAULT 25000,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Shared Vehicles Table (Intercity + Ride-Hailing + Fleet)
CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  driver_user_id UUID REFERENCES users(id),
  fleet_partner_id UUID REFERENCES fleet_partners(id),
  operating_model TEXT NOT NULL REFERENCES operating_models(code),
  plate_number TEXT UNIQUE NOT NULL,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  year INT NOT NULL,
  color TEXT NOT NULL,
  seats INT NOT NULL DEFAULT 4,
  category_codes TEXT[] NOT NULL DEFAULT ARRAY['economy'],
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'suspended', 'inactive')),
  insurance_expiry DATE,
  registration_expiry DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Driver Documents (Section 44, 62 — restricted private storage)
CREATE TABLE IF NOT EXISTS driver_documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  driver_user_id UUID NOT NULL REFERENCES users(id),
  doc_type TEXT NOT NULL CHECK (doc_type IN (
    'profile_photo', 'government_id', 'drivers_license',
    'vehicle_registration', 'vehicle_insurance', 'vehicle_photo'
  )),
  storage_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  expiry_date DATE,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected', 'expired')),
  reviewed_by UUID REFERENCES users(id),
  review_notes TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ride Categories (Section 38, 62)
CREATE TABLE IF NOT EXISTS ride_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  capacity INT NOT NULL DEFAULT 4,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Geofences & Service Zones (Section 58, 62 — PostGIS)
CREATE TABLE IF NOT EXISTS geofences (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city TEXT NOT NULL,
  name TEXT NOT NULL,
  zone_type TEXT NOT NULL CHECK (zone_type IN ('city_boundary', 'service_zone', 'airport_zone', 'restricted_area')),
  polygon GEOGRAPHY(POLYGON, 4326) NOT NULL,
  pickup_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  destination_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  enabled_categories TEXT[],
  airport_surcharge_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  max_search_radius_km NUMERIC(6,2) NOT NULL DEFAULT 10,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_geofences_polygon ON geofences USING GIST (polygon);

-- Ride Pricing Rules (Section 41, 42, 62)
CREATE TABLE IF NOT EXISTS ride_pricing_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  city TEXT NOT NULL,
  category_code TEXT NOT NULL REFERENCES ride_categories(code),
  zone_id UUID REFERENCES geofences(id),
  base_fare_ngn NUMERIC(12,2) NOT NULL,
  per_km_ngn NUMERIC(12,2) NOT NULL,
  per_min_ngn NUMERIC(12,2) NOT NULL,
  minimum_fare_ngn NUMERIC(12,2) NOT NULL,
  booking_fee_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  waiting_grace_mins INT NOT NULL DEFAULT 3,
  waiting_per_min_ngn NUMERIC(12,2) NOT NULL DEFAULT 50,
  additional_stop_ngn NUMERIC(12,2) NOT NULL DEFAULT 300,
  airport_surcharge_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  toll_charge_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  free_cancel_secs INT NOT NULL DEFAULT 120,
  cancellation_fee_ngn NUMERIC(12,2) NOT NULL DEFAULT 500,
  dynamic_pricing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  dynamic_min_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  dynamic_max_multiplier NUMERIC(4,2) NOT NULL DEFAULT 2.00,
  weekend_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  holiday_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Driver Availability & Live Locations (Section 43, 47, 62 — PostGIS)
CREATE TABLE IF NOT EXISTS driver_availability (
  driver_user_id UUID PRIMARY KEY REFERENCES users(id),
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT FALSE,
  current_ride_id UUID,
  city TEXT NOT NULL DEFAULT 'Jos',
  last_heartbeat_at TIMESTAMPTZ,
  last_location_at TIMESTAMPTZ,
  location_stale BOOLEAN NOT NULL DEFAULT TRUE,
  idle_since TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driver_locations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  driver_user_id UUID NOT NULL REFERENCES users(id),
  ride_id UUID,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  accuracy_meters NUMERIC(8,2) NOT NULL,
  heading NUMERIC(6,2),
  speed_mps NUMERIC(6,2),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_driver_locations_geo ON driver_locations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_driver_locations_driver_time ON driver_locations (driver_user_id, recorded_at DESC);

-- Fare Estimates (Section 41, 62)
CREATE TABLE IF NOT EXISTS fare_estimates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_user_id UUID REFERENCES users(id),
  city TEXT NOT NULL,
  category_code TEXT NOT NULL,
  distance_km NUMERIC(8,2) NOT NULL,
  duration_mins NUMERIC(8,2) NOT NULL,
  base_fare_ngn NUMERIC(12,2) NOT NULL,
  distance_charge_ngn NUMERIC(12,2) NOT NULL,
  time_charge_ngn NUMERIC(12,2) NOT NULL,
  surcharges_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  dynamic_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.00,
  total_estimated_ngn NUMERIC(12,2) NOT NULL,
  breakdown_json JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ride Requests & Rides (Section 40, 46, 62)
CREATE TABLE IF NOT EXISTS ride_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_user_id UUID NOT NULL REFERENCES users(id),
  city TEXT NOT NULL,
  category_code TEXT NOT NULL,
  service_type TEXT NOT NULL DEFAULT 'ride' CHECK (service_type IN ('ride', 'airport', 'delivery', 'scheduled')),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'debit_card', 'bank_transfer', 'wallet', 'corporate', 'promo_credits')),
  promo_code TEXT,
  fare_estimate_id UUID REFERENCES fare_estimates(id),
  status TEXT NOT NULL DEFAULT 'requested',
  search_radius_km NUMERIC(6,2) NOT NULL DEFAULT 3,
  itinerary_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rides (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ride_request_id UUID NOT NULL REFERENCES ride_requests(id),
  reference_code TEXT UNIQUE NOT NULL,
  customer_user_id UUID NOT NULL REFERENCES users(id),
  driver_user_id UUID REFERENCES users(id),
  vehicle_id UUID REFERENCES vehicles(id),
  fleet_partner_id UUID REFERENCES fleet_partners(id),
  city TEXT NOT NULL,
  category_code TEXT NOT NULL,
  service_type TEXT NOT NULL DEFAULT 'ride',
  status TEXT NOT NULL CHECK (status IN (
    'requested', 'searching_for_driver', 'driver_assigned', 'driver_approaching',
    'driver_arrived', 'waiting_for_passenger', 'passenger_verified', 'ride_in_progress',
    'ride_completed', 'payment_pending', 'paid', 'cancelled', 'no_driver_available', 'disputed'
  )),
  verification_pin TEXT NOT NULL,
  pin_verified_at TIMESTAMPTZ,
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  estimated_fare_ngn NUMERIC(12,2) NOT NULL,
  final_fare_ngn NUMERIC(12,2),
  fare_difference_reason TEXT,
  platform_commission_ngn NUMERIC(12,2),
  driver_earnings_ngn NUMERIC(12,2),
  fleet_earnings_ngn NUMERIC(12,2),
  waiting_minutes NUMERIC(6,2) DEFAULT 0,
  cancellation_fee_ngn NUMERIC(12,2) DEFAULT 0,
  cancellation_reason TEXT,
  cancelled_by TEXT,
  share_token TEXT UNIQUE,
  is_free_loyalty_ride BOOLEAN NOT NULL DEFAULT FALSE,
  metadata_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_stops (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  stop_order INT NOT NULL,
  stop_type TEXT NOT NULL CHECK (stop_type IN ('pickup', 'intermediate', 'destination')),
  address TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  arrived_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ride_offers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  driver_user_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
  pickup_distance_km NUMERIC(8,2) NOT NULL,
  eta_minutes INT NOT NULL,
  estimated_driver_earnings_ngn NUMERIC(12,2) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_status_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_user_id UUID REFERENCES users(id),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_ratings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ride_id UUID NOT NULL REFERENCES rides(id),
  rater_user_id UUID NOT NULL REFERENCES users(id),
  ratee_user_id UUID NOT NULL REFERENCES users(id),
  rater_role TEXT NOT NULL CHECK (rater_role IN ('customer', 'driver')),
  stars INT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  categories TEXT[],
  comment TEXT,
  flagged_for_review BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ride_id, rater_user_id)
);

CREATE TABLE IF NOT EXISTS ride_incidents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ride_id UUID REFERENCES rides(id),
  reporter_user_id UUID NOT NULL REFERENCES users(id),
  incident_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'emergency')),
  description TEXT NOT NULL,
  location_lat DOUBLE PRECISION,
  location_lng DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved')),
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS commission_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  commission_type TEXT NOT NULL CHECK (commission_type IN ('percentage', 'fixed')),
  rate_value NUMERIC(12,2) NOT NULL,
  city TEXT,
  category_code TEXT,
  driver_user_id UUID REFERENCES users(id),
  fleet_partner_id UUID REFERENCES fleet_partners(id),
  fleet_share_pct NUMERIC(5,2) DEFAULT 0,
  is_promotional BOOLEAN NOT NULL DEFAULT FALSE,
  priority INT NOT NULL DEFAULT 10,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Immutable Financial Ledger (Section 51, 62)
CREATE TABLE IF NOT EXISTS financial_ledger (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  idempotency_key TEXT UNIQUE NOT NULL,
  ride_id UUID REFERENCES rides(id),
  booking_id UUID,
  payout_id UUID,
  user_id UUID REFERENCES users(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN (
    'customer_fare', 'platform_commission', 'driver_earnings', 'fleet_earnings',
    'cash_collection', 'commission_obligation', 'discount', 'tax', 'refund', 'payout', 'adjustment'
  )),
  payment_method TEXT,
  amount_ngn NUMERIC(12,2) NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit')),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driver_balances (
  driver_user_id UUID PRIMARY KEY REFERENCES users(id),
  total_earnings_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  available_earnings_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  pending_settlements_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  cash_collections_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  platform_commissions_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  outstanding_commission_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  incentives_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  adjustments_ngn NUMERIC(12,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payouts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recipient_user_id UUID NOT NULL REFERENCES users(id),
  fleet_partner_id UUID REFERENCES fleet_partners(id),
  amount_ngn NUMERIC(12,2) NOT NULL,
  bank_name TEXT NOT NULL,
  bank_account_number TEXT NOT NULL,
  bank_account_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'processing', 'paid', 'failed', 'rejected')),
  provider_reference TEXT UNIQUE,
  failure_reason TEXT,
  reconciled BOOLEAN NOT NULL DEFAULT FALSE,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS scheduled_rides (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ride_id UUID NOT NULL REFERENCES rides(id),
  scheduled_for TIMESTAMPTZ NOT NULL,
  assignment_status TEXT NOT NULL DEFAULT 'booking_request' CHECK (assignment_status IN ('booking_request', 'driver_guaranteed', 'dispatched', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ride_id UUID NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  sender_user_id UUID NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ride_promotions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT UNIQUE NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value NUMERIC(12,2) NOT NULL,
  max_discount_ngn NUMERIC(12,2),
  city TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ
);
