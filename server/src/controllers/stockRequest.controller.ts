import { Response } from 'express';
import { prisma } from '../db/prisma';
import { AuthRequest } from '../middlewares/auth.middleware';
import { emitEvent } from '../services/eventBus.service';

export const createStockRequest = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const { title, author } = req.body;

    if (!title || !author) {
      return res.status(400).json({ error: 'Title and Author are required' });
    }

    const request = await prisma.stockRequest.create({
      data: {
        userId,
        title,
        author,
        status: 'PENDING'
      }
    });

    await emitEvent('DB_UPDATE', 'Student', 'StockRequest', 'SUCCESS', { action: 'create', title, author });
    res.status(201).json(request);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to create stock request' });
  }
};

export const getMyStockRequests = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const requests = await prisma.stockRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
    res.json(requests);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch stock requests' });
  }
};

export const getAllStockRequests = async (req: AuthRequest, res: Response) => {
  try {
    const requests = await prisma.stockRequest.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, studentId: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(requests);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch stock requests' });
  }
};

export const updateStockRequestStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['PENDING', 'ACKNOWLEDGED', 'FULFILLED', 'DECLINED'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const updated = await prisma.stockRequest.update({
      where: { id },
      data: { status }
    });

    // Notify the user about status change
    await prisma.notification.create({
      data: {
        userId: updated.userId,
        type: 'STOCK_REQUEST_UPDATE',
        title: 'Stock Request Update',
        message: `Your request for "${updated.title}" by ${updated.author} has been marked as ${status}.`,
        status: 'UNREAD'
      }
    });

    await emitEvent('DB_UPDATE', 'Librarian', 'StockRequest', 'SUCCESS', { action: 'updateStatus', status, id });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to update stock request status' });
  }
};
