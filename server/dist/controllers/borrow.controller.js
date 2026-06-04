"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearFine = exports.renewBorrow = exports.getAllBorrows = exports.getMyBorrows = exports.returnBook = exports.rejectBorrow = exports.approveBorrow = exports.requestBorrow = void 0;
const prisma_1 = require("../db/prisma");
const eventBus_service_1 = require("../services/eventBus.service");
const requestBorrow = async (req, res) => {
    try {
        const { bookCopyId } = req.body;
        const userId = req.user.userId;
        const borrow = await prisma_1.prisma.$transaction(async (tx) => {
            const copy = await tx.bookCopy.findUnique({ where: { id: bookCopyId } });
            if (!copy || copy.status !== 'AVAILABLE') {
                throw new Error('Book copy is not available');
            }
            // Reserve the copy immediately to prevent race conditions
            await tx.bookCopy.update({
                where: { id: bookCopyId },
                data: { status: 'MAINTENANCE' }
            });
            const newBorrow = await tx.borrow.create({
                data: {
                    userId,
                    bookCopyId,
                    status: 'PENDING',
                }
            });
            return newBorrow;
        });
        await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Student', 'Borrow', 'SUCCESS', { borrowId: borrow.id, action: 'requestBorrow' });
        res.status(201).json(borrow);
    }
    catch (error) {
        res.status(400).json({ error: error.message });
    }
};
exports.requestBorrow = requestBorrow;
const approveBorrow = async (req, res) => {
    try {
        const { id } = req.params;
        const borrow = await prisma_1.prisma.$transaction(async (tx) => {
            const b = await tx.borrow.findUnique({ where: { id }, include: { bookCopy: true } });
            if (!b)
                throw new Error('Borrow not found');
            if (b.status !== 'PENDING')
                throw new Error('Borrow is not pending');
            const updatedBorrow = await tx.borrow.update({
                where: { id },
                data: {
                    status: 'ACTIVE',
                    approvedAt: new Date(),
                    borrowedAt: new Date(),
                    dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
                }
            });
            await tx.bookCopy.update({
                where: { id: b.bookCopyId },
                data: { status: 'BORROWED' }
            });
            await tx.notification.create({
                data: {
                    userId: b.userId,
                    type: 'BORROW_APPROVED',
                    title: 'Borrow Approved',
                    message: `Your request for copy ${b.bookCopy.copyNumber} has been approved.`,
                    status: 'UNREAD'
                }
            });
            return updatedBorrow;
        });
        await (0, eventBus_service_1.emitEvent)('BOOK_BORROWED', 'Librarian', 'Borrow', 'SUCCESS', { borrowId: borrow.id });
        res.json(borrow);
    }
    catch (error) {
        res.status(400).json({ error: error.message });
    }
};
exports.approveBorrow = approveBorrow;
const rejectBorrow = async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const borrow = await prisma_1.prisma.$transaction(async (tx) => {
            const b = await tx.borrow.findUnique({ where: { id }, include: { bookCopy: true } });
            if (!b)
                throw new Error('Borrow not found');
            if (b.status !== 'PENDING')
                throw new Error('Borrow is not pending');
            const updatedBorrow = await tx.borrow.update({
                where: { id },
                data: {
                    status: 'REJECTED',
                    rejectionReason: reason || null
                }
            });
            // Release the reserved copy
            await tx.bookCopy.update({
                where: { id: b.bookCopyId },
                data: { status: 'AVAILABLE' }
            });
            await tx.notification.create({
                data: {
                    userId: b.userId,
                    type: 'BORROW_REJECTED',
                    title: 'Borrow Rejected',
                    message: `Your request for copy ${b.bookCopy.copyNumber} has been rejected. Reason: ${reason || 'None specified'}`,
                    status: 'UNREAD'
                }
            });
            return updatedBorrow;
        });
        await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Librarian', 'Borrow', 'SUCCESS', { borrowId: borrow.id, action: 'rejectBorrow', reason });
        res.json(borrow);
    }
    catch (error) {
        res.status(400).json({ error: error.message });
    }
};
exports.rejectBorrow = rejectBorrow;
const returnBook = async (req, res) => {
    try {
        const { id } = req.params;
        const borrow = await prisma_1.prisma.$transaction(async (tx) => {
            const b = await tx.borrow.findUnique({ where: { id }, include: { bookCopy: true } });
            if (!b)
                throw new Error('Borrow not found');
            if (b.status !== 'ACTIVE' && b.status !== 'OVERDUE')
                throw new Error('Book is not currently borrowed');
            const updatedBorrow = await tx.borrow.update({
                where: { id },
                data: {
                    status: 'RETURNED',
                    returnedAt: new Date()
                }
            });
            await tx.bookCopy.update({
                where: { id: b.bookCopyId },
                data: { status: 'AVAILABLE' }
            });
            await tx.notification.create({
                data: {
                    userId: b.userId,
                    type: 'SYSTEM',
                    title: 'Book Returned',
                    message: `Copy ${b.bookCopy.copyNumber} has been returned successfully.`,
                    status: 'UNREAD'
                }
            });
            return updatedBorrow;
        });
        await (0, eventBus_service_1.emitEvent)('BOOK_RETURNED', 'Librarian', 'Borrow', 'SUCCESS', { borrowId: borrow.id });
        res.json(borrow);
    }
    catch (error) {
        res.status(400).json({ error: error.message });
    }
};
exports.returnBook = returnBook;
const getMyBorrows = async (req, res) => {
    try {
        const userId = req.user.userId;
        const borrows = await prisma_1.prisma.borrow.findMany({
            where: { userId },
            include: { bookCopy: { include: { book: true } } },
            orderBy: { createdAt: 'desc' }
        });
        res.json(borrows);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch borrows' });
    }
};
exports.getMyBorrows = getMyBorrows;
const getAllBorrows = async (req, res) => {
    try {
        const borrows = await prisma_1.prisma.borrow.findMany({
            include: {
                user: { select: { id: true, name: true, email: true, studentId: true } },
                bookCopy: { include: { book: true } }
            },
            orderBy: { createdAt: 'desc' }
        });
        res.json(borrows);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch borrows' });
    }
};
exports.getAllBorrows = getAllBorrows;
const renewBorrow = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.userId;
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            const borrow = await tx.borrow.findUnique({
                where: { id },
                include: { bookCopy: { include: { book: true } } }
            });
            if (!borrow)
                throw new Error('Borrow record not found');
            if (borrow.userId !== userId)
                throw new Error('Unauthorized');
            if (borrow.status !== 'ACTIVE' && borrow.status !== 'OVERDUE') {
                throw new Error('Book is not currently checked out');
            }
            const settings = await tx.librarySettings.findFirst() || {
                renewalLimits: 2,
                borrowDuration: 14
            };
            if (borrow.renewalCount >= settings.renewalLimits) {
                throw new Error(`Renewal limit of ${settings.renewalLimits} reached`);
            }
            // Check if another student has a pending borrow request for copies of this book
            const bookId = borrow.bookCopy.bookId;
            const pendingRequest = await tx.borrow.findFirst({
                where: {
                    status: 'PENDING',
                    bookCopy: { bookId }
                }
            });
            if (pendingRequest) {
                throw new Error('Cannot renew: this book has a pending request from another member.');
            }
            const newDueDate = new Date((borrow.dueDate || new Date()).getTime() + settings.borrowDuration * 24 * 60 * 60 * 1000);
            const updated = await tx.borrow.update({
                where: { id },
                data: {
                    renewalCount: borrow.renewalCount + 1,
                    dueDate: newDueDate,
                    status: 'ACTIVE' // reset to active if it was overdue
                }
            });
            return updated;
        });
        await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Student', 'Borrow', 'SUCCESS', { action: 'renew', borrowId: id });
        res.json(result);
    }
    catch (error) {
        res.status(400).json({ error: error.message });
    }
};
exports.renewBorrow = renewBorrow;
const clearFine = async (req, res) => {
    try {
        const { id } = req.params;
        const borrow = await prisma_1.prisma.$transaction(async (tx) => {
            const b = await tx.borrow.findUnique({ where: { id } });
            if (!b)
                throw new Error('Borrow record not found');
            if (b.fineAmount <= 0)
                throw new Error('No fine outstanding on this record');
            const updated = await tx.borrow.update({
                where: { id },
                data: {
                    fineAmount: 0
                }
            });
            await tx.finePayment.create({
                data: {
                    borrowId: id,
                    amount: b.fineAmount,
                    status: 'PAID',
                    paidAt: new Date()
                }
            });
            await tx.notification.create({
                data: {
                    userId: b.userId,
                    type: 'SYSTEM',
                    title: 'Fine Cleared',
                    message: `Your outstanding fine of PKR ${b.fineAmount.toFixed(2)} has been cleared by the librarian.`,
                    status: 'UNREAD'
                }
            });
            return updated;
        });
        await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Librarian', 'Borrow', 'SUCCESS', { action: 'clearFine', borrowId: id });
        res.json(borrow);
    }
    catch (error) {
        res.status(400).json({ error: error.message });
    }
};
exports.clearFine = clearFine;
