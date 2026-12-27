import type { Server as HttpServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { ADMIN_ROLES, SOCKET_EVENTS } from '@tankerseva/shared-constants';
import { isAllowedOrigin } from '../config/cors.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

let ioInstance: Server | null = null;

interface SocketAuthPayload {
  sub: string;
  role: string;
}

export function initSocketServer(httpServer: HttpServer): Server {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        cb(null, isAllowedOrigin(origin));
      },
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

    if (!token) {
      next(new Error('Unauthorized socket connection'));
      return;
    }

    try {
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as SocketAuthPayload;
      socket.data.userId = decoded.sub;
      socket.data.role = decoded.role;
      next();
    } catch {
      next(new Error('Invalid socket token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userId = String(socket.data.userId);
    const role = String(socket.data.role || '');
    socket.join(`user:${userId}`);
    if ((ADMIN_ROLES as readonly string[]).includes(role)) {
      socket.join('admin:support');
    }
    logger.debug({ userId, socketId: socket.id }, 'Socket connected');

    socket.on(SOCKET_EVENTS.JOIN_BOOKING_ROOM, (bookingId: string) => {
      if (typeof bookingId === 'string' && bookingId.length > 0) {
        socket.join(`booking:${bookingId}`);
      }
    });

    socket.on(SOCKET_EVENTS.LEAVE_BOOKING_ROOM, (bookingId: string) => {
      if (typeof bookingId === 'string' && bookingId.length > 0) {
        socket.leave(`booking:${bookingId}`);
      }
    });

    socket.on(SOCKET_EVENTS.JOIN_SUPPLIER_ROOM, (supplierId: string) => {
      if (typeof supplierId === 'string' && supplierId.length > 0) {
        socket.join(`supplier:${supplierId}`);
      }
    });

    socket.on('disconnect', () => {
      logger.debug({ userId, socketId: socket.id }, 'Socket disconnected');
    });
  });

  return ioInstance;
}

export function getSocketServer(): Server | null {
  return ioInstance;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  ioInstance?.to(`user:${userId}`).emit(event, payload);
}

export function emitToBooking(bookingId: string, event: string, payload: unknown): void {
  ioInstance?.to(`booking:${bookingId}`).emit(event, payload);
}

export function emitToSupplier(supplierId: string, event: string, payload: unknown): void {
  ioInstance?.to(`supplier:${supplierId}`).emit(event, payload);
}

export function emitToAdminSupport(event: string, payload: unknown): void {
  ioInstance?.to('admin:support').emit(event, payload);
}
