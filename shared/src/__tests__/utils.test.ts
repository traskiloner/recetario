import { describe, expect, it } from 'vitest';
import {
  slugify,
  scaleQuantity,
  formatQuantity,
  formatDuration,
  detectSourcePlatform,
} from '../utils';

describe('@recetario/shared utils', () => {
  it('slugifies Spanish recipe names accurately', () => {
    expect(slugify('Croquetas Caseras de Jamón Ibérico')).toBe(
      'croquetas-caseras-de-jamon-iberico'
    );
    expect(slugify('  Puré de Calabacín (Robot de Cocina)!! ')).toBe(
      'pure-de-calabacin-robot-de-cocina'
    );
  });

  it('scales ingredient quantities proportionally across servings', () => {
    expect(scaleQuantity(200, 4, 6)).toBe(300);
    expect(scaleQuantity(1, 4, 2)).toBe(0.5);
    expect(scaleQuantity(null, 4, 8)).toBeNull();
  });

  it('formats quantities using culinary fractions and Spanish comma decimals', () => {
    expect(formatQuantity(0.5)).toBe('½');
    expect(formatQuantity(1.25)).toBe('1 ¼');
    expect(formatQuantity(250)).toBe('250');
    expect(formatQuantity(2.4)).toBe('2,4');
  });

  it('formats durations cleanly', () => {
    expect(formatDuration(25)).toBe('25 min');
    expect(formatDuration(60)).toBe('1 h');
    expect(formatDuration(95)).toBe('1 h 35 min');
    expect(formatDuration(0)).toBe('—');
  });

  it('detects external source platforms', () => {
    expect(detectSourcePlatform('https://www.youtube.com/watch?v=abc')).toBe('youtube');
    expect(detectSourcePlatform('https://youtu.be/abc')).toBe('youtube');
    expect(detectSourcePlatform('https://www.instagram.com/reel/xyz')).toBe('instagram');
    expect(detectSourcePlatform('https://www.tiktok.com/@chef/video/1')).toBe('tiktok');
    expect(detectSourcePlatform('https://directoalpaladar.com/receta')).toBe('web');
    expect(detectSourcePlatform('')).toBe('text');
  });
});
