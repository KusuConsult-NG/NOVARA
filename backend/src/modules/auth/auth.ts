import { Request, Response, NextFunction, Router } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { getDb } from '../../db/database.js';

const JWT_SECRET = process.env.JWT_SECRET || 'novara-dev-jwt-secret-change-in-production';

export type UserRole = 'customer' | 'driver' | 'admin' | 'terminal_ops' | 'fleet_partner';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  preferredCity: string;
  isGuest?: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      autoGuestToken?: string;
    }
  }
}

export function signToken(user: AuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: '30d' });
}

export function verifyToken(token: string): AuthUser {
  return jwt.verify(token, JWT_SECRET) as AuthUser;
}

export function getLoyaltySummary(userId: string) {
  const db = getDb();
  const row = db
    .prepare('SELECT is_guest, completed_paid_rides, free_ride_credits FROM users WHERE id = ?')
    .get(userId) as { is_guest: number; completed_paid_rides: number; free_ride_credits: number } | undefined;

  if (!row || row.is_guest === 1) {
    return {
      enrolled: false,
      isGuest: true,
      completedPaidRides: 0,
      stampsInCycle: 0,
      ridesUntilFreeRide: 10,
      freeRideCredits: 0
    };
  }
  const stampsInCycle = row.completed_paid_rides % 10;
  return {
    enrolled: true,
    isGuest: false,
    completedPaidRides: row.completed_paid_rides,
    stampsInCycle,
    ridesUntilFreeRide: 10 - stampsInCycle,
    freeRideCredits: row.free_ride_credits
  };
}

function loadActiveUser(userId: string): AuthUser | null {
  const db = getDb();
  const row = db
    .prepare('SELECT id, email, full_name, role, status, preferred_city, is_guest FROM users WHERE id = ?')
    .get(userId) as
    | { id: string; email: string; full_name: string; role: UserRole; status: string; preferred_city: string; is_guest: number }
    | undefined;
  if (!row || row.status !== 'active') return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    preferredCity: row.preferred_city || 'Jos',
    isGuest: row.is_guest === 1
  };
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = verifyToken(header.slice(7));
      const user = loadActiveUser(payload.id);
      if (user) req.user = user;
    } catch {
      // ignore invalid token on optional route
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    const payload = verifyToken(header.slice(7));
    const user = loadActiveUser(payload.id);
    if (!user) {
      res.status(403).json({ error: 'Account is inactive or suspended' });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Allows riders to book without registering!
 * If a valid Bearer token is present, uses that user (registered or existing guest).
 * If no token is present, provisions a lightweight guest rider record (`is_guest = 1`)
 * using optional `guestName` / `guestPhone` from the request body and attaches `req.autoGuestToken`.
 */
export function allowGuestOrAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = verifyToken(header.slice(7));
      const user = loadActiveUser(payload.id);
      if (user) {
        // Update guest name/phone if provided on subsequent booking
        if (user.isGuest && (req.body?.guestName || req.body?.guestPhone)) {
          const db = getDb();
          const newName = String(req.body.guestName || user.fullName).trim() || user.fullName;
          if (newName !== user.fullName) {
            db.prepare(`UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?`).run(newName, user.id);
            user.fullName = newName;
          }
        }
        req.user = user;
        next();
        return;
      }
    } catch {
      // Fall through and issue fresh guest session
    }
  }

  const db = getDb();
  const id = uuid();
  const shortId = id.slice(0, 8);
  const guestName = String(req.body?.guestName || req.body?.passengerName || req.body?.senderName || 'Guest Rider').trim() || 'Guest Rider';
  const rawPhone = String(req.body?.guestPhone || req.body?.senderPhone || '').trim();
  const guestPhone = rawPhone && !db.prepare('SELECT id FROM users WHERE phone = ?').get(rawPhone)
    ? rawPhone
    : `+234000${Math.floor(1000000 + Math.random() * 8999999)}`;
  const guestEmail = `guest-${shortId}@guest.novara.ng`;
  const city = String(req.body?.city || 'Jos');
  const passwordHash = bcrypt.hashSync(uuid(), 6);

  db.prepare(
    `INSERT INTO users (id, full_name, email, phone, password_hash, role, status, preferred_city, is_guest)
     VALUES (?, ?, ?, ?, ?, 'customer', 'active', ?, 1)`
  ).run(id, guestName, guestEmail, guestPhone, passwordHash, city);

  const guestUser: AuthUser = {
    id,
    email: guestEmail,
    fullName: guestName,
    role: 'customer',
    preferredCity: city,
    isGuest: true
  };
  req.user = guestUser;
  req.autoGuestToken = signToken(guestUser);
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: `Access denied. Required role: ${roles.join(' or ')}` });
      return;
    }
    next();
  };
}

const registerSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(7),
  password: z.string().min(6),
  role: z.enum(['customer', 'driver', 'fleet_partner']).default('customer'),
  preferredCity: z.string().default('Jos')
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export function createAuthRouter(): Router {
  const router = Router();

  // Optional explicit guest session endpoint
  router.post('/guest', (req, res) => {
    allowGuestOrAuth(req, res, () => {
      const token = req.autoGuestToken || signToken(req.user!);
      res.status(201).json({
        token,
        user: req.user,
        loyalty: getLoyaltySummary(req.user!.id)
      });
    });
  });

  router.post('/register', (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration details', details: parsed.error.flatten() });
      return;
    }
    const { fullName, email, phone, password, role, preferredCity } = parsed.data;
    const db = getDb();

    // Check if caller currently has a guest token we can upgrade in-place (preserving their ride history!)
    let upgradeGuestId: string | null = null;
    const header = req.headers.authorization;
    if (role === 'customer' && header?.startsWith('Bearer ')) {
      try {
        const payload = verifyToken(header.slice(7));
        const existingGuest = db.prepare('SELECT id, is_guest FROM users WHERE id = ?').get(payload.id) as
          | { id: string; is_guest: number }
          | undefined;
        if (existingGuest?.is_guest === 1) {
          upgradeGuestId = existingGuest.id;
        }
      } catch {
        // ignore invalid guest token
      }
    }

    const conflict = upgradeGuestId
      ? db.prepare('SELECT id FROM users WHERE (email = ? OR phone = ?) AND id != ?').get(email.toLowerCase(), phone, upgradeGuestId)
      : db.prepare('SELECT id FROM users WHERE email = ? OR phone = ?').get(email.toLowerCase(), phone);

    if (conflict) {
      res.status(409).json({ error: 'An account with this email or phone already exists' });
      return;
    }

    const passwordHash = bcrypt.hashSync(password, 8);
    let id = upgradeGuestId || uuid();

    if (upgradeGuestId) {
      db.prepare(
        `UPDATE users
         SET full_name = ?, email = ?, phone = ?, password_hash = ?, preferred_city = ?, is_guest = 0, updated_at = datetime('now')
         WHERE id = ?`
      ).run(fullName, email.toLowerCase(), phone, passwordHash, preferredCity, upgradeGuestId);
    } else {
      db.prepare(
        'INSERT INTO users (id, full_name, email, phone, password_hash, role, status, preferred_city, is_guest) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)'
      ).run(id, fullName, email.toLowerCase(), phone, passwordHash, role, 'active', preferredCity);
    }

    if (role === 'driver') {
      db.prepare(
        `INSERT INTO driver_profiles (user_id, operating_model, preferred_city, onboarding_status)
         VALUES (?, 'independent_driver', ?, 'application_submitted')`
      ).run(id, preferredCity);
      db.prepare('INSERT INTO driver_balances (driver_user_id) VALUES (?)').run(id);
      db.prepare('INSERT INTO driver_availability (driver_user_id, city) VALUES (?, ?)').run(id, preferredCity);
    }

    const user: AuthUser = { id, email: email.toLowerCase(), fullName, role, preferredCity, isGuest: false };
    res.status(201).json({
      token: signToken(user),
      user,
      loyalty: getLoyaltySummary(id)
    });
  });

  router.post('/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }
    const db = getDb();
    const row = db
      .prepare('SELECT id, full_name, email, phone, password_hash, role, status, preferred_city, is_guest FROM users WHERE email = ? AND is_guest = 0')
      .get(parsed.data.email.toLowerCase()) as
      | {
          id: string;
          full_name: string;
          email: string;
          phone: string;
          password_hash: string;
          role: UserRole;
          status: string;
          preferred_city: string;
          is_guest: number;
        }
      | undefined;

    if (!row || !bcrypt.compareSync(parsed.data.password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }
    if (row.status !== 'active') {
      res.status(403).json({ error: 'Account is suspended or inactive' });
      return;
    }
    const user: AuthUser = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      preferredCity: row.preferred_city || 'Jos',
      isGuest: false
    };
    res.json({
      token: signToken(user),
      user,
      loyalty: getLoyaltySummary(user.id)
    });
  });

  router.get('/me', requireAuth, (req, res) => {
    const db = getDb();
    const user = db
      .prepare('SELECT id, full_name, email, phone, role, status, preferred_city, is_guest, completed_paid_rides, free_ride_credits, created_at FROM users WHERE id = ?')
      .get(req.user!.id);
    const driverProfile =
      req.user!.role === 'driver'
        ? db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(req.user!.id)
        : null;
    res.json({
      user,
      driverProfile,
      loyalty: getLoyaltySummary(req.user!.id)
    });
  });

  return router;
}
