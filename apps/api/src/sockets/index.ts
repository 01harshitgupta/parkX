import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { corsOrigins } from '../config/env.js';
import { logger } from '../config/logger.js';
import { verifyAccessToken } from '../utils/crypto.js';

let io: Server | null = null;

export function initSocketIO(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: corsOrigins,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Optional JWT authentication on handshake (allows public lot availability rooms, protects user/admin rooms)
  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');
      if (token) {
        const payload = verifyAccessToken(token);
        socket.data.user = { id: payload.sub, email: payload.email, role: payload.role };
      }
    } catch {
      // Allow anonymous public browsing sockets, just without private rooms
    }
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as { id: string; role: string } | undefined;
    logger.debug({ socketId: socket.id, userId: user?.id }, 'Socket connected');

    // Automatically subscribe authenticated user to their private room
    if (user) {
      socket.join(`user:${user.id}`);
      if (user.role === 'ADMIN') {
        socket.join('admin');
      }
    }

    // Public room subscriptions (no private data ever emitted here)
    socket.on('lot:join', (lotId: unknown) => {
      if (typeof lotId === 'string' && lotId.length > 0 && lotId.length <= 64) {
        socket.join(`lot:${lotId}`);
      }
    });

    socket.on('lot:leave', (lotId: unknown) => {
      if (typeof lotId === 'string') {
        socket.leave(`lot:${lotId}`);
      }
    });

    socket.on('explore:join', () => {
      socket.join('explore');
    });

    socket.on('explore:leave', () => {
      socket.leave('explore');
    });

    socket.on('disconnect', () => {
      logger.debug({ socketId: socket.id }, 'Socket disconnected');
    });
  });

  return io;
}

export function getIO(): Server | null {
  return io;
}

export function emitLotAvailability(payload: {
  lotId: string;
  availableSlots: number;
  occupiedSlots: number;
  reservedSlots: number;
  totalSlots: number;
}) {
  if (!io) return;
  io.to(`lot:${payload.lotId}`).emit('lot:availability', payload);
  io.to('explore').emit('lot:availability', payload);
  io.to('admin').emit('admin:lot-updated', payload);
}

export function emitSlotStatus(payload: {
  lotId: string;
  slotId: string;
  slotCode: string;
  status: string;
  sensorOccupied: boolean;
  lastSensorAt: string;
}) {
  if (!io) return;
  io.to(`lot:${payload.lotId}`).emit('slot:status', payload);
  io.to('admin').emit('admin:slot-updated', payload);
}

export function emitUserNotification(userId: string, notification: unknown) {
  if (!io) return;
  io.to(`user:${userId}`).emit('notification:new', notification);
}

export function emitBookingUpdate(userId: string, payload: { bookingId: string; lotId: string; status: string }) {
  if (!io) return;
  io.to(`user:${userId}`).emit('booking:updated', payload);
  io.to('admin').emit('admin:booking-updated', payload);
}
