export {
  userRoleSchema,
  categoryKindSchema,
  recipeDifficultySchema,
  recipeStatusSchema,
  setupAdminSchema,
  registerSchema,
  loginSchema,
  refreshSchema,
  updateProfileSchema,
  adminCreateUserSchema,
  adminUpdateUserSchema,
  adminSettingsSchema,
  categoryInputSchema,
  categoryUpdateSchema,
  recipeIngredientInputSchema,
  recipeStepInputSchema,
  recipeInputSchema,
} from './schemas';
export type {
  UserRole,
  CategoryKind,
  RecipeDifficulty,
  RecipeStatus,
  SetupAdminInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
  AdminCreateUserInput,
  AdminUpdateUserInput,
  AdminSettingsInput,
  CategoryInput,
  CategoryUpdateInput,
  RecipeIngredientInput,
  RecipeStepInput,
  RecipeInput,
} from './schemas';
export {
  slugify,
  scaleQuantity,
  formatQuantity,
  formatDuration,
  detectSourcePlatform,
} from './utils';
export type { SourcePlatform } from './utils';

import type {
  UserRole,
  CategoryKind,
  RecipeDifficulty,
  RecipeStatus,
} from './schemas';

export interface UserDTO {
  id: number;
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  isApproved: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
  recipeCount?: number;
}

export interface RegisterResponseDTO {
  pendingApproval: boolean;
  message: string;
}

export interface AuthResponseDTO {
  user: UserDTO;
  accessToken: string;
  refreshToken: string;
}

export interface SystemStatusDTO {
  needsAdminSetup: boolean;
  allowPublicRegistration: boolean;
  siteTitle: string;
  siteSubtitle: string;
}

export interface CategoryDTO {
  id: number;
  name: string;
  slug: string;
  kind: CategoryKind;
  icon: string;
  description: string | null;
  sortOrder: number;
  recipeCount?: number;
}

export interface RecipeIngredientDTO {
  id: number;
  groupName: string | null;
  quantity: number | null;
  unit: string | null;
  name: string;
  notes: string | null;
  sortOrder: number;
}

export interface RecipeStepDTO {
  id: number;
  stepNumber: number;
  title: string | null;
  instruction: string;
  timerMinutes: number | null;
  robotTemp: string | null;
  robotSpeed: string | null;
  imageUrl: string | null;
}

export interface RecipeAuthorDTO {
  id: number;
  username: string;
  displayName: string;
}

export interface RecipeSummaryDTO {
  id: number;
  slug: string;
  title: string;
  summary: string | null;
  coverImageUrl: string | null;
  thumbnailUrl: string | null;
  servings: number;
  servingsUnit: string;
  prepMinutes: number | null;
  cookMinutes: number | null;
  totalMinutes: number | null;
  difficulty: RecipeDifficulty;
  status: RecipeStatus;
  isFeatured: boolean;
  hasTips: boolean;
  sourceName: string | null;
  sourceUrl: string | null;
  categories: CategoryDTO[];
  author: RecipeAuthorDTO;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeDetailDTO extends RecipeSummaryDTO {
  tips: string | null;
  ingredients: RecipeIngredientDTO[];
  steps: RecipeStepDTO[];
}

export interface PaginatedRecipesDTO {
  items: RecipeSummaryDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminStatsDTO {
  totalRecipes: number;
  publishedRecipes: number;
  draftRecipes: number;
  totalUsers: number;
  pendingUsers: number;
  totalCategories: number;
  allowPublicRegistration: boolean;
  siteTitle: string;
  siteSubtitle: string;
}

export interface UploadedImageDTO {
  imageUrl: string;
  thumbnailUrl: string;
}
