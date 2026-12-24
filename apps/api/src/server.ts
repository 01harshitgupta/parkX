import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { detectPostgis, prisma } from './config/prisma.js';
import { closeRedis, connectRedis } from './config/redis.js';
import { initSocketIO } from './sockets/index.js';
import { startExpiryWorker, stopExpiryWorker } from './workers/expiryWorker.js';
import { startIotSimulator, stopIotSimulator } from './workers/iotSimulator.js';

async function bootstrap() {
  await detectPostgis();
  await connectRedis();

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketIO(httpServer);

  if (env.ENABLE_BACKGROUND_WORKERS) {
    startExpiryWorker();
    startIotSimulator();
  }

  httpServer.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'ParkX API server running');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down ParkX API...');
    stopExpiryWorker();
    stopIotSimulator();
    httpServer.close(async () => {
      await closeRedis();
      await prisma.$disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start ParkX API');
  process.exit(1);
});
