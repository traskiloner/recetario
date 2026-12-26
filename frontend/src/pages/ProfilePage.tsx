import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Loader2, LogOut, Save, ShieldCheck, User } from 'lucide-react';
import { api, setStoredTokens } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function ProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (!user) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const res = await api.updateProfile({
        displayName,
        email,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      if (res.accessToken && res.refreshToken) {
        setStoredTokens(res.accessToken, res.refreshToken);
      }
      await refreshUser();
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Perfil actualizado correctamente');
    } catch (err: any) {
      setError(err.message || 'No se pudo actualizar el perfil');
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 pt-8">
      <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 shadow-xs">
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-serif-display text-2xl font-bold">{user.displayName}</h1>
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <span>@{user.username}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-sage)]">
                  {user.role === 'admin' && <ShieldCheck className="w-3.5 h-3.5" />}
                  {user.role === 'admin' ? 'Administrador' : 'Autor'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-warm)] text-red-600 hover:bg-red-500/10 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>

        {message && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] text-xs font-semibold flex items-center gap-2">
            <Check className="w-4 h-4" />
            {message}
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Nombre visible en tus recetas
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
            />
          </div>

          <hr className="border-[var(--border-warm)] my-4" />

          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Cambiar contraseña (dejar en blanco para mantener la actual)
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Contraseña actual
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Nueva contraseña
              </label>
              <input
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-hover)] text-white transition cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Guardar cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
