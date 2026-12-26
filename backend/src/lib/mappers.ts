import type {
  AuditLogDTO,
  CategoryDTO,
  RecipeDetailDTO,
  RecipeSummaryDTO,
  UserDTO,
} from '@recetario/shared';

export function mapUserToDTO(user: any, recipeCount?: number): UserDTO {
  const lockedUntilDate = user.locked_until ? new Date(user.locked_until) : null;
  const isLocked = Boolean(lockedUntilDate && lockedUntilDate.getTime() > Date.now());

  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    email: user.email,
    role: user.role,
    isActive: user.is_active,
    isApproved: user.is_approved !== false,
    isLocked,
    lockedUntil: isLocked && lockedUntilDate ? lockedUntilDate.toISOString() : null,
    createdAt:
      user.created_at instanceof Date ? user.created_at.toISOString() : String(user.created_at),
    lastLoginAt: user.last_login_at
      ? user.last_login_at instanceof Date
        ? user.last_login_at.toISOString()
        : String(user.last_login_at)
      : null,
    ...(recipeCount !== undefined ? { recipeCount } : {}),
  };
}

export function mapAuditLogToDTO(entry: any): AuditLogDTO {
  return {
    id: entry.id,
    action: entry.action,
    actorId: entry.actor_id ?? null,
    actorUsername: entry.actor_username ?? null,
    target: entry.target ?? null,
    ipAddress: entry.ip_address ?? null,
    details: entry.details ?? null,
    createdAt:
      entry.created_at instanceof Date ? entry.created_at.toISOString() : String(entry.created_at),
  };
}

export function mapCategoryToDTO(cat: any, recipeCount?: number): CategoryDTO {
  return {
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    kind: cat.kind,
    icon: cat.icon,
    description: cat.description ?? null,
    sortOrder: cat.sort_order,
    ...(recipeCount !== undefined ? { recipeCount } : {}),
  };
}

export function mapRecipeSummaryToDTO(recipe: any): RecipeSummaryDTO {
  const categories: CategoryDTO[] = (recipe.categories || [])
    .map((rc: any) => (rc.category ? mapCategoryToDTO(rc.category) : null))
    .filter(Boolean)
    .sort((a: CategoryDTO, b: CategoryDTO) => a.sortOrder - b.sortOrder);

  return {
    id: recipe.id,
    slug: recipe.slug,
    title: recipe.title,
    summary: recipe.summary ?? null,
    coverImageUrl: recipe.cover_image_url ?? null,
    thumbnailUrl: recipe.thumbnail_url ?? recipe.cover_image_url ?? null,
    servings: recipe.servings,
    servingsUnit: recipe.servings_unit,
    prepMinutes: recipe.prep_minutes ?? null,
    cookMinutes: recipe.cook_minutes ?? null,
    totalMinutes:
      recipe.total_minutes ??
      ((recipe.prep_minutes || 0) + (recipe.cook_minutes || 0) || null),
    difficulty: recipe.difficulty,
    status: recipe.status,
    isFeatured: Boolean(recipe.is_featured),
    dietaryTags: Array.isArray(recipe.dietary_tags) ? recipe.dietary_tags : [],
    hasTips: Boolean(recipe.tips && recipe.tips.trim().length > 0),
    sourceName: recipe.source_name ?? null,
    sourceUrl: recipe.source_url ?? null,
    categories,
    author: {
      id: recipe.author.id,
      username: recipe.author.username,
      displayName: recipe.author.display_name,
    },
    createdAt:
      recipe.created_at instanceof Date ? recipe.created_at.toISOString() : String(recipe.created_at),
    updatedAt:
      recipe.updated_at instanceof Date ? recipe.updated_at.toISOString() : String(recipe.updated_at),
  };
}

export function mapRecipeDetailToDTO(recipe: any, relatedRecipes?: any[]): RecipeDetailDTO {
  return {
    ...mapRecipeSummaryToDTO(recipe),
    tips: recipe.tips ?? null,
    ingredients: (recipe.ingredients || [])
      .slice()
      .sort((a: any, b: any) => a.sort_order - b.sort_order || a.id - b.id)
      .map((ing: any) => ({
        id: ing.id,
        groupName: ing.group_name ?? null,
        quantity: ing.quantity ?? null,
        unit: ing.unit ?? null,
        name: ing.name,
        notes: ing.notes ?? null,
        sortOrder: ing.sort_order,
      })),
    steps: (recipe.steps || [])
      .slice()
      .sort((a: any, b: any) => a.step_number - b.step_number || a.id - b.id)
      .map((st: any) => ({
        id: st.id,
        stepNumber: st.step_number,
        title: st.title ?? null,
        instruction: st.instruction,
        timerMinutes: st.timer_minutes ?? null,
        robotTemp: st.robot_temp ?? null,
        robotSpeed: st.robot_speed ?? null,
        imageUrl: st.image_url ?? null,
      })),
    ...(relatedRecipes ? { relatedRecipes: relatedRecipes.map(mapRecipeSummaryToDTO) } : {}),
  };
}
