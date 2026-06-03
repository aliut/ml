import cron from 'node-cron';
import { prisma } from '../db/prisma';
import { emitEvent } from './eventBus.service';

export const initScheduler = () => {
  // Run everyday at midnight
  cron.schedule('0 0 * * *', async () => {
    console.log('Running daily overdue borrow check...');
    try {
      const overdues = await prisma.borrow.findMany({
        where: {
          status: 'ACTIVE',
          dueDate: { lt: new Date() },
        },
        include: { user: true, bookCopy: true }
      });

      for (const borrow of overdues) {
        // Single atomic update for status and fine
        await prisma.borrow.update({
          where: { id: borrow.id },
          data: {
            status: 'OVERDUE',
            fineAmount: 5.00
          }
        });

        // Create notification
        await prisma.notification.create({
          data: {
            userId: borrow.userId,
            type: 'OVERDUE',
            title: 'Book Overdue',
            message: `Your copy of book ${borrow.bookCopy.copyNumber} is overdue! A fine has been applied.`,
            status: 'UNREAD'
          }
        });

        await emitEvent('SYSTEM_TASK', 'Scheduler', 'Borrow', 'SUCCESS', { action: 'markOverdue', borrowId: borrow.id });
      }
    } catch (error) {
      console.error('Scheduler error:', error);
      await emitEvent('SYSTEM_TASK', 'Scheduler', 'Borrow', 'ERROR', { error: String(error) });
    }
  });

  console.log('Scheduler initialized.');
};
