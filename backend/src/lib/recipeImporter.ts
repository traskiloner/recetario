import dns from 'dns/promises';
import net from 'net';
import type {
  ImportedRecipeDraftDTO,
  RecipeIngredientInput,
  RecipeStepInput,
} from '@recetario/shared';
import { HttpError } from './http';

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::1' || norm === '::') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd')) return true; // Unique local
    if (norm.startsWith('fe8') || norm.startsWith('fe9') || norm.startsWith('fea') || norm.startsWith('feb')) {
      return true; // Link-local
    }
    if (norm.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(norm.slice(7));
    }
  }
  return false;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new HttpError(400, 'La URL proporcionada no es válida');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new HttpError(400, 'Solo se permiten enlaces http:// o https://');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'db' ||
    host === 'backend' ||
    host === 'frontend'
  ) {
    throw new HttpError(400, 'No se permite importar desde direcciones internas o locales');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new HttpError(400, 'No se permite importar desde direcciones IP privadas');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      throw new HttpError(400, 'No se pudo resolver el dominio de la URL');
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new HttpError(400, 'El dominio apunta a una red privada no permitida');
      }
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'No se pudo conectar con el dominio indicado');
  }

  return parsed;
}

async function fetchSafeHtml(initialUrl: string): Promise<{ html: string; finalUrl: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 4; hop++) {
    const safeUrl = await assertSafeExternalUrl(currentUrl);
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; RecetarioImporter/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new HttpError(400, 'Redirección inválida en la URL de origen');
      currentUrl = new URL(loc, safeUrl).toString();
      continue;
    }

    if (!res.ok) {
      throw new HttpError(400, `La web de origen devolvió un error (HTTP ${res.status})`);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      const text = await res.text();
      return { html: text.slice(0, 2_000_000), finalUrl: safeUrl.toString() };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    const maxBytes = 2 * 1024 * 1024; // 2 MB cap

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => undefined);
          break;
        }
        chunks.push(value);
      }
    }

    const html = Buffer.concat(chunks).toString('utf-8');
    return { html, finalUrl: safeUrl.toString() };
  }

  throw new HttpError(400, 'Demasiadas redirecciones en la URL indicada');
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseIsoDurationToMinutes(iso?: unknown): number | null {
  if (typeof iso !== 'string') return null;
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(iso.trim());
  if (!match) return null;
  const days = Number(match[1] || 0);
  const hours = Number(match[2] || 0);
  const mins = Number(match[3] || 0);
  const secs = Number(match[4] || 0);
  const total = days * 1440 + hours * 60 + mins + (secs >= 30 ? 1 : 0);
  return total > 0 ? total : null;
}

export function parseIngredientLine(rawLine: string, sortOrder: number): RecipeIngredientInput {
  const cleaned = decodeHtmlEntities(rawLine).replace(/^[-•*]\s*/, '');
  const unicodeMap: Record<string, number> = {
    '¼': 0.25,
    '½': 0.5,
    '¾': 0.75,
    '⅓': 0.33,
    '⅔': 0.67,
  };

  let working = cleaned;
  for (const [sym, val] of Object.entries(unicodeMap)) {
    working = working.replace(new RegExp(`(\\d+)\\s*${sym}`), (_m, whole) =>
      String(Number(whole) + val)
    );
    working = working.replace(sym, String(val));
  }

  // Match e.g. "250 g de harina", "1/2 cucharadita de sal", "2,5 ml aceite", "3 huevos"
  const match =
    /^(\d+(?:[.,]\d+)?|\d+\/\d+)\s*(kg|g|gr|gramos|mg|ml|l|litros|cl|cucharadas?|cdas?|cucharaditas?|cdtas?|vasos?|tazas?|unidades?|uds?|dientes?|pizcas?|latas?|sobres?|ramas?|hojas?)?(?:\s+de\b)?\s+(.+)$/i.exec(
      working
    );

  if (!match) {
    return {
      groupName: null,
      quantity: null,
      unit: null,
      name: cleaned.slice(0, 140) || 'Ingrediente',
      notes: null,
      sortOrder,
    };
  }

  const rawQty = match[1];
  let quantity: number | null = null;
  if (rawQty.includes('/')) {
    const [num, den] = rawQty.split('/').map(Number);
    if (den > 0) quantity = Math.round((num / den) * 100) / 100;
  } else {
    const parsed = Number(rawQty.replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed > 0) quantity = parsed;
  }

  let unit = match[2] ? match[2].toLowerCase() : null;
  if (unit === 'gr' || unit === 'gramos') unit = 'g';
  if (unit === 'litros') unit = 'l';
  if (unit === 'cda' || unit === 'cdas') unit = 'cucharadas';
  if (unit === 'cdta' || unit === 'cdtas') unit = 'cucharaditas';
  if (unit === 'ud' || unit === 'uds') unit = 'unidades';

  const name = match[3].trim().slice(0, 140);

  return {
    groupName: null,
    quantity,
    unit,
    name: name || cleaned.slice(0, 140),
    notes: null,
    sortOrder,
  };
}

function findRecipeJsonLdNode(node: any): any | null {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeJsonLdNode(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === 'object') {
    const typeVal = node['@type'];
    const isRecipe =
      typeVal === 'Recipe' ||
      (Array.isArray(typeVal) && typeVal.some((t) => String(t) === 'Recipe'));
    if (isRecipe) return node;

    if (node['@graph']) {
      const found = findRecipeJsonLdNode(node['@graph']);
      if (found) return found;
    }
  }
  return null;
}

function extractStepsFromInstructions(raw: any): RecipeStepInput[] {
  const steps: Array<{ title: string | null; instruction: string }> = [];

  function walk(item: any) {
    if (!item) return;
    if (typeof item === 'string') {
      const text = decodeHtmlEntities(item);
      if (text.length >= 2) {
        steps.push({ title: null, instruction: text });
      }
      return;
    }
    if (Array.isArray(item)) {
      item.forEach(walk);
      return;
    }
    if (typeof item === 'object') {
      if (item.itemListElement) {
        walk(item.itemListElement);
        return;
      }
      const text = decodeHtmlEntities(String(item.text || item.description || ''));
      const name = item.name ? decodeHtmlEntities(String(item.name)) : null;
      if (text.length >= 2) {
        steps.push({
          title: name && name !== text ? name.slice(0, 100) : null,
          instruction: text.slice(0, 4000),
        });
      }
    }
  }

  walk(raw);

  return steps.map((st, idx) => ({
    stepNumber: idx + 1,
    title: st.title,
    instruction: st.instruction,
    timerMinutes: null,
    robotTemp: null,
    robotSpeed: null,
    imageUrl: null,
  }));
}

export async function importRecipeFromExternalUrl(url: string): Promise<ImportedRecipeDraftDTO> {
  const { html, finalUrl } = await fetchSafeHtml(url);
  const hostName = new URL(finalUrl).hostname.replace(/^www\./i, '');

  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let recipeNode: any = null;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const jsonText = match[1].trim();
      if (!jsonText) continue;
      const parsed = JSON.parse(jsonText);
      const found = findRecipeJsonLdNode(parsed);
      if (found) {
        recipeNode = found;
        break;
      }
    } catch {
      // ignore malformed JSON-LD blocks
    }
  }

  if (recipeNode) {
    const title = decodeHtmlEntities(String(recipeNode.name || 'Receta importada')).slice(0, 140);
    const summary = recipeNode.description
      ? decodeHtmlEntities(String(recipeNode.description)).slice(0, 400)
      : null;

    let servings = 4;
    let servingsUnit = 'personas';
    const rawYield = Array.isArray(recipeNode.recipeYield)
      ? String(recipeNode.recipeYield[0] || '')
      : String(recipeNode.recipeYield || '');
    const yieldMatch = /(\d+)\s*([a-zA-ZáéíóúñÁÉÍÓÚÑ]+)?/.exec(rawYield);
    if (yieldMatch) {
      servings = Math.min(200, Math.max(1, Number(yieldMatch[1]) || 4));
      if (yieldMatch[2]) {
        servingsUnit = yieldMatch[2].toLowerCase().slice(0, 30);
      }
    }

    const prepMinutes = parseIsoDurationToMinutes(recipeNode.prepTime);
    const cookMinutes =
      parseIsoDurationToMinutes(recipeNode.cookTime) ??
      (prepMinutes === null ? parseIsoDurationToMinutes(recipeNode.totalTime) : null);

    const rawIngredients: string[] = Array.isArray(recipeNode.recipeIngredient)
      ? recipeNode.recipeIngredient.map(String)
      : [];
    const ingredients =
      rawIngredients.length > 0
        ? rawIngredients.map((line, idx) => parseIngredientLine(line, idx))
        : [{ groupName: null, quantity: null, unit: null, name: 'Revisar ingredientes en la fuente', notes: null, sortOrder: 0 }];

    const steps = extractStepsFromInstructions(recipeNode.recipeInstructions);
    if (steps.length === 0) {
      steps.push({
        stepNumber: 1,
        title: null,
        instruction: 'Completa los pasos de elaboración consultando la fuente original.',
        timerMinutes: null,
        robotTemp: null,
        robotSpeed: null,
        imageUrl: null,
      });
    }

    const authorObj = Array.isArray(recipeNode.author) ? recipeNode.author[0] : recipeNode.author;
    const publisherName =
      recipeNode.publisher?.name || authorObj?.name || hostName;

    return {
      title,
      summary,
      servings,
      servingsUnit,
      prepMinutes,
      cookMinutes,
      sourceName: decodeHtmlEntities(String(publisherName)).slice(0, 140),
      sourceUrl: finalUrl,
      ingredients,
      steps,
    };
  }

  // Fallback to OpenGraph / HTML <title> if website lacks schema.org/Recipe
  const ogTitleMatch =
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<title[^>]*>([^<]+)<\/title>/i.exec(html);
  const ogDescMatch =
    /<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]+content=["']([^"']+)["']/i.exec(
      html
    );

  const fallbackTitle = ogTitleMatch
    ? decodeHtmlEntities(ogTitleMatch[1]).slice(0, 140)
    : `Receta de ${hostName}`;

  return {
    title: fallbackTitle,
    summary: ogDescMatch ? decodeHtmlEntities(ogDescMatch[1]).slice(0, 400) : null,
    servings: 4,
    servingsUnit: 'personas',
    prepMinutes: null,
    cookMinutes: null,
    sourceName: hostName,
    sourceUrl: finalUrl,
    ingredients: [
      {
        groupName: null,
        quantity: null,
        unit: null,
        name: '',
        notes: null,
        sortOrder: 0,
      },
    ],
    steps: [
      {
        stepNumber: 1,
        title: null,
        instruction: '',
        timerMinutes: null,
        robotTemp: null,
        robotSpeed: null,
        imageUrl: null,
      },
    ],
  };
}
