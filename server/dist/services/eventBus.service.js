"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emitEvent = exports.initEventBus = exports.eventRetention = void 0;
const prisma_1 = require("../db/prisma");
let io;
class EventRetention {
    events = [];
    maxEvents = 100;
    add(event) {
        this.events.unshift(event);
        if (this.events.length > this.maxEvents) {
            this.events.pop();
        }
    }
    getRecent() {
        return this.events;
    }
}
exports.eventRetention = new EventRetention();
const initEventBus = (socketIo) => {
    io = socketIo;
};
exports.initEventBus = initEventBus;
const emitEvent = async (type, source, target, status, payload, durationMs) => {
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
    exports.eventRetention.add(socketPayload);
    // 2. Emit via socket.io
    if (io) {
        io.emit('system_event', socketPayload);
    }
    // 3. Save to DB AuditLog
    try {
        await prisma_1.prisma.auditLog.create({
            data: eventData
        });
    }
    catch (err) {
        console.error('Failed to save audit log:', err);
    }
};
exports.emitEvent = emitEvent;
