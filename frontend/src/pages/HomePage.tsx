import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChefHat, Clock, Plus, RotateCcw, Search, SlidersHorizontal, Tag, X } from 'lucide-react';
import {
  DIETARY_TAG_LABELS,
  DIETARY_TAG_OPTIONS,
  type CategoryDTO,
  type RecipeSummaryDTO,
} from '@recetario/shared';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { RecipeCard } from '../components/RecipeCard';

export function HomePage() {
  const { user, systemStatus } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [recipes, setRecipes] = useState<RecipeSummaryDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const search = searchParams.get('q') || '';
  const selectedMethod = searchParams.get('metodo') || '';
  const selectedCourse = searchParams.get('plato') || '';
  const selectedDifficulty = searchParams.get('dificultad') || '';
  const selectedMaxMinutes = searchParams.get('tiempo') || '';
  const selectedTag = searchParams.get('etiqueta') || '';
  const page = Math.max(1, Number(searchParams.get('pagina') || 1));

  const [searchInput, setSearchInput] = useState(search);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (searchInput.trim() !== search) {
        updateFilter('q', searchInput.trim());
      }
    }, 260);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    api.getCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listRecipes({
        search: search || undefined,
        method: selectedMethod || undefined,
        course: selectedCourse || undefined,
        difficulty: selectedDifficulty || undefined,
        maxMinutes: selectedMaxMinutes || undefined,
        tag: selectedTag || undefined,
        page,
        pageSize: 18,
      })
      .then((data) => {
        if (!active) return;
        setRecipes(data.items);
        setTotal(data.total);
        setTotalPages(data.totalPages);
      })
      .catch(() => {
        if (!active) return;
        setRecipes([]);
        setTotal(0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    search,
    selectedMethod,
    selectedCourse,
    selectedDifficulty,
    selectedMaxMinutes,
    selectedTag,
    page,
  ]);

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (key !== 'pagina') {
      next.delete('pagina');
    }
    setSearchParams(next);
  }

  function clearAllFilters() {
    setSearchInput('');
    setSearchParams(new URLSearchParams());
  }

  const methodCategories = categories.filter((c) => c.kind === 'method');
  const courseCategories = categories.filter((c) => c.kind === 'course');
  const hasFilters = Boolean(
    search ||
      selectedMethod ||
      selectedCourse ||
      selectedDifficulty ||
      selectedMaxMinutes ||
      selectedTag
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 md:pt-10">
      {/* Editorial Hero & Accent-Insensitive Instant Search */}
      <section className="relative rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 md:p-10 mb-8 overflow-hidden shadow-xs">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[var(--accent-terracotta-soft)] opacity-60 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-16 -bottom-20 w-64 h-64 rounded-full bg-[var(--accent-sage-soft)] opacity-60 blur-3xl"
        />

        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] mb-3">
            <ChefHat className="w-3.5 h-3.5" />
            Recetario gastronómico
          </span>
          <h1 className="font-serif-display text-3xl sm:text-4xl md:text-[2.6rem] font-bold leading-tight text-[var(--text-primary)] mb-2.5">
            {systemStatus?.siteSubtitle || 'Cocina casera hecha a mano y con robot de cocina'}
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] mb-6">
            Explora nuestras recetas paso a paso con tiempos exactos, calculadora automática de
            comensales, lista de la compra, trucos de cocina y fuentes originales.
          </p>

          {/* Search input */}
          <div className="relative">
            <Search className="w-5 h-5 text-[var(--text-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar con o sin tildes (ej. calabacin, jamon, arroz)..."
              className="w-full pl-12 pr-11 py-3.5 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)] transition"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  updateFilter('q', '');
                }}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] cursor-pointer"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Filter Bar: Method + Dish Type + Time & Dietary Tags */}
      <section id="metodo" className="space-y-4 mb-8">
        {methodCategories.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Método de elaboración
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-terracotta)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Limpiar filtros
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5">
              <button
                type="button"
                onClick={() => updateFilter('metodo', '')}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                  !selectedMethod
                    ? 'bg-[var(--accent-terracotta)] text-white border-transparent shadow-xs'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-warm)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                Todos
              </button>
              {methodCategories.map((cat) => {
                const active = selectedMethod === cat.slug;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => updateFilter('metodo', active ? '' : cat.slug)}
                    className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-terracotta)] text-white border-transparent shadow-xs'
                        : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-warm)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <CategoryIcon
                      name={cat.icon}
                      className={`w-4 h-4 ${active ? 'text-white' : 'text-[var(--accent-terracotta)]'}`}
                    />
                    <span>{cat.name}</span>
                    {typeof cat.recipeCount === 'number' && (
                      <span
                        className={`text-xs px-1.5 py-0.2 rounded-full ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {cat.recipeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Course, Quick Time, Dietary Tags & Difficulty */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {courseCategories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => updateFilter('plato', '')}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  !selectedCourse
                    ? 'bg-[var(--accent-sage)] text-white border-transparent'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-warm)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                Todos los platos
              </button>
              {courseCategories.map((cat) => {
                const active = selectedCourse === cat.slug;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => updateFilter('plato', active ? '' : cat.slug)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-sage)] text-white border-transparent'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-warm)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Time filter */}
            <div className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <select
                value={selectedMaxMinutes}
                onChange={(e) => updateFilter('tiempo', e.target.value)}
                aria-label="Filtrar por tiempo máximo"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-warm)] text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
              >
                <option value="">Cualquier tiempo</option>
                <option value="15">En ≤ 15 min</option>
                <option value="30">En ≤ 30 min</option>
                <option value="45">En ≤ 45 min</option>
                <option value="60">En ≤ 1 hora</option>
              </select>
            </div>

            {/* Quick dietary/batch tag filter */}
            <div className="inline-flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <select
                value={selectedTag}
                onChange={(e) => updateFilter('etiqueta', e.target.value)}
                aria-label="Filtrar por etiqueta"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-warm)] text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
              >
                <option value="">Etiquetas rápidas</option>
                {DIETARY_TAG_OPTIONS.map((tagKey) => (
                  <option key={tagKey} value={tagKey}>
                    {DIETARY_TAG_LABELS[tagKey]}
                  </option>
                ))}
              </select>
            </div>

            {/* Difficulty */}
            <div className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <select
                value={selectedDifficulty}
                onChange={(e) => updateFilter('dificultad', e.target.value)}
                aria-label="Filtrar por dificultad"
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-warm)] text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
              >
                <option value="">Cualquier dificultad</option>
                <option value="easy">Dificultad: Fácil</option>
                <option value="medium">Dificultad: Media</option>
                <option value="hard">Dificultad: Elaborada</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Results Header */}
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-[var(--text-secondary)] font-medium">
          {loading
            ? 'Cargando recetas...'
            : `${total} ${total === 1 ? 'receta disponible' : 'recetas disponibles'}`}
        </p>
      </div>

      {/* Recipes Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)] overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/3] bg-[var(--bg-subtle)]" />
              <div className="p-5 space-y-3">
                <div className="h-4 w-24 bg-[var(--bg-subtle)] rounded" />
                <div className="h-6 w-3/4 bg-[var(--bg-subtle)] rounded" />
                <div className="h-4 w-full bg-[var(--bg-subtle)] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : recipes.length === 0 ? (
        <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-10 sm:p-14 text-center max-w-xl mx-auto my-6">
          <div className="w-14 h-14 rounded-2xl bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)] flex items-center justify-center mx-auto mb-4">
            <ChefHat className="w-7 h-7" />
          </div>
          <h2 className="font-serif-display text-2xl font-bold mb-2">
            {hasFilters ? 'No hay recetas con esos filtros' : 'Aún no hay recetas publicadas'}
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mb-6">
            {hasFilters
              ? 'Prueba con otros términos de búsqueda o muestra todas las categorías.'
              : 'Inicia sesión para publicar la primera receta del recetario.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent-terracotta)] text-white hover:bg-[var(--accent-terracotta-hover)] transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Ver todas las recetas
            </button>
          ) : user ? (
            <Link
              to="/nueva-receta"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent-terracotta)] text-white hover:bg-[var(--accent-terracotta-hover)] transition"
            >
              <Plus className="w-4 h-4" />
              Publicar primera receta
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recipes.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-10">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateFilter('pagina', String(page - 1))}
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-[var(--border-warm)] bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
              >
                Anterior
              </button>
              <span className="text-sm font-medium text-[var(--text-secondary)] px-3">
                Página {page} de {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => updateFilter('pagina', String(page + 1))}
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-[var(--border-warm)] bg-[var(--bg-surface)] disabled:opacity-40 cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
