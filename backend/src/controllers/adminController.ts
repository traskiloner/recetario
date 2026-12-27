import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { ZipArchive } from 'archiver';
import bcrypt from 'bcryptjs';
import prisma from '../db';
import { config } from '../config';
import { HttpError } from '../lib/http';
import { mapAuditLogToDTO, mapRecipeDetailToDTO, mapUserToDTO } from '../lib/mappers';
import { recordAuditLog } from '../lib/audit';
import { resolveGeminiConfig, saveEncryptedGeminiApiKey } from '../lib/aiSecret';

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
      aiKey,
    ] = await Promise.all([
      prisma.recipe.count(),
      prisma.recipe.count({ where: { status: 'published' } }),
      prisma.recipe.count({ where: { status: 'draft' } }),
      prisma.user.count(),
      prisma.user.count({ where: { is_approved: false } }),
      prisma.category.count(),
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
      resolveGeminiConfig(),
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
      allowSearchIndexing: map.get('allow_search_indexing') !== 'false',
      hasGeminiApiKey: Boolean(aiKey.apiKey),
      geminiKeySource: aiKey.source,
      geminiModel: aiKey.model,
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
    const {
      allowPublicRegistration,
      allowSearchIndexing,
      siteTitle,
      siteSubtitle,
      geminiApiKey,
      geminiModel,
    } = req.body;
    const updates: Array<[string, string]> = [];

    if (allowPublicRegistration !== undefined) {
      updates.push(['allow_public_registration', allowPublicRegistration ? 'true' : 'false']);
    }
    if (allowSearchIndexing !== undefined) {
      updates.push(['allow_search_indexing', allowSearchIndexing ? 'true' : 'false']);
    }
    if (siteTitle !== undefined) {
      updates.push(['site_title', siteTitle]);
    }
    if (siteSubtitle !== undefined) {
      updates.push(['site_subtitle', siteSubtitle]);
    }
    if (geminiModel !== undefined && geminiModel.trim()) {
      updates.push(['gemini_model', geminiModel.trim()]);
    }

    for (const [key, value] of updates) {
      await prisma.appSetting.upsert({
        where: { key },
        create: { key, value },
        update: { value, updated_at: new Date() },
      });
    }

    if (geminiApiKey !== undefined) {
      await saveEncryptedGeminiApiKey(geminiApiKey);
      await recordAuditLog({
        action: geminiApiKey ? 'ADMIN_GEMINI_KEY_SAVED' : 'ADMIN_GEMINI_KEY_CLEARED',
        details: geminiApiKey
          ? 'Clave GEMINI_API_KEY guardada cifrada (AES-256-GCM)'
          : 'Clave GEMINI_API_KEY eliminada de BD',
        req,
      });
    }

    await recordAuditLog({
      action: 'ADMIN_SETTINGS_UPDATED',
      details: updates.map(([k, v]) => `${k}=${v}`).join(', '),
      req,
    });

    return getAdminStats(req, res, next);
  } catch (err) {
    next(err);
  }
}

export async function listAuditLogs(_req: Request, res: Response, next: NextFunction) {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { created_at: 'desc' },
      take: 150,
    });
    res.json(logs.map(mapAuditLogToDTO));
  } catch (err) {
    next(err);
  }
}

export async function exportFullBackupZip(req: Request, res: Response, next: NextFunction) {
  try {
    const [categories, recipes] = await Promise.all([
      prisma.category.findMany({ orderBy: { sort_order: 'asc' } }),
      prisma.recipe.findMany({
        orderBy: { created_at: 'asc' },
        include: {
          author: { select: { id: true, username: true, display_name: true } },
          categories: { include: { category: true } },
          ingredients: true,
          steps: true,
        },
      }),
    ]);

    await recordAuditLog({
      action: 'ADMIN_BACKUP_EXPORTED',
      details: `${recipes.length} recetas y ${categories.length} categorías exportadas en ZIP`,
      req,
    });

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `recetario-backup-${dateStamp}.zip`;

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const archive = new ZipArchive({ zlib: { level: 6 } });
    archive.on('error', (err: Error) => next(err));
    archive.pipe(res);

    const payload = {
      exportedAt: new Date().toISOString(),
      siteUrl: config.siteUrl,
      categories,
      recipes: recipes.map((r) => mapRecipeDetailToDTO(r)),
    };

    archive.append(JSON.stringify(payload, null, 2), { name: 'recetario-data.json' });

    // Include uploaded WebP photos if directory exists
    try {
      const files = await fsp.readdir(config.uploadsDir);
      for (const file of files) {
        if (file === '.gitkeep') continue;
        const fullPath = path.join(config.uploadsDir, file);
        const stat = await fsp.stat(fullPath);
        if (stat.isFile() && fs.existsSync(fullPath)) {
          archive.file(fullPath, { name: `uploads/${file}` });
        }
      }
    } catch {
      // uploads directory may be empty
    }

    await archive.finalize();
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

    await recordAuditLog({
      action: 'ADMIN_USER_CREATED',
      target: `@${created.username} (${created.role})`,
      req,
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

    const { displayName, email, role, isActive, isApproved, unlockAccount, password } = req.body;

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
    const changeNotes: string[] = [];

    if (displayName !== undefined) data.display_name = displayName;
    if (email !== undefined && email.toLowerCase() !== target.email) {
      const normalizedEmail = email.toLowerCase();
      const taken = await prisma.user.findUnique({ where: { email: normalizedEmail } });
      if (taken && taken.id !== id) {
        throw new HttpError(409, 'Ese email ya está en uso');
      }
      data.email = normalizedEmail;
      changeNotes.push('email');
    }
    if (role !== undefined && role !== target.role) {
      data.role = role;
      invalidateSessions = true;
      changeNotes.push(`rol=${role}`);
    }
    if (isActive !== undefined && isActive !== target.is_active) {
      data.is_active = isActive;
      invalidateSessions = true;
      changeNotes.push(isActive ? 'activado' : 'desactivado');
    }
    if (isApproved !== undefined && isApproved !== target.is_approved) {
      data.is_approved = isApproved;
      changeNotes.push(isApproved ? 'aprobado' : 'desaprobado');
      if (!isApproved) {
        invalidateSessions = true;
      }
    }
    if (unlockAccount) {
      data.failed_login_attempts = 0;
      data.locked_until = null;
      changeNotes.push('desbloqueado');
    }
    if (password) {
      data.password_hash = await bcrypt.hash(password, 12);
      data.failed_login_attempts = 0;
      data.locked_until = null;
      invalidateSessions = true;
      changeNotes.push('contraseña restablecida');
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

    await recordAuditLog({
      action: isApproved && !target.is_approved ? 'ADMIN_USER_APPROVED' : 'ADMIN_USER_UPDATED',
      target: `@${updated.username}`,
      details: changeNotes.join(', ') || 'Datos actualizados',
      req,
    });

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

    await recordAuditLog({
      action: !target.is_approved ? 'ADMIN_USER_REJECTED' : 'ADMIN_USER_DELETED',
      target: `@${target.username} (${target.email})`,
      req,
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
