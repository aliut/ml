"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.executeAIAction = void 0;
const prisma_1 = require("../db/prisma");
const eventBus_service_1 = require("./eventBus.service");
const executeAIAction = async (conversationId, userId, messageContent) => {
    // Regex to find: [ACTION: ACTION_TYPE { "payload": "value" }]
    const actionRegex = /\[ACTION:\s*([A-Z_]+)\s*(\{[\s\S]*?\})\s*\]/i;
    const match = messageContent.match(actionRegex);
    if (!match)
        return null;
    const fullTag = match[0];
    const actionType = match[1].toUpperCase();
    const payloadStr = match[2];
    let payload = {};
    try {
        payload = JSON.parse(payloadStr);
    }
    catch (err) {
        console.error('Failed to parse AI action payload:', err);
        return null;
    }
    // Create PENDING AIAction record in DB
    const aiActionRecord = await prisma_1.prisma.aIAction.create({
        data: {
            conversationId,
            actionType,
            payload: payloadStr,
            status: 'PENDING',
        }
    });
    await (0, eventBus_service_1.emitEvent)('AI_ACTION', 'AI Provider', 'Action Executor', 'PENDING', {
        actionType,
        payload,
        actionId: aiActionRecord.id
    });
    let status = 'FAILED';
    let errorMsg = '';
    let cleanMessageText = messageContent.replace(fullTag, '').trim();
    let confirmationText = '';
    try {
        const settings = await prisma_1.prisma.librarySettings.findFirst() || {
            maxBooks: 5,
            borrowDuration: 14,
            renewalLimits: 2
        };
        if (actionType === 'BORROW') {
            const { bookId } = payload;
            if (!bookId)
                throw new Error('Book ID is missing in action payload');
            // Check current borrow counts
            const activeCount = await prisma_1.prisma.borrow.count({
                where: {
                    userId,
                    status: { in: ['ACTIVE', 'OVERDUE', 'PENDING'] }
                }
            });
            if (activeCount >= settings.maxBooks) {
                throw new Error(`You have reached your maximum borrowing limit of ${settings.maxBooks} books.`);
            }
            // Check for overdue books first
            const overdueCount = await prisma_1.prisma.borrow.count({
                where: {
                    userId,
                    status: 'OVERDUE'
                }
            });
            if (overdueCount > 0) {
                throw new Error('You have overdue books that must be returned before borrowing new ones.');
            }
            // Execute borrowing inside a transaction
            const borrow = await prisma_1.prisma.$transaction(async (tx) => {
                // Find available copy
                const copy = await tx.bookCopy.findFirst({
                    where: { bookId, status: 'AVAILABLE' }
                });
                if (!copy) {
                    throw new Error('No physical copies of this book are currently available.');
                }
                // Reserve it immediately
                await tx.bookCopy.update({
                    where: { id: copy.id },
                    data: { status: 'MAINTENANCE' }
                });
                // Create the borrow request
                const newBorrow = await tx.borrow.create({
                    data: {
                        userId,
                        bookCopyId: copy.id,
                        status: 'PENDING',
                    },
                    include: {
                        bookCopy: {
                            include: { book: true }
                        }
                    }
                });
                return newBorrow;
            });
            status = 'EXECUTED';
            confirmationText = `\n\n*(System Action: A borrow request for "${borrow.bookCopy.book.title}" (Copy: ${borrow.bookCopy.copyNumber}) has been submitted for librarian approval.)*`;
            await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Action Executor', 'Database', 'SUCCESS', {
                action: 'requestBorrow',
                borrowId: borrow.id
            });
        }
        else if (actionType === 'RENEW') {
            const { borrowId } = payload;
            if (!borrowId)
                throw new Error('Borrow ID is missing in action payload');
            // Execute renewal transaction
            const updatedBorrow = await prisma_1.prisma.$transaction(async (tx) => {
                const borrow = await tx.borrow.findUnique({
                    where: { id: borrowId },
                    include: { bookCopy: { include: { book: true } } }
                });
                if (!borrow)
                    throw new Error('Borrow record not found.');
                if (borrow.status !== 'ACTIVE' && borrow.status !== 'OVERDUE') {
                    throw new Error('Book is not currently borrowed.');
                }
                if (borrow.renewalCount >= settings.renewalLimits) {
                    throw new Error(`This book has already been renewed the maximum of ${settings.renewalLimits} times.`);
                }
                // Check if there are other pending requests for copies of this book
                const bookId = borrow.bookCopy.bookId;
                const pendingRequest = await tx.borrow.findFirst({
                    where: {
                        status: 'PENDING',
                        bookCopy: { bookId }
                    }
                });
                if (pendingRequest) {
                    throw new Error('This book cannot be renewed because another student has a pending request for it.');
                }
                // Update borrow dates
                const newDueDate = new Date((borrow.dueDate || new Date()).getTime() + settings.borrowDuration * 24 * 60 * 60 * 1000);
                return await tx.borrow.update({
                    where: { id: borrowId },
                    data: {
                        renewalCount: borrow.renewalCount + 1,
                        dueDate: newDueDate,
                        status: 'ACTIVE' // Reset status from Overdue if it was overdue
                    },
                    include: {
                        bookCopy: { include: { book: true } }
                    }
                });
            });
            status = 'EXECUTED';
            confirmationText = `\n\n*(System Action: Successfully renewed "${updatedBorrow.bookCopy.book.title}". New due date: ${updatedBorrow.dueDate?.toLocaleDateString()}.)*`;
            await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Action Executor', 'Database', 'SUCCESS', {
                action: 'renewBook',
                borrowId
            });
        }
        else if (actionType === 'STOCK_REQUEST') {
            const { title, author } = payload;
            if (!title || !author)
                throw new Error('Title and Author are required for stock request.');
            const request = await prisma_1.prisma.stockRequest.create({
                data: {
                    userId,
                    title,
                    author,
                    status: 'PENDING'
                }
            });
            status = 'EXECUTED';
            confirmationText = `\n\n*(System Action: A stock request for "${title}" by ${author} has been submitted.)*`;
            await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Action Executor', 'Database', 'SUCCESS', {
                action: 'createStockRequest',
                requestId: request.id
            });
        }
        else {
            throw new Error(`Unsupported action type: ${actionType}`);
        }
        // Update AIAction status to EXECUTED
        await prisma_1.prisma.aIAction.update({
            where: { id: aiActionRecord.id },
            data: {
                status: 'EXECUTED',
                executedAt: new Date()
            }
        });
        await (0, eventBus_service_1.emitEvent)('AI_ACTION', 'Action Executor', 'Student Client', 'SUCCESS', {
            actionType,
            status: 'EXECUTED'
        });
    }
    catch (err) {
        status = 'FAILED';
        errorMsg = err.message;
        confirmationText = `\n\n*(System Action Failed: ${err.message})*`;
        await prisma_1.prisma.aIAction.update({
            where: { id: aiActionRecord.id },
            data: { status: 'FAILED' }
        });
        await (0, eventBus_service_1.emitEvent)('AI_ACTION', 'Action Executor', 'Student Client', 'ERROR', {
            actionType,
            status: 'FAILED',
            error: err.message
        });
    }
    return {
        actionType,
        payload,
        status,
        error: errorMsg || undefined,
        messageText: cleanMessageText + confirmationText
    };
};
exports.executeAIAction = executeAIAction;
