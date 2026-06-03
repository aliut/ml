import { Router } from 'express';
import { getSettings, updateSettings, testAIConnection } from '../controllers/settings.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';
import { Permission } from '@smart-library/shared';

const router = Router();

router.get('/', authenticate, getSettings);
router.put('/', authenticate, requirePermission(Permission.SETTINGS_MANAGE), updateSettings);
router.post('/test', authenticate, requirePermission(Permission.SETTINGS_MANAGE), testAIConnection);

export default router;
