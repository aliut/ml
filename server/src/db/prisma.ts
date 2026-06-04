import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

type DbQueryHook = (model: string | undefined, action: string, durationMs: number) => void;
let queryHook: DbQueryHook | null = null;

export const registerQueryHook = (hook: DbQueryHook) => {
  queryHook = hook;
};

prisma.$use(async (params, next) => {
  const start = Date.now();
  const result = await next(params);
  const duration = Date.now() - start;

  if (params.model !== 'AuditLog' && queryHook) {
    try {
      queryHook(params.model, params.action, duration);
    } catch (e) {
      // Ignore errors in query hook execution to ensure normal DB operations succeed
    }
  }
  return result;
});

