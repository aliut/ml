"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerQueryHook = exports.prisma = void 0;
const client_1 = require("@prisma/client");
exports.prisma = new client_1.PrismaClient();
let queryHook = null;
const registerQueryHook = (hook) => {
    queryHook = hook;
};
exports.registerQueryHook = registerQueryHook;
exports.prisma.$use(async (params, next) => {
    const start = Date.now();
    const result = await next(params);
    const duration = Date.now() - start;
    if (params.model !== 'AuditLog' && queryHook) {
        try {
            queryHook(params.model, params.action, duration);
        }
        catch (e) {
            // Ignore errors in query hook execution to ensure normal DB operations succeed
        }
    }
    return result;
});
