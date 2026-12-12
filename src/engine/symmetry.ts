/**
 * Pure TypeScript mirror symmetry utilities for pixel grids.
 * Supports horizontal (left-right), vertical (top-bottom), and 4-way quadrant mirroring.
 */

import type { GridDimensions, GridPoint, SymmetryMode } from '../types';

/**
 * Cycles through available symmetry modes in toolbar/shortcut order.
 */
export function getNextSymmetryMode(current: SymmetryMode): SymmetryMode {
  switch (current) {
    case 'none':
      return 'horizontal';
    case 'horizontal':
      return 'vertical';
    case 'vertical':
      return 'both';
    case 'both':
      return 'none';
  }
}

/**
 * Returns the deduplicated list of mirrored grid coordinates for a single point
 * under the active `SymmetryMode`.
 */
export function getSymmetricPoints(
  point: GridPoint,
  dimensions: GridDimensions,
  symmetryMode: SymmetryMode,
): GridPoint[] {
  const x = Math.trunc(point.x);
  const y = Math.trunc(point.y);

  if (symmetryMode === 'none') {
    return [{ x, y }];
  }

  const mirrorX = dimensions.width - 1 - x;
  const mirrorY = dimensions.height - 1 - y;
  const results: GridPoint[] = [{ x, y }];
  const seen = new Set<string>([`${x},${y}`]);

  const addUnique = (px: number, py: number): void => {
    const key = `${px},${py}`;
    if (!seen.has(key)) {
      seen.add(key);
      results.push({ x: px, y: py });
    }
  };

  if (symmetryMode === 'horizontal' || symmetryMode === 'both') {
    addUnique(mirrorX, y);
  }
  if (symmetryMode === 'vertical' || symmetryMode === 'both') {
    addUnique(x, mirrorY);
  }
  if (symmetryMode === 'both') {
    addUnique(mirrorX, mirrorY);
  }

  return results;
}

/**
 * Expands an arbitrary list of grid points into all unique mirrored points
 * under `symmetryMode`.
 */
export function expandPointsWithSymmetry(
  points: readonly GridPoint[],
  dimensions: GridDimensions,
  symmetryMode: SymmetryMode,
): GridPoint[] {
  if (symmetryMode === 'none' || points.length === 0) {
    return [...points];
  }

  const expanded: GridPoint[] = [];
  const seen = new Set<string>();

  for (const point of points) {
    for (const candidate of getSymmetricPoints(point, dimensions, symmetryMode)) {
      const key = `${candidate.x},${candidate.y}`;
      if (!seen.has(key)) {
        seen.add(key);
        expanded.push(candidate);
      }
    }
  }

  return expanded;
}
