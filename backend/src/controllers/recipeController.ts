import type { Request, Response, NextFunction } from 'express';
import { slugify } from '@recetario/shared';
import prisma from '../db';
import { HttpError } from '../lib/http';
import { mapRecipeDetailToDTO, mapRecipeSummaryToDTO } from '../lib/mappers';

async function generateUniqueRecipeSlug(title: string, excludeId?: number): Promise<string> {
  const base = slugify(title) || `receta-${Date.now()}`;
  let slug = base;
  let counter = 2;
  while (true) {
    const found = await prisma.recipe.findUnique({ where: { slug } });
    if (!found || (excludeId && found.id === excludeId)) {
      return slug;
    }
    slug = `${base}-${counter++}`;
  }
}

export async function listRecipes(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(48, Math.max(1, Number(req.query.pageSize || 18)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const methodSlug = typeof req.query.method === 'string' ? req.query.method.trim() : '';
    const courseSlug = typeof req.query.course === 'string' ? req.query.course.trim() : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty.trim() : '';
    const featured = req.query.featured === 'true';
    const mine = req.query.mine === 'true';
    const allAdmin = req.query.all === 'true' && req.user?.role === 'admin';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const andConditions: any[] = [];

    if (mine) {
      if (!req.user) {
        throw new HttpError(401, 'Inicia sesión para ver tus propias recetas');
      }
      andConditions.push({ author_id: req.user.id });
      if (statusFilter === 'draft' || statusFilter === 'published') {
        andConditions.push({ status: statusFilter });
      }
    } else if (allAdmin) {
      if (statusFilter === 'draft' || statusFilter === 'published') {
        andConditions.push({ status: statusFilter });
      }
    } else {
      andConditions.push({ status: 'published' });
    }

    if (featured) {
      andConditions.push({ is_featured: true });
    }

    if (difficulty === 'easy' || difficulty === 'medium' || difficulty === 'hard') {
      andConditions.push({ difficulty });
    }

    for (const slug of [methodSlug, courseSlug, categorySlug].filter(Boolean)) {
      andConditions.push({
        categories: {
          some: {
            category: { slug },
          },
        },
      });
    }

    if (search) {
      andConditions.push({
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { summary: { contains: search, mode: 'insensitive' } },
          { tips: { contains: search, mode: 'insensitive' } },
          { source_name: { contains: search, mode: 'insensitive' } },
          {
            ingredients: {
              some: { name: { contains: search, mode: 'insensitive' } },
            },
          },
        ],
      });
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const [total, recipes] = await Promise.all([
      prisma.recipe.count({ where }),
      prisma.recipe.findMany({
        where,
        orderBy: [{ is_featured: 'desc' }, { created_at: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          author: { select: { id: true, username: true, display_name: true } },
          categories: { include: { category: true } },
        },
      }),
    ]);

    res.json({
      items: recipes.map(mapRecipeSummaryToDTO),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (err) {
    next(err);
  }
}

export async function getRecipeBySlugOrId(req: Request, res: Response, next: NextFunction) {
  try {
    const param = String(req.params.slugOrId || '').trim();
    const numericId = /^\d+$/.test(param) ? Number(param) : null;

    const recipe = await prisma.recipe.findFirst({
      where: numericId ? { OR: [{ id: numericId }, { slug: param }] } : { slug: param },
      include: {
        author: { select: { id: true, username: true, display_name: true } },
        categories: { include: { category: true } },
        ingredients: true,
        steps: true,
      },
    });

    if (!recipe) {
      throw new HttpError(404, 'Receta no encontrada');
    }

    if (recipe.status === 'draft') {
      const canViewDraft =
        req.user && (req.user.role === 'admin' || req.user.id === recipe.author_id);
      if (!canViewDraft) {
        throw new HttpError(404, 'Receta no encontrada');
      }
    }

    res.json(mapRecipeDetailToDTO(recipe));
  } catch (err) {
    next(err);
  }
}

export async function createRecipe(req: Request, res: Response, next: NextFunction) {
  try {
    const authorId = req.user!.id;
    const body = req.body;

    const slug = await generateUniqueRecipeSlug(body.title);
    const totalMinutes =
      body.totalMinutes ??
      ((body.prepMinutes || 0) + (body.cookMinutes || 0) > 0
        ? (body.prepMinutes || 0) + (body.cookMinutes || 0)
        : null);

    const uniqueCategoryIds: number[] = Array.from(new Set(body.categoryIds || []));

    const created = await prisma.recipe.create({
      data: {
        slug,
        title: body.title,
        summary: body.summary || null,
        cover_image_url: body.coverImageUrl || null,
        thumbnail_url: body.thumbnailUrl || body.coverImageUrl || null,
        servings: body.servings,
        servings_unit: body.servingsUnit || 'personas',
        prep_minutes: body.prepMinutes ?? null,
        cook_minutes: body.cookMinutes ?? null,
        total_minutes: totalMinutes,
        difficulty: body.difficulty,
        status: body.status,
        is_featured: req.user!.role === 'admin' ? Boolean(body.isFeatured) : false,
        tips: body.tips || null,
        source_name: body.sourceName || null,
        source_url: body.sourceUrl || null,
        author_id: authorId,
        categories: {
          create: uniqueCategoryIds.map((category_id) => ({ category_id })),
        },
        ingredients: {
          create: body.ingredients.map((ing: any, index: number) => ({
            group_name: ing.groupName || null,
            quantity: ing.quantity ?? null,
            unit: ing.unit || null,
            name: ing.name,
            notes: ing.notes || null,
            sort_order: ing.sortOrder ?? index,
          })),
        },
        steps: {
          create: body.steps.map((st: any, index: number) => ({
            step_number: index + 1,
            title: st.title || null,
            instruction: st.instruction,
            timer_minutes: st.timerMinutes ?? null,
            robot_temp: st.robotTemp || null,
            robot_speed: st.robotSpeed || null,
            image_url: st.imageUrl || null,
          })),
        },
      },
      include: {
        author: { select: { id: true, username: true, display_name: true } },
        categories: { include: { category: true } },
        ingredients: true,
        steps: true,
      },
    });

    res.status(201).json(mapRecipeDetailToDTO(created));
  } catch (err) {
    next(err);
  }
}

export async function updateRecipe(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, 'ID de receta no válido');

    const existing = await prisma.recipe.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Receta no encontrada');

    if (req.user!.role !== 'admin' && existing.author_id !== req.user!.id) {
      throw new HttpError(403, 'No tienes permiso para editar esta receta');
    }

    const body = req.body;
    const slug =
      body.title !== existing.title
        ? await generateUniqueRecipeSlug(body.title, id)
        : existing.slug;

    const totalMinutes =
      body.totalMinutes ??
      ((body.prepMinutes || 0) + (body.cookMinutes || 0) > 0
        ? (body.prepMinutes || 0) + (body.cookMinutes || 0)
        : null);

    const uniqueCategoryIds: number[] = Array.from(new Set(body.categoryIds || []));

    const updated = await prisma.$transaction(async (tx) => {
      await tx.recipeCategory.deleteMany({ where: { recipe_id: id } });
      await tx.recipeIngredient.deleteMany({ where: { recipe_id: id } });
      await tx.recipeStep.deleteMany({ where: { recipe_id: id } });

      return tx.recipe.update({
        where: { id },
        data: {
          slug,
          title: body.title,
          summary: body.summary || null,
          cover_image_url: body.coverImageUrl || null,
          thumbnail_url: body.thumbnailUrl || body.coverImageUrl || null,
          servings: body.servings,
          servings_unit: body.servingsUnit || 'personas',
          prep_minutes: body.prepMinutes ?? null,
          cook_minutes: body.cookMinutes ?? null,
          total_minutes: totalMinutes,
          difficulty: body.difficulty,
          status: body.status,
          ...(req.user!.role === 'admin' ? { is_featured: Boolean(body.isFeatured) } : {}),
          tips: body.tips || null,
          source_name: body.sourceName || null,
          source_url: body.sourceUrl || null,
          categories: {
            create: uniqueCategoryIds.map((category_id) => ({ category_id })),
          },
          ingredients: {
            create: body.ingredients.map((ing: any, index: number) => ({
              group_name: ing.groupName || null,
              quantity: ing.quantity ?? null,
              unit: ing.unit || null,
              name: ing.name,
              notes: ing.notes || null,
              sort_order: ing.sortOrder ?? index,
            })),
          },
          steps: {
            create: body.steps.map((st: any, index: number) => ({
              step_number: index + 1,
              title: st.title || null,
              instruction: st.instruction,
              timer_minutes: st.timerMinutes ?? null,
              robot_temp: st.robotTemp || null,
              robot_speed: st.robotSpeed || null,
              image_url: st.imageUrl || null,
            })),
          },
        },
        include: {
          author: { select: { id: true, username: true, display_name: true } },
          categories: { include: { category: true } },
          ingredients: true,
          steps: true,
        },
      });
    });

    res.json(mapRecipeDetailToDTO(updated));
  } catch (err) {
    next(err);
  }
}

export async function deleteRecipe(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, 'ID de receta no válido');

    const existing = await prisma.recipe.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Receta no encontrada');

    if (req.user!.role !== 'admin' && existing.author_id !== req.user!.id) {
      throw new HttpError(403, 'No tienes permiso para eliminar esta receta');
    }

    await prisma.recipe.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
