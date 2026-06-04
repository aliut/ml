import { Router } from 'express';
import { requestBorrow, approveBorrow, rejectBorrow, returnBook, getMyBorrows, getAllBorrows, renewBorrow, clearFine } from '../controllers/borrow.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';
import { Permission } from '@smart-library/shared';

const router = Router();

router.post('/request', authenticate, requirePermission(Permission.BOOK_CREATE || Permission.BORROW_CREATE), requestBorrow);
router.post('/:id/approve', authenticate, requirePermission(Permission.BORROW_APPROVE), approveBorrow);
router.post('/:id/reject', authenticate, requirePermission(Permission.BORROW_REJECT), rejectBorrow);
router.post('/:id/return', authenticate, requirePermission(Permission.BORROW_APPROVE), returnBook);
router.post('/:id/renew', authenticate, requirePermission(Permission.BORROW_CREATE), renewBorrow);
router.post('/:id/clear-fine', authenticate, requirePermission(Permission.BORROW_APPROVE), clearFine);
router.get('/my', authenticate, requirePermission(Permission.BORROW_CREATE), getMyBorrows);
router.get('/all', authenticate, requirePermission(Permission.BORROW_APPROVE), getAllBorrows);

export default router;
