"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.testAIConnection = exports.updateSettings = exports.getSettings = void 0;
const prisma_1 = require("../db/prisma");
const openai_1 = require("openai");
const eventBus_service_1 = require("../services/eventBus.service");
const getSettings = async (req, res) => {
    try {
        let settings = await prisma_1.prisma.librarySettings.findFirst();
        if (!settings) {
            settings = await prisma_1.prisma.librarySettings.create({
                data: {
                    libraryName: 'Smart Library',
                    borrowDuration: 14,
                    fineRate: 0.50,
                    maxBooks: 5,
                    renewalLimits: 2,
                    activeAIProvider: 'LMStudio',
                    aiEndpoint: 'http://localhost:1234/v1',
                    aiApiKey: 'lm-studio',
                    aiModel: 'local-model',
                    aiTemperature: 0.7,
                    aiMaxTokens: 1000,
                    enableAI: true,
                    enableVisualizer: true,
                    enableNotifications: true,
                    maintenanceMode: false,
                }
            });
        }
        res.json(settings);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to fetch settings' });
    }
};
exports.getSettings = getSettings;
const updateSettings = async (req, res) => {
    try {
        const settings = await prisma_1.prisma.librarySettings.findFirst();
        const data = req.body;
        let updated;
        if (settings) {
            updated = await prisma_1.prisma.librarySettings.update({
                where: { id: settings.id },
                data
            });
        }
        else {
            updated = await prisma_1.prisma.librarySettings.create({
                data
            });
        }
        await (0, eventBus_service_1.emitEvent)('DB_UPDATE', 'Librarian', 'Settings', 'SUCCESS', { action: 'updateSettings' });
        res.json(updated);
    }
    catch (error) {
        res.status(500).json({ error: 'Failed to update settings' });
    }
};
exports.updateSettings = updateSettings;
const testAIConnection = async (req, res) => {
    const { provider, endpoint, apiKey, model } = req.body;
    const startTime = Date.now();
    await (0, eventBus_service_1.emitEvent)('AI_REQUEST', 'Backend', 'AI Provider (Test)', 'PENDING', { provider, model });
    try {
        // For Gemini, if it's set as provider Gemini and has no custom endpoint, we can use the OpenAI compatible endpoint for Gemini:
        // https://generativelanguage.googleapis.com/v1beta/openai/
        let resolvedBaseURL = endpoint || 'http://localhost:1234/v1';
        let resolvedApiKey = apiKey || 'lm-studio';
        if (provider === 'Gemini' && !endpoint) {
            resolvedBaseURL = 'https://generativelanguage.googleapis.com/v1beta/openai/';
        }
        else if (provider === 'OpenAI' && !endpoint) {
            resolvedBaseURL = 'https://api.openai.com/v1';
        }
        // Auto-append '/v1' if configuring a local endpoint without a path prefix
        if ((provider === 'LMStudio' || provider === 'OpenAI') && resolvedBaseURL) {
            if (!resolvedBaseURL.endsWith('/v1') && !resolvedBaseURL.endsWith('/v1/') &&
                !resolvedBaseURL.includes('api.openai.com') && !resolvedBaseURL.includes('googleapis.com')) {
                resolvedBaseURL = resolvedBaseURL.replace(/\/+$/, '') + '/v1';
            }
        }
        const testClient = new openai_1.OpenAI({
            baseURL: resolvedBaseURL,
            apiKey: resolvedApiKey,
            timeout: 10000, // 10s timeout
        });
        const completion = await testClient.chat.completions.create({
            model: model || 'local-model',
            messages: [{ role: 'user', content: 'Ping' }],
            max_tokens: 5,
        });
        const duration = Date.now() - startTime;
        const responseText = completion.choices?.[0]?.message?.content || JSON.stringify(completion);
        await (0, eventBus_service_1.emitEvent)('AI_RESPONSE', 'AI Provider (Test)', 'Backend', 'SUCCESS', { provider, responseTime: duration }, duration);
        res.json({ success: true, response: responseText, duration });
    }
    catch (error) {
        const duration = Date.now() - startTime;
        await (0, eventBus_service_1.emitEvent)('AI_RESPONSE', 'AI Provider (Test)', 'Backend', 'ERROR', { provider, error: error.message }, duration);
        res.status(400).json({ success: false, error: error.message, duration });
    }
};
exports.testAIConnection = testAIConnection;
