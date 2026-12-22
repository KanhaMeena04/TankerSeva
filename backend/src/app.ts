import compression from 'compression';
import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import * as helmetNs from 'helmet';
import * as pinoHttpNs from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { isAllowedOrigin } from './config/cors.js';
import { isDatabaseConnected } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { swaggerSpec } from './config/swagger.js';
import { correlationIdMiddleware } from './middlewares/correlationId.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { generalRateLimiter } from './middlewares/rateLimiter.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { serviceCatalogRouter } from './modules/services/serviceCatalog.routes.js';
import { allocationRouter } from './modules/allocations/allocation.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { b2bRouter } from './modules/b2b/b2b.routes.js';
import { bookingRouter } from './modules/bookings/booking.routes.js';
import { cityRouter } from './modules/cities/city.routes.js';
import { customerRouter } from './modules/customers/customer.routes.js';
import { engagementRouter } from './modules/engagement/engagement.routes.js';
import { paymentRouter } from './modules/payments/payment.routes.js';
import { pricingRouter } from './modules/pricing/pricing.routes.js';
import { schedulingRouter } from './modules/scheduling/scheduling.routes.js';
import { societyRouter } from './modules/societies/society.routes.js';
import { subscriptionRouter } from './modules/subscriptions/subscription.routes.js';
import { supplierRouter } from './modules/suppliers/supplier.routes.js';
import { deliveryRouter } from './modules/tracking/delivery.routes.js';
import { uploadRouter } from './modules/uploads/upload.routes.js';

export function createApp(): Express {
  const app = express();

  if (env.TRUST_PROXY) {
    app.set('trust proxy', 1);
  }

  const helmet =
    (helmetNs as unknown as { default?: () => RequestHandler }).default ??
    (helmetNs as unknown as () => RequestHandler);
  app.use(correlationIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => {
        cb(null, isAllowedOrigin(origin));
      },
      credentials: true,
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (env.NODE_ENV !== 'test') {
    const pinoHttp = (pinoHttpNs as unknown as { default?: typeof pinoHttpNs.pinoHttp; pinoHttp?: typeof pinoHttpNs.pinoHttp }).default
      ?? pinoHttpNs.pinoHttp
      ?? (pinoHttpNs as unknown as typeof pinoHttpNs.pinoHttp);
    app.use(pinoHttp({ logger }));
  }

  app.use(generalRateLimiter);

  // Health & Readiness Probes
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'tankerseva-backend',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/ready', (_req, res) => {
    const dbReady = isDatabaseConnected();
    res.status(dbReady ? 200 : 503).json({
      status: dbReady ? 'ready' : 'not_ready',
      database: dbReady ? 'connected' : 'disconnected',
    });
  });

  // OpenAPI / Swagger Docs
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  app.get('/api-docs.json', (_req, res) => res.json(swaggerSpec));

  const apiBase = `/api/${env.API_VERSION}`;
  app.use(`${apiBase}/auth`, authRouter);
  app.use(`${apiBase}/customers`, customerRouter);
  app.use(`${apiBase}/cities`, cityRouter);
  app.use(`${apiBase}/pricing`, pricingRouter);
  app.use(`${apiBase}/scheduling`, schedulingRouter);
  app.use(`${apiBase}/bookings`, bookingRouter);
  app.use(`${apiBase}/societies`, societyRouter);
  app.use(`${apiBase}/allocations`, allocationRouter);
  app.use(apiBase, deliveryRouter);
  app.use(apiBase, paymentRouter);
  app.use(apiBase, supplierRouter);
  app.use(`${apiBase}/subscriptions`, subscriptionRouter);
  app.use(`${apiBase}/b2b`, b2bRouter);
  app.use(apiBase, engagementRouter);
  app.use(`${apiBase}/uploads`, uploadRouter);
  app.use(`${apiBase}/admin`, adminRouter);
  app.use(`${apiBase}/services`, serviceCatalogRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
