import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;

  const dbPath =
    customPath ||
    process.env.NOVARA_DB_PATH ||
    path.resolve(process.cwd(), 'data', 'novara.sqlite');

  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  runMigrations(db);
  seedDefaults(db);
  runMigrations(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function resetDbForTests(): DatabaseSync {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // ignore
    }
  }
  dbInstance = new DatabaseSync(':memory:');
  dbInstance.exec('PRAGMA foreign_keys = ON;');
  initSchema(dbInstance);
  seedDefaults(dbInstance);
  runMigrations(dbInstance);
  return dbInstance;
}

function runMigrations(db: DatabaseSync): void {
  const userCols = (db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>).map((c) => c.name);
  if (!userCols.includes('is_guest')) {
    db.exec(`ALTER TABLE users ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0`);
  }
  if (!userCols.includes('completed_paid_rides')) {
    db.exec(`ALTER TABLE users ADD COLUMN completed_paid_rides INTEGER NOT NULL DEFAULT 0`);
  }
  if (!userCols.includes('free_ride_credits')) {
    db.exec(`ALTER TABLE users ADD COLUMN free_ride_credits INTEGER NOT NULL DEFAULT 0`);
  }

  const rideCols = (db.prepare(`PRAGMA table_info(rides)`).all() as Array<{ name: string }>).map((c) => c.name);
  if (!rideCols.includes('is_free_loyalty_ride')) {
    db.exec(`ALTER TABLE rides ADD COLUMN is_free_loyalty_ride INTEGER NOT NULL DEFAULT 0`);
  }

  const intercityCols = (db.prepare(`PRAGMA table_info(intercity_bookings)`).all() as Array<{ name: string }>).map((c) => c.name);
  const intercityMigrations: Array<[string, string]> = [
    ['payment_reference', 'TEXT'],
    ['passenger_phone', 'TEXT'],
    ['passenger_email', 'TEXT'],
    ['passenger_gender', 'TEXT'],
    ['next_of_kin_name', 'TEXT'],
    ['next_of_kin_phone', 'TEXT'],
    ['travel_insurance', 'INTEGER NOT NULL DEFAULT 0'],
    ['extra_luggage', 'INTEGER NOT NULL DEFAULT 0'],
    ['promo_code', 'TEXT'],
    ['discount_ngn', 'REAL NOT NULL DEFAULT 0'],
    ['refund_status', 'TEXT'],
    ['refund_amount_ngn', 'REAL NOT NULL DEFAULT 0']
  ];
  for (const [col, def] of intercityMigrations) {
    if (!intercityCols.includes(col)) {
      db.exec(`ALTER TABLE intercity_bookings ADD COLUMN ${col} ${def}`);
    }
  }

  const charterCols = (db.prepare(`PRAGMA table_info(charter_requests)`).all() as Array<{ name: string }>).map((c) => c.name);
  const charterMigrations: Array<[string, string]> = [
    ['contact_name', 'TEXT'],
    ['contact_phone', 'TEXT'],
    ['contact_email', 'TEXT'],
    ['service_type', "TEXT NOT NULL DEFAULT 'car_hire'"],
    ['departure_time', 'TEXT'],
    ['return_date', 'TEXT'],
    ['armed_escort', 'INTEGER NOT NULL DEFAULT 0']
  ];
  for (const [col, def] of charterMigrations) {
    if (!charterCols.includes(col)) {
      db.exec(`ALTER TABLE charter_requests ADD COLUMN ${col} ${def}`);
    }
  }

  const tripCols = (db.prepare(`PRAGMA table_info(intercity_trips)`).all() as Array<{ name: string }>).map((c) => c.name);
  if (!tripCols.includes('plate_number')) {
    db.exec(`ALTER TABLE intercity_trips ADD COLUMN plate_number TEXT`);
  }

  // Ensure all 3 vehicle classes (Toyota Sienna 5+1, 12-Seater Bus 12+1, Peugeot 406 3+1)
  // exist in BOTH directions (Jos ↔ Abuja) and use Novara Jos Park (Old Airport) on persistent DBs
  const tripUpgrades: Array<{
    id: string;
    routeName: string;
    originCity: string;
    originTerminal: string;
    destinationCity: string;
    destinationTerminal: string;
    vehicleType: string;
    driverUserId: string;
    departureTime: string;
    fareNgn: number;
    totalSeats: number;
    plateNumber?: string;
  }> = [
    {
      id: 'trip-jos-abj-1',
      routeName: 'Jos → Abuja Express',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Novara Abuja Terminal (Utako)',
      vehicleType: 'Toyota Sienna',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T05:30:00Z',
      fareNgn: 22000,
      totalSeats: 5
    },
    {
      id: 'trip-jos-abj-2',
      routeName: 'Jos → Abuja Coach',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Novara Abuja Terminal (Utako)',
      vehicleType: '12-Seater Bus',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T07:00:00Z',
      fareNgn: 16000,
      totalSeats: 12
    },
    {
      id: 'trip-jos-abj-3',
      routeName: 'Jos → Abuja Executive',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Novara Abuja Terminal (Utako)',
      vehicleType: 'Peugeot 406',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T08:30:00Z',
      fareNgn: 25000,
      totalSeats: 3
    },
    {
      id: 'trip-jos-abj-4',
      routeName: 'Jos → Abuja Midday Express',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Novara Abuja Terminal (Utako)',
      vehicleType: 'Toyota Sienna',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T10:30:00Z',
      fareNgn: 22000,
      totalSeats: 5
    },
    {
      id: 'trip-jos-abj-5',
      routeName: 'Jos → Abuja Afternoon Coach',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Novara Abuja Terminal (Utako)',
      vehicleType: '12-Seater Bus',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T12:30:00Z',
      fareNgn: 16000,
      totalSeats: 12
    },
    {
      id: 'trip-jos-abj-6',
      routeName: 'Jos → Abuja Late Executive',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Novara Abuja Terminal (Utako)',
      vehicleType: 'Peugeot 406',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T14:30:00Z',
      fareNgn: 25000,
      totalSeats: 3
    },
    {
      id: 'trip-abj-jos-1',
      routeName: 'Abuja → Jos Executive',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: 'Peugeot 406',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T06:00:00Z',
      fareNgn: 25000,
      totalSeats: 3
    },
    {
      id: 'trip-abj-jos-2',
      routeName: 'Abuja → Jos Express',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: 'Toyota Sienna',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T07:30:00Z',
      fareNgn: 22000,
      totalSeats: 5
    },
    {
      id: 'trip-abj-jos-3',
      routeName: 'Abuja → Jos Coach',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: '12-Seater Bus',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T09:00:00Z',
      fareNgn: 16000,
      totalSeats: 12
    },
    {
      id: 'trip-abj-jos-4',
      routeName: 'Abuja → Jos Midday Express',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: 'Toyota Sienna',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T11:30:00Z',
      fareNgn: 22000,
      totalSeats: 5
    },
    {
      id: 'trip-abj-jos-5',
      routeName: 'Abuja → Jos Afternoon Coach',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: '12-Seater Bus',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T13:00:00Z',
      fareNgn: 16000,
      totalSeats: 12
    },
    {
      id: 'trip-abj-jos-6',
      routeName: 'Abuja → Jos Late Executive',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: 'Peugeot 406',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T15:00:00Z',
      fareNgn: 25000,
      totalSeats: 3
    },
    {
      id: 'trip-jos-bukuru-shuttle-2',
      routeName: 'Jos ↔ Bukuru Metro Shuttle',
      originCity: 'Jos',
      originTerminal: 'Terminus / Ahmadu Bello Way, Jos',
      destinationCity: 'Bukuru',
      destinationTerminal: 'Bukuru Express / Gyel Junction',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T09:00:00Z',
      fareNgn: 200,
      totalSeats: 7
    },
    {
      id: 'trip-jos-bukuru-shuttle-3',
      routeName: 'Jos ↔ Bukuru Metro Shuttle',
      originCity: 'Jos',
      originTerminal: 'Terminus / Ahmadu Bello Way, Jos',
      destinationCity: 'Bukuru',
      destinationTerminal: 'Bukuru Express / Gyel Junction',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T12:30:00Z',
      fareNgn: 200,
      totalSeats: 7
    },
    {
      id: 'trip-jos-bukuru-shuttle-4',
      routeName: 'Jos ↔ Bukuru Metro Shuttle',
      originCity: 'Jos',
      originTerminal: 'Terminus / Ahmadu Bello Way, Jos',
      destinationCity: 'Bukuru',
      destinationTerminal: 'Bukuru Express / Gyel Junction',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T15:30:00Z',
      fareNgn: 200,
      totalSeats: 7
    },
    {
      id: 'trip-jos-bukuru-shuttle-5',
      routeName: 'Jos ↔ Bukuru Metro Shuttle',
      originCity: 'Jos',
      originTerminal: 'Terminus / Ahmadu Bello Way, Jos',
      destinationCity: 'Bukuru',
      destinationTerminal: 'Bukuru Express / Gyel Junction',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T18:30:00Z',
      fareNgn: 200,
      totalSeats: 7
    },
    // novararide.ng network: new terminals (Rayfield, UNIJOS, Wuse II, Maitama, ABV Airport, Kaduna, Makurdi, Lagos),
    // new corridors and vehicle classes. Overlapping Jos ⇄ Abuja Sienna / 12-Seater / 406 and Jos–Bukuru ₦200 fares above stay as-is.
    {
      id: 'trip-net-jos-abj-prestige',
      routeName: 'Jos → Abuja Prestige',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Abuja Wuse II Lounge',
      vehicleType: 'Prestige 5-Seater',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T06:00:00Z',
      fareNgn: 22000,
      totalSeats: 5,
      plateNumber: 'PL-482-NR'
    },
    {
      id: 'trip-net-jos-abj-bus14',
      routeName: 'Jos → Abuja Shuttle Bus',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Abuja Wuse II Lounge',
      vehicleType: 'Shuttle Bus 14-Seater',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T13:30:00Z',
      fareNgn: 13000,
      totalSeats: 14,
      plateNumber: 'MKD-117-NV'
    },
    {
      id: 'trip-net-abj-jos-prestige',
      routeName: 'Abuja → Jos Prestige',
      originCity: 'Abuja',
      originTerminal: 'Abuja Wuse II Lounge',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: 'Prestige 5-Seater',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T06:30:00Z',
      fareNgn: 22000,
      totalSeats: 5,
      plateNumber: 'ABJ-904-NV'
    },
    {
      id: 'trip-net-jos-kad-prestige',
      routeName: 'Jos → Kaduna Express',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Kaduna',
      destinationTerminal: 'Kaduna Kachia Road Terminal',
      vehicleType: 'Prestige 5-Seater',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T06:30:00Z',
      fareNgn: 20000,
      totalSeats: 5,
      plateNumber: 'PL-482-NR'
    },
    {
      id: 'trip-net-jos-kad-bus12',
      routeName: 'Jos → Kaduna Coach',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Kaduna',
      destinationTerminal: 'Kaduna Kachia Road Terminal',
      vehicleType: '12-Seater Bus',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T09:30:00Z',
      fareNgn: 13000,
      totalSeats: 12,
      plateNumber: 'PL-701-NR'
    },
    {
      id: 'trip-net-abj-kad-sienna',
      routeName: 'Abuja → Kaduna Express',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Kaduna',
      destinationTerminal: 'Kaduna Kachia Road Terminal',
      vehicleType: 'Toyota Sienna',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T07:00:00Z',
      fareNgn: 13500,
      totalSeats: 5,
      plateNumber: 'ABJ-312-NV'
    },
    {
      id: 'trip-net-abj-kad-bus12',
      routeName: 'Abuja → Kaduna Coach',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Kaduna',
      destinationTerminal: 'Kaduna Kachia Road Terminal',
      vehicleType: '12-Seater Bus',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T13:00:00Z',
      fareNgn: 10500,
      totalSeats: 12,
      plateNumber: 'KD-208-NR'
    },
    {
      id: 'trip-net-jos-mkd-bus12',
      routeName: 'Jos → Makurdi Coach',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Makurdi',
      destinationTerminal: 'Makurdi High Level Park',
      vehicleType: '12-Seater Bus',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T06:00:00Z',
      fareNgn: 15500,
      totalSeats: 12,
      plateNumber: 'PL-701-NR'
    },
    {
      id: 'trip-net-jos-mkd-bus14',
      routeName: 'Jos → Makurdi Shuttle Bus',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Makurdi',
      destinationTerminal: 'Makurdi High Level Park',
      vehicleType: 'Shuttle Bus 14-Seater',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T10:30:00Z',
      fareNgn: 14000,
      totalSeats: 14,
      plateNumber: 'MKD-117-NV'
    },
    {
      id: 'trip-net-abj-lag-coaster',
      routeName: 'Abuja → Lagos Long-Haul',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Lagos',
      destinationTerminal: 'Lagos Jibowu Interstate Lounge',
      vehicleType: 'VIP Coaster 24-Seater',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T05:30:00Z',
      fareNgn: 30000,
      totalSeats: 24,
      plateNumber: 'LAG-774-NR'
    },
    {
      id: 'trip-net-abj-lag-prestige',
      routeName: 'Abuja → Lagos Executive',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Lagos',
      destinationTerminal: 'Lagos Jibowu Interstate Lounge',
      vehicleType: 'Prestige 5-Seater',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T06:00:00Z',
      fareNgn: 48000,
      totalSeats: 5,
      plateNumber: 'ABJ-904-NV'
    },
    {
      id: 'trip-net-jos-oa-ray-1',
      routeName: 'Jos City Shuttle',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Jos',
      destinationTerminal: 'Rayfield & Govt House Stop',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T05:30:00Z',
      fareNgn: 1500,
      totalSeats: 7,
      plateNumber: 'PL-104-NV'
    },
    {
      id: 'trip-net-jos-oa-ray-406',
      routeName: 'Jos City Shuttle',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Jos',
      destinationTerminal: 'Rayfield & Govt House Stop',
      vehicleType: 'Peugeot 406',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T09:00:00Z',
      fareNgn: 2500,
      totalSeats: 3,
      plateNumber: 'PL-406-NV'
    },
    {
      id: 'trip-net-jos-oa-ray-2',
      routeName: 'Jos City Shuttle',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Jos',
      destinationTerminal: 'Rayfield & Govt House Stop',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T14:30:00Z',
      fareNgn: 1500,
      totalSeats: 7,
      plateNumber: 'PL-104-NV'
    },
    {
      id: 'trip-net-jos-oa-ray-3',
      routeName: 'Jos City Shuttle',
      originCity: 'Jos',
      originTerminal: 'Novara Jos Park (Old Airport)',
      destinationCity: 'Jos',
      destinationTerminal: 'Rayfield & Govt House Stop',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T20:30:00Z',
      fareNgn: 1500,
      totalSeats: 7,
      plateNumber: 'PL-104-NV'
    },
    {
      id: 'trip-net-jos-ter-buk-406',
      routeName: 'Jos City Shuttle',
      originCity: 'Jos',
      originTerminal: 'Terminus / Ahmadu Bello Way, Jos',
      destinationCity: 'Jos',
      destinationTerminal: 'Bukuru Express / Gyel Junction',
      vehicleType: 'Peugeot 406',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T17:00:00Z',
      fareNgn: 2000,
      totalSeats: 3,
      plateNumber: 'PL-406-NV'
    },
    {
      id: 'trip-net-jos-uni-oa-1',
      routeName: 'Pickup to Park',
      originCity: 'Jos',
      originTerminal: 'UNIJOS / Bauchi Road Gate',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T05:15:00Z',
      fareNgn: 1500,
      totalSeats: 7,
      plateNumber: 'PL-104-NV'
    },
    {
      id: 'trip-net-jos-uni-oa-2',
      routeName: 'Pickup to Park',
      originCity: 'Jos',
      originTerminal: 'UNIJOS / Bauchi Road Gate',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T12:00:00Z',
      fareNgn: 1500,
      totalSeats: 7,
      plateNumber: 'PL-105-NV'
    },
    {
      id: 'trip-net-jos-uni-oa-3',
      routeName: 'Pickup to Park',
      originCity: 'Jos',
      originTerminal: 'UNIJOS / Bauchi Road Gate',
      destinationCity: 'Jos',
      destinationTerminal: 'Novara Jos Park (Old Airport)',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-1',
      departureTime: '2026-12-11T19:00:00Z',
      fareNgn: 1500,
      totalSeats: 7,
      plateNumber: 'PL-104-NV'
    },
    {
      id: 'trip-net-abv-wuse-406',
      routeName: 'Abuja Airport Pickup',
      originCity: 'Abuja',
      originTerminal: 'Nnamdi Azikiwe Int\'l Airport (ABV)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Abuja Wuse II Lounge',
      vehicleType: 'Peugeot 406',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T07:00:00Z',
      fareNgn: 12000,
      totalSeats: 3,
      plateNumber: 'ABJ-406-NV'
    },
    {
      id: 'trip-net-abv-wuse-sienna',
      routeName: 'Abuja Airport Pickup',
      originCity: 'Abuja',
      originTerminal: 'Nnamdi Azikiwe Int\'l Airport (ABV)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Abuja Wuse II Lounge',
      vehicleType: 'Toyota Sienna',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T11:30:00Z',
      fareNgn: 15000,
      totalSeats: 5,
      plateNumber: 'ABJ-312-NV'
    },
    {
      id: 'trip-net-abv-wuse-gwagon',
      routeName: 'Abuja Airport Pickup',
      originCity: 'Abuja',
      originTerminal: 'Nnamdi Azikiwe Int\'l Airport (ABV)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Abuja Wuse II Lounge',
      vehicleType: 'VIP G-Wagon & Executive SUV',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T16:00:00Z',
      fareNgn: 45000,
      totalSeats: 4,
      plateNumber: 'ABJ-001-GW'
    },
    {
      id: 'trip-net-abj-uta-mai-shuttle',
      routeName: 'Abuja City Shuttle',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Maitama / Transcorp Axis',
      vehicleType: '7-Seater Metro Shuttle',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T06:30:00Z',
      fareNgn: 2500,
      totalSeats: 7,
      plateNumber: 'ABJ-109-NV'
    },
    {
      id: 'trip-net-abj-uta-mai-406',
      routeName: 'Abuja City Shuttle',
      originCity: 'Abuja',
      originTerminal: 'Novara Abuja Terminal (Utako)',
      destinationCity: 'Abuja',
      destinationTerminal: 'Maitama / Transcorp Axis',
      vehicleType: 'Peugeot 406',
      driverUserId: 'u-driver-2',
      departureTime: '2026-12-11T13:00:00Z',
      fareNgn: 4000,
      totalSeats: 3,
      plateNumber: 'ABJ-406-NV'
    }
  ];
  for (const u of tripUpgrades) {
    const existing = db
      .prepare('SELECT id, total_seats, fare_ngn, vehicle_type, origin_terminal, destination_terminal, departure_time, plate_number FROM intercity_trips WHERE id = ?')
      .get(u.id) as
      | { id: string; total_seats: number; fare_ngn: number; vehicle_type: string; origin_terminal: string; destination_terminal: string; departure_time: string; plate_number: string | null }
      | undefined;
    if (!existing) {
      const hasDriver = db.prepare('SELECT id FROM users WHERE id = ?').get(u.driverUserId);
      if (hasDriver) {
        db.prepare(
          `INSERT INTO intercity_trips (id, route_name, origin_city, origin_terminal, destination_city, destination_terminal, vehicle_type, driver_user_id, departure_time, fare_ngn, total_seats, available_seats, status, plate_number)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)`
        ).run(
          u.id,
          u.routeName,
          u.originCity,
          u.originTerminal,
          u.destinationCity,
          u.destinationTerminal,
          u.vehicleType,
          u.driverUserId,
          u.departureTime,
          u.fareNgn,
          u.totalSeats,
          u.totalSeats,
          u.plateNumber || null
        );
      }
    } else if (
      Number(existing.total_seats) !== u.totalSeats ||
      Number(existing.fare_ngn) !== u.fareNgn ||
      existing.vehicle_type !== u.vehicleType ||
      existing.origin_terminal !== u.originTerminal ||
      existing.destination_terminal !== u.destinationTerminal ||
      existing.departure_time !== u.departureTime ||
      (existing.plate_number || null) !== (u.plateNumber || null)
    ) {
      const bookedCount = (
        db
          .prepare("SELECT COUNT(*) as c FROM intercity_bookings WHERE trip_id = ? AND payment_status != 'cancelled' AND seat_number <= ?")
          .get(u.id, u.totalSeats) as { c: number }
      ).c;
      db.prepare(
        `UPDATE intercity_trips
         SET route_name = ?, origin_terminal = ?, destination_terminal = ?, vehicle_type = ?, departure_time = ?, fare_ngn = ?, total_seats = ?, available_seats = ?, plate_number = ?
         WHERE id = ?`
      ).run(
        u.routeName,
        u.originTerminal,
        u.destinationTerminal,
        u.vehicleType,
        u.departureTime,
        u.fareNgn,
        u.totalSeats,
        Math.max(0, u.totalSeats - bookedCount),
        u.plateNumber || null,
        u.id
      );
    }
  }

  // Ensure Jos-Bukuru 7-seater Metro Shuttle (7 + driver = 8, ₦200/drop) exists on persistent DBs
  const hasShuttle = db.prepare('SELECT id FROM intercity_trips WHERE id = ?').get('trip-jos-bukuru-shuttle-1');
  if (!hasShuttle) {
    const driver1 = db.prepare('SELECT id FROM users WHERE id = ?').get('u-driver-1');
    if (driver1) {
      db.prepare(
        `INSERT INTO intercity_trips (id, route_name, origin_city, origin_terminal, destination_city, destination_terminal, vehicle_type, driver_user_id, departure_time, fare_ngn, total_seats, available_seats, status)
         VALUES ('trip-jos-bukuru-shuttle-1', 'Jos ↔ Bukuru Metro Shuttle', 'Jos', 'Terminus / Ahmadu Bello Way, Jos', 'Bukuru', 'Bukuru Express / Gyel Junction', '7-Seater Metro Shuttle', 'u-driver-1', '2026-12-08T06:30:00Z', 200, 7, 7, 'scheduled')`
      ).run();
    }
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      preferred_city TEXT DEFAULT 'Jos',
      is_guest INTEGER NOT NULL DEFAULT 0,
      completed_paid_rides INTEGER NOT NULL DEFAULT 0,
      free_ride_credits INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS operating_models (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fleet_partners (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL REFERENCES users(id),
      company_name TEXT NOT NULL,
      rc_number TEXT,
      city TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      commission_override_pct REAL,
      bank_name TEXT,
      bank_account_number TEXT,
      bank_account_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS driver_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id),
      operating_model TEXT NOT NULL REFERENCES operating_models(code),
      fleet_partner_id TEXT REFERENCES fleet_partners(id),
      residential_address TEXT,
      profile_photo_url TEXT,
      government_id_number TEXT,
      drivers_license_number TEXT,
      drivers_license_expiry TEXT,
      bank_name TEXT,
      bank_account_number TEXT,
      bank_account_name TEXT,
      emergency_contact_name TEXT,
      emergency_contact_phone TEXT,
      preferred_city TEXT NOT NULL DEFAULT 'Jos',
      onboarding_status TEXT NOT NULL DEFAULT 'application_submitted',
      rating_avg REAL NOT NULL DEFAULT 5.0,
      rating_count INTEGER NOT NULL DEFAULT 0,
      completed_rides INTEGER NOT NULL DEFAULT 0,
      commission_balance_limit_ngn REAL NOT NULL DEFAULT 25000,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      driver_user_id TEXT REFERENCES users(id),
      fleet_partner_id TEXT REFERENCES fleet_partners(id),
      operating_model TEXT NOT NULL REFERENCES operating_models(code),
      plate_number TEXT UNIQUE NOT NULL,
      make TEXT NOT NULL,
      model TEXT NOT NULL,
      year INTEGER NOT NULL,
      color TEXT NOT NULL,
      seats INTEGER NOT NULL DEFAULT 4,
      category_codes TEXT NOT NULL DEFAULT '["economy"]',
      status TEXT NOT NULL DEFAULT 'pending_approval',
      insurance_expiry TEXT,
      registration_expiry TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS driver_documents (
      id TEXT PRIMARY KEY,
      driver_user_id TEXT NOT NULL REFERENCES users(id),
      doc_type TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      file_name TEXT NOT NULL,
      expiry_date TEXT,
      verification_status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by TEXT REFERENCES users(id),
      review_notes TEXT,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ride_categories (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 4,
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS geofences (
      id TEXT PRIMARY KEY,
      city TEXT NOT NULL,
      name TEXT NOT NULL,
      zone_type TEXT NOT NULL,
      polygon_json TEXT NOT NULL,
      pickup_allowed INTEGER NOT NULL DEFAULT 1,
      destination_allowed INTEGER NOT NULL DEFAULT 1,
      enabled_categories_json TEXT,
      airport_surcharge_ngn REAL NOT NULL DEFAULT 0,
      max_search_radius_km REAL NOT NULL DEFAULT 12,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ride_pricing_rules (
      id TEXT PRIMARY KEY,
      city TEXT NOT NULL,
      category_code TEXT NOT NULL REFERENCES ride_categories(code),
      zone_id TEXT REFERENCES geofences(id),
      base_fare_ngn REAL NOT NULL,
      per_km_ngn REAL NOT NULL,
      per_min_ngn REAL NOT NULL,
      minimum_fare_ngn REAL NOT NULL,
      booking_fee_ngn REAL NOT NULL DEFAULT 0,
      waiting_grace_mins INTEGER NOT NULL DEFAULT 3,
      waiting_per_min_ngn REAL NOT NULL DEFAULT 50,
      additional_stop_ngn REAL NOT NULL DEFAULT 300,
      airport_surcharge_ngn REAL NOT NULL DEFAULT 0,
      toll_charge_ngn REAL NOT NULL DEFAULT 0,
      free_cancel_secs INTEGER NOT NULL DEFAULT 120,
      cancellation_fee_ngn REAL NOT NULL DEFAULT 500,
      dynamic_pricing_enabled INTEGER NOT NULL DEFAULT 0,
      dynamic_min_multiplier REAL NOT NULL DEFAULT 1.0,
      dynamic_max_multiplier REAL NOT NULL DEFAULT 2.0,
      weekend_multiplier REAL NOT NULL DEFAULT 1.0,
      holiday_multiplier REAL NOT NULL DEFAULT 1.0,
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS driver_availability (
      driver_user_id TEXT PRIMARY KEY REFERENCES users(id),
      is_online INTEGER NOT NULL DEFAULT 0,
      is_available INTEGER NOT NULL DEFAULT 0,
      current_ride_id TEXT,
      city TEXT NOT NULL DEFAULT 'Jos',
      last_lat REAL,
      last_lng REAL,
      last_accuracy_meters REAL,
      last_heartbeat_at TEXT,
      last_location_at TEXT,
      location_stale INTEGER NOT NULL DEFAULT 1,
      idle_since TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS driver_locations (
      id TEXT PRIMARY KEY,
      driver_user_id TEXT NOT NULL REFERENCES users(id),
      ride_id TEXT,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      accuracy_meters REAL NOT NULL,
      heading REAL,
      speed_mps REAL,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fare_estimates (
      id TEXT PRIMARY KEY,
      customer_user_id TEXT REFERENCES users(id),
      city TEXT NOT NULL,
      category_code TEXT NOT NULL,
      distance_km REAL NOT NULL,
      duration_mins REAL NOT NULL,
      base_fare_ngn REAL NOT NULL,
      distance_charge_ngn REAL NOT NULL,
      time_charge_ngn REAL NOT NULL,
      surcharges_ngn REAL NOT NULL DEFAULT 0,
      discount_ngn REAL NOT NULL DEFAULT 0,
      dynamic_multiplier REAL NOT NULL DEFAULT 1.0,
      total_estimated_ngn REAL NOT NULL,
      breakdown_json TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ride_requests (
      id TEXT PRIMARY KEY,
      customer_user_id TEXT NOT NULL REFERENCES users(id),
      city TEXT NOT NULL,
      category_code TEXT NOT NULL,
      service_type TEXT NOT NULL DEFAULT 'ride',
      payment_method TEXT NOT NULL,
      promo_code TEXT,
      fare_estimate_id TEXT REFERENCES fare_estimates(id),
      status TEXT NOT NULL DEFAULT 'requested',
      search_radius_km REAL NOT NULL DEFAULT 5,
      itinerary_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rides (
      id TEXT PRIMARY KEY,
      ride_request_id TEXT NOT NULL REFERENCES ride_requests(id),
      reference_code TEXT UNIQUE NOT NULL,
      customer_user_id TEXT NOT NULL REFERENCES users(id),
      driver_user_id TEXT REFERENCES users(id),
      vehicle_id TEXT REFERENCES vehicles(id),
      fleet_partner_id TEXT REFERENCES fleet_partners(id),
      city TEXT NOT NULL,
      category_code TEXT NOT NULL,
      service_type TEXT NOT NULL DEFAULT 'ride',
      status TEXT NOT NULL,
      verification_pin TEXT NOT NULL,
      pin_verified_at TEXT,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pending',
      estimated_fare_ngn REAL NOT NULL,
      final_fare_ngn REAL,
      fare_difference_reason TEXT,
      platform_commission_ngn REAL,
      driver_earnings_ngn REAL,
      fleet_earnings_ngn REAL,
      waiting_minutes REAL DEFAULT 0,
      cancellation_fee_ngn REAL DEFAULT 0,
      cancellation_reason TEXT,
      cancelled_by TEXT,
      share_token TEXT UNIQUE,
      is_free_loyalty_ride INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ride_stops (
      id TEXT PRIMARY KEY,
      ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
      stop_order INTEGER NOT NULL,
      stop_type TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      arrived_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ride_offers (
      id TEXT PRIMARY KEY,
      ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
      driver_user_id TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'pending',
      pickup_distance_km REAL NOT NULL,
      eta_minutes INTEGER NOT NULL,
      estimated_driver_earnings_ngn REAL NOT NULL,
      expires_at TEXT NOT NULL,
      responded_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ride_status_events (
      id TEXT PRIMARY KEY,
      ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
      from_status TEXT,
      to_status TEXT NOT NULL,
      actor_user_id TEXT REFERENCES users(id),
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ride_ratings (
      id TEXT PRIMARY KEY,
      ride_id TEXT NOT NULL REFERENCES rides(id),
      rater_user_id TEXT NOT NULL REFERENCES users(id),
      ratee_user_id TEXT NOT NULL REFERENCES users(id),
      rater_role TEXT NOT NULL,
      stars INTEGER NOT NULL,
      categories_json TEXT,
      comment TEXT,
      flagged_for_review INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (ride_id, rater_user_id)
    );

    CREATE TABLE IF NOT EXISTS ride_incidents (
      id TEXT PRIMARY KEY,
      ride_id TEXT REFERENCES rides(id),
      reporter_user_id TEXT NOT NULL REFERENCES users(id),
      incident_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'medium',
      description TEXT NOT NULL,
      location_lat REAL,
      location_lng REAL,
      status TEXT NOT NULL DEFAULT 'open',
      resolution_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS commission_rules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      commission_type TEXT NOT NULL,
      rate_value REAL NOT NULL,
      city TEXT,
      category_code TEXT,
      driver_user_id TEXT REFERENCES users(id),
      fleet_partner_id TEXT REFERENCES fleet_partners(id),
      fleet_share_pct REAL DEFAULT 0,
      is_promotional INTEGER NOT NULL DEFAULT 0,
      priority INTEGER NOT NULL DEFAULT 10,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS financial_ledger (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT UNIQUE NOT NULL,
      ride_id TEXT REFERENCES rides(id),
      booking_id TEXT,
      payout_id TEXT,
      user_id TEXT REFERENCES users(id),
      entry_type TEXT NOT NULL,
      payment_method TEXT,
      amount_ngn REAL NOT NULL,
      direction TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS driver_balances (
      driver_user_id TEXT PRIMARY KEY REFERENCES users(id),
      total_earnings_ngn REAL NOT NULL DEFAULT 0,
      available_earnings_ngn REAL NOT NULL DEFAULT 0,
      pending_settlements_ngn REAL NOT NULL DEFAULT 0,
      cash_collections_ngn REAL NOT NULL DEFAULT 0,
      platform_commissions_ngn REAL NOT NULL DEFAULT 0,
      outstanding_commission_ngn REAL NOT NULL DEFAULT 0,
      incentives_ngn REAL NOT NULL DEFAULT 0,
      adjustments_ngn REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payouts (
      id TEXT PRIMARY KEY,
      recipient_user_id TEXT NOT NULL REFERENCES users(id),
      fleet_partner_id TEXT REFERENCES fleet_partners(id),
      amount_ngn REAL NOT NULL,
      bank_name TEXT NOT NULL,
      bank_account_number TEXT NOT NULL,
      bank_account_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      provider_reference TEXT UNIQUE,
      failure_reason TEXT,
      reconciled INTEGER NOT NULL DEFAULT 0,
      requested_at TEXT NOT NULL DEFAULT (datetime('now')),
      processed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS scheduled_rides (
      id TEXT PRIMARY KEY,
      ride_id TEXT NOT NULL REFERENCES rides(id),
      scheduled_for TEXT NOT NULL,
      assignment_status TEXT NOT NULL DEFAULT 'booking_request',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ride_messages (
      id TEXT PRIMARY KEY,
      ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
      sender_user_id TEXT NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ride_promotions (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      discount_type TEXT NOT NULL,
      discount_value REAL NOT NULL,
      max_discount_ngn REAL,
      city TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS saved_places (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      label TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS intercity_trips (
      id TEXT PRIMARY KEY,
      route_name TEXT NOT NULL,
      origin_city TEXT NOT NULL,
      origin_terminal TEXT NOT NULL,
      destination_city TEXT NOT NULL,
      destination_terminal TEXT NOT NULL,
      vehicle_type TEXT NOT NULL,
      driver_user_id TEXT REFERENCES users(id),
      departure_time TEXT NOT NULL,
      fare_ngn REAL NOT NULL,
      total_seats INTEGER NOT NULL DEFAULT 7,
      available_seats INTEGER NOT NULL DEFAULT 7,
      status TEXT NOT NULL DEFAULT 'scheduled'
    );

    CREATE TABLE IF NOT EXISTS intercity_bookings (
      id TEXT PRIMARY KEY,
      itinerary_id TEXT,
      trip_id TEXT NOT NULL REFERENCES intercity_trips(id),
      customer_user_id TEXT NOT NULL REFERENCES users(id),
      passenger_name TEXT NOT NULL,
      passenger_phone TEXT,
      passenger_email TEXT,
      passenger_gender TEXT,
      next_of_kin_name TEXT,
      next_of_kin_phone TEXT,
      seat_number INTEGER NOT NULL,
      ticket_code TEXT UNIQUE NOT NULL,
      fare_ngn REAL NOT NULL,
      travel_insurance INTEGER NOT NULL DEFAULT 0,
      extra_luggage INTEGER NOT NULL DEFAULT 0,
      promo_code TEXT,
      discount_ngn REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'paid',
      payment_reference TEXT,
      refund_status TEXT,
      refund_amount_ngn REAL NOT NULL DEFAULT 0,
      checked_in INTEGER NOT NULL DEFAULT 0,
      checked_in_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS parcel_deliveries (
      id TEXT PRIMARY KEY,
      ride_id TEXT NOT NULL REFERENCES rides(id),
      sender_name TEXT NOT NULL,
      sender_phone TEXT NOT NULL,
      receiver_name TEXT NOT NULL,
      receiver_phone TEXT NOT NULL,
      parcel_description TEXT NOT NULL,
      size_category TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      special_instructions TEXT,
      pickup_verified_at TEXT,
      delivery_pin TEXT NOT NULL,
      delivery_verified_at TEXT,
      proof_of_delivery_note TEXT
    );

    CREATE TABLE IF NOT EXISTS charter_requests (
      id TEXT PRIMARY KEY,
      customer_user_id TEXT NOT NULL REFERENCES users(id),
      city TEXT NOT NULL,
      vehicle_type TEXT NOT NULL,
      pickup_address TEXT NOT NULL,
      destination_address TEXT NOT NULL,
      trip_date TEXT NOT NULL,
      duration_hours INTEGER NOT NULL,
      passengers INTEGER NOT NULL,
      notes TEXT,
      quoted_fare_ngn REAL,
      status TEXT NOT NULL DEFAULT 'requested',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      app_id TEXT NOT NULL,
      endpoint TEXT UNIQUE NOT NULL,
      keys_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function seedDefaults(db: DatabaseSync): void {
  const existingModels = db.prepare('SELECT COUNT(*) as c FROM operating_models').get() as { c: number };
  if (existingModels.c > 0) return;

  // 1. Operating models (Section 37)
  const insertModel = db.prepare('INSERT INTO operating_models (code, name, enabled) VALUES (?, ?, ?)');
  insertModel.run('novara_owned', 'Novara-Owned Vehicles', 1);
  insertModel.run('independent_driver', 'Independent Driver-Owned Vehicles', 1);
  insertModel.run('third_party_fleet', 'Third-Party Fleet Operators', 1);

  // 2. Ride categories (Section 38)
  const categories = [
    ['economy', 'Novara Economy', 'Affordable everyday rides', 4, 1],
    ['comfort', 'Novara Comfort', 'Comfortable, higher-standard vehicles', 4, 2],
    ['xl', 'Novara XL', 'Larger vehicles for families and groups', 6, 3],
    ['executive', 'Novara Executive', 'Premium transportation', 4, 4],
    ['airport', 'Novara Airport', 'Airport-specific transportation', 4, 5],
    ['delivery', 'Novara Delivery', 'On-demand parcel transportation', 2, 6],
    ['scheduled', 'Novara Scheduled', 'Pre-booked local rides', 4, 7]
  ] as const;
  const insertCat = db.prepare(
    'INSERT INTO ride_categories (id, code, name, description, capacity, active, sort_order) VALUES (?, ?, ?, ?, ?, 1, ?)'
  );
  for (const [code, name, description, capacity, sort] of categories) {
    insertCat.run(uuid(), code, name, description, capacity, sort);
  }

  // 3. Geofences (Jos & Abuja city boundaries + Airport zones — Section 58)
  const insertGeo = db.prepare(
    `INSERT INTO geofences (id, city, name, zone_type, polygon_json, pickup_allowed, destination_allowed, airport_surcharge_ngn, max_search_radius_km, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  // Jos metropolitan bounding polygon
  const josPolygon = JSON.stringify([
    [9.58, 8.75], [9.58, 9.05], [10.05, 9.05], [10.05, 8.75]
  ]);
  const josAirportPolygon = JSON.stringify([
    [9.61, 8.84], [9.61, 8.90], [9.67, 8.90], [9.67, 8.84]
  ]);
  // Abuja metropolitan bounding polygon
  const abujaPolygon = JSON.stringify([
    [8.90, 7.18], [8.90, 7.62], [9.20, 7.62], [9.20, 7.18]
  ]);
  const abujaAirportPolygon = JSON.stringify([
    [8.98, 7.23], [8.98, 7.30], [9.04, 7.30], [9.04, 7.23]
  ]);

  insertGeo.run(uuid(), 'Jos', 'Jos Metro Service Area', 'city_boundary', josPolygon, 1, 1, 0, 15);
  insertGeo.run(uuid(), 'Jos', 'Yakubu Gowon Airport Zone', 'airport_zone', josAirportPolygon, 1, 1, 1500, 20);
  insertGeo.run(uuid(), 'Abuja', 'Abuja FCT Metro Service Area', 'city_boundary', abujaPolygon, 1, 1, 0, 18);
  insertGeo.run(uuid(), 'Abuja', 'Nnamdi Azikiwe Airport Zone', 'airport_zone', abujaAirportPolygon, 1, 1, 2500, 25);

  // 4. Configurable Pricing Rules (Admin-configurable defaults; dynamic pricing disabled by default per Section 42)
  const insertPrice = db.prepare(
    `INSERT INTO ride_pricing_rules
     (id, city, category_code, base_fare_ngn, per_km_ngn, per_min_ngn, minimum_fare_ngn, booking_fee_ngn, waiting_grace_mins, waiting_per_min_ngn, additional_stop_ngn, airport_surcharge_ngn, free_cancel_secs, cancellation_fee_ngn, dynamic_pricing_enabled, dynamic_min_multiplier, dynamic_max_multiplier)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 3, 50, 300, ?, 120, 500, 0, 1.0, 2.0)`
  );
  const pricingSeeds: Array<[string, string, number, number, number, number, number, number]> = [
    // city, category, base, perKm, perMin, minFare, bookingFee, airportSurcharge
    ['Jos', 'economy', 600, 180, 30, 1200, 100, 0],
    ['Jos', 'comfort', 900, 240, 40, 1800, 150, 0],
    ['Jos', 'xl', 1200, 300, 50, 2500, 200, 0],
    ['Jos', 'executive', 1800, 420, 70, 4000, 300, 0],
    ['Jos', 'airport', 1500, 280, 45, 3500, 250, 1500],
    ['Jos', 'delivery', 500, 160, 20, 1000, 100, 0],
    ['Jos', 'scheduled', 800, 200, 35, 1500, 150, 0],
    ['Abuja', 'economy', 800, 220, 40, 1500, 150, 0],
    ['Abuja', 'comfort', 1200, 300, 55, 2200, 200, 0],
    ['Abuja', 'xl', 1600, 380, 65, 3200, 250, 0],
    ['Abuja', 'executive', 2500, 520, 90, 5500, 350, 0],
    ['Abuja', 'airport', 2200, 360, 60, 5000, 300, 2500],
    ['Abuja', 'delivery', 700, 190, 25, 1300, 150, 0],
    ['Abuja', 'scheduled', 1000, 250, 45, 2000, 200, 0]
  ];
  for (const row of pricingSeeds) {
    insertPrice.run(uuid(), ...row);
  }

  // 5. Default Commission Rules (Section 51 — configurable, illustrative default 15%)
  const insertComm = db.prepare(
    `INSERT INTO commission_rules (id, name, commission_type, rate_value, city, category_code, fleet_share_pct, priority, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertComm.run(uuid(), 'Standard Independent Commission (Configurable)', 'percentage', 15, null, null, 0, 100);
  insertComm.run(uuid(), 'Fleet Partner Standard Split', 'percentage', 15, null, null, 20, 50);

  // 6. Demo Promotions
  db.prepare(
    `INSERT INTO ride_promotions (id, code, discount_type, discount_value, max_discount_ngn, active)
     VALUES (?, 'NOVARA10', 'percentage', 10, 1000, 1)`
  ).run(uuid());

  // 7. Demo Accounts (Shared Auth across all portals)
  const hash = bcrypt.hashSync('novara123', 8);
  const insertUser = db.prepare(
    'INSERT INTO users (id, full_name, email, phone, password_hash, role, status, preferred_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );

  const adminId = 'u-admin-1';
  const customerId = 'u-customer-1';
  const driver1Id = 'u-driver-1';
  const driver2Id = 'u-driver-2';
  const fleetOwnerId = 'u-fleet-1';
  const terminalOpsId = 'u-terminal-1';

  insertUser.run(adminId, 'Amina Bello (Admin)', 'admin@novara.ng', '+2348010000001', hash, 'admin', 'active', 'Jos');
  insertUser.run(customerId, 'Chinedu Okafor', 'customer@novara.ng', '+2348010000002', hash, 'customer', 'active', 'Jos');
  insertUser.run(driver1Id, 'Ibrahim Musa', 'driver@novara.ng', '+2348010000003', hash, 'driver', 'active', 'Jos');
  insertUser.run(driver2Id, 'Samuel Gyang', 'driver2@novara.ng', '+2348010000004', hash, 'driver', 'active', 'Abuja');
  insertUser.run(fleetOwnerId, 'Plateau Mobility Fleet Ltd', 'fleet@novara.ng', '+2348010000005', hash, 'fleet_partner', 'active', 'Jos');
  insertUser.run(terminalOpsId, 'Grace Pam (Terminal Ops)', 'terminal@novara.ng', '+2348010000006', hash, 'terminal_ops', 'active', 'Jos');

  // Saved places for demo customer
  const insertPlace = db.prepare(
    'INSERT INTO saved_places (id, user_id, label, address, city, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertPlace.run(uuid(), customerId, 'Home', 'Rayfield, Jos South, Plateau', 'Jos', 9.8524, 8.9022);
  insertPlace.run(uuid(), customerId, 'Work', 'Ahmadu Bello Way, Terminus, Jos', 'Jos', 9.9182, 8.8895);

  // Fleet Partner
  const fleetId = 'fp-1';
  db.prepare(
    `INSERT INTO fleet_partners (id, owner_user_id, company_name, rc_number, city, status, bank_name, bank_account_number, bank_account_name)
     VALUES (?, ?, 'Plateau Mobility Fleet Ltd', 'RC-482910', 'Jos', 'approved', 'Zenith Bank', '1012345678', 'Plateau Mobility Fleet Ltd')`
  ).run(fleetId, fleetOwnerId);

  // Driver Profiles & Approved Vehicles & Documents
  const insertDriver = db.prepare(
    `INSERT INTO driver_profiles
     (user_id, operating_model, fleet_partner_id, residential_address, government_id_number, drivers_license_number, drivers_license_expiry, bank_name, bank_account_number, bank_account_name, emergency_contact_name, emergency_contact_phone, preferred_city, onboarding_status, rating_avg, rating_count, completed_rides)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 4.9, 42, 42)`
  );
  insertDriver.run(driver1Id, 'independent_driver', null, 'Rayfield, Jos', 'NIN-11223344', 'JOS-DL-9981', '2029-12-31', 'GTBank', '0123456789', 'Ibrahim Musa', 'Fatima Musa', '+2348099991111', 'Jos');
  insertDriver.run(driver2Id, 'third_party_fleet', fleetId, 'Wuse II, Abuja', 'NIN-55667788', 'ABJ-DL-4421', '2029-06-30', 'Access Bank', '0987654321', 'Samuel Gyang', 'Mary Gyang', '+2348099992222', 'Abuja');

  const insertVeh = db.prepare(
    `INSERT INTO vehicles (id, driver_user_id, fleet_partner_id, operating_model, plate_number, make, model, year, color, seats, category_codes, status, insurance_expiry, registration_expiry)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', '2029-12-31', '2029-12-31')`
  );
  insertVeh.run('veh-1', driver1Id, null, 'independent_driver', 'JOS-406-NV', 'Peugeot', '406', 2019, 'Silver', 4, '["economy","comfort","airport","delivery","scheduled"]');
  insertVeh.run('veh-2', driver2Id, fleetId, 'third_party_fleet', 'ABJ-782-NV', 'Toyota', 'Camry', 2021, 'Midnight Blue', 4, '["economy","comfort","executive","airport","delivery","scheduled"]');

  const insertDoc = db.prepare(
    `INSERT INTO driver_documents (id, driver_user_id, doc_type, storage_key, file_name, expiry_date, verification_status)
     VALUES (?, ?, ?, ?, ?, '2029-12-31', 'verified')`
  );
  for (const uid of [driver1Id, driver2Id]) {
    for (const dt of ['government_id', 'drivers_license', 'vehicle_registration', 'vehicle_insurance']) {
      insertDoc.run(uuid(), uid, dt, `private/drivers/${uid}/${dt}.pdf`, `${dt}.pdf`);
    }
    db.prepare('INSERT INTO driver_balances (driver_user_id) VALUES (?)').run(uid);
  }

  // Put Demo Driver 1 online in Jos near Terminus & Driver 2 online in Abuja near Wuse II
  const nowIso = new Date().toISOString();
  const insertAvail = db.prepare(
    `INSERT INTO driver_availability (driver_user_id, is_online, is_available, city, last_lat, last_lng, last_accuracy_meters, last_heartbeat_at, last_location_at, location_stale, idle_since)
     VALUES (?, 1, 1, ?, ?, ?, 12, ?, ?, 0, ?)`
  );
  insertAvail.run(driver1Id, 'Jos', 9.9145, 8.8870, nowIso, nowIso, nowIso);
  insertAvail.run(driver2Id, 'Abuja', 9.0750, 7.4750, nowIso, nowIso, nowIso);

  // Intercity Trips (Section 59 — Toyota Sienna 5+driver, 12-Seater Bus 12+driver, Peugeot 406 3+driver)
  const insertTrip = db.prepare(
    `INSERT INTO intercity_trips (id, route_name, origin_city, origin_terminal, destination_city, destination_terminal, vehicle_type, driver_user_id, departure_time, fare_ngn, total_seats, available_seats, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')`
  );
  insertTrip.run('trip-jos-abj-1', 'Jos → Abuja Express', 'Jos', 'Novara Jos Park (Old Airport)', 'Abuja', 'Novara Abuja Terminal (Utako)', 'Toyota Sienna', driver1Id, '2026-12-08T07:30:00Z', 22000, 5, 5);
  insertTrip.run('trip-jos-abj-2', 'Jos → Abuja Coach', 'Jos', 'Novara Jos Park (Old Airport)', 'Abuja', 'Novara Abuja Terminal (Utako)', '12-Seater Bus', driver1Id, '2026-12-08T13:00:00Z', 16000, 12, 12);
  insertTrip.run('trip-jos-abj-3', 'Jos → Abuja Executive', 'Jos', 'Novara Jos Park (Old Airport)', 'Abuja', 'Novara Abuja Terminal (Utako)', 'Peugeot 406', driver1Id, '2026-12-08T09:00:00Z', 25000, 3, 3);
  insertTrip.run('trip-abj-jos-1', 'Abuja → Jos Executive', 'Abuja', 'Novara Abuja Terminal (Utako)', 'Jos', 'Novara Jos Park (Old Airport)', 'Peugeot 406', driver2Id, '2026-12-08T08:00:00Z', 25000, 3, 3);
  insertTrip.run('trip-abj-jos-2', 'Abuja → Jos Express', 'Abuja', 'Novara Abuja Terminal (Utako)', 'Jos', 'Novara Jos Park (Old Airport)', 'Toyota Sienna', driver2Id, '2026-12-08T10:30:00Z', 22000, 5, 5);
  insertTrip.run('trip-abj-jos-3', 'Abuja → Jos Coach', 'Abuja', 'Novara Abuja Terminal (Utako)', 'Jos', 'Novara Jos Park (Old Airport)', '12-Seater Bus', driver2Id, '2026-12-08T14:00:00Z', 16000, 12, 12);
  insertTrip.run('trip-jos-bukuru-shuttle-1', 'Jos ↔ Bukuru Metro Shuttle', 'Jos', 'Terminus / Ahmadu Bello Way, Jos', 'Bukuru', 'Bukuru Express / Gyel Junction', '7-Seater Metro Shuttle', driver1Id, '2026-12-08T06:30:00Z', 200, 7, 7);
}
