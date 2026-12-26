import type { Request } from 'express';
import prisma from '../db';
import { logger } from '../logger';

export function getClientIp(req?: Request): string {
  if (!req) return 'unknown';
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim().slice(0, 64);
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  return (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

export async function recordAuditLog(params: {
  action: string;
  actorId?: number | null;
  actorUsername?: string | null;
  target?: string | null;
  details?: string | null;
  req?: Request;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        action: params.action,
        actor_id: params.actorId ?? params.req?.user?.id ?? null,
        actor_username: params.actorUsername ?? params.req?.user?.username ?? null,
        target: params.target ? params.target.slice(0, 160) : null,
        ip_address: params.req ? getClientIp(params.req) : null,
        details: params.details ?? null,
      },
    });
  } catch (err) {
    logger.warn({ err, action: params.action }, 'Failed to write audit log entry');
  }
}
