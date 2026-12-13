import { describe, expect, it } from 'vitest';
import {
  MAX_RECENT_COLORS,
  hexToHsl,
  hslToHex,
  normalizeHexColor,
  pushRecentColor,
} from '../colorUtils';
import type { HexColor } from '../../types';

describe('colorUtils', () => {
  it('normalizes 3-digit and 6-digit hex strings', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor('ff5500')).toBe('#ff5500');
    expect(normalizeHexColor('invalid')).toBeNull();
  });

  it('round-trips hex <-> HSL accurately for primary colors', () => {
    const red = hexToHsl('#ff0000');
    expect(red).toEqual({ h: 0, s: 100, l: 50 });
    expect(hslToHex(red.h, red.s, red.l)).toBe('#ff0000');
  });

  it('pushes recent colors to front, deduplicates case-insensitively, and caps length', () => {
    let recent: HexColor[] = [];
    recent = pushRecentColor(recent, '#FF0000');
    recent = pushRecentColor(recent, '#00ff00');
    recent = pushRecentColor(recent, '#0000ff');
    expect(recent).toEqual(['#0000ff', '#00ff00', '#ff0000']);

    // Re-adding an existing color moves it to index 0 without duplicating.
    recent = pushRecentColor(recent, '#ff0000');
    expect(recent).toEqual(['#ff0000', '#0000ff', '#00ff00']);

    // Re-adding the color already at index 0 returns the same reference.
    const sameRef = pushRecentColor(recent, '#FF0000');
    expect(sameRef).toBe(recent);

    // Caps at MAX_RECENT_COLORS (8).
    const overflowColors: HexColor[] = [
      '#111111',
      '#222222',
      '#333333',
      '#444444',
      '#555555',
      '#666666',
      '#777777',
      '#888888',
      '#999999',
    ];
    let capped: HexColor[] = [];
    for (const color of overflowColors) {
      capped = pushRecentColor(capped, color);
    }
    expect(capped).toHaveLength(MAX_RECENT_COLORS);
    expect(capped[0]).toBe('#999999');
    expect(capped[capped.length - 1]).toBe('#222222');
  });
});
