"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateStockRequestStatus = exports.getAllStockRequests = exports.getMyStockRequests = exports.createStockRequest = void 0;
const prisma_1 = require("../db/prisma");
const eventBus_service_1 = require("../services/eventBus.service");
const createStockRequest = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { title, author } = req.body;
        if (!title || !author) {
            return res.status(400).json({ error: 'Title and Author are required' });
        }
        const request = await prisma_1.prisma.stockRequest.create({
            data: {
                userId,
                title,
                author,
                status: 'PENDING'
            }
        });
        await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Student', 'StockRequest', 'SUCCESS', { action: 'create', title, author });
        res.status(201).json(request);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to create stock request' });
    }
};
exports.createStockRequest = createStockRequest;
const getMyStockRequests = async (req, res) => {
    try {
        const userId = req.user.userId;
        const requests = await prisma_1.prisma.stockRequest.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' }
        });
        res.json(requests);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch stock requests' });
    }
};
exports.getMyStockRequests = getMyStockRequests;
const getAllStockRequests = async (req, res) => {
    try {
        const requests = await prisma_1.prisma.stockRequest.findMany({
            include: {
                user: { select: { id: true, name: true, email: true, studentId: true } }
            },
            orderBy: { createdAt: 'desc' }
        });
        res.json(requests);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch stock requests' });
    }
};
exports.getAllStockRequests = getAllStockRequests;
const updateStockRequestStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        const validStatuses = ['PENDING', 'ACKNOWLEDGED', 'FULFILLED', 'DECLINED'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }
        const updated = await prisma_1.prisma.stockRequest.update({
            where: { id },
            data: { status }
        });
        // Notify the user about status change
        await prisma_1.prisma.notification.create({
            data: {
                userId: updated.userId,
                type: 'STOCK_REQUEST_UPDATE',
                title: 'Stock Request Update',
                message: `Your request for "${updated.title}" by ${updated.author} has been marked as ${status}.`,
                status: 'UNREAD'
            }
        });
        await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Librarian', 'StockRequest', 'SUCCESS', { action: 'updateStatus', status, id });
        res.json(updated);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update stock request status' });
    }
};
exports.updateStockRequestStatus = updateStockRequestStatus;
