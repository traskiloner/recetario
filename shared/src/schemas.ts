import { z } from 'zod';

export const userRoleSchema = z.enum(['admin', 'author']);
export type UserRole = z.infer<typeof userRoleSchema>;

export const categoryKindSchema = z.enum(['method', 'course']);
export type CategoryKind = z.infer<typeof categoryKindSchema>;

export const recipeDifficultySchema = z.enum(['easy', 'medium', 'hard']);
export type RecipeDifficulty = z.infer<typeof recipeDifficultySchema>;

export const recipeStatusSchema = z.enum(['draft', 'published']);
export type RecipeStatus = z.infer<typeof recipeStatusSchema>;

export const DIETARY_TAG_OPTIONS = [
  'tupper',
  'congelable',
  'sin-gluten',
  'sin-lactosa',
  'vegetariano',
  'vegano',
  'ligero',
  'ninos',
] as const;

export const DIETARY_TAG_LABELS: Record<string, string> = {
  tupper: 'Tupper / Batch cooking',
  congelable: 'Se puede congelar',
  'sin-gluten': 'Sin gluten',
  'sin-lactosa': 'Sin lactosa',
  vegetariano: 'Vegetariano',
  vegano: 'Vegano',
  ligero: 'Ligero / Saludable',
  ninos: 'Ideal niños',
};

// ========================
// Auth & User Schemas
// ========================

export const setupAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'El nombre de usuario debe tener al menos 3 caracteres')
    .max(40)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Solo letras, números, puntos, guiones y guion bajo'),
  displayName: z.string().trim().min(2, 'Indica tu nombre visible').max(80),
  email: z.string().trim().email('Introduce un email válido').max(120),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(128),
});

export const registerSchema = setupAdminSchema.extend({
  // Anti-spam honeypot (must remain empty) & client form render timestamp
  website: z.string().max(200).optional(),
  formLoadedAt: z.number().int().optional(),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Introduce tu email o usuario'),
  password: z.string().min(1, 'Introduce tu contraseña'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email('Email no válido').max(120).optional(),
  currentPassword: z.string().optional(),
  newPassword: z
    .string()
    .min(8, 'La nueva contraseña debe tener al menos 8 caracteres')
    .max(128)
    .optional(),
});

export const adminCreateUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Solo letras, números, puntos, guiones y guion bajo'),
  displayName: z.string().trim().min(2).max(80),
  email: z.string().trim().email('Email no válido').max(120),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(128),
  role: userRoleSchema.default('author'),
});

export const adminUpdateUserSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().max(120).optional(),
  role: userRoleSchema.optional(),
  isActive: z.boolean().optional(),
  isApproved: z.boolean().optional(),
  unlockAccount: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
});

export const adminSettingsSchema = z.object({
  allowPublicRegistration: z.boolean().optional(),
  allowSearchIndexing: z.boolean().optional(),
  siteTitle: z.string().trim().min(2).max(80).optional(),
  siteSubtitle: z.string().trim().max(160).optional(),
  geminiApiKey: z.string().trim().max(250).optional().nullable(),
  geminiModel: z.string().trim().min(3).max(80).optional(),
});

// ========================
// Category Schemas
// ========================

export const categoryInputSchema = z.object({
  name: z.string().trim().min(2, 'El nombre es obligatorio').max(60),
  kind: categoryKindSchema,
  icon: z.string().trim().max(40).default('utensils'),
  description: z.string().trim().max(180).optional().nullable(),
  sortOrder: z.number().int().min(0).max(999).default(0),
});

export const categoryUpdateSchema = categoryInputSchema.partial();

// ========================
// Recipe & URL Import Schemas
// ========================

export const importRecipeUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .url('Introduce una URL válida (https://...)')
    .max(500)
    .refine((val) => /^https?:\/\/.+/i.test(val), 'La URL debe usar http:// o https://'),
});

export const recipeIngredientInputSchema = z.object({
  groupName: z.string().trim().max(80).optional().nullable(),
  quantity: z.number().positive().max(99999).optional().nullable(),
  unit: z.string().trim().max(40).optional().nullable(),
  name: z.string().trim().min(1, 'El nombre del ingrediente es obligatorio').max(140),
  notes: z.string().trim().max(140).optional().nullable(),
  sortOrder: z.number().int().min(0).default(0),
});

export const recipeStepInputSchema = z.object({
  stepNumber: z.number().int().min(1),
  title: z.string().trim().max(100).optional().nullable(),
  instruction: z.string().trim().min(2, 'Describe el paso de elaboración').max(4000),
  timerMinutes: z.number().int().min(1).max(1440).optional().nullable(),
  robotTemp: z.string().trim().max(40).optional().nullable(),
  robotSpeed: z.string().trim().max(60).optional().nullable(),
  imageUrl: z.string().trim().max(300).optional().nullable(),
});

const optionalUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => !val || /^https?:\/\/.+/i.test(val),
    'La URL de la fuente debe empezar por http:// o https://'
  )
  .optional()
  .nullable();

export const recipeInputSchema = z.object({
  title: z.string().trim().min(3, 'El título debe tener al menos 3 caracteres').max(140),
  summary: z.string().trim().max(400).optional().nullable(),
  coverImageUrl: z.string().trim().max(300).optional().nullable(),
  thumbnailUrl: z.string().trim().max(300).optional().nullable(),
  servings: z.number().int().min(1, 'Indica al menos 1 ración/persona').max(200).default(4),
  servingsUnit: z.string().trim().min(1).max(30).default('personas'),
  prepMinutes: z.number().int().min(0).max(2880).optional().nullable(),
  cookMinutes: z.number().int().min(0).max(2880).optional().nullable(),
  totalMinutes: z.number().int().min(0).max(5760).optional().nullable(),
  difficulty: recipeDifficultySchema.default('easy'),
  status: recipeStatusSchema.default('published'),
  isFeatured: z.boolean().default(false),
  dietaryTags: z.array(z.string().trim().max(40)).max(12).default([]),
  tips: z.string().trim().max(4000).optional().nullable(),
  sourceName: z.string().trim().max(140).optional().nullable(),
  sourceUrl: optionalUrlSchema,
  categoryIds: z.array(z.number().int().positive()).default([]),
  ingredients: z
    .array(recipeIngredientInputSchema)
    .min(1, 'Añade al menos un ingrediente'),
  steps: z.array(recipeStepInputSchema).min(1, 'Añade al menos un paso de elaboración'),
});

export type SetupAdminInput = z.infer<typeof setupAdminSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
export type AdminSettingsInput = z.infer<typeof adminSettingsSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
export type ImportRecipeUrlInput = z.infer<typeof importRecipeUrlSchema>;
export type RecipeIngredientInput = z.infer<typeof recipeIngredientInputSchema>;
export type RecipeStepInput = z.infer<typeof recipeStepInputSchema>;
export type RecipeInput = z.infer<typeof recipeInputSchema>;
