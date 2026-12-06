import http from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closeRedis } from './config/redis.js';
import { startBackgroundJobs, stopBackgroundJobs } from './jobs/scheduler.js';
import { clearAllDelayedTasks } from './queues/queueManager.js';
import { initSocketServer } from './sockets/socketServer.js';

async function bootstrap(): Promise<void> {
  await connectDatabase();

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);
  startBackgroundJobs();

  httpServer.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV, apiVersion: env.API_VERSION },
      'TankerSeva backend server listening'
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    clearAllDelayedTasks();
    stopBackgroundJobs();
    httpServer.close(async () => {
      await disconnectDatabase();
      await closeRedis();
      logger.info('Shutdown complete');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to start backend server');
  process.exit(1);
});
