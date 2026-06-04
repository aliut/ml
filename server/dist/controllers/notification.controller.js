"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearNotifications = exports.markAsRead = exports.getMyNotifications = void 0;
const prisma_1 = require("../db/prisma");
const getMyNotifications = async (req, res) => {
    try {
        const userId = req.user.userId;
        const notifications = await prisma_1.prisma.notification.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        res.json(notifications);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch notifications' });
    }
};
exports.getMyNotifications = getMyNotifications;
const markAsRead = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { id } = req.params;
        await prisma_1.prisma.notification.updateMany({
            where: { id, userId },
            data: { status: 'READ' }
        });
        res.json({ message: 'Marked as read' });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update notification' });
    }
};
exports.markAsRead = markAsRead;
const clearNotifications = async (req, res) => {
    try {
        const userId = req.user.userId;
        await prisma_1.prisma.notification.deleteMany({
            where: { userId }
        });
        res.json({ message: 'All notifications cleared' });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to clear notifications' });
    }
};
exports.clearNotifications = clearNotifications;
