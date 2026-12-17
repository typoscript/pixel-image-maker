import { describe, expect, it } from 'vitest';
import {
  generateBlendRamp,
  generateColorHarmony,
  generateShadeRamp,
} from '../colorRamp';
import { hexToHsl } from '../colorUtils';

describe('colorRamp', () => {
  it('generates hue-shifted shade ramps centered on the exact base color', () => {
    const base = '#22aa44';
    const ramp = generateShadeRamp(base, { steps: 5, hueShift: true });
    expect(ramp).toHaveLength(5);
    expect(ramp[2]).toBe(base);

    const shadowHsl = hexToHsl(ramp[0]!);
    const baseHsl = hexToHsl(ramp[2]!);
    const highlightHsl = hexToHsl(ramp[4]!);

    // Lightness increases monotonically from shadow -> base -> highlight
    expect(shadowHsl.l).toBeLessThan(baseHsl.l);
    expect(highlightHsl.l).toBeGreaterThan(baseHsl.l);

    // Hue shifts cooler toward indigo (240°) in shadows and warmer toward yellow (60°) in highlights
    expect(shadowHsl.h).toBeGreaterThan(baseHsl.h);
    expect(highlightHsl.h).toBeLessThan(baseHsl.h);
  });

  it('keeps neutral gray shade ramps untinted even with hueShift enabled', () => {
    const grayRamp = generateShadeRamp('#808080', { steps: 5, hueShift: true });
    expect(grayRamp[2]).toBe('#808080');
    for (const color of grayRamp) {
      expect(hexToHsl(color).s).toBe(0);
    }
    expect(hexToHsl(grayRamp[0]!).l).toBeLessThan(hexToHsl(grayRamp[2]!).l);
    expect(hexToHsl(grayRamp[4]!).l).toBeGreaterThan(hexToHsl(grayRamp[2]!).l);
  });

  it('generates FG-to-BG blend ramps in both HSL shortest-arc and linear RGB space', () => {
    const hslRamp = generateBlendRamp('#ff0000', '#0000ff', 5, 'hsl');
    expect(hslRamp).toHaveLength(5);
    expect(hslRamp[0]).toBe('#ff0000');
    expect(hslRamp[4]).toBe('#0000ff');
    // Shortest arc between red (0°) and blue (240°) passes through magenta (300°), staying vivid
    expect(hexToHsl(hslRamp[2]!).s).toBeGreaterThanOrEqual(90);
    expect(hexToHsl(hslRamp[2]!).h).toBeGreaterThanOrEqual(290);

    const rgbRamp = generateBlendRamp('#000000', '#ffffff', 5, 'rgb');
    expect(rgbRamp).toEqual(['#000000', '#404040', '#808080', '#bfbfbf', '#ffffff']);
  });

  it('generates classic color-wheel harmony schemes with exact base color preserved', () => {
    const base = '#ff0000'; // Hue 0°
    const comp = generateColorHarmony(base, 'complementary');
    expect(comp).toHaveLength(2);
    expect(comp[0]?.color).toBe(base);
    expect(hexToHsl(comp[1]!.color).h).toBe(180);

    const analogous = generateColorHarmony(base, 'analogous');
    expect(analogous).toHaveLength(3);
    expect(analogous[1]?.color).toBe(base);
    expect(hexToHsl(analogous[0]!.color).h).toBe(330);
    expect(hexToHsl(analogous[2]!.color).h).toBe(30);

    const triad = generateColorHarmony(base, 'triadic');
    expect(triad).toHaveLength(3);
    expect(hexToHsl(triad[1]!.color).h).toBe(120);
    expect(hexToHsl(triad[2]!.color).h).toBe(240);

    const split = generateColorHarmony(base, 'split-complementary');
    expect(split).toHaveLength(3);
    expect(hexToHsl(split[1]!.color).h).toBe(150);
    expect(hexToHsl(split[2]!.color).h).toBe(210);

    const tetrad = generateColorHarmony(base, 'tetradic');
    expect(tetrad).toHaveLength(4);
    expect(hexToHsl(tetrad[1]!.color).h).toBe(90);
    expect(hexToHsl(tetrad[2]!.color).h).toBe(180);
    expect(hexToHsl(tetrad[3]!.color).h).toBe(270);
  });
});
