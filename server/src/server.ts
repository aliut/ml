import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { createServer } from 'http';
import { Server } from 'socket.io';
import authRoutes from './routes/auth.routes';
import bookRoutes from './routes/book.routes';
import borrowRoutes from './routes/borrow.routes';
import notificationRoutes from './routes/notification.routes';
import aiRoutes from './routes/ai.routes';
import reportRoutes from './routes/report.routes';
import settingsRoutes from './routes/settings.routes';
import wishlistRoutes from './routes/wishlist.routes';
import stockRequestRoutes from './routes/stockRequest.routes';

import { initEventBus, eventRetention } from './services/eventBus.service';
import { initScheduler } from './services/scheduler.service';
import { prisma } from './db/prisma';

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: ["http://localhost:5173", "http://127.0.0.1:5173", "*"],
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Initialize EventBus
initEventBus(io);

// Initialize Scheduler
initScheduler();

app.use(cors());
app.use(helmet());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/borrows', borrowRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/wishlists', wishlistRoutes);
app.use('/api/stock-requests', stockRequestRoutes);
app.use('/uploads', express.static(path.join(__dirname, '..', 'public', 'uploads')));

app.get('/api/events/recent', async (_req, res) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: 50
    });
    const formattedLogs = logs.map(log => ({
      ...log,
      payload: log.payload ? JSON.parse(log.payload) : null
    }));
    res.json(formattedLogs);
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve event logs' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    server: "online",
    database: "connected",
    aiProvider: process.env.AI_PROVIDER || "LMStudio",
    uptime: process.uptime(),
    activeUsers: 0
  });
});

const PORT = process.env.PORT || 3000;

httpServer.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);
  
  // Auto-initialize or bump LMStudio aiMaxTokens to 4000 to prevent reasoning-heavy models truncation
  try {
    const settings = await prisma.librarySettings.findFirst();
    if (settings) {
      if (settings.aiMaxTokens < 4000) {
        await prisma.librarySettings.update({
          where: { id: settings.id },
          data: { aiMaxTokens: 4000 }
        });
        console.log('Successfully upgraded default aiMaxTokens in database to 4000 for local LLMs.');
      }
    }
  } catch (err) {
    console.error('Failed to auto-update settings in DB on startup:', err);
  }
});
