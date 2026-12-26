import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookMarked,
  Check,
  Clock,
  CopyPlus,
  Edit3,
  ExternalLink,
  Flame,
  Gauge,
  Lightbulb,
  Minus,
  Plus,
  Printer,
  Share2,
  ShoppingBasket,
  Smartphone,
  Tag,
  Thermometer,
  Timer,
  Trash2,
  Users,
} from 'lucide-react';
import {
  DIETARY_TAG_LABELS,
  detectSourcePlatform,
  formatDuration,
  formatQuantity,
  scaleQuantity,
  type RecipeDetailDTO,
  type RecipeIngredientDTO,
} from '@recetario/shared';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTimer } from '../context/TimerContext';
import { useShoppingList } from '../context/ShoppingListContext';
import { CategoryIcon } from '../components/CategoryIcon';
import { RecipeCard } from '../components/RecipeCard';

const DIFFICULTY_TEXT: Record<string, string> = {
  easy: 'Fácil',
  medium: 'Media',
  hard: 'Elaborada',
};

const SOURCE_BADGE: Record<string, string> = {
  youtube: 'Vídeo en YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  web: 'Web externa',
  text: 'Fuente citada',
};

export function RecipeDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { startTimer } = useTimer();
  const { addIngredientsFromRecipe } = useShoppingList();

  const [recipe, setRecipe] = useState<RecipeDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [servings, setServings] = useState(4);
  const [checkedIngredients, setCheckedIngredients] = useState<Set<number>>(new Set());
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [cookingMode, setCookingMode] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [addedShopping, setAddedShopping] = useState(false);
  const wakeLockRef = useRef<any>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setError('');
    api
      .getRecipe(slug)
      .then((data) => {
        setRecipe(data);
        setServings(data.servings || 4);
        setCheckedIngredients(new Set());
        setCompletedSteps(new Set());
        document.title = `${data.title} — recetario.`;
      })
      .catch((err) => {
        setError(err.message || 'No se pudo cargar la receta');
      })
      .finally(() => setLoading(false));

    return () => {
      document.title = 'recetario. — Traskiloner Kitchen';
    };
  }, [slug]);

  // Inject Schema.org Recipe JSON-LD into <head> for Google Rich Results
  useEffect(() => {
    if (!recipe || recipe.status !== 'published') return;
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: recipe.title,
      description: recipe.summary || undefined,
      image: recipe.coverImageUrl
        ? [
            recipe.coverImageUrl.startsWith('http')
              ? recipe.coverImageUrl
              : `${window.location.origin}${recipe.coverImageUrl}`,
          ]
        : undefined,
      author: {
        '@type': 'Person',
        name: recipe.author.displayName,
      },
      datePublished: recipe.createdAt,
      prepTime: recipe.prepMinutes ? `PT${recipe.prepMinutes}M` : undefined,
      cookTime: recipe.cookMinutes ? `PT${recipe.cookMinutes}M` : undefined,
      totalTime: recipe.totalMinutes ? `PT${recipe.totalMinutes}M` : undefined,
      recipeYield: `${recipe.servings} ${recipe.servingsUnit}`,
      recipeCategory: recipe.categories.map((c) => c.name).join(', ') || undefined,
      recipeIngredient: recipe.ingredients.map((ing) =>
        [formatQuantity(ing.quantity), ing.unit, ing.name].filter(Boolean).join(' ')
      ),
      recipeInstructions: recipe.steps.map((st) => ({
        '@type': 'HowToStep',
        position: st.stepNumber,
        name: st.title || `Paso ${st.stepNumber}`,
        text: st.instruction,
      })),
    };

    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'recetario-jsonld';
    script.textContent = JSON.stringify(jsonLd);
    document.head.appendChild(script);

    return () => {
      script.remove();
    };
  }, [recipe]);

  // Screen Wake Lock for hands-free "Modo Cocina"
  useEffect(() => {
    async function manageWakeLock() {
      if (cookingMode && 'wakeLock' in navigator) {
        try {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        } catch {
          // ignore wakeLock restriction
        }
      } else if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // ignore
        }
        wakeLockRef.current = null;
      }
    }
    manageWakeLock();

    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => undefined);
      }
    };
  }, [cookingMode]);

  const groupedIngredients = useMemo(() => {
    if (!recipe) return [];
    const groups: Array<{ title: string | null; items: RecipeIngredientDTO[] }> = [];
    const map = new Map<string, RecipeIngredientDTO[]>();

    for (const ing of recipe.ingredients) {
      const key = (ing.groupName || '').trim();
      if (!map.has(key)) {
        const arr: RecipeIngredientDTO[] = [];
        map.set(key, arr);
        groups.push({ title: key || null, items: arr });
      }
      map.get(key)!.push(ing);
    }
    return groups;
  }, [recipe]);

  const canEdit = Boolean(
    user && recipe && (user.role === 'admin' || user.id === recipe.author.id)
  );

  function handleAddToShoppingList() {
    if (!recipe) return;
    const scaledList = recipe.ingredients.map((ing) => ({
      name: ing.name,
      quantity: scaleQuantity(ing.quantity, recipe.servings, servings),
      unit: ing.unit,
    }));
    addIngredientsFromRecipe(recipe.title, scaledList);
    setAddedShopping(true);
    setTimeout(() => setAddedShopping(false), 2600);
  }

  async function handleShare() {
    if (!recipe) return;
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: recipe.title,
          text: recipe.summary || `Mira esta receta: ${recipe.title}`,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled share sheet
      }
    }
    await navigator.clipboard.writeText(shareUrl).catch(() => undefined);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2500);
  }

  async function handleDelete() {
    if (!recipe) return;
    const ok = window.confirm(`¿Seguro que quieres eliminar "${recipe.title}"?`);
    if (!ok) return;
    try {
      await api.deleteRecipe(recipe.id);
      navigate('/');
    } catch (err: any) {
      alert(err.message || 'No se pudo eliminar la receta');
    }
  }

  function toggleIngredient(id: number) {
    setCheckedIngredients((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleStep(num: number) {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(num)) next.delete(num);
      else next.add(num);
      return next;
    });
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 animate-pulse space-y-6">
        <div className="h-6 w-32 bg-[var(--bg-subtle)] rounded" />
        <div className="h-12 w-3/4 bg-[var(--bg-subtle)] rounded" />
        <div className="aspect-[16/9] max-h-96 w-full bg-[var(--bg-subtle)] rounded-3xl" />
      </div>
    );
  }

  if (error || !recipe) {
    return (
      <div className="max-w-xl mx-auto px-4 pt-16 text-center">
        <h1 className="font-serif-display text-2xl font-bold mb-3">Receta no disponible</h1>
        <p className="text-sm text-[var(--text-secondary)] mb-6">
          {error || 'No hemos encontrado la receta que buscas.'}
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent-terracotta)] text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al recetario
        </Link>
      </div>
    );
  }

  const platform = detectSourcePlatform(recipe.sourceUrl);
  const tipsParagraphs = (recipe.tips || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <article className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 md:pt-8">
      {/* Top Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-terracotta)] transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a recetas
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCookingMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
              cookingMode
                ? 'bg-[var(--accent-sage)] text-white border-transparent shadow-xs'
                : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-warm)] hover:bg-[var(--bg-subtle)]'
            }`}
            title="Mantiene la pantalla del móvil encendida y agranda el texto de los pasos"
          >
            <Smartphone className="w-4 h-4" />
            <span>{cookingMode ? 'Modo Cocina activo' : 'Modo Cocina'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--bg-surface)] border border-[var(--border-warm)] hover:bg-[var(--bg-subtle)] transition cursor-pointer"
          >
            {copiedShare ? (
              <>
                <Check className="w-4 h-4 text-[var(--accent-sage)]" />
                <span>Enlace copiado</span>
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4" />
                <span>Compartir</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-[var(--bg-surface)] border border-[var(--border-warm)] hover:bg-[var(--bg-subtle)] transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir</span>
          </button>

          {user && (
            <Link
              to={`/nueva-receta?from=${encodeURIComponent(recipe.slug)}`}
              title="Crear una variante de esta receta (por ejemplo adaptarla a Robot de cocina)"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--bg-surface)] border border-[var(--border-warm)] hover:bg-[var(--bg-subtle)] transition"
            >
              <CopyPlus className="w-4 h-4 text-[var(--accent-sage)]" />
              <span>Versionar</span>
            </Link>
          )}

          {canEdit && (
            <>
              <Link
                to={`/editar-receta/${recipe.id}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)] hover:opacity-90 transition"
              >
                <Edit3 className="w-4 h-4" />
                <span>Editar</span>
              </Link>
              <button
                type="button"
                onClick={handleDelete}
                className="p-2 rounded-xl text-red-600 hover:bg-red-500/10 transition cursor-pointer"
                title="Eliminar receta"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Header & Cover Image */}
      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {recipe.status === 'draft' && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500 text-white">
              Borrador (solo visible para ti y admin)
            </span>
          )}
          {recipe.categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/?${cat.kind === 'method' ? 'metodo' : 'plato'}=${cat.slug}`}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition ${
                cat.kind === 'method'
                  ? 'bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]'
                  : 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]'
              }`}
            >
              <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
              {cat.name}
            </Link>
          ))}
          {(recipe.dietaryTags || []).map((tag) => (
            <Link
              key={tag}
              to={`/?etiqueta=${encodeURIComponent(tag)}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:opacity-80"
            >
              <Tag className="w-3 h-3" />
              {DIETARY_TAG_LABELS[tag] || tag}
            </Link>
          ))}
        </div>

        <h1 className="font-serif-display text-3xl sm:text-4xl md:text-5xl font-bold text-[var(--text-primary)] leading-tight mb-3">
          {recipe.title}
        </h1>

        {recipe.summary && (
          <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-3xl mb-4">
            {recipe.summary}
          </p>
        )}

        <div className="text-xs text-[var(--text-muted)]">
          Publicada por{' '}
          <strong className="text-[var(--text-secondary)]">{recipe.author.displayName}</strong> ·{' '}
          {new Date(recipe.createdAt).toLocaleDateString('es-ES', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </div>

        {recipe.coverImageUrl && (
          <div className="mt-6 rounded-3xl overflow-hidden border border-[var(--border-warm)] bg-[var(--bg-subtle)] max-h-[480px]">
            <img
              src={recipe.coverImageUrl}
              alt={recipe.title}
              className="w-full h-full max-h-[480px] object-cover"
            />
          </div>
        )}
      </header>

      {/* Time, Servings & Difficulty Metrics Strip */}
      <section className="print-card grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)] mb-8 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Preparación
            </div>
            <div className="text-sm sm:text-base font-bold">
              {formatDuration(recipe.prepMinutes)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)] flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Cocción / Reposo
            </div>
            <div className="text-sm sm:text-base font-bold">
              {formatDuration(recipe.cookMinutes)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] flex items-center justify-center shrink-0">
            <Timer className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Tiempo total
            </div>
            <div className="text-sm sm:text-base font-bold">
              {formatDuration(recipe.totalMinutes)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
            <Gauge className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Dificultad
            </div>
            <div className="text-sm sm:text-base font-bold">
              {DIFFICULTY_TEXT[recipe.difficulty] || 'Fácil'}
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Layout: Sticky Ingredients + Steps, Trucos & Fuente */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Ingredients, Servings Scaler & Add to Shopping List */}
        <aside className="print-card lg:col-span-4 lg:sticky lg:top-24 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-serif-display text-2xl font-bold">Ingredientes</h2>
            {servings !== recipe.servings && (
              <button
                type="button"
                onClick={() => setServings(recipe.servings)}
                className="no-print text-xs font-semibold text-[var(--accent-terracotta)] hover:underline cursor-pointer"
              >
                Restaurar ({recipe.servings})
              </button>
            )}
          </div>

          {/* Approximate Servings Adjuster */}
          <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] mb-4">
            <div className="flex items-center gap-2 min-w-0">
              <Users className="w-4 h-4 text-[var(--accent-sage)] shrink-0" />
              <div className="text-xs sm:text-sm font-medium truncate">
                Para aprox.{' '}
                <strong className="text-[var(--text-primary)]">
                  {servings} {recipe.servingsUnit}
                </strong>
              </div>
            </div>

            <div className="no-print flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setServings((s) => Math.max(1, s - 1))}
                className="w-8 h-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] flex items-center justify-center hover:bg-[var(--bg-subtle)] transition cursor-pointer"
                aria-label="Menos raciones"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setServings((s) => Math.min(200, s + 1))}
                className="w-8 h-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] flex items-center justify-center hover:bg-[var(--bg-subtle)] transition cursor-pointer"
                aria-label="Más raciones"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Add to Shopping List Button */}
          <button
            type="button"
            onClick={handleAddToShoppingList}
            className={`no-print w-full mb-5 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 border transition cursor-pointer ${
              addedShopping
                ? 'bg-[var(--accent-sage)] text-white border-transparent'
                : 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] border-transparent hover:opacity-90'
            }`}
          >
            {addedShopping ? (
              <>
                <Check className="w-4 h-4" />
                <span>Añadidos a tu lista de compra</span>
              </>
            ) : (
              <>
                <ShoppingBasket className="w-4 h-4" />
                <span>Añadir a la lista de la compra</span>
              </>
            )}
          </button>

          {/* Ingredients List */}
          <div className="space-y-5">
            {groupedIngredients.map((group, gIdx) => (
              <div key={gIdx}>
                {group.title && (
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-terracotta)] mb-2.5">
                    {group.title}
                  </h3>
                )}
                <ul className="divide-y divide-[var(--border-warm)]/60">
                  {group.items.map((ing) => {
                    const scaled = scaleQuantity(ing.quantity, recipe.servings, servings);
                    const qtyText = formatQuantity(scaled);
                    const checked = checkedIngredients.has(ing.id);

                    return (
                      <li key={ing.id} className="py-2.5 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => toggleIngredient(ing.id)}
                          className="w-full flex items-start gap-3 text-left group cursor-pointer"
                        >
                          <span
                            className={`no-print mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                              checked
                                ? 'bg-[var(--accent-sage)] border-transparent text-white'
                                : 'border-[var(--border-warm)] group-hover:border-[var(--accent-terracotta)]'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>

                          <span
                            className={`text-sm leading-snug ${
                              checked ? 'line-through text-[var(--text-muted)]' : ''
                            }`}
                          >
                            {(qtyText || ing.unit) && (
                              <strong className="font-bold text-[var(--text-primary)] mr-1.5">
                                {[qtyText, ing.unit].filter(Boolean).join(' ')}
                              </strong>
                            )}
                            <span>{ing.name}</span>
                            {ing.notes && (
                              <span className="text-[var(--text-muted)] italic">
                                {' '}
                                ({ing.notes})
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </aside>

        {/* Right Column: Steps, Trucos & Fuente */}
        <div className="lg:col-span-8 space-y-8">
          {/* Steps Section */}
          <section className="print-card rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-8 shadow-xs">
            <h2 className="font-serif-display text-2xl sm:text-3xl font-bold mb-6">
              Elaboración paso a paso
            </h2>

            <ol className="space-y-6">
              {recipe.steps.map((step) => {
                const done = completedSteps.has(step.stepNumber);
                return (
                  <li
                    key={step.id}
                    className={`p-4 sm:p-5 rounded-2xl border transition ${
                      done
                        ? 'bg-[var(--bg-canvas)]/60 border-[var(--border-warm)] opacity-65'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-warm)]'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <button
                        type="button"
                        onClick={() => toggleStep(step.stepNumber)}
                        title="Marcar paso como completado"
                        className={`w-9 h-9 rounded-xl font-bold text-sm flex items-center justify-center shrink-0 transition cursor-pointer ${
                          done
                            ? 'bg-[var(--accent-sage)] text-white'
                            : 'bg-[var(--accent-terracotta)] text-white hover:opacity-90'
                        }`}
                      >
                        {done ? <Check className="w-4 h-4" /> : step.stepNumber}
                      </button>

                      <div className="flex-1 min-w-0">
                        {step.title && (
                          <h3 className="font-bold text-base sm:text-lg text-[var(--text-primary)] mb-1">
                            {step.title}
                          </h3>
                        )}

                        <p
                          className={`text-[var(--text-primary)] leading-relaxed whitespace-pre-line ${
                            cookingMode ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'
                          }`}
                        >
                          {step.instruction}
                        </p>

                        {step.imageUrl && (
                          <div className="mt-3 rounded-2xl overflow-hidden border border-[var(--border-warm)] max-w-md bg-[var(--bg-subtle)]">
                            <img
                              src={step.imageUrl}
                              alt={step.title || `Paso ${step.stepNumber}`}
                              loading="lazy"
                              className="w-full max-h-64 object-cover"
                            />
                          </div>
                        )}

                        {/* Robot de cocina badges & Interactive Step Timer */}
                        {(step.robotTemp || step.robotSpeed || step.timerMinutes) && (
                          <div className="flex flex-wrap items-center gap-2 mt-3.5">
                            {step.robotTemp && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]">
                                <Thermometer className="w-3.5 h-3.5" />
                                {step.robotTemp}
                              </span>
                            )}
                            {step.robotSpeed && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[var(--accent-sage-soft)] text-[var(--accent-sage)]">
                                <Gauge className="w-3.5 h-3.5" />
                                {step.robotSpeed}
                              </span>
                            )}
                            {step.timerMinutes && (
                              <button
                                type="button"
                                onClick={() =>
                                  startTimer(
                                    step.timerMinutes!,
                                    `Paso ${step.stepNumber}${step.title ? `: ${step.title}` : ''}`
                                  )
                                }
                                className="no-print inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-[var(--bg-surface)] border border-[var(--border-warm)] hover:border-[var(--accent-terracotta)] text-[var(--text-primary)] shadow-2xs transition cursor-pointer"
                              >
                                <Timer className="w-3.5 h-3.5 text-[var(--accent-terracotta)]" />
                                Iniciar temporizador ({formatDuration(step.timerMinutes)})
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Sección de "Trucos" */}
          {tipsParagraphs.length > 0 && (
            <section className="print-card rounded-3xl bg-[var(--accent-amber-soft)] border border-[var(--accent-amber-border)] p-5 sm:p-7">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-[var(--accent-amber-text)] flex items-center justify-center shrink-0">
                  <Lightbulb className="w-5 h-5" />
                </div>
                <h2 className="font-serif-display text-xl sm:text-2xl font-bold text-[var(--accent-amber-text)]">
                  Trucos y consejos
                </h2>
              </div>
              <div className="space-y-2 text-sm sm:text-base text-[var(--text-primary)] leading-relaxed">
                {tipsParagraphs.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
              </div>
            </section>
          )}

          {/* Fuente / Cita original */}
          {(recipe.sourceName || recipe.sourceUrl) && (
            <section className="print-card rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                  <BookMarked className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {SOURCE_BADGE[platform] || 'Fuente de la receta'}
                  </div>
                  <div className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                    {recipe.sourceName || recipe.sourceUrl}
                  </div>
                </div>
              </div>

              {recipe.sourceUrl && (
                <a
                  href={recipe.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--accent-terracotta-soft)] hover:text-[var(--accent-terracotta)] transition shrink-0 self-start sm:self-center"
                >
                  <span>Ver fuente original</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Related Recipes */}
      {recipe.relatedRecipes && recipe.relatedRecipes.length > 0 && (
        <section className="no-print mt-14 pt-10 border-t border-[var(--border-warm)]">
          <h2 className="font-serif-display text-2xl font-bold mb-5">
            Otras recetas relacionadas
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recipe.relatedRecipes.map((rel) => (
              <RecipeCard key={rel.id} recipe={rel} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
