import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  FolderKanban,
  KeyRound,
  Loader2,
  Plus,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminStatsDTO,
  CategoryDTO,
  CategoryKind,
  UserDTO,
  UserRole,
} from '@recetario/shared';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  AVAILABLE_CATEGORY_ICONS,
  CategoryIcon,
} from '../components/CategoryIcon';

export function AdminPage() {
  const { user: currentUser, refreshSystemStatus } = useAuth();

  const [tab, setTab] = useState<'overview' | 'users' | 'categories'>('overview');
  const [stats, setStats] = useState<AdminStatsDTO | null>(null);
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Site settings state
  const [allowPublicRegistration, setAllowPublicRegistration] = useState(true);
  const [siteTitle, setSiteTitle] = useState('recetario');
  const [siteSubtitle, setSiteSubtitle] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Create user state
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('author');
  const [creatingUser, setCreatingUser] = useState(false);

  // Create category state
  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState<CategoryKind>('method');
  const [catIcon, setCatIcon] = useState('hand');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState('10');
  const [creatingCat, setCreatingCat] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const [st, us, cats] = await Promise.all([
        api.getAdminStats(),
        api.listUsers(),
        api.getCategories(true),
      ]);
      setStats(st);
      setAllowPublicRegistration(st.allowPublicRegistration);
      setSiteTitle(st.siteTitle);
      setSiteSubtitle(st.siteSubtitle);
      setUsers(us);
      setCategories(cats);
    } catch (err: any) {
      setError(err.message || 'Error cargando panel de administración');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function notify(msg: string) {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3000);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSavingSettings(true);
    try {
      const updated = await api.updateAdminSettings({
        allowPublicRegistration,
        siteTitle,
        siteSubtitle,
      });
      setStats(updated);
      await refreshSystemStatus();
      notify('Configuración del recetario guardada');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setCreatingUser(true);
    try {
      const created = await api.adminCreateUser({
        username: newUsername,
        displayName: newDisplayName,
        email: newEmail,
        password: newPassword,
        role: newRole,
      });
      setUsers((prev) => [...prev, created]);
      setNewUsername('');
      setNewDisplayName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('author');
      notify(`Usuario @${created.username} creado y aprobado`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleApproveUser(u: UserDTO) {
    setError('');
    try {
      const updated = await api.adminUpdateUser(u.id, {
        isApproved: true,
        isActive: true,
      });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
      setStats((prev) =>
        prev ? { ...prev, pendingUsers: Math.max(0, prev.pendingUsers - 1) } : prev
      );
      notify(`Cuenta de ${u.displayName} (@${u.username}) aprobada`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleRejectUser(u: UserDTO) {
    if (
      !window.confirm(
        `¿Rechazar y eliminar la solicitud de cuenta de ${u.displayName} (@${u.username})?`
      )
    ) {
      return;
    }
    try {
      await api.adminDeleteUser(u.id);
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
      setStats((prev) =>
        prev
          ? {
              ...prev,
              totalUsers: Math.max(0, prev.totalUsers - 1),
              pendingUsers: Math.max(0, prev.pendingUsers - 1),
            }
          : prev
      );
      notify(`Solicitud de @${u.username} rechazada`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleToggleUserRole(u: UserDTO) {
    try {
      const nextRole: UserRole = u.role === 'admin' ? 'author' : 'admin';
      const updated = await api.adminUpdateUser(u.id, { role: nextRole });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
      notify(`Rol de ${u.displayName} cambiado a ${nextRole}`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleToggleUserActive(u: UserDTO) {
    try {
      const updated = await api.adminUpdateUser(u.id, { isActive: !u.isActive });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
      notify(updated.isActive ? 'Cuenta reactivada' : 'Cuenta desactivada');
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleResetUserPassword(u: UserDTO) {
    const pwd = window.prompt(
      `Nueva contraseña para ${u.displayName} (@${u.username}) — mínimo 8 caracteres:`
    );
    if (!pwd) return;
    if (pwd.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    try {
      await api.adminUpdateUser(u.id, { password: pwd });
      notify(`Contraseña actualizada para @${u.username}`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDeleteUser(u: UserDTO) {
    if (
      !window.confirm(
        `¿Eliminar la cuenta de ${u.displayName} (@${u.username}) y todas sus recetas?`
      )
    ) {
      return;
    }
    try {
      await api.adminDeleteUser(u.id);
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
      notify('Usuario eliminado');
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setCreatingCat(true);
    try {
      const created = await api.adminCreateCategory({
        name: catName,
        kind: catKind,
        icon: catIcon,
        description: catDesc || null,
        sortOrder: Number(catOrder) || 10,
      });
      setCategories((prev) => [...prev, created]);
      setCatName('');
      setCatDesc('');
      notify(`Categoría "${created.name}" añadida`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCreatingCat(false);
    }
  }

  async function handleDeleteCategory(cat: CategoryDTO) {
    if (!window.confirm(`¿Eliminar la categoría "${cat.name}"?`)) return;
    try {
      await api.adminDeleteCategory(cat.id);
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      notify('Categoría eliminada');
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 pt-10 text-sm text-[var(--text-secondary)]">
        Cargando portal de administración...
      </div>
    );
  }

  const pendingUsersList = users.filter((u) => !u.isApproved);
  const approvedUsersList = users.filter((u) => u.isApproved);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 md:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-sage)] mb-1">
            <ShieldCheck className="w-4 h-4" />
            Portal de Superusuario
          </span>
          <h1 className="font-serif-display text-3xl font-bold">Administración</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              tab === 'overview'
                ? 'bg-[var(--accent-sage)] text-white border-transparent'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-warm)]'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Ajustes y resumen</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('users')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              tab === 'users'
                ? 'bg-[var(--accent-sage)] text-white border-transparent'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-warm)]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Usuarios ({approvedUsersList.length})</span>
            {pendingUsersList.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--accent-terracotta)] text-white">
                {pendingUsersList.length} pendiente{pendingUsersList.length > 1 ? 's' : ''}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              tab === 'categories'
                ? 'bg-[var(--accent-sage)] text-white border-transparent'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-warm)]'
            }`}
          >
            <FolderKanban className="w-4 h-4" />
            <span>Categorías ({categories.length})</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mb-5 p-3.5 rounded-2xl bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] text-sm font-semibold flex items-center gap-2">
          <Check className="w-4 h-4" />
          {feedback}
        </div>
      )}

      {error && (
        <div className="mb-5 p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 text-sm font-medium">
          {error}
        </div>
      )}

      {/* TAB 1: Overview & Settings */}
      {tab === 'overview' && stats && (
        <div className="space-y-8">
          {pendingUsersList.length > 0 && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-[var(--accent-amber-text)] shrink-0" />
                <div className="text-sm">
                  <strong className="text-[var(--accent-amber-text)] block">
                    Tienes {pendingUsersList.length}{' '}
                    {pendingUsersList.length === 1
                      ? 'solicitud de usuario pendiente'
                      : 'solicitudes de usuario pendientes'}{' '}
                    de aprobación
                  </strong>
                  <span className="text-[var(--text-secondary)] text-xs">
                    Estos usuarios no pueden acceder ni publicar recetas hasta que los apruebes.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('users')}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--accent-terracotta)] text-white hover:bg-[var(--accent-terracotta-hover)] shrink-0 self-start sm:self-center cursor-pointer"
              >
                Revisar solicitudes
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)]">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Publicadas
              </div>
              <div className="text-3xl font-bold text-[var(--accent-terracotta)]">
                {stats.publishedRecipes}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)]">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Borradores
              </div>
              <div className="text-3xl font-bold">{stats.draftRecipes}</div>
            </div>

            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)]">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Usuarios activos
              </div>
              <div className="text-3xl font-bold text-[var(--accent-sage)]">
                {approvedUsersList.length}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)]">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Por aprobar
              </div>
              <div className="text-3xl font-bold text-amber-600">{pendingUsersList.length}</div>
            </div>

            <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)]">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Categorías
              </div>
              <div className="text-3xl font-bold">{stats.totalCategories}</div>
            </div>
          </div>

          <form
            onSubmit={handleSaveSettings}
            className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 space-y-5 max-w-2xl"
          >
            <h2 className="font-serif-display text-xl font-bold">Ajustes generales del sitio</h2>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Título en cabecera y logotipo
              </label>
              <input
                type="text"
                required
                value={siteTitle}
                onChange={(e) => setSiteTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Subtítulo de portada
              </label>
              <input
                type="text"
                value={siteSubtitle}
                onChange={(e) => setSiteSubtitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <label className="flex items-start gap-3 p-4 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] cursor-pointer">
              <input
                type="checkbox"
                checked={allowPublicRegistration}
                onChange={(e) => setAllowPublicRegistration(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[var(--accent-terracotta)]"
              />
              <div className="text-xs sm:text-sm">
                <strong className="block text-[var(--text-primary)]">
                  Permitir solicitudes de registro de usuarios (con aprobación de administrador)
                </strong>
                <span className="text-[var(--text-secondary)]">
                  Cuando está activo, los visitantes pueden enviar el formulario "Solicitar cuenta",
                  pero no podrán acceder ni publicar hasta que tú apruebes su cuenta en la pestaña
                  Usuarios. Si lo desactivas, se oculta incluso el formulario de solicitud.
                </span>
              </div>
            </label>

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-hover)] text-white transition cursor-pointer"
            >
              {savingSettings ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Guardar ajustes
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: Users Approval & CRUD */}
      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreateUser}
            className="lg:col-span-4 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 space-y-4"
          >
            <h2 className="font-serif-display text-xl font-bold flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[var(--accent-terracotta)]" />
              Crear cuenta directa
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Las cuentas creadas desde aquí por ti quedan aprobadas inmediatamente.
            </p>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Usuario
              </label>
              <input
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="ej. maria"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Nombre visible
              </label>
              <input
                type="text"
                required
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="Ej. María"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="maria@ejemplo.com"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Contraseña inicial
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Rol
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              >
                <option value="author">Autor (publica y edita sus recetas)</option>
                <option value="admin">Administrador total</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={creatingUser}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold bg-[var(--accent-terracotta)] text-white hover:bg-[var(--accent-terracotta-hover)] transition cursor-pointer"
            >
              {creatingUser ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Crear usuario aprobado
            </button>
          </form>

          <div className="lg:col-span-8 space-y-6">
            {/* Pending Approval Requests Section */}
            {pendingUsersList.length > 0 && (
              <div className="rounded-3xl bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-amber-text)]">
                  <Clock className="w-4 h-4" />
                  Solicitudes pendientes de aprobación ({pendingUsersList.length})
                </div>

                {pendingUsersList.map((u) => (
                  <div
                    key={u.id}
                    className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-base">{u.displayName}</span>
                        <span className="text-xs text-[var(--text-muted)]">@{u.username}</span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-[var(--accent-amber-text)]">
                          Pendiente
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {u.email} · Solicitado el{' '}
                        {new Date(u.createdAt).toLocaleDateString('es-ES')}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleApproveUser(u)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[var(--accent-sage)] text-white hover:opacity-90 transition cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Aprobar cuenta
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRejectUser(u)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold border border-red-500/30 text-red-600 hover:bg-red-500/10 transition cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Rechazar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Approved Users List */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Usuarios aprobados ({approvedUsersList.length})
              </h3>
              {approvedUsersList.map((u) => (
                <div
                  key={u.id}
                  className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base">{u.displayName}</span>
                      <span className="text-xs text-[var(--text-muted)]">@{u.username}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          u.role === 'admin'
                            ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {u.role === 'admin' ? 'Admin' : 'Autor'}
                      </span>
                      {!u.isActive && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-500/15 text-red-600">
                          Desactivado
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {u.email} ·{' '}
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="w-3 h-3" /> {u.recipeCount ?? 0} recetas
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleUserRole(u)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-warm)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      {u.role === 'admin' ? 'Hacer Autor' : 'Hacer Admin'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleUserActive(u)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--border-warm)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      {u.isActive ? 'Desactivar' : 'Activar'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleResetUserPassword(u)}
                      className="p-2 rounded-xl border border-[var(--border-warm)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      title="Cambiar contraseña"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                    </button>

                    {currentUser?.id !== u.id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u)}
                        className="p-2 rounded-xl text-red-600 hover:bg-red-500/10 cursor-pointer"
                        title="Eliminar usuario"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Categories CRUD */}
      {tab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreateCategory}
            className="lg:col-span-4 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 space-y-4"
          >
            <h2 className="font-serif-display text-xl font-bold">Nueva categoría</h2>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Nombre
              </label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Ej. Barbacoa o Vaporera"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                Grupo de filtro
              </label>
              <select
                value={catKind}
                onChange={(e) => setCatKind(e.target.value as CategoryKind)}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              >
                <option value="method">Método (Hecho a mano, Robot...)</option>
                <option value="course">Tipo de plato (Entrantes, Postres...)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Icono
              </label>
              <div className="grid grid-cols-4 gap-2">
                {AVAILABLE_CATEGORY_ICONS.map((ic) => (
                  <button
                    key={ic.key}
                    type="button"
                    onClick={() => setCatIcon(ic.key)}
                    title={ic.label}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 text-[10px] font-semibold transition cursor-pointer ${
                      catIcon === ic.key
                        ? 'bg-[var(--accent-terracotta)] text-white border-transparent'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-warm)]'
                    }`}
                  >
                    <CategoryIcon name={ic.key} className="w-4 h-4" />
                    <span className="truncate w-full text-center">{ic.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Descripción corta
                </label>
                <input
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Opcional"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Orden
                </label>
                <input
                  type="number"
                  value={catOrder}
                  onChange={(e) => setCatOrder(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingCat}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold bg-[var(--accent-terracotta)] text-white hover:bg-[var(--accent-terracotta-hover)] transition cursor-pointer"
            >
              {creatingCat ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Crear categoría
            </button>
          </form>

          <div className="lg:col-span-8 space-y-6">
            {(['method', 'course'] as const).map((groupKind) => (
              <div key={groupKind}>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                  {groupKind === 'method'
                    ? 'Métodos de elaboración (Hecho a mano, Robot...)'
                    : 'Tipos de plato'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {categories
                    .filter((c) => c.kind === groupKind)
                    .map((cat) => (
                      <div
                        key={cat.id}
                        className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              cat.kind === 'method'
                                ? 'bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]'
                                : 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]'
                            }`}
                          >
                            <CategoryIcon name={cat.icon} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm truncate">{cat.name}</div>
                            <div className="text-xs text-[var(--text-muted)]">
                              {cat.recipeCount ?? 0} recetas · orden {cat.sortOrder}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          className="p-2 rounded-xl text-[var(--text-muted)] hover:text-red-600 hover:bg-red-500/10 cursor-pointer shrink-0"
                          title="Eliminar categoría"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
