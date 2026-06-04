import { Server } from 'socket.io';
import { prisma } from '../db/prisma';

let io: Server;

class EventRetention {
  private events: any[] = [];
  private maxEvents = 100;

  add(event: any) {
    this.events.unshift(event);
    if (this.events.length > this.maxEvents) {
      this.events.pop();
    }
  }

  getRecent() {
    return this.events;
  }
}

import { registerQueryHook } from '../db/prisma';

export const eventRetention = new EventRetention();

export const initEventBus = (socketIo: Server) => {
  io = socketIo;

  // Register Prisma query telemetry hook
  registerQueryHook((model, action, durationMs) => {
    emitEvent(
      'DB_QUERY',
      'Backend Server',
      'Database',
      'SUCCESS',
      { model, action },
      durationMs
    ).catch(() => {});
  });
};

export const emitEvent = async (
  type: string,
  source: string,
  target: string,
  status: string,
  payload?: Record<string, unknown>,
  durationMs?: number
) => {
  const timestamp = new Date();
  
  const eventData = {
    eventType: type,
    source,
    target,
    status,
    payload: payload ? JSON.stringify(payload) : null,
    durationMs,
  };
  
  const socketPayload = {
    ...eventData,
    payload,
    timestamp
  };

  // 1. In-memory retention
  eventRetention.add(socketPayload);

  // 2. Emit via socket.io
  if (io) {
    io.emit('system_event', socketPayload);
  }

  // 3. Save to DB AuditLog
  try {
    await prisma.auditLog.create({
      data: eventData
    });
  } catch (err) {
    console.error('Failed to save audit log:', err);
  }
};
