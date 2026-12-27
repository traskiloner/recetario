import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../db';
import { config, secrets } from '../config';
import { HttpError } from '../lib/http';
import { mapUserToDTO } from '../lib/mappers';
import { recordAuditLog } from '../lib/audit';
import { resolveGeminiApiKey } from '../lib/aiSecret';
import { seedShowcaseRecipes, ensureDefaultCategories } from '../db/seed';

export const REFRESH_COOKIE_NAME = 'recetario_rt';
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const ACCOUNT_LOCKOUT_MINUTES = 15;
const MAX_PENDING_REGISTRATIONS = 25;

function hashRefreshToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

function setRefreshTokenCookie(req: Request, res: Response, rawToken: string) {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: config.isProduction && isHttpsRequest(req),
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: config.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshTokenCookie(req: Request, res: Response) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: config.isProduction && isHttpsRequest(req),
    sameSite: 'strict',
    path: '/api/auth',
  });
}

export async function issueTokensForUser(user: {
  id: number;
  role: 'admin' | 'author';
  token_version: number;
}) {
  const accessToken = jwt.sign(
    {
      userId: user.id,
      role: user.role,
      tokenVersion: user.token_version,
    },
    secrets.jwt,
    { expiresIn: config.accessTokenTtl as any }
  );

  const rawRefresh = crypto.randomBytes(48).toString('base64url');
  const tokenHash = hashRefreshToken(rawRefresh);
  const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      user_id: user.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
    },
  });

  return { accessToken, refreshToken: rawRefresh };
}

export async function getSystemStatus(_req: Request, res: Response, next: NextFunction) {
  try {
    const [adminCount, settings, aiKey] = await Promise.all([
      prisma.user.count({ where: { role: 'admin' } }),
      prisma.appSetting.findMany({
        where: {
          key: {
            in: [
              'allow_public_registration',
              'allow_search_indexing',
              'site_title',
              'site_subtitle',
            ],
          },
        },
      }),
      resolveGeminiApiKey(),
    ]);

    const map = new Map(settings.map((s) => [s.key, s.value]));

    res.json({
      needsAdminSetup: adminCount === 0,
      allowPublicRegistration: map.get('allow_public_registration') !== 'false',
      allowSearchIndexing: map.get('allow_search_indexing') !== 'false',
      aiVideoEnabled: Boolean(aiKey.apiKey),
      siteTitle: map.get('site_title') || 'recetario',
      siteSubtitle:
        map.get('site_subtitle') || 'Cocina casera hecha a mano y con robot de cocina',
    });
  } catch (err) {
    next(err);
  }
}

export async function setupInitialAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const adminCount = await prisma.user.count({ where: { role: 'admin' } });
    if (adminCount > 0) {
      throw new HttpError(403, 'El administrador inicial ya fue configurado');
    }

    const { username, displayName, email, password } = req.body;
    const seedDemo = req.body.seedDemoRecipes !== false;

    const passwordHash = await bcrypt.hash(password, 12);
    const admin = await prisma.user.create({
      data: {
        username: username.toLowerCase(),
        display_name: displayName,
        email: email.toLowerCase(),
        password_hash: passwordHash,
        role: 'admin',
        is_active: true,
        is_approved: true,
        last_login_at: new Date(),
      },
    });

    await ensureDefaultCategories(prisma);
    if (seedDemo) {
      await seedShowcaseRecipes(prisma, admin.id);
    }

    await recordAuditLog({
      action: 'ADMIN_INITIAL_SETUP',
      actorId: admin.id,
      actorUsername: admin.username,
      target: `@${admin.username}`,
      details: 'Configuración inicial del superusuario administrador',
      req,
    });

    const tokens = await issueTokensForUser(admin);
    setRefreshTokenCookie(req, res, tokens.refreshToken);

    res.status(201).json({
      user: mapUserToDTO(admin),
      accessToken: tokens.accessToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { username, displayName, email, password, website, formLoadedAt } = req.body;

    // 1. Anti-spam Honeypot & timing verification
    if (typeof website === 'string' && website.trim().length > 0) {
      await recordAuditLog({
        action: 'SPAM_REGISTER_BLOCKED',
        target: email,
        details: 'Campo honeypot rellenado por bot',
        req,
      });
      throw new HttpError(400, 'No se pudo procesar la solicitud de registro');
    }

    if (
      config.isProduction &&
      typeof formLoadedAt === 'number' &&
      Date.now() - formLoadedAt < 2000
    ) {
      await recordAuditLog({
        action: 'SPAM_REGISTER_BLOCKED',
        target: email,
        details: 'Envío automatizado demasiado rápido (<2s)',
        req,
      });
      throw new HttpError(400, 'Por favor, revisa los datos y vuelve a intentarlo');
    }

    const regSetting = await prisma.appSetting.findUnique({
      where: { key: 'allow_public_registration' },
    });
    if (regSetting && regSetting.value === 'false') {
      throw new HttpError(
        403,
        'Las solicitudes de registro están cerradas temporalmente. Contacta con el administrador.'
      );
    }

    // 2. Cap pending unapproved queue to prevent database flooding
    const pendingCount = await prisma.user.count({ where: { is_approved: false } });
    if (pendingCount >= MAX_PENDING_REGISTRATIONS) {
      throw new HttpError(
        429,
        'Hay demasiadas solicitudes pendientes de revisión en este momento. Inténtalo más tarde.'
      );
    }

    const normalizedEmail = email.toLowerCase();
    const normalizedUsername = username.toLowerCase();

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { username: normalizedUsername }],
      },
    });
    if (existing) {
      throw new HttpError(409, 'El nombre de usuario o el email ya están registrados');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const created = await prisma.user.create({
      data: {
        username: normalizedUsername,
        display_name: displayName,
        email: normalizedEmail,
        password_hash: passwordHash,
        role: 'author',
        is_active: true,
        is_approved: false,
      },
    });

    await recordAuditLog({
      action: 'USER_REGISTER_REQUEST',
      actorId: created.id,
      actorUsername: created.username,
      target: `@${created.username} (${created.email})`,
      details: 'Nueva solicitud de cuenta pendiente de aprobación',
      req,
    });

    res.status(201).json({
      pendingApproval: true,
      message:
        'Solicitud enviada. El administrador debe aprobar tu cuenta antes de que puedas iniciar sesión.',
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { identifier, password } = req.body;
    const normalized = identifier.trim().toLowerCase();

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalized }, { username: normalized }],
      },
    });

    if (!user) {
      await recordAuditLog({
        action: 'AUTH_LOGIN_FAILED',
        target: normalized,
        details: 'Usuario inexistente',
        req,
      });
      throw new HttpError(401, 'Credenciales incorrectas');
    }

    // Per-account temporary lockout check
    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      const minsLeft = Math.max(
        1,
        Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60000)
      );
      await recordAuditLog({
        action: 'AUTH_LOCKED_ATTEMPT',
        actorId: user.id,
        actorUsername: user.username,
        target: `@${user.username}`,
        details: `Intento de acceso con cuenta bloqueada (${minsLeft} min restantes)`,
        req,
      });
      throw new HttpError(
        429,
        `Cuenta bloqueada temporalmente por seguridad. Inténtalo de nuevo en ${minsLeft} min.`
      );
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      const nextFailures = (user.failed_login_attempts || 0) + 1;
      const shouldLock = nextFailures >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(Date.now() + ACCOUNT_LOCKOUT_MINUTES * 60 * 1000)
        : null;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          failed_login_attempts: shouldLock ? 0 : nextFailures,
          ...(shouldLock ? { locked_until: lockedUntil } : {}),
        },
      });

      await recordAuditLog({
        action: shouldLock ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
        actorId: user.id,
        actorUsername: user.username,
        target: `@${user.username}`,
        details: shouldLock
          ? `Cuenta bloqueada ${ACCOUNT_LOCKOUT_MINUTES} min tras ${MAX_FAILED_LOGIN_ATTEMPTS} fallos`
          : `Contraseña incorrecta (intento ${nextFailures}/${MAX_FAILED_LOGIN_ATTEMPTS})`,
        req,
      });

      if (shouldLock) {
        throw new HttpError(
          429,
          `Demasiados intentos fallidos. Cuenta bloqueada durante ${ACCOUNT_LOCKOUT_MINUTES} minutos.`
        );
      }
      throw new HttpError(401, 'Credenciales incorrectas');
    }

    if (!user.is_approved) {
      throw new HttpError(
        403,
        'Tu cuenta está pendiente de aprobación por el administrador'
      );
    }

    if (!user.is_active) {
      throw new HttpError(403, 'Tu cuenta está desactivada. Contacta con el administrador');
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        last_login_at: new Date(),
        failed_login_attempts: 0,
        locked_until: null,
      },
    });

    await recordAuditLog({
      action: 'AUTH_LOGIN_SUCCESS',
      actorId: updated.id,
      actorUsername: updated.username,
      target: `@${updated.username}`,
      req,
    });

    const tokens = await issueTokensForUser(updated);
    setRefreshTokenCookie(req, res, tokens.refreshToken);

    res.json({
      user: mapUserToDTO(updated),
      accessToken: tokens.accessToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    if (!rawRefresh || typeof rawRefresh !== 'string') {
      throw new HttpError(401, 'No hay sesión activa');
    }

    const tokenHash = hashRefreshToken(rawRefresh);

    const record = await prisma.refreshToken.findUnique({
      where: { token_hash: tokenHash },
      include: { user: true },
    });

    if (
      !record ||
      record.expires_at < new Date() ||
      !record.user.is_active ||
      !record.user.is_approved
    ) {
      if (record) {
        await prisma.refreshToken.delete({ where: { id: record.id } }).catch(() => undefined);
      }
      clearRefreshTokenCookie(req, res);
      throw new HttpError(401, 'Sesión expirada. Inicia sesión de nuevo');
    }

    await prisma.refreshToken.delete({ where: { id: record.id } }).catch(() => undefined);

    const tokens = await issueTokensForUser(record.user);
    setRefreshTokenCookie(req, res, tokens.refreshToken);

    res.json({
      user: mapUserToDTO(record.user),
      accessToken: tokens.accessToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const raw = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    if (typeof raw === 'string' && raw.length > 0) {
      const tokenHash = hashRefreshToken(raw);
      await prisma.refreshToken.deleteMany({ where: { token_hash: tokenHash } });
    }
    clearRefreshTokenCookie(req, res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { _count: { select: { recipes: true } } },
    });
    if (!user) throw new HttpError(404, 'Usuario no encontrado');
    res.json(mapUserToDTO(user, user._count.recipes));
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.id;
    const { displayName, email, currentPassword, newPassword } = req.body;

    const current = await prisma.user.findUnique({ where: { id: userId } });
    if (!current) throw new HttpError(404, 'Usuario no encontrado');

    const updateData: any = {};

    if (displayName) {
      updateData.display_name = displayName.trim();
    }

    if (email && email.toLowerCase() !== current.email) {
      const normalizedEmail = email.toLowerCase();
      const taken = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (taken && taken.id !== userId) {
        throw new HttpError(409, 'Ese email ya está en uso por otra cuenta');
      }
      updateData.email = normalizedEmail;
    }

    if (newPassword) {
      if (!currentPassword) {
        throw new HttpError(400, 'Debes indicar tu contraseña actual para cambiarla');
      }
      const matches = await bcrypt.compare(currentPassword, current.password_hash);
      if (!matches) {
        throw new HttpError(401, 'La contraseña actual no es correcta');
      }
      updateData.password_hash = await bcrypt.hash(newPassword, 12);
      updateData.token_version = { increment: 1 };
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    if (newPassword) {
      await prisma.refreshToken.deleteMany({ where: { user_id: userId } });
      const tokens = await issueTokensForUser(updated);
      setRefreshTokenCookie(req, res, tokens.refreshToken);
      await recordAuditLog({
        action: 'USER_PASSWORD_CHANGED',
        actorId: updated.id,
        actorUsername: updated.username,
        target: `@${updated.username}`,
        req,
      });
      res.json({
        user: mapUserToDTO(updated),
        accessToken: tokens.accessToken,
      });
      return;
    }

    res.json({
      user: mapUserToDTO(updated),
    });
  } catch (err) {
    next(err);
  }
}
