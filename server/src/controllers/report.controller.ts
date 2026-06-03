import { Response } from 'express';
import { prisma } from '../db/prisma';
import { AuthRequest } from '../middlewares/auth.middleware';

export const getDashboardStats = async (_req: AuthRequest, res: Response) => {
  try {
    const totalBooks = await prisma.book.count({ where: { deletedAt: null } });
    const activeBorrows = await prisma.borrow.count({ where: { status: 'ACTIVE' } });
    const overdueBorrows = await prisma.borrow.count({ where: { status: 'OVERDUE' } });
    const totalStudents = await prisma.user.count({ where: { role: 'STUDENT' } });
    const pendingRequests = await prisma.borrow.count({ where: { status: 'PENDING' } });

    res.json({
      totalBooks,
      activeBorrows,
      overdueBorrows,
      totalStudents,
      pendingRequests
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
};

export const getBorrowTrends = async (_req: AuthRequest, res: Response) => {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentBorrows = await prisma.borrow.findMany({
      where: {
        createdAt: { gte: sevenDaysAgo }
      },
      select: { createdAt: true }
    });

    // Group by day
    const trends = recentBorrows.reduce((acc: Record<string, number>, curr) => {
      const date = curr.createdAt.toISOString().split('T')[0];
      acc[date] = (acc[date] || 0) + 1;
      return acc;
    }, {});

    res.json(trends);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch trends' });
  }
};
