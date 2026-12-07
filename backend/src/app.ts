import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getDb } from './db/database.js';
import { createAuthRouter } from './modules/auth/auth.js';
import { createRidesRouter } from './routes/rides.routes.js';
import { createDriverRouter } from './routes/driver.routes.js';
import { createAdminRouter, createFleetRouter, createTerminalRouter } from './routes/admin.routes.js';
import { createMobilityRouter } from './routes/mobility.routes.js';
import { createPaymentsRouter } from './routes/payments.routes.js';

export function createApp() {
  // Ensure DB initialized
  getDb();

  const app = express();
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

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

  return app;
}
