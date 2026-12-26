import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Loader2, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';

export function SetupAdminPage() {
  const { systemStatus, setSession } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('admin');
  const [displayName, setDisplayName] = useState('Alberto');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [seedDemoRecipes, setSeedDemoRecipes] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (systemStatus && !systemStatus.needsAdminSetup) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const auth = await api.setupAdmin({
        username,
        displayName,
        email,
        password,
        seedDemoRecipes,
      });
      setSession(auth);
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Error al configurar el administrador');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto px-4 pt-10 md:pt-14">
      <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 shadow-sm">
        <div className="flex justify-center mb-5">
          <BrandLogo />
        </div>

        <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-sage)] mb-2">
          <ShieldCheck className="w-4 h-4" />
          Primer arranque
        </div>

        <h1 className="font-serif-display text-2xl sm:text-3xl font-bold text-center mb-2">
          Configura la cuenta de Administrador
        </h1>
        <p className="text-sm text-[var(--text-secondary)] text-center mb-6">
          Bienvenido a <strong>recetario.traskiloner.com</strong>. Crea el usuario administrador
          inicial para gestionar recetas, categorías y autores.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Usuario
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Nombre visible
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Email del administrador
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu-email@traskiloner.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Contraseña (mínimo 8 caracteres)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
            />
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] cursor-pointer">
            <input
              type="checkbox"
              checked={seedDemoRecipes}
              onChange={(e) => setSeedDemoRecipes(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[var(--accent-terracotta)]"
            />
            <span className="text-xs sm:text-sm text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)] block">
                Crear 2 recetas de muestra ("Hecho a mano" y "Robot de cocina")
              </strong>
              Útil para ver el diseño completo nada más arrancar; puedes borrarlas en un clic.
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-bold bg-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-hover)] text-white shadow-sm transition cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Inicializar Recetario</span>
          </button>
        </form>
      </div>
    </div>
  );
}
