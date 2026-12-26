import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  LogIn,
  LogOut,
  Moon,
  Plus,
  ShieldCheck,
  ShoppingBasket,
  Sun,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useShoppingList } from '../context/ShoppingListContext';
import { BrandLogo } from './BrandLogo';
import { FloatingTimer } from './FloatingTimer';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, systemStatus, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { pendingCount } = useShoppingList();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Header (PC & Mobile) */}
      <header className="no-print sticky top-0 z-40 bg-[var(--bg-surface)]/90 backdrop-blur-md border-b border-[var(--border-warm)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 md:h-18 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0">
            <BrandLogo siteTitle={systemStatus?.siteTitle || 'recetario'} />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                  isActive
                    ? 'bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`
              }
            >
              Recetas
            </NavLink>

            <NavLink
              to="/lista-compra"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                  isActive
                    ? 'bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`
              }
            >
              <ShoppingBasket className="w-4 h-4" />
              <span>Lista compra</span>
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[11px] font-bold bg-[var(--accent-terracotta)] text-white">
                  {pendingCount}
                </span>
              )}
            </NavLink>

            {user && (
              <NavLink
                to="/mis-recetas"
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                    isActive
                      ? 'bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`
                }
              >
                Mis Recetas
              </NavLink>
            )}

            {user?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                    isActive
                      ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`
                }
              >
                <ShieldCheck className="w-4 h-4" />
                Administración
              </NavLink>
            )}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            {/* Mobile quick shopping list button */}
            <Link
              to="/lista-compra"
              className="md:hidden relative p-2.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              aria-label="Lista de la compra"
            >
              <ShoppingBasket className="w-4 h-4" />
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full text-[10px] font-bold bg-[var(--accent-terracotta)] text-white flex items-center justify-center">
                  {pendingCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] transition cursor-pointer"
              title={theme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
              aria-label="Cambiar tema de color"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {user ? (
              <>
                <Link
                  to="/nueva-receta"
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-hover)] text-white shadow-xs transition"
                >
                  <Plus className="w-4 h-4" />
                  Publicar receta
                </Link>

                <Link
                  to="/perfil"
                  className="hidden md:inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-warm)] hover:bg-[var(--bg-subtle)] text-sm font-medium transition"
                  title="Mi perfil"
                >
                  <User className="w-4 h-4 text-[var(--accent-sage)]" />
                  <span className="max-w-[120px] truncate">{user.displayName}</span>
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="hidden md:inline-flex p-2.5 rounded-xl text-[var(--text-muted)] hover:text-red-600 hover:bg-[var(--bg-subtle)] transition cursor-pointer"
                  title="Cerrar sesión"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold border border-[var(--border-warm)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] transition"
              >
                <LogIn className="w-4 h-4 text-[var(--accent-terracotta)]" />
                <span>Acceder</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-12">{children}</main>

      {/* Desktop Footer */}
      <footer className="no-print hidden md:block border-t border-[var(--border-warm)] bg-[var(--bg-surface)] py-6">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-[var(--text-primary)]">
              {(systemStatus?.siteTitle || 'recetario').toLowerCase()}.
            </span>
            <span>·</span>
            <span>{systemStatus?.siteSubtitle || 'Cocina a mano y con robot de cocina'}</span>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/libro" className="hover:underline">
              Libro PDF completo
            </Link>
            <span>recetario.traskiloner.com</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegación móvil"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-warm)] pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center px-2">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold py-1 ${
                isActive ? 'text-[var(--accent-terracotta)]' : 'text-[var(--text-muted)]'
              }`
            }
          >
            <BookOpen className="w-5 h-5" />
            <span>Recetas</span>
          </NavLink>

          {user ? (
            <>
              <NavLink
                to="/mis-recetas"
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold py-1 ${
                    isActive ? 'text-[var(--accent-terracotta)]' : 'text-[var(--text-muted)]'
                  }`
                }
              >
                <User className="w-5 h-5" />
                <span>Mis recetas</span>
              </NavLink>

              <NavLink
                to="/nueva-receta"
                className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold py-1 text-[var(--accent-terracotta)]"
              >
                <div className="w-8 h-8 rounded-xl bg-[var(--accent-terracotta)] text-white flex items-center justify-center shadow-sm">
                  <Plus className="w-5 h-5" />
                </div>
                <span>Publicar</span>
              </NavLink>

              <NavLink
                to={user.role === 'admin' ? '/admin' : '/perfil'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold py-1 ${
                    isActive ? 'text-[var(--accent-sage)]' : 'text-[var(--text-muted)]'
                  }`
                }
              >
                {user.role === 'admin' ? (
                  <>
                    <ShieldCheck className="w-5 h-5" />
                    <span>Admin</span>
                  </>
                ) : (
                  <>
                    <User className="w-5 h-5" />
                    <span>Perfil</span>
                  </>
                )}
              </NavLink>
            </>
          ) : (
            <>
              <NavLink
                to="/lista-compra"
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold py-1 ${
                    isActive ? 'text-[var(--accent-terracotta)]' : 'text-[var(--text-muted)]'
                  }`
                }
              >
                <ShoppingBasket className="w-5 h-5" />
                <span>Compra{pendingCount > 0 ? ` (${pendingCount})` : ''}</span>
              </NavLink>

              <button
                type="button"
                onClick={toggleTheme}
                className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold py-1 text-[var(--text-muted)] cursor-pointer"
              >
                {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                <span>{theme === 'light' ? 'Oscuro' : 'Claro'}</span>
              </button>

              <NavLink
                to="/login"
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold py-1 ${
                    isActive ? 'text-[var(--accent-terracotta)]' : 'text-[var(--text-muted)]'
                  }`
                }
              >
                <LogIn className="w-5 h-5" />
                <span>Acceder</span>
              </NavLink>
            </>
          )}
        </div>
      </nav>

      <FloatingTimer />
    </div>
  );
}
