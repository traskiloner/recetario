import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Plus } from 'lucide-react';
import type { RecipeSummaryDTO } from '@recetario/shared';
import { api } from '../lib/api';
import { RecipeCard } from '../components/RecipeCard';

export function MyRecipesPage() {
  const [recipes, setRecipes] = useState<RecipeSummaryDTO[]>([]);
  const [filterStatus, setFilterStatus] = useState<'' | 'published' | 'draft'>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .listRecipes({
        mine: true,
        status: filterStatus || undefined,
        pageSize: 48,
      })
      .then((res) => setRecipes(res.items))
      .catch(() => setRecipes([]))
      .finally(() => setLoading(false));
  }, [filterStatus]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 md:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-serif-display text-3xl font-bold">Mis recetas</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Gestiona tus recetas publicadas y tus borradores privados.
          </p>
        </div>

        <Link
          to="/nueva-receta"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent-terracotta)] text-white hover:bg-[var(--accent-terracotta-hover)] transition"
        >
          <Plus className="w-4 h-4" />
          Nueva receta
        </Link>
      </div>

      <div className="flex items-center gap-2 mb-6">
        {[
          { key: '', label: 'Todas' },
          { key: 'published', label: 'Publicadas' },
          { key: 'draft', label: 'Borradores' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterStatus(tab.key as any)}
            className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              filterStatus === tab.key
                ? 'bg-[var(--accent-terracotta)] text-white border-transparent'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-warm)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[var(--text-secondary)]">Cargando tus recetas...</p>
      ) : recipes.length === 0 ? (
        <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-12 text-center max-w-lg mx-auto">
          <BookOpen className="w-10 h-10 text-[var(--accent-terracotta)] mx-auto mb-3" />
          <h2 className="font-serif-display text-xl font-bold mb-2">
            Todavía no tienes recetas en esta vista
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mb-5">
            Empieza creando una nueva receta o guardando un borrador para terminarlo más tarde.
          </p>
          <Link
            to="/nueva-receta"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent-terracotta)] text-white"
          >
            <Plus className="w-4 h-4" />
            Crear receta
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {recipes.map((r) => (
            <RecipeCard key={r.id} recipe={r} />
          ))}
        </div>
      )}
    </div>
  );
}
