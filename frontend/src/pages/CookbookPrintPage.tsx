import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Printer } from 'lucide-react';
import {
  formatDuration,
  formatQuantity,
  type RecipeDetailDTO,
} from '@recetario/shared';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';

export function CookbookPrintPage() {
  const { systemStatus } = useAuth();
  const [recipes, setRecipes] = useState<RecipeDetailDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const list = await api.listRecipes({ pageSize: 100 });
        const full = await Promise.all(list.items.map((r) => api.getRecipe(r.slug)));
        setRecipes(full);
      } catch {
        setRecipes([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 pt-16 text-center text-sm text-[var(--text-secondary)] flex flex-col items-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--accent-terracotta)]" />
        <span>Maquetando libro completo de recetas...</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 pt-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-8 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)]">
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-terracotta)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-[var(--accent-terracotta)] text-white hover:bg-[var(--accent-terracotta-hover)] cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Imprimir o Guardar como PDF ({recipes.length} recetas)
        </button>
      </div>

      {/* Book Cover */}
      <section className="print-card rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-10 sm:p-16 text-center mb-10">
        <div className="flex justify-center mb-6">
          <BrandLogo siteTitle={systemStatus?.siteTitle || 'recetario'} />
        </div>
        <h1 className="font-serif-display text-4xl sm:text-5xl font-bold mb-3">
          Libro de Recetas
        </h1>
        <p className="text-base text-[var(--text-secondary)] max-w-xl mx-auto mb-6">
          {systemStatus?.siteSubtitle || 'Cocina casera hecha a mano y con robot de cocina'}
        </p>
        <div className="text-xs text-[var(--text-muted)]">
          {recipes.length} recetas · Generado desde recetario.traskiloner.com
        </div>
      </section>

      {/* Index */}
      <section className="print-card rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-8 mb-10">
        <h2 className="font-serif-display text-2xl font-bold mb-4">Índice de recetas</h2>
        <ol className="columns-1 sm:columns-2 gap-8 space-y-2 text-sm">
          {recipes.map((r, idx) => (
            <li key={r.id} className="break-inside-avoid">
              <a href={`#receta-${r.id}`} className="hover:underline">
                <strong>{idx + 1}.</strong> {r.title}{' '}
                <span className="text-xs text-[var(--text-muted)]">
                  ({r.categories.map((c) => c.name).join(', ')})
                </span>
              </a>
            </li>
          ))}
        </ol>
      </section>

      {/* Recipes */}
      <div className="space-y-10">
        {recipes.map((r, idx) => (
          <article
            key={r.id}
            id={`receta-${r.id}`}
            style={{ pageBreakBefore: 'always' }}
            className="print-card rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 space-y-5"
          >
            <div className="border-b border-[var(--border-warm)] pb-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent-sage)] mb-1">
                Receta #{idx + 1} · {r.categories.map((c) => c.name).join(' · ')}
              </div>
              <h2 className="font-serif-display text-2xl sm:text-3xl font-bold">{r.title}</h2>
              {r.summary && (
                <p className="text-sm text-[var(--text-secondary)] mt-1">{r.summary}</p>
              )}
              <div className="flex flex-wrap gap-4 text-xs text-[var(--text-muted)] mt-3">
                <span>Comensales: {r.servings} {r.servingsUnit}</span>
                {r.prepMinutes ? <span>Prep: {formatDuration(r.prepMinutes)}</span> : null}
                {r.cookMinutes ? <span>Cocción: {formatDuration(r.cookMinutes)}</span> : null}
                {r.totalMinutes ? <span>Total: {formatDuration(r.totalMinutes)}</span> : null}
                {r.sourceName ? <span>Fuente: {r.sourceName}</span> : null}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-4">
                <h3 className="font-serif-display text-lg font-bold mb-2">Ingredientes</h3>
                <ul className="space-y-1.5 text-sm">
                  {r.ingredients.map((ing) => (
                    <li key={ing.id}>
                      {(ing.quantity !== null || ing.unit) && (
                        <strong className="mr-1">
                          {[formatQuantity(ing.quantity), ing.unit].filter(Boolean).join(' ')}
                        </strong>
                      )}
                      {ing.name}
                      {ing.notes ? ` (${ing.notes})` : ''}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="md:col-span-8 space-y-4">
                <h3 className="font-serif-display text-lg font-bold mb-2">Elaboración</h3>
                <ol className="space-y-3 text-sm">
                  {r.steps.map((st) => (
                    <li key={st.id}>
                      <strong>{st.stepNumber}. {st.title ? `${st.title}: ` : ''}</strong>
                      {st.instruction}
                      {(st.robotTemp || st.robotSpeed || st.timerMinutes) && (
                        <span className="text-xs text-[var(--text-muted)] block mt-0.5">
                          {[
                            st.timerMinutes ? `⏱ ${formatDuration(st.timerMinutes)}` : null,
                            st.robotTemp ? `🌡 ${st.robotTemp}` : null,
                            st.robotSpeed ? `⚙️ ${st.robotSpeed}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>

                {r.tips && (
                  <div className="p-4 rounded-2xl bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] text-xs sm:text-sm whitespace-pre-line">
                    <strong className="block mb-1">Trucos y consejos:</strong>
                    {r.tips}
                  </div>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
