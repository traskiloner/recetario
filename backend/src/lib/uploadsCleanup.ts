import fs from 'fs/promises';
import path from 'path';
import prisma from '../db';
import { config } from '../config';
import { logger } from '../logger';

const SAFE_UPLOAD_REGEX = /^\/uploads\/([a-zA-Z0-9_-]+\.webp)$/;

export function collectRecipeUploadUrls(recipe: {
  cover_image_url?: string | null;
  thumbnail_url?: string | null;
  steps?: Array<{ image_url?: string | null }>;
}): string[] {
  const urls = new Set<string>();
  if (recipe.cover_image_url && SAFE_UPLOAD_REGEX.test(recipe.cover_image_url)) {
    urls.add(recipe.cover_image_url);
  }
  if (recipe.thumbnail_url && SAFE_UPLOAD_REGEX.test(recipe.thumbnail_url)) {
    urls.add(recipe.thumbnail_url);
  }
  for (const st of recipe.steps || []) {
    if (st.image_url && SAFE_UPLOAD_REGEX.test(st.image_url)) {
      urls.add(st.image_url);
      // Also consider companion -thumb.webp if any
      const thumbCandidate = st.image_url.replace(/\.webp$/, '-thumb.webp');
      if (!st.image_url.endsWith('-thumb.webp')) {
        urls.add(thumbCandidate);
      }
    }
  }
  return Array.from(urls);
}

/**
 * Safely deletes local `/uploads/*.webp` files that are no longer referenced by any recipe or step.
 */
export async function cleanupOrphanUploadUrls(candidateUrls: string[]) {
  const uniqueUrls = Array.from(
    new Set(candidateUrls.filter((u) => SAFE_UPLOAD_REGEX.test(u)))
  );
  if (uniqueUrls.length === 0) return;

  const baseDir = path.resolve(config.uploadsDir);

  for (const url of uniqueUrls) {
    try {
      const match = SAFE_UPLOAD_REGEX.exec(url);
      if (!match) continue;
      const filename = match[1];

      const [recipeRefs, stepRefs] = await Promise.all([
        prisma.recipe.count({
          where: {
            OR: [{ cover_image_url: url }, { thumbnail_url: url }],
          },
        }),
        prisma.recipeStep.count({
          where: { image_url: url },
        }),
      ]);

      if (recipeRefs > 0 || stepRefs > 0) {
        continue; // Still used by another recipe (e.g. duplicated version)
      }

      const targetPath = path.resolve(baseDir, filename);
      if (!targetPath.startsWith(baseDir + path.sep)) {
        continue;
      }

      await fs.unlink(targetPath).catch(() => undefined);
    } catch (err) {
      logger.warn({ err, url }, 'Could not clean up orphan upload file');
    }
  }
}
