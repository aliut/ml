import { Router } from 'express';
import { getMyWishlist, addToWishlist, removeFromWishlist } from '../controllers/wishlist.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';
import { Permission } from '@smart-library/shared';

const router = Router();

router.get('/', authenticate, requirePermission(Permission.WISHLIST_MANAGE), getMyWishlist);
router.post('/', authenticate, requirePermission(Permission.WISHLIST_MANAGE), addToWishlist);
router.delete('/:id', authenticate, requirePermission(Permission.WISHLIST_MANAGE), removeFromWishlist);

export default router;
