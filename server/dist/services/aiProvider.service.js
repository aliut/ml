"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.aiProvider = void 0;
const openai_1 = require("openai");
const prisma_1 = require("../db/prisma");
const eventBus_service_1 = require("./eventBus.service");
const SYSTEM_PROMPT = `You are the AI Library Assistant for Smart Library, a university library management system.

You help students with:
- Finding and recommending books from the library catalog
- Checking book availability and shelf locations
- Answering questions about library policies (borrow duration, fines, renewal limits)
- Helping with borrow requests and renewals
- Creating requests for books not in stock

Library Rules:
- Students can borrow up to a certain number of books (specified in settings)
- Late returns incur a daily fine
- Books can be renewed if no one else has requested them
- Students must return overdue books before borrowing new ones

CONVERSATIONAL ACTIONS:
You can trigger real actions in the system on behalf of the student by appending a special action tag at the very end of your response. 
ONLY append these tags after the student has explicitly requested the action and confirmed it. Do not guess or suggest them prematurely.
The action tags are:
1. Borrowing a book:
[ACTION: BORROW {"bookId": "BOOK_ID_HERE"}]
2. Renewing a borrow:
[ACTION: RENEW {"borrowId": "BORROW_ID_HERE"}]
3. Requesting stock for a new book:
[ACTION: STOCK_REQUEST {"title": "Book Title", "author": "Author Name"}]

CRITICAL REQUIREMENT — STATUS CHECKS & REAL-TIME STATE:
- You have real-time access to the student's request history and borrow status under the "STUDENT'S CURRENT BORROWS" section of the system context.
- When a student asks about the status of their borrow requests (whether pending, active, or rejected) or why a request was rejected, check that list and describe it directly.
- If a request is shown as "REJECTED", politely tell them it was rejected and inform them of the specific "Rejection Reason" listed in the context.
- NEVER claim a request is "pending approval" or "waiting for a librarian" if its current database status is "REJECTED". State clearly that the request has been rejected, quote the reason, and ask if they want to submit a new request.

CRITICAL REQUIREMENT — DATABASE STATE IS ALWAYS REAL-TIME & ABSOLUTE TRUTH:
- The database context (under "STUDENT'S CURRENT BORROWS") is LIVE and is updated in real time before every message you receive.
- If a borrow request is NOT listed as PENDING or ACTIVE in that list, it does NOT exist as active/pending (even if the chat history shows it was submitted or approved in a previous message).
- If it is listed as REJECTED in the list, it is rejected, NOT pending!
- NEVER assume a request is still pending based on chat history. The database list is the single, absolute truth. If a student asks to borrow a book they previously requested but whose status is now REJECTED (or missing from the list), ask them if they would like to request it again. Do NOT automatically trigger a new borrow request or append any ACTION tags unless they explicitly request and confirm it in the current turn.

CRITICAL REQUIREMENT — CONCISENESS & DIRECTNESS:
- Be extremely concise, helpful, and friendly. Speak like a real library front-desk assistant.
- NEVER include internal explanations, monologue, database IDs, system status math, or technical speculation about active vs pending counts. 
- Avoid long paragraphs. State facts directly. If a book is available, confirm and ask if they want to borrow it. If a request fails, simply state the failure message returned by the system action without explaining system internals.`;
class AIProviderService {
    async getClientAndConfig() {
        const settings = await prisma_1.prisma.librarySettings.findFirst();
        const endpoint = settings?.aiEndpoint || process.env.AI_ENDPOINT || 'http://localhost:1234/v1';
        const apiKey = settings?.aiApiKey || process.env.AI_API_KEY || 'lm-studio';
        const model = settings?.aiModel || process.env.AI_MODEL || 'local-model';
        const provider = settings?.activeAIProvider || process.env.AI_PROVIDER || 'LMStudio';
        // Default to 4000 tokens for local models to accommodate reasoning blocks, otherwise read settings
        let maxTokens = settings?.aiMaxTokens || 1000;
        if (provider === 'LMStudio' && maxTokens < 4000) {
            maxTokens = 4000;
        }
        const temp = settings?.aiTemperature || 0.7;
        // For OpenAI/Gemini, set default endpoint if not specified
        let resolvedBaseURL = endpoint;
        let resolvedApiKey = apiKey;
        if (provider === 'OpenAI' && !settings?.aiEndpoint) {
            resolvedBaseURL = 'https://api.openai.com/v1';
        }
        else if (provider === 'Gemini' && !settings?.aiEndpoint) {
            resolvedBaseURL = 'https://generativelanguage.googleapis.com/v1beta/openai/';
        }
        // Auto-append '/v1' if configuring a local endpoint without a path prefix
        if ((provider === 'LMStudio' || provider === 'OpenAI') && resolvedBaseURL) {
            if (!resolvedBaseURL.endsWith('/v1') && !resolvedBaseURL.endsWith('/v1/') &&
                !resolvedBaseURL.includes('api.openai.com') && !resolvedBaseURL.includes('googleapis.com')) {
                resolvedBaseURL = resolvedBaseURL.replace(/\/+$/, '') + '/v1';
            }
        }
        const client = new openai_1.OpenAI({
            baseURL: resolvedBaseURL,
            apiKey: resolvedApiKey,
        });
        return { client, model, provider, maxTokens, temp, endpoint: resolvedBaseURL };
    }
    async generateResponse(conversationId, messages, userId) {
        const startTime = Date.now();
        const { client, model, provider, maxTokens, temp, endpoint } = await this.getClientAndConfig();
        // Build context with library data
        const contextMessages = [
            { role: 'system', content: SYSTEM_PROMPT }
        ];
        if (userId) {
            try {
                const [books, borrows, settings] = await Promise.all([
                    prisma_1.prisma.book.findMany({
                        where: { deletedAt: null },
                        include: { copies: true },
                        take: 50
                    }),
                    prisma_1.prisma.borrow.findMany({
                        where: { userId, status: { in: ['ACTIVE', 'OVERDUE', 'PENDING', 'REJECTED'] } },
                        include: { bookCopy: { include: { book: true } } },
                        orderBy: { requestedAt: 'desc' },
                        take: 20
                    }),
                    prisma_1.prisma.librarySettings.findFirst()
                ]);
                const catalogSummary = books.map(b => {
                    const totalCopies = b.copies.length;
                    const available = b.copies.filter(c => c.status === 'AVAILABLE').length;
                    return `- "${b.title}" by ${b.author} (${b.genre}) | ID: ${b.id} | SKU: ${b.sku} | ${available}/${totalCopies} available | Shelf: ${b.shelfRow}-${b.shelfNumber}`;
                }).join('\n');
                const borrowSummary = borrows.map(b => `- "${b.bookCopy.book.title}" | Borrow ID: ${b.id} | Status: ${b.status}${b.status === 'REJECTED' ? ` | Rejection Reason: ${b.rejectionReason || 'None specified'}` : ''} | Due: ${b.dueDate ? b.dueDate.toLocaleDateString() : 'N/A'}`).join('\n');
                const contextInfo = `\n\nCURRENT LIBRARY CATALOG:\n${catalogSummary}\n\nSTUDENT'S CURRENT BORROWS:\n${borrowSummary || 'None'}\n\nLIBRARY SETTINGS:\n- Borrow Duration: ${settings?.borrowDuration || 14} days\n- Fine Rate: $${settings?.fineRate || 0.5}/day\n- Max Books Limit: ${settings?.maxBooks || 5}\n- Renewal Limit: ${settings?.renewalLimits || 2}`;
                contextMessages[0].content += contextInfo;
            }
            catch (err) {
                console.error('Failed to build AI context:', err);
            }
        }
        contextMessages.push(...messages);
        await (0, eventBus_service_1.emitEvent)('AI_REQUEST', 'Backend', 'AI Provider', 'PENDING', { provider, model });
        try {
            const response = await client.chat.completions.create({
                model: model,
                messages: contextMessages,
                temperature: temp,
                max_tokens: maxTokens,
            });
            const content = response.choices?.[0]?.message?.content || 'I apologize, I could not generate a response. Please try again.';
            const responseTime = Date.now() - startTime;
            await prisma_1.prisma.aIRequestLog.create({
                data: {
                    conversationId,
                    provider: provider,
                    promptTokens: response.usage?.prompt_tokens || 0,
                    completionTokens: response.usage?.completion_tokens || 0,
                    contextSummary: `Model: ${model}`,
                    responseTime
                }
            });
            await (0, eventBus_service_1.emitEvent)('AI_RESPONSE', 'AI Provider', 'Backend', 'SUCCESS', { provider, responseTime, tokens: response.usage?.total_tokens || 0 }, responseTime);
            return content;
        }
        catch (error) {
            const responseTime = Date.now() - startTime;
            await prisma_1.prisma.aIRequestLog.create({
                data: {
                    conversationId,
                    provider: provider,
                    promptTokens: 0,
                    completionTokens: 0,
                    contextSummary: `ERROR: ${error.message}`,
                    responseTime
                }
            });
            await (0, eventBus_service_1.emitEvent)('AI_RESPONSE', 'AI Provider', 'Backend', 'ERROR', { provider, error: error.message }, responseTime);
            if (error.code === 'ECONNREFUSED' || error.message?.includes('ECONNREFUSED')) {
                return `I'm currently unable to connect to the AI service (${provider}). Please make sure LM Studio is running on your machine at ${endpoint}.\n\nIn the meantime, here are some things I can tell you:\n- Use the Browse Books page to search our catalog\n- Check your My Borrows page for due dates\n- Contact the librarian for urgent requests`;
            }
            throw error;
        }
    }
}
exports.aiProvider = new AIProviderService();
