import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  BookOpen,
  Check,
  Clock,
  FolderKanban,
  KeyRound,
  Loader2,
  LockOpen,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminStatsDTO,
  AuditLogDTO,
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

  const [tab, setTab] = useState<'overview' | 'users' | 'categories' | 'audit'>('overview');
  const [stats, setStats] = useState<AdminStatsDTO | null>(null);
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Site settings state
  const [allowPublicRegistration, setAllowPublicRegistration] = useState(true);
  const [allowSearchIndexing, setAllowSearchIndexing] = useState(true);
  const [siteTitle, setSiteTitle] = useState('recetario');
  const [siteSubtitle, setSiteSubtitle] = useState('');
  const [geminiApiKeyInput, setGeminiApiKeyInput] = useState('');
  const [geminiModelInput, setGeminiModelInput] = useState('gemini-3.5-flash-lite');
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
      const [st, us, cats, logs] = await Promise.all([
        api.getAdminStats(),
        api.listUsers(),
        api.getCategories(true),
        api.listAuditLogs().catch(() => []),
      ]);
      setStats(st);
      setAllowPublicRegistration(st.allowPublicRegistration);
      setAllowSearchIndexing(st.allowSearchIndexing);
      setSiteTitle(st.siteTitle);
      setSiteSubtitle(st.siteSubtitle);
      setGeminiModelInput(st.geminiModel || 'gemini-3.5-flash-lite');
      setUsers(us);
      setCategories(cats);
      setAuditLogs(logs);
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
    setTimeout(() => setFeedback(''), 3200);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSavingSettings(true);
    try {
      const updated = await api.updateAdminSettings({
        allowPublicRegistration,
        allowSearchIndexing,
        siteTitle,
        siteSubtitle,
        geminiModel: geminiModelInput.trim() || 'gemini-3.5-flash-lite',
        ...(geminiApiKeyInput.trim() ? { geminiApiKey: geminiApiKeyInput.trim() } : {}),
      });
      setStats(updated);
      setGeminiApiKeyInput('');
      await refreshSystemStatus();
      notify('Configuración del recetario guardada');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleDownloadBackup() {
    setError('');
    setDownloadingBackup(true);
    try {
      await api.downloadBackupZip();
      notify('Copia de seguridad (.zip con recetas y fotos WebP) descargada');
    } catch (err: any) {
      setError(err.message || 'Error al generar el backup');
    } finally {
      setDownloadingBackup(false);
    }
  }

  async function handleRefreshAudit() {
    const logs = await api.listAuditLogs().catch(() => []);
    setAuditLogs(logs);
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

  async function handleUnlockUser(u: UserDTO) {
    setError('');
    try {
      const updated = await api.adminUpdateUser(u.id, { unlockAccount: true });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)));
      notify(`Cuenta de @${u.username} desbloqueada`);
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
            <span>Ajustes y backups</span>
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

          <button
            type="button"
            onClick={() => {
              setTab('audit');
              handleRefreshAudit();
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              tab === 'audit'
                ? 'bg-[var(--accent-sage)] text-white border-transparent'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-warm)]'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Auditoría</span>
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

      {/* TAB 1: Overview, Backups & Settings */}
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-7 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 space-y-5"
            >
              <h2 className="font-serif-display text-xl font-bold">Ajustes generales y SEO</h2>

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
                    Permitir solicitudes de cuenta (con aprobación obligatoria del admin)
                  </strong>
                  <span className="text-[var(--text-secondary)]">
                    Incluye protección anti-bots (honeypot + límite horario por IP). Ninguna cuenta
                    puede acceder hasta que la apruebes.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 p-4 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowSearchIndexing}
                  onChange={(e) => setAllowSearchIndexing(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[var(--accent-sage)]"
                />
                <div className="text-xs sm:text-sm">
                  <strong className="block text-[var(--text-primary)]">
                    Permitir indexación SEO en Google (`sitemap.xml` y `schema.org/Recipe`)
                  </strong>
                  <span className="text-[var(--text-secondary)]">
                    Si lo desactivas, `robots.txt` pedirá a buscadores y rastreadores de IA
                    (`GPTBot`, `CCBot`) que no indexen tus recetas.
                  </span>
                </div>
              </label>

              {/* Free-Tier Google AI Studio (Gemini Flash) Video Analyzer Config */}
              <div className="p-4 rounded-2xl bg-[var(--accent-sage-soft)]/50 border border-[var(--accent-sage)]/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-sage)]">
                    <Sparkles className="w-4 h-4" />
                    IA para vídeos de Instagram y TikTok (Gemini Free Tier)
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      stats.hasGeminiApiKey
                        ? 'bg-[var(--accent-sage)] text-white'
                        : 'bg-amber-500/20 text-[var(--accent-amber-text)]'
                    }`}
                  >
                    {stats.geminiKeySource === 'env'
                      ? 'Activa (variable Portainer)'
                      : stats.geminiKeySource === 'db'
                        ? 'Activa (guardada cifrada)'
                        : 'Sin configurar'}
                  </span>
                </div>

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Consigue una clave gratuita (sin tarjeta) en{' '}
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-[var(--accent-sage)] underline"
                  >
                    Google AI Studio
                  </a>{' '}
                  y pégala aquí (se guarda cifrada con AES-256-GCM en PostgreSQL) o añádela como{' '}
                  <code>GEMINI_API_KEY</code> en Portainer.
                </p>

                {stats.geminiKeySource !== 'env' && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="password"
                      autoComplete="off"
                      value={geminiApiKeyInput}
                      onChange={(e) => setGeminiApiKeyInput(e.target.value)}
                      placeholder={
                        stats.hasGeminiApiKey
                          ? '•••••••••••••••••••••••• (pega otra para reemplazarla)'
                          : 'Pega aquí tu clave AIzaSy...'
                      }
                      className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-xs"
                    />
                    {stats.geminiKeySource === 'db' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const updated = await api.updateAdminSettings({ geminiApiKey: null });
                          setStats(updated);
                          await refreshSystemStatus();
                          notify('Clave Gemini eliminada');
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-semibold border border-red-500/30 text-red-600 hover:bg-red-500/10 cursor-pointer shrink-0"
                      >
                        Quitar clave
                      </button>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Modelo de Gemini a utilizar
                  </label>
                  <input
                    type="text"
                    value={geminiModelInput}
                    onChange={(e) => setGeminiModelInput(e.target.value)}
                    placeholder="gemini-3.5-flash-lite"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-xs font-mono"
                  />
                </div>
              </div>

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

            {/* Backup & Printable Book Panel */}
            <div className="lg:col-span-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 space-y-5">
              <h2 className="font-serif-display text-xl font-bold">
                Copias de seguridad y Libro PDF
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                Además del contenedor automático `recetario_db_backup` (que guarda un `pg_dump`
                diario en Portainer), puedes descargar aquí todas tus recetas junto con sus
                fotografías WebP o generar el libro maquetado en PDF.
              </p>

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={downloadingBackup}
                  onClick={handleDownloadBackup}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-[var(--accent-sage)] text-white hover:opacity-90 transition cursor-pointer disabled:opacity-50"
                >
                  {downloadingBackup ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Archive className="w-4 h-4" />
                  )}
                  <span>Descargar Backup Completo (.zip)</span>
                </button>

                <Link
                  to="/libro"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold border border-[var(--border-warm)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] transition"
                >
                  <Printer className="w-4 h-4 text-[var(--accent-terracotta)]" />
                  <span>Abrir Libro Recetario Completo (PDF)</span>
                </Link>
              </div>
            </div>
          </div>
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
                    <div className="flex flex-wrap items-center gap-2">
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
                      {u.isLocked && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white">
                          Bloqueado temporalmente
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
                    {u.isLocked && (
                      <button
                        type="button"
                        onClick={() => handleUnlockUser(u)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 text-white cursor-pointer"
                      >
                        <LockOpen className="w-3.5 h-3.5" />
                        Desbloquear
                      </button>
                    )}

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

      {/* TAB 4: Security & Audit Logs */}
      {tab === 'audit' && (
        <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-serif-display text-xl font-bold">
                Registro de seguridad y auditoría
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Últimos 150 eventos de autenticación, bloqueos anti-fuerza bruta, registros y
                acciones administrativas.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRefreshAudit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-warm)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Actualizar
            </button>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-8 text-center">
              Aún no hay eventos registrados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-warm)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-2.5 pr-3">Fecha</th>
                    <th className="py-2.5 pr-3">Acción</th>
                    <th className="py-2.5 pr-3">Actor</th>
                    <th className="py-2.5 pr-3">Objetivo</th>
                    <th className="py-2.5 pr-3">IP</th>
                    <th className="py-2.5">Detalles</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-warm)]/60">
                  {auditLogs.map((log) => {
                    const isWarning =
                      log.action.includes('FAILED') ||
                      log.action.includes('LOCKED') ||
                      log.action.includes('SPAM') ||
                      log.action.includes('DELETED');
                    return (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-3 whitespace-nowrap text-xs text-[var(--text-muted)]">
                          {new Date(log.createdAt).toLocaleString('es-ES')}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              isWarning
                                ? 'bg-red-500/15 text-red-600'
                                : 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]'
                            }`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap font-medium">
                          {log.actorUsername ? `@${log.actorUsername}` : '—'}
                        </td>
                        <td className="py-2.5 pr-3">{log.target || '—'}</td>
                        <td className="py-2.5 pr-3 font-mono text-xs text-[var(--text-muted)]">
                          {log.ipAddress || '—'}
                        </td>
                        <td className="py-2.5 text-xs text-[var(--text-secondary)]">
                          {log.details || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
