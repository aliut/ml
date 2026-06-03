"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBorrowTrends = exports.getDashboardStats = void 0;
const prisma_1 = require("../db/prisma");
const getDashboardStats = async (_req, res) => {
    try {
        const totalBooks = await prisma_1.prisma.book.count({ where: { deletedAt: null } });
        const activeBorrows = await prisma_1.prisma.borrow.count({ where: { status: 'ACTIVE' } });
        const overdueBorrows = await prisma_1.prisma.borrow.count({ where: { status: 'OVERDUE' } });
        const totalStudents = await prisma_1.prisma.user.count({ where: { role: 'STUDENT' } });
        const pendingRequests = await prisma_1.prisma.borrow.count({ where: { status: 'PENDING' } });
        res.json({
            totalBooks,
            activeBorrows,
            overdueBorrows,
            totalStudents,
            pendingRequests
        });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch dashboard stats' });
    }
};
exports.getDashboardStats = getDashboardStats;
const getBorrowTrends = async (_req, res) => {
    try {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const recentBorrows = await prisma_1.prisma.borrow.findMany({
            where: {
                createdAt: { gte: sevenDaysAgo }
            },
            select: { createdAt: true }
        });
        // Group by day
        const trends = recentBorrows.reduce((acc, curr) => {
            const date = curr.createdAt.toISOString().split('T')[0];
            acc[date] = (acc[date] || 0) + 1;
            return acc;
        }, {});
        res.json(trends);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch trends' });
    }
};
exports.getBorrowTrends = getBorrowTrends;
