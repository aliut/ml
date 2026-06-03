import { Router } from 'express';
import { getConversations, getConversationMessages, sendMessage, deleteConversation } from '../controllers/ai.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();

router.get('/conversations', authenticate, getConversations);
router.get('/conversations/:id/messages', authenticate, getConversationMessages);
router.post('/chat', authenticate, sendMessage);
router.delete('/conversations/:id', authenticate, deleteConversation);

export default router;
