import type { ExportFormat } from '../../types';

export type ExportSourceMode = 'active' | 'spritesheet' | 'gif';

export const EXPORT_FORMAT_OPTIONS: readonly {
  value: ExportFormat;
  label: string;
}[] = [
  { value: 'png', label: 'PNG' },
  { value: 'svg', label: 'SVG' },
  { value: 'webp', label: 'WebP' },
  { value: 'jpeg', label: 'JPG' },
  { value: 'ico', label: 'ICO' },
];

export const EXPORT_SCALES: readonly number[] = [1, 4, 8, 16];
export const PADDING_CHOICES: readonly number[] = [0, 1, 2, 4, 8];
export const SPACING_CHOICES: readonly number[] = [0, 1, 2, 4];
export const ICO_SIZE_CHOICES: readonly number[] = [16, 32, 48, 64];
export const GIF_FPS_PRESETS: readonly number[] = [4, 8, 12, 16, 24];

export const FORMAT_LABELS: Record<ExportFormat, string> = {
  png: 'PNG',
  svg: 'SVG',
  webp: 'WebP',
  jpeg: 'JPG',
  ico: 'ICO',
};

export function sanitizeFilenameBase(
  name: string | undefined,
  fallback: string,
): string {
  const sanitized = (name ?? fallback)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return sanitized || fallback;
}

export function buildDefaultFilename(
  sourceMode: ExportSourceMode,
  documentName: string | undefined,
  width: number,
  height: number,
  frameCount: number,
): string {
  if (sourceMode === 'spritesheet') {
    return `sprite-sheet-${frameCount}frames-${width}x${height}`;
  }
  if (sourceMode === 'gif') {
    return `animation-${frameCount}frames-${width}x${height}`;
  }
  const base = sanitizeFilenameBase(documentName, 'pixel-art');
  return `${base}-${width}x${height}`;
}
