import { Router } from 'express';
import { getMyNotifications, markAsRead, clearNotifications } from '../controllers/notification.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

router.get('/', authenticate, getMyNotifications);
router.put('/:id/read', authenticate, markAsRead);
router.delete('/', authenticate, clearNotifications);

export default router;
