import { config } from './config.js';
import { createApp } from './app.js';

const { app, store } = createApp();

const server = app.listen(config.port, () => {
  console.log(`FreshMart API listening on port ${config.port} (db mode: ${store.mode})`);
});

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    if (typeof store.close === 'function') {
      await store.close();
    }
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
