import { Router } from 'express';
import { login, refresh, logout, getMe, updateProfile, getMembers } from '../controllers/auth.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

router.post('/login', login);
router.post('/refresh', refresh);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getMe);
router.put('/profile', authenticate, updateProfile);
router.get('/members', authenticate, getMembers);

export default router;
