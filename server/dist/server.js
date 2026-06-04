"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const dotenv_1 = __importDefault(require("dotenv"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const http_1 = require("http");
const socket_io_1 = require("socket.io");
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const book_routes_1 = __importDefault(require("./routes/book.routes"));
const borrow_routes_1 = __importDefault(require("./routes/borrow.routes"));
const notification_routes_1 = __importDefault(require("./routes/notification.routes"));
const ai_routes_1 = __importDefault(require("./routes/ai.routes"));
const report_routes_1 = __importDefault(require("./routes/report.routes"));
const settings_routes_1 = __importDefault(require("./routes/settings.routes"));
const wishlist_routes_1 = __importDefault(require("./routes/wishlist.routes"));
const stockRequest_routes_1 = __importDefault(require("./routes/stockRequest.routes"));
const eventBus_service_1 = require("./services/eventBus.service");
const scheduler_service_1 = require("./services/scheduler.service");
const prisma_1 = require("./db/prisma");
dotenv_1.default.config({ path: path_1.default.join(__dirname, '..', '.env') });
const app = (0, express_1.default)();
const httpServer = (0, http_1.createServer)(app);
const io = new socket_io_1.Server(httpServer, {
    cors: {
        origin: ["http://localhost:5173", "http://127.0.0.1:5173", "*"],
        methods: ["GET", "POST"],
        credentials: true
    }
});
// Ensure uploads directory exists
const uploadsDir = path_1.default.join(__dirname, '..', 'public', 'uploads');
if (!fs_1.default.existsSync(uploadsDir)) {
    fs_1.default.mkdirSync(uploadsDir, { recursive: true });
}
// Initialize EventBus
(0, eventBus_service_1.initEventBus)(io);
// Initialize Scheduler
(0, scheduler_service_1.initScheduler)();
app.use((0, cors_1.default)());
app.use((0, helmet_1.default)());
app.use(express_1.default.json());
app.use('/api/auth', auth_routes_1.default);
app.use('/api/books', book_routes_1.default);
app.use('/api/borrows', borrow_routes_1.default);
app.use('/api/notifications', notification_routes_1.default);
app.use('/api/ai', ai_routes_1.default);
app.use('/api/reports', report_routes_1.default);
app.use('/api/settings', settings_routes_1.default);
app.use('/api/wishlists', wishlist_routes_1.default);
app.use('/api/stock-requests', stockRequest_routes_1.default);
app.use('/uploads', express_1.default.static(path_1.default.join(__dirname, '..', 'public', 'uploads')));
app.get('/api/events/recent', async (_req, res) => {
    try {
        const logs = await prisma_1.prisma.auditLog.findMany({
            orderBy: { timestamp: 'desc' },
            take: 50
        });
        const formattedLogs = logs.map(log => ({
            ...log,
            payload: log.payload ? JSON.parse(log.payload) : null
        }));
        res.json(formattedLogs);
    }
    catch (error) {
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
        const settings = await prisma_1.prisma.librarySettings.findFirst();
        if (settings) {
            if (settings.aiMaxTokens < 4000) {
                await prisma_1.prisma.librarySettings.update({
                    where: { id: settings.id },
                    data: { aiMaxTokens: 4000 }
                });
                console.log('Successfully upgraded default aiMaxTokens in database to 4000 for local LLMs.');
            }
        }
    }
    catch (err) {
        console.error('Failed to auto-update settings in DB on startup:', err);
    }
});
