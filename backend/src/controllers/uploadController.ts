import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import multer from 'multer';
import sharp from 'sharp';
import { config } from '../config';
import { HttpError } from '../lib/http';

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024, // 12 MB max upload
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype.toLowerCase())) {
      return cb(
        new HttpError(400, 'Formato de imagen no soportado. Usa JPG, PNG, WebP o AVIF') as any
      );
    }
    cb(null, true);
  },
});

export async function handleImageUpload(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file || !req.file.buffer) {
      throw new HttpError(400, 'No se ha recibido ninguna imagen');
    }

    await fs.mkdir(config.uploadsDir, { recursive: true });

    const id = crypto.randomUUID();
    const mainFilename = `${id}.webp`;
    const thumbFilename = `${id}-thumb.webp`;

    const mainPath = path.join(config.uploadsDir, mainFilename);
    const thumbPath = path.join(config.uploadsDir, thumbFilename);

    // Auto-orient mobile camera EXIF and optimize into WebP for Raspberry Pi storage & fast mobile loading
    await Promise.all([
      sharp(req.file.buffer)
        .rotate()
        .resize({
          width: 1400,
          height: 1050,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toFile(mainPath),
      sharp(req.file.buffer)
        .rotate()
        .resize({
          width: 640,
          height: 480,
          fit: 'cover',
        })
        .webp({ quality: 78 })
        .toFile(thumbPath),
    ]);

    res.status(201).json({
      imageUrl: `/uploads/${mainFilename}`,
      thumbnailUrl: `/uploads/${thumbFilename}`,
    });
  } catch (err) {
    next(err);
  }
}
