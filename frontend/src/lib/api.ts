import type {
  AdminStatsDTO,
  AuthResponseDTO,
  CategoryDTO,
  CategoryInput,
  CategoryUpdateInput,
  PaginatedRecipesDTO,
  RecipeDetailDTO,
  RecipeInput,
  RegisterResponseDTO,
  SystemStatusDTO,
  UploadedImageDTO,
  UserDTO,
} from '@recetario/shared';

const ACCESS_TOKEN_KEY = 'recetario_access_token';
const REFRESH_TOKEN_KEY = 'recetario_refresh_token';

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

export function setStoredTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearStoredTokens() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          clearStoredTokens();
          return null;
        }
        const data = (await res.json()) as AuthResponseDTO;
        setStoredTokens(data.accessToken, data.refreshToken);
        return data.accessToken;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const { accessToken } = getStoredTokens();
  const headers = new Headers(options.headers || {});

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (res.status === 401 && retryOn401 && !path.includes('/api/auth/login')) {
    const newAccess = await tryRefreshAccessToken();
    if (newAccess) {
      return apiFetch<T>(path, options, false);
    }
  }

  if (!res.ok) {
    let message = 'Ha ocurrido un error en la petición';
    try {
      const errBody = await res.json();
      if (errBody?.error) message = errBody.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export const api = {
  getSystemStatus: () => apiFetch<SystemStatusDTO>('/api/system/status'),

  setupAdmin: (payload: {
    username: string;
    displayName: string;
    email: string;
    password: string;
    seedDemoRecipes?: boolean;
  }) =>
    apiFetch<AuthResponseDTO>('/api/system/setup-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (identifier: string, password: string) =>
    apiFetch<AuthResponseDTO>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),

  register: (payload: {
    username: string;
    displayName: string;
    email: string;
    password: string;
  }) =>
    apiFetch<RegisterResponseDTO>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: async () => {
    const { refreshToken } = getStoredTokens();
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => undefined);
    clearStoredTokens();
  },

  getMe: () => apiFetch<UserDTO>('/api/auth/me'),

  updateProfile: (payload: {
    displayName?: string;
    email?: string;
    currentPassword?: string;
    newPassword?: string;
  }) =>
    apiFetch<{ user: UserDTO; accessToken?: string; refreshToken?: string }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getCategories: (includeAll = false) =>
    apiFetch<CategoryDTO[]>(`/api/categories${includeAll ? '?includeAll=true' : ''}`),

  listRecipes: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') {
        qs.set(k, String(v));
      }
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<PaginatedRecipesDTO>(`/api/recipes${suffix}`);
  },

  getRecipe: (slugOrId: string | number) =>
    apiFetch<RecipeDetailDTO>(`/api/recipes/${encodeURIComponent(String(slugOrId))}`),

  createRecipe: (payload: RecipeInput) =>
    apiFetch<RecipeDetailDTO>('/api/recipes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRecipe: (id: number, payload: RecipeInput) =>
    apiFetch<RecipeDetailDTO>(`/api/recipes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteRecipe: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/recipes/${id}`, {
      method: 'DELETE',
    }),

  uploadImage: (file: File) => {
    const form = new FormData();
    form.append('image', file);
    return apiFetch<UploadedImageDTO>('/api/uploads/image', {
      method: 'POST',
      body: form,
    });
  },

  // Admin endpoints
  getAdminStats: () => apiFetch<AdminStatsDTO>('/api/admin/stats'),

  updateAdminSettings: (payload: {
    allowPublicRegistration?: boolean;
    siteTitle?: string;
    siteSubtitle?: string;
  }) =>
    apiFetch<AdminStatsDTO>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listUsers: () => apiFetch<UserDTO[]>('/api/admin/users'),

  adminCreateUser: (payload: {
    username: string;
    displayName: string;
    email: string;
    password: string;
    role: 'admin' | 'author';
  }) =>
    apiFetch<UserDTO>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateUser: (
    id: number,
    payload: {
      displayName?: string;
      email?: string;
      role?: 'admin' | 'author';
      isActive?: boolean;
      isApproved?: boolean;
      password?: string;
    }
  ) =>
    apiFetch<UserDTO>(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminDeleteUser: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/users/${id}`, {
      method: 'DELETE',
    }),

  adminCreateCategory: (payload: CategoryInput) =>
    apiFetch<CategoryDTO>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateCategory: (id: number, payload: CategoryUpdateInput) =>
    apiFetch<CategoryDTO>(`/api/admin/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminDeleteCategory: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/categories/${id}`, {
      method: 'DELETE',
    }),
};
