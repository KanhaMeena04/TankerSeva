import swaggerJsdoc from 'swagger-jsdoc';
import { env } from './env.js';

export const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'TankerSeva Water Tanker Marketplace API',
      version: '1.0.0',
      description:
        'Multi-city Water Tanker Booking Marketplace API supporting Customer, Supplier, Driver, and Role-based Admin Control Tower.',
    },
    servers: [
      {
        url: `/api/${env.API_VERSION}`,
        description: 'Versioned REST API',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: ['./src/modules/**/*.routes.ts'],
});
