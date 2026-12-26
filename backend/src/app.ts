import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { z, ZodError } from 'zod';
import {
  setupAdminSchema,
  loginSchema,
  registerSchema,
  refreshSchema,
  updateProfileSchema,
  categoryInputSchema,
  categoryUpdateSchema,
  recipeInputSchema,
  adminCreateUserSchema,
  adminUpdateUserSchema,
  adminSettingsSchema,
} from '@recetario/shared';
import { config } from './config';
import { logger } from './logger';
import { HttpError } from './lib/http';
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
  createRecipe,
  updateRecipe,
  deleteRecipe,
} from './controllers/recipeController';
import { uploadMiddleware, handleImageUpload } from './controllers/uploadController';
import {
  getAdminStats,
  updateAdminSettings,
  listUsers,
  adminCreateUser,
  adminUpdateUser,
  adminDeleteUser,
} from './controllers/adminController';
import { renderRecipeOpenGraph } from './controllers/ogController';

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

  app.use(express.json({ limit: '2mb' }));

  // Healthcheck for Docker & Portainer
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'recetario-backend' });
  });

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
    max: config.nodeEnv === 'test' ? 1000 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' },
  });

  // System & Setup
  app.get('/api/system/status', getSystemStatus);
  app.post(
    '/api/system/setup-admin',
    authLimiter,
    validateBody(setupAdminSchema.extend({ seedDemoRecipes: z.boolean().optional() })),
    setupInitialAdmin
  );

  // Auth
  app.post('/api/auth/login', authLimiter, validateBody(loginSchema), login);
  app.post('/api/auth/register', authLimiter, validateBody(registerSchema), register);
  app.post('/api/auth/refresh', validateBody(refreshSchema), refresh);
  app.post('/api/auth/logout', logout);
  app.get('/api/auth/me', authMiddleware, getMe);
  app.put('/api/auth/profile', authMiddleware, validateBody(updateProfileSchema), updateProfile);

  // Public & Author Recipes / Categories
  app.get('/api/categories', optionalAuthMiddleware, getCategories);
  app.get('/api/recipes', optionalAuthMiddleware, listRecipes);
  app.get('/api/recipes/:slugOrId', optionalAuthMiddleware, getRecipeBySlugOrId);
  app.post('/api/recipes', authMiddleware, validateBody(recipeInputSchema), createRecipe);
  app.put('/api/recipes/:id', authMiddleware, validateBody(recipeInputSchema), updateRecipe);
  app.delete('/api/recipes/:id', authMiddleware, deleteRecipe);

  // Image Uploads (WebP optimization via sharp)
  app.post(
    '/api/uploads/image',
    authMiddleware,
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
          return res.status(400).json({ error: 'La imagen supera el límite máximo de 12 MB' });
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
