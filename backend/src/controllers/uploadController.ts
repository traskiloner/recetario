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

// Max 40 Megapixels (~8000x5000) to protect Raspberry Pi RAM from decompression/image bombs
const MAX_INPUT_PIXELS = 40_000_000;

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

    // Validate image header & pixel dimensions before allocating resize pipelines
    try {
      await sharp(req.file.buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    } catch (metaErr: any) {
      if (String(metaErr?.message || '').includes('pixel limit')) {
        throw new HttpError(400, 'La imagen supera las dimensiones máximas permitidas (40 MP)');
      }
      throw new HttpError(400, 'El archivo subido no es una imagen válida');
    }

    const id = crypto.randomUUID();
    const mainFilename = `${id}.webp`;
    const thumbFilename = `${id}-thumb.webp`;

    const mainPath = path.join(config.uploadsDir, mainFilename);
    const thumbPath = path.join(config.uploadsDir, thumbFilename);

    // Auto-orient EXIF, strip private GPS/camera EXIF metadata, and encode into lightweight WebP
    await Promise.all([
      sharp(req.file.buffer, { limitInputPixels: MAX_INPUT_PIXELS })
        .rotate()
        .resize({
          width: 1400,
          height: 1050,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toFile(mainPath),
      sharp(req.file.buffer, { limitInputPixels: MAX_INPUT_PIXELS })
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
