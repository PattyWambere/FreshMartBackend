import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { createStore } from './db/index.js';
import { createApiRouter } from './routes/api.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

export function createApp(customStore = null) {
  const store = customStore || createStore(config);
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => {
    res.json({
      name: 'FreshMart Supermarket Management API',
      version: '1.0.0',
      docs: '/api/health'
    });
  });

  app.use('/api', createApiRouter(store));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, store };
}
