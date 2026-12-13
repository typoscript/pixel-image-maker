import { describe, expect, it } from 'vitest';
import { packPngBuffersToIcoBytes } from '../icoExporter';
import { createPixelBuffer, setPixel } from '../pixelBuffer';
import { computeOptimizedSvgRects, exportBufferToSvgString } from '../svgExporter';

describe('svgExporter & icoExporter', () => {
  it('merges contiguous horizontal and vertical runs into minimal SVG rects and excludes transparent pixels', () => {
    let buffer = createPixelBuffer(8, 8);
    // 2x2 solid red block at (1, 1)..(2, 2)
    buffer = setPixel(buffer, 1, 1, '#ff0000');
    buffer = setPixel(buffer, 2, 1, '#ff0000');
    buffer = setPixel(buffer, 1, 2, '#ff0000');
    buffer = setPixel(buffer, 2, 2, '#ff0000');
    // 3x1 blue horizontal bar at (4, 5)..(6, 5)
    buffer = setPixel(buffer, 4, 5, '#0000ff');
    buffer = setPixel(buffer, 5, 5, '#0000ff');
    buffer = setPixel(buffer, 6, 5, '#0000ff');

    const rects = computeOptimizedSvgRects(buffer);
    expect(rects).toEqual([
      { x: 1, y: 1, width: 2, height: 2, color: '#ff0000' },
      { x: 4, y: 5, width: 3, height: 1, color: '#0000ff' },
    ]);

    const svg = exportBufferToSvgString(buffer, { scale: 2, backgroundColor: null });
    expect(svg).toContain('width="16" height="16"');
    expect(svg).toContain('x="2" y="2" width="4" height="4" fill="#ff0000"');
    expect(svg).toContain('x="8" y="10" width="6" height="2" fill="#0000ff"');
  });

  it('packs multi-size PNG payloads into a valid ICO binary header and directory', () => {
    const png16 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
    const png32 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5, 6, 7, 8, 9, 10]);

    const ico = packPngBuffersToIcoBytes([
      { size: 16, pngData: png16 },
      { size: 32, pngData: png32 },
    ]);
    const view = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);

    // ICONDIR header: reserved=0, type=1 (ICO), count=2
    expect(view.getUint16(0, true)).toBe(0);
    expect(view.getUint16(2, true)).toBe(1);
    expect(view.getUint16(4, true)).toBe(2);

    // Entry 0: 16x16, size=8, offset=6 + 32 = 38
    expect(ico[6]).toBe(16);
    expect(ico[7]).toBe(16);
    expect(view.getUint32(6 + 8, true)).toBe(png16.byteLength);
    expect(view.getUint32(6 + 12, true)).toBe(38);

    // Entry 1: 32x32, size=10, offset=38 + 8 = 46
    expect(ico[22]).toBe(32);
    expect(ico[23]).toBe(32);
    expect(view.getUint32(22 + 8, true)).toBe(png32.byteLength);
    expect(view.getUint32(22 + 12, true)).toBe(46);

    expect(ico.byteLength).toBe(38 + png16.byteLength + png32.byteLength);
  });
});
