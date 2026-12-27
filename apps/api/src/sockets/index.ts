import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { z } from 'zod';
import { SOCKET_EVENTS } from '@ipovista/config';
import { env } from '../config/env.js';

let io: Server | null = null;

const gmpEventSchema = z.object({
  ipoSlug: z.string().min(1).max(120),
  value: z.number().nullable(),
  sourceName: z.string().min(1).max(120),
  observedAt: z.string().datetime(),
});

const subscriptionEventSchema = z.object({
  ipoSlug: z.string().min(1).max(120),
  total: z.number().min(0).nullable(),
  recordedAt: z.string().datetime(),
  sourceName: z.string().min(1).max(120),
});

/**
 * Socket.IO real-time layer.
 * Only broadcasts validated backend updates — NEVER generates synthetic live ticks.
 */
export function initializeSocketServer(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    },
    pingTimeout: 20_000,
    pingInterval: 25_000,
  });

  io.on('connection', (socket) => {
    socket.on(SOCKET_EVENTS.CLIENT_JOIN_IPO, (slug: unknown) => {
      if (typeof slug === 'string' && slug.length > 0 && slug.length <= 120) {
        void socket.join(`ipo:${slug}`);
      }
    });

    socket.on(SOCKET_EVENTS.CLIENT_LEAVE_IPO, (slug: unknown) => {
      if (typeof slug === 'string' && slug.length > 0 && slug.length <= 120) {
        void socket.leave(`ipo:${slug}`);
      }
    });

    socket.on(SOCKET_EVENTS.CLIENT_JOIN_USER, (userId: unknown) => {
      if (typeof userId === 'string' && userId.length > 0 && userId.length <= 120) {
        void socket.join(`user:${userId}`);
      }
    });
  });

  return io;
}

export function emitGmpObservationUpdated(payload: z.infer<typeof gmpEventSchema>): boolean {
  if (!io || !env.GMP_MODULE_ENABLED) return false;
  const parsed = gmpEventSchema.safeParse(payload);
  if (!parsed.success) return false;
  io.to(`ipo:${parsed.data.ipoSlug}`).emit(SOCKET_EVENTS.GMP_OBSERVATION_UPDATED, parsed.data);
  return true;
}

export function emitSubscriptionSnapshotUpdated(payload: z.infer<typeof subscriptionEventSchema>): boolean {
  if (!io) return false;
  const parsed = subscriptionEventSchema.safeParse(payload);
  if (!parsed.success) return false;
  io.to(`ipo:${parsed.data.ipoSlug}`).emit(SOCKET_EVENTS.SUBSCRIPTION_SNAPSHOT_UPDATED, parsed.data);
  return true;
}

export function getSocketServer(): Server | null {
  return io;
}
