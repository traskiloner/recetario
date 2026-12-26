import type { Request, Response, NextFunction } from 'express';
import { formatDuration } from '@recetario/shared';
import prisma from '../db';
import { config } from '../config';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates lightweight OpenGraph HTML for social messengers (WhatsApp, Telegram, X, Discord)
 * when sharing a recipe link on recetario.traskiloner.com.
 */
export async function renderRecipeOpenGraph(req: Request, res: Response, next: NextFunction) {
  try {
    const slug = String(req.params.slug || '').trim();
    const recipe = await prisma.recipe.findFirst({
      where: { slug, status: 'published' },
      include: { categories: { include: { category: true } } },
    });

    const canonicalUrl = `${config.siteUrl}/receta/${encodeURIComponent(slug)}`;

    if (!recipe) {
      res.redirect(302, config.siteUrl);
      return;
    }

    const title = `${recipe.title} — Recetario`;
    const metaParts: string[] = [];
    if (recipe.total_minutes) metaParts.push(`⏱ ${formatDuration(recipe.total_minutes)}`);
    metaParts.push(`🍽 ${recipe.servings} ${recipe.servings_unit}`);
    const catNames = recipe.categories.map((c) => c.category.name).join(' · ');
    if (catNames) metaParts.push(catNames);

    const description = [metaParts.join(' | '), recipe.summary || 'Receta casera paso a paso']
      .filter(Boolean)
      .join(' — ');

    const imageUrl = recipe.cover_image_url
      ? recipe.cover_image_url.startsWith('http')
        ? recipe.cover_image_url
        : `${config.siteUrl}${recipe.cover_image_url}`
      : `${config.siteUrl}/pwa-512x512.svg`;

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="Recetario" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(imageUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta http-equiv="refresh" content="0;url=${escapeHtml(canonicalUrl)}" />
</head>
<body>
  <p>Redirigiendo a <a href="${escapeHtml(canonicalUrl)}">${escapeHtml(recipe.title)}</a>...</p>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    next(err);
  }
}
