import { Router } from 'express';
import { createStockRequest, getMyStockRequests, getAllStockRequests, updateStockRequestStatus } from '../controllers/stockRequest.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';
import { Permission } from '@smart-library/shared';

const router = Router();

router.post('/', authenticate, requirePermission(Permission.BORROW_CREATE), createStockRequest);
router.get('/my', authenticate, requirePermission(Permission.BORROW_CREATE), getMyStockRequests);
router.get('/all', authenticate, requirePermission(Permission.BORROW_APPROVE), getAllStockRequests);
router.put('/:id', authenticate, requirePermission(Permission.BORROW_APPROVE), updateStockRequestStatus);

export default router;
