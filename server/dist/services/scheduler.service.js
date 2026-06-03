"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initScheduler = void 0;
const node_cron_1 = __importDefault(require("node-cron"));
const prisma_1 = require("../db/prisma");
const eventBus_service_1 = require("./eventBus.service");
const initScheduler = () => {
    // Run everyday at midnight
    node_cron_1.default.schedule('0 0 * * *', async () => {
        console.log('Running daily overdue borrow check...');
        try {
            const overdues = await prisma_1.prisma.borrow.findMany({
                where: {
                    status: 'ACTIVE',
                    dueDate: { lt: new Date() },
                },
                include: { user: true, bookCopy: true }
            });
            for (const borrow of overdues) {
                // Single atomic update for status and fine
                await prisma_1.prisma.borrow.update({
                    where: { id: borrow.id },
                    data: {
                        status: 'OVERDUE',
                        fineAmount: 5.00
                    }
                });
                // Create notification
                await prisma_1.prisma.notification.create({
                    data: {
                        userId: borrow.userId,
                        type: 'OVERDUE',
                        title: 'Book Overdue',
                        message: `Your copy of book ${borrow.bookCopy.copyNumber} is overdue! A fine has been applied.`,
                        status: 'UNREAD'
                    }
                });
                await (0, eventBus_service_1.emitEvent)('SYSTEM_TASK', 'Scheduler', 'Borrow', 'SUCCESS', { action: 'markOverdue', borrowId: borrow.id });
            }
        }
        catch (error) {
            console.error('Scheduler error:', error);
            await (0, eventBus_service_1.emitEvent)('SYSTEM_TASK', 'Scheduler', 'Borrow', 'ERROR', { error: String(error) });
        }
    });
    console.log('Scheduler initialized.');
};
exports.initScheduler = initScheduler;
