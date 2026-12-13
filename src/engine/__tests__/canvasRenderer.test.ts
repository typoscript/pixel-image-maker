import { describe, expect, it } from 'vitest';
import {
  getMajorGridLinePositions,
  getNextMajorGridInterval,
} from '../canvasRenderer';

describe('canvasRenderer major grid guides', () => {
  it('cycles major grid intervals 0 -> 4 -> 8 -> 16 -> 0', () => {
    expect(getNextMajorGridInterval(0)).toBe(4);
    expect(getNextMajorGridInterval(4)).toBe(8);
    expect(getNextMajorGridInterval(8)).toBe(16);
    expect(getNextMajorGridInterval(16)).toBe(0);
  });

  it('computes interior subdivision positions cleanly for various grid sizes', () => {
    expect(getMajorGridLinePositions(16, 0)).toEqual([]);
    expect(getMajorGridLinePositions(16, 16)).toEqual([]);
    expect(getMajorGridLinePositions(16, 4)).toEqual([4, 8, 12]);
    expect(getMajorGridLinePositions(16, 8)).toEqual([8]);
    expect(getMajorGridLinePositions(32, 8)).toEqual([8, 16, 24]);
    expect(getMajorGridLinePositions(64, 16)).toEqual([16, 32, 48]);
    expect(getMajorGridLinePositions(100, 16)).toEqual([16, 32, 48, 64, 80, 96]);
  });
});
