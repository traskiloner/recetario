import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { z, ZodError } from 'zod';
import {
  setupAdminSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
  categoryInputSchema,
  categoryUpdateSchema,
  importRecipeUrlSchema,
  recipeInputSchema,
  adminCreateUserSchema,
  adminUpdateUserSchema,
  adminSettingsSchema,
} from '@recetario/shared';
import { config } from './config';
import { logger } from './logger';
import { HttpError } from './lib/http';
import { getClientIp } from './lib/audit';
import { validateBody } from './middlewares/validate';
import {
  authMiddleware,
  optionalAuthMiddleware,
  adminMiddleware,
} from './middlewares/auth';
import {
  getSystemStatus,
  setupInitialAdmin,
  register,
  login,
  refresh,
  logout,
  getMe,
  updateProfile,
} from './controllers/authController';
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from './controllers/categoryController';
import {
  listRecipes,
  getRecipeBySlugOrId,
  importRecipeUrlHandler,
  importRecipeVideoHandler,
  videoUploadMiddleware,
  createRecipe,
  updateRecipe,
  deleteRecipe,
} from './controllers/recipeController';
import { uploadMiddleware, handleImageUpload } from './controllers/uploadController';
import {
  getAdminStats,
  updateAdminSettings,
  listAuditLogs,
  exportFullBackupZip,
  listUsers,
  adminCreateUser,
  adminUpdateUser,
  adminDeleteUser,
} from './controllers/adminController';
import { renderRecipeOpenGraph } from './controllers/ogController';
import { renderRobotsTxt, renderSitemapXml } from './controllers/seoController';

export function createApp() {
  const app = express();

  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || !config.isProduction || config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new HttpError(403, 'Origen no permitido por CORS'));
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  // Healthcheck for Docker & Portainer
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'recetario-backend' });
  });

  // SEO & Crawler endpoints
  app.get('/robots.txt', renderRobotsTxt);
  app.get('/sitemap.xml', renderSitemapXml);

  // Static serving for optimized WebP recipe photos
  app.use(
    '/uploads',
    express.static(config.uploadsDir, {
      maxAge: '30d',
      immutable: true,
      fallthrough: false,
    })
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: config.nodeEnv === 'test' ? 1000 : 25,
    keyGenerator: (req) => getClientIp(req),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos de acceso. Espera unos minutos e inténtalo de nuevo.' },
  });

  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: config.nodeEnv === 'test' ? 1000 : 4,
    keyGenerator: (req) => getClientIp(req),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Se ha alcanzado el límite de solicitudes de registro desde tu conexión. Inténtalo más tarde.',
    },
  });

  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: config.nodeEnv === 'test' ? 1000 : 30,
    keyGenerator: (req) => `${req.user?.id || getClientIp(req)}`,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas imágenes subidas seguidas. Espera unos minutos.' },
  });

  const aiVideoLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: config.nodeEnv === 'test' ? 1000 : 15,
    keyGenerator: (req) => `${req.user?.id || getClientIp(req)}`,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Has alcanzado el límite horario de análisis de vídeos con IA (15/hora). Inténtalo más tarde.',
    },
  });

  // System & Setup
  app.get('/api/system/status', getSystemStatus);
  app.post(
    '/api/system/setup-admin',
    authLimiter,
    validateBody(setupAdminSchema.extend({ seedDemoRecipes: z.boolean().optional() })),
    setupInitialAdmin
  );

  // Auth (uses HttpOnly cookie for refresh token)
  app.post('/api/auth/login', authLimiter, validateBody(loginSchema), login);
  app.post('/api/auth/register', registerLimiter, validateBody(registerSchema), register);
  app.post('/api/auth/refresh', refresh);
  app.post('/api/auth/logout', logout);
  app.get('/api/auth/me', authMiddleware, getMe);
  app.put('/api/auth/profile', authMiddleware, validateBody(updateProfileSchema), updateProfile);

  // Public & Author Recipes / Categories
  app.get('/api/categories', optionalAuthMiddleware, getCategories);
  app.get('/api/recipes', optionalAuthMiddleware, listRecipes);
  app.post(
    '/api/recipes/import-url',
    authMiddleware,
    aiVideoLimiter,
    validateBody(importRecipeUrlSchema),
    importRecipeUrlHandler
  );
  app.post(
    '/api/recipes/import-video',
    authMiddleware,
    aiVideoLimiter,
    videoUploadMiddleware.single('video'),
    importRecipeVideoHandler
  );
  app.get('/api/recipes/:slugOrId', optionalAuthMiddleware, getRecipeBySlugOrId);
  app.post('/api/recipes', authMiddleware, validateBody(recipeInputSchema), createRecipe);
  app.put('/api/recipes/:id', authMiddleware, validateBody(recipeInputSchema), updateRecipe);
  app.delete('/api/recipes/:id', authMiddleware, deleteRecipe);

  // Image Uploads (WebP optimization via sharp + image-bomb protection)
  app.post(
    '/api/uploads/image',
    authMiddleware,
    uploadLimiter,
    uploadMiddleware.single('image'),
    handleImageUpload
  );

  // OpenGraph preview for WhatsApp/Telegram bots
  app.get('/api/og/receta/:slug', renderRecipeOpenGraph);

  // Admin Portal endpoints
  app.get('/api/admin/stats', authMiddleware, adminMiddleware, getAdminStats);
  app.put(
    '/api/admin/settings',
    authMiddleware,
    adminMiddleware,
    validateBody(adminSettingsSchema),
    updateAdminSettings
  );
  app.get('/api/admin/audit-logs', authMiddleware, adminMiddleware, listAuditLogs);
  app.get('/api/admin/backup/export', authMiddleware, adminMiddleware, exportFullBackupZip);
  app.get('/api/admin/users', authMiddleware, adminMiddleware, listUsers);
  app.post(
    '/api/admin/users',
    authMiddleware,
    adminMiddleware,
    validateBody(adminCreateUserSchema),
    adminCreateUser
  );
  app.put(
    '/api/admin/users/:id',
    authMiddleware,
    adminMiddleware,
    validateBody(adminUpdateUserSchema),
    adminUpdateUser
  );
  app.delete('/api/admin/users/:id', authMiddleware, adminMiddleware, adminDeleteUser);

  app.post(
    '/api/admin/categories',
    authMiddleware,
    adminMiddleware,
    validateBody(categoryInputSchema),
    createCategory
  );
  app.put(
    '/api/admin/categories/:id',
    authMiddleware,
    adminMiddleware,
    validateBody(categoryUpdateSchema),
    updateCategory
  );
  app.delete('/api/admin/categories/:id', authMiddleware, adminMiddleware, deleteCategory);

  // Global error handler
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err instanceof ZodError) {
        const firstIssue = err.issues[0];
        return res.status(400).json({
          error: firstIssue?.message || 'Datos de entrada no válidos',
          issues: err.issues,
        });
      }

      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          const isVideo = _req.path.includes('import-video');
          return res.status(400).json({
            error: isVideo
              ? 'El vídeo supera el límite máximo de 60 MB'
              : 'La imagen supera el límite máximo de 12 MB',
          });
        }
        return res.status(400).json({ error: err.message });
      }

      if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.message });
      }

      if ((err as any)?.statusCode === 404) {
        return res.status(404).json({ error: 'Recurso no encontrado' });
      }

      logger.error({ err }, 'Unhandled API error');
      return res.status(500).json({ error: 'Error interno del servidor' });
    }
  );

  return app;
}

export default createApp;
