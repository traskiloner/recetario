import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../db';
import { config, secrets } from '../config';
import { HttpError } from '../lib/http';
import { mapUserToDTO } from '../lib/mappers';
import { seedShowcaseRecipes, ensureDefaultCategories } from '../db/seed';

function hashRefreshToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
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
    const [adminCount, settings] = await Promise.all([
      prisma.user.count({ where: { role: 'admin' } }),
      prisma.appSetting.findMany({
        where: {
          key: { in: ['allow_public_registration', 'site_title', 'site_subtitle'] },
        },
      }),
    ]);

    const map = new Map(settings.map((s) => [s.key, s.value]));

    res.json({
      needsAdminSetup: adminCount === 0,
      allowPublicRegistration: map.get('allow_public_registration') !== 'false',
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

    const tokens = await issueTokensForUser(admin);
    res.status(201).json({
      user: mapUserToDTO(admin),
      ...tokens,
    });
  } catch (err) {
    next(err);
  }
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const regSetting = await prisma.appSetting.findUnique({
      where: { key: 'allow_public_registration' },
    });
    if (regSetting && regSetting.value === 'false') {
      throw new HttpError(
        403,
        'Las solicitudes de registro están cerradas temporalmente. Contacta con el administrador.'
      );
    }

    const { username, displayName, email, password } = req.body;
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
    await prisma.user.create({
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
      throw new HttpError(401, 'Credenciales incorrectas');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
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
      data: { last_login_at: new Date() },
    });

    const tokens = await issueTokensForUser(updated);
    res.json({
      user: mapUserToDTO(updated),
      ...tokens,
    });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const { refreshToken } = req.body;
    const tokenHash = hashRefreshToken(refreshToken);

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
      throw new HttpError(401, 'Sesión expirada. Inicia sesión de nuevo');
    }

    // Rotate refresh token
    await prisma.refreshToken.delete({ where: { id: record.id } }).catch(() => undefined);

    const tokens = await issueTokensForUser(record.user);
    res.json({
      user: mapUserToDTO(record.user),
      ...tokens,
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const raw = req.body?.refreshToken;
    if (typeof raw === 'string' && raw.length > 0) {
      const tokenHash = hashRefreshToken(raw);
      await prisma.refreshToken.deleteMany({ where: { token_hash: tokenHash } });
    }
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

    const tokens = newPassword ? await issueTokensForUser(updated) : undefined;
    res.json({
      user: mapUserToDTO(updated),
      ...(tokens || {}),
    });
  } catch (err) {
    next(err);
  }
}
