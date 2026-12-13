import { describe, expect, it } from 'vitest';
import {
  extractPaletteFromBuffer,
  replaceColorInBuffer,
} from '../paletteTools';
import { createPixelBuffer, getPixel, setPixel } from '../pixelBuffer';

describe('paletteTools', () => {
  it('extracts unique opaque colors sorted by frequency descending', () => {
    let buffer = createPixelBuffer(8, 8);
    expect(extractPaletteFromBuffer(buffer)).toEqual([]);

    buffer = setPixel(buffer, 0, 0, '#ff0000');
    buffer = setPixel(buffer, 1, 0, '#ff0000');
    buffer = setPixel(buffer, 2, 0, '#ff0000');
    buffer = setPixel(buffer, 0, 1, '#0000ff');
    buffer = setPixel(buffer, 1, 1, '#0000ff');
    buffer = setPixel(buffer, 0, 2, '#00ff00');

    expect(extractPaletteFromBuffer(buffer)).toEqual([
      { color: '#ff0000', count: 3 },
      { color: '#0000ff', count: 2 },
      { color: '#00ff00', count: 1 },
    ]);

    expect(extractPaletteFromBuffer(buffer, 2)).toHaveLength(2);
  });

  it('replaces colors across full buffer or scoped to a selection mask', () => {
    let buffer = createPixelBuffer(8, 8);
    buffer = setPixel(buffer, 0, 0, '#ff0000');
    buffer = setPixel(buffer, 1, 0, '#ff0000');
    buffer = setPixel(buffer, 5, 5, '#ff0000');
    buffer = setPixel(buffer, 2, 2, '#00ff00');

    // No-op when source equals target
    const same = replaceColorInBuffer(buffer, '#ff0000', '#FF0000');
    expect(same.changed).toBe(false);
    expect(same.replacedCount).toBe(0);
    expect(same.buffer).toBe(buffer);

    // Scoped to selection mask (only 2 of the 3 red pixels)
    const scoped = replaceColorInBuffer(buffer, '#ff0000', '#29adff', [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 2 },
    ]);
    expect(scoped.changed).toBe(true);
    expect(scoped.replacedCount).toBe(2);
    expect(getPixel(scoped.buffer, 0, 0)).toBe('#29adff');
    expect(getPixel(scoped.buffer, 1, 0)).toBe('#29adff');
    expect(getPixel(scoped.buffer, 5, 5)).toBe('#ff0000');
    expect(getPixel(scoped.buffer, 2, 2)).toBe('#00ff00');

    // Full layer replace
    const full = replaceColorInBuffer(buffer, '#ff0000', '#ffff00');
    expect(full.changed).toBe(true);
    expect(full.replacedCount).toBe(3);
    expect(getPixel(full.buffer, 0, 0)).toBe('#ffff00');
    expect(getPixel(full.buffer, 5, 5)).toBe('#ffff00');
    expect(getPixel(full.buffer, 7, 7)).toBeNull();
  });
});
