import type { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../db';
import { HttpError } from '../lib/http';
import { mapUserToDTO } from '../lib/mappers';

export async function getAdminStats(_req: Request, res: Response, next: NextFunction) {
  try {
    const [
      totalRecipes,
      publishedRecipes,
      draftRecipes,
      totalUsers,
      pendingUsers,
      totalCategories,
      settings,
    ] = await Promise.all([
      prisma.recipe.count(),
      prisma.recipe.count({ where: { status: 'published' } }),
      prisma.recipe.count({ where: { status: 'draft' } }),
      prisma.user.count(),
      prisma.user.count({ where: { is_approved: false } }),
      prisma.category.count(),
      prisma.appSetting.findMany({
        where: {
          key: { in: ['allow_public_registration', 'site_title', 'site_subtitle'] },
        },
      }),
    ]);

    const map = new Map(settings.map((s) => [s.key, s.value]));

    res.json({
      totalRecipes,
      publishedRecipes,
      draftRecipes,
      totalUsers,
      pendingUsers,
      totalCategories,
      allowPublicRegistration: map.get('allow_public_registration') !== 'false',
      siteTitle: map.get('site_title') || 'recetario',
      siteSubtitle:
        map.get('site_subtitle') || 'Cocina casera hecha a mano y con robot de cocina',
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAdminSettings(req: Request, res: Response, next: NextFunction) {
  try {
    const { allowPublicRegistration, siteTitle, siteSubtitle } = req.body;
    const updates: Array<[string, string]> = [];

    if (allowPublicRegistration !== undefined) {
      updates.push(['allow_public_registration', allowPublicRegistration ? 'true' : 'false']);
    }
    if (siteTitle !== undefined) {
      updates.push(['site_title', siteTitle]);
    }
    if (siteSubtitle !== undefined) {
      updates.push(['site_subtitle', siteSubtitle]);
    }

    for (const [key, value] of updates) {
      await prisma.appSetting.upsert({
        where: { key },
        create: { key, value },
        update: { value, updated_at: new Date() },
      });
    }

    return getAdminStats(req, res, next);
  } catch (err) {
    next(err);
  }
}

export async function listUsers(_req: Request, res: Response, next: NextFunction) {
  try {
    const users = await prisma.user.findMany({
      orderBy: [{ is_approved: 'asc' }, { role: 'asc' }, { created_at: 'desc' }],
      include: { _count: { select: { recipes: true } } },
    });

    res.json(users.map((u) => mapUserToDTO(u, u._count.recipes)));
  } catch (err) {
    next(err);
  }
}

export async function adminCreateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const { username, displayName, email, password, role } = req.body;
    const normalizedUsername = username.toLowerCase();
    const normalizedEmail = email.toLowerCase();

    const clash = await prisma.user.findFirst({
      where: { OR: [{ username: normalizedUsername }, { email: normalizedEmail }] },
    });
    if (clash) {
      throw new HttpError(409, 'Ya existe un usuario con ese nombre o email');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const created = await prisma.user.create({
      data: {
        username: normalizedUsername,
        display_name: displayName,
        email: normalizedEmail,
        password_hash: passwordHash,
        role: role || 'author',
        is_active: true,
        is_approved: true,
      },
    });

    res.status(201).json(mapUserToDTO(created, 0));
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, 'ID de usuario no válido');

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Usuario no encontrado');

    const { displayName, email, role, isActive, isApproved, password } = req.body;

    // Prevent removing admin rights or deactivating the last active admin
    if (
      target.role === 'admin' &&
      ((role && role !== 'admin') || isActive === false)
    ) {
      const otherActiveAdmins = await prisma.user.count({
        where: { role: 'admin', is_active: true, id: { not: id } },
      });
      if (otherActiveAdmins === 0) {
        throw new HttpError(
          400,
          'Debe quedar al menos un administrador activo en el sistema'
        );
      }
    }

    const data: any = {};
    let invalidateSessions = false;

    if (displayName !== undefined) data.display_name = displayName;
    if (email !== undefined && email.toLowerCase() !== target.email) {
      const normalizedEmail = email.toLowerCase();
      const taken = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (taken && taken.id !== id) {
        throw new HttpError(409, 'Ese email ya está en uso');
      }
      data.email = normalizedEmail;
    }
    if (role !== undefined && role !== target.role) {
      data.role = role;
      invalidateSessions = true;
    }
    if (isActive !== undefined && isActive !== target.is_active) {
      data.is_active = isActive;
      invalidateSessions = true;
    }
    if (isApproved !== undefined && isApproved !== target.is_approved) {
      data.is_approved = isApproved;
      if (!isApproved) {
        invalidateSessions = true;
      }
    }
    if (password) {
      data.password_hash = await bcrypt.hash(password, 12);
      invalidateSessions = true;
    }

    if (invalidateSessions) {
      data.token_version = { increment: 1 };
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
      include: { _count: { select: { recipes: true } } },
    });

    if (invalidateSessions) {
      await prisma.refreshToken.deleteMany({ where: { user_id: id } });
    }

    res.json(mapUserToDTO(updated, updated._count.recipes));
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteUser(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, 'ID de usuario no válido');

    if (id === req.user!.id) {
      throw new HttpError(400, 'No puedes eliminar tu propia cuenta de administrador');
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Usuario no encontrado');

    await prisma.user.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
