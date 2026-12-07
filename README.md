# Novara Transport — Unified Mobility & Ride-Hailing Platform (v1.1)

Unified mobility platform combining **Novara Ride** (on-demand ride-hailing), **Intercity Travel** (Jos ↔ Abuja Toyota Sienna with linked doorstep rides), **Airport Transfers**, **On-Demand Parcel Delivery**, and **Private Charter** on a shared backend and authentication system.

## Applications & Modules

1. **Novara Customer PWA** (`apps/customer-pwa`, port `5173`)
   - Independently installable PWA with its own manifest (`public/manifest.webmanifest`, `id: "/novara-customer"`), service worker (`public/sw.js`), and icons (`public/icon-customer.svg`).
   - Includes Customer Ride-Hailing (multi-stop, receipts, lost-item reporting, shared trip links, ratings, SOS), Intercity combined itineraries, Airport, Charter, Parcel Delivery, plus role-gated **Admin Dashboard** (`/admin/*` with pricing/category/commission/polygon-zone CRUD, refunds & CSV export), **Fleet Partner Portal** (`/fleet/*` with CSV statements), and **Terminal Operations Portal** (`/terminal` with departure manifests & boarding controls).
2. **Novara Driver PWA** (`apps/driver-pwa`, port `5174`)
   - Independently installable PWA with its own manifest (`public/manifest.webmanifest`, `id: "/novara-driver"`), service worker (`public/sw.js`), and icons (`public/icon-driver.svg`).
   - Screen Wake Lock API, foreground-only GPS tracking (never simulates background GPS), heartbeat & stale-location detection, live offer countdowns, active ride recovery, PIN & parcel delivery PIN verification, QR ticket check-in, intercity manifests, onboarding, private document uploads, earnings ledger, and payout requests.
3. **Native Flutter Driver App** (`apps/driver-flutter`, Android, iOS & Web)
   - Native-capable Flutter driver app reusing the exact same `/api/auth/*`, `/api/driver/*`, and `/api/rides/*` backend APIs.
   - Configured with Android (`AndroidManifest.xml`) and iOS (`Info.plist`) background location, Wake Lock, and camera permissions.
4. **Central Modular Backend** (`backend`, port `4000`)
   - Express + Socket.IO + Zod + JWT RBAC + Atomic Dispatch Engine + Configurable Pricing & Commission Engine + Immutable Financial Ledger + Paystack HMAC-SHA512 webhook verification + HMAC-signed private document storage + Operational & Fleet CSV exports.
   - Zero-config local SQLite persistence (`node:sqlite`) out of the box, plus production PostgreSQL 16 + PostGIS + Redis setup via `docker-compose.yml` and `backend/src/db/postgres-postgis-schema.sql`.

## Quick Start

```bash
# 1. Start Central Backend (http://localhost:4000)
npm run dev:backend

# 2. Start Customer PWA (http://localhost:5173)
npm run dev:customer

# 3. Start Standalone Driver PWA (http://localhost:5174)
npm run dev:driver

# 4. Run Native Flutter Driver App
cd apps/driver-flutter && flutter pub get && flutter run
```

## Verification & CI

```bash
# Type-check & production build all JS/TS workspaces
npm run build

# Run full PRD Section 66 acceptance test suite
npm run test:acceptance
```

GitHub Actions CI (`.github/workflows/ci.yml`) runs both `web-and-backend` (`npm run build` + `npm run test:acceptance`) and `flutter-driver-app` (`flutter pub get` + `flutter analyze` + `flutter test`).

## Seeded Demo Accounts (Password: `novara123`)

| Role | Email | City |
|---|---|---|
| Customer | `customer@novara.ng` | Jos |
| Driver (Independent) | `driver@novara.ng` | Jos |
| Driver (Fleet Partner) | `driver2@novara.ng` | Abuja |
| Admin | `admin@novara.ng` | Jos |
| Fleet Partner | `fleet@novara.ng` | Jos |
| Terminal Ops | `terminal@novara.ng` | Jos |
