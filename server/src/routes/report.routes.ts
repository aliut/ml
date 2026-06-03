import { Router } from 'express';
import { getDashboardStats, getBorrowTrends } from '../controllers/report.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';
import { Permission } from '@smart-library/shared';

const router = Router();

router.get('/stats', authenticate, requirePermission(Permission.USER_MANAGE), getDashboardStats);
router.get('/trends', authenticate, requirePermission(Permission.USER_MANAGE), getBorrowTrends);

export default router;
