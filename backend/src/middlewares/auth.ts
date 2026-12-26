import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { secrets } from '../config';
import prisma from '../db';
import { HttpError } from '../lib/http';

export interface AuthTokenPayload {
  userId: number;
  role: 'admin' | 'author';
  tokenVersion: number;
}

export interface AuthenticatedUser {
  id: number;
  username: string;
  displayName: string;
  email: string;
  role: 'admin' | 'author';
  tokenVersion: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

async function resolveUserFromAuthHeader(authHeader?: string): Promise<AuthenticatedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const decoded = jwt.verify(token, secrets.jwt) as AuthTokenPayload;
  const user = await prisma.user.findUnique({ where: { id: decoded.userId } });

  if (!user || !user.is_active || !user.is_approved) {
    throw new HttpError(401, 'Sesión inválida o cuenta pendiente de aprobación');
  }
  if (user.token_version !== decoded.tokenVersion) {
    throw new HttpError(401, 'La sesión ha expirado. Vuelve a iniciar sesión');
  }

  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    email: user.email,
    role: user.role,
    tokenVersion: user.token_version,
  };
}

export async function authMiddleware(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await resolveUserFromAuthHeader(req.headers.authorization);
    if (!user) {
      return next(new HttpError(401, 'Autenticación requerida'));
    }
    req.user = user;
    next();
  } catch (err: any) {
    if (err instanceof HttpError) return next(err);
    next(new HttpError(401, 'Token inválido o expirado'));
  }
}

export async function optionalAuthMiddleware(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await resolveUserFromAuthHeader(req.headers.authorization);
    if (user) {
      req.user = user;
    }
    next();
  } catch {
    // Ignore expired/invalid tokens on public endpoints
    next();
  }
}

export function adminMiddleware(req: Request, _res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new HttpError(403, 'Acceso restringido al administrador'));
  }
  next();
}
