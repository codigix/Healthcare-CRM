import cors from 'cors';
import express from 'express';
import { checkServer, databaseIsUp } from './config/database';
import { config } from './config/env';
import { apiNotFound, errorHandler } from './middleware/errors';
import { apiRoutes } from './routes';

export const app = express();

app.use(cors({ origin: config.origin, credentials: true }));
// Large limit: patches of the data store and scanned lab reports are sent as JSON.
app.use(express.json({ limit: '50mb' }));

app.get('/api/health', async (_req, res) => {
  const up = await databaseIsUp();
  res.status(up ? 200 : 503).json({
    status: up ? 'Server is running' : 'Database unreachable',
    database: up ? 'up' : 'down',
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.use('/api', (_req, _res, next) => { checkServer().then(() => next(), next); });
app.use('/api', apiRoutes);
app.use('/api', apiNotFound);
app.use(errorHandler);
