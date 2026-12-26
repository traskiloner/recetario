import { Link } from 'react-router-dom';
import { Clock, Lightbulb, Sparkles, Users } from 'lucide-react';
import { formatDuration, type RecipeSummaryDTO } from '@recetario/shared';
import { CategoryIcon } from './CategoryIcon';

const DIFFICULTY_LABEL: Record<string, string> = {
  easy: 'Fácil',
  medium: 'Media',
  hard: 'Elaborada',
};

export function RecipeCard({ recipe }: { recipe: RecipeSummaryDTO }) {
  const methodCats = recipe.categories.filter((c) => c.kind === 'method');
  const courseCats = recipe.categories.filter((c) => c.kind === 'course');

  return (
    <Link
      to={`/receta/${recipe.slug}`}
      className="group flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)] overflow-hidden shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
    >
      {/* Cover photo or warm editorial illustration */}
      <div className="relative aspect-[4/3] w-full bg-[var(--bg-subtle)] overflow-hidden">
        {recipe.thumbnailUrl || recipe.coverImageUrl ? (
          <img
            src={recipe.thumbnailUrl || recipe.coverImageUrl || ''}
            alt={recipe.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[var(--accent-terracotta-soft)] via-[var(--bg-subtle)] to-[var(--accent-sage-soft)] p-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[var(--bg-surface)]/80 backdrop-blur-xs flex items-center justify-center text-[var(--accent-terracotta)] shadow-xs mb-2">
              <CategoryIcon name={methodCats[0]?.icon || courseCats[0]?.icon || 'utensils'} className="w-7 h-7" />
            </div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {methodCats[0]?.name || 'Receta casera'}
            </span>
          </div>
        )}

        {/* Top badges */}
        <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {methodCats.slice(0, 2).map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--bg-surface)]/92 text-[var(--text-primary)] backdrop-blur-xs shadow-xs"
              >
                <CategoryIcon name={cat.icon} className="w-3.5 h-3.5 text-[var(--accent-terracotta)]" />
                {cat.name}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {recipe.status === 'draft' && (
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500 text-white shadow-xs">
                Borrador
              </span>
            )}
            {recipe.isFeatured && (
              <span
                title="Receta destacada"
                className="p-1.5 rounded-full bg-[var(--accent-terracotta)] text-white shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Card Content */}
      <div className="flex flex-col flex-1 p-4 md:p-5">
        {courseCats.length > 0 && (
          <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-sage)] mb-1">
            {courseCats.map((c) => c.name).join(' · ')}
          </div>
        )}

        <h3 className="font-serif-display text-lg md:text-xl font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-terracotta)] transition-colors line-clamp-2 mb-1.5">
          {recipe.title}
        </h3>

        {recipe.summary && (
          <p className="text-sm text-[var(--text-secondary)] line-clamp-2 mb-4 flex-1">
            {recipe.summary}
          </p>
        )}

        {/* Footer metadata */}
        <div className="mt-auto pt-3 border-t border-[var(--border-warm)] flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-3">
            {recipe.totalMinutes ? (
              <span className="inline-flex items-center gap-1 font-medium">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-terracotta)]" />
                {formatDuration(recipe.totalMinutes)}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[var(--accent-sage)]" />
              {recipe.servings}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {recipe.hasTips && (
              <span
                title="Incluye sección de trucos"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-amber-soft)] text-[var(--accent-amber-text)] font-medium"
              >
                <Lightbulb className="w-3 h-3" />
                Trucos
              </span>
            )}
            <span className="font-medium text-[var(--text-muted)]">
              {DIFFICULTY_LABEL[recipe.difficulty] || 'Fácil'}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
