import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import sharp from 'sharp';
import { GoogleGenAI, Type, createPartFromUri } from '@google/genai';
import {
  DIETARY_TAG_OPTIONS,
  type ImportedRecipeDraftDTO,
  type RecipeDifficulty,
} from '@recetario/shared';
import { config } from '../config';
import { logger } from '../logger';
import { HttpError } from './http';
import { DEFAULT_GEMINI_MODEL, resolveGeminiConfig } from './aiSecret';

const execFileAsync = promisify(execFile);

const ALLOWED_SOCIAL_HOSTS = [
  'instagram.com',
  'www.instagram.com',
  'tiktok.com',
  'www.tiktok.com',
  'vm.tiktok.com',
  'vt.tiktok.com',
  'm.tiktok.com',
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
];

const MAX_VIDEO_DURATION_SECONDS = 300; // 5 minutes max for short-form recipe videos

export function isSocialVideoUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_SOCIAL_HOSTS.includes(host);
  } catch {
    return false;
  }
}

function detectPlatformLabel(rawUrl?: string | null): string {
  if (!rawUrl) return 'Vídeo';
  const lower = rawUrl.toLowerCase();
  if (lower.includes('instagram.com')) return 'Instagram';
  if (lower.includes('tiktok.com')) return 'TikTok';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  return 'Vídeo';
}

const RECIPE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Título limpio y apetecible de la receta en español, sin hashtags ni emojis.',
    },
    summary: {
      type: Type.STRING,
      description: 'Resumen breve de 1 o 2 frases describiendo el plato.',
    },
    servings: {
      type: Type.INTEGER,
      description: 'Número aproximado de personas o raciones (ej. 4).',
    },
    servingsUnit: {
      type: Type.STRING,
      description: 'Unidad de las raciones, ej. "personas", "unidades", "raciones".',
    },
    prepMinutes: {
      type: Type.INTEGER,
      description: 'Minutos estimados de preparación activa.',
    },
    cookMinutes: {
      type: Type.INTEGER,
      description: 'Minutos estimados de cocción, horneado o reposo.',
    },
    difficulty: {
      type: Type.STRING,
      description: 'Nivel de dificultad: "easy", "medium" o "hard".',
    },
    dietaryTags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: `Etiquetas aplicables de entre: ${DIETARY_TAG_OPTIONS.join(', ')}.`,
    },
    tips: {
      type: Type.STRING,
      description:
        'Trucos, consejos de conservación o secretos mencionados en el audio o texto del vídeo, separados por saltos de línea con viñeta "• ". Vacío si no hay.',
    },
    ingredients: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          groupName: {
            type: Type.STRING,
            description: 'Grupo opcional si hay varias partes (ej. "Para la salsa"), o vacío.',
          },
          quantity: {
            type: Type.NUMBER,
            description: 'Cantidad numérica (ej. 250, 0.5, 2) o 0 si es "al gusto".',
          },
          unit: {
            type: Type.STRING,
            description: 'Unidad en español (ej. "g", "ml", "cucharadas", "unidades", "dientes") o vacío.',
          },
          name: {
            type: Type.STRING,
            description: 'Nombre limpio del ingrediente en español.',
          },
          notes: {
            type: Type.STRING,
            description: 'Nota opcional de preparación (ej. "picado fino", "a temperatura ambiente").',
          },
        },
        required: ['name'],
      },
    },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Título corto del paso (ej. "Dorar las verduras").',
          },
          instruction: {
            type: Type.STRING,
            description: 'Explicación clara y detallada del paso en español.',
          },
          timerMinutes: {
            type: Type.INTEGER,
            description: 'Minutos de temporizador si el paso indica un tiempo concreto, o 0 si no aplica.',
          },
          robotTemp: {
            type: Type.STRING,
            description: 'Temperatura si se usa robot de cocina (ej. "120 °C", "Varoma") o vacío.',
          },
          robotSpeed: {
            type: Type.STRING,
            description: 'Velocidad/modo si se usa robot de cocina (ej. "Vel. cuchara") o vacío.',
          },
        },
        required: ['instruction'],
      },
    },
  },
  required: ['title', 'servings', 'servingsUnit', 'ingredients', 'steps'],
};

async function compressVideoAndExtractCover(
  rawVideoPath: string,
  tmpDir: string
): Promise<{
  optimizedVideoPath: string;
  mimeType: string;
  coverImageUrl: string | null;
  thumbnailUrl: string | null;
}> {
  const compressedPath = path.join(tmpDir, 'compressed.mp4');
  const framePath = path.join(tmpDir, 'frame.jpg');

  let optimizedVideoPath = rawVideoPath;
  let mimeType = 'video/mp4';

  // 1. Compress to lightweight 360p MP4 with 16kHz mono audio for fast upload from home internet
  try {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        rawVideoPath,
        '-t',
        String(MAX_VIDEO_DURATION_SECONDS),
        '-vf',
        "scale=-2:'min(360,ih)'",
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '30',
        '-c:a',
        'aac',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-b:a',
        '48k',
        '-movflags',
        '+faststart',
        compressedPath,
      ],
      { timeout: 60000 }
    );
    const stat = await fs.stat(compressedPath);
    if (stat.size > 1000) {
      optimizedVideoPath = compressedPath;
      mimeType = 'video/mp4';
    }
  } catch (err) {
    logger.warn({ err }, 'ffmpeg compression unavailable or skipped; using original video file');
  }

  // 2. Extract a clean cover frame and encode WebP + thumbnail into uploadsDir
  let coverImageUrl: string | null = null;
  let thumbnailUrl: string | null = null;

  try {
    await execFileAsync(
      'ffmpeg',
      ['-y', '-ss', '00:00:01.500', '-i', rawVideoPath, '-frames:v', '1', '-q:v', '3', framePath],
      { timeout: 15000 }
    );
    const frameBuf = await fs.readFile(framePath);
    await fs.mkdir(config.uploadsDir, { recursive: true });

    const id = crypto.randomUUID();
    const mainFilename = `${id}.webp`;
    const thumbFilename = `${id}-thumb.webp`;

    await Promise.all([
      sharp(frameBuf)
        .rotate()
        .resize({ width: 1400, height: 1050, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(path.join(config.uploadsDir, mainFilename)),
      sharp(frameBuf)
        .rotate()
        .resize({ width: 640, height: 480, fit: 'cover' })
        .webp({ quality: 78 })
        .toFile(path.join(config.uploadsDir, thumbFilename)),
    ]);

    coverImageUrl = `/uploads/${mainFilename}`;
    thumbnailUrl = `/uploads/${thumbFilename}`;
  } catch {
    // Cover extraction is best-effort
  }

  return { optimizedVideoPath, mimeType, coverImageUrl, thumbnailUrl };
}

async function analyzeWithGeminiModel(params: {
  apiKey: string;
  preferredModel: string;
  videoPath: string;
  mimeType: string;
  captionText?: string;
  sourceName: string | null;
  sourceUrl: string | null;
  coverImageUrl: string | null;
  thumbnailUrl: string | null;
}): Promise<ImportedRecipeDraftDTO> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });

  let uploadedFile: any = null;
  try {
    uploadedFile = await ai.files.upload({
      file: params.videoPath,
      config: { mimeType: params.mimeType },
    });

    if (!uploadedFile?.name) {
      throw new HttpError(502, 'No se pudo subir el vídeo temporal a Gemini Files API');
    }

    // Wait until Gemini finishes indexing the video stream (up to ~75s)
    let currentFile = await ai.files.get({ name: uploadedFile.name });
    let attempts = 0;
    while (String(currentFile.state) === 'PROCESSING' && attempts < 34) {
      await new Promise((r) => setTimeout(r, 2200));
      currentFile = await ai.files.get({ name: uploadedFile.name });
      attempts++;
    }

    if (String(currentFile.state) !== 'ACTIVE' || !currentFile.uri) {
      throw new HttpError(
        422,
        `Gemini no pudo activar el vídeo a tiempo (estado: ${String(currentFile.state)})`
      );
    }

    const prompt = [
      'Eres un chef profesional español. Analiza este vídeo de cocina completo (tanto el AUDIO hablado como los TEXTOS/RÓTULOS sobreimpresos en imagen y las acciones visuales) para extraer la receta completa y estructurada en español.',
      params.captionText
        ? `\nTexto/descripción original que acompaña a la publicación:\n"""\n${params.captionText.slice(0, 4000)}\n"""\n`
        : '',
      'Reglas importantes:',
      '1. Combina las cantidades que salgan escritas en pantalla, las dichas por voz y las del texto de descripción.',
      '2. Convierte las cantidades a número decimal en `quantity` (ej. 250, 0.5, 2). Si un ingrediente es "al gusto" o "una pizca", pon `quantity: 0`.',
      '3. Redacta los pasos claros, ordenados y fáciles de seguir cocinando. Si mencionan tiempos concretos de horneado/cocción en un paso, ponlos en `timerMinutes`.',
      '4. Si en el vídeo usan un robot de cocina (Thermomix, Mambo, Monsieur Cuisine), rellena `robotTemp` y `robotSpeed` en los pasos correspondientes.',
      '5. Extrae cualquier consejo o secreto que comenten en `tips` usando viñetas "• ".',
    ].join('\n');

    // Try preferred model first, then automatic fallback chain if 404 (deprecated/renamed) or 429 (quota)
    const candidateModels = Array.from(
      new Set([
        params.preferredModel || DEFAULT_GEMINI_MODEL,
        'gemini-3.5-flash-lite',
        'gemini-3.5-flash',
      ])
    );

    let responseText = '';
    let lastModelErr: any = null;

    for (const candidateModel of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model: candidateModel,
          contents: [
            createPartFromUri(currentFile.uri, currentFile.mimeType || params.mimeType),
            prompt,
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: RECIPE_RESPONSE_SCHEMA,
            temperature: 0.2,
          },
        });
        responseText = response.text || '';
        lastModelErr = null;
        break;
      } catch (modelErr: any) {
        lastModelErr = modelErr;
        const errStr = String(modelErr?.status || '') + ' ' + String(modelErr?.message || '');
        if (errStr.includes('404') || errStr.includes('NOT_FOUND') || errStr.includes('429')) {
          logger.warn(
            { model: candidateModel, reason: errStr.slice(0, 200) },
            'Gemini model unavailable or rate-limited; trying next candidate model'
          );
          continue;
        }
        throw modelErr;
      }
    }

    if (lastModelErr) {
      throw lastModelErr;
    }

    if (!responseText) {
      throw new HttpError(502, 'El modelo de IA no devolvió datos para este vídeo');
    }

    const parsed = JSON.parse(responseText);
    const allowedTags = new Set<string>(DIETARY_TAG_OPTIONS);
    const difficulty: RecipeDifficulty =
      parsed.difficulty === 'medium' || parsed.difficulty === 'hard'
        ? parsed.difficulty
        : 'easy';

    const ingredients = Array.isArray(parsed.ingredients)
      ? parsed.ingredients
          .filter((i: any) => i && typeof i.name === 'string' && i.name.trim().length > 0)
          .map((i: any, idx: number) => ({
            groupName: i.groupName?.trim() || null,
            quantity:
              typeof i.quantity === 'number' && i.quantity > 0
                ? Math.round(i.quantity * 100) / 100
                : null,
            unit: i.unit?.trim() || null,
            name: i.name.trim().slice(0, 140),
            notes: i.notes?.trim() || null,
            sortOrder: idx,
          }))
      : [];

    const steps = Array.isArray(parsed.steps)
      ? parsed.steps
          .filter(
            (s: any) => s && typeof s.instruction === 'string' && s.instruction.trim().length > 0
          )
          .map((s: any, idx: number) => ({
            stepNumber: idx + 1,
            title: s.title?.trim()?.slice(0, 100) || null,
            instruction: s.instruction.trim().slice(0, 4000),
            timerMinutes:
              typeof s.timerMinutes === 'number' && s.timerMinutes > 0
                ? Math.round(s.timerMinutes)
                : null,
            robotTemp: s.robotTemp?.trim()?.slice(0, 40) || null,
            robotSpeed: s.robotSpeed?.trim()?.slice(0, 60) || null,
            imageUrl: null,
          }))
      : [];

    return {
      title: String(parsed.title || 'Receta de vídeo').trim().slice(0, 140),
      summary: parsed.summary ? String(parsed.summary).trim().slice(0, 400) : null,
      coverImageUrl: params.coverImageUrl,
      thumbnailUrl: params.thumbnailUrl,
      servings: Math.min(200, Math.max(1, Number(parsed.servings) || 4)),
      servingsUnit: String(parsed.servingsUnit || 'personas').trim().slice(0, 30),
      prepMinutes:
        typeof parsed.prepMinutes === 'number' && parsed.prepMinutes > 0
          ? Math.round(parsed.prepMinutes)
          : null,
      cookMinutes:
        typeof parsed.cookMinutes === 'number' && parsed.cookMinutes > 0
          ? Math.round(parsed.cookMinutes)
          : null,
      difficulty,
      dietaryTags: Array.isArray(parsed.dietaryTags)
        ? parsed.dietaryTags.filter((t: string) => allowedTags.has(t))
        : [],
      tips: parsed.tips ? String(parsed.tips).trim().slice(0, 4000) : null,
      sourceName: params.sourceName,
      sourceUrl: params.sourceUrl,
      usedAi: true,
      ingredients:
        ingredients.length > 0
          ? ingredients
          : [
              {
                groupName: null,
                quantity: null,
                unit: null,
                name: 'Revisar ingredientes del vídeo',
                notes: null,
                sortOrder: 0,
              },
            ],
      steps:
        steps.length > 0
          ? steps
          : [
              {
                stepNumber: 1,
                title: null,
                instruction: 'Revisar elaboración del vídeo.',
                timerMinutes: null,
                robotTemp: null,
                robotSpeed: null,
                imageUrl: null,
              },
            ],
    };
  } catch (err: any) {
    if (err instanceof HttpError) throw err;
    const rawMsg = String(err?.message || '');
    let cleanApiReason = rawMsg;
    try {
      const parsedErr = JSON.parse(rawMsg);
      if (parsedErr?.error?.message) {
        cleanApiReason = String(parsedErr.error.message);
      }
    } catch {
      // keep rawMsg
    }

    if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('API key not valid')) {
      throw new HttpError(
        400,
        'La clave GEMINI_API_KEY configurada no es válida. Revísala en Administración o Portainer.'
      );
    }
    if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED')) {
      throw new HttpError(
        429,
        `Límite gratuito de Gemini alcanzado temporalmente: ${cleanApiReason.slice(0, 180)}`
      );
    }
    logger.error({ err }, 'Gemini video analysis error');
    throw new HttpError(
      502,
      `Error de Gemini IA: ${cleanApiReason.slice(0, 220) || 'No se pudo completar el análisis'}`
    );
  } finally {
    if (uploadedFile?.name) {
      await ai.files.delete({ name: uploadedFile.name }).catch(() => undefined);
    }
  }
}

/**
 * Downloads a public Instagram Reel / TikTok / YouTube Short via yt-dlp and extracts the recipe with Gemini.
 */
export async function importRecipeFromSocialVideoUrl(
  rawUrl: string
): Promise<ImportedRecipeDraftDTO> {
  if (!isSocialVideoUrl(rawUrl)) {
    throw new HttpError(400, 'URL de vídeo social no soportada');
  }

  const { apiKey, model } = await resolveGeminiConfig();
  if (!apiKey) {
    throw new HttpError(
      400,
      'Para analizar vídeos de Instagram o TikTok necesitas configurar tu GEMINI_API_KEY gratuita (en Portainer o en Administración → Ajustes).'
    );
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'recetario-ytdlp-'));

  try {
    // 1. Fetch JSON metadata safely via execFile (no shell interpolation)
    let meta: any = {};
    try {
      const { stdout } = await execFileAsync(
        'yt-dlp',
        ['--no-playlist', '--dump-single-json', '--no-warnings', '--', rawUrl.trim()],
        { timeout: 45000, maxBuffer: 12 * 1024 * 1024 }
      );
      meta = JSON.parse(stdout);
    } catch (err: any) {
      const stderr = String(err?.stderr || err?.message || '');
      if (err?.code === 'ENOENT') {
        throw new HttpError(
          500,
          'yt-dlp no está instalado en el servidor. Usa el botón "Subir vídeo" o despliega la imagen Docker del backend.'
        );
      }
      if (
        rawUrl.toLowerCase().includes('instagram.com') ||
        stderr.toLowerCase().includes('login') ||
        stderr.toLowerCase().includes('rate-limit')
      ) {
        throw new HttpError(
          422,
          'Instagram ha bloqueado la descarga automática de este enlace (pide sesión). Descarga/guarda el vídeo en tu móvil o PC y usa el botón "Subir vídeo" justo al lado.'
        );
      }
      throw new HttpError(
        422,
        'No se pudo descargar el vídeo desde ese enlace. Prueba con el botón "Subir vídeo".'
      );
    }

    if (typeof meta.duration === 'number' && meta.duration > MAX_VIDEO_DURATION_SECONDS) {
      throw new HttpError(
        400,
        'El vídeo dura más de 5 minutos. Esta función está pensada para Reels, TikToks y Shorts de recetas.'
      );
    }

    // 2. Download video stream up to 480p / 55 MB
    const outputTemplate = path.join(tmpDir, 'video.%(ext)s');
    await execFileAsync(
      'yt-dlp',
      [
        '--no-playlist',
        '--no-warnings',
        '-f',
        'mp4[height<=480]/best[height<=480]/mp4/best',
        '--max-filesize',
        '55M',
        '-o',
        outputTemplate,
        '--',
        rawUrl.trim(),
      ],
      { timeout: 60000 }
    );

    const files = await fs.readdir(tmpDir);
    const downloadedFile = files.find((f) => f.startsWith('video.'));
    if (!downloadedFile) {
      throw new HttpError(
        422,
        'El vídeo supera el límite de tamaño o no pudo descargarse. Prueba subiéndolo directamente.'
      );
    }

    const rawVideoPath = path.join(tmpDir, downloadedFile);
    const { optimizedVideoPath, mimeType, coverImageUrl, thumbnailUrl } =
      await compressVideoAndExtractCover(rawVideoPath, tmpDir);

    const platform = detectPlatformLabel(rawUrl);
    const creator = meta.uploader || meta.channel || meta.uploader_id || '';
    const sourceName = creator ? `${platform} (${creator})` : platform;
    const captionText = [meta.title, meta.description].filter(Boolean).join('\n\n');

    return await analyzeWithGeminiModel({
      apiKey,
      preferredModel: model,
      videoPath: optimizedVideoPath,
      mimeType,
      captionText,
      sourceName: sourceName.slice(0, 140),
      sourceUrl: meta.webpage_url || rawUrl.trim(),
      coverImageUrl,
      thumbnailUrl,
    });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Analyzes an uploaded video file (.mp4, .mov, .webm) directly from the user's phone or PC.
 */
export async function importRecipeFromUploadedVideoBuffer(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  sourceUrl?: string | null;
  captionHint?: string | null;
}): Promise<ImportedRecipeDraftDTO> {
  const { apiKey, model } = await resolveGeminiConfig();
  if (!apiKey) {
    throw new HttpError(
      400,
      'Para analizar vídeos con IA necesitas configurar tu GEMINI_API_KEY gratuita (en Portainer o en Administración → Ajustes).'
    );
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'recetario-upload-vid-'));

  try {
    const ext = path.extname(params.originalName || '.mp4').slice(0, 8) || '.mp4';
    const rawVideoPath = path.join(tmpDir, `input${ext}`);
    await fs.writeFile(rawVideoPath, params.buffer);

    const { optimizedVideoPath, mimeType, coverImageUrl, thumbnailUrl } =
      await compressVideoAndExtractCover(rawVideoPath, tmpDir);

    const cleanUrl =
      params.sourceUrl && /^https?:\/\/.+/i.test(params.sourceUrl.trim())
        ? params.sourceUrl.trim()
        : null;
    const sourceName = cleanUrl
      ? `${detectPlatformLabel(cleanUrl)} (vídeo importado)`
      : 'Receta extraída de vídeo';

    return await analyzeWithGeminiModel({
      apiKey,
      preferredModel: model,
      videoPath: optimizedVideoPath,
      mimeType: optimizedVideoPath === rawVideoPath ? params.mimeType || 'video/mp4' : mimeType,
      captionText: params.captionHint || undefined,
      sourceName,
      sourceUrl: cleanUrl,
      coverImageUrl,
      thumbnailUrl,
    });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
