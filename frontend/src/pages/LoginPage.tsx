import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, Loader2, LogIn, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';

export function LoginPage() {
  const { user, systemStatus, setSession } = useAuth();
  const navigate = useNavigate();

  const canRegister = systemStatus?.allowPublicRegistration !== false;
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');
  const [formLoadedAt] = useState(() => Date.now());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingSuccessMessage, setPendingSuccessMessage] = useState('');

  if (systemStatus?.needsAdminSetup) {
    return <Navigate to="/setup" replace />;
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setPendingSuccessMessage('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const auth = await api.login(identifier, password);
        setSession(auth);
        navigate('/');
      } else {
        const res = await api.register({
          username,
          displayName,
          email,
          password,
          website: websiteHoneypot,
          formLoadedAt,
        });
        setPendingSuccessMessage(
          res.message ||
            'Solicitud enviada. El administrador debe aprobar tu cuenta antes de poder iniciar sesión.'
        );
        setUsername('');
        setDisplayName('');
        setEmail('');
        setPassword('');
        setMode('login');
      }
    } catch (err: any) {
      setError(err.message || 'No se pudo procesar la solicitud');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 pt-10 md:pt-16">
      <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 shadow-sm">
        <div className="flex justify-center mb-6">
          <BrandLogo siteTitle={systemStatus?.siteTitle || 'recetario'} />
        </div>

        <h1 className="font-serif-display text-2xl font-bold text-center mb-1">
          {mode === 'login' ? 'Acceso para autores' : 'Solicitar cuenta de autor'}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] text-center mb-6">
          {mode === 'login'
            ? 'Inicia sesión para publicar y editar tus recetas.'
            : 'Envía tu solicitud; el administrador aprobará tu cuenta para que puedas publicar.'}
        </p>

        {canRegister && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                setPendingSuccessMessage('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'register'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Solicitar cuenta
            </button>
          </div>
        )}

        {pendingSuccessMessage && (
          <div className="mb-5 p-4 rounded-2xl bg-[var(--accent-sage-soft)] border border-[var(--accent-sage)]/30 text-[var(--accent-sage)] text-xs sm:text-sm font-medium flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold mb-0.5">Solicitud pendiente de aprobación</strong>
              <span>{pendingSuccessMessage}</span>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Usuario o Email
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="admin o correo@ejemplo.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                  Nombre de usuario
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ej. alberto"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                  Nombre visible en recetas
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ej. Alberto"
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
                  placeholder="correo@traskiloner.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Contraseña
            </label>
            <input
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
            />
          </div>

          {mode === 'register' && (
            <>
              {/* Anti-bot Honeypot field (hidden from screen & accessibility tree) */}
              <div aria-hidden="true" className="hidden">
                <label>
                  Website
                  <input
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={websiteHoneypot}
                    onChange={(e) => setWebsiteHoneypot(e.target.value)}
                  />
                </label>
              </div>
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] bg-[var(--bg-canvas)] p-3 rounded-xl border border-[var(--border-warm)]">
                <Clock className="w-4 h-4 text-[var(--accent-terracotta)] shrink-0" />
                <span>
                  Tu cuenta requerirá la aprobación del administrador antes del primer acceso.
                </span>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-hover)] text-white shadow-xs transition cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === 'login' ? (
              <LogIn className="w-4 h-4" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            <span>{mode === 'login' ? 'Entrar' : 'Enviar solicitud de cuenta'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
