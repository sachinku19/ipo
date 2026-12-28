import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './database/connection.js';
import { connectRedis, disconnectRedis } from './database/redis.js';
import { initPersistentJwtSecrets } from './modules/auth/auth.crypto.js';
import { initializeSocketServer } from './sockets/index.js';

async function bootstrap() {
  await connectDatabase();
  await initPersistentJwtSecrets();
  await connectRedis();

  const app = createApp();
  const server = http.createServer(app);
  initializeSocketServer(server);

  server.listen(env.PORT, () => {
    console.info(`[api] IPOVISTA API running at http://localhost:${env.PORT}${env.API_PREFIX}`);
    console.info(`[api] Health check: http://localhost:${env.PORT}${env.API_PREFIX}/health`);
  });

  const shutdown = async () => {
    console.info('[api] Shutting down gracefully...');
    server.close(async () => {
      await Promise.all([disconnectRedis(), disconnectDatabase()]);
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[api] Fatal startup error:', err);
  process.exit(1);
});
