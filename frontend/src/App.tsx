import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { TimerProvider } from './context/TimerContext';
import { ShoppingListProvider } from './context/ShoppingListContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { RecipeDetailPage } from './pages/RecipeDetailPage';
import { RecipeEditorPage } from './pages/RecipeEditorPage';
import { MyRecipesPage } from './pages/MyRecipesPage';
import { LoginPage } from './pages/LoginPage';
import { SetupAdminPage } from './pages/SetupAdminPage';
import { ProfilePage } from './pages/ProfilePage';
import { AdminPage } from './pages/AdminPage';
import { ShoppingListPage } from './pages/ShoppingListPage';
import { CookbookPrintPage } from './pages/CookbookPrintPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user || user.role !== 'admin') return <Navigate to="/" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  const { systemStatus, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)] text-sm font-medium">
        Cargando recetario...
      </div>
    );
  }

  if (systemStatus?.needsAdminSetup && location.pathname !== '/setup') {
    return <Navigate to="/setup" replace />;
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/receta/:slug" element={<RecipeDetailPage />} />
        <Route path="/lista-compra" element={<ShoppingListPage />} />
        <Route path="/libro" element={<CookbookPrintPage />} />
        <Route path="/setup" element={<SetupAdminPage />} />
        <Route path="/login" element={<LoginPage />} />

        <Route
          path="/nueva-receta"
          element={
            <RequireAuth>
              <RecipeEditorPage />
            </RequireAuth>
          }
        />
        <Route
          path="/editar-receta/:id"
          element={
            <RequireAuth>
              <RecipeEditorPage />
            </RequireAuth>
          }
        />
        <Route
          path="/mis-recetas"
          element={
            <RequireAuth>
              <MyRecipesPage />
            </RequireAuth>
          }
        />
        <Route
          path="/perfil"
          element={
            <RequireAuth>
              <ProfilePage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminPage />
            </RequireAdmin>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ShoppingListProvider>
          <TimerProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </TimerProvider>
        </ShoppingListProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
