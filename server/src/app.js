import { randomBytes } from 'node:crypto';
import { requireSession } from './middleware/session.js';
import { createAuthRouter } from './routes/authRoutes.js';
import cors from 'cors';
import express from 'express';
import { projectRouter } from './routes/projectRoutes.js';
import { assessmentRouter } from './routes/assessmentRoutes.js';
import { dashboardRouter } from './routes/dashboardRoutes.js';

const APPLICATION_NAME = 'DeployGuard';

export function createApp({ clientUrl, isDatabaseConnected, signingKey = randomBytes(32) }) {
  const app = express();

  app.use(cors({
    origin: (origin, callback) => callback(null, origin === clientUrl),
  }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (req, res) => {
    const connected = isDatabaseConnected();

    res.status(connected ? 200 : 503).json({
      application: APPLICATION_NAME,
      database: connected ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  });

  // A fresh key per app keeps local development free of shared secrets.
  const authenticate = requireSession(signingKey);
  app.use('/api/auth', createAuthRouter(signingKey, authenticate));
  app.use('/api/projects', authenticate, projectRouter);
  app.use('/api/assessments', authenticate, assessmentRouter);
  app.use('/api/dashboard', authenticate, dashboardRouter);

  app.use((req, res) => {
    res.status(404).json({ error: 'Not Found' });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
      ? error.status
      : 500;
    const message = error.type === 'entity.parse.failed'
      ? 'Malformed JSON request'
      : status >= 500
        ? 'Internal server error'
        : 'Request could not be processed';

    res.status(status).json({ error: message });
  });

  return app;
}