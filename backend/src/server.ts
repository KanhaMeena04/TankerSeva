import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closeRedis } from './config/redis.js';
import { startBackgroundJobs, stopBackgroundJobs } from './jobs/scheduler.js';
import {
  startRecurringScheduleWorker,
  stopRecurringScheduleWorker,
} from './modules/subscriptions/recurringWorker.js';
import { clearAllDelayedTasks } from './queues/queueManager.js';
import { initSocketServer } from './sockets/socketServer.js';

const app = createApp();
let dbConnectPromise: Promise<void> | null = null;

async function ensureDbConnected(): Promise<void> {
  if (!dbConnectPromise) {
    dbConnectPromise = connectDatabase()
      .then(() => undefined)
      .catch((err) => {
        dbConnectPromise = null;
        throw err;
      });
  }
  await dbConnectPromise;
}

async function bootstrap(): Promise<void> {
  await ensureDbConnected();

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);
  if (env.NODE_ENV !== 'development') {
    startBackgroundJobs();
    startRecurringScheduleWorker();
  }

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
    stopRecurringScheduleWorker();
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

if (!process.env.VERCEL) {
  bootstrap().catch((err) => {
    logger.fatal({ err }, 'Failed to start backend server');
    process.exit(1);
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await ensureDbConnected();
  return app(req, res);
}
