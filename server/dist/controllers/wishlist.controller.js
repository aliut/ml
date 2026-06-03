"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeFromWishlist = exports.addToWishlist = exports.getMyWishlist = void 0;
const prisma_1 = require("../db/prisma");
const eventBus_service_1 = require("../services/eventBus.service");
const getMyWishlist = async (req, res) => {
    try {
        const userId = req.user.userId;
        const wishlist = await prisma_1.prisma.wishlist.findMany({
            where: { userId },
            include: {
                book: {
                    include: {
                        copies: true
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        });
        res.json(wishlist);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch wishlist' });
    }
};
exports.getMyWishlist = getMyWishlist;
const addToWishlist = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { bookId } = req.body;
        const existing = await prisma_1.prisma.wishlist.findUnique({
            where: {
                userId_bookId: { userId, bookId }
            }
        });
        if (existing) {
            return res.status(400).json({ error: 'Book is already in wishlist' });
        }
        const item = await prisma_1.prisma.wishlist.create({
            data: {
                userId,
                bookId
            },
            include: {
                book: true
            }
        });
        await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Student', 'Wishlist', 'SUCCESS', { action: 'add', bookId });
        res.status(201).json(item);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to add to wishlist' });
    }
};
exports.addToWishlist = addToWishlist;
const removeFromWishlist = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { id } = req.params; // Wishlist entry CUID, or bookId? Let's check both possibilities!
        // We try to find by ID first, and fallback to bookId
        let item = await prisma_1.prisma.wishlist.findUnique({ where: { id } });
        if (!item) {
            // Try to find by userId and bookId (id in param might be bookId)
            item = await prisma_1.prisma.wishlist.findUnique({
                where: {
                    userId_bookId: { userId, bookId: id }
                }
            });
        }
        if (!item || item.userId !== userId) {
            return res.status(404).json({ error: 'Wishlist item not found' });
        }
        await prisma_1.prisma.wishlist.delete({
            where: { id: item.id }
        });
        await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Student', 'Wishlist', 'SUCCESS', { action: 'remove', bookId: item.bookId });
        res.json({ message: 'Removed from wishlist' });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to remove from wishlist' });
    }
};
exports.removeFromWishlist = removeFromWishlist;
