"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteConversation = exports.sendMessage = exports.getConversationMessages = exports.getConversations = void 0;
const prisma_1 = require("../db/prisma");
const aiProvider_service_1 = require("../services/aiProvider.service");
const eventBus_service_1 = require("../services/eventBus.service");
const aiActionExecutor_service_1 = require("../services/aiActionExecutor.service");
const searchWeb = async (query) => {
    try {
        // 1. Try DuckDuckGo HTML search
        const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
                'Accept-Language': 'en-US,en;q=0.9',
            }
        });
        if (response.ok) {
            const html = await response.text();
            const results = [];
            const titleRegex = /<a[^>]*class="result__a"[^>]*>([\s\S]*?)<\/a>/gi;
            const snippetRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
            let titleMatch;
            let snippetMatch;
            titleRegex.lastIndex = 0;
            snippetRegex.lastIndex = 0;
            while (results.length < 5) {
                titleMatch = titleRegex.exec(html);
                snippetMatch = snippetRegex.exec(html);
                if (!titleMatch || !snippetMatch)
                    break;
                const title = titleMatch[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
                const snippet = snippetMatch[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
                if (title && snippet) {
                    results.push(`- **${title}**\n  ${snippet}`);
                }
            }
            if (results.length > 0) {
                return results.join('\n\n');
            }
        }
    }
    catch (error) {
        console.error('DuckDuckGo search scraper failed:', error.message);
    }
    // 2. Wikipedia search API fallback
    try {
        const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`;
        const wikiRes = await fetch(wikiUrl);
        if (wikiRes.ok) {
            const data = await wikiRes.json();
            if (data.query && data.query.search) {
                const wikiResults = data.query.search.slice(0, 4).map((r) => {
                    const title = r.title;
                    const snippet = r.snippet.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
                    return `- **${title} (Wikipedia)**\n  ${snippet}...`;
                });
                if (wikiResults.length > 0) {
                    return wikiResults.join('\n\n');
                }
            }
        }
    }
    catch (wikiErr) {
        console.error('Wiki search fallback failed:', wikiErr.message);
    }
    return "No search results could be retrieved from the web.";
};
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
        const { conversationId, content, webSearch } = req.body;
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
        // Deciding automatically whether to search the web based on the content
        const lowerContent = content.toLowerCase();
        let shouldSearchWeb = false;
        // List of words that suggest checking for a book, borrowing, recommending, or searching
        const searchKeywords = ['borrow', 'request', 'find', 'search', 'book', 'author', 'read', 'recommend', 'who wrote', 'summary', 'details', 'about'];
        const hasSearchKeyword = searchKeywords.some(kw => lowerContent.includes(kw));
        if (hasSearchKeyword) {
            let hasDirectCatalogMatch = false;
            try {
                const matches = await prisma_1.prisma.$queryRaw `
          SELECT id FROM "Book" 
          WHERE "deletedAt" IS NULL 
          AND (
            ${lowerContent} LIKE '%' || LOWER("title") || '%'
            OR ${lowerContent} LIKE '%' || LOWER("author") || '%'
          )
          LIMIT 1
        `;
                hasDirectCatalogMatch = matches.length > 0;
            }
            catch (rawError) {
                const tokens = lowerContent.split(/[\s,?.!'"()-]+/).filter((t) => t.length >= 4);
                if (tokens.length > 0) {
                    const tokenMatches = await prisma_1.prisma.book.findMany({
                        where: {
                            deletedAt: null,
                            OR: [
                                ...tokens.map((token) => ({ title: { contains: token } })),
                                ...tokens.map((token) => ({ author: { contains: token } }))
                            ]
                        },
                        take: 1
                    });
                    hasDirectCatalogMatch = tokenMatches.length > 0;
                }
            }
            if (!hasDirectCatalogMatch) {
                shouldSearchWeb = true;
            }
        }
        // If we determined web search is required, perform it
        if (shouldSearchWeb) {
            await (0, eventBus_service_1.emitEvent)('AI_RAG_SEARCH', 'Backend Server', 'Web Search Scraper', 'PENDING', { query: content });
            const searchResults = await searchWeb(content);
            await (0, eventBus_service_1.emitEvent)('AI_RAG_SEARCH', 'Web Search Scraper', 'Backend Server', 'SUCCESS', { query: content });
            messagesForAI.push({
                role: 'system',
                content: `[AUTOMATIC WEB SEARCH CONTEXT]: The user is asking about a book or topic that wasn't found in the local catalog. The following are real-time search results from the internet for: "${content}"\n\n${searchResults}\n\nPlease use these details to help the user. If they misspelled the book name/author, politely guide them to the correct spelling. If the book is not in the library database catalog, explain that we don't have it in stock but suggest they can submit a new book stock request. Use these search results to verify the correct book name, author, and edition.`
            });
        }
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
        const userId = req.user.userId;
        if (id === 'all') {
            await prisma_1.prisma.chatConversation.deleteMany({
                where: { userId }
            });
        }
        else {
            await prisma_1.prisma.chatConversation.delete({
                where: { id }
            });
        }
        res.json({ success: true });
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to clear conversation' });
    }
};
exports.deleteConversation = deleteConversation;
