import type {
  AdminStatsDTO,
  AuditLogDTO,
  AuthResponseDTO,
  CategoryDTO,
  CategoryInput,
  CategoryUpdateInput,
  ImportedRecipeDraftDTO,
  PaginatedRecipesDTO,
  RecipeDetailDTO,
  RecipeInput,
  RegisterResponseDTO,
  SystemStatusDTO,
  UploadedImageDTO,
  UserDTO,
} from '@recetario/shared';

// Access token lives strictly in JS memory (never written to localStorage).
// Persistent session relies on the server-set HttpOnly; SameSite=Strict refresh cookie.
let inMemoryAccessToken: string | null = null;

// Clean up any legacy v1 localStorage tokens if present
try {
  localStorage.removeItem('recetario_access_token');
  localStorage.removeItem('recetario_refresh_token');
} catch {
  // ignore storage errors
}

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

let refreshPromise: Promise<AuthResponseDTO | null> | null = null;

export async function refreshSessionFromCookie(): Promise<AuthResponseDTO | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        if (!res.ok) {
          inMemoryAccessToken = null;
          return null;
        }
        const data = (await res.json()) as AuthResponseDTO;
        inMemoryAccessToken = data.accessToken;
        return data;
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
  const headers = new Headers(options.headers || {});

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (inMemoryAccessToken) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  const res = await fetch(path, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (
    res.status === 401 &&
    retryOn401 &&
    !path.includes('/api/auth/login') &&
    !path.includes('/api/auth/refresh')
  ) {
    const refreshed = await refreshSessionFromCookie();
    if (refreshed?.accessToken) {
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
  getSystemStatus: () => apiFetch<SystemStatusDTO>('/api/system/status', {}, false),

  setupAdmin: async (payload: {
    username: string;
    displayName: string;
    email: string;
    password: string;
    seedDemoRecipes?: boolean;
  }) => {
    const data = await apiFetch<AuthResponseDTO>(
      '/api/system/setup-admin',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      false
    );
    setAccessToken(data.accessToken);
    return data;
  },

  login: async (identifier: string, password: string) => {
    const data = await apiFetch<AuthResponseDTO>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      },
      false
    );
    setAccessToken(data.accessToken);
    return data;
  },

  register: (payload: {
    username: string;
    displayName: string;
    email: string;
    password: string;
    website?: string;
    formLoadedAt?: number;
  }) =>
    apiFetch<RegisterResponseDTO>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      false
    ),

  logout: async () => {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }).catch(() => undefined);
    setAccessToken(null);
  },

  getMe: () => apiFetch<UserDTO>('/api/auth/me'),

  updateProfile: async (payload: {
    displayName?: string;
    email?: string;
    currentPassword?: string;
    newPassword?: string;
  }) => {
    const data = await apiFetch<{ user: UserDTO; accessToken?: string }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (data.accessToken) {
      setAccessToken(data.accessToken);
    }
    return data;
  },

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

  importRecipeUrl: (url: string) =>
    apiFetch<ImportedRecipeDraftDTO>('/api/recipes/import-url', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),

  importRecipeVideo: (file: File, sourceUrl?: string) => {
    const form = new FormData();
    form.append('video', file);
    if (sourceUrl && sourceUrl.trim()) {
      form.append('sourceUrl', sourceUrl.trim());
    }
    return apiFetch<ImportedRecipeDraftDTO>('/api/recipes/import-video', {
      method: 'POST',
      body: form,
    });
  },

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
    allowSearchIndexing?: boolean;
    siteTitle?: string;
    siteSubtitle?: string;
    geminiApiKey?: string | null;
    geminiModel?: string;
  }) =>
    apiFetch<AdminStatsDTO>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listAuditLogs: () => apiFetch<AuditLogDTO[]>('/api/admin/audit-logs'),

  downloadBackupZip: async () => {
    let token = getAccessToken();
    if (!token) {
      const refreshed = await refreshSessionFromCookie();
      token = refreshed?.accessToken || null;
    }
    const res = await fetch('/api/admin/backup/export', {
      method: 'GET',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error('No se pudo generar el archivo de copia de seguridad');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `recetario-backup-${stamp}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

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
      unlockAccount?: boolean;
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
