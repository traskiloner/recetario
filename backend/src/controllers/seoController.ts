import type { Request, Response, NextFunction } from 'express';
import prisma from '../db';
import { config } from '../config';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function renderRobotsTxt(_req: Request, res: Response, next: NextFunction) {
  try {
    const setting = await prisma.appSetting.findUnique({
      where: { key: 'allow_search_indexing' },
    });
    const allowIndexing = !setting || setting.value !== 'false';

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');

    if (!allowIndexing) {
      res.send(
        [
          'User-agent: *',
          'Disallow: /',
          '',
          'User-agent: GPTBot',
          'Disallow: /',
          '',
          'User-agent: CCBot',
          'Disallow: /',
        ].join('\n')
      );
      return;
    }

    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /admin',
        'Disallow: /login',
        'Disallow: /setup',
        'Disallow: /nueva-receta',
        'Disallow: /editar-receta/',
        'Disallow: /mis-recetas',
        'Disallow: /perfil',
        '',
        `Sitemap: ${config.siteUrl}/sitemap.xml`,
      ].join('\n')
    );
  } catch (err) {
    next(err);
  }
}

export async function renderSitemapXml(_req: Request, res: Response, next: NextFunction) {
  try {
    const setting = await prisma.appSetting.findUnique({
      where: { key: 'allow_search_indexing' },
    });
    const allowIndexing = !setting || setting.value !== 'false';

    const recipes = allowIndexing
      ? await prisma.recipe.findMany({
          where: { status: 'published' },
          select: { slug: true, updated_at: true },
          orderBy: { updated_at: 'desc' },
        })
      : [];

    const urls = [
      `  <url>\n    <loc>${escapeXml(config.siteUrl)}/</loc>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>`,
      ...recipes.map((r) => {
        const loc = `${config.siteUrl}/receta/${encodeURIComponent(r.slug)}`;
        const lastmod =
          r.updated_at instanceof Date
            ? r.updated_at.toISOString()
            : new Date().toISOString();
        return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
      }),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  } catch (err) {
    next(err);
  }
}
