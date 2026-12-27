import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bot,
  Camera,
  Check,
  DownloadCloud,
  ImagePlus,
  Lightbulb,
  Link2,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  DIETARY_TAG_LABELS,
  DIETARY_TAG_OPTIONS,
  type CategoryDTO,
  type ImportedRecipeDraftDTO,
  type RecipeDifficulty,
  type RecipeStatus,
} from '@recetario/shared';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { CategoryIcon } from '../components/CategoryIcon';

interface IngredientDraft {
  key: string;
  groupName: string;
  quantity: string;
  unit: string;
  name: string;
  notes: string;
}

interface StepDraft {
  key: string;
  title: string;
  instruction: string;
  timerMinutes: string;
  robotTemp: string;
  robotSpeed: string;
  imageUrl: string | null;
}

const makeKey = () => Math.random().toString(36).slice(2, 10);

export function RecipeEditorPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const duplicateFromSlug = searchParams.get('from');
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { user, systemStatus } = useAuth();

  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingStepIdx, setUploadingStepIdx] = useState<number | null>(null);
  const [importUrlInput, setImportUrlInput] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);
  const [importingVideo, setImportingVideo] = useState(false);
  const [importSuccess, setImportSuccess] = useState('');
  const [error, setError] = useState('');

  // Form fields
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [dietaryTags, setDietaryTags] = useState<string[]>([]);
  const [servings, setServings] = useState('4');
  const [servingsUnit, setServingsUnit] = useState('personas');
  const [prepMinutes, setPrepMinutes] = useState('');
  const [cookMinutes, setCookMinutes] = useState('');
  const [difficulty, setDifficulty] = useState<RecipeDifficulty>('easy');
  const [status, setStatus] = useState<RecipeStatus>('published');
  const [isFeatured, setIsFeatured] = useState(false);
  const [tips, setTips] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [showRobotFields, setShowRobotFields] = useState(false);

  const [ingredients, setIngredients] = useState<IngredientDraft[]>([
    { key: makeKey(), groupName: '', quantity: '', unit: '', name: '', notes: '' },
    { key: makeKey(), groupName: '', quantity: '', unit: '', name: '', notes: '' },
  ]);

  const [steps, setSteps] = useState<StepDraft[]>([
    {
      key: makeKey(),
      title: '',
      instruction: '',
      timerMinutes: '',
      robotTemp: '',
      robotSpeed: '',
      imageUrl: null,
    },
  ]);

  useEffect(() => {
    (async () => {
      try {
        setLoadingInitial(true);
        const cats = await api.getCategories(true);
        setCategories(cats);

        const targetToLoad = isEditing && id ? id : duplicateFromSlug;
        if (targetToLoad) {
          const existing = await api.getRecipe(targetToLoad);
          setTitle(
            !isEditing && duplicateFromSlug ? `${existing.title} (Versión)` : existing.title
          );
          setSummary(existing.summary || '');
          setCoverImageUrl(existing.coverImageUrl);
          setThumbnailUrl(existing.thumbnailUrl);
          setSelectedCategoryIds(existing.categories.map((c) => c.id));
          setDietaryTags(existing.dietaryTags || []);
          setServings(String(existing.servings));
          setServingsUnit(existing.servingsUnit || 'personas');
          setPrepMinutes(existing.prepMinutes ? String(existing.prepMinutes) : '');
          setCookMinutes(existing.cookMinutes ? String(existing.cookMinutes) : '');
          setDifficulty(existing.difficulty);
          setStatus(isEditing ? existing.status : 'published');
          setIsFeatured(isEditing ? existing.isFeatured : false);
          setTips(existing.tips || '');
          setSourceName(existing.sourceName || '');
          setSourceUrl(existing.sourceUrl || '');

          const hasRobotParams =
            existing.categories.some((c) => c.slug.includes('robot')) ||
            existing.steps.some((s) => s.robotTemp || s.robotSpeed);
          setShowRobotFields(hasRobotParams);

          if (existing.ingredients.length > 0) {
            setIngredients(
              existing.ingredients.map((ing) => ({
                key: makeKey(),
                groupName: ing.groupName || '',
                quantity:
                  ing.quantity !== null && ing.quantity !== undefined ? String(ing.quantity) : '',
                unit: ing.unit || '',
                name: ing.name,
                notes: ing.notes || '',
              }))
            );
          }

          if (existing.steps.length > 0) {
            setSteps(
              existing.steps.map((st) => ({
                key: makeKey(),
                title: st.title || '',
                instruction: st.instruction,
                timerMinutes: st.timerMinutes ? String(st.timerMinutes) : '',
                robotTemp: st.robotTemp || '',
                robotSpeed: st.robotSpeed || '',
                imageUrl: st.imageUrl || null,
              }))
            );
          }
        }
      } catch (err: any) {
        setError(err.message || 'Error cargando los datos del editor');
      } finally {
        setLoadingInitial(false);
      }
    })();
  }, [id, isEditing, duplicateFromSlug]);

  function applyImportedDraft(imported: ImportedRecipeDraftDTO) {
    setTitle(imported.title);
    if (imported.summary) setSummary(imported.summary);
    if (imported.coverImageUrl) {
      setCoverImageUrl(imported.coverImageUrl);
      setThumbnailUrl(imported.thumbnailUrl || imported.coverImageUrl);
    }
    setServings(String(imported.servings || 4));
    setServingsUnit(imported.servingsUnit || 'personas');
    if (imported.prepMinutes) setPrepMinutes(String(imported.prepMinutes));
    if (imported.cookMinutes) setCookMinutes(String(imported.cookMinutes));
    if (imported.difficulty) setDifficulty(imported.difficulty);
    if (imported.dietaryTags && imported.dietaryTags.length > 0) {
      setDietaryTags(imported.dietaryTags);
    }
    if (imported.tips) setTips(imported.tips);
    if (imported.sourceName) setSourceName(imported.sourceName);
    if (imported.sourceUrl) setSourceUrl(imported.sourceUrl);

    if (imported.ingredients.length > 0) {
      setIngredients(
        imported.ingredients.map((ing) => ({
          key: makeKey(),
          groupName: ing.groupName || '',
          quantity:
            ing.quantity !== null && ing.quantity !== undefined ? String(ing.quantity) : '',
          unit: ing.unit || '',
          name: ing.name,
          notes: ing.notes || '',
        }))
      );
    }

    if (imported.steps.length > 0) {
      const hasRobot = imported.steps.some((s) => s.robotTemp || s.robotSpeed);
      if (hasRobot) setShowRobotFields(true);

      setSteps(
        imported.steps.map((st) => ({
          key: makeKey(),
          title: st.title || '',
          instruction: st.instruction,
          timerMinutes: st.timerMinutes ? String(st.timerMinutes) : '',
          robotTemp: st.robotTemp || '',
          robotSpeed: st.robotSpeed || '',
          imageUrl: null,
        }))
      );
    }
  }

  async function handleImportFromUrl() {
    if (!importUrlInput.trim()) return;
    setError('');
    setImportSuccess('');
    setImportingUrl(true);
    try {
      const imported = await api.importRecipeUrl(importUrlInput.trim());
      applyImportedDraft(imported);
      setImportSuccess(
        imported.usedAi
          ? '¡Vídeo analizado con Gemini IA! Se han extraído ingredientes, pasos, tiempos, trucos y foto de portada.'
          : 'Datos importados desde la web. Revisa las categorías y dale tu toque antes de publicar.'
      );
      setImportUrlInput('');
    } catch (err: any) {
      setError(err.message || 'No se pudo importar la receta desde esa URL');
    } finally {
      setImportingUrl(false);
    }
  }

  async function handleImportFromVideoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setImportSuccess('');
    setImportingVideo(true);
    try {
      const imported = await api.importRecipeVideo(file, importUrlInput.trim() || undefined);
      applyImportedDraft(imported);
      setImportSuccess(
        '¡Vídeo analizado con Gemini IA! Se han extraído ingredientes, pasos, tiempos, trucos y foto de portada.'
      );
      setImportUrlInput('');
    } catch (err: any) {
      setError(err.message || 'No se pudo analizar el archivo de vídeo');
    } finally {
      setImportingVideo(false);
      e.target.value = '';
    }
  }

  function toggleCategory(cat: CategoryDTO) {
    setSelectedCategoryIds((prev) => {
      const exists = prev.includes(cat.id);
      const next = exists ? prev.filter((x) => x !== cat.id) : [...prev, cat.id];
      if (!exists && cat.slug.includes('robot')) {
        setShowRobotFields(true);
      }
      return next;
    });
  }

  function toggleDietaryTag(tag: string) {
    setDietaryTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setError('');
    try {
      const uploaded = await api.uploadImage(file);
      setCoverImageUrl(uploaded.imageUrl);
      setThumbnailUrl(uploaded.thumbnailUrl);
    } catch (err: any) {
      setError(err.message || 'No se pudo subir la imagen');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  }

  async function handleStepPhotoSelect(index: number, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingStepIdx(index);
    setError('');
    try {
      const uploaded = await api.uploadImage(file);
      setSteps((prev) =>
        prev.map((st, idx) => (idx === index ? { ...st, imageUrl: uploaded.imageUrl } : st))
      );
    } catch (err: any) {
      setError(err.message || 'No se pudo subir la foto del paso');
    } finally {
      setUploadingStepIdx(null);
      e.target.value = '';
    }
  }

  function updateIngredient(index: number, field: keyof IngredientDraft, value: string) {
    setIngredients((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  }

  function addIngredient() {
    setIngredients((prev) => {
      const lastGroup = prev[prev.length - 1]?.groupName || '';
      return [
        ...prev,
        { key: makeKey(), groupName: lastGroup, quantity: '', unit: '', name: '', notes: '' },
      ];
    });
  }

  function removeIngredient(index: number) {
    setIngredients((prev) => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)));
  }

  function updateStep(index: number, field: keyof StepDraft, value: string | null) {
    setSteps((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  }

  function addStep() {
    setSteps((prev) => [
      ...prev,
      {
        key: makeKey(),
        title: '',
        instruction: '',
        timerMinutes: '',
        robotTemp: '',
        robotSpeed: '',
        imageUrl: null,
      },
    ]);
  }

  function removeStep(index: number) {
    setSteps((prev) => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)));
  }

  function moveStep(index: number, direction: -1 | 1) {
    setSteps((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  }

  async function handleSubmit(e: React.FormEvent, overrideStatus?: RecipeStatus) {
    e.preventDefault();
    setError('');

    const validIngredients = ingredients
      .filter((i) => i.name.trim().length > 0)
      .map((i, idx) => {
        const rawQty = i.quantity.trim().replace(',', '.');
        const parsedQty = rawQty ? Number(rawQty) : null;
        return {
          groupName: i.groupName.trim() || null,
          quantity: parsedQty && !Number.isNaN(parsedQty) && parsedQty > 0 ? parsedQty : null,
          unit: i.unit.trim() || null,
          name: i.name.trim(),
          notes: i.notes.trim() || null,
          sortOrder: idx,
        };
      });

    if (validIngredients.length === 0) {
      setError('Añade al menos un ingrediente con su nombre.');
      return;
    }

    const validSteps = steps
      .filter((s) => s.instruction.trim().length > 0)
      .map((s, idx) => {
        const parsedTimer = s.timerMinutes.trim() ? Number(s.timerMinutes.trim()) : null;
        return {
          stepNumber: idx + 1,
          title: s.title.trim() || null,
          instruction: s.instruction.trim(),
          timerMinutes:
            parsedTimer && !Number.isNaN(parsedTimer) && parsedTimer > 0
              ? Math.round(parsedTimer)
              : null,
          robotTemp: s.robotTemp.trim() || null,
          robotSpeed: s.robotSpeed.trim() || null,
          imageUrl: s.imageUrl || null,
        };
      });

    if (validSteps.length === 0) {
      setError('Añade al menos un paso de elaboración.');
      return;
    }

    const prep = prepMinutes.trim() ? Number(prepMinutes.trim()) : null;
    const cook = cookMinutes.trim() ? Number(cookMinutes.trim()) : null;
    const finalStatus = overrideStatus || status;

    const payload = {
      title: title.trim(),
      summary: summary.trim() || null,
      coverImageUrl,
      thumbnailUrl,
      servings: Math.max(1, Number(servings) || 4),
      servingsUnit: servingsUnit.trim() || 'personas',
      prepMinutes: prep !== null && !Number.isNaN(prep) ? Math.round(prep) : null,
      cookMinutes: cook !== null && !Number.isNaN(cook) ? Math.round(cook) : null,
      totalMinutes:
        (prep || 0) + (cook || 0) > 0 ? Math.round((prep || 0) + (cook || 0)) : null,
      difficulty,
      status: finalStatus,
      isFeatured,
      dietaryTags,
      tips: tips.trim() || null,
      sourceName: sourceName.trim() || null,
      sourceUrl: sourceUrl.trim() || null,
      categoryIds: selectedCategoryIds,
      ingredients: validIngredients,
      steps: validSteps,
    };

    try {
      setSaving(true);
      const saved =
        isEditing && id
          ? await api.updateRecipe(Number(id), payload)
          : await api.createRecipe(payload);
      navigate(`/receta/${saved.slug}`);
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar la receta');
    } finally {
      setSaving(false);
    }
  }

  if (loadingInitial) {
    return (
      <div className="max-w-4xl mx-auto px-4 pt-12 text-center text-sm text-[var(--text-secondary)]">
        Preparando editor de recetas...
      </div>
    );
  }

  const methodCategories = categories.filter((c) => c.kind === 'method');
  const courseCategories = categories.filter((c) => c.kind === 'course');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 md:pt-8">
      <div className="flex items-center justify-between gap-3 mb-6">
        <Link
          to={isEditing ? (-1 as any) : '/'}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-terracotta)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Cancelar y volver
        </Link>
      </div>

      <h1 className="font-serif-display text-3xl sm:text-4xl font-bold mb-6">
        {isEditing
          ? 'Editar receta'
          : duplicateFromSlug
            ? 'Crear nueva versión de receta'
            : 'Publicar nueva receta'}
      </h1>

      {/* Quick URL & Social Video AI Importer */}
      {!isEditing && (
        <div className="mb-7 p-4 sm:p-5 rounded-3xl bg-[var(--accent-sage-soft)]/60 border border-[var(--accent-sage)]/25 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-sage)]">
              <Sparkles className="w-4 h-4" />
              Importar receta desde Web, Instagram, TikTok o vídeo del móvil
            </div>
            {!systemStatus?.aiVideoEnabled && user?.role === 'admin' && (
              <Link
                to="/admin"
                className="text-[11px] font-semibold text-[var(--accent-terracotta)] hover:underline"
              >
                Configurar clave gratuita Gemini IA →
              </Link>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={importUrlInput}
              onChange={(e) => setImportUrlInput(e.target.value)}
              disabled={importingUrl || importingVideo}
              placeholder="Pega enlace de Web, Reel de Instagram, TikTok o YouTube Short..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-sm"
            />

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={importingUrl || importingVideo || !importUrlInput.trim()}
                onClick={handleImportFromUrl}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[var(--accent-sage)] text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {importingUrl ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <DownloadCloud className="w-4 h-4" />
                )}
                <span>Analizar URL</span>
              </button>

              <label
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-[var(--border-warm)] bg-[var(--bg-surface)] hover:border-[var(--accent-terracotta)] text-[var(--text-primary)] transition cursor-pointer ${
                  importingUrl || importingVideo ? 'opacity-50 pointer-events-none' : ''
                }`}
                title="Si Instagram bloquea un enlace, sube el vídeo descargado (.mp4 / .mov hasta 60 MB)"
              >
                {importingVideo ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-terracotta)]" />
                ) : (
                  <Video className="w-4 h-4 text-[var(--accent-terracotta)]" />
                )}
                <span>Subir vídeo</span>
                <input
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,video/*"
                  disabled={importingUrl || importingVideo}
                  onChange={handleImportFromVideoFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {(importingUrl || importingVideo) && (
            <p className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-sage)]" />
              Analizando audio, texto e imagen con IA (puede tardar entre 10 y 25 segundos)...
            </p>
          )}

          {importSuccess && (
            <p className="text-xs font-semibold text-[var(--accent-sage)] flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              {importSuccess}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-sm font-medium">
          {error}
        </div>
      )}

      <form onSubmit={(e) => handleSubmit(e)} className="space-y-8">
        {/* 1. Información Principal & Fotografía */}
        <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7 space-y-5 shadow-xs">
          <h2 className="font-serif-display text-xl font-bold">1. Presentación del plato</h2>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Título de la receta *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Arroz caldoso con bogavante o Bizcocho de yogur esponjoso"
              className="w-full px-4 py-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-base focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Descripción breve
            </label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Una frase apetecible que resuma el plato..."
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
            />
          </div>

          {/* Photo uploader */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
              Fotografía principal (elimina GPS/EXIF y convierte a WebP automáticamente)
            </label>
            {coverImageUrl ? (
              <div className="relative rounded-2xl overflow-hidden border border-[var(--border-warm)] max-h-72 bg-[var(--bg-subtle)]">
                <img
                  src={coverImageUrl}
                  alt="Vista previa"
                  className="w-full max-h-72 object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCoverImageUrl(null);
                    setThumbnailUrl(null);
                  }}
                  className="absolute top-3 right-3 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-black/70 text-white text-xs font-semibold hover:bg-black cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Quitar foto
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 p-8 rounded-2xl border-2 border-dashed border-[var(--border-warm)] bg-[var(--bg-canvas)] hover:border-[var(--accent-terracotta)] transition cursor-pointer text-center">
                {uploadingImage ? (
                  <>
                    <Loader2 className="w-7 h-7 text-[var(--accent-terracotta)] animate-spin" />
                    <span className="text-sm font-medium">Optimizando imagen...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-7 h-7 text-[var(--accent-terracotta)]" />
                    <span className="text-sm font-semibold">
                      Pulsa para subir o hacer una foto desde el móvil
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      JPG, PNG, WebP o AVIF (hasta 12 MB)
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileSelect}
                  disabled={uploadingImage}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </section>

        {/* 2. Categorías, Etiquetas rápidas, Comensales y Tiempos */}
        <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7 space-y-6 shadow-xs">
          <h2 className="font-serif-display text-xl font-bold">
            2. Categorías, etiquetas, comensales y tiempos
          </h2>

          {/* Método */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              Método de elaboración
            </label>
            <div className="flex flex-wrap gap-2">
              {methodCategories.map((cat) => {
                const selected = selectedCategoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--accent-terracotta)] text-white border-transparent shadow-xs'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-primary)] border-[var(--border-warm)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <CategoryIcon name={cat.icon} className="w-4 h-4" />
                    <span>{cat.name}</span>
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tipo de plato */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              Tipo de plato
            </label>
            <div className="flex flex-wrap gap-2">
              {courseCategories.map((cat) => {
                const selected = selectedCategoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--accent-sage)] text-white border-transparent shadow-xs'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-warm)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Etiquetas rápidas */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              Etiquetas rápidas (opcionales)
            </label>
            <div className="flex flex-wrap gap-2">
              {DIETARY_TAG_OPTIONS.map((tagKey) => {
                const selected = dietaryTags.includes(tagKey);
                return (
                  <button
                    key={tagKey}
                    type="button"
                    onClick={() => toggleDietaryTag(tagKey)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent'
                        : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-warm)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <Tag className="w-3 h-3" />
                    <span>{DIETARY_TAG_LABELS[tagKey]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid: Personas aproximadas, Tiempos y Dificultad */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 pt-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Cant. aprox. *
              </label>
              <input
                type="number"
                min={1}
                max={200}
                required
                value={servings}
                onChange={(e) => setServings(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Unidad raciones
              </label>
              <input
                type="text"
                value={servingsUnit}
                onChange={(e) => setServingsUnit(e.target.value)}
                placeholder="personas, raciones, uds..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Prep. (min)
              </label>
              <input
                type="number"
                min={0}
                max={2880}
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(e.target.value)}
                placeholder="Ej. 15"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Cocción (min)
              </label>
              <input
                type="number"
                min={0}
                max={2880}
                value={cookMinutes}
                onChange={(e) => setCookMinutes(e.target.value)}
                placeholder="Ej. 30"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Dificultad
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as RecipeDifficulty)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              >
                <option value="easy">Fácil</option>
                <option value="medium">Media</option>
                <option value="hard">Elaborada</option>
              </select>
            </div>
          </div>
        </section>

        {/* 3. Ingredientes */}
        <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7 space-y-4 shadow-xs">
          <div>
            <h2 className="font-serif-display text-xl font-bold">3. Ingredientes</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Si pones cantidad numérica, los visitantes podrán recalcular automáticamente para más
              o menos personas y agruparlos en la lista de la compra.
            </p>
          </div>

          <datalist id="unidades-cocina">
            <option value="g" />
            <option value="kg" />
            <option value="ml" />
            <option value="l" />
            <option value="unidades" />
            <option value="cucharadas" />
            <option value="cucharaditas" />
            <option value="dientes" />
            <option value="pizca" />
            <option value="vasos" />
          </datalist>

          <div className="space-y-3">
            {ingredients.map((ing, idx) => (
              <div
                key={ing.key}
                className="p-3.5 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] grid grid-cols-12 gap-2.5 items-center"
              >
                <input
                  type="text"
                  value={ing.quantity}
                  onChange={(e) => updateIngredient(idx, 'quantity', e.target.value)}
                  placeholder="Cant. (250)"
                  className="col-span-4 sm:col-span-2 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-sm"
                />
                <input
                  type="text"
                  list="unidades-cocina"
                  value={ing.unit}
                  onChange={(e) => updateIngredient(idx, 'unit', e.target.value)}
                  placeholder="Unidad (g)"
                  className="col-span-8 sm:col-span-2 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-sm"
                />
                <input
                  type="text"
                  value={ing.name}
                  onChange={(e) => updateIngredient(idx, 'name', e.target.value)}
                  placeholder="Ingrediente * (ej. Harina de fuerza)"
                  className="col-span-12 sm:col-span-4 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-sm"
                />
                <input
                  type="text"
                  value={ing.notes}
                  onChange={(e) => updateIngredient(idx, 'notes', e.target.value)}
                  placeholder="Nota (ej. picado)"
                  className="col-span-6 sm:col-span-2 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-xs"
                />
                <div className="col-span-6 sm:col-span-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={ing.groupName}
                    onChange={(e) => updateIngredient(idx, 'groupName', e.target.value)}
                    placeholder="Grupo opc."
                    title="Opcional: ej. Para la masa, Para la salsa"
                    className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => removeIngredient(idx)}
                    disabled={ingredients.length <= 1}
                    className="p-2 rounded-xl text-[var(--text-muted)] hover:text-red-600 disabled:opacity-30 cursor-pointer shrink-0"
                    aria-label="Eliminar ingrediente"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addIngredient}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--accent-terracotta-soft)] hover:text-[var(--accent-terracotta)] transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Añadir ingrediente
          </button>
        </section>

        {/* 4. Pasos de elaboración (con foto opcional por paso) */}
        <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif-display text-xl font-bold">4. Elaboración paso a paso</h2>
            <button
              type="button"
              onClick={() => setShowRobotFields((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                showRobotFields
                  ? 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage)] border-transparent'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-warm)]'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              {showRobotFields
                ? 'Ocultar campos de robot de cocina'
                : 'Mostrar campos de robot (Temp / Vel)'}
            </button>
          </div>

          <div className="space-y-4">
            {steps.map((st, idx) => (
              <div
                key={st.key}
                className="p-4 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-[var(--accent-terracotta)] text-white text-xs font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={st.title}
                      onChange={(e) => updateStep(idx, 'title', e.target.value)}
                      placeholder="Título corto opcional (ej. Preparar el sofrito)"
                      className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-sm font-semibold w-52 sm:w-80"
                    />
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveStep(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] disabled:opacity-30 cursor-pointer"
                      title="Subir paso"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStep(idx, 1)}
                      disabled={idx === steps.length - 1}
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] disabled:opacity-30 cursor-pointer"
                      title="Bajar paso"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStep(idx)}
                      disabled={steps.length <= 1}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-600 disabled:opacity-30 cursor-pointer"
                      title="Eliminar paso"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={st.instruction}
                  onChange={(e) => updateStep(idx, 'instruction', e.target.value)}
                  placeholder="Explica con claridad este paso de la receta..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
                />

                {st.imageUrl && (
                  <div className="relative inline-block rounded-xl overflow-hidden border border-[var(--border-warm)]">
                    <img
                      src={st.imageUrl}
                      alt={`Paso ${idx + 1}`}
                      className="h-28 w-44 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => updateStep(idx, 'imageUrl', null)}
                      className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/70 text-white hover:bg-black cursor-pointer"
                      title="Quitar foto del paso"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={st.timerMinutes}
                    onChange={(e) => updateStep(idx, 'timerMinutes', e.target.value)}
                    placeholder="⏱ Temporizador opc. (min)"
                    className="w-48 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-xs"
                  />

                  {showRobotFields && (
                    <>
                      <input
                        type="text"
                        value={st.robotTemp}
                        onChange={(e) => updateStep(idx, 'robotTemp', e.target.value)}
                        placeholder="🌡 Temp. robot (120 °C / Varoma)"
                        className="w-48 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-xs"
                      />
                      <input
                        type="text"
                        value={st.robotSpeed}
                        onChange={(e) => updateStep(idx, 'robotSpeed', e.target.value)}
                        placeholder="⚙️ Vel. robot (Vel. cuchara)"
                        className="w-48 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-xs"
                      />
                    </>
                  )}

                  {!st.imageUrl && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-warm)] hover:border-[var(--accent-terracotta)] text-xs font-semibold cursor-pointer">
                      {uploadingStepIdx === idx ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-terracotta)]" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5 text-[var(--accent-sage)]" />
                      )}
                      <span>Foto del paso</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingStepIdx !== null}
                        onChange={(e) => handleStepPhotoSelect(idx, e)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addStep}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--bg-subtle)] hover:bg-[var(--accent-terracotta-soft)] hover:text-[var(--accent-terracotta)] transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Añadir siguiente paso
          </button>
        </section>

        {/* 5. Sección de "Trucos" y Fuente */}
        <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7 space-y-5 shadow-xs">
          <h2 className="font-serif-display text-xl font-bold">5. Trucos y fuente original</h2>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-amber-text)] mb-1.5">
              <Lightbulb className="w-4 h-4" />
              Sección de Trucos y consejos (opcional)
            </label>
            <textarea
              rows={4}
              value={tips}
              onChange={(e) => setTips(e.target.value)}
              placeholder="Ej. • Sustituye la nata por leche evaporada para aligerar la salsa.&#10;• Cómo conservarlo o congelarlo sin que pierda textura..."
              className="w-full px-4 py-3 rounded-xl bg-[var(--accent-amber-soft)]/50 border border-[var(--accent-amber-border)] text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                Fuente / De dónde viene la receta
              </label>
              <input
                type="text"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="Ej. Abuela Carmen, Libro 1080 Recetas, Canal de YouTube..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                <Link2 className="w-3.5 h-3.5" />
                Enlace URL de la fuente (opcional)
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-sm"
              />
            </div>
          </div>

          {user?.role === 'admin' && (
            <label className="inline-flex items-center gap-2.5 pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent-terracotta)]"
              />
              <span className="text-sm font-medium">
                Marcar como receta destacada al principio del catálogo
              </span>
            </label>
          )}
        </section>

        {/* Submit Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pb-8">
          <button
            type="button"
            disabled={saving}
            onClick={(e) => handleSubmit(e as any, 'draft')}
            className="px-5 py-3 rounded-xl text-sm font-semibold border border-[var(--border-warm)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] transition disabled:opacity-50 cursor-pointer"
          >
            Guardar como borrador
          </button>

          <button
            type="submit"
            disabled={saving}
            onClick={() => setStatus('published')}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold bg-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-hover)] text-white shadow-sm transition disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isEditing ? 'Guardar y publicar cambios' : 'Publicar receta'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
