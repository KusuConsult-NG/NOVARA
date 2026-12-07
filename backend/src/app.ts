import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from './db/database.js';
import { createAuthRouter } from './modules/auth/auth.js';
import { createRidesRouter } from './routes/rides.routes.js';
import { createDriverRouter } from './routes/driver.routes.js';
import { createAdminRouter, createFleetRouter, createTerminalRouter } from './routes/admin.routes.js';
import { createMobilityRouter } from './routes/mobility.routes.js';
import { createPaymentsRouter } from './routes/payments.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

export function createApp() {
  // Ensure DB initialized
  getDb();

  const app = express();
  app.use(helmet({ crossOriginResourcePolicy: false, contentSecurityPolicy: false }));
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      service: 'novara-transport-backend',
      version: '1.1.0',
      status: 'ok',
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/auth', createAuthRouter());
  app.use('/api/rides', createRidesRouter());
  app.use('/api/driver', createDriverRouter());
  app.use('/api/admin', createAdminRouter());
  app.use('/api/fleet', createFleetRouter());
  app.use('/api/terminal', createTerminalRouter());
  app.use('/api/payments', createPaymentsRouter());
  app.use('/api/mobility', createMobilityRouter());

  // Single-Host Production Serving:
  // 1) Independently installable Driver PWA at /driver-app/*
  const driverDist = path.join(REPO_ROOT, 'apps', 'driver-pwa', 'dist');
  if (fs.existsSync(driverDist)) {
    app.use(
      '/driver-app',
      express.static(driverDist, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Service-Worker-Allowed', '/driver-app/');
            res.setHeader('Cache-Control', 'no-cache');
          }
        }
      })
    );
    app.get('/driver-app', (_req, res) => res.redirect(301, '/driver-app/'));
    app.get('/driver-app/*splat', (_req, res) => {
      res.sendFile(path.join(driverDist, 'index.html'));
    });
  }

  // 2) Independently installable Customer + Admin + Fleet + Terminal PWA at /*
  const customerDist = path.join(REPO_ROOT, 'apps', 'customer-pwa', 'dist');
  if (fs.existsSync(customerDist)) {
    app.use(
      '/',
      express.static(customerDist, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        }
      })
    );
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(customerDist, 'index.html'));
    });
  }

  return app;
}
