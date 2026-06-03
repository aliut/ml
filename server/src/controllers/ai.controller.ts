import { Response } from 'express';
import { prisma } from '../db/prisma';
import { aiProvider } from '../services/aiProvider.service';
import { AuthRequest } from '../middlewares/auth.middleware';
import { emitEvent } from '../services/eventBus.service';
import { executeAIAction } from '../services/aiActionExecutor.service';

export const getConversations = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const conversations = await prisma.chatConversation.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' }
    });
    res.json(conversations);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
};

export const getConversationMessages = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const messages = await prisma.chatMessage.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' }
    });
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
};

export const sendMessage = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const { conversationId, content } = req.body;

    let convoId = conversationId;
    if (!convoId) {
      const newConvo = await prisma.chatConversation.create({
        data: { userId }
      });
      convoId = newConvo.id;
    }

    // Save User Message
    const userMessage = await prisma.chatMessage.create({
      data: {
        conversationId: convoId,
        role: 'user',
        content,
      }
    });

    // Fetch history for context
    const history = await prisma.chatMessage.findMany({
      where: { conversationId: convoId },
      orderBy: { createdAt: 'asc' },
      take: 20
    });

    const messagesForAI = history.map(m => {
      let role: 'user' | 'assistant' | 'system' = 'user';
      const cleanRole = m.role.toLowerCase();
      if (cleanRole === 'ai' || cleanRole === 'assistant') {
        role = 'assistant';
      } else if (cleanRole === 'system') {
        role = 'system';
      }
      return { role, content: m.content };
    });
    
    // Generate AI Response (passing userId to allow catalog & borrowing context building)
    const aiResponseContent = await aiProvider.generateResponse(convoId, messagesForAI, userId);

    // Execute actions if outputted by the assistant
    const actionResult = await executeAIAction(convoId, userId, aiResponseContent);
    const finalContent = actionResult ? actionResult.messageText : aiResponseContent;

    // Save AI Message
    const aiMessage = await prisma.chatMessage.create({
      data: {
        conversationId: convoId,
        role: 'assistant',
        content: finalContent
      }
    });

    await emitEvent('SYSTEM_TASK', 'AI', 'Chat', 'SUCCESS', { conversationId: convoId });

    res.json({ conversationId: convoId, userMessage, aiMessage });
  } catch (error: any) {
    await emitEvent('SYSTEM_TASK', 'AI', 'Chat', 'ERROR', { error: error.message });
    res.status(500).json({ error: 'Failed to generate AI response' });
  }
};

export const deleteConversation = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.chatConversation.delete({
      where: { id }
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to clear conversation' });
  }
};

