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
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(user: AuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): AuthUser {
  return jwt.verify(token, JWT_SECRET) as AuthUser;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    const payload = verifyToken(header.slice(7));
    const db = getDb();
    const row = db.prepare('SELECT id, email, full_name, role, status, preferred_city FROM users WHERE id = ?').get(payload.id) as
      | { id: string; email: string; full_name: string; role: UserRole; status: string; preferred_city: string }
      | undefined;
    if (!row || row.status !== 'active') {
      res.status(403).json({ error: 'Account is inactive or suspended' });
      return;
    }
    req.user = {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      preferredCity: row.preferred_city || 'Jos'
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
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

  router.post('/register', (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration details', details: parsed.error.flatten() });
      return;
    }
    const { fullName, email, phone, password, role, preferredCity } = parsed.data;
    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE email = ? OR phone = ?').get(email.toLowerCase(), phone);
    if (existing) {
      res.status(409).json({ error: 'An account with this email or phone already exists' });
      return;
    }
    const id = uuid();
    const passwordHash = bcrypt.hashSync(password, 8);
    db.prepare(
      'INSERT INTO users (id, full_name, email, phone, password_hash, role, status, preferred_city) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, fullName, email.toLowerCase(), phone, passwordHash, role, 'active', preferredCity);

    if (role === 'driver') {
      db.prepare(
        `INSERT INTO driver_profiles (user_id, operating_model, preferred_city, onboarding_status)
         VALUES (?, 'independent_driver', ?, 'application_submitted')`
      ).run(id, preferredCity);
      db.prepare('INSERT INTO driver_balances (driver_user_id) VALUES (?)').run(id);
      db.prepare('INSERT INTO driver_availability (driver_user_id, city) VALUES (?, ?)').run(id, preferredCity);
    }

    const user: AuthUser = { id, email: email.toLowerCase(), fullName, role, preferredCity };
    res.status(201).json({ token: signToken(user), user });
  });

  router.post('/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }
    const db = getDb();
    const row = db
      .prepare('SELECT id, full_name, email, phone, password_hash, role, status, preferred_city FROM users WHERE email = ?')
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
      preferredCity: row.preferred_city || 'Jos'
    };
    res.json({ token: signToken(user), user });
  });

  router.get('/me', requireAuth, (req, res) => {
    const db = getDb();
    const user = db
      .prepare('SELECT id, full_name, email, phone, role, status, preferred_city, created_at FROM users WHERE id = ?')
      .get(req.user!.id);
    const driverProfile =
      req.user!.role === 'driver'
        ? db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(req.user!.id)
        : null;
    res.json({ user, driverProfile });
  });

  return router;
}
