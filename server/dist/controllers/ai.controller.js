"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteConversation = exports.sendMessage = exports.getConversationMessages = exports.getConversations = void 0;
const prisma_1 = require("../db/prisma");
const aiProvider_service_1 = require("../services/aiProvider.service");
const eventBus_service_1 = require("../services/eventBus.service");
const aiActionExecutor_service_1 = require("../services/aiActionExecutor.service");
const getConversations = async (req, res) => {
    try {
        const userId = req.user.userId;
        const conversations = await prisma_1.prisma.chatConversation.findMany({
            where: { userId },
            orderBy: { startedAt: 'desc' }
        });
        res.json(conversations);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch conversations' });
    }
};
exports.getConversations = getConversations;
const getConversationMessages = async (req, res) => {
    try {
        const { id } = req.params;
        const messages = await prisma_1.prisma.chatMessage.findMany({
            where: { conversationId: id },
            orderBy: { createdAt: 'asc' }
        });
        res.json(messages);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch messages' });
    }
};
exports.getConversationMessages = getConversationMessages;
const sendMessage = async (req, res) => {
    try {
        const userId = req.user.userId;
        const { conversationId, content } = req.body;
        let convoId = conversationId;
        if (!convoId) {
            const newConvo = await prisma_1.prisma.chatConversation.create({
                data: { userId }
            });
            convoId = newConvo.id;
        }
        // Save User Message
        const userMessage = await prisma_1.prisma.chatMessage.create({
            data: {
                conversationId: convoId,
                role: 'user',
                content,
            }
        });
        // Fetch history for context
        const history = await prisma_1.prisma.chatMessage.findMany({
            where: { conversationId: convoId },
            orderBy: { createdAt: 'asc' },
            take: 20
        });
        const messagesForAI = history.map(m => {
            let role = 'user';
            const cleanRole = m.role.toLowerCase();
            if (cleanRole === 'ai' || cleanRole === 'assistant') {
                role = 'assistant';
            }
            else if (cleanRole === 'system') {
                role = 'system';
            }
            return { role, content: m.content };
        });
        // Generate AI Response (passing userId to allow catalog & borrowing context building)
        const aiResponseContent = await aiProvider_service_1.aiProvider.generateResponse(convoId, messagesForAI, userId);
        // Execute actions if outputted by the assistant
        const actionResult = await (0, aiActionExecutor_service_1.executeAIAction)(convoId, userId, aiResponseContent);
        const finalContent = actionResult ? actionResult.messageText : aiResponseContent;
        // Save AI Message
        const aiMessage = await prisma_1.prisma.chatMessage.create({
            data: {
                conversationId: convoId,
                role: 'assistant',
                content: finalContent
            }
        });
        await (0, eventBus_service_1.emitEvent)('SYSTEM_TASK', 'AI', 'Chat', 'SUCCESS', { conversationId: convoId });
        res.json({ conversationId: convoId, userMessage, aiMessage });
    }
    catch (error) {
        await (0, eventBus_service_1.emitEvent)('SYSTEM_TASK', 'AI', 'Chat', 'ERROR', { error: error.message });
        res.status(500).json({ error: 'Failed to generate AI response' });
    }
};
exports.sendMessage = sendMessage;
const deleteConversation = async (req, res) => {
    try {
        const { id } = req.params;
        await prisma_1.prisma.chatConversation.delete({
            where: { id }
        });
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to clear conversation' });
    }
};
exports.deleteConversation = deleteConversation;
