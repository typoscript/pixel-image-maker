/**
 * Pure TypeScript immutable undo/redo history management for pixel buffers.
 */

import type { HistoryState, PixelBuffer } from '../types';
import { arePixelBuffersEqual, clonePixelBuffer } from './pixelBuffer';

/** Default maximum number of undo snapshots retained in memory. */
export const DEFAULT_MAX_HISTORY_ENTRIES = 50;

function normalizeMaxEntries(maxEntries: number): number {
  if (!Number.isFinite(maxEntries)) {
    return DEFAULT_MAX_HISTORY_ENTRIES;
  }
  return Math.max(1, Math.floor(maxEntries));
}

/**
 * Initializes a history state with an initial pixel buffer snapshot.
 */
export function createHistoryState(
  initialBuffer: PixelBuffer,
  maxEntries: number = DEFAULT_MAX_HISTORY_ENTRIES,
): HistoryState {
  return {
    past: [],
    present: clonePixelBuffer(initialBuffer),
    future: [],
    maxEntries: normalizeMaxEntries(maxEntries),
  };
}

/**
 * Records a new pixel buffer snapshot onto the history stack and clears redo entries.
 * Drops the oldest entries when `past` exceeds `state.maxEntries`.
 */
export function pushHistorySnapshot(
  state: HistoryState,
  nextBuffer: PixelBuffer,
): HistoryState {
  if (arePixelBuffersEqual(state.present, nextBuffer)) {
    return state;
  }

  const maxEntries = normalizeMaxEntries(state.maxEntries);
  const appendedPast = [...state.past, clonePixelBuffer(state.present)];
  const trimmedPast =
    appendedPast.length > maxEntries
      ? appendedPast.slice(appendedPast.length - maxEntries)
      : appendedPast;

  return {
    past: trimmedPast,
    present: clonePixelBuffer(nextBuffer),
    future: [],
    maxEntries,
  };
}

/**
 * Steps backward one snapshot in history if available.
 */
export function undoHistory(state: HistoryState): HistoryState {
  if (state.past.length === 0) {
    return state;
  }

  const maxEntries = normalizeMaxEntries(state.maxEntries);
  const previous = state.past[state.past.length - 1];
  if (!previous) {
    return state;
  }

  const nextPast = state.past.slice(0, -1);
  const nextFuture = [clonePixelBuffer(state.present), ...state.future].slice(
    0,
    maxEntries,
  );

  return {
    past: nextPast,
    present: clonePixelBuffer(previous),
    future: nextFuture,
    maxEntries,
  };
}

/**
 * Steps forward one snapshot in history if available.
 */
export function redoHistory(state: HistoryState): HistoryState {
  if (state.future.length === 0) {
    return state;
  }

  const maxEntries = normalizeMaxEntries(state.maxEntries);
  const next = state.future[0];
  if (!next) {
    return state;
  }

  const appendedPast = [...state.past, clonePixelBuffer(state.present)];
  const nextPast =
    appendedPast.length > maxEntries
      ? appendedPast.slice(appendedPast.length - maxEntries)
      : appendedPast;
  const nextFuture = state.future.slice(1);

  return {
    past: nextPast,
    present: clonePixelBuffer(next),
    future: nextFuture,
    maxEntries,
  };
}

/**
 * Resets the undo and redo stacks while keeping the configured `maxEntries` limit.
 */
export function resetHistory(
  state: HistoryState,
  nextBuffer: PixelBuffer = state.present,
): HistoryState {
  return createHistoryState(nextBuffer, state.maxEntries);
}

/**
 * Returns whether an undo operation can be performed.
 */
export function canUndo(state: HistoryState): boolean {
  return state.past.length > 0;
}

/**
 * Returns whether a redo operation can be performed.
 */
export function canRedo(state: HistoryState): boolean {
  return state.future.length > 0;
}
