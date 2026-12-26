import type { Request, Response, NextFunction } from 'express';
import { slugify } from '@recetario/shared';
import prisma from '../db';
import { HttpError } from '../lib/http';
import { mapCategoryToDTO } from '../lib/mappers';

export async function getCategories(req: Request, res: Response, next: NextFunction) {
  try {
    const includeAll = req.query.includeAll === 'true' && req.user?.role === 'admin';

    const categories = await prisma.category.findMany({
      orderBy: [{ kind: 'asc' }, { sort_order: 'asc' }, { name: 'asc' }],
      include: {
        recipes: {
          where: includeAll ? undefined : { recipe: { status: 'published' } },
          select: { recipe_id: true },
        },
      },
    });

    res.json(categories.map((cat) => mapCategoryToDTO(cat, cat.recipes.length)));
  } catch (err) {
    next(err);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, kind, icon, description, sortOrder } = req.body;
    const baseSlug = slugify(name) || `categoria-${Date.now()}`;

    let slug = baseSlug;
    let suffix = 2;
    while (await prisma.category.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const created = await prisma.category.create({
      data: {
        name,
        slug,
        kind,
        icon: icon || 'utensils',
        description: description ?? null,
        sort_order: sortOrder ?? 0,
      },
    });

    res.status(201).json(mapCategoryToDTO(created, 0));
  } catch (err) {
    next(err);
  }
}

export async function updateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, 'ID de categoría no válido');

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Categoría no encontrada');

    const { name, kind, icon, description, sortOrder } = req.body;
    const data: any = {};

    if (name !== undefined && name !== existing.name) {
      data.name = name;
      const baseSlug = slugify(name) || existing.slug;
      let slug = baseSlug;
      let suffix = 2;
      while (true) {
        const clash = await prisma.category.findUnique({ where: { slug } });
        if (!clash || clash.id === id) break;
        slug = `${baseSlug}-${suffix++}`;
      }
      data.slug = slug;
    }
    if (kind !== undefined) data.kind = kind;
    if (icon !== undefined) data.icon = icon;
    if (description !== undefined) data.description = description;
    if (sortOrder !== undefined) data.sort_order = sortOrder;

    const updated = await prisma.category.update({
      where: { id },
      data,
    });

    res.json(mapCategoryToDTO(updated));
  } catch (err) {
    next(err);
  }
}

export async function deleteCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, 'ID de categoría no válido');

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Categoría no encontrada');

    await prisma.category.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
