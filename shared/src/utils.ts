export type SourcePlatform = 'youtube' | 'instagram' | 'tiktok' | 'web' | 'text';

/**
 * Normalizes Spanish strings into clean URL-safe slugs.
 */
export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

/**
 * Scales an ingredient numeric quantity proportionally from baseServings to targetServings.
 */
export function scaleQuantity(
  quantity: number | null | undefined,
  baseServings: number,
  targetServings: number
): number | null {
  if (quantity === null || quantity === undefined || Number.isNaN(quantity)) {
    return null;
  }
  if (baseServings <= 0 || targetServings <= 0) {
    return quantity;
  }
  const raw = (quantity * targetServings) / baseServings;
  // Round sensibly: keep up to 2 decimal places, avoid floating point noise
  if (raw >= 100) {
    return Math.round(raw);
  }
  if (raw >= 10) {
    return Math.round(raw * 10) / 10;
  }
  return Math.round(raw * 100) / 100;
}

/**
 * Formats a numeric quantity for culinary display in Spanish (uses friendly fractions or comma decimal).
 */
export function formatQuantity(quantity: number | null | undefined): string {
  if (quantity === null || quantity === undefined || Number.isNaN(quantity)) {
    return '';
  }

  const whole = Math.floor(quantity);
  const fraction = quantity - whole;

  const fractionMap: Array<[number, string]> = [
    [0.25, '¼'],
    [1 / 3, '⅓'],
    [0.5, '½'],
    [2 / 3, '⅔'],
    [0.75, '¾'],
  ];

  if (quantity < 20) {
    for (const [target, symbol] of fractionMap) {
      if (Math.abs(fraction - target) < 0.035) {
        return whole > 0 ? `${whole} ${symbol}` : symbol;
      }
    }
  }

  if (Math.abs(fraction) < 0.01) {
    return String(Math.round(quantity));
  }

  const rounded = Math.round(quantity * 100) / 100;
  return rounded.toString().replace('.', ',');
}

/**
 * Formats duration in minutes to a readable Spanish label (e.g. "45 min", "1 h 20 min").
 */
export function formatDuration(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return '—';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} h`;
  return `${hrs} h ${mins} min`;
}

/**
 * Detects source platform from an optional URL to display a rich citation badge.
 */
export function detectSourcePlatform(sourceUrl?: string | null): SourcePlatform {
  if (!sourceUrl || !sourceUrl.trim()) return 'text';
  try {
    const host = new URL(sourceUrl.trim()).hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) return 'youtube';
    if (host.includes('instagram.com')) return 'instagram';
    if (host.includes('tiktok.com')) return 'tiktok';
    return 'web';
  } catch {
    return 'text';
  }
}
